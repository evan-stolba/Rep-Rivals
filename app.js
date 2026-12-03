// Rep Rivals — Phase 1 workout tracker. All data is stored on this device (localStorage).

const STORE_KEY = 'flex.v1'; // kept from the old name so saved workouts aren't lost

// ---------- State ----------
function defaultState() {
  return { version: 1, name: '', units: 'lb', restSeconds: 90, bodySex: 'male', bodyweight: '',
    gyms: [{ id: 'g1', name: 'My gym', equipment: [...ALL_EQUIPMENT] }], plan: null,
    deletedIds: [], cloudUser: '', customExercises: [], workouts: [], active: null };
}
function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && Array.isArray(s.workouts)) return Object.assign(defaultState(), s);
  } catch (e) { /* fall through */ }
  return defaultState();
}
let state = loadState();
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

let view = 'workout';
let rest = null;            // { end, total, alerted }
let picker = { q: '', group: 'All' };
let openHistory = null;     // workout id expanded in History
let cal = null;             // { y, m } month shown in the History calendar
let selDay = null;          // 'yyyy-m-d' day picked in the calendar
let bodyWeek = 0;           // 0 = this week, -1 = last week, ...
let bodyMuscle = null;      // muscle tapped on the body map
let openTier = null;        // lift expanded in the tiers list
let planEditing = false;    // showing the plan setup form over an existing plan
let draft = null;           // plan setup form values
let gymEditing = false;     // equipment checklist open
let swapTarget = null;      // { d, i } plan item being swapped
let openRecord = null;      // exercise id expanded in Records
let recordQuery = '';

// ---------- Helpers ----------
const $ = (sel) => document.querySelector(sel);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const fmtNum = (n) => (Math.round(n * 10) / 10).toLocaleString();
const e1rm = (w, r) => (r <= 1 ? w : w * (1 + r / 30)); // Epley estimate

function allExercises() { return EXERCISES.concat(state.customExercises); }
function getEx(id) { return allExercises().find((e) => e.id === id) || { id, name: 'Unknown exercise', muscles: {}, equipment: 'other' }; }
function isCardio(ex) { return ex.type === 'cardio'; }
function primaryGroup(ex) {
  if (isCardio(ex)) return 'Cardio';
  const top = Object.entries(ex.muscles).sort((a, b) => b[1] - a[1])[0];
  return top ? MUSCLE_GROUP[top[0]] : 'Other';
}
function fmtDur(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}
function fmtDate(ts) { return new Date(ts).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }
function startOfWeek() {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  return d.getTime();
}
function setLabel(ex, s) {
  if (isCardio(ex)) return `${fmtNum(num(s.minutes))} min${num(s.distance) ? ' · ' + fmtNum(num(s.distance)) + (state.units === 'kg' ? ' km' : ' mi') : ''}`;
  return num(s.weight) ? `${fmtNum(num(s.weight))} × ${num(s.reps)}` : `${num(s.reps)} reps`;
}
function workoutStats(w) {
  let sets = 0, volume = 0, prs = 0;
  w.entries.forEach((e) => e.sets.forEach((s) => {
    if (!s.done) return;
    sets++;
    if (!isCardio(getEx(e.exId))) volume += num(s.weight) * num(s.reps);
    if (s.pr) prs++;
  }));
  return { sets, volume, prs };
}

// Most recent finished session's sets for an exercise
function lastSession(exId) {
  for (let i = state.workouts.length - 1; i >= 0; i--) {
    const entry = state.workouts[i].entries.find((e) => e.exId === exId);
    if (entry) return entry.sets.filter((s) => s.done);
  }
  return null;
}

// All finished sets for an exercise, with their workout date
function historySets(exId) {
  const out = [];
  state.workouts.forEach((w) => w.entries.forEach((e) => {
    if (e.exId === exId) e.sets.forEach((s) => { if (s.done) out.push({ ...s, date: w.start, wid: w.id }); });
  }));
  return out;
}

// ---------- PR detection ----------
function checkPR(entry, set) {
  const ex = getEx(entry.exId);
  if (isCardio(ex)) return null;
  const past = historySets(entry.exId);
  if (!past.length) return null; // first time doing it: nothing to beat yet
  const earlierToday = entry.sets.filter((s) => s.done && s !== set);
  const pool = past.concat(earlierToday);
  const w = num(set.weight), r = num(set.reps);
  const bestW = Math.max(...pool.map((s) => num(s.weight)));
  const bestE = Math.max(...pool.map((s) => e1rm(num(s.weight), num(s.reps))));
  const bestRepsAt = (weight) => Math.max(0, ...pool.filter((s) => num(s.weight) === weight).map((s) => num(s.reps)));
  if (w > 0 && w > bestW) return 'Heaviest weight';
  if (w > 0 && e1rm(w, r) > bestE + 0.01) return 'Best estimated 1RM';
  if (r > bestRepsAt(w) && pool.some((s) => num(s.weight) === w)) return 'Rep PR';
  return null;
}

// Best lifts per exercise (finished workouts only)
function records() {
  const map = {};
  state.workouts.forEach((w) => w.entries.forEach((e) => {
    const ex = getEx(e.exId);
    e.sets.forEach((s) => {
      if (!s.done) return;
      const r = map[e.exId] || (map[e.exId] = { ex, sessions: new Set(), heavy: null, best: null, cardio: isCardio(ex) });
      r.sessions.add(w.id);
      if (r.cardio) {
        if (!r.heavy || num(s.distance) > num(r.heavy.distance)) r.heavy = { ...s, date: w.start };
        if (!r.best || num(s.minutes) > num(r.best.minutes)) r.best = { ...s, date: w.start };
      } else {
        if (!r.heavy || num(s.weight) > num(r.heavy.weight) || (num(s.weight) === num(r.heavy.weight) && num(s.reps) > num(r.heavy.reps))) r.heavy = { ...s, date: w.start };
        const est = e1rm(num(s.weight), num(s.reps));
        if (!r.best || est > r.best.est) r.best = { ...s, est, date: w.start };
      }
    });
  }));
  return Object.values(map).sort((a, b) => a.ex.name.localeCompare(b.ex.name));
}

// ---------- Strength tiers ----------
const TIERS = [
  { name: 'Small Fish', emoji: '🐟', color: '#8a8a96' },
  { name: 'Getting Hooked', emoji: '🎣', color: '#3fbf7f' },
  { name: 'Bigger Fish', emoji: '🐠', color: '#2fb7c4' },
  { name: 'Shark', emoji: '🦈', color: '#4f8cff' },
  { name: 'Apex Predator', emoji: '🐊', color: '#9b6bff' },
  { name: 'Kraken', emoji: '🐙', color: '#ff4040' },
  { name: 'The One Above All', emoji: '👑', color: '#ffc93c' }
];
// Where each tier starts, as a fraction of "elite" strength for that lift
const TIER_STEPS = [0, 0.25, 0.375, 0.5, 0.625, 0.75, 0.9];
// Elite estimated 1-rep max as a multiple of bodyweight (rough, based on common strength standards)
const STANDARDS = {
  bench_press: { male: 2.0, female: 1.3 },
  incline_bench: { male: 1.7, female: 1.1 },
  squat: { male: 2.75, female: 2.2 },
  front_squat: { male: 2.3, female: 1.8 },
  deadlift: { male: 3.0, female: 2.5 },
  rdl: { male: 2.5, female: 2.0 },
  ohp: { male: 1.35, female: 0.9 },
  barbell_row: { male: 1.75, female: 1.3 },
  hip_thrust: { male: 3.5, female: 3.0 }
};
// Bodyweight moves: tiers by best reps in one set
const REP_STANDARDS = {
  pull_up: { male: [0, 1, 5, 10, 15, 20, 25], female: [0, 1, 3, 6, 10, 14, 18] },
  chin_up: { male: [0, 1, 6, 11, 16, 21, 26], female: [0, 1, 3, 7, 11, 15, 19] },
  dips: { male: [0, 1, 8, 15, 22, 30, 40], female: [0, 1, 4, 8, 13, 18, 25] },
  push_up: { male: [0, 5, 15, 30, 45, 60, 80], female: [0, 2, 8, 18, 28, 40, 55] }
};
const tierRanked = (exId) => exId in STANDARDS || exId in REP_STANDARDS;

// Tier for one lift. includeActive also counts sets checked off in the workout in progress.
function tierInfo(exId, includeActive = false) {
  let sets = historySets(exId);
  if (includeActive && state.active) state.active.entries.forEach((e) => { if (e.exId === exId) sets = sets.concat(e.sets.filter((s) => s.done)); });
  if (!sets.length) return null;
  const sex = state.bodySex;
  if (REP_STANDARDS[exId]) {
    const steps = REP_STANDARDS[exId][sex];
    const best = Math.max(...sets.map((s) => num(s.reps)));
    let idx = 0; steps.forEach((t, i) => { if (best >= t) idx = i; });
    const next = steps[idx + 1];
    return {
      idx, best, kind: 'reps', bestLabel: `${best} reps`,
      progress: next ? (best - steps[idx]) / (next - steps[idx]) : 1,
      toNext: next ? `${next - best} more rep${next - best === 1 ? '' : 's'}` : null,
      ladder: steps.map((t) => `${t} reps`),
      score: Math.round((best / steps[6]) * 90)
    };
  }
  const bw = num(state.bodyweight);
  if (!bw) return { needsBw: true };
  const elite = STANDARDS[exId][sex];
  const best = Math.max(...sets.map((s) => e1rm(num(s.weight), num(s.reps))));
  const score = best / bw / elite;
  let idx = 0; TIER_STEPS.forEach((t, i) => { if (score >= t) idx = i; });
  const need = (i) => TIER_STEPS[i] * elite * bw;
  const next = TIER_STEPS[idx + 1];
  return {
    idx, best, kind: 'weight', bestLabel: `${fmtNum(Math.round(best))} ${state.units} est. 1RM`,
    progress: next ? (score - TIER_STEPS[idx]) / (next - TIER_STEPS[idx]) : 1,
    toNext: next ? `${fmtNum(Math.ceil(need(idx + 1) - best))} ${state.units} on your 1RM` : null,
    ladder: TIER_STEPS.map((_, i) => `${fmtNum(Math.round(need(i)))} ${state.units}`),
    ratio: best / bw,
    score: Math.round(score * 100)
  };
}

