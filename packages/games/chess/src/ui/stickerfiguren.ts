/**
 * Figurensatz „Sticker-Bande“: die sechs Schachfiguren als knuffige Aufkleber mit Gesicht, Händchen und Füßen.
 * Die klassische Form bleibt erkennbar, damit man sie auf dem Brett sofort liest. Jedes bewegte Teil ist eine
 * eigene Gruppe (`ch-stk-*`), die Bewegungen stehen in `sticker.css`. Ohne Importe, damit auch Node die Datei
 * lesen kann (`scripts/grafik/stickerschach.mjs` schreibt daraus die Vorschaubilder).
 */
export type StickerType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';

const INK = '#2b2233';
const GOLD = '#f0b429';
const WOOD = '#a8713d';

interface Side {
  body: string;
  accent: string;
  eye: string;
  glint: string;
}

const SIDES: Record<'w' | 'b', Side> = {
  w: { body: '#fbf0d6', accent: '#e5484d', eye: INK, glint: '#ffffff' },
  b: { body: '#544d6e', accent: '#2fb4a8', eye: '#ffffff', glint: INK },
};

const line = (fill: string, width = 3.6) => `fill="${fill}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`;

/** Gesicht: Augen (blinzeln), Bäckchen, Mund. `y` ist die Augenhöhe. */
function face(s: Side, y: number, gap = 9, x = 50): string {
  const eye = (cx: number) => `<ellipse fill="${s.eye}" cx="${cx}" cy="${y}" rx="4" ry="5"/><circle fill="${s.glint}" cx="${cx + 1.3}" cy="${y - 1.8}" r="1.5"/>`;
  return (
    `<g class="ch-stk-eyes">${eye(x - gap)}${eye(x + gap)}</g>` +
    `<circle fill="#ff8a8a" opacity=".65" cx="${x - gap - 6}" cy="${y + 7}" r="3.6"/><circle fill="#ff8a8a" opacity=".65" cx="${x + gap + 6}" cy="${y + 7}" r="3.6"/>` +
    `<path class="ch-stk-mouth" fill="none" stroke="${s.eye}" stroke-width="2.8" stroke-linecap="round" d="M${x - 5} ${y + 8}q5 5 10 0"/>`
  );
}

/** Arm mit Händchen; `side` -1 links, 1 rechts. `prop` sitzt in der Hand. */
function arm(s: Side, side: -1 | 1, x: number, y: number, prop = ''): string {
  const hx = x + side * 11;
  const hy = y + 6;
  return (
    `<g class="ch-stk-arm ch-stk-arm-${side < 0 ? 'l' : 'r'}" style="transform-origin:${x}px ${y}px">` +
    `<path fill="none" stroke="${INK}" stroke-width="8.5" stroke-linecap="round" d="M${x} ${y}Q${x + side * 8} ${y - 1} ${hx} ${hy}"/>` +
    `<path fill="none" stroke="${s.body}" stroke-width="3.6" stroke-linecap="round" d="M${x} ${y}Q${x + side * 8} ${y - 1} ${hx} ${hy}"/>` +
    `${prop}<circle ${line(s.body, 3)} cx="${hx}" cy="${hy}" r="5"/></g>`
  );
}

const feet = (s: Side) =>
  `<ellipse class="ch-stk-foot ch-stk-foot-l" ${line(s.accent)} cx="38" cy="92" rx="11" ry="6"/>` +
  `<ellipse class="ch-stk-foot ch-stk-foot-r" ${line(s.accent)} cx="62" cy="92" rx="11" ry="6"/>`;

