// Phase 3: workout plan generator. Pure data + logic; the Plan tab UI lives in app.js.

// ---------- Gym equipment ----------
const GYM_EQUIPMENT = [
  ['barbell', 'Barbells & plates'], ['dumbbell', 'Dumbbells'], ['cable', 'Cable machine'],
  ['smith', 'Smith machine'], ['kettlebell', 'Kettlebells'], ['pullup_bar', 'Pull-up bar'], ['dip_bars', 'Dip bars'],
  ['leg_press', 'Leg press'], ['hack_squat', 'Hack squat'], ['leg_curl', 'Leg curl machine'], ['leg_extension', 'Leg extension machine'],
  ['chest_press', 'Chest press machine'], ['pec_deck', 'Pec deck / rear delt machine'], ['shoulder_press_machine', 'Shoulder press machine'],
  ['row_machine', 'Row machine (seated or T-bar)'], ['assisted_pullup', 'Assisted pull-up machine'], ['calf_machine', 'Calf raise machine'],
  ['hip_machines', 'Hip abductor / adductor machines'], ['preacher', 'Preacher curl bench']
];
const ALL_EQUIPMENT = GYM_EQUIPMENT.map(([k]) => k);

// What each exercise needs (anything not listed: based on its equipment type; bodyweight = nothing)
const EX_NEEDS = {
  chest_press_machine: 'chest_press', pec_deck: 'pec_deck', reverse_pec_deck: 'pec_deck',
  t_bar_row: 'row_machine', machine_row: 'row_machine', assisted_pull_up: 'assisted_pullup',
  machine_shoulder_press: 'shoulder_press_machine', preacher_curl: 'preacher',
  leg_press: 'leg_press', hack_squat: 'hack_squat', leg_curl: 'leg_curl', seated_leg_curl: 'leg_curl', leg_extension: 'leg_extension',
  calf_raise: 'calf_machine', seated_calf_raise: 'calf_machine', adductor_machine: 'hip_machines', abductor_machine: 'hip_machines',
  pull_up: 'pullup_bar', chin_up: 'pullup_bar', hanging_leg_raise: 'pullup_bar', dips: 'dip_bars'
};
function exAvailable(ex, equipment) {
  if (ex.type === 'cardio') return false;
  const need = EX_NEEDS[ex.id] || ({ barbell: 'barbell', dumbbell: 'dumbbell', cable: 'cable', smith: 'smith', kettlebell: 'kettlebell' })[ex.equipment];
  return !need || equipment.includes(need);
}

