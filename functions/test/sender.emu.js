// Runs against the Realtime Database emulator:  firebase emulators:exec --only database "node functions/test/sender.emu.js"
const assert = require('node:assert');
const admin = require('firebase-admin');
const { processDue } = require('../sender');
const { MAX_PER_RUN, MAX_PER_DAY, salonDay } = require('../reminders');

admin.initializeApp({ projectId: 'demo-test', databaseURL: `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}?ns=demo-test-default-rtdb` });
const db = admin.database();
const quiet = { warn() {}, error() {}, info() {} };
const item = (id, to, date = '2026-12-15') => ({ id, to, date, params: ['A', 'B', 'C', 'D', 'E'] });

(async () => {
  let sent = [];
  const send = async to => { sent.push(to); return 'wamid.' + sent.length; };
  const reset = async () => { await db.ref().set(null); sent = []; };
  const status = async id => (await db.ref(`reminders/${id}`).get()).val()?.status;

  // 1. Same phone, two appointments the same day -> only one message.
  await reset();
  await processDue(db, [item('a', '13475550000'), item('b', '13475550000')], send, quiet);
  assert.deepStrictEqual(sent, ['13475550000']);
  assert.strictEqual(await status('a'), 'sent');
  assert.strictEqual(await status('b'), 'skipped');
  console.log('ok 1 same phone, same day: 1 message');

  // 2. Two runs at the same time with the same appointment -> one message.
  await reset();
  await Promise.all([processDue(db, [item('c', '13475550001')], send, quiet), processDue(db, [item('c', '13475550001')], send, quiet)]);
  assert.strictEqual(sent.length, 1);
  console.log('ok 2 two runs at once: 1 message');

  // 3. Appointment edited (manager clears its reminder) or deleted and re-created -> no second message.
  await db.ref('reminders/c').set(null);
  await processDue(db, [item('c', '13475550001'), item('c2', '+1 347 555 0001')], send, quiet);
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(await status('c'), 'skipped');
  assert.strictEqual(await status('c2'), 'skipped');
  console.log('ok 3 edited / re-created appointment: still 1 message');

  // 4. Many due at once -> at most MAX_PER_RUN per run; the rest are left for later, untouched.
  await reset();
  const many = Array.from({ length: MAX_PER_RUN + 3 }, (_, i) => item('m' + i, '1347555' + String(1000 + i)));
  await processDue(db, many, send, quiet);
  assert.strictEqual(sent.length, MAX_PER_RUN);
  assert.strictEqual(await status('m' + MAX_PER_RUN), undefined);
  console.log(`ok 4 run limit: ${MAX_PER_RUN} per run`);

  // 5. Daily limit reached -> nothing more is sent today.
  await reset();
  await db.ref(`reminderCount/${salonDay(Date.now())}`).set(MAX_PER_DAY);
  await processDue(db, [item('d', '13475550002')], send, quiet);
  assert.strictEqual(sent.length, 0);
  assert.strictEqual(await status('d'), 'skipped');
  console.log(`ok 5 daily limit: stops at ${MAX_PER_DAY}`);

  // 6. A failed send is recorded and never retried.
  await reset();
  await processDue(db, [item('e', '13475550003')], async () => { throw new Error('boom'); }, quiet);
  await processDue(db, [item('e', '13475550003')], send, quiet);
  assert.strictEqual(sent.length, 0);
  assert.strictEqual(await status('e'), 'error');
  console.log('ok 6 failed send: not retried');

  console.log('ALL OK');
  process.exit(0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
