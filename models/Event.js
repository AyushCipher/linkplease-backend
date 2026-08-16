const mongoose = require('mongoose');

// eventId has a unique index -- this is the dedup mechanism for webhook
// redelivery (the API resends ~8% of events, sometimes seconds or minutes
// apart). Inserting with a unique index is atomic at the DB level, so two
// near-simultaneous redeliveries can't both "win" a race the way an
// in-memory Set check-then-set would.
const eventSchema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  eventType: { type: String, required: true },
  sentAt: { type: Date },
  commentId: { type: String },
  postId: { type: String },
  text: { type: String },
  commentCreatedAt: { type: Date },
  fromUserId: { type: String },
  fromUsername: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('Event', eventSchema);
