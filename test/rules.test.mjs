// Security rules tests. Run from this folder with: npm test   (needs Java for the Firebase emulator)
import { test, before, beforeEach, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';

// With PIN sign-in, a worker's user id is their staff id, and a manager's id starts with "m_".
const MGR = 'm_ana';
const W1 = 's1';
const W2 = 's2';
const OUT = 'stranger';

let env;
const as = uid => env.authenticatedContext(uid).database();
const anon = () => env.unauthenticatedContext().database();

const bk = (by, role, extra = {}) => ({ date: '2026-12-15', start: '10:00', dur: 60, service: 'Corte', createdBy: by, createdByRole: role, createdAt: 1, ...extra });
const cl = (by, sid, extra = {}) => ({ name: 'Ana', phone: '+19085551234', consent: true, staffId: sid, createdBy: by, createdAt: 1, ...extra });

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'salon-schedule-fcff2',
    database: { rules: readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'), host: '127.0.0.1', port: 9000 },
  });
});
after(() => env.cleanup());

beforeEach(async () => {
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(ctx => ctx.database().ref().set({
    roles: {
      [MGR]: { role: 'manager', name: 'Ana' },
      [W1]: { role: 'staff', staffId: W1 },
      [W2]: { role: 'staff', staffId: W2 },
    },
    staff: { s1: { name: 'Sandra', color: '#000' }, s2: { name: 'Leydis', color: '#111' } },
    agenda: {
      s1: { b_mgr: bk(MGR, 'manager'), b_w1: bk(W1, 'staff', { start: '12:00' }) },
      s2: { b_w2: bk(W2, 'staff') },
    },
    clients: { b_mgr: cl(MGR, 's1'), b_w1: cl(W1, 's1'), b_w2: cl(W2, 's2') },
    reminders: { b_mgr: { status: 'sent' } },
    pinIndex: { abc: { uid: W1 } },
    pinOwner: { [W1]: 'abc' },
    loginFails: { x: { count: 1, until: 0 } },
  }));
});

test('not signed in: no access at all', async () => {
  await assertFails(anon().ref('agenda/s1').get());
  await assertFails(anon().ref('clients/b_w1').get());
  await assertFails(anon().ref('roles').get());
  await assertFails(anon().ref('agenda/s1/new').set(bk('x', 'staff')));
});

test('signed in without a role: no access', async () => {
  await assertFails(as(OUT).ref('agenda/s1').get());
  await assertFails(as(OUT).ref('staff/s1').get());
  await assertFails(as(OUT).ref('roles').get());
  await assertSucceeds(as(OUT).ref(`roles/${OUT}`).get()); // reads its own (empty) role to show "no access"
});

test('nobody can read or write PINs or the login counters, not even the manager', async () => {
  for (const who of [MGR, W1]) {
    await assertFails(as(who).ref('pinIndex').get());
    await assertFails(as(who).ref('pinIndex/abc').get());
    await assertFails(as(who).ref('pinOwner').get());
    await assertFails(as(who).ref('pinIndex/new').set({ uid: who }));
    await assertFails(as(who).ref('pinOwner/s2').set('abc'));
    await assertFails(as(who).ref('loginFails').get());
    await assertFails(as(who).ref('loginFails/x').remove());
  }
});

test('worker sees only their own agenda', async () => {
  await assertSucceeds(as(W1).ref('agenda/s1').get());
  await assertFails(as(W1).ref('agenda/s2').get());
  await assertFails(as(W1).ref('agenda').get());
  await assertSucceeds(as(W1).ref('staff/s1').get());
  await assertFails(as(W1).ref('staff/s2').get());
  await assertFails(as(W1).ref('staff').get());
});

test('worker sees client data only for bookings they created', async () => {
  await assertSucceeds(as(W1).ref('clients/b_w1').get());
  await assertFails(as(W1).ref('clients/b_mgr').get()); // manager booked it in W1's agenda
  await assertFails(as(W1).ref('clients/b_w2').get());
  await assertFails(as(W1).ref('clients').get());
  await assertFails(as(W1).ref('reminders').get());
});

