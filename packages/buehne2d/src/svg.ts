/**
 * Figuren im Papiertheater-Stil als SVG aus Grundformen. Jedes Gelenk ist eine eigene Gruppe
 * (`bn2-arm-v`, `bn2-arm-h`, `bn2-head`, `bn2-body`), bewegt per CSS (`buehne2d.css`).
 * Alle Werte stehen fest im Code; von außen kommen nur die geprüften Kennungen.
 */
import { SEA_SANFT } from './sea';
import { STYLE_FIGURES } from './stile';
import { SANFT as MATH_SANFT } from './stile/gruppe6';
import { ACTIONS, FIGURE_IDS, FIGURE_NAMES, FIGURE_STYLES, MOODS, MOOD_NAMES, type Action, type FigureId, type FigureStyle, type Mood } from './types';

export const INK = '#2b2233';

type Attrs = Record<string, string | number>;
export const el = (tag: string, attrs: Attrs) =>
  `<${tag} ${Object.entries(attrs)
    .map(([key, value]) => `${key}="${value}"`)
    .join(' ')}/>`;
export const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string, extra: Attrs = {}) => el('ellipse', { cx, cy, rx, ry, fill, ...extra });
export const circle = (cx: number, cy: number, r: number, fill: string, extra: Attrs = {}) => el('circle', { cx, cy, r, fill, ...extra });
export const rect = (x: number, y: number, width: number, height: number, rx: number, fill: string, extra: Attrs = {}) => el('rect', { x, y, width, height, rx, fill, ...extra });
export const path = (d: string, fill: string, extra: Attrs = {}) => el('path', { d, fill, ...extra });
export const line = (d: string, color: string, width: number, extra: Attrs = {}) =>
  el('path', { d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'bn2-line', ...extra });
export const group = (joint: string, ...content: string[]) => `<g class="bn2-${joint}">${content.join('')}</g>`;
/** Feste Haltung innerhalb eines Gelenks; die CSS-Bewegung sitzt außen und überschreibt sie nicht. */
export const posed = (transform: string, ...content: string[]) => `<g transform="${transform}">${content.join('')}</g>`;

export const openEye = (x: number, y: number, r: number) => group('eye', circle(x, y, r, '#fff'), circle(x + 1.4, y + 0.6, r * 0.62, INK), circle(x + 3, y - 1.6, r * 0.22, '#fff'));
/** Lachend geschlossenes Auge. */
export const happyEye = (x: number, y: number, r: number) => group('eye', line(`M${x - r} ${y + 2} Q${x} ${y - r - 3} ${x + r} ${y + 2}`, INK, 4.5));
/** Halb geschlossenes, müdes Auge; das Lid hat die Farbe des Fells. */
export const tiredEye = (x: number, y: number, r: number, lid: string) =>
  group('eye', openEye(x, y, r), path(`M${x - r - 1} ${y + 0.5} A${r + 1} ${r + 1} 0 0 1 ${x + r + 1} ${y + 0.5}Z`, lid), line(`M${x - r - 1} ${y + 0.5} L${x + r + 1} ${y + 0.5}`, INK, 2.5));
export const eyes = (mood: Mood, left: [number, number], right: [number, number], r: number, lid: string) =>
  [left, right].map(([x, y]) => (mood === 'won' ? happyEye(x, y, r) : mood === 'down' ? tiredEye(x, y, r, lid) : openEye(x, y, r))).join('');

export const cheek = (x: number, y: number, big = false) => ellipse(x, y, big ? 9 : 7, big ? 6 : 4.5, '#ff8f8a', { opacity: big ? 0.85 : 0.6 });
export const feet = (color: string, y = 222) => group('feet', ellipse(80, y, 17, 9, color), ellipse(122, y, 17, 9, color));
export const armPath = (x: number, y: number, x2: number, y2: number, color: string, paw: string) =>
  line(`M${x} ${y} Q${(x + x2) / 2 + (x2 > x ? 8 : -8)} ${(y + y2) / 2 + 4} ${x2} ${y2}`, color, 17, { class: 'bn2-limb' }) + circle(x2, y2, 11, paw);

function bear(mood: Mood): string {
  const fur = '#9a5f34';
  const dark = '#6d3f22';
  const muzzle = '#e9bd8a';
  const cape = '#2f7d4f';
  const face = {
    normal: [line('M96 113 Q107 122 118 112', INK, 3), eyes(mood, [84, 79], [122, 79], 6.5, fur), cheek(70, 99), cheek(140, 97)],
    won: [
      path('M93 112 Q107 116 121 110 Q118 132 106 132 Q95 130 93 112Z', '#7a3b52'),
      ellipse(107, 126, 7, 4.5, '#ff8f8a'),
      eyes(mood, [84, 80], [122, 80], 7.5, fur),
      cheek(68, 99, true),
      cheek(142, 97, true),
    ],
    down: [
      line('M98 118 Q107 113 116 117', INK, 3),
      line('M75 70 L93 65', dark, 3.5),
      line('M113 65 L131 70', dark, 3.5),
      eyes(mood, [84, 81], [122, 81], 6.5, fur),
      cheek(70, 99),
      cheek(140, 97),
    ],
  }[mood];
  const head = [
    circle(62, 52, 19, fur),
    circle(62, 52, 9, muzzle),
    circle(140, 52, 19, fur),
    circle(140, 52, 9, muzzle),
    ellipse(101, 88, 50, 45, fur),
    ellipse(106, 105, 27, 21, muzzle),
    ellipse(108, 95, 11, 7.5, INK),
    ...face,
    path('M90 44 q10 -16 22 -2 q-10 -2 -11 8 q-4 -8 -11 -6Z', '#6fbf4a'),
  ];
  const honey = [
    line('M168 176 L178 112', '#a86a38', 8),
    ellipse(181, 100, 15, 20, '#c98b4b', { transform: 'rotate(10 181 100)' }),
    ellipse(181, 98, 9, 13, '#ffc93c', { transform: 'rotate(10 181 98)' }),
    path('M178 112 q4 14 -2 18 q-5 -4 2 -18', '#ffc93c'),
  ];
  const arm = [armPath(138, 148, 164, 168, fur, dark), group('prop', ...honey)].join('');
  return [
    group('arm-h', path('M62 122 Q30 190 52 212 L150 212 Q172 190 140 122Z', cape)),
    feet(dark),
    group(
      'body',
      ellipse(101, 172, 48, 48, fur),
      ellipse(101, 184, 28, 30, muzzle),
      path('M62 140 Q101 168 140 140 L134 128 Q101 146 68 128Z', cape),
      circle(101, 152, 8, '#ffc93c'),
    ),
    group('arm-h', armPath(64, 148, 44, 186, fur, dark)),
    group('head', mood === 'down' ? posed('translate(0 10) rotate(8 101 130)', ...head) : head.join('')),
    group('arm-v', mood === 'down' ? posed('rotate(24 138 148)', arm) : arm),
  ].join('');
}

function mushroom(mood: Mood): string {
  const stem = '#f4e3c5';
  const spot = '#fbe9d0';
  const face = {
    normal: [eyes(mood, [84, 168], [118, 168], 7, stem), line('M72 154 L94 162', INK, 5), line('M132 154 L108 162', INK, 5), line('M88 192 q13 -11 26 0', INK, 4)],
    won: [
      eyes(mood, [84, 169], [118, 169], 8, stem),
      line('M73 156 Q83 150 93 154', INK, 3.5),
      line('M109 154 Q119 150 129 156', INK, 3.5),
      path('M85 183 Q101 188 117 183 Q114 201 101 201 Q88 201 85 183Z', '#7a3b52'),
      cheek(68, 182, true),
      cheek(134, 182, true),
    ],
    down: [eyes(mood, [84, 169], [118, 169], 7, stem), line('M74 159 L93 153', INK, 4), line('M109 153 L128 159', INK, 4), line('M92 190 q9 -4 18 0', INK, 3.5)],
  }[mood];
  const cap = [
    path('M20 132 Q24 40 101 38 Q180 40 184 132 Q101 156 20 132Z', '#c4475a'),
    circle(62, 78, 13, spot),
    circle(128, 66, 10, spot),
    circle(154, 108, 12, spot),
    circle(44, 116, 7, spot),
  ].join('');
  const head = [mood === 'down' ? posed('translate(0 7) rotate(-9 101 132)', cap) : cap, ...face];
  const arm = (d: string) => line(d, stem, 13, { class: 'bn2-limb' });
  return [
    feet('#c9a57c', 224),
    group('body', path('M70 130 Q60 224 101 224 Q144 224 132 130Z', stem), ellipse(101, 150, 20, 7, '#e4cda6')),
    group('arm-h', arm(mood === 'won' ? 'M72 170 Q44 166 42 140' : mood === 'down' ? 'M72 174 Q56 190 60 210' : 'M72 170 Q46 180 52 196')),
    group('head', ...head),
    group('arm-v', arm(mood === 'won' ? 'M130 170 Q158 166 162 140' : mood === 'down' ? 'M130 174 Q146 190 142 210' : 'M130 170 Q158 180 150 196')),
  ].join('');
}

