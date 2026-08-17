require('dotenv').config();
const express = require('express');
const { connectDb } = require('./config/db');
const rulesRouter = require('./routes/rules');
const webhookRouter = require('./routes/webhook');
const statsRouter = require('./routes/stats');
const dmWorker = require('./workers/dmWorker');
const { getSigFailures } = require('./services/debugStore');

const app = express();

// verify() captures the raw request body bytes before JSON parsing mutates them.
// The webhook signature is an HMAC over the exact raw bytes we received, so we
// need this buffer around later even though we also want the parsed req.body.
app.use(express.json({
  verify: (req, res, buf) => {
    req.rawBody = buf;
  }
}));

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/rules', rulesRouter);
app.use('/webhook', webhookRouter);
app.use('/stats', statsRouter);

// Temporary, for diagnosing the deployed signature mismatch -- remove once resolved.
app.get('/debug/sig-failures', (req, res) => {
  res.json(getSigFailures());
});

const PORT = process.env.PORT || 3000;

async function start() {
  await connectDb();
  dmWorker.start();
  app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});

module.exports = app;
