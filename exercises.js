// Built-in exercise library.
// `muscles` maps each muscle to how much one set counts for it (1 = full set, 0.5 = half).
// Phase 2's muscle heatmap will use these numbers; Phase 3's plan generator will use `equipment`.

// Keys are kept stable so old saved data keeps working; labels can change freely.
const MUSCLES = {
  upper_chest: 'Upper chest', chest: 'Mid/lower chest',
  front_delts: 'Front delts', side_delts: 'Side delts', rear_delts: 'Rear delts',
  traps: 'Upper traps', upper_back: 'Mid back', lats: 'Lats', lower_back: 'Lower back',
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms',
  abs: 'Upper abs', lower_abs: 'Lower abs', obliques: 'Obliques',
  glutes: 'Glutes', glute_med: 'Side glutes', quads: 'Quads', hamstrings: 'Hamstrings',
  adductors: 'Inner thighs', calves: 'Calves'
};

const MUSCLE_GROUP = {
  upper_chest: 'Chest', chest: 'Chest',
  lats: 'Back', upper_back: 'Back', traps: 'Back', lower_back: 'Back',
  front_delts: 'Shoulders', side_delts: 'Shoulders', rear_delts: 'Shoulders',
  biceps: 'Arms', triceps: 'Arms', forearms: 'Arms',
  quads: 'Legs', hamstrings: 'Legs', glutes: 'Legs', glute_med: 'Legs', calves: 'Legs', adductors: 'Legs',
  abs: 'Core', lower_abs: 'Core', obliques: 'Core'
};

const GROUPS = ['All', 'Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Cardio'];

const EQUIPMENT = {
  barbell: 'Barbell', dumbbell: 'Dumbbell', machine: 'Machine', cable: 'Cable',
  bodyweight: 'Bodyweight', smith: 'Smith machine', kettlebell: 'Kettlebell', cardio: 'Cardio machine', other: 'Other'
};

