'use strict';
// Turns a list of Hevy workouts into plateau / trend / fatigue insights.
// Pure functions, no network. Estimates are labelled as estimates in the output.

const DAY = 86400000;
const WEEK = 7 * DAY;

const r1 = (x) => Math.round(x * 10) / 10;
const epley = (weight, reps) => (reps <= 1 ? weight : weight * (1 + reps / 30));

function mondayOf(t) {
  const d = new Date(t);
  const offset = (d.getUTCDay() + 6) % 7;
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime() - offset * DAY;
}

function regress(points) {
  const n = points.length;
  const mx = points.reduce((s, p) => s + p[0], 0) / n;
  const my = points.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (const [x, y] of points) {
    sxx += (x - mx) ** 2;
    sxy += (x - mx) * (y - my);
    syy += (y - my) ** 2;
  }
  if (sxx === 0) return { slope: 0, intercept: my, r2: 0 };
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r2: syy === 0 ? 0 : (sxy * sxy) / (sxx * syy) };
}

function collect(workouts) {
  const sessions = (workouts || [])
    .filter((w) => w && Number.isFinite(Date.parse(w.start_time)))
    .map((w) => ({
      t: Date.parse(w.start_time),
      end: Date.parse(w.end_time),
      exercises: Array.isArray(w.exercises) ? w.exercises : [],
    }))
    .sort((a, b) => a.t - b.t);

  const exercises = new Map();
  const weekly = new Map();

  for (const s of sessions) {
    const wk = mondayOf(s.t);
    const row = weekly.get(wk) || { week: wk, sessions: 0, sets: 0, tonnage: 0 };
    row.sessions += 1;

    for (const e of s.exercises) {
      const key = e.exercise_template_id || e.title;
      if (!key) continue;
      let rec = exercises.get(key);
      if (!rec) {
        rec = { key, title: e.title || 'Exercise', sessions: [] };
        exercises.set(key, rec);
      }
      let best = null;
      let sets = 0;
      for (const st of e.sets || []) {
        if (st.type === 'warmup') continue;
        const reps = Number(st.reps);
        const w = Number(st.weight_kg);
        if (reps > 0 || st.duration_seconds > 0 || st.distance_meters > 0) {
          sets += 1;
          row.sets += 1;
        }
        if (w > 0 && reps > 0) {
          row.tonnage += w * reps;
          if (reps <= 12) {
            const est = epley(w, reps);
            if (!best || est > best.e1rm) best = { e1rm: est, weight: w, reps };
          }
        }
      }
      if (sets > 0) rec.sessions.push({ t: s.t, sets, best });
    }
    weekly.set(wk, row);
  }
  return { sessions, exercises, weekly };
}

function adviceFor(status, info) {
  const { best, last, sinceBest, daysSince, pctBelow } = info;
  switch (status) {
    case 'regressing':
      return `Your last sessions sit about ${pctBelow}% below your best. Take one lighter week (about 60% of your usual sets at the same weight) and check sleep and food before adding load.`;
    case 'plateau':
      return best.reps <= 5
        ? `No new best in ${sinceBest} sessions (${Math.round(daysSince)} days). Try 3 weeks of 3x8 at about ${Math.round((best.weight * 0.8) / 2.5) * 2.5} kg, then test your heavy set again.`
        : `No new best in ${sinceBest} sessions (${Math.round(daysSince)} days). Add one extra set, or go up 2.5 kg and drop to 5 to 6 reps.`;
    case 'steady':
      return `Close to your best. Keep ${last.weight} kg and aim for one more rep on your top set next session.`;
    default:
      return `On track. Next session try ${last.weight + 2.5} kg for ${last.reps} reps, or ${last.reps + 1} reps at ${last.weight} kg.`;
  }
}

const ORDER = { regressing: 0, plateau: 1, steady: 2, progressing: 3 };

