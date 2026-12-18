'use strict';
const API = 'https://api.hevyapp.com';
const TOKEN_URL = 'https://hevy.com/api/token';

class HevyError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function tokenRequest(params) {
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.HEVY_CLIENT_ID,
      client_secret: process.env.HEVY_CLIENT_SECRET,
      ...params,
    }),
  });
  if (!r.ok) throw new HevyError(r.status, `token request failed (${r.status})`);
  return r.json();
}

const exchangeCode = (code) => tokenRequest({ grant_type: 'authorization_code', code });
const refreshTokens = (refresh_token) => tokenRequest({ grant_type: 'refresh_token', refresh_token });

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

async function getJson(path, token, attempt = 0) {
  const r = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 429 && attempt < 3) {
    await sleep(800 * (attempt + 1));
    return getJson(path, token, attempt + 1);
  }
  if (!r.ok) throw new HevyError(r.status, `Hevy API error (${r.status}) on ${path}`);
  return r.json();
}

// Reads the newest workouts first, up to `max`. Pages are fetched in small parallel batches.
async function fetchWorkouts(token, max = 300) {
  const pageSize = 10;
  const first = await getJson(`/v1/workouts?page=1&pageSize=${pageSize}`, token);
  const pageCount = Math.min(first.page_count || 1, Math.ceil(max / pageSize));
  let all = [...(first.workouts || [])];
  for (let p = 2; p <= pageCount; p += 4) {
    const batch = [];
    for (let q = p; q < p + 4 && q <= pageCount; q++) {
      batch.push(getJson(`/v1/workouts?page=${q}&pageSize=${pageSize}`, token));
    }
    for (const res of await Promise.all(batch)) all = all.concat(res.workouts || []);
  }
  return { workouts: all, total: first.page_count ? undefined : all.length };
}

module.exports = { exchangeCode, refreshTokens, fetchWorkouts, HevyError };