function crow(mood: Mood): string {
  const black = '#4a4468';
  const dark = '#2c2845';
  const beak = '#e0a03c';
  const face = {
    normal: [path('M62 92 L20 112 L66 118Z', beak), eyes(mood, [86, 88], [112, 88], 8, black), line('M72 74 L96 82', INK, 5), line('M126 74 L104 82', INK, 5)],
    // Schnabel offen, Mundwinkel nach oben.
    won: [
      path('M64 108 Q42 118 30 130 Q54 140 72 114Z', '#c4842a'),
      path('M62 90 Q36 92 16 100 Q42 116 74 103Z', beak),
      line('M66 107 Q76 106 80 98', INK, 3),
      eyes(mood, [86, 87], [112, 87], 9, black),
      line('M74 73 Q85 68 95 73', INK, 3.5),
      line('M104 73 Q114 68 125 73', INK, 3.5),
      cheek(86, 104, true),
      cheek(122, 100, true),
    ],
    down: [path('M62 94 Q34 104 30 134 Q48 120 68 116Z', beak), eyes(mood, [86, 90], [112, 90], 8, black), line('M74 80 L95 73', INK, 4), line('M104 73 L124 80', INK, 4)],
  }[mood];
  const head = [circle(96, 96, 38, black), path('M66 72 q6 -34 26 -12 q10 -28 22 0', dark), ...face];
  const wing = path('M132 142 Q196 120 196 190 Q158 172 122 188Z', dark);
  return [
    group('feet', line('M88 188 L84 224 M72 228 L84 222 L98 228 M116 188 L122 224 M110 228 L122 222 L136 228', beak, 6)),
    group('arm-h', path(mood === 'down' ? 'M70 150 Q24 158 24 216 Q48 196 80 194Z' : 'M70 150 Q10 130 6 188 Q40 176 76 190Z', dark)),
    group('body', ellipse(101, 160, 42, 44, black), ellipse(96, 176, 22, 24, '#6a628f')),
    group('head', mood === 'down' ? posed('translate(0 12) rotate(-7 96 130)', ...head) : head.join('')),
    group('arm-v', mood === 'won' ? posed('rotate(-22 132 150)', wing) : mood === 'down' ? path('M130 144 Q180 162 176 218 Q154 196 122 192Z', dark) : wing),
  ].join('');
}

/** Zackenkranz (Stacheln): abwechselnd Außen- und Innenradius zwischen zwei Winkeln (Grad, 0 = rechts). */
export const spikes = (cx: number, cy: number, outer: number, inner: number, count: number, from: number, to: number) => {
  const at = (deg: number, r: number) => `${Math.round(cx + Math.cos((deg * Math.PI) / 180) * r)} ${Math.round(cy + Math.sin((deg * Math.PI) / 180) * r)}`;
  const step = (to - from) / count;
  const points = Array.from({ length: count }, (_, i) => `L${at(from + i * step + step / 2, outer)} L${at(from + (i + 1) * step, inner)}`);
  return `M${at(from, inner)} ${points.join(' ')}Z`;
};

function hedgehog(mood: Mood): string {
  const spine = '#6b4a34';
  const spine2 = '#8d6648';
  const skin = '#f0d2a4';
  const face = {
    normal: [eyes(mood, [80, 134], [118, 134], 9, skin), line('M65 118 L93 130', INK, 6), line('M135 116 L107 129', INK, 6), line('M70 178 q12 -9 24 0', INK, 3.5)],
    won: [eyes(mood, [80, 135], [118, 135], 10, skin), path('M62 166 Q78 172 98 164 Q94 188 80 188 Q66 187 62 166Z', '#7a3b52'), cheek(68, 156, true), cheek(128, 154, true)],
    down: [eyes(mood, [80, 136], [118, 136], 9, skin), line('M68 123 L91 117', INK, 4), line('M107 117 L130 123', INK, 4), line('M72 176 q9 -4 18 0', INK, 3)],
  }[mood];
  const nightcap = [
    path('M58 108 Q96 40 150 66 Q178 80 186 118 Q166 92 140 100 L134 110 Q96 88 58 108Z', '#3f6fb0'),
    line('M84 88 Q108 70 130 100', '#fffaf0', 7),
    line('M120 62 Q146 74 148 96', '#fffaf0', 7),
    line('M60 108 Q96 90 134 110', '#fffaf0', 10),
    circle(186, 122, 13, '#fffaf0'),
  ];
  const head = [ellipse(100, 148, 47, 45, skin), path('M74 138 Q46 146 24 160 Q40 178 78 172', '#ffe3bd', { stroke: '#b98a5c', 'stroke-width': 3, 'stroke-linecap': 'round' }), circle(25, 160, 11, INK), circle(22, 156, 3, '#fff'), ellipse(62, 160, 8, 5, '#ff8f8a', { opacity: 0.55 }), ...face, ...(mood === 'down' ? [posed('translate(-4 10) rotate(-4 101 100)', ...nightcap)] : nightcap)];
  const arm = (d: string, x: number, y: number) => line(d, skin, 13, { class: 'bn2-limb' }) + circle(x, y, 9, skin);
  return [
    feet('#d9ae7c', 222),
    group(
      'body',
      path(spikes(104, 150, mood === 'won' ? 82 : mood === 'down' ? 80 : 92, 68, 17, 120, 420), spine),
      path(spikes(104, 150, mood === 'down' ? 66 : 72, 52, 13, 130, 410), spine2),
      ellipse(100, 186, 40, 33, '#e3bd8c'),
    ),
    group('arm-h', mood === 'won' ? arm('M66 178 Q40 172 36 148', 36, 148) : arm('M64 182 Q50 194 72 200', 72, 200)),
    group('head', mood === 'down' ? posed('translate(0 9) rotate(-6 101 140)', ...head) : head.join('')),
    group('arm-v', mood === 'won' ? arm('M136 178 Q164 172 168 148', 168, 148) : mood === 'down' ? arm('M138 182 Q152 198 148 212', 148, 212) : arm('M138 182 Q152 194 126 200', 126, 200)),
  ].join('');
}

function frog(mood: Mood): string {
  const green = '#69a83c';
  const dark = '#4a7f2a';
  const throat = '#f2d04e';
  const eye = (x: number) =>
    mood === 'won' ? happyEye(x, 90, 14) : mood === 'down' ? tiredEye(x, 90, 14, green) : openEye(x, 90, 15);
  const mouth = {
    normal: [path('M48 136 Q101 108 154 136 Q101 124 48 136Z', '#7a3b52', { stroke: INK, 'stroke-width': 4, 'stroke-linejoin': 'round' }), line('M54 68 L86 76', INK, 6), line('M148 68 L116 76', INK, 6)],
    won: [path('M46 120 Q101 132 156 120 Q146 164 101 164 Q56 164 46 120Z', '#7a3b52'), ellipse(101, 152, 24, 9, '#ff8f8a'), cheek(48, 116, true), cheek(154, 116, true)],
    down: [line('M70 134 Q101 126 132 134', INK, 4), line('M54 76 L84 66', INK, 4), line('M148 76 L118 66', INK, 4)],
  }[mood];
  const sac = mood === 'down' ? ellipse(101, 154, 26, 10, throat) : mood === 'won' ? ellipse(101, 162, 36, 16, throat) : ellipse(101, 153, 46, 27, throat);
  const pad = [
    path('M101 56 L144 46 Q152 66 101 68 Q50 68 56 52 Q66 36 112 38 Q134 40 142 44Z', '#2f8a5a'),
    line('M101 56 L70 48 M101 56 L96 42 M101 56 L120 66', '#7cc79a', 2.5),
    circle(74, 40, 7, '#ff9fc0'),
    circle(84, 36, 7, '#ff9fc0'),
    circle(80, 46, 7, '#ff9fc0'),
    circle(80, 40, 4.5, '#ffd84a'),
  ];
  const head = [
    circle(70, 90, 26, green),
    circle(132, 90, 26, green),
    ellipse(101, 126, 70, 40, green),
    sac,
    eye(70),
    eye(132),
    circle(92, 108, 2.5, dark),
    circle(110, 108, 2.5, dark),
    ...mouth,
    mood === 'down' ? posed('translate(10 8) rotate(16 101 56)', ...pad) : pad.join(''),
  ];
  const leg = (side: number) => {
    const x = 101 + side * 56;
    return ellipse(x, 196, 25, 30, dark, { transform: `rotate(${side * 28} ${x} 196)` }) + path(`M${x - 8} 214 l${side * 30} 8 l${-side * 6} 6 l${side * 4} 6 l${-side * 36} -4Z`, green);
  };
  const arm = (d: string, x: number, y: number) => line(d, green, 13, { class: 'bn2-limb' }) + circle(x - 7, y, 5.5, green) + circle(x, y + 3, 5.5, green) + circle(x + 7, y, 5.5, green);
  return [
    group('feet', leg(-1), leg(1)),
    group('body', ellipse(101, 182, 46, 38, green), ellipse(101, 190, 30, 27, '#d6e8a0')),
    group('arm-h', mood === 'won' ? arm('M62 172 Q28 162 24 132', 24, 128) : arm('M72 170 Q62 196 70 218', 70, 218)),
    group('head', mood === 'down' ? posed('translate(0 16) rotate(-4 101 150)', ...head) : head.join('')),
    group('arm-v', mood === 'won' ? arm('M140 172 Q174 162 178 132', 178, 128) : arm('M130 170 Q140 196 132 218', 132, 218)),
  ].join('');
}

