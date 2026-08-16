const DeletedComment = require('../models/DeletedComment');
const { sendDm, getDm } = require('./pseudogramClient');
const rateLimiter = require('./rateLimiter');

const MAX_SEND_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 3000;
const BASE_BACKOFF_MS = 1000;

function backoffMs(attempt) {
  const jitter = Math.random() * 250;
  return Math.min(BASE_BACKOFF_MS * 2 ** attempt, 30000) + jitter;
}

// Attempts to hand a pending Dm to the provider. Leaves the doc alone (to
// be retried next tick) if we're out of rate-limit budget; otherwise moves
// it to queued/failed, or reschedules nextActionAt for a retry.
async function attemptSend(dm) {
  // Re-checked here (not just at claim time) because comment.deleted could
  // have arrived in the gap between claiming the rule match and this send
  // attempt actually running.
  const deleted = await DeletedComment.findOne({ commentId: dm.commentId });
  if (deleted) {
    dm.status = 'cancelled';
    await dm.save();
    return;
  }

  if (!rateLimiter.tryAcquire()) {
    return;
  }

  // Keyed by attempt number so a genuine retry gets a fresh idempotency
  // key -- reusing the same key on a real retry would make the provider
  // just hand back the original (possibly still-failing) dm_id.
  const idempotencyKey = `${dm._id}-${dm.attempts}`;

  try {
    const resp = await sendDm({
      recipientUserId: dm.userId,
      message: dm.message,
      commentId: dm.commentId,
      idempotencyKey
    });
    dm.providerDmId = resp.data.dm_id;
    dm.status = 'queued';
    dm.attempts += 1;
    dm.nextPollAt = new Date(Date.now() + POLL_INTERVAL_MS);
    await dm.save();
  } catch (err) {
    const status = err.response && err.response.status;

    if (status === 400) {
      // Malformed request -- retrying won't help.
      dm.status = 'failed';
      dm.lastError = (err.response.data && err.response.data.detail) || 'invalid_request';
      dm.attempts += 1;
      await dm.save();
      return;
    }

    dm.attempts += 1;

    if (dm.attempts >= MAX_SEND_ATTEMPTS) {
      dm.status = 'failed';
      dm.lastError = status ? `http_${status}: retries exhausted` : (err.message || 'send failed');
      await dm.save();
      return;
    }

    let delayMs;
    if (status === 429) {
      const retryAfter = Number(err.response.headers['retry-after']);
      delayMs = (Number.isFinite(retryAfter) ? retryAfter : 5) * 1000;
    } else {
      delayMs = backoffMs(dm.attempts); // covers 500s and network errors
    }

    dm.nextActionAt = new Date(Date.now() + delayMs);
    dm.lastError = status ? `http_${status}` : (err.message || 'unknown_error');
    await dm.save();
  }
}

// Checks a queued Dm's terminal status. A provider-side 'failed' after
// acceptance is treated as retryable (README Part C): it goes back to
// pending for a fresh send attempt rather than being marked failed outright.
async function pollOnce(dm) {
  try {
    const resp = await getDm(dm.providerDmId);
    const status = resp.data.status;

    if (status === 'delivered') {
      dm.status = 'delivered';
      await dm.save();
      return;
    }

    if (status === 'failed') {
      if (dm.attempts >= MAX_SEND_ATTEMPTS) {
        dm.status = 'failed';
        dm.lastError = 'provider reported failed after acceptance';
        await dm.save();
        return;
      }
      dm.status = 'pending';
      dm.nextActionAt = new Date(Date.now() + backoffMs(dm.attempts));
      await dm.save();
      return;
    }

    dm.nextPollAt = new Date(Date.now() + POLL_INTERVAL_MS);
    await dm.save();
  } catch (err) {
    dm.nextPollAt = new Date(Date.now() + POLL_INTERVAL_MS);
    await dm.save();
  }
}

module.exports = { attemptSend, pollOnce, MAX_SEND_ATTEMPTS };
