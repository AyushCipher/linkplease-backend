const Dm = require('../models/Dm');
const { attemptSend, pollOnce } = require('../services/dmService');

const TICK_MS = 1000;
const BATCH_SIZE = 20;

// A single recurring scan of the Dm collection drives both sending and
// polling. Because "what to do next" (nextActionAt / nextPollAt) lives on
// the document, not in a setTimeout, a process restart just means the next
// tick picks up whatever's due -- nothing scheduled in memory is lost.
async function tick() {
  const now = new Date();

  const dueSends = await Dm.find({ status: 'pending', nextActionAt: { $lte: now } }).limit(BATCH_SIZE);
  for (const dm of dueSends) {
    await attemptSend(dm);
  }

  const duePolls = await Dm.find({ status: 'queued', nextPollAt: { $lte: now } }).limit(BATCH_SIZE);
  for (const dm of duePolls) {
    await pollOnce(dm);
  }
}

function start() {
  setInterval(() => {
    tick().catch((err) => console.error('dmWorker tick failed', err));
  }, TICK_MS);
}

module.exports = { start, tick };