function goat(mood: Mood): string {
  const wool = '#f7f4ee';
  const shade = '#ded7cc';
  const horn = '#b98a52';
  const nose = '#e8b7a8';
  const face = {
    normal: [eyes(mood, [82, 90], [116, 90], 9, wool), line('M68 68 Q80 62 94 70', INK, 5), line('M106 82 L130 80', INK, 5), line('M82 134 q14 -7 28 1', INK, 3.5)],
    won: [eyes(mood, [82, 90], [116, 90], 10, wool), path('M78 130 Q96 136 114 130 Q110 150 96 150 Q82 149 78 130Z', '#7a3b52'), cheek(68, 108, true), cheek(128, 108, true)],
    down: [eyes(mood, [82, 92], [116, 92], 9, wool), line('M70 79 L92 71', INK, 4), line('M106 71 L128 79', INK, 4), line('M86 135 q10 -3 20 0', INK, 3)],
  }[mood];
  const daisy = [
    line('M88 134 Q58 144 40 130', '#4f8a3a', 4),
    ...[0, 60, 120, 180, 240].map((a) => ellipse(36, 115, 6, 11, '#fff', { stroke: '#c9c2b4', 'stroke-width': 1.5, transform: `rotate(${a} 36 126)` })),
    circle(36, 126, 7, '#ffc93c'),
  ];
  const ear = (x: number, y: number, rot: number) => ellipse(x, y, 25, 11, wool, { stroke: shade, 'stroke-width': 2, transform: `rotate(${rot} ${x} ${y})` }) + ellipse(x, y, 15, 5, nose, { transform: `rotate(${rot} ${x} ${y})` });
  const droop = mood === 'down' ? 38 : mood === 'won' ? -28 : -8;
  const head = [
    line('M84 58 Q70 20 40 30 Q22 42 36 62', horn, 15),
    line('M118 58 Q132 20 162 30 Q180 42 166 62', horn, 15),
    line('M72 40 l-8 7 M52 30 l1 11 M130 40 l8 7 M150 30 l-1 11', '#8a6236', 3),
    ear(52, 84, -droop),
    ear(150, 84, droop),
    ellipse(99, 100, 39, 50, wool),
    ellipse(97, 126, 30, 22, '#efe3d6'),
    ellipse(86, 118, 4, 5.5, INK),
    ellipse(108, 118, 4, 5.5, INK),
    path('M88 145 Q98 186 112 172 Q108 160 114 144Z', shade),
    path('M78 56 q6 -18 16 -6 q8 -16 16 0 q12 -8 14 10 q-24 -10 -46 -4Z', shade),
    ...face,
    ...(mood === 'down' ? [] : daisy),
  ];
  const leg = (x: number) => rect(x - 9, 186, 18, 34, 7, wool, { stroke: shade, 'stroke-width': 2 }) + path(`M${x - 11} 226 L${x - 8} 212 L${x + 8} 212 L${x + 11} 226Z`, '#5a4a42');
  const tuft = [
    [62, 160],
    [58, 182],
    [72, 198],
    [144, 160],
    [150, 182],
    [134, 198],
    [118, 205],
    [88, 205],
  ].map(([x, y]) => circle(x!, y!, 14, wool));
  return [
    group('feet', leg(76), leg(128)),
    group('body', ...tuft, ellipse(103, 172, 46, 40, wool), line('M78 172 q8 12 16 0 M112 184 q8 12 16 0', shade, 4)),
    group('arm-h', line(mood === 'won' ? 'M66 160 Q42 156 36 134' : 'M68 164 Q54 184 66 198', wool, 16, { class: 'bn2-limb' }), mood === 'won' ? circle(36, 132, 10, '#5a4a42') : circle(67, 200, 10, '#5a4a42')),
    group('head', mood === 'down' ? posed('translate(0 14) rotate(-9 101 140)', ...head) : head.join('')),
    group('arm-v', line(mood === 'won' ? 'M138 160 Q162 156 168 134' : 'M136 164 Q150 184 138 198', wool, 16, { class: 'bn2-limb' }), mood === 'won' ? circle(168, 132, 10, '#5a4a42') : circle(137, 200, 10, '#5a4a42')),
    mood === 'down' ? daisy.map((d) => posed('translate(8 90)', d)).join('') : '',
  ].join('');
}

function badger(mood: Mood): string {
  const grey = '#77747f';
  const black = '#35303f';
  const white = '#f6f3ee';
  const robe = '#8a3f6b';
  const stripe = '#f0c36a';
  const lid = black;
  const eyeAt = (x: number) =>
    mood === 'won' ? line(`M${x - 8} 92 Q${x} 79 ${x + 8} 92`, '#fff', 5) : tiredEye(x, 90, 9, lid);
  const face = {
    normal: [eyeAt(76), eyeAt(126), line('M62 74 L90 80', INK, 4), line('M140 74 L112 80', INK, 4), line('M86 134 q15 -6 30 0', INK, 3.5)],
    won: [eyeAt(76), eyeAt(126), path('M84 128 Q101 134 118 128 Q114 148 101 148 Q88 148 84 128Z', '#7a3b52'), cheek(66, 112, true), cheek(136, 112, true)],
    down: [eyeAt(76), eyeAt(126), ellipse(101, 136, 8, 10, '#7a3b52')],
  }[mood];
  const hair = path('M76 52 L66 24 L88 40 L94 12 L104 40 L124 18 L120 44 L142 36 L128 56Z', grey);
  const head = [
    circle(56, 60, 17, black),
    circle(146, 60, 17, black),
    circle(56, 60, 7, white),
    circle(146, 60, 7, white),
    ellipse(101, 94, 52, 48, white),
    hair,
    path('M70 52 Q94 66 90 100 Q86 120 66 116 Q48 108 52 80 Q58 60 70 52Z', black),
    path('M132 52 Q108 66 112 100 Q116 120 136 116 Q154 108 150 80 Q144 60 132 52Z', black),
    ellipse(101, 120, 25, 22, white),
    ellipse(101, 110, 12, 9, INK),
    ...face,
  ];
  const cup = [
    path('M150 160 L190 160 Q188 194 170 194 Q152 194 150 160Z', '#4fa3b8'),
    line('M188 168 q14 0 8 13 q-4 7 -13 6', '#4fa3b8', 6),
    ellipse(170, 160, 20, 5, '#c98b4b'),
    ...(mood === 'down' ? [] : [line('M160 148 q-9 -10 0 -20 q9 -10 0 -20', '#fffaf0', 4), line('M178 148 q-9 -10 0 -20 q6 -7 2 -13', '#fffaf0', 4)]),
  ];
  const sleeve = (d: string, x: number, y: number) => line(d, robe, 21, { class: 'bn2-limb' }) + circle(x, y, 11, black);
  return [
    feet('#5b86a8', 222),
    group(
      'body',
      path('M72 132 Q48 176 48 214 Q101 232 154 214 Q154 176 130 132Z', robe),
      line('M66 176 L63 214 M82 190 L81 220 M121 190 L122 220 M137 176 L140 214', stripe, 6),
      path('M78 132 L101 178 L124 132 Q101 150 78 132Z', grey),
      line('M76 134 L101 180 L126 134', '#b86a94', 10),
      line('M52 186 Q101 200 150 186', stripe, 9),
      line('M94 192 l-8 24 M102 193 l6 24', stripe, 6),
    ),
    group('arm-h', mood === 'won' ? sleeve('M70 150 Q38 144 34 114', 34, 112) : sleeve('M70 150 Q46 170 52 192', 52, 192)),
    group('head', mood === 'down' ? posed('translate(0 12) rotate(-10 101 130)', ...head) : head.join('')),
    group(
      'arm-v',
      mood === 'won' ? posed('translate(2 -38)', ...cup) : mood === 'down' ? posed('translate(-4 22) rotate(12 170 180)', ...cup) : cup.join(''),
      mood === 'won' ? sleeve('M132 150 Q158 168 166 148', 166, 148) : sleeve('M132 150 Q146 184 154 182', 154, 182),
    ),
  ].join('');
}

function squirrel(mood: Mood): string {
  const red = '#c2602c';
  const light = '#f2c590';
  const dark = '#8f4420';
  const face = {
    normal: [eyes(mood, [76, 100], [108, 100], 10, red), line('M62 84 L88 93', INK, 5), line('M124 82 L98 92', INK, 5), line('M82 127 q10 -7 20 0', INK, 3.5)],
    won: [eyes(mood, [76, 100], [108, 100], 11, red), path('M76 124 Q92 130 108 124 Q104 144 92 144 Q80 143 76 124Z', '#7a3b52'), cheek(58, 122, true), cheek(128, 122, true)],
    down: [eyes(mood, [76, 102], [108, 102], 10, red), line('M66 87 L86 82', INK, 4), line('M98 82 L118 87', INK, 4), line('M85 129 q7 -4 14 0', INK, 3)],
  }[mood];
  const tail =
    mood === 'down'
      ? path('M116 214 Q190 236 204 196 Q212 166 178 160 Q190 190 158 192 Q136 188 120 168Z', dark) + line('M130 202 Q180 216 188 182', light, 12)
      : path('M112 214 Q200 224 200 150 Q198 112 176 92 Q158 68 176 48 Q200 34 204 58 Q214 16 170 10 Q120 10 124 66 Q128 100 146 126 Q160 162 112 178Z', dark) +
        line('M136 196 Q184 194 178 146 Q174 120 156 100 Q136 68 154 40 Q164 28 178 28', light, 15);
  const tuft = (x: number, side: number) => path(`M${x - 13} 78 L${x + side * 6} 36 L${x + 13} 74Z`, red) + line(`M${x + side * 6} 40 l${side * 4} -16 M${x + side * 6} 40 l${-side * 5} -15`, dark, 4) + path(`M${x - 6} 72 L${x + side * 4} 50 L${x + 7} 70Z`, light);
  const head = [
    tuft(66, -1),
    tuft(118, 1),
    ellipse(92, 100, 42, 38, red),
    circle(60, 122, mood === 'down' ? 17 : 24, light),
    circle(124, 122, mood === 'down' ? 17 : 24, light),
    ellipse(92, 120, 22, 17, light),
    ellipse(92, 112, 8, 6, INK),
    ...face,
    ...(mood === 'won' ? [] : [rect(86, 127, 6, 9, 1.5, '#fff', { stroke: INK, 'stroke-width': 1.5 }), rect(92.5, 127, 6, 9, 1.5, '#fff', { stroke: INK, 'stroke-width': 1.5 })]),
  ];
  const nut = (x: number, y: number) => ellipse(x, y, 22, 23, '#b7793a') + path(`M${x - 23} ${y - 6} Q${x} ${y - 36} ${x + 23} ${y - 6} Q${x} ${y - 16} ${x - 23} ${y - 6}Z`, '#6f4a22') + line(`M${x} ${y - 21} l3 -9`, '#6f4a22', 6) + line(`M${x - 8} ${y + 2} q2 10 10 14`, '#e0a868', 4);
  const arm = (d: string, x: number, y: number) => line(d, red, 15, { class: 'bn2-limb' }) + circle(x, y, 9, dark);
  return [
    group('arm-h', tail),
    feet(dark),
    group('body', ellipse(94, 176, 40, 44, red), ellipse(92, 182, 25, 31, light)),
    group('arm-h', mood === 'won' ? arm('M62 160 Q34 150 30 120', 30, 118) : arm('M60 160 Q46 188 70 182', 72, 182)),
    group('head', mood === 'down' ? posed('translate(0 12) rotate(-8 92 130)', ...head) : head.join('')),
    group(
      'arm-v',
      mood === 'won' ? posed('translate(68 -52)', nut(92, 172)) : mood === 'down' ? posed('translate(-18 36)', nut(92, 172)) : nut(92, 172),
      mood === 'won' ? arm('M126 160 Q154 156 160 136', 160, 136) : mood === 'down' ? arm('M126 162 Q142 188 134 208', 134, 208) : arm('M126 160 Q140 190 114 182', 112, 182),
    ),
  ].join('');
}

