const express = require('express');
const verifySignature = require('../middleware/verifySignature');
const Event = require('../models/Event');

const router = express.Router();

router.post('/', verifySignature, async (req, res) => {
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
      // shouldn't keep retrying) but nothing new to persist.
      return res.sendStatus(200);
    }
    throw err;
  }

  // TODO: rule matching + DM dispatch, wired in off the request path so we
  // never risk missing the 5s response budget on a slow outbound call.

  res.sendStatus(200);
});

module.exports = router;
