// Strength tier emblems. tierIcon(idx, size) -> inline SVG string.
// The frame gets fancier each tier; the creature in the middle shows which tier it is.

const TIER_COLORS = ['#8a8a96', '#3fbf7f', '#2fb7c4', '#4f8cff', '#9b6bff', '#ff4040', '#ffc93c'];

function hexPoints(r) {
  return [0, 60, 120, 180, 240, 300].map((a) => {
    const rad = ((a - 90) * Math.PI) / 180;
    return `${(r * Math.cos(rad)).toFixed(1)},${(r * Math.sin(rad)).toFixed(1)}`;
  }).join(' ');
}

// Creatures drawn around (0,0), roughly within -20..20. `ink` = main color, `gap` = color for holes (eyes, mouth).
const CREATURES = [
  // 0 Small Fish
  (ink, gap) => `<path fill="${ink}" d="M-15 0 Q-4 -11 8 -3 L16 -9 L14 0 L16 9 L8 3 Q-4 11 -15 0 Z"/><circle cx="-7" cy="-1.5" r="1.8" fill="${gap}"/>`,
  // 1 Getting Hooked
  (ink) => `<g fill="none" stroke="${ink}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="4" cy="-17" r="3.5"/><path d="M4 -13.5 L4 6 Q4 16 -5 16 Q-14 16 -14 6"/><path d="M-14 6 L-9 9"/></g>`,
  // 2 Bigger Fish: the small fish, bigger, mouth open
  (ink, gap) => `<g transform="scale(1.3)"><path fill="${ink}" d="M-15 -2.6 Q-4 -11 8 -3 L16 -9 L14 0 L16 9 L8 3 Q-4 11 -15 2.6 L-9.5 0 Z"/>
      <circle cx="-6.5" cy="-3" r="1.7" fill="${gap}"/><path d="M-1 -5.5 Q1.5 0 -1 5.5" fill="none" stroke="${gap}" stroke-width="1.1" stroke-linecap="round"/></g>`,
  // 3 Shark: museum-style jaw set
  (ink, gap) => {
    // Jaw frame (wider at the top, hinge points at the corners) with big triangular teeth top and bottom
    const up = [[-11.5, -9.6, -4.2], [-6.9, -10.4, -2.6], [-2.3, -10.8, -1.2], [2.3, -10.8, -1.2], [6.9, -10.4, -2.6], [11.5, -9.6, -4.2]];
    const lo = [[-9.6, 7.6, 3.6], [-4.8, 9.6, 2.6], [0, 10.4, 2], [4.8, 9.6, 2.6], [9.6, 7.6, 3.6]];
    const tooth = ([x, base, tip], hw) => `<polygon points="${x - hw},${base} ${x},${tip} ${x + hw},${base}" fill="${ink}"/>`;
    return `<path fill="${ink}" d="M-24 -14 Q-19 -21 0 -19.5 Q19 -21 24 -14 L22.5 1 Q16 18 0 19 Q-16 18 -22.5 1 Z"/>
      <path fill="${gap}" d="M-15.5 -9.5 Q0 -12.5 15.5 -9.5 Q17.5 0 12.5 7.5 Q0 13 -12.5 7.5 Q-17.5 0 -15.5 -9.5 Z"/>
      ${up.map((t) => tooth(t, 2.35)).join('')}${lo.map((t) => tooth(t, 2.4)).join('')}
      <path d="M-20 -15.5 Q0 -19 20 -15.5 M-18 12 Q0 18 18 12" fill="none" stroke="${gap}" stroke-width="1" opacity=".45"/>`;
  },
  // 4 Apex Predator: a single crocodile eye watching from the waterline
  (ink, gap) => `<g fill="none" stroke="${ink}" stroke-linecap="round" opacity=".45" stroke-width="1.4">
        <path d="M-21 8 Q0 13 21 8"/><path d="M-15 13.5 Q0 17.5 15 13.5"/></g>
      <path fill="${ink}" d="M-15 3 Q-14.5 -11 0 -12 Q14.5 -11 15 3 Z"/>
      <path fill="${ink}" d="M-8 -10.4 L-7 -12.6 L-5.8 -10.8 Z M-1.1 -11.8 L0 -14 L1.1 -11.8 Z M5.8 -10.8 L7 -12.6 L8 -10.4 Z"/>
      <path fill="${gap}" d="M-10.5 -3.5 Q0 -11.5 10.5 -3.5 Q0 2.5 -10.5 -3.5 Z"/>
      <ellipse cx="0" cy="-3.6" rx="1.7" ry="5.2" fill="${ink}"/>
      <circle cx="3.6" cy="-6" r="1" fill="${ink}"/>
      <path fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" d="M-24 3 Q-20 1 -16 3 Q0 5.5 16 3 Q20 1 24 3"/>`,
  // 5 Kraken: angry eyes, tentacles reaching out and up
  (ink, gap) => `<g fill="none" stroke="${ink}" stroke-linecap="round">
        <path stroke-width="3" d="M-9 -9 Q-20 -12 -20 -21 Q-20 -25 -16.5 -24 Q-14.5 -23 -16 -21"/>
        <path stroke-width="3" d="M9 -9 Q20 -12 20 -21 Q20 -25 16.5 -24 Q14.5 -23 16 -21"/>
        <path stroke-width="3.4" d="M-9 -1 Q-21 1 -22 11 Q-22 18 -17 17.5 Q-14 17 -15.5 14"/>
        <path stroke-width="3.4" d="M9 -1 Q21 1 22 11 Q22 18 17 17.5 Q14 17 15.5 14"/>
        <path stroke-width="3.2" d="M-6 2 Q-12 12 -9 20 Q-8 23 -5.5 21.5"/>
        <path stroke-width="3.2" d="M6 2 Q12 12 9 20 Q8 23 5.5 21.5"/>
        <path stroke-width="3" d="M-2 3 Q-3 13 -1 21"/><path stroke-width="3" d="M2 3 Q3 13 1 21"/>
      </g>
      <g fill="${gap}"><circle cx="-19.5" cy="6" r=".9"/><circle cx="-20.6" cy="10.5" r=".9"/><circle cx="19.5" cy="6" r=".9"/><circle cx="20.6" cy="10.5" r=".9"/></g>
      <path fill="${ink}" d="M0 -26 Q11 -22 11 -9 Q11 1 0 3.5 Q-11 1 -11 -9 Q-11 -22 0 -26 Z"/>
      <path fill="${gap}" d="M-8.5 -10.5 L-2 -7.5 L-3 -5 L-8 -6.5 Z M8.5 -10.5 L2 -7.5 L3 -5 L8 -6.5 Z"/>
      <path d="M-3 -18 Q0 -20 3 -18" fill="none" stroke="${gap}" stroke-width="1" opacity=".5"/>`,
  // 6 The One Above All
  (ink, gap) => `<path fill="${ink}" d="M-16 9 L-16 -8 L-8 0 L0 -13 L8 0 L16 -8 L16 9 Z"/><rect x="-16" y="11" width="32" height="4" rx="1" fill="${ink}"/>
      <circle cx="0" cy="3" r="2.6" fill="${gap}"/><circle cx="-9" cy="5" r="1.8" fill="${gap}"/><circle cx="9" cy="5" r="1.8" fill="${gap}"/>
      <circle cx="0" cy="-15" r="2" fill="${ink}"/><circle cx="-16" cy="-10" r="1.6" fill="${ink}"/><circle cx="16" cy="-10" r="1.6" fill="${ink}"/>`
];

