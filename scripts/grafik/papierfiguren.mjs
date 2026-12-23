// Zeichnet den Figurensatz „Papier“ (Aufkleber-Stil) als SVG in die Figuren-Ordner von Schach, Dame und Ludo.
// Aufruf: node scripts/grafik/papierfiguren.mjs
// Der weiße Rand ist in Bildschirm-Pixeln angegeben (`non-scaling-stroke`): Er wächst nicht mit der Figur mit
// und ist deshalb bei kleinen Figuren im Verhältnis am breitesten. Ohne Filter, damit auch alte Handys mitkommen.
import { mkdirSync, writeFileSync } from 'node:fs';

const INK = '#2b2233';
const GOLD = '#f0b429';
const LINE = `stroke="${INK}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"`;

const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-7 -6 114 110" width="114" height="110">` +
  `<style>.r *,.s *{vector-effect:non-scaling-stroke;stroke-width:7px;stroke-linejoin:round;stroke-linecap:round}` +
  `.r *{fill:#fffdf6;stroke:#fffdf6}.s *{fill:${INK};stroke:${INK}}@media (max-width:24px){.r *,.s *{stroke-width:3.5px}}</style>` +
  `<g class="s" opacity=".4" transform="translate(2 3)">${body}</g><g class="r">${body}</g>${body}</svg>\n`;

const base = (fill) => `<path ${LINE} fill="${fill}" d="M20 94V84Q20 78 28 78H72Q80 78 80 84V94Z"/>`;
const chess = {
  k: (f) =>
    `<path ${LINE} fill="${f}" d="M45 4h10v9h9v10h-9v10H45V23h-9V13h9Z"/><path ${LINE} fill="${f}" d="M32 78 26 42Q50 26 74 42L68 78Z"/><path stroke="${GOLD}" stroke-width="6" d="M31 58H69"/>`,
  q: (f) =>
    `<path ${LINE} fill="${f}" d="M30 78 18 24 36 46 50 14 64 46 82 24 70 78Z"/>` +
    [[18, 21], [50, 11], [82, 21]].map(([x, y]) => `<circle ${LINE} fill="${GOLD}" cx="${x}" cy="${y}" r="6"/>`).join(''),
  r: (f) => `<path ${LINE} fill="${f}" d="M30 78 33 42H25V16H38V26H44V16H56V26H62V16H75V42H67L70 78Z"/>`,
  b: (f) =>
    `<path ${LINE} fill="${f}" d="M34 78Q40 62 34 54Q22 36 50 14Q78 36 66 54Q60 62 66 78Z"/><circle ${LINE} fill="${GOLD}" cx="50" cy="11" r="6"/><path stroke="${GOLD}" stroke-width="6" stroke-linecap="round" d="M58 28 46 46"/>`,
  n: (f, eye) =>
    `<path ${LINE} fill="${f}" d="M32 78Q32 62 50 48Q40 52 30 58Q14 58 18 46L40 26 44 10 54 20Q80 28 76 58Q74 70 70 78Z"/><circle fill="${eye}" cx="46" cy="33" r="4.5"/>`,
  p: (f) => `<path ${LINE} fill="${f}" d="M32 78Q36 62 43 52Q32 46 33 36Q36 22 50 22T67 36Q68 46 57 52Q64 62 68 78Z"/>`,
};

const SIDES = { w: { fill: '#fbf0d6', shade: '#d9b98a', eye: INK }, b: { fill: '#4b4160', shade: '#8d80ad', eye: '#ffffff' } };

const stone = ({ fill, shade }, king) =>
  `<ellipse ${LINE} fill="${shade}" cx="50" cy="57" rx="46" ry="41"/><ellipse ${LINE} fill="${fill}" cx="50" cy="47" rx="46" ry="41"/>` +
  (king ? `<path ${LINE} fill="${GOLD}" d="M26 64 22 30 38 45 50 22 62 45 78 30 74 64Z"/>` : `<ellipse fill="none" stroke="${shade}" stroke-width="5" cx="50" cy="47" rx="29" ry="25"/>`);

// Der Ludo-Kegel wird im Spiel in der Spielerfarbe gezeichnet; diese Datei ist nur die Vorschau in der Auswahl.
const pawn =
  `<path ${LINE} fill="#d6453d" d="M22 92Q22 66 38 52Q26 42 28 28Q32 8 50 8T72 28Q74 42 62 52Q78 66 78 92Q50 100 22 92Z"/>` +
  `<circle fill="${INK}" cx="41" cy="28" r="4.2"/><circle fill="${INK}" cx="59" cy="28" r="4.2"/><path fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" d="M43 39q7 6 14 0"/><circle fill="#fff" cx="50" cy="72" r="8"/>`;

const out = (game, name, body) => {
  const dir = new URL(`../../packages/games/${game}/src/ui/figuren/`, import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(`paper-${name}.svg`, dir), svg(body));
};

for (const [side, c] of Object.entries(SIDES)) {
  for (const [type, draw] of Object.entries(chess)) out('chess', `${type}-${side}`, draw(c.fill, c.eye) + base(c.fill));
  out('checkers', `man-${side}`, stone(c, false));
  out('checkers', `king-${side}`, stone(c, true));
}
out('ludo', 'pawn-n', pawn);