const EXERCISES = [
  // Chest
  { id: 'bench_press', name: 'Bench Press', equipment: 'barbell', muscles: { chest: 1, upper_chest: 0.5, triceps: 0.5, front_delts: 0.5 } },
  { id: 'incline_bench', name: 'Incline Bench Press', equipment: 'barbell', muscles: { upper_chest: 1, chest: 0.5, front_delts: 0.5, triceps: 0.5 } },
  { id: 'db_bench', name: 'Dumbbell Bench Press', equipment: 'dumbbell', muscles: { chest: 1, upper_chest: 0.5, triceps: 0.5, front_delts: 0.5 } },
  { id: 'incline_db_bench', name: 'Incline Dumbbell Press', equipment: 'dumbbell', muscles: { upper_chest: 1, chest: 0.5, front_delts: 0.5, triceps: 0.5 } },
  { id: 'chest_press_machine', name: 'Chest Press Machine', equipment: 'machine', muscles: { chest: 1, upper_chest: 0.5, triceps: 0.5, front_delts: 0.5 } },
  { id: 'smith_bench', name: 'Smith Machine Bench Press', equipment: 'smith', muscles: { chest: 1, upper_chest: 0.5, triceps: 0.5, front_delts: 0.5 } },
  { id: 'pec_deck', name: 'Pec Deck', equipment: 'machine', muscles: { chest: 1, upper_chest: 0.5 } },
  { id: 'db_fly', name: 'Dumbbell Fly', equipment: 'dumbbell', muscles: { chest: 1, upper_chest: 0.5 } },
  { id: 'cable_fly', name: 'Cable Fly', equipment: 'cable', muscles: { chest: 1, upper_chest: 0.5 } },
  { id: 'dips', name: 'Dips', equipment: 'bodyweight', muscles: { chest: 1, triceps: 1, front_delts: 0.5 } },
  { id: 'push_up', name: 'Push-Up', equipment: 'bodyweight', muscles: { chest: 1, upper_chest: 0.25, triceps: 0.5, front_delts: 0.5 } },

  // Back
  { id: 'deadlift', name: 'Deadlift', equipment: 'barbell', muscles: { hamstrings: 1, glutes: 1, lower_back: 1, traps: 0.5, quads: 0.5, forearms: 0.5 } },
  { id: 'pull_up', name: 'Pull-Up', equipment: 'bodyweight', muscles: { lats: 1, upper_back: 0.5, biceps: 0.5 } },
  { id: 'chin_up', name: 'Chin-Up', equipment: 'bodyweight', muscles: { lats: 1, biceps: 1, upper_back: 0.5 } },
  { id: 'assisted_pull_up', name: 'Assisted Pull-Up Machine', equipment: 'machine', muscles: { lats: 1, upper_back: 0.5, biceps: 0.5 } },
  { id: 'lat_pulldown', name: 'Lat Pulldown', equipment: 'cable', muscles: { lats: 1, upper_back: 0.5, biceps: 0.5 } },
  { id: 'barbell_row', name: 'Barbell Row', equipment: 'barbell', muscles: { upper_back: 1, lats: 1, rear_delts: 0.5, biceps: 0.5 } },
  { id: 'db_row', name: 'Dumbbell Row', equipment: 'dumbbell', muscles: { lats: 1, upper_back: 1, biceps: 0.5 } },
  { id: 'seated_cable_row', name: 'Seated Cable Row', equipment: 'cable', muscles: { upper_back: 1, lats: 1, biceps: 0.5 } },
  { id: 't_bar_row', name: 'T-Bar Row', equipment: 'machine', muscles: { upper_back: 1, lats: 1, biceps: 0.5 } },
  { id: 'machine_row', name: 'Machine Row', equipment: 'machine', muscles: { upper_back: 1, lats: 1, biceps: 0.5 } },
  { id: 'face_pull', name: 'Face Pull', equipment: 'cable', muscles: { rear_delts: 1, upper_back: 0.5 } },
  { id: 'shrug', name: 'Dumbbell Shrug', equipment: 'dumbbell', muscles: { traps: 1 } },
  { id: 'back_extension', name: 'Back Extension', equipment: 'bodyweight', muscles: { lower_back: 1, glutes: 0.5, hamstrings: 0.5 } },

  // Shoulders
  { id: 'ohp', name: 'Overhead Press', equipment: 'barbell', muscles: { front_delts: 1, side_delts: 0.5, triceps: 0.5 } },
  { id: 'db_shoulder_press', name: 'Dumbbell Shoulder Press', equipment: 'dumbbell', muscles: { front_delts: 1, side_delts: 0.5, triceps: 0.5 } },
  { id: 'machine_shoulder_press', name: 'Shoulder Press Machine', equipment: 'machine', muscles: { front_delts: 1, side_delts: 0.5, triceps: 0.5 } },
  { id: 'lateral_raise', name: 'Lateral Raise', equipment: 'dumbbell', muscles: { side_delts: 1 } },
  { id: 'cable_lateral_raise', name: 'Cable Lateral Raise', equipment: 'cable', muscles: { side_delts: 1 } },
  { id: 'rear_delt_fly', name: 'Rear Delt Fly', equipment: 'dumbbell', muscles: { rear_delts: 1, upper_back: 0.5 } },
  { id: 'reverse_pec_deck', name: 'Reverse Pec Deck', equipment: 'machine', muscles: { rear_delts: 1, upper_back: 0.5 } },

  // Arms
  { id: 'barbell_curl', name: 'Barbell Curl', equipment: 'barbell', muscles: { biceps: 1, forearms: 0.25 } },
  { id: 'db_curl', name: 'Dumbbell Curl', equipment: 'dumbbell', muscles: { biceps: 1, forearms: 0.25 } },
  { id: 'incline_db_curl', name: 'Incline Dumbbell Curl', equipment: 'dumbbell', muscles: { biceps: 1, forearms: 0.25 } },
  { id: 'hammer_curl', name: 'Hammer Curl', equipment: 'dumbbell', muscles: { biceps: 1, forearms: 0.5 } },
  { id: 'preacher_curl', name: 'Preacher Curl', equipment: 'machine', muscles: { biceps: 1 } },
  { id: 'cable_curl', name: 'Cable Curl', equipment: 'cable', muscles: { biceps: 1 } },
  { id: 'tricep_pushdown', name: 'Tricep Pushdown', equipment: 'cable', muscles: { triceps: 1 } },
  { id: 'overhead_tricep_ext', name: 'Overhead Tricep Extension', equipment: 'cable', muscles: { triceps: 1 } },
  { id: 'skull_crusher', name: 'Skull Crusher', equipment: 'barbell', muscles: { triceps: 1 } },
  { id: 'close_grip_bench', name: 'Close-Grip Bench Press', equipment: 'barbell', muscles: { triceps: 1, chest: 0.5, upper_chest: 0.25, front_delts: 0.25 } },
  { id: 'db_overhead_ext', name: 'Dumbbell Overhead Extension', equipment: 'dumbbell', muscles: { triceps: 1 } },
  { id: 'db_kickback', name: 'Dumbbell Kickback', equipment: 'dumbbell', muscles: { triceps: 1 } },
  { id: 'wrist_curl', name: 'Wrist Curl', equipment: 'dumbbell', muscles: { forearms: 1 } },

  // Legs
  { id: 'squat', name: 'Squat', equipment: 'barbell', muscles: { quads: 1, glutes: 1, adductors: 0.5, lower_back: 0.25 } },
  { id: 'front_squat', name: 'Front Squat', equipment: 'barbell', muscles: { quads: 1, glutes: 0.5, abs: 0.25 } },
  { id: 'smith_squat', name: 'Smith Machine Squat', equipment: 'smith', muscles: { quads: 1, glutes: 0.5 } },
  { id: 'leg_press', name: 'Leg Press', equipment: 'machine', muscles: { quads: 1, glutes: 0.5 } },
  { id: 'hack_squat', name: 'Hack Squat', equipment: 'machine', muscles: { quads: 1, glutes: 0.5 } },
  { id: 'goblet_squat', name: 'Goblet Squat', equipment: 'dumbbell', muscles: { quads: 1, glutes: 0.5 } },
  { id: 'bulgarian_split_squat', name: 'Bulgarian Split Squat', equipment: 'dumbbell', muscles: { quads: 1, glutes: 1, glute_med: 0.25 } },
  { id: 'lunge', name: 'Walking Lunge', equipment: 'dumbbell', muscles: { quads: 1, glutes: 1, glute_med: 0.25 } },
  { id: 'rdl', name: 'Romanian Deadlift', equipment: 'barbell', muscles: { hamstrings: 1, glutes: 1, lower_back: 0.5 } },
  { id: 'db_rdl', name: 'Dumbbell Romanian Deadlift', equipment: 'dumbbell', muscles: { hamstrings: 1, glutes: 1, lower_back: 0.5 } },
  { id: 'db_calf_raise', name: 'Dumbbell Calf Raise', equipment: 'dumbbell', muscles: { calves: 1 } },
  { id: 'leg_curl', name: 'Leg Curl', equipment: 'machine', muscles: { hamstrings: 1 } },
  { id: 'seated_leg_curl', name: 'Seated Leg Curl', equipment: 'machine', muscles: { hamstrings: 1 } },
  { id: 'leg_extension', name: 'Leg Extension', equipment: 'machine', muscles: { quads: 1 } },
  { id: 'hip_thrust', name: 'Hip Thrust', equipment: 'barbell', muscles: { glutes: 1, hamstrings: 0.5 } },
  { id: 'kb_swing', name: 'Kettlebell Swing', equipment: 'kettlebell', muscles: { glutes: 1, hamstrings: 1, lower_back: 0.5 } },
  { id: 'calf_raise', name: 'Standing Calf Raise', equipment: 'machine', muscles: { calves: 1 } },
  { id: 'seated_calf_raise', name: 'Seated Calf Raise', equipment: 'machine', muscles: { calves: 1 } },
  { id: 'adductor_machine', name: 'Hip Adductor Machine', equipment: 'machine', muscles: { adductors: 1 } },
  { id: 'abductor_machine', name: 'Hip Abductor Machine', equipment: 'machine', muscles: { glute_med: 1 } },

  // Core
  { id: 'crunch', name: 'Crunch', equipment: 'bodyweight', muscles: { abs: 1, lower_abs: 0.5 } },
  { id: 'cable_crunch', name: 'Cable Crunch', equipment: 'cable', muscles: { abs: 1, lower_abs: 0.5 } },
  { id: 'hanging_leg_raise', name: 'Hanging Leg Raise', equipment: 'bodyweight', muscles: { lower_abs: 1, abs: 0.5, obliques: 0.5 } },
  { id: 'ab_wheel', name: 'Ab Wheel Rollout', equipment: 'other', muscles: { abs: 1, lower_abs: 1 } },
  { id: 'russian_twist', name: 'Russian Twist', equipment: 'bodyweight', muscles: { obliques: 1, abs: 0.5, lower_abs: 0.25 } },
  { id: 'lying_leg_raise', name: 'Lying Leg Raise', equipment: 'bodyweight', muscles: { lower_abs: 1, abs: 0.5 } },
  { id: 'decline_crunch', name: 'Decline Crunch', equipment: 'bodyweight', muscles: { abs: 1, lower_abs: 0.5 } },
  { id: 'cable_woodchop', name: 'Cable Woodchop', equipment: 'cable', muscles: { obliques: 1, abs: 0.5 } },
  { id: 'bicycle_crunch', name: 'Bicycle Crunch', equipment: 'bodyweight', muscles: { obliques: 1, abs: 0.5, lower_abs: 0.5 } },

  // Cardio (logged as minutes + distance)
  { id: 'treadmill', name: 'Treadmill', type: 'cardio', equipment: 'cardio', muscles: {} },
  { id: 'outdoor_run', name: 'Outdoor Run', type: 'cardio', equipment: 'bodyweight', muscles: {} },
  { id: 'stationary_bike', name: 'Stationary Bike', type: 'cardio', equipment: 'cardio', muscles: {} },
  { id: 'rowing_machine', name: 'Rowing Machine', type: 'cardio', equipment: 'cardio', muscles: {} },
  { id: 'elliptical', name: 'Elliptical', type: 'cardio', equipment: 'cardio', muscles: {} },
  { id: 'stair_climber', name: 'Stair Climber', type: 'cardio', equipment: 'cardio', muscles: {} },
  { id: 'walk', name: 'Walk', type: 'cardio', equipment: 'bodyweight', muscles: {} }
];