function tierFrame(idx, c) {
  const bg = '#16161a';
  const spikes = (n, r1, r2, w) => Array.from({ length: n }, (_, i) => {
    const a = (i * 360) / n - 90, rad = (d) => (d * Math.PI) / 180;
    const p = (r, d) => `${(r * Math.cos(rad(d))).toFixed(1)},${(r * Math.sin(rad(d))).toFixed(1)}`;
    return `<polygon points="${p(r2, a)} ${p(r1, a - w)} ${p(r1, a + w)}" fill="${c}"/>`;
  }).join('');
  switch (idx) {
    case 0: return `<polygon points="${hexPoints(29)}" fill="${c}"/>`;
    case 1: return `<polygon points="${hexPoints(29)}" fill="${c}"/><polygon points="${hexPoints(24)}" fill="none" stroke="${bg}" stroke-width="1.4" opacity=".45"/>`;
    case 2: return `<polygon points="${hexPoints(33)}" fill="none" stroke="${c}" stroke-width="2"/><polygon points="${hexPoints(28)}" fill="${c}"/>`;
    case 3: return `<polygon points="${hexPoints(34)}" fill="none" stroke="${c}" stroke-width="2.4"/><polygon points="${hexPoints(28)}" fill="${c}"/><polygon points="${hexPoints(24)}" fill="none" stroke="${bg}" stroke-width="1.2" opacity=".4"/>`;
    case 4: return `<path d="M-30 -10 L-37 0 L-30 10 Z M30 -10 L37 0 L30 10 Z" fill="${c}"/><polygon points="${hexPoints(33)}" fill="none" stroke="${c}" stroke-width="2.4"/><polygon points="${hexPoints(28)}" fill="${c}"/>`;
    case 5: return `${spikes(6, 30, 37.5, 9)}<polygon points="${hexPoints(32)}" fill="none" stroke="${c}" stroke-width="2.4"/><polygon points="${hexPoints(27)}" fill="${c}"/>`;
    default: return `${spikes(12, 30, 38, 6)}<circle r="34" fill="none" stroke="${c}" stroke-width="1.2" opacity=".6"/><polygon points="${hexPoints(32)}" fill="${bg}" stroke="${c}" stroke-width="2.6"/><polygon points="${hexPoints(27)}" fill="${c}"/>`;
  }
}

function tierIcon(idx, size = 24) {
  const c = TIER_COLORS[idx];
  const top = idx === 6;
  const ink = top ? '#3a2a00' : '#ffffff';
  const gap = top ? c : c;
  return `<svg class="tier-icon" width="${size}" height="${size}" viewBox="-39 -39 78 78" aria-hidden="true">${tierFrame(idx, c)}<g transform="scale(${idx >= 4 ? 0.95 : 1})">${CREATURES[idx](ink, gap)}</g></svg>`;
}
