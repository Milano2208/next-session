'use strict';
const assert = require('assert');
const { analyze } = require('../lib/insights');
const { demoWorkouts } = require('../lib/demo');

const now = Date.now();
const out = analyze(demoWorkouts(now), now);
const by = (name) => out.exercises.find((e) => e.title.startsWith(name));

assert.strictEqual(out.summary.workouts, 48, 'demo has 16 weeks x 3 sessions');
assert.strictEqual(by('Bench').status, 'plateau', 'bench stalls after week 8');
assert.strictEqual(by('Deadlift').status, 'regressing', 'deadlift drops after week 10');
assert.strictEqual(by('Squat').status, 'progressing', 'squat keeps going up');
assert.ok(by('Squat').prediction, 'squat has a PR estimate');
assert.ok(by('Squat').prediction.inWeeks <= 12);
assert.ok(out.fatigue.flag, 'extra volume plus a regressing lift raises the flag');
assert.strictEqual(out.weekly.length, 12);

// sparse / odd data must not crash
assert.doesNotThrow(() => analyze([], now));
assert.doesNotThrow(() => analyze([{ start_time: 'nope' }, null, { start_time: new Date().toISOString() }], now));
assert.strictEqual(analyze([], now).exercises.length, 0);

console.log('all insight tests passed');
for (const e of out.exercises) console.log(`${e.title}: ${e.status}, best e1RM ${e.bestE1rm}, ${e.advice}`);
