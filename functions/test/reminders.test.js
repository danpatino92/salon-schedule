const test = require('node:test');
const assert = require('node:assert');
const { findDue, salonTimeToEpoch, spanishDate, spanishTime } = require('../reminders');

test('New York wall clock converts with DST', () => {
  assert.strictEqual(new Date(salonTimeToEpoch('2026-12-15', '14:30')).toISOString(), '2026-12-15T19:30:00.000Z'); // EST
  assert.strictEqual(new Date(salonTimeToEpoch('2026-07-15', '14:30')).toISOString(), '2026-07-15T18:30:00.000Z'); // EDT
});

test('Spanish labels', () => {
  assert.strictEqual(spanishDate('2026-12-15'), 'martes 15 de diciembre');
  assert.strictEqual(spanishTime('14:30'), '2:30 PM');
  assert.strictEqual(spanishTime('08:00'), '8:00 AM');
  assert.strictEqual(spanishTime('12:00'), '12:00 PM');
});

const now = salonTimeToEpoch('2026-12-14', '10:00');
const data = {
  staff: { s1: { name: 'Sandra' } },
  agenda: { s1: {
    due:      { date: '2026-12-15', start: '09:00', dur: 60, service: 'Corte' },   // 23 h away
    tooFar:   { date: '2026-12-15', start: '11:00', dur: 60, service: 'Corte' },   // 25 h away
    tooSoon:  { date: '2026-12-14', start: '10:30', dur: 60, service: 'Corte' },   // 30 min away
    past:     { date: '2026-12-13', start: '10:00', dur: 60, service: 'Corte' },
    noConsent:{ date: '2026-12-15', start: '09:00', dur: 60, service: 'Corte' },
    sent:     { date: '2026-12-15', start: '09:00', dur: 60, service: 'Corte' },
    noClient: { date: '2026-12-15', start: '09:00', dur: 60, service: 'Corte' },
  } },
  clients: {
    due: { name: 'Ana', phone: '+19085551234', consent: true },
    tooFar: { name: 'B', phone: '+19085551234', consent: true },
    tooSoon: { name: 'C', phone: '+19085551234', consent: true },
    past: { name: 'D', phone: '+19085551234', consent: true },
    noConsent: { name: 'E', phone: '+19085551234', consent: false },
    sent: { name: 'F', phone: '+19085551234', consent: true },
  },
  reminders: { sent: { status: 'sent' } },
};

test('only the right appointments are picked', () => {
  const due = findDue(data, now);
  assert.deepStrictEqual(due.map(d => d.id), ['due']);
  assert.deepStrictEqual(due[0], {
    id: 'due', staffId: 's1', date: '2026-12-15', to: '19085551234',
    params: ['Ana', 'Corte', 'Sandra', 'martes 15 de diciembre', '9:00 AM'],
  });
});

const { guardClaim, phoneKey, salonDay, MIN_GAP_HOURS } = require('../reminders');
const H = 3600e3;

test('guard: first reminder for a phone is allowed', () => {
  const g = guardClaim(null, '2026-12-15', now);
  assert.ok(g);
  assert.strictEqual(g.last, now);
  assert.strictEqual(g.days['2026-12-15'], now);
});

test('guard: never twice for the same appointment day, even days later', () => {
  const g = guardClaim(null, '2026-12-15', now);
  assert.strictEqual(guardClaim(g, '2026-12-15', now + 1000), null);
  assert.strictEqual(guardClaim(g, '2026-12-15', now + 48 * H), null);
});

test('guard: a different day is blocked if the last message was too recent', () => {
  const g = guardClaim(null, '2026-12-15', now);
  assert.strictEqual(guardClaim(g, '2026-12-16', now + (MIN_GAP_HOURS - 1) * H), null);
  assert.ok(guardClaim(g, '2026-12-16', now + (MIN_GAP_HOURS + 1) * H));
});

test('guard: same phone written differently is the same key', () => {
  assert.strictEqual(phoneKey('+1 (908) 555-0142'), phoneKey('19085550142'));
});

test('guard: old days are dropped so the record stays small', () => {
  const g = guardClaim({ last: now - 90 * 24 * H, days: { '2026-09-01': now - 90 * 24 * H } }, '2026-12-15', now);
  assert.deepStrictEqual(Object.keys(g.days), ['2026-12-15']);
});

test('salon day uses New York time', () => {
  assert.strictEqual(salonDay(Date.parse('2026-12-15T03:00:00Z')), '2026-12-14'); // 10 PM in NY
});