function owl(mood: Mood): string {
  const brown = '#8a7562';
  const dark = '#5d4c40';
  const light = '#e8dac2';
  const gold = '#d9a62e';
  const face = {
    normal: [eyes(mood, [73, 90], [129, 90], 12, light), line('M50 62 L92 76', dark, 9), line('M152 62 L110 76', dark, 9)],
    won: [eyes(mood, [73, 91], [129, 91], 13, light), cheek(60, 114, true), cheek(142, 114, true)],
    down: [eyes(mood, [73, 92], [129, 92], 12, light), line('M54 72 L90 64', dark, 6), line('M112 64 L148 72', dark, 6)],
  }[mood];
  const glasses = [
    circle(73, 90, 23, 'none', { stroke: gold, 'stroke-width': 5 }),
    circle(129, 90, 23, 'none', { stroke: gold, 'stroke-width': 5 }),
    line('M96 88 Q101 82 106 88', gold, 5),
    line('M50 88 L38 80 M152 88 L164 80', gold, 5),
  ];
  const beak = mood === 'won' ? [path('M89 112 L113 112 L101 122Z', '#e0a03c'), path('M91 122 Q101 142 111 122Z', '#7a3b52'), path('M94 130 L108 130 L101 138Z', '#c4842a')] : [path('M89 108 L113 108 L101 130Z', '#e0a03c')];
  const head = [
    path(mood === 'down' ? 'M60 60 L10 62 L44 92Z' : 'M50 76 L30 8 L88 46Z', dark),
    path(mood === 'down' ? 'M142 60 L192 62 L158 92Z' : 'M152 76 L172 8 L114 46Z', dark),
    ellipse(101, 90, 66, 52, brown),
    circle(73, 92, 31, light),
    circle(129, 92, 31, light),
    ...face,
    ...(mood === 'down' ? [posed('translate(0 14) rotate(5 101 90)', ...glasses)] : glasses),
    ...beak,
  ];
  const book = [
    rect(134, 148, 52, 64, 5, '#a8362f', { transform: 'rotate(8 160 180)' }),
    rect(140, 154, 46, 52, 2, '#fffaf0', { transform: 'rotate(8 160 180)' }),
    rect(132, 150, 46, 62, 5, '#c04a40', { transform: 'rotate(8 160 180)' }),
    rect(142, 162, 26, 9, 2, gold, { transform: 'rotate(8 160 180)' }),
  ];
  const feather = (x: number, y: number) => line(`M${x - 8} ${y} L${x} ${y + 8} L${x + 8} ${y}`, brown, 4);
  const claw = (x: number) => line(`M${x - 13} 224 L${x} 214 L${x + 13} 224 M${x} 214 L${x} 226`, '#e0a03c', 7);
  return [
    group('feet', claw(78), claw(124)),
    group('body', ellipse(101, 164, 60, 56, brown), ellipse(101, 174, 38, 42, light), feather(88, 152), feather(114, 152), feather(101, 170), feather(86, 188), feather(116, 188)),
    group('arm-h', path(mood === 'won' ? 'M52 140 Q6 130 4 74 Q28 112 62 120Z' : mood === 'down' ? 'M52 138 Q22 176 34 224 Q58 204 62 178Z' : 'M50 136 Q18 160 30 206 Q56 190 64 170Z', dark)),
    group('head', mood === 'down' ? posed('translate(0 14) rotate(-8 101 130)', ...head) : head.join('')),
    group(
      'arm-v',
      mood === 'down' ? posed('translate(4 14) rotate(10 160 190)', ...book) : book.join(''),
      path(mood === 'won' ? 'M150 138 Q196 128 198 72 Q174 110 140 120Z' : 'M150 134 Q196 158 178 196 Q166 178 136 180 Q148 160 140 142Z', dark),
    ),
  ].join('');
}

function yawnDragon(mood: Mood): string {
  const sage = '#8fb48a';
  const dark = '#5f8663';
  const belly = '#e9e3b4';
  const cap = '#b8455a';
  const eye = (x: number, y: number) => (mood === 'won' ? happyEye(x, y, 10) : mood === 'down' ? line(`M${x - 10} ${y} Q${x} ${y + 8} ${x + 10} ${y}`, INK, 4.5) : tiredEye(x, y, 11, sage));
  const mouth = {
    normal: [
      ellipse(48, 112, 30, 27, '#5a2440'),
      ellipse(52, 126, 20, 11, '#ff8f8a'),
      path('M28 93 l7 13 l7 -15Z', '#fff'),
      path('M58 90 l6 14 l7 -11Z', '#fff'),
      path('M38 137 l6 -10 l6 11Z', '#fff'),
      line('M108 62 q14 -10 6 -20', '#fffaf0', 3),
    ],
    won: [path('M16 98 Q50 112 92 96 Q84 138 52 138 Q22 136 16 98Z', '#5a2440'), ellipse(52, 128, 18, 8, '#ff8f8a'), path('M30 103 l5 10 l6 -9Z', '#fff'), path('M68 104 l5 9 l5 -12Z', '#fff'), cheek(92, 88, true)],
    down: [line('M24 108 Q50 118 82 106', INK, 4), ellipse(30, 92, 11, 11, '#cfe6f2', { opacity: 0.85 })],
  }[mood];
  const nightcap = [
    path('M52 48 Q76 -4 130 8 Q178 22 190 80 Q166 46 132 46 L128 58 Q92 32 52 48Z', cap),
    line('M88 14 Q96 30 92 40', '#f6d7a0', 9),
    line('M138 14 Q134 30 136 44', '#f6d7a0', 9),
    line('M54 50 Q92 34 128 58', '#fffaf0', 12),
    circle(192, 86, 15, '#fffaf0'),
  ];
  const head = [
    path('M112 46 L142 30 L130 66Z', '#e8d9a8'),
    ellipse(88, 72, 50, 39, sage),
    ellipse(52, 86, 48, 34, sage),
    circle(20, 70, 5, dark),
    circle(36, 64, 5, dark),
    ...mouth,
    eye(68, 56),
    eye(104, 58),
    ...(mood === 'down' ? [posed('translate(2 -2) rotate(6 90 50)', ...nightcap)] : nightcap),
  ];
  const scale = (x: number, y: number) => path(`M${x - 9} ${y + 6} L${x + 4} ${y - 12} L${x + 12} ${y + 8}Z`, dark);
  const egg = [
    ellipse(48, 184, 31, 40, '#fbf0d4', { stroke: '#d9c496', 'stroke-width': 3 }),
    circle(38, 168, 6, '#d98c4a'),
    circle(60, 180, 4.5, '#d98c4a'),
    circle(42, 196, 4, '#7fb0c4'),
    circle(58, 158, 3.5, '#7fb0c4'),
    circle(58, 204, 5, '#d98c4a'),
    line('M32 166 q4 -14 14 -17', '#fff', 4),
  ];
  const wing = (d: string) => path(d, dark) + line(d.replace(/Z$/, ''), '#4d7252', 3);
  return [
    group('arm-h', wing(mood === 'won' ? 'M150 126 Q178 76 212 92 Q198 100 204 118 Q190 114 188 134 Q174 126 164 146Z' : 'M148 132 Q184 104 210 134 Q196 134 198 150 Q184 144 180 160 Q168 148 158 162Z')),
    group(
      'body',
      scale(160, 122),
      scale(178, 148),
      scale(186, 180),
      ellipse(128, 164, 62, 56, sage),
      line(mood === 'down' ? 'M118 148 Q96 120 92 110' : 'M122 138 Q104 104 92 90', sage, 46),
      ellipse(116, 172, 34, 40, belly),
      line('M92 156 Q116 164 141 156 M86 176 Q116 186 147 176 M92 196 Q116 204 140 196', '#cfc88e', 3.5),
    ),
    group('feet', ellipse(104, 220, 20, 10, dark), ellipse(160, 220, 22, 10, dark)),
    group('head', mood === 'down' ? posed('translate(8 20) rotate(-6 101 100)', ...head) : head.join('')),
    ...egg,
    group(
      'arm-v',
      line('M172 190 Q214 222 160 224 Q104 236 56 222 Q26 214 16 188', dark, 30),
      line('M172 190 Q214 222 160 224 Q104 236 56 222 Q26 214 16 188', sage, 22),
      path('M22 192 L-2 176 L4 166 L14 174 L18 158 L30 178Z', dark),
      line(mood === 'won' ? 'M142 158 Q166 140 162 116' : 'M140 162 Q120 196 90 190', sage, 18, { class: 'bn2-limb' }),
      circle(mood === 'won' ? 162 : 88, mood === 'won' ? 114 : 189, 12, dark),
    ),
  ].join('');
}