// ---------- Movement slots: candidates in order of preference ----------
const SLOTS = {
  chest_press: ['bench_press', 'db_bench', 'chest_press_machine', 'smith_bench', 'push_up'],
  incline_press: ['incline_db_bench', 'incline_bench', 'smith_bench', 'chest_press_machine', 'push_up'],
  chest_fly: ['cable_fly', 'pec_deck', 'db_fly', 'dips', 'push_up'],
  vertical_pull: ['pull_up', 'lat_pulldown', 'assisted_pull_up', 'chin_up'],
  row: ['barbell_row', 'seated_cable_row', 'db_row', 'machine_row', 't_bar_row'],
  row2: ['seated_cable_row', 'db_row', 'machine_row', 't_bar_row', 'barbell_row'],
  shoulder_press: ['ohp', 'db_shoulder_press', 'machine_shoulder_press'],
  lateral: ['lateral_raise', 'cable_lateral_raise'],
  rear_delt: ['face_pull', 'reverse_pec_deck', 'rear_delt_fly'],
  // Research-backed picks first: incline + preacher curls grow different parts of the biceps,
  // overhead triceps work beats pushdowns, seated leg curls beat lying, leg extensions hit the quad squats miss
  biceps: ['incline_db_curl', 'db_curl', 'cable_curl', 'barbell_curl', 'preacher_curl', 'hammer_curl'],
  biceps2: ['preacher_curl', 'hammer_curl', 'cable_curl', 'db_curl', 'barbell_curl'],
  triceps: ['overhead_tricep_ext', 'db_overhead_ext', 'skull_crusher', 'tricep_pushdown', 'close_grip_bench', 'dips', 'db_kickback'],
  triceps2: ['tricep_pushdown', 'skull_crusher', 'dips', 'db_kickback', 'close_grip_bench', 'overhead_tricep_ext', 'db_overhead_ext'],
  squat: ['squat', 'hack_squat', 'leg_press', 'smith_squat', 'goblet_squat', 'bulgarian_split_squat'],
  quad2: ['leg_extension', 'leg_press', 'bulgarian_split_squat', 'hack_squat', 'lunge', 'goblet_squat'],
  hinge: ['rdl', 'deadlift', 'db_rdl', 'kb_swing', 'hip_thrust', 'back_extension'],
  deadlift: ['deadlift', 'rdl', 'db_rdl', 'kb_swing', 'back_extension'],
  ham_curl: ['seated_leg_curl', 'leg_curl', 'db_rdl', 'rdl', 'back_extension', 'kb_swing'],
  glutes: ['hip_thrust', 'abductor_machine', 'bulgarian_split_squat', 'back_extension'],
  calves: ['calf_raise', 'seated_calf_raise', 'db_calf_raise'],
  abs: ['cable_crunch', 'hanging_leg_raise', 'ab_wheel', 'crunch'],
  abs2: ['hanging_leg_raise', 'lying_leg_raise', 'ab_wheel', 'decline_crunch', 'crunch'],
  obliques: ['cable_woodchop', 'russian_twist', 'bicycle_crunch'],
  traps: ['shrug']
};

// ---------- Day types: [slot, role] in priority order (c = compound, i = isolation) ----------
const DAY_TYPES = {
  // Slot order = priority: the most important movements for each muscle come first, so shorter sessions still cover everything
  push: { label: 'Push', slots: [['chest_press', 'c'], ['shoulder_press', 'c'], ['triceps', 'i'], ['lateral', 'i'], ['incline_press', 'c'], ['chest_fly', 'i'], ['triceps2', 'i']] },
  pull: { label: 'Pull', slots: [['vertical_pull', 'c'], ['row', 'c'], ['biceps', 'i'], ['rear_delt', 'i'], ['row2', 'c'], ['biceps2', 'i'], ['traps', 'i']] },
  legs: { label: 'Legs', slots: [['squat', 'c'], ['hinge', 'c'], ['ham_curl', 'i'], ['calves', 'i'], ['quad2', 'c'], ['abs', 'i'], ['glutes', 'i']] },
  upper: { label: 'Upper', slots: [['chest_press', 'c'], ['row', 'c'], ['shoulder_press', 'c'], ['vertical_pull', 'c'], ['biceps', 'i'], ['triceps', 'i'], ['lateral', 'i']] },
  lower: { label: 'Lower', slots: [['squat', 'c'], ['hinge', 'c'], ['ham_curl', 'i'], ['calves', 'i'], ['quad2', 'c'], ['abs', 'i'], ['glutes', 'i']] },
  full: { label: 'Full body A', slots: [['squat', 'c'], ['chest_press', 'c'], ['row', 'c'], ['hinge', 'c'], ['shoulder_press', 'c'], ['biceps', 'i'], ['triceps', 'i']] },
  full_b: { label: 'Full body B', slots: [['deadlift', 'c'], ['incline_press', 'c'], ['vertical_pull', 'c'], ['quad2', 'c'], ['lateral', 'i'], ['ham_curl', 'i'], ['abs', 'i']] },
  chest: { label: 'Chest', slots: [['chest_press', 'c'], ['incline_press', 'c'], ['chest_fly', 'i'], ['triceps2', 'i'], ['abs', 'i']] },
  back: { label: 'Back', slots: [['vertical_pull', 'c'], ['row', 'c'], ['row2', 'c'], ['rear_delt', 'i'], ['traps', 'i']] },
  shoulders: { label: 'Shoulders', slots: [['shoulder_press', 'c'], ['lateral', 'i'], ['rear_delt', 'i'], ['traps', 'i'], ['abs', 'i']] },
  arms: { label: 'Arms', slots: [['biceps', 'i'], ['triceps', 'i'], ['biceps2', 'i'], ['triceps2', 'i'], ['abs', 'i']] },
  chest_back: { label: 'Chest & Back', slots: [['chest_press', 'c'], ['vertical_pull', 'c'], ['incline_press', 'c'], ['row', 'c'], ['chest_fly', 'i'], ['abs', 'i']] },
  shoulders_arms: { label: 'Shoulders & Arms', slots: [['shoulder_press', 'c'], ['lateral', 'i'], ['biceps', 'i'], ['triceps', 'i'], ['rear_delt', 'i'], ['biceps2', 'i'], ['triceps2', 'i']] },
  abs: { label: 'Abs', slots: [['abs', 'i'], ['abs2', 'i'], ['obliques', 'i'], ['abs', 'i'], ['obliques', 'i']] },
  blank: { label: 'Pick my own', slots: [] } // empty day: you add the exercises yourself
};

