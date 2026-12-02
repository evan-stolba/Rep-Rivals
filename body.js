// Phase 2: body map drawings for the muscle heatmap.
// Each figure is drawn as its right half (x >= 100) and mirrored, so both sides always match.
// Some muscles are drawn as several pieces (e.g. the 3 visible quad heads) that all share one key,
// so the figure looks detailed while each muscle still counts as one group.
// bodySVG(view, sex, fillFor, selected) -> SVG string. fillFor(muscleKey) returns a color.

const BODY_SHAPE = {
  male:   { sh: 0,  w: 0,  hp: 0 },
  female: { sh: -7, w: -6, hp: 6 }
};

function bodySVG(view, sex, fillFor, selected) {
  const { sh, w, hp } = BODY_SHAPE[sex];
  const A = (x) => x + sh;                 // shoulder / arm x
  const Wx = (x) => x + w;                 // waist x
  const Hx = (x, k = 1) => x + hp * k;     // hip / thigh x (k fades the offset toward the knee)
  const base = '#202027';
  const female = sex === 'female';

  const mus = (key, d) =>
    `<path class="mz${selected === key ? ' sel' : ''}" data-act="muscle" data-m="${key}" fill="${fillFor(key)}" d="${d}"/>`;
  const line = (d) => `<path class="defn" d="${d}"/>`;

  const outline = `
    <path fill="${base}" d="
      M100 42 L109 42 L111 56
      Q122 61 ${A(136)} 67
      Q${A(149)} 73 ${A(150)} 96
      L${A(153)} 160
      Q${A(157)} 190 ${A(154)} 222
      L${A(156)} 246 Q${A(150)} 258 ${A(143)} 247
      L${A(141)} 224
      Q${A(135)} 195 ${A(133)} 166
      L${A(129)} 118 Q${A(128)} 110 ${A(126)} 106
      Q${Wx(127)} 140 ${Wx(122)} 165
      Q${Hx(124, 0.5)} 182 ${Hx(128)} 198
      Q${Hx(135)} 228 ${Hx(126, 0.5)} 300
      Q${Hx(131, 0.3)} 335 118 384
      L121 398 L104 398 L106 384
      Q102 340 104 300
      Q101 262 101 224 L100 224 Z"/>`;

  // Forearm pieces look the same front and back
  const forearms = mus('forearms', `M${A(146)} 160 Q${A(155)} 176 ${A(153)} 200 L${A(150)} 222 Q${A(147)} 198 ${A(143)} 172 Q${A(143)} 164 ${A(146)} 160 Z`)
    + mus('forearms', `M${A(134)} 166 Q${A(141)} 164 ${A(143)} 176 Q${A(147)} 198 ${A(148)} 222 L${A(143)} 222 Q${A(137)} 196 ${A(134)} 166 Z`);

  let half;
  if (view === 'front') {
    const lowerChest = female
      ? `M102 89 Q114 87 ${A(127)} 89 Q${A(133)} 104 ${A(124)} 115 Q113 122 103 116 L102 114 Z`
      : `M102 89 Q114 87 ${A(127)} 89 Q${A(130)} 100 ${A(126)} 106 Q118 115 104 113 L102 111 Z`;
    half = `${outline}
      ${mus('traps', `M109 48 L111 56 Q122 61 ${A(134)} 67 L${A(126)} 69 Q117 65 110 60 Z`)}
      ${mus('side_delts', `M${A(139)} 69 Q${A(149)} 73 ${A(150)} 96 Q${A(148)} 106 ${A(143)} 111 Q${A(146)} 90 ${A(139)} 69 Z`)}
      ${mus('front_delts', `M${A(124)} 72 Q${A(135)} 66 ${A(141)} 75 Q${A(145)} 92 ${A(141)} 109 Q${A(133)} 100 ${A(127)} 92 Q${A(122)} 82 ${A(124)} 72 Z`)}
      ${mus('upper_chest', `M102 70 L${A(122)} 72 Q${A(127)} 79 ${A(127)} 87 Q114 85 102 87 Z`)}
      ${mus('chest', lowerChest)}
      ${mus('biceps', `M${A(131)} 110 Q${A(140)} 104 ${A(147)} 113 Q${A(150)} 135 ${A(146)} 156 Q${A(140)} 162 ${A(135)} 156 Q${A(130)} 133 ${A(131)} 110 Z`)}
      ${forearms}
      ${mus('abs', `M102 119 h8.5 q2 0 2 2 v9 q0 2 -2 2 h-8.5 Z M102 135 h9 q2 0 2 2 v9 q0 2 -2 2 h-9 Z M102 151 h9 q2 0 2 2 v8 q0 2 -2 2 h-9 Z`)}
      ${mus('lower_abs', `M102 166 h9.5 q2.5 0 2 3 L110 196 Q106 205 102 207 Z`)}
      ${mus('obliques', `M115 117 Q${Wx(125)} 120 ${Wx(125)} 142 Q${Wx(123)} 162 ${Hx(125, 0.4)} 182 L113 198 Q115 160 115 117 Z`)}
      ${mus('adductors', `M101 224 Q107 214 ${Hx(114, 0.4)} 208 Q110 232 108 258 Q103 250 101 238 Z`)}
      ${mus('quads', `M${Hx(127)} 202 Q${Hx(135)} 232 ${Hx(127, 0.5)} 290 Q121 297 119 290 Q${Hx(121, 0.4)} 250 ${Hx(118, 0.5)} 214 Z`)}
      ${mus('quads', `M${Hx(116, 0.5)} 207 Q${Hx(123, 0.5)} 216 ${Hx(120, 0.3)} 262 Q118 284 113 288 Q108 262 110 232 Q111 215 ${Hx(116, 0.5)} 207 Z`)}
      ${mus('quads', `M108 262 Q114 268 116 288 Q112 300 105 296 Q103 280 108 262 Z`)}
      ${mus('calves', `M105 310 Q101 330 106 352 L109 340 Q109 320 105 310 Z`)}
      ${mus('calves', `M${Hx(124, 0.2)} 310 Q${Hx(129, 0.2)} 330 123 355 L120 340 Q121 322 ${Hx(124, 0.2)} 310 Z`)}
      ${line(`M102 56 L102 66`)}
      ${line(`M${A(127)} 160 L${A(132)} 162`)}
      ${line(`M106 300 Q112 304 120 300`)}`;
  } else {
    half = `${outline}
      ${mus('upper_back', `M100 84 L112 79 Q${A(122)} 76 ${A(129)} 80 Q${A(131)} 96 ${A(124)} 104 L118 108 L100 122 Z`)}
      ${mus('lats', `M118 110 Q${A(127)} 101 ${A(127)} 110 Q${Wx(126)} 135 ${Wx(123)} 160 Q114 170 104 173 L104 142 Q110 122 118 110 Z`)}
      ${mus('traps', `M100 44 L109 44 L111 56 Q122 61 ${A(134)} 67 Q${A(123)} 75 112 79 L100 84 Z`)}
      ${mus('lower_back', `M101 122 L106 120 Q110 150 112 176 Q110 190 101 194 Z`)}
      ${mus('side_delts', `M${A(139)} 69 Q${A(149)} 73 ${A(150)} 96 Q${A(148)} 106 ${A(143)} 111 Q${A(146)} 90 ${A(139)} 69 Z`)}
      ${mus('rear_delts', `M${A(129)} 73 Q${A(138)} 67 ${A(143)} 77 Q${A(147)} 94 ${A(142)} 106 Q${A(134)} 93 ${A(129)} 82 Z`)}
      ${mus('triceps', `M${A(141)} 106 Q${A(150)} 112 ${A(151)} 135 Q${A(148)} 150 ${A(143)} 155 Q${A(143)} 130 ${A(141)} 106 Z`)}
      ${mus('triceps', `M${A(130)} 112 Q${A(139)} 106 ${A(141)} 120 Q${A(142)} 140 ${A(141)} 157 Q${A(134)} 151 ${A(132)} 133 Z`)}
      ${forearms}
      ${mus('glute_med', `M111 182 Q${Hx(124, 0.6)} 178 ${Hx(128)} 197 Q${Hx(121)} 201 113 196 Z`)}
      ${mus('glutes', `M101 197 Q116 192 ${Hx(128)} 201 Q${Hx(135)} 221 ${Hx(125)} 233 Q112 240 101 233 Z`)}
      ${mus('adductors', `M101 237 L104 239 Q104 260 106 280 Q101 262 101 237 Z`)}
      ${mus('hamstrings', `M${Hx(126, 0.7)} 237 Q${Hx(132, 0.6)} 262 ${Hx(124, 0.3)} 296 L118 296 Q118 264 116 239 Z`)}
      ${mus('hamstrings', `M114 239 Q117 264 116 296 L108 296 Q103 266 104.5 239 Z`)}
      ${mus('calves', `M104 304 Q100 322 105 350 Q111 352 112 330 Q112 310 104 304 Z`)}
      ${mus('calves', `M114 304 Q${Hx(126, 0.2)} 312 124 340 Q119 352 113 345 Q113 320 114 304 Z`)}
      ${line(`M104 100 Q109 112 114 116`)}
      ${line(`M106 298 Q112 302 120 298`)}`;
  }

  const head = `<ellipse cx="100" cy="25" rx="${female ? 13.5 : 14.5}" ry="18" fill="${base}"/>`;
  const hairColor = '#34343d';
  const hairFront = female
    ? `<path fill="${hairColor}" d="M100 6 Q120 6 118 32 Q121 54 113 62 L100 60 Z"/>`
    : `<path fill="${hairColor}" d="M100 6 Q117 6 115.5 22 L111.5 18 Q106 13 100 13 Z"/>`;
  const hairBack = female
    ? `<path fill="${hairColor}" d="M100 6 Q120 6 118 32 Q120 56 112 64 L100 66 Z"/>`
    : `<path fill="${hairColor}" d="M100 6 Q117 6 115 30 Q110 36 100 36 Z"/>`;
  // Hair is drawn per half (mirrored); the head is drawn once so it can't cover one side's hair
  const both = (s) => `<g>${s}</g><g transform="matrix(-1 0 0 1 200 0)">${s}</g>`;
  const headLayer = view === 'front'
    ? (female ? both(hairFront) + head : head + both(hairFront))
    : head + both(hairBack);

  return `
    <svg viewBox="0 0 200 402" class="body-svg" role="img" aria-label="${view} view">
      ${both(half)}
      ${headLayer}
    </svg>`;
}
