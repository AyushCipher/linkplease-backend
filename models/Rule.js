const mongoose = require('mongoose');

const ruleSchema = new mongoose.Schema({
  ruleId: { type: String, required: true, unique: true },
  keyword: { type: String, required: true },
  keywordLower: { type: String, required: true },
  dmMessage: { type: String, required: true }
}, { timestamps: true });

module.exports = mongoose.model('Rule', ruleSchema);
