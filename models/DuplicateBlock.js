const mongoose = require('mongoose');

// One row per DM we correctly chose not to send. Unlike a mutable counter,
// this is queried live the same way sent/failed/queued are (countDocuments
// over real rows), and it doubles as an audit trail: reason distinguishes
// "the exact same event was redelivered" from "a different comment from
// this user already matched this rule."
const duplicateBlockSchema = new mongoose.Schema({
  reason: { type: String, enum: ['event_redelivered', 'already_claimed'], required: true },
  ruleId: { type: String, required: true },
  userId: { type: String, required: true },
  commentId: { type: String, required: true }
}, { timestamps: true });

module.exports = mongoose.model('DuplicateBlock', duplicateBlockSchema);
