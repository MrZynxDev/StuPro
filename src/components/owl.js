// Plume, la chouette de StuPro — SVG inline dont l'expression change selon l'humeur.
// Humeurs : happy, excited, worried, sleepy, proud.

const C = {
  body: '#b08968',
  bodyDark: '#8c6a4f',
  belly: '#efe3d3',
  beak: '#f2a65a',
  glass: '#d4f36b',
  eye: '#ffffff',
  pupil: '#1b1e24',
  cheek: '#f27c8f',
};

const openEyes = (r = 5.2, dy = 0) => `
  <g class="owl-pupils">
    <circle cx="36" cy="${44 + dy}" r="${r}" fill="${C.pupil}"/>
    <circle cx="64" cy="${44 + dy}" r="${r}" fill="${C.pupil}"/>
    <circle cx="37.8" cy="${42 + dy}" r="1.7" fill="#fff"/>
    <circle cx="65.8" cy="${42 + dy}" r="1.7" fill="#fff"/>
  </g>`;

// Yeux fermés : arcs vers le haut (contents) ou vers le bas (endormis)
const closedEyes = (happy) => {
  const d = happy ? 'q6 -7 12 0' : 'q6 6 12 0';
  return `<g stroke="${C.pupil}" stroke-width="2.6" fill="none" stroke-linecap="round">
    <path d="M30 ${happy ? 46 : 44} ${d}"/><path d="M58 ${happy ? 46 : 44} ${d}"/>
  </g>`;
};

const MOODS = {
  happy: {
    eyes: openEyes(),
    beak: `<path d="M45.5 54 h9 l-4.5 7z" fill="${C.beak}"/>`,
    extra: '',
  },
  excited: {
    eyes: openEyes(6.4) + `<path d="M50 14 l1.6 3.6 3.8.4-2.9 2.5.9 3.8-3.4-2-3.4 2 .9-3.8-2.9-2.5 3.8-.4z" fill="${C.glass}" class="owl-spark"/>`,
    beak: `<path d="M45 53.5 h10 l-1.5 4.5 h-7z" fill="${C.beak}"/><path d="M46.5 58 h7 l-3.5 4.5z" fill="${C.bodyDark}"/>`,
    extra: '',
    wingsUp: true,
  },
  worried: {
    eyes: openEyes(4, 1.5),
    beak: `<path d="M46 55 h8 l-4 5.5z" fill="${C.beak}"/>`,
    extra: `<g stroke="${C.pupil}" stroke-width="3" stroke-linecap="round">
        <path d="M27 29 l12 -5"/><path d="M73 29 l-12 -5"/></g>
      <path d="M80 34 q3 5 0 7 q-3 -2 0 -7z" fill="#7cc4f2"/>`,
  },
  sleepy: {
    eyes: closedEyes(false),
    beak: `<path d="M46 55 h8 l-4 5.5z" fill="${C.beak}"/>`,
    extra: `<g fill="#8b919c" font-family="Inter, sans-serif" font-weight="700" class="owl-zzz">
        <text x="76" y="24" font-size="11">z</text><text x="84" y="14" font-size="8">z</text></g>`,
  },
  proud: {
    eyes: closedEyes(true),
    beak: `<path d="M45.5 54 h9 l-4.5 7z" fill="${C.beak}"/>`,
    extra: `<ellipse cx="25" cy="55" rx="4.5" ry="2.6" fill="${C.cheek}" opacity=".7"/>
      <ellipse cx="75" cy="55" rx="4.5" ry="2.6" fill="${C.cheek}" opacity=".7"/>`,
    wingsUp: true,
  },
};

export function owlSvg(mood = 'happy') {
  const m = MOODS[mood] || MOODS.happy;
  const wings = m.wingsUp
    ? `<path d="M18 50 q-14 -6 -12 -20 q10 6 16 14z" fill="${C.bodyDark}"/>
       <path d="M82 50 q14 -6 12 -20 q-10 6 -16 14z" fill="${C.bodyDark}"/>`
    : `<path d="M17 52 q-7 18 7 31 q3 -16 -7 -31z" fill="${C.bodyDark}"/>
       <path d="M83 52 q7 18 -7 31 q-3 -16 7 -31z" fill="${C.bodyDark}"/>`;

  return `<svg class="owl owl-${mood}" viewBox="0 0 100 100" aria-hidden="true">
    <g class="owl-bob">
      <path d="M22 34 L18 12 L39 24 Z" fill="${C.bodyDark}"/>
      <path d="M78 34 L82 12 L61 24 Z" fill="${C.bodyDark}"/>
      <ellipse cx="50" cy="57" rx="34" ry="37" fill="${C.body}"/>
      <ellipse cx="50" cy="70" rx="21" ry="22" fill="${C.belly}"/>
      <g stroke="${C.body}" stroke-width="1.6" fill="none" opacity=".55" stroke-linecap="round">
        <path d="M42 68 q3 3 6 0"/><path d="M52 68 q3 3 6 0"/><path d="M47 76 q3 3 6 0"/><path d="M42 84 q3 2 6 0"/><path d="M52 84 q3 2 6 0"/>
      </g>
      ${wings}
      <g stroke="${C.beak}" stroke-width="2.4" stroke-linecap="round">
        <path d="M43 93 v4 M40 97 h6"/><path d="M57 93 v4 M54 97 h6"/>
      </g>
      <circle cx="36" cy="44" r="12.5" fill="${C.eye}" stroke="${C.glass}" stroke-width="3"/>
      <circle cx="64" cy="44" r="12.5" fill="${C.eye}" stroke="${C.glass}" stroke-width="3"/>
      <path d="M48.5 43 q1.5 -2 3 0" stroke="${C.glass}" stroke-width="3" fill="none"/>
      <g class="owl-eyes">${m.eyes}</g>
      ${m.beak}
      ${m.extra}
    </g>
  </svg>`;
}
