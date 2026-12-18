'use strict';
const { seal, parseCookies, setCookie, clearCookie, redirect } = require('../lib/session');
const { exchangeCode } = require('../lib/hevy');

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const cookies = parseCookies(req.headers.cookie);
  clearCookie(res, 'hv_state');

  if (url.searchParams.get('error')) return redirect(res, '/?error=denied');

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!code || !state || state !== cookies.hv_state) return redirect(res, '/?error=state');

  try {
    const t = await exchangeCode(code);
    const exp = Date.now() + (t.expires_in || 3600) * 1000;
    setCookie(res, 'hv_a', seal(JSON.stringify({ at: t.access_token, exp, user: t.username || null })), 3600);
    setCookie(res, 'hv_r', seal(JSON.stringify({ rt: t.refresh_token })), 60 * 60 * 24 * 30);
    redirect(res, '/?connected=1');
  } catch {
    redirect(res, '/?error=token');
  }
};
