const Rule = require('../models/Rule');
const RuleMatch = require('../models/RuleMatch');
const DeletedComment = require('../models/DeletedComment');
const Dm = require('../models/Dm');
const { increment } = require('../models/Counter');

async function processEvent(event) {
  if (event.eventType === 'comment.deleted') {
    return handleDeleted(event);
  }
  if (event.eventType === 'comment.created') {
    return handleCreated(event);
  }
  // Unrecognized event types are ignored rather than rejected -- the API
  // contract only documents these two, and we'd rather no-op on something
  // new than crash the worker.
}

async function handleDeleted(event) {
  const commentId = event.commentId;
  if (!commentId) return;

  try {
    await DeletedComment.create({ commentId });
  } catch (err) {
    if (err.code === 11000) return; // already recorded, nothing new to do
    throw err;
  }

  // Only cancel DMs that haven't been sent to the provider yet. Once a DM
  // is 'queued' (provider already accepted it) we can't unsend it.
  await Dm.updateMany(
    { commentId, status: 'pending' },
    { $set: { status: 'cancelled' } }
  );
}

async function handleCreated(event) {
  const { commentId, fromUserId, text } = event;
  if (!commentId || !fromUserId || typeof text !== 'string') return;

  // Checked before claiming so a comment deleted before we ever process it
  // doesn't burn the user's one shot at this rule -- see FAILURES.md for
  // the narrow race that can still slip through here.
  const alreadyDeleted = await DeletedComment.findOne({ commentId });
  if (alreadyDeleted) return;

  const rules = await Rule.find({});
  const lowerText = text.toLowerCase();
  const matchedRules = rules.filter((rule) => lowerText.includes(rule.keywordLower));

  for (const rule of matchedRules) {
    await tryClaimAndQueue(rule, fromUserId, commentId);
  }
}

async function tryClaimAndQueue(rule, userId, commentId) {
  try {
    await RuleMatch.create({ ruleId: rule.ruleId, userId, commentId });
  } catch (err) {
    if (err.code === 11000) {
      // This user already has (or is getting) a DM for this rule --
      // either a redelivered event, or a different comment that matched
      // the same rule from the same user.
      await increment('duplicates_blocked');
      return;
    }
    throw err;
  }

  await Dm.create({
    ruleId: rule.ruleId,
    userId,
    commentId,
    message: rule.dmMessage,
    status: 'pending',
    nextActionAt: new Date()
  });
}

module.exports = { processEvent };
