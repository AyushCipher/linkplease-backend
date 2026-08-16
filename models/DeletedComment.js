const mongoose = require('mongoose');

// Tracks comment_ids we've seen a comment.deleted event for. Because
// delivery order isn't guaranteed, this can be written before the matching
// comment.created ever arrives -- the created-side handler checks this
// collection before claiming/sending, not the other way around.
const deletedCommentSchema = new mongoose.Schema({
  commentId: { type: String, required: true, unique: true }
}, { timestamps: true });

module.exports = mongoose.model('DeletedComment', deletedCommentSchema);
