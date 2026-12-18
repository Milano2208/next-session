'use strict';
const { seal, open, parseCookies, setCookie, clearCookie } = require('../lib/session');
const { refreshTokens, fetchWorkouts } = require('../lib/hevy');
const { analyze } = require('../lib/insights');
const { demoWorkouts } = require('../lib/demo');

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.searchParams.get('demo') === '1') {
    return send(res, 200, { demo: true, user: null, ...analyze(demoWorkouts()) });
  }

  const cookies = parseCookies(req.headers.cookie);
  const a = cookies.hv_a && open(cookies.hv_a);
  const r = cookies.hv_r && open(cookies.hv_r);
  let access = a ? JSON.parse(a) : null;
  const refresh = r ? JSON.parse(r) : null;

  try {
    if ((!access || access.exp - 60000 < Date.now()) && refresh) {
      // Refresh tokens work once, so the new one is saved straight away.
      const t = await refreshTokens(refresh.rt);
      access = { at: t.access_token, exp: Date.now() + (t.expires_in || 3600) * 1000, user: access ? access.user : null };
      setCookie(res, 'hv_a', seal(JSON.stringify(access)), 3600);
      setCookie(res, 'hv_r', seal(JSON.stringify({ rt: t.refresh_token })), 60 * 60 * 24 * 30);
    }
    if (!access) return send(res, 401, { error: 'not_connected' });

    const { workouts } = await fetchWorkouts(access.at);
    return send(res, 200, { demo: false, user: access.user, ...analyze(workouts) });
  } catch (e) {
    if (e.status === 401 || e.status === 400 || e.status === 403) {
      clearCookie(res, 'hv_a');
      clearCookie(res, 'hv_r');
      return send(res, 401, { error: 'not_connected' });
    }
    return send(res, 502, { error: 'hevy_unavailable' });
  }
};