function analyseExercise(rec, now) {
  const data = rec.sessions.filter((s) => s.best);
  if (data.length < 5) return null;
  const lastS = data[data.length - 1];
  if (now - lastS.t > 90 * DAY) return null;

  const max = Math.max(...data.map((s) => s.best.e1rm));
  // The best level counts from the first session that reached it (within 1%).
  // Matching it again later is not progress.
  const bi = data.findIndex((s) => s.best.e1rm >= max * 0.99);
  const bestS = data[bi];
  const sinceBest = data.length - 1 - bi;
  const daysSince = (now - bestS.t) / DAY;

  const recent = data.slice(-8);
  const spanWeeks = (lastS.t - recent[0].t) / WEEK;
  let reg = null;
  if (recent.length >= 5 && spanWeeks >= 3) {
    reg = regress(recent.map((s) => [(s.t - recent[0].t) / WEEK, s.best.e1rm]));
  }

  const lastAvg = data.slice(-3).reduce((s, x) => s + x.best.e1rm, 0) / Math.min(3, data.length);
  let status = 'steady';
  if (sinceBest <= 1 || daysSince < 14) status = 'progressing';
  else if (lastAvg < max * 0.93 && sinceBest >= 3) status = 'regressing';
  else if (sinceBest >= 4 && daysSince >= 21) status = 'plateau';

  let prediction = null;
  if (reg && reg.slope > 0.05 && reg.r2 >= 0.3 && (status === 'progressing' || status === 'steady')) {
    const target = Math.ceil((max + 2.5) / 2.5) * 2.5;
    const fitNow = reg.intercept + reg.slope * spanWeeks;
    const weeks = Math.max(0, (target - fitNow) / reg.slope);
    if (weeks <= 12) {
      prediction = {
        targetE1rm: target,
        inWeeks: Math.round(weeks * 10) / 10,
        date: now + weeks * WEEK,
        confidence: reg.r2 >= 0.6 ? 'medium' : 'low',
      };
    }
  }

  const info = {
    best: bestS.best,
    last: lastS.best,
    sinceBest,
    daysSince,
    pctBelow: Math.max(0, Math.round((1 - lastAvg / max) * 100)),
  };

  return {
    key: rec.key,
    title: rec.title,
    sessions: data.length,
    status,
    bestE1rm: r1(max),
    best: { weight: bestS.best.weight, reps: bestS.best.reps, t: bestS.t },
    last: { weight: lastS.best.weight, reps: lastS.best.reps, t: lastS.t },
    sinceBest,
    daysSinceBest: Math.round(daysSince),
    slopePerWeek: reg ? r1(reg.slope) : null,
    r2: reg ? Math.round(reg.r2 * 100) / 100 : null,
    prediction,
    advice: adviceFor(status, info),
    series: data.slice(-30).map((s) => [s.t, r1(s.best.e1rm)]),
  };
}

function analyze(workouts, now = Date.now()) {
  const { sessions, exercises, weekly } = collect(workouts);
  const thisWeek = mondayOf(now);

  const weeklyOut = [];
  for (let i = 11; i >= 0; i--) {
    const wk = thisWeek - i * WEEK;
    const row = weekly.get(wk) || { sessions: 0, sets: 0, tonnage: 0 };
    weeklyOut.push({ week: wk, sessions: row.sessions, sets: row.sets, tonnage: Math.round(row.tonnage), partial: i === 0 });
  }

  const avgSets = (from, to) => {
    let sum = 0;
    for (let i = from; i <= to; i++) sum += (weekly.get(thisWeek - i * WEEK) || { sets: 0 }).sets;
    return sum / (to - from + 1);
  };
  const recentSets = avgSets(1, 2);
  const baseSets = avgSets(3, 6);

  const list = [];
  for (const rec of exercises.values()) {
    const a = analyseExercise(rec, now);
    if (a) list.push(a);
  }
  list.sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.sessions - a.sessions);

  const regressingNow = list.filter((e) => e.status === 'regressing' && now - e.last.t < 21 * DAY).length;
  const sets20 = baseSets > 0 && recentSets >= baseSets * 1.2;
  const fatigue = {
    flag: sets20 && regressingNow >= 1,
    recentSetsPerWeek: r1(recentSets),
    baseSetsPerWeek: r1(baseSets),
    regressingLifts: regressingNow,
    reason:
      sets20 && regressingNow >= 1
        ? `Your weekly sets went from about ${r1(baseSets)} to ${r1(recentSets)} while ${regressingNow} lift${regressingNow > 1 ? 's' : ''} slipped below the best. That pattern can mean fatigue, but it can also be a bad week.`
        : null,
  };

  const recentTimes = sessions.filter((s) => now - s.t < 12 * WEEK);
  const durations = recentTimes.map((s) => (s.end - s.t) / 60000).filter((m) => m > 10 && m < 240).sort((a, b) => a - b);
  const perWeek = (() => {
    let n = 0;
    for (let i = 1; i <= 4; i++) n += (weekly.get(thisWeek - i * WEEK) || { sessions: 0 }).sessions;
    return r1(n / 4);
  })();

  return {
    generatedAt: now,
    summary: {
      workouts: sessions.length,
      firstWorkout: sessions.length ? sessions[0].t : null,
      lastWorkout: sessions.length ? sessions[sessions.length - 1].t : null,
      sessionsPerWeek: perWeek,
      typicalMinutes: durations.length ? Math.round(durations[Math.floor(durations.length / 2)]) : 60,
      recentSessionTimes: recentTimes.map((s) => s.t),
    },
    weekly: weeklyOut,
    fatigue,
    exercises: list.slice(0, 12),
    notes: [
      'Strength is estimated from working sets of 12 reps or fewer (Epley formula). Warm-ups are ignored.',
      'An exercise needs at least 5 logged sessions with weight to be analysed. Bodyweight-only work is not scored.',
      'Predictions need a clear upward trend and are never more than a rough guide.',
    ],
  };
}

module.exports = { analyze, collect, analyseExercise, epley, mondayOf };
