// Server side of the salon schedule:
//  - login / setPin: PIN-only sign-in. PINs never reach the database in plain form.
//  - sendReminders: WhatsApp reminder about 24 hours before each appointment (Meta Cloud API).

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const { findDue, TZ } = require('./reminders');
const { processDue } = require('./sender');
const { hashPin, isPin, isWeak, generatePin, recordFail, isBlocked, recordGlobalFail, isGlobalBlocked, ipKey } = require('./pins');

admin.initializeApp();

// ---------- PIN sign-in ----------
// Server-only data (the security rules give the page no access to these paths):
//   pinIndex/{hash}  {uid}     which person a PIN belongs to
//   pinOwner/{uid}   hash      the current PIN of a person, so a new PIN replaces the old one
//   loginFails/{ip}  {count, until}

// Google's front end appends the real caller address as the LAST X-Forwarded-For entry.
// Earlier entries come from the caller and can be faked, so they are ignored.
function clientIp(req) {
  const fwd = req.rawRequest?.headers?.['x-forwarded-for'];
  const last = typeof fwd === 'string' ? fwd.split(',').map(x => x.trim()).filter(Boolean).pop() : '';
  return last || req.rawRequest?.ip || 'unknown';
}

// The PIN functions run as the Firebase Admin SDK service account, which already has
// "Service Account Token Creator" (needed by createCustomToken) and Realtime Database Admin.
const PIN_FN = { maxInstances: 5, serviceAccount: 'firebase-adminsdk-fbsvc@salon-schedule-fcff2.iam.gserviceaccount.com' };

exports.login = onCall(PIN_FN, async req => {
  const db = admin.database();
  const pin = String(req.data?.pin ?? '');
  if (!isPin(pin)) throw new HttpsError('invalid-argument', 'El PIN tiene 6 dígitos.');

  const failRef = db.ref(`loginFails/${ipKey(clientIp(req))}`);
  const globalRef = db.ref('loginFails/_all');
  const now = Date.now();
  const [mine, all] = await Promise.all([failRef.get(), globalRef.get()]);
  if (isBlocked(mine.val(), now) || isGlobalBlocked(all.val(), now)) {
    throw new HttpsError('resource-exhausted', 'Demasiados intentos. Espera 15 minutos.');
  }

  const owner = (await db.ref(`pinIndex/${hashPin(pin)}`).get()).val();
  const role = owner ? (await db.ref(`roles/${owner.uid}`).get()).val() : null;
  if (!owner || !role) {
    await Promise.all([
      failRef.transaction(cur => recordFail(cur, Date.now())),
      globalRef.transaction(cur => recordGlobalFail(cur, Date.now())),
    ]);
    throw new HttpsError('permission-denied', 'PIN incorrecto.');
  }
  await failRef.remove();
  return { token: await admin.auth().createCustomToken(owner.uid) };
});

// Manager only: set someone's PIN. The manager chooses it (data.pin); if none is given, a random one is made.
// The old PIN stops working at once. Two people can never share a PIN, because the PIN is what identifies them.
exports.setPin = onCall(PIN_FN, async req => {
  const db = admin.database();
  const caller = req.auth?.uid;
  if (!caller) throw new HttpsError('unauthenticated', 'Inicia sesión.');
  const callerRole = (await db.ref(`roles/${caller}`).get()).val();
  if (callerRole?.role !== 'manager') throw new HttpsError('permission-denied', 'Solo el manager puede crear PINs.');

  const uid = String(req.data?.uid ?? '');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(uid)) throw new HttpsError('invalid-argument', 'Persona no válida.');
  if (!(await db.ref(`roles/${uid}`).get()).exists()) {
    throw new HttpsError('failed-precondition', 'Guarda el equipo y deja a la persona activa antes de crear su PIN.');
  }

  // Claim the PIN's slot; keep it if it already belongs to this same person.
  const claimFor = async candidate => {
    const h = hashPin(candidate);
    const r = await db.ref(`pinIndex/${h}`).transaction(cur => (!cur ? { uid } : cur.uid === uid ? cur : undefined));
    return r.committed ? h : null;
  };

  let pin = null, hash = null;
  const chosen = req.data?.pin;
  if (chosen !== undefined && chosen !== null && chosen !== '') {
    pin = String(chosen);
    if (!isPin(pin)) throw new HttpsError('invalid-argument', 'El PIN debe tener exactamente 6 números.');
    if (isWeak(pin)) throw new HttpsError('invalid-argument', 'Ese PIN es muy fácil de adivinar (números repetidos o seguidos). Escoge otro.');
    hash = await claimFor(pin);
    if (!hash) throw new HttpsError('already-exists', 'Ese PIN no está disponible. Escoge otro.');
  } else {
    for (let i = 0; i < 20 && !hash; i++) { const c = generatePin(); const h = await claimFor(c); if (h) { pin = c; hash = h; } }
    if (!hash) throw new HttpsError('internal', 'No se pudo crear el PIN. Intenta otra vez.');
  }

  const old = (await db.ref(`pinOwner/${uid}`).get()).val();
  const u = { [`pinOwner/${uid}`]: hash, [`roles/${uid}/pinSetAt`]: Date.now() };
  if (old && old !== hash) u[`pinIndex/${old}`] = null;
  await db.ref().update(u);
  // Sign the person out of other devices (takes effect within the hour).
  await admin.auth().revokeRefreshTokens(uid).catch(() => {});
  logger.info(`New PIN for ${uid} by ${caller}`);
  return { pin };
});

// ---------- WhatsApp reminders ----------

// Set with: firebase functions:secrets:set WHATSAPP_TOKEN
const WHATSAPP_TOKEN = defineSecret('WHATSAPP_TOKEN');
// Set in functions/.env (see GUIA.md)
const WHATSAPP_PHONE_NUMBER_ID = defineString('WHATSAPP_PHONE_NUMBER_ID');
const WHATSAPP_TEMPLATE = defineString('WHATSAPP_TEMPLATE', { default: 'recordatorio_cita' });
const WHATSAPP_TEMPLATE_LANG = defineString('WHATSAPP_TEMPLATE_LANG', { default: 'es' });
const GRAPH_VERSION = defineString('WHATSAPP_GRAPH_VERSION', { default: 'v23.0' });

async function sendWhatsApp(to, params) {
  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION.value()}/${WHATSAPP_PHONE_NUMBER_ID.value()}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN.value()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: WHATSAPP_TEMPLATE.value(),
        language: { code: WHATSAPP_TEMPLATE_LANG.value() },
        components: [{ type: 'body', parameters: params.map(text => ({ type: 'text', text: String(text) })) }],
      },
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `HTTP ${res.status}`);
  return body?.messages?.[0]?.id || null;
}

exports.sendReminders = onSchedule(
  { schedule: 'every 10 minutes', timeZone: TZ, secrets: [WHATSAPP_TOKEN], retryCount: 0 },
  async () => {
    // Not configured yet: do nothing, so no appointment gets marked as failed before WhatsApp is ready.
    if (!/^\d+$/.test(WHATSAPP_PHONE_NUMBER_ID.value())) { logger.warn('WHATSAPP_PHONE_NUMBER_ID not set; skipping reminders.'); return; }
    const db = admin.database();
    const [agenda, clients, staff, reminders] = await Promise.all(
      ['agenda', 'clients', 'staff', 'reminders'].map(p => db.ref(p).get().then(s => s.val() || {})),
    );
    const due = findDue({ agenda, clients, staff, reminders }, Date.now());
    logger.info(`Reminders due: ${due.length}`);

    await processDue(db, due, sendWhatsApp, logger);
  },
);
