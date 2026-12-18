'use strict';
(function () {
  const $ = (s) => document.querySelector(s);
  const SVG = 'http://www.w3.org/2000/svg';
  const STATUS = { progressing: 'On track', steady: 'Steady', plateau: 'Plateau', regressing: 'Slipping' };
  const fmtDate = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const fmtKg = (n) => `${Math.round(n * 10) / 10} kg`;

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') e.className = v;
      else e.setAttribute(k, v);
    }
    for (const kid of kids) if (kid != null) e.append(kid);
    return e;
  }
  function s(tag, attrs, text) {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    return e;
  }

  function show(id) {
    for (const x of ['landing', 'loading', 'dash']) $('#' + x).hidden = x !== id;
  }

  function sparkline(series) {
    const w = 120, hgt = 40, pad = 4;
    const svg = s('svg', { viewBox: `0 0 ${w} ${hgt}`, width: w, height: hgt, role: 'img', class: 'spark' });
    const ys = series.map((p) => p[1]);
    const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
    const t0 = series[0][0], tSpan = series[series.length - 1][0] - t0 || 1;
    const pts = series.map(([t, y]) => [pad + ((t - t0) / tSpan) * (w - 2 * pad), hgt - pad - ((y - lo) / span) * (hgt - 2 * pad)]);
    svg.append(s('title', {}, `Estimated 1RM trend, from ${lo} to ${hi} kg`));
    svg.append(s('polyline', { points: pts.map((p) => p.join(',')).join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': 2, opacity: 0.7 }));
    const last = pts[pts.length - 1];
    svg.append(s('circle', { cx: last[0], cy: last[1], r: 3, fill: 'currentColor' }));
    return svg;
  }

  function weeklyChart(weekly) {
    const W = 600, H = 170, padL = 12, padB = 28, padT = 22;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
    svg.append(s('title', {}, 'Working sets per week for the last 12 weeks'));
    const max = Math.max(10, ...weekly.map((w) => w.sets));
    const bw = (W - padL * 2) / weekly.length;
    weekly.forEach((w, i) => {
      const bh = ((H - padT - padB) * w.sets) / max;
      const x = padL + i * bw + 5;
      const y = H - padB - bh;
      svg.append(s('rect', { x, y, width: bw - 10, height: Math.max(bh, w.sets ? 1 : 0), rx: 3, fill: 'currentColor', opacity: w.partial ? 0.35 : 0.8 }));
      svg.append(s('text', { x: x + (bw - 10) / 2, y: y - 5, 'text-anchor': 'middle', 'font-size': 11, fill: 'currentColor' }, String(w.sets)));
      if (i % 2 === 0) svg.append(s('text', { x: x + (bw - 10) / 2, y: H - 9, 'text-anchor': 'middle', 'font-size': 10, fill: 'currentColor', opacity: 0.7 }, fmtDate(w.week)));
    });
    const wrap = h('div', { class: 'chart' });
    wrap.append(svg);
    return wrap;
  }

  function render(data) {
    $('#who').hidden = !data.user;
    if (data.user) $('#who').textContent = data.user;
    $('#logout').hidden = data.demo;
    $('#demoBanner').hidden = !data.demo;

    const sum = data.summary;
    const cards = $('#summary');
    cards.replaceChildren(
      ...[
        [sum.workouts, 'workouts analysed'],
        [sum.sessionsPerWeek, 'sessions per week (last 4 weeks)'],
        [data.exercises.filter((e) => e.status === 'plateau' || e.status === 'regressing').length, 'lifts that need a change'],
        [data.exercises.filter((e) => e.status === 'progressing').length, 'lifts on track'],
      ].map(([n, l]) => h('div', { class: 'card' }, h('div', { class: 'num' }, String(n)), h('div', { class: 'lbl' }, l)))
    );

    const fat = $('#fatigue');
    fat.hidden = !data.fatigue.flag;
    if (data.fatigue.flag) fat.replaceChildren(h('strong', {}, 'Fatigue signal. '), data.fatigue.reason + ' Consider an easier week.');

    const lifts = $('#lifts');
    lifts.replaceChildren(
      ...data.exercises.map((e) => {
        const left = h('div', {});
        left.append(h('h3', {}, e.title, h('span', { class: `badge ${e.status}` }, STATUS[e.status])));
        left.append(
          h('p', { class: 'meta' }, `Best estimated 1RM ${fmtKg(e.bestE1rm)} (${fmtKg(e.best.weight)} x ${e.best.reps}, ${fmtDate(e.best.t)}). Last: ${fmtKg(e.last.weight)} x ${e.last.reps}.`)
        );
        left.append(h('p', { class: 'advice' }, e.advice));
        if (e.prediction) {
          left.append(
            h('p', { class: 'pred' }, `Estimate: about ${fmtKg(e.prediction.targetE1rm)} estimated 1RM around ${fmtDate(e.prediction.date)} if the trend holds (${e.prediction.confidence} confidence, based on the last 8 sessions).`)
          );
        }
        return h('article', { class: 'lift' }, left, e.series.length > 1 ? sparkline(e.series) : null);
      })
    );
    $('#empty').hidden = data.exercises.length > 0;
    $('#ics').hidden = data.exercises.length === 0;

    $('#chart').replaceChildren(weeklyChart(data.weekly).firstChild);
    $('#notes').replaceChildren(...data.notes.map((n) => h('li', {}, n)));
    show('dash');
    window.__data = data;
  }

  // ---- calendar file -------------------------------------------------------
  const pad2 = (n) => String(n).padStart(2, '0');
  const icsEscape = (t) => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const icsLocal = (d) => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`;
  const icsUtc = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');

  function buildIcs(data) {
    const times = data.summary.recentSessionTimes.map((t) => new Date(t));
    const counts = new Array(7).fill(0);
    times.forEach((d) => counts[d.getDay()]++);
    const n = Math.max(1, Math.min(6, Math.round(data.summary.sessionsPerWeek) || 3));
    const days = counts.map((c, d) => [c, d]).sort((a, b) => b[0] - a[0]).slice(0, n).filter((x) => x[0] > 0).map((x) => x[1]);
    const mins = times.map((d) => d.getHours() * 60 + d.getMinutes()).sort((a, b) => a - b);
    const start = mins.length ? Math.round(mins[Math.floor(mins.length / 2)] / 15) * 15 : 18 * 60;
    const focus = data.exercises.filter((e) => e.status !== 'progressing').slice(0, 3);
    const desc = focus.length
      ? 'What to try today:\n' + focus.map((e) => `${e.title}: ${e.advice}`).join('\n')
      : 'All tracked lifts are on track. Add a rep or 2.5 kg where it feels good.';

    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Spotter for Hevy//EN', 'CALSCALE:GREGORIAN'];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 1; i <= 14; i++) {
      const day = new Date(today.getTime());
      day.setDate(today.getDate() + i);
      if (!days.includes(day.getDay())) continue;
      const from = new Date(day.getTime());
      from.setHours(Math.floor(start / 60), start % 60, 0, 0);
      const to = new Date(from.getTime() + (data.summary.typicalMinutes || 60) * 60000);
      lines.push(
        'BEGIN:VEVENT',
        `UID:${icsUtc(from)}-${i}@spotter-for-hevy`,
        `DTSTAMP:${icsUtc(new Date())}`,
        `DTSTART:${icsLocal(from)}`,
        `DTEND:${icsLocal(to)}`,
        `SUMMARY:${icsEscape('Gym session')}`,
        `DESCRIPTION:${icsEscape(desc)}`,
        'END:VEVENT'
      );
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  function downloadIcs() {
    const blob = new Blob([buildIcs(window.__data)], { type: 'text/calendar' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'spotter-plan.ics' });
    document.body.append(a);
    a.click();
    a.remove();
  }

  // ---- loading -------------------------------------------------------------
  async function load(demo) {
    show('loading');
    try {
      const r = await fetch(demo ? '/api/insights?demo=1' : '/api/insights', { credentials: 'same-origin' });
      if (r.status === 401) return show('landing');
      if (!r.ok) throw new Error('bad status');
      render(await r.json());
    } catch {
      show('landing');
      const e = $('#error');
      e.hidden = false;
      e.textContent = 'Could not load your workouts right now. Please try again in a minute.';
    }
  }

  const ERRORS = {
    denied: 'You chose not to connect. Nothing was read.',
    state: 'The sign-in could not be verified. Please try again.',
    token: 'Hevy did not accept the sign-in. Please try again.',
  };

  $('#demo').addEventListener('click', () => load(true));
  $('#ics').addEventListener('click', downloadIcs);

  const params = new URLSearchParams(location.search);
  if (params.get('error')) {
    show('landing');
    const e = $('#error');
    e.hidden = false;
    e.textContent = ERRORS[params.get('error')] || 'Something went wrong. Please try again.';
    history.replaceState(null, '', '/');
  } else {
    load(false);
  }
})();