/** Gesicht der Helden (Fuchs, Hase, Biber): freundlich, bei „müde“ mit gehobenen inneren Brauen. */
const heroFace = (mood: Mood, fur: string, dark: string, eyeY: number, mouthY: number): string[] => {
  const left: [number, number] = [86, eyeY];
  const right: [number, number] = [120, eyeY];
  const cheeks = (big: boolean) => [cheek(69, mouthY - 9, big), cheek(139, mouthY - 10, big)];
  return {
    normal: [line(`M98 ${mouthY} Q108 ${mouthY + 9} 119 ${mouthY - 1}`, INK, 3), eyes(mood, left, right, 7, fur), ...cheeks(false)],
    won: [
      path(`M95 ${mouthY - 1} Q109 ${mouthY + 3} 123 ${mouthY - 3} Q120 ${mouthY + 19} 108 ${mouthY + 19} Q97 ${mouthY + 17} 95 ${mouthY - 1}Z`, '#7a3b52'),
      ellipse(109, mouthY + 13, 7, 4.5, '#ff8f8a'),
      eyes(mood, [86, eyeY + 1], [120, eyeY + 1], 8, fur),
      ...cheeks(true),
    ],
    down: [
      line(`M100 ${mouthY + 5} Q109 ${mouthY} 118 ${mouthY + 4}`, INK, 3),
      line(`M77 ${eyeY - 13} L95 ${eyeY - 18}`, dark, 3.5),
      line(`M111 ${eyeY - 18} L129 ${eyeY - 13}`, dark, 3.5),
      eyes(mood, left, right, 7, fur),
      ...cheeks(false),
    ],
  }[mood];
};
/** Kopf und rechter Arm der Helden, bei „müde“ gesenkt wie beim Bären. */
const heroHead = (mood: Mood, parts: string[]) => group('head', mood === 'down' ? posed('translate(0 10) rotate(8 101 130)', ...parts) : parts.join(''));
const heroArm = (mood: Mood, fur: string, paw: string, ...prop: string[]) => {
  const arm = [group('prop', ...prop), armPath(136, 150, 164, 170, fur, paw)].join('');
  return group('arm-v', mood === 'down' ? posed('rotate(24 136 150)', arm) : arm);
};

function fox(mood: Mood): string {
  const fur = '#d0632a';
  const dark = '#7d3418';
  const cream = '#fff1dc';
  const vest = '#24747f';
  const tail = [
    path('M76 204 Q22 228 8 188 Q-6 150 22 112 Q24 144 46 154 Q70 166 80 184Z', fur),
    path('M22 112 Q-2 144 7 184 Q18 170 28 176 Q26 160 40 154 Q22 142 22 112Z', cream),
  ];
  const ear = (d: string, inner: string) => path(d, fur, { stroke: fur, 'stroke-width': 6, 'stroke-linejoin': 'round' }) + path(inner, dark);
  const head = [
    ear('M58 74 L54 22 L96 50Z', 'M63 60 L61 35 L83 50Z'),
    ear('M108 50 L150 24 L146 76Z', 'M120 50 L142 37 L140 62Z'),
    path('M101 44 Q146 46 151 90 L166 106 Q146 108 138 122 Q122 134 104 134 Q82 134 68 122 Q58 110 38 106 L52 92 Q56 46 101 44Z', fur),
    path('M38 106 Q58 110 68 122 Q82 134 104 134 Q122 134 138 122 Q146 108 166 106 Q144 98 130 102 Q120 92 110 92 Q96 92 86 102 Q66 96 38 106Z', cream),
    ellipse(111, 100, 8.5, 6, INK),
    circle(108, 98, 2, '#fff'),
    ...heroFace(mood, fur, dark, 79, 112),
  ];
  const map = [
    posed(
      'rotate(24 168 162)',
      rect(159, 112, 20, 78, 5, '#f6e3b4', { stroke: '#c9a564', 'stroke-width': 3 }),
      ellipse(169, 113, 10, 4, '#c9a564'),
      rect(157, 140, 24, 9, 3, '#c4475a'),
      line('M164 124 q6 6 10 0', '#8a6a3a', 2),
    ),
  ];
  return [
    group('arm-h', ...tail),
    feet(dark),
    group(
      'body',
      ellipse(101, 172, 43, 48, fur),
      ellipse(103, 174, 24, 36, cream),
      path('M76 134 Q56 160 62 196 Q76 208 92 202 Q84 168 98 138Z', vest),
      path('M126 134 Q146 160 140 196 Q128 208 114 202 Q122 168 108 138Z', vest),
      circle(89, 178, 4, '#ffc93c'),
      circle(88, 192, 4, '#ffc93c'),
    ),
    group('arm-h', armPath(66, 150, 46, 186, fur, dark)),
    heroHead(mood, head),
    heroArm(mood, fur, dark, ...map),
  ].join('');
}

function hare(mood: Mood): string {
  const fur = '#c4a57e';
  const dark = '#8c6c4a';
  const cream = '#f6ecda';
  const scarf = '#ffcc33';
  const ear = (x: number, tilt: number) =>
    posed(`rotate(${tilt} ${x} 76)`, ellipse(x, 45, 13, 39, fur), ellipse(x, 45, 6, 29, '#eeaaa0'), path(`M${x - 9} 18 Q${x} -2 ${x + 9} 18 Q${x} 12 ${x - 9} 18Z`, dark));
  const head = [
    ear(84, mood === 'down' ? -110 : mood === 'won' ? -4 : -10),
    ear(120, mood === 'down' ? 106 : mood === 'won' ? 6 : 14),
    ellipse(102, 97, 45, 40, fur),
    ellipse(96, 115, 18, 14, cream),
    ellipse(122, 115, 18, 14, cream),
    rect(102, 122, 7, 11, 2, '#fff', { stroke: '#cbbfae', 'stroke-width': 1 }),
    rect(110, 122, 7, 11, 2, '#fff', { stroke: '#cbbfae', 'stroke-width': 1 }),
    path('M101 104 Q109 99 117 104 Q113 113 109 113 Q105 113 101 104Z', '#b8606a'),
    line('M84 112 L58 108 M84 118 L60 123 M134 112 L158 107 M134 118 L156 123', dark, 1.8),
    ...heroFace(mood, fur, dark, 87, 119),
  ];
  const blade = (angle: number, color: string) => path('M176 98 Q178 70 198 72 Q196 90 176 98Z', color, { transform: `rotate(${angle} 176 98)` });
  const pinwheel = [
    line('M162 178 L176 100', '#a86a38', 6),
    blade(0, '#e2574c'),
    blade(90, '#3f8fc4'),
    blade(180, '#6fbf4a'),
    blade(270, '#ffcc33'),
    circle(176, 98, 5, '#fffaf0', { stroke: INK, 'stroke-width': 2 }),
  ];
  return [
    group('arm-h', circle(56, 192, 17, cream)),
    group('feet', ellipse(74, 221, 27, 10, dark), ellipse(130, 221, 27, 10, dark), ellipse(84, 222, 12, 5, cream), ellipse(142, 222, 12, 5, cream)),
    group('body', ellipse(101, 174, 39, 46, fur), ellipse(104, 182, 23, 31, cream)),
    group('arm-h', armPath(70, 152, 50, 182, fur, dark)),
    heroHead(mood, head),
    group('body', path('M68 132 Q102 150 138 130 L134 144 Q122 150 114 150 L104 174 L90 149 Q76 146 68 132Z', scarf), circle(106, 147, 7, '#e8ae12')),
    heroArm(mood, fur, dark, ...pinwheel),
  ].join('');
}

function beaver(mood: Mood): string {
  const fur = '#744729';
  const dark = '#4a2a18';
  const muzzle = '#d3a474';
  const vest = '#c23b2e';
  const tail = [
    path('M72 190 Q30 164 10 188 Q-6 214 24 226 Q52 232 78 210Z', '#5b4a44'),
    line('M18 190 L52 224 M32 180 L68 212 M10 204 L32 226 M52 182 L18 218 M68 192 L40 226', '#3d302c', 2),
  ];
  const head = [
    circle(59, 62, 14, fur),
    circle(59, 62, 7, muzzle),
    circle(143, 62, 14, fur),
    circle(143, 62, 7, muzzle),
    ellipse(101, 91, 52, 44, fur),
    ellipse(94, 111, 22, 17, muzzle),
    ellipse(122, 111, 22, 17, muzzle),
    ...heroFace(mood, fur, dark, 80, 117),
    rect(98, mood === 'won' ? 116 : 119, 10, mood === 'won' ? 14 : 17, 2, '#fffdf4', { stroke: '#8a7a66', 'stroke-width': 1.5 }),
    rect(109, mood === 'won' ? 116 : 119, 10, mood === 'won' ? 14 : 17, 2, '#fffdf4', { stroke: '#8a7a66', 'stroke-width': 1.5 }),
    ellipse(108, 101, 12, 8, INK),
    circle(104, 98, 2.5, '#fff'),
    path('M88 50 q8 -14 14 -3 q8 -11 14 3 q-14 -5 -28 0Z', dark),
  ];
  const mallet = [
    line('M162 184 L178 122', '#a86a38', 9),
    posed('rotate(15 181 112)', rect(159, 96, 44, 30, 7, '#c98b4b'), rect(165, 96, 6, 30, 1, '#8a5a2c'), rect(191, 96, 6, 30, 1, '#8a5a2c')),
  ];
  return [
    group('arm-h', ...tail),
    feet(dark),
    group(
      'body',
      ellipse(101, 172, 50, 49, fur),
      ellipse(103, 180, 28, 34, muzzle),
      path('M72 134 Q50 160 56 198 Q72 212 92 206 Q84 170 96 140Z', vest),
      path('M130 134 Q152 160 146 198 Q132 212 114 206 Q122 170 110 140Z', vest),
      rect(62, 180, 20, 14, 3, '#8f2a21'),
      rect(124, 180, 20, 14, 3, '#8f2a21'),
      line('M134 182 L138 170', '#ffc93c', 5),
    ),
    group('arm-h', armPath(62, 150, 42, 186, fur, dark)),
    heroHead(mood, head),
    heroArm(mood, fur, dark, ...mallet),
  ].join('');
}

