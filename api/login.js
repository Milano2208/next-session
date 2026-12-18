'use strict';
const crypto = require('crypto');
const { setCookie, appUrl, redirect } = require('../lib/session');

module.exports = (req, res) => {
  if (!process.env.HEVY_CLIENT_ID) {
    res.statusCode = 500;
    return res.end('HEVY_CLIENT_ID is not configured');
  }
  const state = crypto.randomBytes(16).toString('hex');
  setCookie(res, 'hv_state', state, 600);
  const params = new URLSearchParams({
    client_id: process.env.HEVY_CLIENT_ID,
    redirect_uri: `${appUrl(req)}/api/callback`,
    state,
  });
  redirect(res, `https://hevy.com/oauth/authorize?${params}`);
};
