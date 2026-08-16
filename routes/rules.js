const express = require('express');
const crypto = require('crypto');
const Rule = require('../models/Rule');

const router = express.Router();

router.post('/', async (req, res) => {
  const { keyword, dm_message } = req.body || {};

  if (typeof keyword !== 'string' || !keyword.trim() ||
      typeof dm_message !== 'string' || !dm_message.trim()) {
    return res.status(400).json({ error: 'invalid_request', detail: 'keyword and dm_message are required strings' });
  }

  const rule = await Rule.create({
    ruleId: crypto.randomUUID(),
    keyword,
    keywordLower: keyword.toLowerCase(),
    dmMessage: dm_message
  });

  res.status(201).json({
    rule_id: rule.ruleId,
    keyword: rule.keyword,
    dm_message: rule.dmMessage
  });
});

module.exports = router;
