const axios = require('axios');

function client() {
  return axios.create({
    baseURL: process.env.PSEUDOGRAM_BASE_URL,
    headers: { 'X-API-Key': process.env.PSEUDOGRAM_API_KEY }
  });
}

async function sendDm({ recipientUserId, message, commentId, idempotencyKey }) {
  return client().post('/v1/dm/send', {
    recipient_user_id: recipientUserId,
    message,
    comment_id: commentId
  }, {
    headers: { 'Idempotency-Key': idempotencyKey }
  });
}

async function getDm(dmId) {
  return client().get(`/v1/dm/${dmId}`);
}

module.exports = { sendDm, getDm };
