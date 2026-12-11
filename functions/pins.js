// PIN helpers. No Firebase here, so they can be tested alone.
const crypto = require('crypto');

const PIN_LENGTH = 6;
const MAX_FAILS = 5;              // wrong PINs allowed from one connection...
const BLOCK_MS = 15 * 60 * 1000;  // ...before it is blocked for 15 minutes

// PINs are only ever stored as this slow, one-way hash. The hash is also the lookup key,
// which is how a PIN alone (no name or phone) finds its owner.
function hashPin(pin) {
  return crypto.scryptSync(String(pin), 'salon-schedule:pin:v1', 32, { N: 16384, r: 8, p: 1 }).toString('hex');
}

const isPin = s => typeof s === 'string' && new RegExp(`^\\d{${PIN_LENGTH}}$`).test(s);

// Too easy to guess: one repeated digit, or a straight run like 123456 / 654321.
function isWeak(pin) {
  if (/^(\d)\1+$/.test(pin)) return true;
  const d = [...pin].map(Number);
  const up = d.every((x, i) => i === 0 || x === (d[i - 1] + 1) % 10);
  const down = d.every((x, i) => i === 0 || x === (d[i - 1] + 9) % 10);
  return up || down;
}

function generatePin() {
  for (;;) {
    const pin = String(crypto.randomInt(0, 10 ** PIN_LENGTH)).padStart(PIN_LENGTH, '0');
    if (!isWeak(pin)) return pin;
  }
}

// Failed-attempt counter for one connection. Returns the new record to store.
function recordFail(cur, now) {
  const count = cur && !(cur.until && cur.until <= now) ? (cur.count || 0) + 1 : 1;
  return count >= MAX_FAILS ? { count: 0, until: now + BLOCK_MS } : { count, until: 0 };
}
const isBlocked = (cur, now) => !!(cur && cur.until && cur.until > now);

// Second barrier against someone trying PINs from many connections: if the whole salon gets
// more than GLOBAL_MAX_FAILS wrong PINs within 15 minutes, all new sign-ins pause until the window ends.
// People already signed in are not affected.
const GLOBAL_MAX_FAILS = 100;
function recordGlobalFail(cur, now) {
  return !cur || now - cur.since > BLOCK_MS ? { count: 1, since: now } : { count: (cur.count || 0) + 1, since: cur.since };
}
const isGlobalBlocked = (cur, now) => !!(cur && cur.count >= GLOBAL_MAX_FAILS && now - cur.since <= BLOCK_MS);

// Database key for a connection, without storing the raw IP address.
const ipKey = ip => crypto.createHash('sha256').update(String(ip)).digest('hex').slice(0, 32);

module.exports = { hashPin, isPin, isWeak, generatePin, recordFail, isBlocked, recordGlobalFail, isGlobalBlocked, ipKey, PIN_LENGTH, MAX_FAILS, BLOCK_MS, GLOBAL_MAX_FAILS };
