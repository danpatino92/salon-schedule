// Pure logic for picking which appointments get a WhatsApp reminder. No Firebase here, so it can be tested alone.

const TZ = 'America/New_York';
const SALON = 'Beauty by NB';
const ADDRESS = '550 North Avenue, Union, NJ 07083';

// Send once the appointment is within this many hours...
const LEAD_HOURS = 24;
// ...but not if it is less than this many minutes away (too late to be useful).
const MIN_LEAD_MINUTES = 60;

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Offset of New York from UTC at a given instant, in ms (handles daylight saving time).
function tzOffsetMs(ts) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ts));
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ts;
}

// "2026-12-15" + "14:30" on the salon's wall clock -> epoch ms.
function salonTimeToEpoch(date, hm) {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = hm.split(':').map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let guess = wall;
  for (let i = 0; i < 2; i++) guess = wall - tzOffsetMs(guess);
  return guess;
}

function spanishDate(date) {
  const [y, mo, d] = date.split('-').map(Number);
  const wd = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  return `${DAYS[wd]} ${d} de ${MONTHS[mo - 1]}`;
}

function spanishTime(hm) {
  const [h, m] = hm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

// agenda:    {staffId: {bookingId: {date, start, dur, service}}}
// clients:   {bookingId: {name, phone, consent}}
// staff:     {staffId: {name}}
// reminders: {bookingId: {...}}  (anything here means it was already handled)
// Returns the reminders to send now.
function findDue({ agenda, clients, staff, reminders }, now) {
  const due = [];
  for (const [sid, list] of Object.entries(agenda || {})) {
    for (const [id, b] of Object.entries(list || {})) {
      if (reminders && reminders[id]) continue;
      const c = clients && clients[id];
      if (!c || !c.consent || !c.phone) continue;
      if (!b.date || !b.start) continue;
      const at = salonTimeToEpoch(b.date, b.start);
      const minutesAway = (at - now) / 60000;
      if (minutesAway < MIN_LEAD_MINUTES || minutesAway > LEAD_HOURS * 60) continue;
      due.push({
        id,
        staffId: sid,
        date: b.date,
        to: c.phone.replace(/^\+/, ''),
        // Order must match the {{1}}..{{5}} placeholders of the approved WhatsApp template.
        params: [c.name, b.service, (staff && staff[sid] && staff[sid].name) || 'nuestro equipo', spanishDate(b.date), spanishTime(b.start)],
      });
    }
  }
  return due;
}

// ---- Anti-duplicate guard (one ledger per phone number, written only by the server) ----
// A phone gets at most ONE reminder per appointment day, and never two messages less than this apart.
const MIN_GAP_HOURS = 6;
// Safety brakes for the whole salon: if something goes wrong, stop instead of flooding clients.
const MAX_PER_DAY = 40;
const MAX_PER_RUN = 10;

function phoneKey(phone) { return String(phone || '').replace(/\D/g, ''); }

// guard = { last: epochMs, days: { 'YYYY-MM-DD': epochMs } } or null.
// Returns the new guard to store if sending is allowed, or null if it must NOT be sent.
function guardClaim(guard, date, now) {
  const g = guard || {};
  if (g.days && g.days[date]) return null;
  if (g.last && now - g.last < MIN_GAP_HOURS * 3600e3) return null;
  const days = {};
  // Keep only the last ~60 days so the record stays small.
  for (const [d, t] of Object.entries(g.days || {})) if (now - t < 60 * 86400e3) days[d] = t;
  days[date] = now;
  return { last: now, days };
}

// Salon-local date ("YYYY-MM-DD") of an instant, for the daily counter.
function salonDay(ts) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts));
}

module.exports = { findDue, phoneKey, guardClaim, salonDay, MIN_GAP_HOURS, MAX_PER_DAY, MAX_PER_RUN, salonTimeToEpoch, spanishDate, spanishTime, TZ, SALON, ADDRESS, LEAD_HOURS, MIN_LEAD_MINUTES };