test('worker can book in their own agenda, with client data', async () => {
  await assertSucceeds(as(W1).ref().update({
    'agenda/s1/n1': bk(W1, 'staff', { start: '15:00' }),
    'clients/n1': cl(W1, 's1'),
  }));
  await assertSucceeds(as(W1).ref('clients/n1').get());
  await assertFails(as(W2).ref('clients/n1').get());
});

test('worker cannot book in a colleague agenda or fake who booked', async () => {
  await assertFails(as(W1).ref().update({ 'agenda/s2/n2': bk(W1, 'staff'), 'clients/n2': cl(W1, 's2') }));
  await assertFails(as(W1).ref('agenda/s1/n3').set(bk(MGR, 'staff')));
  await assertFails(as(W1).ref('agenda/s1/n4').set(bk(W1, 'manager')));
});

test('worker cannot attach client data to a booking that is not theirs', async () => {
  await assertFails(as(W1).ref('clients/b_mgr').set(cl(W1, 's1')));
  await assertFails(as(W1).ref('clients/orphan').set(cl(W1, 's1')));
});

test('worker cannot edit or cancel any booking, even their own', async () => {
  await assertFails(as(W1).ref('agenda/s1/b_w1/service').set('Otro'));
  await assertFails(as(W1).ref('agenda/s1/b_w1').remove());
  await assertFails(as(W1).ref('agenda/s1/b_mgr').remove());
  await assertFails(as(W1).ref('clients/b_w1/phone').set('+19085550000'));
  await assertFails(as(W1).ref('clients/b_w1').remove());
});

test('worker cannot give themselves more access', async () => {
  await assertFails(as(W1).ref(`roles/${W1}`).set({ role: 'manager', name: 'Yo' }));
  await assertFails(as(W1).ref(`roles/${W1}/role`).set('manager'));
  await assertFails(as(W1).ref(`roles/${W2}`).remove());
  await assertFails(as(W1).ref('staff/s1/name').set('Yo'));
  await assertFails(as(W1).ref('reminders/b_w1').set(null));
});

test('manager sees and controls everything except PINs', async () => {
  const m = as(MGR);
  await assertSucceeds(m.ref('agenda').get());
  await assertSucceeds(m.ref('clients').get());
  await assertSucceeds(m.ref('roles').get());
  await assertSucceeds(m.ref('reminders').get());
  await assertSucceeds(m.ref().update({ 'agenda/s2/b_w2/start': '16:00', 'agenda/s2/b_w2/updatedAt': 2, 'clients/b_w2/name': 'Bea', 'reminders/b_w2': null }));
  await assertSucceeds(m.ref().update({ 'agenda/s1/b_w1': null, 'clients/b_w1': null }));
  await assertSucceeds(m.ref().update({ 'agenda/s2/m1': bk(MGR, 'manager'), 'clients/m1': cl(MGR, 's2') }));
  await assertSucceeds(m.ref().update({ 'roles/s3/role': 'staff', 'roles/s3/staffId': 's3', 'staff/s3': { name: 'Nueva', color: '#222', active: true, order: 3 } }));
  await assertSucceeds(m.ref().update({ 'roles/m_luis/role': 'manager', 'roles/m_luis/name': 'Luis' }));
  await assertSucceeds(m.ref(`roles/${W2}`).remove()); // deactivate
});

test('bad data is rejected even from the manager', async () => {
  const m = as(MGR);
  await assertFails(m.ref('agenda/s1/bad1').set(bk(MGR, 'manager', { service: '' })));
  await assertFails(m.ref('agenda/s1/bad2').set(bk(MGR, 'manager', { start: '9am' })));
  await assertFails(m.ref('agenda/s1/bad3').set(bk(MGR, 'manager', { extra: 1 })));
  await assertFails(m.ref('clients/b_mgr/phone').set('908-555-1234'));
  await assertFails(m.ref('roles/m_x').set({ role: 'admin', name: 'X' }));
  await assertFails(m.ref('roles/m_y').set({ role: 'manager' }));                 // manager needs a name
  await assertFails(m.ref('roles/s9').set({ role: 'staff', staffId: 's1' }));     // staff id must match
  await assertFails(m.ref('roles/m_z').set({ role: 'manager', name: 'Z', pin: '123456' })); // no PINs here
});