// best = "Good fit" (trains each muscle about twice a week at that many days). ok = works, but each muscle gets hit only once a week.
// Research: the split name matters little; hitting each muscle 2x/week with enough hard sets is what counts.
const SPLITS = {
  full: { label: 'Full body', desc: 'Whole body every session', rotation: ['full', 'full_b'], best: [2, 3], ok: [4] },
  upper_lower: { label: 'Upper / Lower', desc: 'Alternate upper and lower body', rotation: ['upper', 'lower'], best: [4], ok: [2, 6] },
  ulppl: { label: 'Upper / Lower / Push / Pull / Legs', desc: 'Upper and lower, then push, pull and legs', rotation: ['upper', 'lower', 'push', 'pull', 'legs'], best: [5], ok: [] },
  ppl: { label: 'Push / Pull / Legs', desc: 'Pushing, pulling, then legs', rotation: ['push', 'pull', 'legs'], best: [6, 7], ok: [3] },
  bro: { label: 'Bro split', desc: 'One muscle group per day', rotation: ['chest', 'back', 'legs', 'shoulders', 'arms'], best: [], ok: [5] },
  arnold: { label: 'Arnold split', desc: 'Chest & back, shoulders & arms, legs', rotation: ['chest_back', 'shoulders_arms', 'legs'], best: [], ok: [6] },
  custom: { label: 'Build your own', desc: 'Choose what you train each day of the week, then pick exercises if you want', rotation: null, best: [], ok: [] }
};

// Which weekdays you train (0 = Monday)
const TRAINING_DAYS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// eff = how many reps to leave "in the tank" (reps you could still do) for compounds (c) and isolations (i)
const GOALS = {
  strength: { label: 'Strength', c: [3, 6], i: [8, 12], rest: 180, eff: { c: [1, 3], i: [1, 2] } },
  muscle: { label: 'Muscle', c: [6, 10], i: [10, 15], rest: 120, eff: { c: [1, 2], i: [0, 1] } },
  general: { label: 'General fitness', c: [8, 12], i: [12, 15], rest: 90, eff: { c: [2, 3], i: [2, 3] } }
};
// Beginners misjudge how close they are to failure, so they keep a little more in the tank
function effortFor(goal, level, role) {
  if (level === 'beginner') return [2, 3];
  return ((GOALS[goal] || GOALS.muscle).eff[role === 'c' ? 'c' : 'i']);
}
const effortLabel = (e) => !e ? '' : e[1] === 1 && e[0] === 0 ? 'Last set to failure' : `Stop ${e[0]}–${e[1]} reps short of failure`;
const effortShort = (e) => !e ? '' : e[0] === 0 ? '0–1 reps left' : `${e[0]}–${e[1]} reps left`;