const FIGURES: Record<StickerType, (s: Side) => string> = {
  // Bauer: Knirps mit Helmchen und Holzschwert.
  p: (s) =>
    arm(s, -1, 36, 66) +
    `<path ${line(s.body)} d="M30 89Q30 70 40 62Q28 55 28 43Q30 24 50 24T72 43Q72 55 60 62Q70 70 70 89Q50 96 30 89Z"/>` +
    `<path ${line(s.accent)} d="M28 40Q30 20 50 20T72 40Q50 33 28 40Z"/><circle ${line(GOLD, 3)} cx="50" cy="19" r="4.5"/>` +
    face(s, 45) +
    arm(s, 1, 64, 66, `<g transform="rotate(20 75 72)"><path ${line(WOOD, 3)} d="M72 72V44l3-7 3 7V72Z"/><path ${line(GOLD, 3)} d="M67 68h16v5H67Z"/></g>`),
  // Springer: Pferdchen mit flatternder Mähne.
  n: (s) =>
    arm(s, -1, 38, 70) +
    `<path ${line(s.accent)} d="M58 12Q82 16 84 36Q88 50 76 62L66 40Z"/>` +
    `<path ${line(s.body)} d="M32 89Q28 72 44 60Q32 64 24 62Q12 58 17 46Q24 32 38 24L42 8l12 12Q76 26 74 52Q72 68 72 89Q52 96 32 89Z"/>` +
    `<circle fill="${INK}" opacity=".7" cx="23" cy="50" r="2.4"/>` +
    face(s, 38, 8, 46) +
    arm(s, 1, 66, 70),
  // Läufer: Herold mit Spitzhut und Sternenstab.
  b: (s) =>
    arm(s, -1, 36, 68) +
    `<path ${line(s.body)} d="M32 89Q34 74 37 66Q24 54 30 40Q38 26 50 14Q62 26 70 40Q76 54 63 66Q66 74 68 89Q50 96 32 89Z"/>` +
    `<circle ${line(GOLD, 3)} cx="50" cy="11" r="5.5"/><path fill="none" stroke="${s.accent}" stroke-width="6" stroke-linecap="round" d="M60 25 49 39"/>` +
    `<path ${line(s.accent)} d="M35 66h30l-3 9H38Z"/>` +
    face(s, 48) +
    arm(s, 1, 64, 68, `<path fill="none" stroke="${WOOD}" stroke-width="5" stroke-linecap="round" d="M75 80V42"/><path class="ch-stk-magic" ${line(GOLD, 2.6)} d="M75 26l4 9 10 1-8 6 3 10-9-6-9 6 3-10-8-6 10-1Z"/>`),
  // Turm: kleiner Wachturm mit Zinnen und Schild.
  r: (s) =>
    arm(s, -1, 30, 62, `<path ${line(s.accent)} d="M11 58h16v12q-2 9-8 12-6-3-8-12Z"/><path fill="none" stroke="${GOLD}" stroke-width="3" d="M19 62v15M13 67h12"/>`) +
    `<path ${line(s.body)} d="M27 89 30 42H23V16h13v10h8V16h12v10h8V16h13v26h-7l3 47Q50 96 27 89Z"/>` +
    `<path fill="none" stroke="${INK}" stroke-width="2.4" opacity=".45" d="M31 74h12M57 80h12M55 36h14M31 36h9"/>` +
    face(s, 53, 10) +
    arm(s, 1, 70, 64),
  // Dame: Königin mit Krone und Zauberstab.
  q: (s) =>
    arm(s, -1, 36, 68) +
    `<path ${line(s.accent)} d="M26 90Q34 68 40 60h20q6 8 14 30Q50 98 26 90Z"/>` +
    `<path ${line(s.body)} d="M32 48Q32 30 50 30T68 48Q68 66 50 66T32 48Z"/>` +
    `<path ${line(GOLD)} d="M33 35 24 10l15 10 11-16 11 16 15-10-9 25Q50 27 33 35Z"/>` +
    `<circle fill="${s.accent}" cx="50" cy="25" r="3.4"/>` +
    face(s, 46, 8) +
    arm(s, 1, 63, 68, `<path fill="none" stroke="${GOLD}" stroke-width="4" stroke-linecap="round" d="M75 76 85 42"/><circle class="ch-stk-magic" ${line('#ff9ec8', 2.6)} cx="86" cy="39" r="6"/>`),
  // König: rundlich, mit Krone samt Kreuz, Umhang, Bart und Zepter.
  k: (s) =>
    `<path class="ch-stk-cape" ${line(s.accent)} d="M30 56Q16 74 18 90Q50 100 82 90Q84 74 70 56Z"/>` +
    arm(s, -1, 33, 66) +
    `<path ${line(s.body)} d="M32 88Q28 66 36 58Q28 34 50 30T64 58Q72 66 68 88Q50 94 32 88Z"/>` +
    `<path ${line(GOLD)} d="M31 34 28 18l12 7 6-9h8l6 9 12-7-3 16Q50 28 31 34Z"/>` +
    `<path ${line(GOLD, 3)} d="M46.5 3h7v5h5v6h-5v5h-7v-5h-5V8h5Z"/>` +
    face(s, 43, 8) +
    `<path ${line('#ffffff', 3)} d="M36 59q4 3 8 0 6 5 12 0 4 3 8 0-2 16-14 19-12-3-14-19Z"/>` +
    arm(s, 1, 66, 66, `<path fill="none" stroke="${GOLD}" stroke-width="5" stroke-linecap="round" d="M77 82V46"/><circle class="ch-stk-magic" ${line(GOLD, 3)} cx="77" cy="40" r="6.5"/>`),
};

/**
 * Eine Figur als SVG: Schatten am Boden, weißer Aufkleber-Rand (zweite, gleich bewegte Lage) und die Zeichnung.
 */
export function stickerChessSvg(type: StickerType, white: boolean): string {
  const s = SIDES[white ? 'w' : 'b'];
  const figure = `${feet(s)}<g class="ch-stk-body">${FIGURES[type](s)}</g>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -6 108 110" width="108" height="110">` +
    `<style>.ch-stk-rim *{fill:#fffdf6!important;stroke:#fffdf6!important;stroke-width:10px!important;stroke-linejoin:round;stroke-linecap:round;opacity:1!important}</style>` +
    `<ellipse class="ch-stk-shadow" fill="#1c1208" opacity=".28" cx="50" cy="96" rx="30" ry="6"/>` +
    `<g class="ch-stk-rim">${figure}</g><g class="ch-stk-art">${figure}</g></svg>`
  );
}
