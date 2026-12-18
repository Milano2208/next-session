'use strict';
// Deterministic sample workouts so anyone can try the app without connecting an account.
const DAY = 86400000;
const WEEK = 7 * DAY;

function mondayOf(t) {
  const d = new Date(t);
  const offset = (d.getUTCDay() + 6) % 7;
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime() - offset * DAY;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const LIFTS = {
  bench: { id: 'demo-bench', title: 'Bench Press (Barbell)', reps: 6, weight: (w) => 60 + 1.25 * Math.min(w, 8) },
  squat: { id: 'demo-squat', title: 'Squat (Barbell)', reps: 6, weight: (w) => 70 + 2.5 * w },
  deadlift: { id: 'demo-deadlift', title: 'Deadlift (Barbell)', reps: 5, weight: (w) => (w <= 10 ? 90 + 2.5 * w : 115 - 4 * (w - 10)) },
  ohp: { id: 'demo-ohp', title: 'Overhead Press (Barbell)', reps: 8, weight: (w) => 30 + 1.25 * Math.floor(w / 2) },
  row: { id: 'demo-row', title: 'Bent Over Row (Barbell)', reps: 8, weight: (w) => 50 + 2.5 * Math.min(w, 12) },
  pulldown: { id: 'demo-pulldown', title: 'Lat Pulldown (Cable)', reps: 10, weight: (w) => 45 + 1.25 * w },
};

function demoWorkouts(now = Date.now()) {
  const rand = rng(42);
  const out = [];
  const base = mondayOf(now) - 16 * WEEK;
  const dayPlan = [
    { day: 0, lifts: ['bench', 'row', 'ohp'] },
    { day: 2, lifts: ['squat', 'deadlift', 'pulldown'] },
    { day: 4, lifts: ['bench', 'row', 'ohp'] },
  ];
  for (let w = 0; w < 16; w++) {
    for (const plan of dayPlan) {
      const start = base + w * WEEK + plan.day * DAY + 18 * 3600000;
      const extra = w >= 14 ? 1 : 0; // a bit more volume in the last two weeks
      const exercises = plan.lifts.map((name, index) => {
        const L = LIFTS[name];
        const weight = Math.round(L.weight(w) / 1.25) * 1.25;
        const sets = [{ index: 0, type: 'warmup', weight_kg: Math.round((weight * 0.5) / 2.5) * 2.5, reps: 8 }];
        const n = 3 + extra;
        for (let i = 0; i < n; i++) {
          const reps = L.reps - (i === n - 1 && rand() < 0.5 ? 1 : 0);
          sets.push({ index: i + 1, type: 'normal', weight_kg: weight, reps });
        }
        return { index, title: L.title, exercise_template_id: L.id, sets };
      });
      out.push({
        id: `demo-${w}-${plan.day}`,
        title: 'Sample workout',
        start_time: new Date(start).toISOString(),
        end_time: new Date(start + 62 * 60000).toISOString(),
        exercises,
      });
    }
  }
  return out;
}

module.exports = { demoWorkouts };