function snail(mood: Mood): string {
  const skin = '#8fa6bd';
  const dark = '#66809a';
  const belly = '#c3d2df';
  const shell = '#c98b5a';
  const stripe = '#8c4f3b';
  const cream = '#f6e3b4';
  const stalk = (d: string) => line(d, skin, 11, { class: 'bn2-limb' });
  // Fühleraugen: aufrecht, lachend hüpfend oder schlaff nach außen.
  const tips: [[number, number], [number, number]] = mood === 'down' ? [[22, 112], [112, 114]] : mood === 'won' ? [[36, 40], [98, 36]] : [[40, 52], [94, 50]];
  const face = {
    normal: [
      line('M27 44 L53 54', INK, 5),
      line('M107 42 L81 52', INK, 5),
      // Schmolllippe: unten vorgeschoben.
      ellipse(60, 151, 16, 8, '#d9808c'),
      line('M45 147 Q60 136 76 147', INK, 3.5),
    ],
    won: [path('M42 138 Q60 144 80 136 Q76 162 61 162 Q46 160 42 138Z', '#7a3b52'), ellipse(62, 156, 8, 4.5, '#ff8f8a'), cheek(34, 135, true), cheek(90, 133, true)],
    down: [line('M46 151 Q60 141 75 151', INK, 3.5), ellipse(60, 156, 9, 4, '#d9808c')],
  }[mood];
  const head = [
    stalk(mood === 'down' ? 'M50 110 Q36 84 22 112' : `M50 112 Q34 82 ${tips[0][0]} ${tips[0][1]}`),
    stalk(mood === 'down' ? 'M76 108 Q100 82 112 114' : `M76 110 Q94 82 ${tips[1][0]} ${tips[1][1]}`),
    ellipse(61, 132, 34, 34, skin),
    ...tips.flatMap(([x, y]) => [circle(x, y, 17, skin), mood === 'won' ? happyEye(x, y, 10) : mood === 'down' ? tiredEye(x, y, 11, skin) : openEye(x, y, 11)]),
    ...face,
  ];
  const house = [
    circle(142, 146, 62, shell),
    circle(142, 146, 62, 'none', { stroke: stripe, 'stroke-width': 4 }),
    line('M142 146 q14 0 12 14 q-3 18 -24 14 q-24 -7 -18 -34 q8 -30 40 -28 q38 6 34 46 q-4 38 -44 44', stripe, 11),
    line('M108 112 Q128 92 154 94', cream, 7),
    line('M184 126 Q196 146 190 168', cream, 7),
  ];
  const leaf = [
    line(mood === 'won' ? 'M112 172 L150 112' : 'M112 196 L152 152', '#4f8a3a', 5),
    path(mood === 'won' ? 'M150 112 Q146 78 190 76 Q188 112 150 112Z' : 'M152 152 Q150 124 188 122 Q188 154 152 152Z', '#7fbf4f'),
    line(mood === 'won' ? 'M150 112 L176 90' : 'M152 152 L176 134', '#4f8a3a', 2.5),
  ];
  const armD = mood === 'won' ? 'M82 178 Q112 184 124 154' : 'M82 180 Q102 196 122 186';
  const arm = line(armD, dark, 18) + line(armD, skin, 13, { class: 'bn2-limb' }) + circle(mood === 'won' ? 124 : 122, mood === 'won' ? 154 : 186, 9, dark);
  return [
    group('arm-h', path('M110 196 Q180 190 208 224 Q160 230 110 224Z', skin)),
    group('feet', path('M22 214 Q22 196 60 198 L164 204 Q190 212 180 226 L40 228 Q20 228 22 214Z', skin), line('M34 224 L170 223', dark, 4)),
    group('body', ...house, path('M38 214 Q44 176 36 144 L88 138 Q86 184 118 214Z', skin), path('M48 212 Q56 184 54 164 Q72 174 90 208Z', belly)),
    group('head', mood === 'down' ? posed('translate(-2 18) rotate(-6 61 140)', ...head) : head.join('')),
    group('arm-v', mood === 'down' ? posed('rotate(22 112 190)', arm, ...leaf) : arm, mood === 'down' ? '' : leaf.join('')),
  ].join('');
}

function goose(mood: Mood): string {
  const white = '#fbfaf5';
  const shade = '#d5d6de';
  const orange = '#ee8a2b';
  const red = '#d0383f';
  const edge = { stroke: shade, 'stroke-width': 2.5, 'stroke-linejoin': 'round' };
  const neck =
    mood === 'down' ? 'M104 164 Q96 112 66 112 Q50 114 48 132' : mood === 'won' ? 'M100 162 Q112 110 92 82 Q80 66 82 52' : 'M96 164 Q98 120 76 94 Q64 76 66 58';
  const [hx, hy] = mood === 'down' ? [50, 132] : mood === 'won' ? [82, 48] : [66, 52];
  const face = {
    normal: [
      // Weit offener, zeternder Schnabel.
      path('M48 44 L6 36 Q4 48 16 49 L50 56Z', orange),
      path('M50 62 L14 74 Q14 84 28 80 L58 70Z', '#d06f1c'),
      path('M47 58 L22 66 L52 66Z', '#7a3b52'),
      openEye(68, 45, 8),
      line('M55 30 L80 40', INK, 4.5),
    ],
    won: [
      path('M66 52 Q52 70 34 72 Q56 86 78 64Z', '#d06f1c'),
      path('M66 42 Q42 40 24 52 Q50 66 76 56Z', orange),
      line('M70 62 Q80 62 85 55', INK, 3),
      happyEye(86, 40, 9),
      cheek(94, 58, true),
    ],
    down: [
      path('M36 128 Q16 136 14 160 Q34 154 50 144Z', orange),
      tiredEye(54, 125, 8, white),
      line('M44 112 L66 108', INK, 3.5),
    ],
  }[mood];
  const head = [
    line(neck, shade, 33),
    line(neck, white, 28),
    ellipse(hx, hy, 27, 23, white, edge),
    ...face,
  ];
  const kerchief = mood === 'down' ? [path('M86 111 Q108 120 112 140 L100 146 Q96 130 80 126Z', red), path('M94 138 L114 134 L112 170Z', red), circle(105, 139, 6, '#a9272f')] : [path('M78 122 Q96 134 114 122 L112 138 Q98 146 82 140Z', red), path('M84 138 L96 170 L108 140Z', red), circle(96, 140, 6, '#a9272f')];
  const dots = mood === 'down' ? [] : [circle(92, 132, 2.5, '#fff'), circle(104, 134, 2.5, '#fff'), circle(96, 152, 2.5, '#fff')];
  const wingD = {
    normal: 'M124 160 Q148 112 210 92 Q204 108 210 112 Q192 118 200 130 Q182 136 188 148 Q170 152 172 166 Q150 184 126 182Z',
    won: 'M122 160 Q128 96 184 56 Q184 72 198 72 Q182 86 196 92 Q176 104 188 114 Q166 122 176 134 Q152 166 128 180Z',
    down: 'M122 156 Q184 160 204 224 Q188 216 184 226 Q174 212 164 220 Q156 204 126 192Z',
  }[mood];
  const leg = (x: number) => line(`M${x} 200 L${x} 222`, orange, 9) + path(`M${x - 3} 218 L${x - 22} 228 L${x + 14} 228Z`, orange);
  return [
    group('feet', leg(92), leg(130)),
    group('arm-h', path(mood === 'down' ? 'M150 190 L196 214 L156 208Z' : 'M150 162 L200 148 L188 168 L196 178 L154 190Z', white, edge)),
    group('body', ellipse(112, 176, 54, 36, white, edge), line('M84 192 Q112 208 144 192', shade, 4)),
    group('arm-h', path(mood === 'won' ? 'M74 166 Q30 156 12 112 Q42 134 86 150Z' : 'M76 160 Q40 170 34 200 Q62 196 92 186Z', white, edge)),
    group('head', ...head),
    group('body', ...kerchief, ...dots),
    group('arm-v', path(wingD, white, edge), line(mood === 'down' ? 'M140 176 Q170 190 184 214' : mood === 'won' ? 'M136 158 Q150 120 176 94' : 'M138 164 Q160 134 190 118', shade, 3.5)),
  ].join('');
}

