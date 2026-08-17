const crypto = require('crypto');
const { recordSigFailure } = require('../services/debugStore');

// The signature is HMAC-SHA256 of the raw request body, using the API key
// as the secret. We compare with timingSafeEqual (not ===) so response
// timing doesn't leak how many leading bytes of a forged signature matched.
function verifySignature(req, res, next) {
  const header = req.get('X-PseudoGram-Signature') || '';
  const secret = process.env.PSEUDOGRAM_API_KEY;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(req.rawBody || Buffer.alloc(0))
    .digest('hex');

  const provided = header.startsWith('sha256=') ? header.slice('sha256='.length) : header;

  const expectedBuf = Buffer.from(expected, 'hex');
  const providedBuf = Buffer.from(provided, 'hex');

  const valid = expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!valid) {
    recordSigFailure({
      headerPresent: Boolean(req.get('X-PseudoGram-Signature')),
      contentType: req.get('Content-Type'),
      rawBodyLength: req.rawBody ? req.rawBody.length : null,
      expectedPrefix: expected.slice(0, 8),
      providedPrefix: provided.slice(0, 8),
      // Diagnostic only: never records the secret itself, just enough to
      // detect a length/whitespace mismatch against what's expected.
      secretLength: secret ? secret.length : 0,
      secretHash: crypto.createHash('sha256').update(secret || '').digest('hex').slice(0, 12),
      rawBodyPreview: req.rawBody ? req.rawBody.toString('utf8').slice(0, 300) : null
    });
    return res.status(401).json({ error: 'invalid_signature' });
  }

  next();
}

module.exports = verifySignature;
