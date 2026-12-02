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
  leg_press: 'leg_press', hack_squat: 'hack_squat', leg_curl: 'leg_curl', leg_extension: 'leg_extension',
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
  biceps: ['db_curl', 'barbell_curl', 'cable_curl', 'preacher_curl', 'hammer_curl'],
  biceps2: ['hammer_curl', 'preacher_curl', 'cable_curl', 'db_curl', 'barbell_curl'],
  triceps: ['tricep_pushdown', 'skull_crusher', 'overhead_tricep_ext', 'db_overhead_ext', 'close_grip_bench', 'dips', 'db_kickback'],
  triceps2: ['overhead_tricep_ext', 'db_overhead_ext', 'skull_crusher', 'dips', 'db_kickback', 'close_grip_bench', 'tricep_pushdown'],
  squat: ['squat', 'hack_squat', 'leg_press', 'smith_squat', 'goblet_squat', 'bulgarian_split_squat'],
  quad2: ['leg_press', 'bulgarian_split_squat', 'hack_squat', 'lunge', 'goblet_squat', 'leg_extension'],
  hinge: ['rdl', 'deadlift', 'db_rdl', 'kb_swing', 'hip_thrust', 'back_extension'],
  deadlift: ['deadlift', 'rdl', 'db_rdl', 'kb_swing', 'back_extension'],
  ham_curl: ['leg_curl', 'db_rdl', 'rdl', 'back_extension', 'kb_swing'],
  glutes: ['hip_thrust', 'abductor_machine', 'bulgarian_split_squat', 'back_extension'],
  calves: ['calf_raise', 'seated_calf_raise', 'db_calf_raise'],
  abs: ['cable_crunch', 'hanging_leg_raise', 'ab_wheel', 'crunch'],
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
  shoulders_arms: { label: 'Shoulders & Arms', slots: [['shoulder_press', 'c'], ['lateral', 'i'], ['biceps', 'i'], ['triceps', 'i'], ['rear_delt', 'i'], ['biceps2', 'i'], ['triceps2', 'i']] }
};

const SPLITS = {
  full: { label: 'Full body', desc: 'Whole body every session', rotation: ['full', 'full_b'], best: [2, 3] },
  upper_lower: { label: 'Upper / Lower', desc: 'Alternate upper and lower body', rotation: ['upper', 'lower'], best: [4] },
  ppl: { label: 'Push / Pull / Legs', desc: 'Pushing, pulling, then legs', rotation: ['push', 'pull', 'legs'], best: [3, 6, 7] },
  bro: { label: 'Bro split', desc: 'One muscle group per day', rotation: ['chest', 'back', 'legs', 'shoulders', 'arms'], best: [5] },
  arnold: { label: 'Arnold split', desc: 'Chest & back, shoulders & arms, legs', rotation: ['chest_back', 'shoulders_arms', 'legs'], best: [6] },
  custom: { label: 'Build your own', desc: 'Pick what each day trains', rotation: null, best: [] }
};

// Which weekdays you train (0 = Monday)
const TRAINING_DAYS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const GOALS = {
  strength: { label: 'Strength', c: [3, 6], i: [8, 12], rest: 180 },
  muscle: { label: 'Muscle', c: [6, 10], i: [10, 15], rest: 120 },
  general: { label: 'General fitness', c: [8, 12], i: [12, 15], rest: 90 }
};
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
  const used = new Set(), items = [];
  for (const [slot, role] of DAY_TYPES[type].slots) {
    if (items.length >= max) break;
    const exId = pickForSlot(slot, opts.equipment, used, variant);
    if (!exId) continue;
    used.add(exId);
    let sets = lvl[role];
    if (heavyWeek && role === 'i') sets = Math.max(2, sets - 1);
    items.push({ exId, slot, role, sets, reps: [...goal[role]] });
  }
  return { type, label: DAY_TYPES[type].label, items };
}

// opts: { split, days, goal, level, equipment, custom: [dayType per training day] }
function generatePlan(opts) {
  const trainDays = TRAINING_DAYS[opts.days];
  const seq = opts.split === 'custom' ? opts.custom : SPLITS[opts.split].rotation;
  const seen = {};
  let fullCount = 0;
  const schedule = Array(7).fill(null);
  trainDays.forEach((wd, n) => {
    const type = seq[n % seq.length];
    if (!type || type === 'rest') return;
    const variant = seen[type] || 0;
    seen[type] = variant + 1;
    schedule[wd] = buildDay(type, opts, variant);
    const letter = (i) => String.fromCharCode(65 + i);
    if (type === 'full' || type === 'full_b') schedule[wd].label = 'Full body ' + letter(fullCount++); // A, B, C...
    else if (variant) schedule[wd].label += ' ' + letter(variant); // Push B, Push C...
  });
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

// Alternatives for swapping an exercise: same slot first, then anything hitting the same main muscle
function swapOptions(item, equipment, dayItems) {
  const taken = new Set(dayItems.map((i) => i.exId));
  const main = Object.entries(getEx(item.exId).muscles).sort((a, b) => b[1] - a[1])[0]?.[0];
  const fromSlot = (SLOTS[item.slot] || []);
  const sameMuscle = allExercises().filter((e) => main && Object.entries(e.muscles).sort((a, b) => b[1] - a[1])[0]?.[0] === main).map((e) => e.id);
  return [...new Set([...fromSlot, ...sameMuscle])]
    .filter((id) => id !== item.exId && !taken.has(id) && exAvailable(getEx(id), equipment));
}