function mole(mood: Mood): string {
  const fur = '#55525e';
  const dark = '#3a3743';
  const nose = '#f2a0ac';
  const paw = '#f0b3a6';
  const soil = '#8a5a36';
  const face = {
    normal: [eyes(mood, [78, 92], [122, 92], 7, fur), line('M62 74 L90 82', INK, 5), line('M138 74 L110 82', INK, 5), path('M84 142 Q100 126 118 142 Q101 137 84 142Z', '#7a3b52', { stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' })],
    won: [eyes(mood, [78, 92], [122, 92], 8, fur), path('M82 130 Q101 138 120 130 Q116 154 101 154 Q86 153 82 130Z', '#7a3b52'), ellipse(102, 148, 8, 4.5, '#ff8f8a'), cheek(62, 116, true), cheek(140, 116, true)],
    down: [eyes(mood, [78, 96], [122, 96], 7, fur), line('M66 80 L88 74', INK, 4), line('M112 74 L134 80', INK, 4), line('M90 142 q11 -6 22 0', INK, 3.5)],
  }[mood];
  const frame = { stroke: '#d9a62e', 'stroke-width': 4 };
  const glasses = [
    circle(78, 92, 17, 'none', frame),
    circle(122, 92, 17, 'none', frame),
    line('M94 90 Q100 85 106 90', '#d9a62e', 4),
    line('M62 90 L48 84 M138 90 L152 84', '#d9a62e', 4),
    line('M68 84 q4 -5 9 -5', '#fff', 2.5),
  ];
  const head = [
    ellipse(100, 108, 56, 60, fur),
    path('M92 52 q4 -18 10 -4 q8 -16 10 4Z', dark),
    ...face,
    ...(mood === 'down' ? [posed('translate(0 9) rotate(7 100 92)', ...glasses)] : glasses),
    ellipse(101, 118, 17, 12, nose),
    circle(95, 114, 3.5, '#fff', { opacity: 0.7 }),
    line('M80 122 L52 118 M80 128 L56 134 M122 122 L150 118 M122 128 L146 134', '#cfcbd8', 2),
  ];
  // Grabeschaufel: breite Pfote mit Krallen.
  const shovel = (x: number, y: number, rot: number) =>
    posed(
      `rotate(${rot} ${x} ${y})`,
      ellipse(x, y, 20, 17, paw),
      ...[-14, -5, 5, 14].map((dx) => path(`M${x + dx - 4} ${y - 13} L${x + dx * 1.35} ${y - 28} L${x + dx + 5} ${y - 13}Z`, '#fff4e0', { stroke: '#c9a57c', 'stroke-width': 1.5 })),
    );
  const arm = (d: string) => line(d, fur, 19, { class: 'bn2-limb' });
  const lumps = [
    [42, 208, 16],
    [164, 210, 14],
    [70, 222, 10],
    [134, 221, 11],
  ].map(([x, y, r]) => circle(x!, y!, r!, '#a2704a'));
  return [
    group('body', ellipse(100, 176, 52, 46, fur), ellipse(100, 186, 30, 32, '#77737f')),
    group('head', mood === 'down' ? posed('translate(0 16) rotate(-7 100 140)', ...head) : head.join('')),
    group('feet', path('M8 228 Q24 196 54 190 Q78 178 100 188 Q124 176 148 190 Q182 196 196 228Z', soil), ...lumps, circle(98, 208, 5, '#6b4326'), circle(120, 200, 4, '#6b4326'), circle(78, 200, 4, '#6b4326')),
    group('arm-h', mood === 'won' ? arm('M64 164 Q36 158 34 130') + shovel(34, 126, -22) : mood === 'down' ? arm('M62 170 Q38 180 40 198') + shovel(40, 196, 190) : arm('M62 168 Q40 182 54 190') + shovel(56, 190, -10)),
    group('arm-v', mood === 'won' ? arm('M136 164 Q164 158 166 130') + shovel(166, 126, 22) : mood === 'down' ? arm('M138 170 Q162 180 160 198') + shovel(160, 196, 170) : arm('M138 166 Q168 170 166 154') + shovel(166, 150, 14)),
  ].join('');
}

function sheep(mood: Mood): string {
  const wool = '#fbf3df';
  const shade = '#ddcfae';
  const face = '#4b4048';
  const scarf = '#5b86c4';
  const eye = (x: number) =>
    mood === 'won'
      ? line(`M${x - 8} 96 Q${x} 82 ${x + 8} 96`, '#fff', 5)
      : mood === 'down'
        ? tiredEye(x, 93, 9, face)
        : openEye(x, 92, 10);
  const expression = {
    normal: [eye(84), eye(118), line('M70 80 L92 70', '#fff', 4), line('M132 80 L110 70', '#fff', 4), line('M86 128 q7 -9 14 -1 q7 -9 14 1', '#fff', 3.5), path('M78 104 q-6 10 0 14 q6 -4 0 -14Z', '#8fd0f0')],
    won: [eye(84), eye(118), path('M84 118 Q101 124 118 118 Q114 138 101 138 Q88 137 84 118Z', '#c9687c'), cheek(74, 112, true), cheek(128, 112, true)],
    down: [eye(84), eye(118), line('M72 78 L92 72', '#fff', 3.5), line('M110 72 L130 78', '#fff', 3.5), line('M90 127 q11 -7 22 0', '#fff', 3.5)],
  }[mood];
  const ear = (x: number, rot: number) => ellipse(x, 98, 27, 11, face, { transform: `rotate(${rot} ${x} 98)` }) + ellipse(x, 98, 16, 5, '#c98f95', { transform: `rotate(${rot} ${x} 98)` });
  const droop = mood === 'down' ? 76 : mood === 'won' ? 18 : 52;
  const puffs = (list: number[][]) => list.map(([x, y, r]) => circle(x!, y!, r!, wool, { stroke: shade, 'stroke-width': 2 })).join('');
  const head = [
    ear(58, -droop),
    ear(144, droop),
    ellipse(101, 98, 39, 46, face),
    ellipse(101, 110, 7, 5, '#c98f95'),
    ...expression,
    puffs([
      [70, 62, 17],
      [132, 62, 17],
      [87, 49, 20],
      [115, 49, 20],
      [101, 56, 18],
    ]),
  ];
  const leg = (x: number) => rect(x - 7, 196, 14, 28, 5, face) + ellipse(x, 224, 12, 6, '#2c2530');
  const hanky = (x: number, y: number) => path(`M${x - 4} ${y - 6} Q${x + 16} ${y - 4} ${x + 24} ${y + 12} Q${x + 14} ${y + 10} ${x + 14} ${y + 26} Q${x + 2} ${y + 16} ${x - 10} ${y + 22} Q${x - 12} ${y + 6} ${x - 4} ${y - 6}Z`, '#fff', { stroke: '#8fb4d8', 'stroke-width': 2.5 });
  const arm = (d: string, x: number, y: number) => line(d, face, 14, { class: 'bn2-limb' }) + circle(x, y, 9, face);
  return [
    group('feet', leg(78), leg(126)),
    group(
      'body',
      puffs([
        [68, 150, 24],
        [134, 150, 24],
        [54, 176, 23],
        [148, 176, 23],
        [70, 198, 22],
        [132, 198, 22],
        [101, 204, 22],
      ]),
      ellipse(101, 172, 48, 40, wool),
    ),
    group('head', mood === 'down' ? posed('translate(0 14) rotate(-9 101 135)', ...head) : head.join('')),
    group('body', path('M62 134 Q101 160 142 134 L146 150 Q101 178 58 150Z', scarf), path('M74 154 L62 198 L84 200 L92 162Z', scarf), line('M66 188 L86 190 M68 178 L88 181', '#fffaf0', 3.5)),
    group('arm-h', mood === 'won' ? arm('M58 170 Q30 164 28 138', 28, 136) : arm('M60 170 Q48 190 66 196', 68, 197)),
    group('arm-v', mood === 'won' ? hanky(166, 108) + arm('M144 168 Q170 160 168 134', 167, 132) : mood === 'down' ? arm('M144 170 Q162 190 154 204', 154, 204) + hanky(150, 204) : arm('M144 170 Q160 180 138 146', 134, 138) + hanky(128, 128)),
  ].join('');
}

function peacock(mood: Mood): string {
  const blue = '#2563a8';
  const dark = '#1b4478';
  const teal = '#1f9184';
  const green = '#3f9d5a';
  const gold = '#e8b93a';
  // Ein Augenfleck auf der Feder.
  const spot = (x: number, y: number, size: number) => ellipse(x, y, 11 * size, 13 * size, gold) + ellipse(x, y + size, 8 * size, 9 * size, teal) + circle(x, y + 2 * size, 4.5 * size, '#1d2350');
  // Federrad um (101, 150): Winkel in Grad, 0 = rechts, 270 = oben.
  const feather = (deg: number, length: number, color: string, size: number) => {
    const rad = (deg * Math.PI) / 180;
    const x = Math.round(101 + Math.cos(rad) * length);
    const y = Math.round(150 + Math.sin(rad) * length);
    return posed(`rotate(${deg + 90} ${x} ${y})`, ellipse(x, y + 16 * size, 19 * size, 36 * size, color)) + line(`M101 150 L${x} ${y}`, '#7fbf6a', 2.5) + spot(x, y, size);
  };
  const outer = mood === 'down' ? [8, 26, 44, 136, 154, 172] : mood === 'won' ? [170, 196, 222, 248, 270, 292, 318, 344, 10] : [178, 201, 224, 247, 270, 293, 316, 339, 2];
  const inner = mood === 'down' ? [] : [190, 217, 244, 270, 296, 323, 350];
  const fan = [
    ...outer.map((deg) => feather(deg, mood === 'down' ? 76 : mood === 'won' ? 100 : 92, green, mood === 'down' ? 0.75 : 1)),
    ...inner.map((deg) => feather(deg, 64, teal, 0.85)),
  ];
  const face = {
    normal: [eyes(mood, [90, 76], [113, 76], 7, blue), line('M79 64 L97 68', INK, 3.5), line('M124 62 L107 64', INK, 3.5), path('M92 86 L110 86 L101 104Z', '#e0a03c'), line('M94 90 L108 90', '#a96f1c', 2)],
    won: [eyes(mood, [90, 76], [113, 76], 8, blue), path('M92 84 L110 84 L101 92Z', '#e0a03c'), path('M93 93 Q101 112 109 93Z', '#7a3b52'), path('M97 101 L105 101 L101 107Z', '#c4842a'), cheek(82, 90, true), cheek(121, 90, true)],
    down: [eyes(mood, [90, 77], [113, 77], 7, blue), line('M81 68 L96 63', INK, 3), line('M107 63 L122 68', INK, 3), path('M92 87 L110 87 L101 106Z', '#e0a03c')],
  }[mood];
  const crown = [path('M82 52 L78 24 L91 36 L101 16 L111 36 L124 24 L120 52Z', gold, { stroke: '#b98a1f', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }), circle(78, 23, 4, '#e2574c'), circle(101, 15, 4.5, '#e2574c'), circle(124, 23, 4, '#e2574c'), circle(101, 43, 4, '#3f8fc4')];
  const head = [
    line('M101 160 Q94 128 101 92', blue, 27),
    ellipse(101, 78, 28, 28, blue),
    ellipse(89, 77, 11, 10, '#f4f7fb'),
    ellipse(114, 77, 11, 10, '#f4f7fb'),
    ...face,
    ...(mood === 'down' ? [posed('translate(-14 8) rotate(-24 101 52)', ...crown)] : crown),
  ];
  const wing = (side: number, lift: boolean) => {
    const d = lift ? 'M130 150 Q176 140 190 96 Q190 120 200 122 Q186 132 192 144 Q170 176 132 184Z' : 'M128 146 Q170 158 156 208 Q144 188 126 190Z';
    return side > 0 ? path(d, dark) : posed('translate(202 0) scale(-1 1)', path(d, dark));
  };
  const leg = (x: number) => line(`M${x} 202 L${x} 224 M${x - 11} 228 L${x} 220 L${x + 11} 228`, '#c99a5a', 6);
  return [
    group('arm-h', ...fan),
    group('feet', leg(88), leg(116)),
    group('body', ellipse(101, 176, 36, 40, blue), ellipse(101, 186, 22, 26, teal), line('M90 176 q5 7 11 0 q6 7 11 0 M95 190 q6 7 12 0', '#7fd0c0', 3)),
    group('arm-h', wing(-1, mood === 'won')),
    group('head', mood === 'down' ? posed('translate(0 18) rotate(-9 101 140)', ...head) : head.join('')),
    group('arm-v', wing(1, mood !== 'down')),
  ].join('');
}

function hatchling(mood: Mood): string {
  const sage = '#9cc298';
  const dark = '#668f68';
  const belly = '#eae5b8';
  const shell = '#fbf0d4';
  const rim = { stroke: '#d9c496', 'stroke-width': 3, 'stroke-linejoin': 'round' };
  const eye = (x: number) => (mood === 'won' ? happyEye(x, 88, 13) : mood === 'down' ? tiredEye(x, 90, 14, sage) : openEye(x, 88, 15));
  const face = {
    normal: [eye(73), eye(129), line('M54 66 L90 78', INK, 6), line('M148 66 L112 78', INK, 6), ellipse(101, 128, 13, 6, '#d9808c'), line('M86 125 Q101 112 116 125', INK, 4), cheek(56, 112), cheek(146, 112)],
    won: [eye(73), eye(129), path('M78 110 Q101 118 124 110 Q120 140 101 140 Q82 139 78 110Z', '#5a2440'), ellipse(101, 133, 11, 5, '#ff8f8a'), path('M88 113 l5 9 l5 -8Z', '#fff'), cheek(54, 110, true), cheek(148, 110, true)],
    down: [eye(73), eye(129), line('M58 74 L86 66', INK, 4.5), line('M116 66 L144 74', INK, 4.5), line('M88 126 Q101 117 114 126', INK, 3.5), ellipse(62, 112, 5, 8, '#cfe6f2')],
  }[mood];
  const speckles = (list: [number, number, number, string][]) => list.map(([x, y, r, c]) => circle(x, y, r, c)).join('');
  const hat = [
    path('M56 56 Q58 2 108 0 Q152 4 154 52 L140 40 L128 58 L112 40 L96 56 L82 40 L70 60Z', shell, rim),
    speckles([
      [82, 22, 6, '#d98c4a'],
      [118, 16, 4.5, '#7fb0c4'],
      [136, 34, 5, '#d98c4a'],
      [103, 30, 3.5, '#7fb0c4'],
    ]),
  ].join('');
  const head = [
    // Flossenohren.
    path('M52 80 L8 60 L24 86 L6 100 L52 108Z', dark),
    path('M150 80 L194 60 L178 86 L196 100 L150 108Z', dark),
    ellipse(101, 94, 58, 50, sage),
    ellipse(101, 114, 36, 24, '#b3d3ac'),
    circle(92, 105, 3, dark),
    circle(110, 105, 3, dark),
    ...face,
    mood === 'down' ? posed('translate(10 12) rotate(17 101 40)', hat) : mood === 'won' ? posed('translate(0 -4) rotate(-9 101 40)', hat) : hat,
  ];
  const wing = (d: string) => path(d, dark, { stroke: '#4d7252', 'stroke-width': 3, 'stroke-linejoin': 'round' });
  const arm = (d: string, x: number, y: number) => line(d, dark, 21) + line(d, sage, 16, { class: 'bn2-limb' }) + circle(x, y, 11, sage, { stroke: dark, 'stroke-width': 2.5 });
  return [
    group('arm-h', wing(mood === 'won' ? 'M58 148 Q30 96 -2 108 Q12 118 6 132 Q22 130 22 148 Q38 144 52 168Z' : mood === 'down' ? 'M56 154 Q16 162 8 202 Q24 192 28 204 Q38 190 58 188Z' : 'M56 150 Q32 116 4 130 Q16 138 10 152 Q26 148 28 164 Q42 160 56 174Z')),
    group('arm-h', wing(mood === 'won' ? 'M144 148 Q172 96 204 108 Q190 118 196 132 Q180 130 180 148 Q164 144 150 168Z' : mood === 'down' ? 'M146 154 Q186 162 194 202 Q178 192 174 204 Q164 190 144 188Z' : 'M146 150 Q170 116 198 130 Q186 138 192 152 Q176 148 174 164 Q160 160 146 174Z')),
    group('body', ellipse(101, 162, 46, 40, sage), ellipse(101, 164, 30, 30, belly), line('M80 154 Q101 162 122 154', '#cfc88e', 3.5)),
    group('head', mood === 'down' ? posed('translate(0 12) rotate(-6 101 130)', ...head) : head.join('')),
    group(
      'feet',
      path('M36 176 L52 192 L66 174 L82 193 L100 176 L118 194 L134 175 L150 192 L166 176 Q168 228 101 230 Q34 228 36 176Z', shell, rim),
      speckles([
        [58, 206, 7, '#d98c4a'],
        [86, 214, 4.5, '#7fb0c4'],
        [112, 207, 5.5, '#d98c4a'],
        [142, 210, 6, '#7fb0c4'],
        [76, 198, 3.5, '#d98c4a'],
        [146, 196, 3.5, '#d98c4a'],
      ]),
    ),
    group('arm-h', mood === 'won' ? arm('M66 152 Q36 148 32 120', 32, 118) : mood === 'down' ? arm('M70 152 Q56 170 66 184', 68, 186) : arm('M66 150 Q86 180 130 162', 132, 160)),
    group('arm-v', mood === 'won' ? arm('M136 152 Q166 148 170 120', 170, 118) : mood === 'down' ? arm('M132 152 Q146 170 136 184', 134, 186) : arm('M136 154 Q114 190 72 168', 70, 166)),
  ].join('');
}

const FIGURES: Record<FigureId, (mood: Mood) => string> = { bear, mushroom, crow, hedgehog, frog, goat, badger, squirrel, owl, 'yawn-dragon': yawnDragon, fox, hare, beaver, snail, goose, mole, sheep, peacock, hatchling, ...SEA_SANFT, tapir: MATH_SANFT.tapir!, chameleon: MATH_SANFT.chameleon!, pelican: MATH_SANFT.pelican! };

/**
 * Eine Figur als SVG-Text (ViewBox 218 × 246, Boden bei y = 228). Die Stile liegen in
 * `@brett-und-blatt/buehne2d/style.css`; `action` setzt die Klasse der Bewegung.
 */
export function figureSvg(id: FigureId, mood: Mood = 'normal', action: Action = 'idle', style: FigureStyle = 'sanft'): string {
  if (!FIGURE_IDS.includes(id) || !MOODS.includes(mood) || !ACTIONS.includes(action) || !FIGURE_STYLES.includes(style)) throw new Error('Unbekannte Figur, Stimmung, Bewegung oder Stil');
  const own = style === 'sanft' ? undefined : STYLE_FIGURES[style][id];
  const label = `${FIGURE_NAMES[id]}, ${MOOD_NAMES[mood]}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="bn2-fig bn2-fig-${id} bn2-style-${own ? style : 'sanft'} bn2-mood-${mood} bn2-${action}" viewBox="-6 -6 218 246" role="img" aria-label="${label}">` +
    ellipse(101, 228, id === 'yawn-dragon' || id === 'hatchling' ? 100 : 66, 9, '#000', { class: 'bn2-shadow', opacity: 0.18 }) +
    group('rig', (own ?? FIGURES[id])(mood)) +
    '</svg>'
  );
}
