const mongoose = require('mongoose');

// A single-document counter for stats that aren't naturally derivable by
// counting rows in another collection (e.g. duplicates_blocked -- a
// blocked duplicate leaves no row of its own, just a failed claim
// attempt). findOneAndUpdate with $inc is atomic, so concurrent webhook
// handlers incrementing this at once won't lose updates the way a
// read-modify-write in application code would.
const counterSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  value: { type: Number, default: 0 }
});

const Counter = mongoose.model('Counter', counterSchema);

async function increment(name, by = 1) {
  const doc = await Counter.findOneAndUpdate(
    { name },
    { $inc: { value: by } },
    { upsert: true, new: true }
  );
  return doc.value;
}

async function getValue(name) {
  const doc = await Counter.findOne({ name });
  return doc ? doc.value : 0;
}

module.exports = { Counter, increment, getValue };
