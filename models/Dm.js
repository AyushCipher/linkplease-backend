const mongoose = require('mongoose');

// status lifecycle:
//   pending   -> claimed, not yet sent (or waiting on a retry) -- nextActionAt says when to try
//   queued    -> provider accepted it (202), waiting for a terminal status -- nextPollAt says when to check
//   delivered -> terminal, success
//   failed    -> terminal, gave up (400, or retries exhausted)
//   cancelled -> terminal, comment.deleted arrived before we ever sent it
//
// This is a durable record, not an in-memory timer: a background worker
// scans for rows whose nextActionAt/nextPollAt is due, so a process
// restart just means the worker picks up where it left off next tick.
const dmSchema = new mongoose.Schema({
  ruleId: { type: String, required: true },
  userId: { type: String, required: true },
  commentId: { type: String, required: true },
  message: { type: String, required: true },

  status: {
    type: String,
    enum: ['pending', 'queued', 'delivered', 'failed', 'cancelled'],
    default: 'pending'
  },

  providerDmId: { type: String },
  attempts: { type: Number, default: 0 },
  lastError: { type: String },

  nextActionAt: { type: Date, default: Date.now },
  nextPollAt: { type: Date }
}, { timestamps: true });

dmSchema.index({ status: 1, nextActionAt: 1 });
dmSchema.index({ status: 1, nextPollAt: 1 });
dmSchema.index({ commentId: 1 });

module.exports = mongoose.model('Dm', dmSchema);
