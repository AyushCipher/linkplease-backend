const express = require('express');
const Dm = require('../models/Dm');
const DuplicateBlock = require('../models/DuplicateBlock');

const router = express.Router();

router.get('/', async (req, res) => {
  const [sent, failed, queued, duplicatesBlocked] = await Promise.all([
    Dm.countDocuments({ status: 'delivered' }),
    Dm.countDocuments({ status: 'failed' }),
    Dm.countDocuments({ status: { $in: ['pending', 'queued'] } }),
    DuplicateBlock.countDocuments({})
  ]);

  res.json({
    sent,
    failed,
    queued,
    duplicates_blocked: duplicatesBlocked
  });
});

module.exports = router;
