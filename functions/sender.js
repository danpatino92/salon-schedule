// Sends the due reminders with every anti-duplicate lock. Kept apart from index.js so it can be tested
// against the database emulator with a fake sender.
const { phoneKey, guardClaim, salonDay, MAX_PER_DAY, MAX_PER_RUN } = require('./reminders');

async function processDue(db, due, send, logger = console) {
    let sentThisRun = 0;
    for (const r of due) {
      // Brake 1: never more than MAX_PER_RUN messages in one run.
      if (sentThisRun >= MAX_PER_RUN) { logger.error(`Run limit ${MAX_PER_RUN} reached; the rest waits for the next run.`); break; }

      // Lock 1: claim this appointment so two runs can never send it twice.
      const claim = await db.ref(`reminders/${r.id}`).transaction(cur => (cur ? undefined : { status: 'sending', at: Date.now() }));
      if (!claim.committed) continue;

      const now = Date.now();
      // Lock 2: one reminder per phone per appointment day, and at least MIN_GAP_HOURS between messages to the
      // same phone, even if the appointment was edited, cancelled and re-created, or booked twice.
      const key = phoneKey(r.to);
      const guard = await db.ref(`reminderGuard/${key}`).transaction(cur => guardClaim(cur, r.date, now) || undefined);
      if (!guard.committed) {
        logger.warn(`Reminder ${r.id} skipped: this phone already got a reminder recently.`);
        await db.ref(`reminders/${r.id}`).set({ status: 'skipped', at: now, reason: 'duplicate-phone' });
        continue;
      }

      // Brake 2: never more than MAX_PER_DAY messages per salon day.
      const day = salonDay(now);
      const count = await db.ref(`reminderCount/${day}`).transaction(cur => ((cur || 0) >= MAX_PER_DAY ? undefined : (cur || 0) + 1));
      if (!count.committed) {
        logger.error(`Daily limit ${MAX_PER_DAY} reached; reminders stopped for today.`);
        await db.ref(`reminders/${r.id}`).set({ status: 'skipped', at: now, reason: 'daily-limit' });
        break;
      }

      sentThisRun++;
      try {
        const messageId = await send(r.to, r.params);
        await db.ref(`reminders/${r.id}`).set({ status: 'sent', at: Date.now(), messageId });
      } catch (e) {
        // Not retried on purpose: a failed send is never repeated automatically.
        logger.error(`Reminder ${r.id} failed`, e);
        await db.ref(`reminders/${r.id}`).set({ status: 'error', at: Date.now(), error: String(e.message).slice(0, 300) });
      }
    }
    return sentThisRun;
}

module.exports = { processDue };
