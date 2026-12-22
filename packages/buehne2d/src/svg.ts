/**
 * Figuren im Papiertheater-Stil als SVG aus Grundformen. Jedes Gelenk ist eine eigene Gruppe
 * (`bn2-arm-v`, `bn2-arm-h`, `bn2-head`, `bn2-body`), bewegt per CSS (`buehne2d.css`).
 * Alle Werte stehen fest im Code; von außen kommen nur die geprüften Kennungen.
 */
import { ACTIONS, FIGURE_IDS, FIGURE_NAMES, MOODS, MOOD_NAMES, type Action, type FigureId, type Mood } from './types';

const INK = '#2b2233';

type Attrs = Record<string, string | number>;
const el = (tag: string, attrs: Attrs) =>
  `<${tag} ${Object.entries(attrs)
    .map(([key, value]) => `${key}="${value}"`)
    .join(' ')}/>`;
const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string, extra: Attrs = {}) => el('ellipse', { cx, cy, rx, ry, fill, ...extra });
const circle = (cx: number, cy: number, r: number, fill: string, extra: Attrs = {}) => el('circle', { cx, cy, r, fill, ...extra });
const rect = (x: number, y: number, width: number, height: number, rx: number, fill: string, extra: Attrs = {}) => el('rect', { x, y, width, height, rx, fill, ...extra });
const path = (d: string, fill: string, extra: Attrs = {}) => el('path', { d, fill, ...extra });
const line = (d: string, color: string, width: number, extra: Attrs = {}) =>
  el('path', { d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'bn2-line', ...extra });
const group = (joint: string, ...content: string[]) => `<g class="bn2-${joint}">${content.join('')}</g>`;
/** Feste Haltung innerhalb eines Gelenks; die CSS-Bewegung sitzt außen und überschreibt sie nicht. */
const posed = (transform: string, ...content: string[]) => `<g transform="${transform}">${content.join('')}</g>`;

const openEye = (x: number, y: number, r: number) => group('eye', circle(x, y, r, '#fff'), circle(x + 1.4, y + 0.6, r * 0.62, INK), circle(x + 3, y - 1.6, r * 0.22, '#fff'));
/** Lachend geschlossenes Auge. */
const happyEye = (x: number, y: number, r: number) => group('eye', line(`M${x - r} ${y + 2} Q${x} ${y - r - 3} ${x + r} ${y + 2}`, INK, 4.5));
/** Halb geschlossenes, müdes Auge; das Lid hat die Farbe des Fells. */
const tiredEye = (x: number, y: number, r: number, lid: string) =>
  group('eye', openEye(x, y, r), path(`M${x - r - 1} ${y + 0.5} A${r + 1} ${r + 1} 0 0 1 ${x + r + 1} ${y + 0.5}Z`, lid), line(`M${x - r - 1} ${y + 0.5} L${x + r + 1} ${y + 0.5}`, INK, 2.5));
const eyes = (mood: Mood, left: [number, number], right: [number, number], r: number, lid: string) =>
  [left, right].map(([x, y]) => (mood === 'won' ? happyEye(x, y, r) : mood === 'down' ? tiredEye(x, y, r, lid) : openEye(x, y, r))).join('');

const cheek = (x: number, y: number, big = false) => ellipse(x, y, big ? 9 : 7, big ? 6 : 4.5, '#ff8f8a', { opacity: big ? 0.85 : 0.6 });
const feet = (color: string, y = 222) => group('feet', ellipse(80, y, 17, 9, color), ellipse(122, y, 17, 9, color));
const armPath = (x: number, y: number, x2: number, y2: number, color: string, paw: string) =>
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

const FIGURES: Record<FigureId, (mood: Mood) => string> = { bear, mushroom, crow };

/**
 * Eine Figur als SVG-Text (ViewBox 218 × 246, Boden bei y = 228). Die Stile liegen in
 * `@brett-und-blatt/buehne2d/style.css`; `action` setzt die Klasse der Bewegung.
 */
export function figureSvg(id: FigureId, mood: Mood = 'normal', action: Action = 'idle'): string {
  if (!FIGURE_IDS.includes(id) || !MOODS.includes(mood) || !ACTIONS.includes(action)) throw new Error('Unbekannte Figur, Stimmung oder Bewegung');
  const label = `${FIGURE_NAMES[id]}, ${MOOD_NAMES[mood]}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="bn2-fig bn2-fig-${id} bn2-mood-${mood} bn2-${action}" viewBox="-6 -6 218 246" role="img" aria-label="${label}">` +
    ellipse(101, 228, 66, 9, '#000', { class: 'bn2-shadow', opacity: 0.18 }) +
    group('rig', FIGURES[id](mood)) +
    '</svg>'
  );
}