// Most sets one muscle should get in one workout. Past about 10, extra sets stop adding growth.
const SESSION_CAP = 10;
// Muscles that are really one muscle for this purpose
const CAP_GROUP = { upper_chest: 'chest', lats: 'back', upper_back: 'back', lower_abs: 'abs', obliques: 'abs' };
// Sets per muscle for a list of plan items (each exercise counts once per muscle group, at its biggest share)
function sessionLoad(items) {
  const load = {};
  items.forEach((it) => Object.entries(exShares(it.exId)).forEach(([g, s]) => (load[g] = (load[g] || 0) + it.sets * s)));
  return load;
}
function exShares(exId) {
  const out = {};
  Object.entries(getEx(exId).muscles || {}).forEach(([m, s]) => { const g = CAP_GROUP[m] || m; out[g] = Math.max(out[g] || 0, s); });
  return out;
}
const capLabel = (g) => ({ chest: 'Chest', back: 'Back', abs: 'Abs' })[g] || MUSCLES[g] || g;
const LEVELS = {
  beginner: { label: 'Beginner', c: 3, i: 2, max: 5 },
  intermediate: { label: 'Intermediate', c: 3, i: 3, max: 6 },
  advanced: { label: 'Advanced', c: 4, i: 3, max: 7 }
};

// Choose an exercise for a slot. `variant` > 0 picks an alternative so repeated day types differ.
function pickForSlot(slot, equipment, used, variant = 0) {
  const avail = SLOTS[slot].filter((id) => !used.has(id) && exAvailable(getEx(id), equipment));
  if (!avail.length) return null;
  return avail[Math.min(variant, avail.length - 1)];
}

function buildDay(type, opts, variant) {
  const goal = GOALS[opts.goal], lvl = LEVELS[opts.level];
  const heavyWeek = opts.days >= 6; // training 6-7 days: a bit less per session so you can recover
  const max = lvl.max;
  const used = new Set(), items = [], load = {};
  for (const [slot, slotRole] of DAY_TYPES[type].slots) {
    if (items.length >= max) break;
    const exId = pickForSlot(slot, opts.equipment, used, variant);
    if (!exId) continue;
    // A compound slot filled by a one-muscle exercise (e.g. leg extension) gets isolation reps and sets
    const bigMuscles = Object.values(getEx(exId).muscles || {}).filter((s) => s >= 0.5).length;
    const role = slotRole === 'c' && bigMuscles < 2 ? 'i' : slotRole;
    let sets = lvl[role];
    if (heavyWeek && role === 'i') sets = Math.max(2, sets - 1);
    // Keep every muscle at or under SESSION_CAP sets today: trim this exercise, or skip it if 2 sets won't fit
    const shares = exShares(exId);
    Object.entries(shares).forEach(([g, s]) => { if (s > 0) sets = Math.min(sets, Math.floor((SESSION_CAP - (load[g] || 0)) / s + 1e-9)); });
    if (sets < 2) continue;
    used.add(exId);
    Object.entries(shares).forEach(([g, s]) => (load[g] = (load[g] || 0) + sets * s));
    items.push({ exId, slot, role, sets, reps: [...goal[role]], effort: effortFor(opts.goal, opts.level, role) });
  }
  return { type, label: DAY_TYPES[type].label, items };
}

// Default week for "Build your own": fills in the usual training days, the rest are rest days
function defaultWeek(days, seq) {
  const week = Array(7).fill('rest');
  const order = seq && seq.length ? seq : ['push', 'pull', 'legs'];
  (TRAINING_DAYS[days] || TRAINING_DAYS[4]).forEach((wd, n) => (week[wd] = order[n % order.length] || 'rest'));
  return week;
}