function tierBadge(idx, small) {
  const t = TIERS[idx];
  return `<span class="tier-badge${small ? ' small' : ''}" style="--tc:${t.color}">${tierIcon(idx, small ? 20 : 26)}${esc(t.name)}</span>`;
}

function renderTiers() {
  const lifts = [...new Set(state.workouts.flatMap((w) => w.entries.map((e) => e.exId)))].filter(tierRanked);
  const needsBw = !num(state.bodyweight);
  const infos = lifts.map((id) => ({ id, ex: getEx(id), t: tierInfo(id) })).filter((x) => x.t && !x.t.needsBw);
  const bwPrompt = `
    <label class="bw-row">Your bodyweight
      <input data-act="set-bw" inputmode="decimal" value="${esc(state.bodyweight || '')}" placeholder="e.g. 180"><span>${state.units}</span>
    </label>`;
  if (!lifts.length) {
    return `<section class="card tiers"><h3 class="tiers-title">Strength tiers</h3>
      <p class="note">Log one of the ranked lifts (bench, squat, deadlift, overhead press, barbell row, incline bench, front squat, RDL, hip thrust, pull-ups, chin-ups, dips or push-ups) to get your tier.</p>
      ${needsBw ? bwPrompt : ''}</section>`;
  }
  let overall = '';
  if (infos.length) {
    const avg = Math.floor(infos.reduce((n, x) => n + x.t.idx, 0) / infos.length);
    overall = `<div class="overall">${tierIcon(avg, 96)}<small>Overall · ${infos.length} lift${infos.length === 1 ? '' : 's'}</small><b style="color:${TIERS[avg].color}">${esc(TIERS[avg].name)}</b></div>`;
  }
  const rows = infos.sort((a, b) => b.t.idx - a.t.idx || b.t.progress - a.t.progress).map(({ id, ex, t }) => {
    const open = openTier === id;
    const tc = TIERS[t.idx].color;
    return `
      <button class="tier-row" data-act="toggle-tier" data-id="${id}">
        <div class="tr-top"><b>${esc(ex.name)}</b>${tierBadge(t.idx, true)}</div>
        <div class="tr-bar"><i style="width:${Math.round(t.progress * 100)}%;background:${tc}"></i></div>
        <small>${t.bestLabel}${t.ratio ? ` · ${t.ratio.toFixed(2)}× bodyweight` : ''} · score ${t.score}${t.toNext ? `<br>${t.toNext} to ${tierIcon(t.idx + 1, 16)} ${esc(TIERS[t.idx + 1].name)}` : '<br>Top tier. Nothing left to prove.'}</small>
        ${open ? `<ol class="ladder">${TIERS.map((tt, i) => `<li class="${i === t.idx ? 'cur' : i < t.idx ? 'done' : ''}"><span>${tierIcon(i, 22)} ${esc(tt.name)}</span><span>${t.ladder[i]}</span></li>`).join('')}</ol>` : ''}
      </button>`;
  }).join('');
  return `
    <section class="card tiers">
      <h3 class="tiers-title">Strength tiers</h3>
      ${needsBw ? `<p class="note">Add your bodyweight so weighted lifts can be ranked fairly. Tiers compare what you lift to what you weigh.</p>${bwPrompt}` : ''}
      ${overall}
      ${rows}
      ${infos.length ? '<p class="note">Tap a lift to see what each tier takes.</p>' : ''}
    </section>`;
}

// ---------- Weekly muscle volume (Phase 2) ----------
const WEEK_MS = 7 * 864e5;
const TARGET_LOW = 10, TARGET_HIGH = 20; // common weekly set range per muscle

// Sets per muscle for the week starting at weekStart (includes a workout in progress)
function weeklyVolume(weekStart) {
  const vol = {}, from = {};
  Object.keys(MUSCLES).forEach((k) => { vol[k] = 0; from[k] = {}; });
  const list = state.workouts.concat(state.active ? [state.active] : []);
  list.forEach((w) => {
    if (w.start < weekStart || w.start >= weekStart + WEEK_MS) return;
    w.entries.forEach((e) => {
      const ex = getEx(e.exId);
      const done = e.sets.filter((s) => s.done).length;
      if (!done || isCardio(ex)) return;
      Object.entries(ex.muscles).forEach(([mk, share]) => {
        if (!(mk in vol)) return;
        vol[mk] += done * share;
        from[mk][ex.name] = (from[mk][ex.name] || 0) + done * share;
      });
    });
  });
  return { vol, from };
}

// 0 sets = grey; then darker red -> bright red as sets climb toward 20
function heatColor(sets) {
  if (!sets) return '#3a3a44';
  const t = Math.min(sets / TARGET_HIGH, 1);
  const lerp = (a, b) => Math.round(a + (b - a) * t);
  return `rgb(${lerp(110, 255)}, ${lerp(40, 30)}, ${lerp(48, 30)})`;
}
function volumeNote(sets) {
  if (!sets) return 'Not trained this week';
  if (sets < TARGET_LOW) return `Below the usual ${TARGET_LOW}–${TARGET_HIGH} set range`;
  if (sets <= TARGET_HIGH) return `In the usual ${TARGET_LOW}–${TARGET_HIGH} set range 👍`;
  return `Above ${TARGET_HIGH} sets, a lot of volume`;
}
const fmtSets = (n) => `${fmtNum(n)} set${n === 1 ? '' : 's'}`;

function renderBody() {
  const weekStart = startOfWeek() + bodyWeek * WEEK_MS;
  const { vol, from } = weeklyVolume(weekStart);
  const end = new Date(weekStart + WEEK_MS - 864e5);
  const fmt = (d) => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const label = bodyWeek === 0 ? 'This week' : bodyWeek === -1 ? 'Last week' : `${fmt(weekStart)} – ${fmt(end)}`;
  const sex = state.bodySex;
  const fill = (k) => heatColor(vol[k]);
  const sel = bodyMuscle;
  const trained = Object.values(vol).filter((v) => v > 0).length;

  let detail = `<p class="note center">Tap a muscle to see what hit it.</p>`;
  if (sel) {
    const parts = Object.entries(from[sel]).sort((a, b) => b[1] - a[1]);
    detail = `
      <div class="muscle-detail">
        <div class="md-head"><b>${MUSCLES[sel]}</b><span style="color:${vol[sel] ? heatColor(vol[sel]) : 'var(--muted)'}">${fmtSets(vol[sel])}</span></div>
        <small>${volumeNote(vol[sel])}</small>
        ${parts.length ? `<ul>${parts.map(([n, v]) => `<li><span>${esc(n)}</span><span>${fmtSets(v)}</span></li>`).join('')}</ul>` : ''}
      </div>`;
  }

  const rows = Object.keys(MUSCLES).sort((a, b) => vol[b] - vol[a] || MUSCLES[a].localeCompare(MUSCLES[b]));
  return `
    <section class="card">
      <div class="cal-head">
        <button class="icon-btn" data-act="body-prev" aria-label="Previous week">‹</button>
        <div><b>${label}</b><small>${fmt(weekStart)} – ${fmt(end)} · ${trained} muscle${trained === 1 ? '' : 's'} trained</small></div>
        <button class="icon-btn" data-act="body-next" aria-label="Next week" ${bodyWeek >= 0 ? 'disabled style="opacity:.25"' : ''}>›</button>
      </div>
      <div class="bodies">
        <figure>${bodySVG('front', sex, fill, sel)}<figcaption>Front</figcaption></figure>
        <figure>${bodySVG('back', sex, fill, sel)}<figcaption>Back</figcaption></figure>
      </div>
      <div class="legend">
        <span>0</span><div class="legend-bar"></div><span>${TARGET_HIGH}+ sets</span>
      </div>
      ${detail}
    </section>
    <h2 class="section">Sets per muscle</h2>
    <section class="card muscle-list">
      ${rows.map((k) => `
        <button class="mrow ${sel === k ? 'sel' : ''}" data-act="muscle" data-m="${k}">
          <span class="mname">${MUSCLES[k]}</span>
          <span class="mbar"><i style="width:${Math.min(100, (vol[k] / TARGET_HIGH) * 100)}%;background:${heatColor(vol[k])}"></i><em style="left:${(TARGET_LOW / TARGET_HIGH) * 100}%"></em></span>
          <span class="mval">${fmtNum(vol[k])}</span>
        </button>`).join('')}
      <p class="note">Each set counts fully for the main muscle and as half a set for helper muscles, e.g. bench press gives triceps half a set. The tick mark is ${TARGET_LOW} sets, the start of the usual weekly range.</p>
    </section>`;
}

// ---------- Plan tab (Phase 3) ----------
const todayIdx = () => (new Date().getDay() + 6) % 7; // 0 = Monday
const currentGym = (id) => state.gyms.find((g) => g.id === id) || state.gyms[0];
const repLabel = (r) => `${r[0]}–${r[1]}`;

function newDraft() {
  const p = state.plan;
  if (p) return { split: p.split, days: p.days, goal: p.goal, level: p.level, gymId: p.gymId, custom: [...(p.custom || [])] };
  return { split: 'upper_lower', days: 4, goal: 'muscle', level: 'beginner', gymId: state.gyms[0].id, custom: [] };
}

function renderPlan() {
  if (!state.plan || planEditing) return renderPlanForm();
  return renderPlanView();
}

