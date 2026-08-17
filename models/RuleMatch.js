const mongoose = require('mongoose');


const ruleMatchSchema = new mongoose.Schema({
  ruleId: { type: String, required: true },
  userId: { type: String, required: true },
  commentId: { type: String, required: true }
}, { timestamps: true });

ruleMatchSchema.index({ ruleId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('RuleMatch', ruleMatchSchema);
