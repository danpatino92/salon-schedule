const test = require('node:test');
const assert = require('node:assert');
const { hashPin, isPin, isWeak, generatePin, recordFail, isBlocked, recordGlobalFail, isGlobalBlocked, ipKey, BLOCK_MS, GLOBAL_MAX_FAILS } = require('../pins');

test('hash is stable, one-way looking, and differs per PIN', () => {
  assert.strictEqual(hashPin('482915'), hashPin('482915'));
  assert.notStrictEqual(hashPin('482915'), hashPin('482916'));
  assert.match(hashPin('482915'), /^[0-9a-f]{64}$/);
});

test('only 6 digits count as a PIN', () => {
  assert.ok(isPin('012345'));
  for (const bad of ['12345', '1234567', '12a456', '', 123456]) assert.ok(!isPin(bad), String(bad));
});

test('easy PINs are never generated', () => {
  for (const w of ['000000', '111111', '123456', '654321', '890123', '345678']) assert.ok(isWeak(w), w);
  assert.ok(!isWeak('482915'));
  for (let i = 0; i < 2000; i++) { const p = generatePin(); assert.ok(isPin(p) && !isWeak(p), p); }
});

test('5 wrong PINs block the connection for 15 minutes', () => {
  let cur = null, now = 1_000_000;
  for (let i = 1; i <= 4; i++) { cur = recordFail(cur, now); assert.strictEqual(cur.count, i); assert.ok(!isBlocked(cur, now)); }
  cur = recordFail(cur, now);
  assert.ok(isBlocked(cur, now));
  assert.ok(isBlocked(cur, now + BLOCK_MS - 1));
  assert.ok(!isBlocked(cur, now + BLOCK_MS));
  cur = recordFail(cur, now + BLOCK_MS + 1); // after the block, counting starts again
  assert.strictEqual(cur.count, 1);
});

test('IP addresses are not stored as-is', () => {
  assert.match(ipKey('203.0.113.7'), /^[0-9a-f]{32}$/);
  assert.notStrictEqual(ipKey('203.0.113.7'), ipKey('203.0.113.8'));
});

test('too many wrong PINs across all connections pause new sign-ins for the window', () => {
  let cur = null; const t0 = 5_000_000;
  for (let i = 0; i < GLOBAL_MAX_FAILS - 1; i++) cur = recordGlobalFail(cur, t0 + i);
  assert.ok(!isGlobalBlocked(cur, t0 + 200));
  cur = recordGlobalFail(cur, t0 + 300);
  assert.ok(isGlobalBlocked(cur, t0 + 400));
  assert.ok(!isGlobalBlocked(cur, t0 + BLOCK_MS + 1));
  assert.strictEqual(recordGlobalFail(cur, t0 + BLOCK_MS + 1).count, 1);
});