// opts: { split, days, goal, level, equipment, week: [dayType or 'rest' for Monday..Sunday] (custom only) }
function generatePlan(opts) {
  const custom = opts.split === 'custom';
  const week = custom ? (opts.week || defaultWeek(opts.days, opts.custom)) : null;
  // 7 days: six lifting days plus a light Sunday (a seventh hard workout adds nothing and costs recovery)
  const lightSunday = !custom && opts.days === 7;
  const trainDays = custom ? [0, 1, 2, 3, 4, 5, 6].filter((wd) => week[wd] && week[wd] !== 'rest') : TRAINING_DAYS[lightSunday ? 6 : opts.days];
  if (custom) opts = { ...opts, week, days: trainDays.length };
  const seq = custom ? null : SPLITS[opts.split].rotation;
  const seen = {};
  let fullCount = 0;
  const schedule = Array(7).fill(null);
  trainDays.forEach((wd, n) => {
    const type = custom ? week[wd] : seq[n % seq.length];
    if (!type || type === 'rest') return;
    const variant = seen[type] || 0;
    seen[type] = variant + 1;
    schedule[wd] = buildDay(type, opts, variant);
    if (type === 'blank') schedule[wd].label = 'My workout';
    const letter = (i) => String.fromCharCode(65 + i);
    if (type === 'full' || type === 'full_b') schedule[wd].label = 'Full body ' + letter(fullCount++); // A, B, C...
    else if (variant) schedule[wd].label += ' ' + letter(variant); // Push B, Push C...
  });
  if (lightSunday) {
    const light = { type: 'light', label: 'Light day', items: [] };
    const plan = { goal: opts.goal, level: opts.level };
    light.items.push({ ...planItemFor('walk', plan), sets: 1, effort: null });
    ['abs', 'obliques'].forEach((slot) => {
      const id = pickForSlot(slot, opts.equipment, new Set(light.items.map((i) => i.exId)));
      if (id) light.items.push({ ...planItemFor(id, plan), effort: [2, 3] });
    });
    schedule[6] = light;
  }
  return { ...opts, schedule, created: Date.now() };
}

// Weekly sets per muscle the plan gives (same counting as the muscle map)
function planVolume(plan) {
  const vol = {};
  Object.keys(MUSCLES).forEach((k) => (vol[k] = 0));
  plan.schedule.forEach((day) => day && day.items.forEach((it) => {
    Object.entries(getEx(it.exId).muscles).forEach(([m, share]) => { if (m in vol) vol[m] += it.sets * share; });
  }));
  return vol;
}

// A plan item for an exercise you added yourself: sets and reps follow your plan's goal and experience
function planItemFor(exId, plan) {
  const ex = getEx(exId);
  const big = Object.values(ex.muscles || {}).filter((s) => s >= 0.5).length >= 3; // works lots of muscles = compound
  const role = big ? 'c' : 'i';
  const goal = GOALS[plan.goal] || GOALS.muscle, lvl = LEVELS[plan.level] || LEVELS.beginner;
  return { exId, slot: null, role, sets: lvl[role], reps: [...goal[role]], effort: effortFor(plan.goal, plan.level, role) };
}

// Alternatives for swapping an exercise: same slot first, then anything hitting the same main muscle
function swapOptions(item, equipment, dayItems) {
  const taken = new Set(dayItems.map((i) => i.exId));
  const main = Object.entries(getEx(item.exId).muscles).sort((a, b) => b[1] - a[1])[0]?.[0];
  const fromSlot = (SLOTS[item.slot] || []);
  const sameMuscle = allExercises().filter((e) => main && Object.entries(e.muscles).sort((a, b) => b[1] - a[1])[0]?.[0] === main).map((e) => e.id);
  return [...new Set([...fromSlot, ...sameMuscle])]
    .filter((id) => id !== item.exId && !taken.has(id) && exAvailable(getEx(id), equipment));
}
