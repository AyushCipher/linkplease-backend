const express = require('express');
const verifySignature = require('../middleware/verifySignature');
const Event = require('../models/Event');
const { processEvent, recordRedeliveryDuplicate } = require('../workers/eventProcessor');

const router = express.Router();

router.post('/', (req, res, next) => {
  // Diagnostic: confirms whether a request reached the app at all, before
  // signature verification or any other logic runs.
  console.log('webhook request received', {
    ip: req.ip,
    contentLength: req.get('Content-Length'),
    hasSignatureHeader: Boolean(req.get('X-PseudoGram-Signature')),
    userAgent: req.get('User-Agent')
  });
  next();
}, verifySignature, async (req, res) => {
  const { event_id, event_type, sent_at, data } = req.body || {};

  if (!event_id || !event_type) {
    return res.status(400).json({ error: 'invalid_request', detail: 'event_id and event_type are required' });
  }

  let event;
  try {
    event = await Event.create({
      eventId: event_id,
      eventType: event_type,
      sentAt: sent_at ? new Date(sent_at) : undefined,
      commentId: data && data.comment_id,
      postId: data && data.post_id,
      text: data && data.text,
      commentCreatedAt: data && data.created_at ? new Date(data.created_at) : undefined,
      fromUserId: data && data.from && data.from.user_id,
      fromUsername: data && data.from && data.from.username
    });
  } catch (err) {
    if (err.code === 11000) {
      // Redelivery of an event we already stored. Ack it (the sender
      // shouldn't keep retrying), but still record it if it would have
      // matched a rule -- it's a DM we correctly chose not to send again.
      setImmediate(() => {
        recordRedeliveryDuplicate({
          eventType: event_type,
          commentId: data && data.comment_id,
          fromUserId: data && data.from && data.from.user_id,
          text: data && data.text
        }).catch((e) => console.error('recordRedeliveryDuplicate failed', event_id, e));
      });
      return res.sendStatus(200);
    }
    throw err;
  }

  // Off the request path so a slow rule-match/DM-send never risks the 5s
  // response budget.
  setImmediate(() => {
    processEvent(event).catch((err) => {
      console.error('processEvent failed', event.eventId, err);
    });
  });

  res.sendStatus(200);
});

module.exports = router;