function renderPlanForm() {
  if (!draft) draft = newDraft();
  const d = draft;
  const gym = currentGym(d.gymId);
  const trainDays = TRAINING_DAYS[d.days];
  const customTypes = Object.entries(DAY_TYPES).filter(([k]) => k !== 'full_b');
  while (d.custom.length < trainDays.length) d.custom.push(['push', 'pull', 'legs'][d.custom.length % 3]);

  return `
    ${state.plan ? '' : `<section class="card plan-intro"><b>Build your plan</b><p class="note">Answer a few questions and Rep Rivals builds a weekly plan around your schedule and your gym's equipment.</p></section>`}
    <h2 class="section">Days per week</h2>
    <div class="seg days">${[2, 3, 4, 5, 6, 7].map((n) => `<button class="${d.days === n ? 'on' : ''}" data-act="pd-days" data-v="${n}">${n}</button>`).join('')}</div>
    ${d.days === 7 ? `<p class="note small-note">Every day it is. Sessions run a little shorter so your body can keep up. Listen to it and take a day off when you need one.</p>` : ''}

    <h2 class="section">Split</h2>
    ${Object.entries(SPLITS).map(([k, s]) => `
      <button class="card split-opt ${d.split === k ? 'on' : ''}" data-act="pd-split" data-v="${k}">
        <div><b>${s.label}</b>${s.best.includes(d.days) ? '<span class="rec-tag">Good fit</span>' : ''}<small>${s.desc}${s.best.length ? ` · best for ${s.best.length > 1 ? s.best.slice(0, -1).join(', ') + ' or ' + s.best.at(-1) : s.best[0]} days` : ''}</small></div>
        <span class="radio"></span>
      </button>`).join('')}
    ${d.split === 'custom' ? `
      <section class="card form custom-days">
        ${trainDays.map((wd, n) => `<label>${WEEKDAYS[wd]}
          <select data-act="pd-custom" data-i="${n}">
            ${customTypes.map(([k, t]) => `<option value="${k}" ${d.custom[n] === k ? 'selected' : ''}>${t.label}</option>`).join('')}
            <option value="rest" ${d.custom[n] === 'rest' ? 'selected' : ''}>Rest</option>
          </select></label>`).join('')}
      </section>` : ''}

    <h2 class="section">Goal</h2>
    <div class="seg">${Object.entries(GOALS).map(([k, g]) => `<button class="${d.goal === k ? 'on' : ''}" data-act="pd-goal" data-v="${k}">${g.label}</button>`).join('')}</div>
    <h2 class="section">Experience</h2>
    <div class="seg">${Object.entries(LEVELS).map(([k, l]) => `<button class="${d.level === k ? 'on' : ''}" data-act="pd-level" data-v="${k}">${l.label}</button>`).join('')}</div>

    <h2 class="section">Your gym</h2>
    <section class="card form gym-card">
      <div class="gym-row">
        <select data-act="pd-gym">${state.gyms.map((g) => `<option value="${g.id}" ${g.id === gym.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
        <button class="btn ghost small" data-act="gym-new">+ New gym</button>
      </div>
      <button class="btn ghost wide small" data-act="gym-toggle">${gymEditing ? 'Done editing equipment' : `Edit equipment (${gym.equipment.length} of ${ALL_EQUIPMENT.length})`}</button>
      ${gymEditing ? `
        <label>Gym name <input data-act="gym-name" value="${esc(gym.name)}"></label>
        <div class="eq-list">${GYM_EQUIPMENT.map(([k, label]) => `<button class="eq ${gym.equipment.includes(k) ? 'on' : ''}" data-act="gym-eq" data-k="${k}"><span class="box">${gym.equipment.includes(k) ? '✓' : ''}</span>${label}</button>`).join('')}</div>
        <div class="eq-quick"><button class="link" data-act="gym-all">Select all</button><button class="link" data-act="gym-none">Clear all</button>
        ${state.gyms.length > 1 ? `<button class="link danger" data-act="gym-del">Delete this gym</button>` : ''}</div>
        <p class="note">Bodyweight moves like push-ups, crunches and lunges are always available.</p>` : ''}
    </section>

    <button class="btn primary wide big" data-act="plan-build">${state.plan ? 'Rebuild my plan' : 'Build my plan'}</button>
    ${state.plan ? `<button class="btn ghost wide" data-act="plan-cancel">Cancel</button>` : ''}`;
}

function renderPlanView() {
  const p = state.plan;
  const gym = currentGym(p.gymId);
  const t = todayIdx();
  const vol = planVolume(p);
  const goal = GOALS[p.goal];
  const muscles = Object.keys(MUSCLES).sort((a, b) => vol[b] - vol[a]);
  const low = muscles.filter((m) => vol[m] < TARGET_LOW);

  const dayCard = (day, wd) => {
    const isToday = wd === t;
    if (!day) return `<section class="card plan-day rest ${isToday ? 'today' : ''}"><div class="pd-head"><span class="pd-wd">${WEEKDAYS[wd]}${isToday ? ' · Today' : ''}</span><b>Rest</b></div></section>`;
    return `
      <section class="card plan-day ${isToday ? 'today' : ''}">
        <div class="pd-head"><span class="pd-wd">${WEEKDAYS[wd]}${isToday ? ' · Today' : ''}</span><b>${esc(day.label)}</b></div>
        <ul class="pd-list">${day.items.map((it, i) => `
          <li><span class="pd-ex">${esc(getEx(it.exId).name)}</span><span class="pd-sr">${it.sets} × ${repLabel(it.reps)}</span>
          <button class="icon-btn swap" data-act="plan-swap" data-d="${wd}" data-i="${i}" aria-label="Swap exercise">⇄</button></li>`).join('')}
        </ul>
        <button class="btn ${isToday ? 'primary' : 'ghost'} wide small" data-act="plan-start" data-d="${wd}">Start ${esc(day.label)}</button>
      </section>`;
  };

  return `
    <section class="card plan-sum">
      <div><b>${SPLITS[p.split].label}</b><small>${p.days} days/week · ${goal.label} · ${LEVELS[p.level].label} · ${esc(gym.name)}</small></div>
      <button class="btn ghost small" data-act="plan-edit">Edit</button>
    </section>
    <p class="note small-note">Rest about ${fmtDur(goal.rest * 1000)} between sets. ${state.restSeconds !== goal.rest ? `<button class="link" data-act="plan-rest" data-v="${goal.rest}">Set my rest timer to ${fmtDur(goal.rest * 1000)}</button>` : ''}</p>
    ${[t, ...[0, 1, 2, 3, 4, 5, 6].filter((x) => x !== t)].map((wd) => dayCard(p.schedule[wd], wd)).join('')}
    <h2 class="section">Weekly sets per muscle</h2>
    <section class="card">
      <div class="vol-chips">${muscles.map((m) => `<span class="vchip ${vol[m] < TARGET_LOW ? 'low' : ''}"><i style="background:${heatColor(vol[m])}"></i>${MUSCLES[m]} <b>${fmtNum(vol[m])}</b></span>`).join('')}</div>
      <p class="note">${low.length ? `Below ${TARGET_LOW} sets: ${low.map((m) => MUSCLES[m]).join(', ')}. Fine for smaller muscles, or swap an exercise if you want more there.` : `Every muscle gets at least ${TARGET_LOW} sets a week.`}</p>
    </section>
    <button class="btn text-danger wide" data-act="plan-del">Delete plan</button>`;
}

function openSwap(wd, i) {
  const p = state.plan, day = p.schedule[wd], item = day.items[i];
  swapTarget = { wd, i };
  const opts = swapOptions(item, currentGym(p.gymId).equipment, day.items);
  openModal(`
    <div class="sheet-head"><h2>Swap ${esc(getEx(item.exId).name)}</h2><button class="icon-btn" data-act="close-modal">✕</button></div>
    <p class="note">Exercises that work the same muscles with your gym's equipment:</p>
    <div class="picker-list">${opts.length ? opts.map((id) => {
      const ex = getEx(id);
      return `<button class="pick" data-act="plan-swap-pick" data-id="${id}"><b>${esc(ex.name)}</b><small>${primaryGroup(ex)} · ${EQUIPMENT[ex.equipment] || ''}</small></button>`;
    }).join('') : '<p class="empty">No alternatives with your equipment.</p>'}</div>`);
}

function startPlanDay(wd) {
  const day = state.plan.schedule[wd];
  const go = () => {
    newWorkout(day.label, day.items.map((it) => ({
      exId: it.exId, target: { sets: it.sets, reps: it.reps },
      sets: Array.from({ length: it.sets }, blankSet)
    })));
  };
  if (state.active) {
    ask('Workout already going', `Finish or discard "${esc(state.active.name)}" first, or replace it with ${esc(day.label)}.`, [
      { label: `Replace with ${esc(day.label)}`, kind: 'primary', fn: () => { state.active = null; stopRest(); go(); } },
      { label: 'Keep current workout', fn: () => { view = 'workout'; render(); } }]);
  } else go();
}

// Progression tip based on last session vs. the plan's rep range
function progressionTip(entry) {
  if (!entry.target) return '';
  const ex = getEx(entry.exId);
  const prev = lastSession(entry.exId);
  const [lo, hi] = entry.target.reps;
  if (!prev || !prev.length || isCardio(ex)) return `Aim for ${lo}–${hi} reps. Pick a weight that's hard by the last rep.`;
  const step = state.units === 'kg' ? '2.5 kg' : '5 lb';
  if (prev.every((s) => num(s.reps) >= hi)) return `💡 You hit ${hi}+ reps on every set last time. Try ${step} more.`;
  if (prev.some((s) => num(s.reps) < lo)) return `Stay at this weight until every set reaches ${lo}+ reps.`;
  return `Beat last time: one more rep on any set counts.`;
}

// ---------- Rivals tab (Phase 4a: account, friends, backup) ----------
function renderRivals() {
  const soon = `
    <section class="card coming">
      <b>Coming next</b>
      <ul><li>💪 Flex on your rivals when you hit a PR</li><li>🚩 Challenge flags and group votes</li><li>🏆 Tournaments: gym visits, strength score, cardio and more</li></ul>
    </section>`;
  if (!cloudConfigured()) {
    return `<section class="card rivals-hero"><b>Rivals</b><p class="note">Accounts, friends and competitions switch on once the online database is connected. Everything else works offline right now.</p></section>${soon}`;
  }
  if (!cloud.ready) return `<p class="empty">Connecting…</p>`;
  if (!cloudAvailable()) return `<section class="card rivals-hero"><b>You're offline</b><p class="note">Rivals needs internet. Your workouts are safe on this phone and will back up next time you're online.</p></section>`;
  const busy = cloud.busy ? 'disabled' : '';

  if (!cloud.session) {
    const signup = cloud.mode === 'signup';
    return `
      <section class="card rivals-hero form">
        <b>${signup ? 'Join Rep Rivals' : 'Welcome back'}</b>
        <p class="note">${signup ? 'Create an account to back up your workouts, add friends and compete.' : 'Sign in to your Rep Rivals account.'}</p>
        <div class="seg">
          <button class="${signup ? 'on' : ''}" data-act="cl-mode" data-v="signup">Create account</button>
          <button class="${signup ? '' : 'on'}" data-act="cl-mode" data-v="signin">Sign in</button>
        </div>
        <label>Email <input id="cl-email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" placeholder="you@example.com" value="${esc(cloud.email)}"></label>
        <label>Password ${signup ? '<small>At least 8 characters. Write it down: password reset by email isn\'t set up yet.</small>' : ''}
          <input id="cl-pass" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="••••••••"></label>
        <button class="btn primary wide" data-act="cl-auth" ${busy}>${cloud.busy ? 'One sec…' : signup ? 'Create account' : 'Sign in'}</button>
      </section>${soon}`;
  }

  if (!cloud.profile) {
    return `
      <section class="card rivals-hero form">
        <b>Pick your name</b>
        <p class="note">Friends find you by username. Your display name shows up in flexes, like “${esc(state.name || 'Jake')} just flexed on you”.</p>
        <label>Username <input id="cl-username" autocapitalize="none" autocomplete="off" placeholder="iron_jake" maxlength="20"></label>
        <label>Display name <input id="cl-display" value="${esc(state.name)}" placeholder="Jake" maxlength="30"></label>
        <button class="btn primary wide" data-act="cl-profile" ${busy}>${cloud.busy ? 'Saving…' : 'Save'}</button>
        <button class="btn ghost wide" data-act="cl-signout">Sign out</button>
      </section>`;
  }

  const p = cloud.profile;
  const synced = cloud.lastSync ? `Backed up · ${new Date(cloud.lastSync).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : 'Not synced yet';
  const person = (r, actions) => `
    <div class="friend">
      <div class="avatar">${esc((r.person.display_name || '?')[0].toUpperCase())}</div>
      <div class="f-name"><b>${esc(r.person.display_name)}</b><small>@${esc(r.person.username)}</small></div>
      ${actions}
    </div>`;
  return `
    <section class="card me-card">
      <div class="avatar big">${esc(p.display_name[0].toUpperCase())}</div>
      <div class="f-name"><b>${esc(p.display_name)}</b><small>@${esc(p.username)}</small></div>
      <button class="btn ghost small" data-act="cl-signout">Sign out</button>
    </section>
    <section class="card sync-card">
      <span>☁️ ${synced} · ${state.workouts.length} workout${state.workouts.length === 1 ? '' : 's'}</span>
      <button class="link" data-act="cl-sync" ${busy}>${cloud.busy ? 'Syncing…' : 'Sync now'}</button>
    </section>
    <p class="note small-note">Signed in as ${esc(cloud.session.user.email || '')} · <button class="link" data-act="cl-password">Change password</button></p>

    <h2 class="section">Add a rival</h2>
    <section class="card add-friend">
      <input id="fr-username" autocapitalize="none" autocomplete="off" placeholder="Their username">
      <button class="btn primary small" data-act="fr-add" ${busy}>Add</button>
    </section>

    ${cloud.incoming.length ? `<h2 class="section">Requests</h2><section class="card">${cloud.incoming.map((r) => person(r, `
      <button class="btn primary small" data-act="fr-accept" data-id="${r.id}">Accept</button>
      <button class="icon-btn" data-act="fr-remove" data-id="${r.id}" aria-label="Decline">✕</button>`)).join('')}</section>` : ''}

    <h2 class="section">Your rivals (${cloud.friends.length})</h2>
    <section class="card">
      ${cloud.friends.length ? cloud.friends.map((r) => person(r, `<button class="icon-btn" data-act="fr-remove" data-id="${r.id}" data-name="${esc(r.person.display_name)}" aria-label="Remove">✕</button>`)).join('')
        : `<p class="note">No rivals yet. Share your username <b>@${esc(p.username)}</b> with friends, or add theirs above.</p>`}
      ${cloud.outgoing.length ? `<p class="note pending">Waiting on: ${cloud.outgoing.map((r) => '@' + esc(r.person.username)).join(', ')}</p>` : ''}
    </section>
    ${soon}`;
}

// Run an online action: show busy state, catch errors as a toast, re-render when done
async function cloudRun(fn, okMsg) {
  if (cloud.busy) return;
  cloud.busy = true; if (view === 'rivals') render();
  try { await fn(); if (okMsg) toast(okMsg); }
  catch (e) { toast(esc(friendlyError(e))); }
  finally { cloud.busy = false; render(); }
}
function friendlyError(e) {
  const m = (e && e.message) || String(e);
  if (/fetch|network/i.test(m)) return "Couldn't reach the server. Check your connection.";
  if (/invalid login credentials/i.test(m)) return 'Wrong email or password.';
  if (/already registered|already exists/i.test(m)) return 'That email already has an account. Tap "Sign in" instead.';
  if (/password.*(at least|short|weak)/i.test(m)) return 'That password is too weak. Use at least 8 characters.';
  if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
  return m;
}
// Background sync after workouts change (quiet unless something goes wrong)
function cloudSyncSoon() {
  if (!cloud.profile) return;
  syncWorkouts().then(() => { if (view === 'rivals') render(); }).catch((e) => toast(esc(friendlyError(e))));
}

// ---------- Rendering ----------
const TITLES = { workout: 'Workout', plan: 'Plan', history: 'History', body: 'Muscle Map', records: 'Records', rivals: 'Rivals', settings: 'Settings' };

function render() {
  $('#view-title').textContent = view === 'workout' && state.active ? 'Workout in progress' : TITLES[view];
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === view));
  const html = { workout: renderWorkout, plan: renderPlan, history: renderHistory, body: renderBody, records: renderRecords, rivals: renderRivals, settings: renderSettings }[view]();
  $('#view').innerHTML = html;
}

function renderWorkout() {
  if (state.active) return renderActive();
  const weekStart = startOfWeek();
  const thisWeek = state.workouts.filter((w) => w.start >= weekStart);
  const weekSets = thisWeek.reduce((n, w) => n + workoutStats(w).sets, 0);
  const seen = new Set();
  const recent = [...state.workouts].reverse().filter((w) => (seen.has(w.name) ? false : seen.add(w.name))).slice(0, 5);
  const ot = overallTier();
  const name = (cloud.profile && cloud.profile.display_name) || state.name;
  const dateStr = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  return `
    <section class="hero">
      <div class="hero-text"><small>${esc(dateStr)}</small><h2>${name ? `Let's work, ${esc(name.split(' ')[0])}` : "Let's work"}</h2></div>
      ${ot !== null ? `<button class="hero-badge" data-act="nav" data-view="records" aria-label="Your strength tier">${tierIcon(ot, 52)}<span style="color:${TIERS[ot].color}">${esc(TIERS[ot].name)}</span></button>` : ''}
    </section>
    <section class="stats">
      <div class="stat"><b>${thisWeek.length}</b><span>workouts this week</span></div>
      <div class="stat"><b>${weekSets}</b><span>sets this week</span></div>
      <div class="stat"><b>${state.workouts.length}</b><span>all-time workouts</span></div>
    </section>
    ${renderTodayCard()}
    <button class="btn ${state.plan && state.plan.schedule[todayIdx()] ? 'ghost' : 'primary big'} wide" data-act="start">Start empty workout</button>
    ${recent.length ? `
      <h2 class="section">Repeat a past workout</h2>
      ${recent.map((w) => `
        <button class="card row-btn" data-act="repeat" data-id="${w.id}">
          ${workoutIcon(w)}
          <div class="row-main"><b>${esc(w.name)}</b><small>${w.entries.map((e) => esc(getEx(e.exId).name)).join(', ')}</small></div>
          <span class="arrow">›</span>
        </button>`).join('')}
    ` : `<p class="empty">Your workouts will show up here. Tap <b>Start empty workout</b> and add your first exercise.</p>`}
  `;
}

function renderTodayCard() {
  if (!state.plan) return `<button class="card row-btn plan-cta" data-act="nav" data-view="plan"><div><b>Get a workout plan</b><small>Pick a split and your gym's equipment, and Rep Rivals builds your week.</small></div><span class="arrow">›</span></button>`;
  const t = todayIdx(), day = state.plan.schedule[t];
  if (!day) return `<section class="card today-card rest"><small>Today</small><b>Rest day</b><p class="note">Recovery is where the gains happen. See you tomorrow.</p></section>`;
  const names = day.items.map((it) => getEx(it.exId).name);
  const beat = beatLast(day.items);
  return `
    <section class="card today-card">
      <span class="pill">Today · ${WEEKDAYS[t]}</span><b>${esc(day.label)}</b>
      <small class="tc-sub">${names.length} exercise${names.length === 1 ? '' : 's'}</small>
      <div class="tc-chips">${names.slice(0, 3).map((n) => `<span>${esc(n)}</span>`).join('')}${names.length > 3 ? `<span>+${names.length - 3}</span>` : ''}</div>
      ${beat ? `<p class="beat">★ Beat last ${esc(beat.name.toLowerCase())}: ${esc(beat.label)}</p>` : ''}
      <button class="btn primary wide big" data-act="plan-start" data-d="${t}">Start ${esc(day.label)}</button>
    </section>`;
}

// The first lift in today's plan you've done before, and your best set from last time
function beatLast(items) {
  for (const it of items) {
    const ex = getEx(it.exId);
    if (isCardio(ex)) continue;
    const last = lastSession(it.exId);
    if (!last || !last.length) continue;
    const best = last.reduce((a, s) => (e1rm(num(s.weight), num(s.reps)) > e1rm(num(a.weight), num(a.reps)) || (!num(a.weight) && num(s.reps) > num(a.reps)) ? s : a));
    return { name: ex.name, label: num(best.weight) ? `${fmtNum(num(best.weight))} ${state.units} × ${num(best.reps)}` : `${num(best.reps)} reps` };
  }
  return null;
}

// ---------- Workout-type icons (little pictures for workout lists) ----------
const WORKOUT_ICONS = {
  push:   { color: '#9b7bff', svg: '<rect x="2" y="4" width="2.5" height="7" rx="1"/><rect x="19.5" y="4" width="2.5" height="7" rx="1"/><rect x="4.5" y="6.5" width="15" height="2" rx="1"/><path d="M8 20v-6M5.5 16.5 8 14l2.5 2.5M16 20v-6M13.5 16.5 16 14l2.5 2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' },
  pull:   { color: '#2fb7c4', svg: '<rect x="2" y="3" width="20" height="2.2" rx="1.1"/><path d="M7 5.2 9.5 11M17 5.2 14.5 11M9.5 11h5l-.8 9h-3.4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="8.3" r="2.2"/>' },
  legs:   { color: '#ff8a3d', svg: '<path d="M6.5 3.5 15 10.5 10.5 19.5h6" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' },
  upper:  { color: '#4f8cff', svg: '<path d="M3 7.5C5 5 8 4.5 9.5 4.5h5c1.5 0 4.5.5 6.5 3l-2.5 2.2-1.5-1.2-.8 12h-8.4l-.8-12-1.5 1.2z"/>' },
  full:   { color: '#3fbf7f', svg: '<circle cx="12" cy="4" r="2.4"/><path d="M4 7.5l5 2.5h6l5-2.5M12 10v5M12 15l-4.5 6.5M12 15l4.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' },
  arms:   { color: '#ff5d8f', svg: '<path d="M4 20c-.8-4 .5-8 3-11l2.5-4.2c.6-1 2-1.3 2.8-.4l.9 1-1.6 1.5-.6-.3-1.6 3.2c2-1.1 5.2-1.4 7.5.4 2.6 2 2.7 6 .8 8.4-1.7 1.9-4.3 1.9-6.3 1.4z"/>' },
  core:   { color: '#ffc93c', svg: '<rect x="6" y="3" width="5.2" height="5" rx="1.6"/><rect x="12.8" y="3" width="5.2" height="5" rx="1.6"/><rect x="6" y="9.5" width="5.2" height="5" rx="1.6"/><rect x="12.8" y="9.5" width="5.2" height="5" rx="1.6"/><rect x="6.5" y="16" width="4.7" height="5" rx="1.6"/><rect x="12.8" y="16" width="4.7" height="5" rx="1.6"/>' },
  cardio: { color: '#ff4d5e', svg: '<path d="M12 20.5S3 15 3 9a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 6-9 11.5-9 11.5z" opacity=".35"/><path d="M3 12h4.5l1.8-3 2.6 6 2-4 1.2 1H21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' },
  other:  { color: '#9a9aa6', svg: '<rect x="7" y="10.5" width="10" height="3" rx="1"/><rect x="4.5" y="6" width="3" height="12" rx="1"/><rect x="16.5" y="6" width="3" height="12" rx="1"/><rect x="1.5" y="8.5" width="3" height="7" rx="1"/><rect x="19.5" y="8.5" width="3" height="7" rx="1"/>' }
};

// Decide a workout's type: from its name first ("Push A", "Leg day"), otherwise from the muscles it hit
function workoutType(w) {
  const n = (w.name || '').toLowerCase();
  const byName = [[/full|total/, 'full'], [/leg|lower|squat|glute/, 'legs'], [/upper/, 'upper'], [/push|chest|shoulder/, 'push'], [/pull|back/, 'pull'], [/\barms?\b|bicep|tricep|\bguns\b/, 'arms'], [/core|\babs?\b/, 'core'], [/cardio|\brun|bike|hiit/, 'cardio']];
  for (const [re, type] of byName) if (re.test(n)) return type;
  const g = {};
  let total = 0;
  w.entries.forEach((e) => {
    const ex = getEx(e.exId);
    const grp = isCardio(ex) ? 'Cardio' : primaryGroup(ex);
    const sets = Math.max(1, e.sets.length);
    g[grp] = (g[grp] || 0) + sets; total += sets;
  });
  if (!total) return 'other';
  const share = (...k) => k.reduce((s, x) => s + (g[x] || 0), 0) / total;
  if (share('Cardio') >= 0.5) return 'cardio';
  if (share('Legs') >= 0.6) return 'legs';
  if (share('Core') >= 0.6) return 'core';
  if (share('Arms') >= 0.6) return 'arms';
  if (share('Legs') >= 0.25) return 'full';
  if (share('Chest', 'Shoulders') >= 0.6) return 'push';
  if (share('Back') >= 0.5) return 'pull';
  return 'upper';
}

function workoutIcon(w) {
  const ic = WORKOUT_ICONS[workoutType(w)];
  return `<span class="row-ico" style="--ic:${ic.color}"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">${ic.svg}</svg></span>`;
}

// Average tier across ranked lifts (same as the Records tab), or null if none yet
function overallTier() {
  const lifts = [...new Set(state.workouts.flatMap((w) => w.entries.map((e) => e.exId)))].filter(tierRanked);
  const infos = lifts.map((id) => tierInfo(id)).filter((t) => t && !t.needsBw);
  if (!infos.length) return null;
  return Math.floor(infos.reduce((n, t) => n + t.idx, 0) / infos.length);
}

function renderActive() {
  const w = state.active;
  return `
    <div class="active-head">
      <input class="w-name" data-act="wname" value="${esc(w.name)}" aria-label="Workout name">
      <span class="elapsed" id="elapsed">${fmtDur(Date.now() - w.start)}</span>
    </div>
    ${w.entries.map(renderEntry).join('')}
    <button class="btn ghost wide" data-act="add-ex">+ Add exercise</button>
    <button class="btn primary wide" data-act="finish">Finish workout</button>
    <button class="btn text-danger wide" data-act="discard">Discard workout</button>
  `;
}

function renderEntry(entry, i) {
  const ex = getEx(entry.exId);
  const prev = lastSession(entry.exId) || [];
  const cardio = isCardio(ex);
  const unit = state.units;
  const cols = cardio ? ['Min', unit === 'kg' ? 'km' : 'mi'] : [unit, 'Reps'];
  return `
    <section class="card entry">
      <div class="entry-head">
        <h3>${esc(ex.name)}</h3>
        <button class="icon-btn" data-act="remove-ex" data-e="${i}" aria-label="Remove exercise">✕</button>
      </div>
      ${entry.target ? `<p class="target">Target: ${entry.target.sets} × ${repLabel(entry.target.reps)} reps</p>` : ''}
      <p class="last">${prev.length ? 'Last time: ' + prev.map((s) => setLabel(ex, s)).join(' · ') : 'First time logging this one'}</p>
      ${entry.target ? `<p class="tip">${progressionTip(entry)}</p>` : ''}
      <div class="set-row head"><span>Set</span><span>Previous</span><span>${cols[0]}</span><span>${cols[1]}</span><span>✓</span><span></span></div>
      ${entry.sets.map((s, j) => {
        const p = prev[j];
        const f1 = cardio ? 'minutes' : 'weight', f2 = cardio ? 'distance' : 'reps';
        return `
        <div class="set-row ${s.done ? 'done' : ''}">
          <span class="set-n">${s.pr ? '🏆' : j + 1}</span>
          <span class="prev">${p ? setLabel(ex, p) : '—'}</span>
          <input data-act="field" data-e="${i}" data-s="${j}" data-f="${f1}" inputmode="decimal" value="${esc(s[f1])}" placeholder="${p ? esc(p[f1] ?? '') : ''}">
          <input data-act="field" data-e="${i}" data-s="${j}" data-f="${f2}" inputmode="${cardio ? 'decimal' : 'numeric'}" value="${esc(s[f2])}" placeholder="${p ? esc(p[f2] ?? '') : ''}">
          <button class="check" data-act="toggle" data-e="${i}" data-s="${j}" aria-label="Complete set">✓</button>
          <button class="del" data-act="del-set" data-e="${i}" data-s="${j}" aria-label="Delete set">×</button>
        </div>`;
      }).join('')}
      <button class="btn ghost small" data-act="add-set" data-e="${i}">+ Add set</button>
    </section>`;
}

function dayKey(ts) { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; }

function renderHistory() {
  if (!cal) { const n = new Date(); cal = { y: n.getFullYear(), m: n.getMonth() }; }
  const byDay = {};
  state.workouts.forEach((w) => { (byDay[dayKey(w.start)] ||= []).push(w); });
  const first = new Date(cal.y, cal.m, 1);
  const offset = (first.getDay() + 6) % 7; // weeks start Monday
  const daysInMonth = new Date(cal.y, cal.m + 1, 0).getDate();
  const today = dayKey(Date.now());
  const monthWorkouts = state.workouts.filter((w) => { const d = new Date(w.start); return d.getFullYear() === cal.y && d.getMonth() === cal.m; });

  let cells = '<span></span>'.repeat(offset);
  for (let day = 1; day <= daysInMonth; day++) {
    const key = `${cal.y}-${cal.m}-${day}`;
    const n = (byDay[key] || []).length;
    const cls = ['cal-day', n ? 'has' : '', key === today ? 'today' : '', key === selDay ? 'sel' : ''].join(' ');
    cells += `<button class="${cls}" data-act="cal-day" data-k="${key}" ${n ? '' : 'disabled'}>${day}${n > 1 ? `<i>${n}</i>` : ''}</button>`;
  }

  const shown = selDay ? (byDay[selDay] || []) : monthWorkouts;
  const label = selDay
    ? new Date(...selDay.split('-').map(Number)).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
    : 'This month';
  return `
    <section class="card cal">
      <div class="cal-head">
        <button class="icon-btn" data-act="cal-prev" aria-label="Previous month">‹</button>
        <div><b>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b>
          <small>${monthWorkouts.length} workout${monthWorkouts.length === 1 ? '' : 's'}</small></div>
        <button class="icon-btn" data-act="cal-next" aria-label="Next month">›</button>
      </div>
      <div class="cal-grid">
        ${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<span class="cal-wd">${d}</span>`).join('')}
        ${cells}
      </div>
    </section>
    <h2 class="section">${label}${selDay ? ' <button class="link" data-act="cal-clear">Show whole month</button>' : ''}</h2>
    ${shown.length ? [...shown].reverse().map(renderWorkoutCard).join('') : `<p class="empty">${state.workouts.length ? 'No workouts this month.' : 'No finished workouts yet.'}</p>`}`;
}

function renderWorkoutCard(w) {
    const st = workoutStats(w);
    const open = openHistory === w.id;
    return `
      <section class="card">
        <button class="row-btn plain" data-act="toggle-history" data-id="${w.id}">
          <div><b>${esc(w.name)}</b><small>${fmtDate(w.start)} · ${fmtDur(w.end - w.start)} · ${st.sets} sets${st.volume ? ' · ' + fmtNum(st.volume) + ' ' + state.units : ''}${st.prs ? ' · 🏆 ' + st.prs : ''}</small></div>
          <span class="arrow">${open ? '⌄' : '›'}</span>
        </button>
        ${open ? `
          <div class="detail">
            ${w.entries.map((e) => {
              const ex = getEx(e.exId);
              return `<div class="detail-ex"><b>${esc(ex.name)}</b><small>${e.sets.filter((s) => s.done).map((s) => (s.pr ? '🏆 ' : '') + setLabel(ex, s)).join(' · ')}</small></div>`;
            }).join('')}
            <button class="btn text-danger small" data-act="delete-workout" data-id="${w.id}">Delete workout</button>
          </div>` : ''}
      </section>`;
}

function renderRecords() {
  const recs = records().filter((r) => r.ex.name.toLowerCase().includes(recordQuery.toLowerCase()));
  if (!state.workouts.length) return `<p class="empty">Finish a workout and your best lifts will show up here.</p>`;
  return `
    <div id="tiers">${renderTiers()}</div>
    <h2 class="section">Best lifts</h2>
    <input class="search" data-act="record-search" placeholder="Search exercises" value="${esc(recordQuery)}">
    <div id="record-list">${renderRecordList(recs)}</div>`;
}
function renderRecordList(recs) {
  return recs.map((r) => {
    const open = openRecord === r.ex.id;
    const lines = r.cardio
      ? `<span>Longest: <b>${r.best ? fmtNum(num(r.best.minutes)) + ' min' : '—'}</b></span><span>Farthest: <b>${r.heavy && num(r.heavy.distance) ? fmtNum(num(r.heavy.distance)) + (state.units === 'kg' ? ' km' : ' mi') : '—'}</b></span>`
      : `<span>Heaviest: <b>${setLabel(r.ex, r.heavy)}</b></span><span>Est. 1RM: <b>${r.best.est ? fmtNum(r.best.est) + ' ' + state.units : '—'}</b></span>`;
    let detail = '';
    if (open) {
      const bySession = state.workouts.filter((w) => w.entries.some((e) => e.exId === r.ex.id)).reverse().slice(0, 10);
      detail = `<div class="detail">${bySession.map((w) => {
        const sets = w.entries.filter((e) => e.exId === r.ex.id).flatMap((e) => e.sets.filter((s) => s.done));
        return `<div class="detail-ex"><b>${fmtDate(w.start)}</b><small>${sets.map((s) => (s.pr ? '🏆 ' : '') + setLabel(r.ex, s)).join(' · ')}</small></div>`;
      }).join('')}</div>`;
    }
    return `
      <section class="card">
        <button class="row-btn plain" data-act="toggle-record" data-id="${r.ex.id}">
          <div><b>${esc(r.ex.name)}</b><small class="rec">${lines}</small></div>
          <span class="arrow">${open ? '⌄' : '›'}</span>
        </button>${detail}
      </section>`;
  }).join('') || `<p class="empty">No matches.</p>`;
}

function renderSettings() {
  return `
    <section class="card form">
      <label>Your name <small>Used later for friend features, e.g. “${esc(state.name || 'Jake')} just flexed on you”</small>
        <input data-act="set-name" value="${esc(state.name)}" placeholder="Your name"></label>
      <label>Units
        <div class="seg">
          <button class="${state.units === 'lb' ? 'on' : ''}" data-act="units" data-v="lb">lb / mi</button>
          <button class="${state.units === 'kg' ? 'on' : ''}" data-act="units" data-v="kg">kg / km</button>
        </div></label>
      <label>Bodyweight <small>Used to rank your lifts fairly in Strength tiers</small>
        <div class="bw-row inline"><input data-act="set-bw" inputmode="decimal" value="${esc(state.bodyweight || '')}" placeholder="e.g. 180"><span>${state.units}</span></div></label>
      <label>Body type <small>Used for the muscle map figure and strength tier standards</small>
        <div class="seg">
          <button class="${state.bodySex === 'male' ? 'on' : ''}" data-act="body-sex" data-v="male">Male</button>
          <button class="${state.bodySex === 'female' ? 'on' : ''}" data-act="body-sex" data-v="female">Female</button>
        </div></label>
      <label>Rest timer
        <div class="seg">
          ${[60, 90, 120, 180, 0].map((s) => `<button class="${state.restSeconds === s ? 'on' : ''}" data-act="rest-default" data-v="${s}">${s ? fmtDur(s * 1000) : 'Off'}</button>`).join('')}
        </div></label>
    </section>
    <h2 class="section">Your data</h2>
    <section class="card form">
      <p class="note">Everything is saved on this device only. Make a backup now and then so you don't lose it if you clear your browser.</p>
      <button class="btn ghost wide" data-act="export">Download backup</button>
      <button class="btn ghost wide" data-act="import">Restore from backup</button>
      <input type="file" id="import-file" accept="application/json,.json" hidden>
      <button class="btn text-danger wide" data-act="wipe">Delete all data</button>
    </section>
    <p class="note center">Rep Rivals · Phase 1</p>`;
}

// ---------- Exercise picker ----------
function openPicker() {
  picker = { q: '', group: 'All' };
  openModal(`
    <div class="sheet-head"><h2>Add exercise</h2><button class="icon-btn" data-act="close-modal">✕</button></div>
    <input class="search" id="picker-q" data-act="picker-search" placeholder="Search exercises" autocomplete="off">
    <div class="chips" id="picker-groups"></div>
    <div id="picker-list" class="picker-list"></div>`);
  renderPickerList();
}
function renderPickerList() {
  $('#picker-groups').innerHTML = GROUPS.map((g) => `<button class="chip ${picker.group === g ? 'on' : ''}" data-act="picker-group" data-v="${g}">${g}</button>`).join('');
  const q = picker.q.trim().toLowerCase();
  const list = allExercises()
    .filter((e) => (picker.group === 'All' || primaryGroup(e) === picker.group) && e.name.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
  $('#picker-list').innerHTML = list.map((e) => `
      <button class="pick" data-act="pick" data-id="${e.id}">
        <b>${esc(e.name)}</b><small>${primaryGroup(e)} · ${EQUIPMENT[e.equipment] || ''}</small>
      </button>`).join('') +
    `<button class="pick create" data-act="create-ex">+ Create ${q ? `“${esc(picker.q.trim())}”` : 'a custom exercise'}</button>`;
}
function openCreateForm() {
  const name = picker.q.trim();
  openModal(`
    <div class="sheet-head"><h2>New exercise</h2><button class="icon-btn" data-act="close-modal">✕</button></div>
    <div class="form">
      <label>Name <input id="cx-name" value="${esc(name)}" placeholder="e.g. Cable Y-Raise"></label>
      <label>Type
        <select id="cx-type"><option value="strength">Strength (weight × reps)</option><option value="cardio">Cardio (minutes + distance)</option></select></label>
      <label>Main muscle
        <select id="cx-muscle">${Object.entries(MUSCLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Equipment
        <select id="cx-equip">${Object.entries(EQUIPMENT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <button class="btn primary wide" data-act="save-custom">Add exercise</button>
    </div>`);
  $('#cx-name').focus();
}

// ---------- Modal + toast ----------
function openModal(html) { $('#sheet').innerHTML = html; $('#modal').classList.remove('hidden'); }
function closeModal() { $('#modal').classList.add('hidden'); $('#sheet').innerHTML = ''; }
let toastTimer;
function toast(msg, kind = '') {
  const t = $('#toast');
  t.innerHTML = msg; t.className = 'toast ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), kind === 'pr' ? 3500 : 2200);
}

// ---------- Rest timer ----------
let audioCtx;
function unlockAudio() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ } }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function beep() {
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  if (!audioCtx) return;
  [0, 0.25].forEach((t) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
    g.gain.setValueAtTime(0.25, audioCtx.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t + 0.18);
    o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.2);
  });
}
function startRest() {
  if (!state.restSeconds) return;
  rest = { end: Date.now() + state.restSeconds * 1000, total: state.restSeconds * 1000, alerted: false };
  $('#rest').classList.remove('hidden');
  tick();
}
function stopRest() { rest = null; $('#rest').classList.add('hidden'); }
function tick() {
  const el = $('#elapsed');
  if (el && state.active) el.textContent = fmtDur(Date.now() - state.active.start);
  if (!rest) return;
  const left = rest.end - Date.now();
  $('#rest-time').textContent = fmtDur(Math.max(0, left) + 999);
  $('#rest-fill').style.width = Math.max(0, Math.min(100, (left / rest.total) * 100)) + '%';
  if (left <= 0 && !rest.alerted) {
    rest.alerted = true;
    $('#rest-time').textContent = 'Go!';
    beep();
    toast('Rest over. Next set 💪');
    setTimeout(() => { if (rest && rest.alerted) stopRest(); }, 2000);
  }
}
setInterval(tick, 250);

// ---------- Actions ----------
function newWorkout(name, entries = []) {
  const day = new Date().toLocaleDateString(undefined, { weekday: 'long' });
  state.active = { id: uid(), name: name || `${day} workout`, start: Date.now(), entries };
  save(); view = 'workout'; render();
}
function blankSet() { return { weight: '', reps: '', minutes: '', distance: '', done: false, pr: null }; }

// In-app yes/no prompt (replaces the browser's confirm box, which some phones and webviews block)
let askActions = [];
function ask(title, text, buttons) {
  askActions = buttons.map((b) => b.fn || null);
  openModal(`
    <div class="ask">
      <h2>${title}</h2>
      <p>${text}</p>
      ${buttons.map((b, i) => `<button class="btn wide ${b.kind || 'ghost'}" data-act="ask" data-i="${i}">${b.label}</button>`).join('')}
    </div>`);
}

const isFilled = (ex, s) => (isCardio(ex) ? num(s.minutes) > 0 : num(s.reps) > 0);

function discardWorkout() { state.active = null; save(); stopRest(); render(); }

function finishWorkout() {
  const w = state.active;
  let done = 0, pending = 0;
  w.entries.forEach((e) => {
    const ex = getEx(e.exId);
    e.sets.forEach((s) => { if (s.done) done++; else if (isFilled(ex, s)) pending++; });
  });
  if (pending) {
    const buttons = [{ label: 'Count them & finish', kind: 'primary', fn: () => { markFilledDone(); completeWorkout(); } }];
    if (done) buttons.push({ label: 'Finish without them', fn: completeWorkout });
    buttons.push({ label: 'Go back' });
    ask(`${pending} set${pending === 1 ? '' : 's'} not checked off`, "You entered numbers but didn't tap ✓. Should they count?", buttons);
    return;
  }
  if (!done) {
    ask('Nothing to save yet', 'No sets have numbers in them. Fill in your sets and tap ✓ as you finish each one.', [
      { label: 'Go back', kind: 'primary' },
      { label: 'Discard workout', kind: 'text-danger', fn: discardWorkout }
    ]);
    return;
  }
  completeWorkout();
}

// Check off every unchecked set that has numbers in it (in order, so PRs still get detected)
function markFilledDone() {
  state.active.entries.forEach((e) => {
    const ex = getEx(e.exId);
    e.sets.forEach((s) => { if (!s.done && isFilled(ex, s)) { s.done = true; s.pr = checkPR(e, s); } });
  });
}

function completeWorkout() {
  // Build the saved copy without touching the in-progress workout until we're sure
  const w = {
    ...state.active,
    end: Date.now(),
    entries: state.active.entries.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length)
  };
  state.workouts.push(w);
  state.active = null;
  save(); stopRest(); render();
  cloudSyncSoon(); // back it up if signed in
  const st = workoutStats(w);
  const prList = w.entries.flatMap((e) => e.sets.filter((s) => s.pr).map((s) => `<li>🏆 ${esc(getEx(e.exId).name)}: ${setLabel(getEx(e.exId), s)} <small>(${s.pr})</small></li>`));
  openModal(`
    <div class="summary">
      <div class="big-emoji">💪</div>
      <h2>Workout complete</h2>
      <p class="muted">${esc(w.name)} · ${fmtDate(w.start)}</p>
      <section class="stats">
        <div class="stat"><b>${fmtDur(w.end - w.start)}</b><span>time</span></div>
        <div class="stat"><b>${st.sets}</b><span>sets</span></div>
        <div class="stat"><b>${fmtNum(st.volume)}</b><span>${state.units} lifted</span></div>
      </section>
      ${prList.length ? `<h3>New PRs</h3><ul class="pr-list">${prList.join('')}</ul>` : ''}
      <button class="btn primary wide" data-act="close-modal">Done</button>
    </div>`);
}

document.addEventListener('click', (ev) => {
  unlockAudio();
  if (ev.target.id === 'modal') return closeModal();
  const t = ev.target.closest('[data-act]');
  if (!t) return;
  const d = t.dataset, w = state.active;
  const entry = w && d.e !== undefined ? w.entries[+d.e] : null;
  // A tap on an out-of-date screen (the workout changed underneath it): just redraw instead of failing
  if (d.e !== undefined && (!entry || (d.s !== undefined && !entry.sets[+d.s]))) { render(); return; }
  switch (d.act) {
    case 'nav': view = d.view; render(); window.scrollTo(0, 0); break;
    case 'start': newWorkout(); break;
    case 'repeat': {
      const src = state.workouts.find((x) => x.id === d.id);
      newWorkout(src.name, src.entries.map((e) => ({ exId: e.exId, sets: e.sets.map(blankSet) })));
      break;
    }
    case 'add-ex': openPicker(); setTimeout(() => $('#picker-q')?.focus(), 50); break;
    case 'picker-group': picker.group = d.v; renderPickerList(); break;
    case 'pick':
      w.entries.push({ exId: d.id, sets: [blankSet(), blankSet(), blankSet()] });
      save(); closeModal(); render();
      setTimeout(() => document.querySelectorAll('.entry')[w.entries.length - 1]?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      break;
    case 'create-ex': openCreateForm(); break;
    case 'save-custom': {
      const name = $('#cx-name').value.trim();
      if (!name) { toast('Give it a name first'); return; }
      const ex = { id: 'c_' + uid(), name, equipment: $('#cx-equip').value, muscles: { [$('#cx-muscle').value]: 1 }, custom: true };
      if ($('#cx-type').value === 'cardio') { ex.type = 'cardio'; ex.muscles = {}; }
      state.customExercises.push(ex);
      w.entries.push({ exId: ex.id, sets: [blankSet(), blankSet(), blankSet()] });
      save(); closeModal(); render();
      break;
    }
    case 'remove-ex': {
      const idx = +d.e;
      const remove = () => { w.entries.splice(idx, 1); save(); render(); };
      if (entry.sets.some((s) => s.done || isFilled(getEx(entry.exId), s))) {
        ask(`Remove ${esc(getEx(entry.exId).name)}?`, 'Its sets will be removed from this workout.', [
          { label: 'Remove', kind: 'primary', fn: remove }, { label: 'Keep it' }]);
      } else remove();
      break;
    }
    case 'ask': { const fn = askActions[+d.i]; closeModal(); if (fn) fn(); break; }
    case 'add-set': {
      const last = entry.sets[entry.sets.length - 1];
      const s = blankSet();
      if (last) { s.weight = last.weight; s.minutes = ''; } // carry weight forward
      entry.sets.push(s); save(); render(); break;
    }
    case 'del-set': entry.sets.splice(+d.s, 1); save(); render(); break;
    case 'toggle': {
      const s = entry.sets[+d.s];
      const ex = getEx(entry.exId);
      if (s.done) { s.done = false; s.pr = null; save(); render(); break; }
      const prev = (lastSession(entry.exId) || [])[+d.s];
      const [f1, f2] = isCardio(ex) ? ['minutes', 'distance'] : ['weight', 'reps'];
      // empty fields fall back to last time's numbers (the grey placeholders)
      if (s[f1] === '' && prev) s[f1] = prev[f1] ?? '';
      if (s[f2] === '' && prev) s[f2] = prev[f2] ?? '';
      if (isCardio(ex) ? !num(s.minutes) : !num(s.reps)) { toast(isCardio(ex) ? 'Enter minutes first' : 'Enter reps first'); render(); return; }
      const ranked = tierRanked(entry.exId);
      const before = ranked ? tierInfo(entry.exId, true) : null;
      s.done = true;
      s.pr = checkPR(entry, s);
      const after = ranked ? tierInfo(entry.exId, true) : null;
      save(); render();
      if (before && after && before.idx !== undefined && after.idx > before.idx) {
        const t = TIERS[after.idx];
        toast(`<div class="tierup">${tierIcon(after.idx, 64)}<div><b>Tier up!</b> ${esc(ex.name)}<br>You're now <span style="color:${t.color}">${esc(t.name)}</span></div></div>`, 'pr');
        if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
      } else if (s.pr) { toast(`🏆 <b>New PR!</b> ${esc(ex.name)} ${setLabel(ex, s)}<br><small>${s.pr}</small>`, 'pr'); if (navigator.vibrate) navigator.vibrate(80); }
      startRest();
      break;
    }
    case 'finish': finishWorkout(); break;
    case 'discard':
      ask('Discard this workout?', 'Nothing from it will be saved.', [
        { label: 'Discard', kind: 'primary', fn: discardWorkout }, { label: 'Keep going' }]);
      break;
    case 'rest-minus': if (rest) { rest.end -= 15000; tick(); } break;
    case 'rest-plus': if (rest) { rest.end += 15000; rest.total += 15000; rest.alerted = false; tick(); } break;
    case 'rest-skip': stopRest(); break;
    case 'cal-prev': case 'cal-next': {
      const dt = new Date(cal.y, cal.m + (d.act === 'cal-next' ? 1 : -1), 1);
      cal = { y: dt.getFullYear(), m: dt.getMonth() }; selDay = null; render(); break;
    }
    case 'cal-day': {
      selDay = selDay === d.k ? null : d.k;
      const ws = state.workouts.filter((x) => dayKey(x.start) === selDay);
      openHistory = ws.length === 1 ? ws[0].id : null; // one workout that day: open it right away
      render(); break;
    }
    case 'cal-clear': selDay = null; render(); break;
    // ----- Rivals (online) -----
    case 'cl-mode': cloud.email = $('#cl-email')?.value.trim() || cloud.email; cloud.mode = d.v; render(); break;
    case 'cl-auth': {
      const email = $('#cl-email').value.trim(), pass = $('#cl-pass').value;
      if (!/^\S+@\S+\.\S+$/.test(email)) { toast('Enter a valid email'); return; }
      if (cloud.mode === 'signup' && pass.length < 8) { toast('Password needs at least 8 characters'); return; }
      if (!pass) { toast('Enter your password'); return; }
      cloud.email = email;
      cloudRun(() => (cloud.mode === 'signup' ? cloudSignUp(email, pass) : cloudSignIn(email, pass)), "You're in 💪");
      break;
    }
    case 'cl-password':
      openModal(`
        <div class="sheet-head"><h2>Change password</h2><button class="icon-btn" data-act="close-modal">✕</button></div>
        <div class="form"><label>New password <small>At least 8 characters</small><input id="cl-newpass" type="password" autocomplete="new-password"></label>
        <button class="btn primary wide" data-act="cl-password-save">Save password</button></div>`);
      break;
    case 'cl-password-save': {
      const p = $('#cl-newpass').value;
      if (p.length < 8) { toast('Password needs at least 8 characters'); return; }
      closeModal(); cloudRun(() => cloudChangePassword(p), 'Password changed');
      break;
    }
    case 'cl-profile': {
      // Read the boxes now: cloudRun redraws the screen (showing "Saving…") before running
      const username = $('#cl-username').value, display = $('#cl-display').value;
      cloudRun(() => saveProfile(username, display), 'Profile saved');
      break;
    }
    case 'cl-signout': cloudRun(cloudSignOut, 'Signed out'); break;
    case 'cl-sync': cloudRun(async () => { await syncWorkouts(); await loadFriends(); }, 'Synced'); break;
    case 'fr-add': { const who = $('#fr-username').value; cloudRun(() => sendFriendRequest(who), 'Request sent'); break; }
    case 'fr-accept': cloudRun(() => acceptFriend(+d.id), 'New rival added ⚔️'); break;
    case 'fr-remove':
      if (d.name) {
        ask(`Remove ${esc(d.name)}?`, "You'll stop being rivals. You can add each other again later.", [
          { label: 'Remove', kind: 'primary', fn: () => cloudRun(() => removeFriend(+d.id)) }, { label: 'Cancel' }]);
      } else cloudRun(() => removeFriend(+d.id));
      break;
    // ----- Plan tab -----
    case 'pd-days': draft.days = +d.v; if (!SPLITS[draft.split].best.includes(draft.days) && draft.split !== 'custom') {
        const fit = Object.entries(SPLITS).find(([, s]) => s.best.includes(draft.days)); if (fit) draft.split = fit[0]; }
      render(); break;
    case 'pd-split': draft.split = d.v; render(); break;
    case 'pd-goal': draft.goal = d.v; render(); break;
    case 'pd-level': draft.level = d.v; render(); break;
    case 'gym-toggle': gymEditing = !gymEditing; render(); break;
    case 'gym-eq': {
      const g = currentGym(draft.gymId);
      g.equipment = g.equipment.includes(d.k) ? g.equipment.filter((x) => x !== d.k) : g.equipment.concat(d.k);
      save(); render(); break;
    }
    case 'gym-all': currentGym(draft.gymId).equipment = [...ALL_EQUIPMENT]; save(); render(); break;
    case 'gym-none': currentGym(draft.gymId).equipment = []; save(); render(); break;
    case 'gym-new': {
      const g = { id: 'g' + uid(), name: `Gym ${state.gyms.length + 1}`, equipment: ['dumbbell'] };
      state.gyms.push(g); draft.gymId = g.id; gymEditing = true; save(); render(); break;
    }
    case 'gym-del': {
      const g = currentGym(draft.gymId);
      ask(`Delete ${esc(g.name)}?`, 'Its equipment list will be removed.', [
        { label: 'Delete', kind: 'primary', fn: () => { state.gyms = state.gyms.filter((x) => x.id !== g.id); draft.gymId = state.gyms[0].id; save(); render(); } },
        { label: 'Cancel' }]);
      break;
    }
    case 'plan-build': {
      const gym = currentGym(draft.gymId);
      state.plan = generatePlan({ ...draft, gymId: gym.id, equipment: [...gym.equipment], custom: draft.split === 'custom' ? draft.custom.slice(0, draft.days) : [] });
      planEditing = false; gymEditing = false; draft = null; save(); render(); window.scrollTo(0, 0);
      toast('Plan ready 💪');
      break;
    }
    case 'plan-edit': planEditing = true; draft = newDraft(); render(); window.scrollTo(0, 0); break;
    case 'plan-cancel': planEditing = false; gymEditing = false; draft = null; render(); break;
    case 'plan-del':
      ask('Delete your plan?', 'Your logged workouts stay. Only the weekly plan is removed.', [
        { label: 'Delete plan', kind: 'primary', fn: () => { state.plan = null; draft = null; save(); render(); } }, { label: 'Cancel' }]);
      break;
    case 'plan-start': startPlanDay(+d.d); break;
    case 'plan-swap': openSwap(+d.d, +d.i); break;
    case 'plan-swap-pick': {
      const it = state.plan.schedule[swapTarget.wd].items[swapTarget.i];
      it.exId = d.id; save(); closeModal(); render(); break;
    }
    case 'plan-rest': state.restSeconds = +d.v; save(); render(); toast(`Rest timer set to ${fmtDur(+d.v * 1000)}`); break;
    case 'body-prev': bodyWeek--; render(); break;
    case 'body-next': if (bodyWeek < 0) { bodyWeek++; render(); } break;
    case 'body-sex': state.bodySex = d.v; save(); render(); break;
    case 'muscle': bodyMuscle = bodyMuscle === d.m ? null : d.m; render(); break;
    case 'toggle-history': openHistory = openHistory === d.id ? null : d.id; render(); break;
    case 'delete-workout':
      ask('Delete this workout?', "It will be gone for good and won't count toward your records.", [
        { label: 'Delete', kind: 'primary', fn: () => {
          state.workouts = state.workouts.filter((x) => x.id !== d.id);
          if (state.cloudUser) state.deletedIds = (state.deletedIds || []).concat(d.id); // remove the backup too
          save(); render(); cloudSyncSoon();
        } },
        { label: 'Cancel' }]);
      break;
    case 'toggle-tier': openTier = openTier === d.id ? null : d.id; $('#tiers').innerHTML = renderTiers(); break;
    case 'toggle-record': openRecord = openRecord === d.id ? null : d.id; $('#record-list').innerHTML = renderRecordList(records().filter((r) => r.ex.name.toLowerCase().includes(recordQuery.toLowerCase()))); break;
    case 'units': state.units = d.v; save(); render(); break;
    case 'rest-default': state.restSeconds = +d.v; save(); render(); break;
    case 'export': {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `rep-rivals-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      break;
    }
    case 'import': $('#import-file').click(); break;
    case 'wipe':
      ask('Delete ALL data?', 'Every workout and setting on this device will be erased. This cannot be undone.', [
        { label: 'Delete everything', kind: 'primary', fn: () => { state = defaultState(); save(); stopRest(); render(); toast('All data deleted'); } },
        { label: 'Cancel' }]);
      break;
    case 'close-modal': closeModal(); break;
  }
});

document.addEventListener('input', (ev) => {
  const t = ev.target, d = t.dataset;
  switch (d.act) {
    case 'field': {
      const s = state.active?.entries[+d.e]?.sets[+d.s];
      if (!s) { render(); break; }
      s[d.f] = t.value.replace(',', '.'); save(); break;
    }
    case 'wname': state.active.name = t.value; save(); break;
    case 'set-name': state.name = t.value; save(); break;
    case 'set-bw': state.bodyweight = t.value.replace(',', '.'); save(); break;
    case 'gym-name': currentGym(draft.gymId).name = t.value; save(); break;
    case 'picker-search': picker.q = t.value; renderPickerList(); break;
    case 'record-search': recordQuery = t.value; $('#record-list').innerHTML = renderRecordList(records().filter((r) => r.ex.name.toLowerCase().includes(recordQuery.toLowerCase()))); break;
  }
});

document.addEventListener('change', (ev) => {
  // Bodyweight typed on the Records page: refresh tiers once they finish typing
  if (ev.target.dataset.act === 'set-bw' && view === 'records') { $('#tiers').innerHTML = renderTiers(); return; }
  if (ev.target.dataset.act === 'pd-gym') { draft.gymId = ev.target.value; render(); return; }
  if (ev.target.dataset.act === 'pd-custom') { draft.custom[+ev.target.dataset.i] = ev.target.value; return; }
  if (ev.target.dataset.act === 'gym-name') { render(); return; }
  if (ev.target.id !== 'import-file') return;
  const file = ev.target.files[0];
  if (!file) return;
  file.text().then((txt) => {
    const data = JSON.parse(txt);
    if (!data || !Array.isArray(data.workouts)) throw new Error('bad file');
    ask('Restore this backup?', `The data on this device will be replaced with the backup (${data.workouts.length} workouts).`, [
      { label: 'Restore', kind: 'primary', fn: () => { state = Object.assign(defaultState(), data); save(); render(); toast('Backup restored'); } },
      { label: 'Cancel' }]);
  }).catch(() => toast("That file isn't a Rep Rivals backup"));
  ev.target.value = '';
});

// Keep the timer honest when the phone is locked or the app is in the background
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

// Offline support
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

render();

// Online features connect after the page (and the online library) has loaded
window.addEventListener('load', () => {
  cloudInit().catch(() => { cloud.ready = true; }).finally(() => { if (view === 'rivals') render(); });
});
