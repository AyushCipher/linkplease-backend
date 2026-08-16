const mongoose = require('mongoose');

// The compound unique index on (ruleId, userId) is the real "never DM the
// same user twice for the same rule" guarantee. It's independent of event
// dedup: a user commenting the keyword twice from two *different* comments
// produces two different event_ids, so event-level dedup wouldn't catch it.
// Inserting a claim doc here is atomic, so if two workers process two
// comments from the same user concurrently, only one insert can win.
const ruleMatchSchema = new mongoose.Schema({
  ruleId: { type: String, required: true },
  userId: { type: String, required: true },
  commentId: { type: String, required: true }
}, { timestamps: true });

ruleMatchSchema.index({ ruleId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('RuleMatch', ruleMatchSchema);
