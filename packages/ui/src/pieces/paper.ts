/**
 * Figurensatz „Papier“: Aufkleber-Figuren mit dickem weißem Rand, als SVG gezeichnet.
 *
 * Diese Datei ist die einzige Quelle: `scripts/grafik/papierfiguren.mjs` schreibt daraus die Bilder in die
 * Figuren-Ordner der Spiele, Spiele mit vielen Spielerfarben (Vierer- und Sechser-Schach, Sternhalma, Ludo,
 * Flüsterwald) zeichnen sie zur Laufzeit in der Platzfarbe. Ohne Importe, damit Node sie direkt lesen kann.
 *
 * Der weiße Rand ist in Zeichnungseinheiten angegeben und wächst mit der Figur. Kein `non-scaling-stroke`:
 * Safari rechnet es in einem `<image>` innerhalb eines SVG falsch und malt große weiße Kästen. Ohne Filter,
 * damit auch alte Handys mitkommen.
 */

export const PAPER_INK = '#2b2233';
const INK = PAPER_INK;
const GOLD = '#f0b429';
const LINE = `stroke="${INK}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"`;

/**
 * Verpackt eine Zeichnung als Aufkleber: Schatten, weißer Rand, Zeichnung. `rim` ist die Strichbreite des Rands in
 * Zeichnungseinheiten (die Hälfte steht außen), für volle Bretter wie die Mehrspieler-Schachs schmaler wählen.
 */
export function paperSvg(body: string, width = 100, height = 100, rim = 11): string {
  const box = `-7 -6 ${width + 14} ${height + 10}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${width + 14}" height="${height + 10}">` +
    `<style>.r *,.s *{stroke-width:${rim}px;stroke-linejoin:round;stroke-linecap:round}` +
    `.r *{fill:#fffdf6;stroke:#fffdf6}.s *{fill:${INK};stroke:${INK}}</style>` +
    `<g class="s" opacity=".4" transform="translate(2 3)">${body}</g><g class="r">${body}</g>${body}</svg>`
  );
}

export const paperUri = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg)}`;

export type PaperChessType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';

const CHESS: Record<PaperChessType, (fill: string, eye: string) => string> = {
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

/** Schachfigur mit Sockel in beliebiger Farbe. */
export const paperChess = (type: PaperChessType, fill: string, eye = INK): string =>
  CHESS[type](fill, eye) + `<path ${LINE} fill="${fill}" d="M20 94V84Q20 78 28 78H72Q80 78 80 84V94Z"/>`;

/** Spielkegel mit Gesicht. */
export const paperPawn = (fill: string): string =>
  `<path ${LINE} fill="${fill}" d="M22 92Q22 66 38 52Q26 42 28 28Q32 8 50 8T72 28Q74 42 62 52Q78 66 78 92Q50 100 22 92Z"/>` +
  `<circle fill="${INK}" cx="41" cy="28" r="4.5"/><circle fill="${INK}" cx="59" cy="28" r="4.5"/><path fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" d="M43 39q7 6 14 0"/>`;

/** Dicker Spielstein (Dame, Mühle) mit Seitenkante; `king` mit Krone. */
export const paperStone = (fill: string, shade: string, king = false): string =>
  `<ellipse ${LINE} fill="${shade}" cx="50" cy="57" rx="46" ry="41"/><ellipse ${LINE} fill="${fill}" cx="50" cy="47" rx="46" ry="41"/>` +
  (king ? `<path ${LINE} fill="${GOLD}" d="M26 64 22 30 38 45 50 22 62 45 78 30 74 64Z"/>` : `<ellipse fill="none" stroke="${shade}" stroke-width="5" cx="50" cy="47" rx="29" ry="25"/>`);

/** Flache runde Scheibe mit Zeichen in der Mitte (Reversi, Vier in einer Reihe). */
export const paperDisc = (fill: string, shade: string, mark: 'ring' | 'star' = 'ring'): string =>
  `<circle ${LINE} fill="${fill}" cx="50" cy="50" r="46"/>` +
  (mark === 'ring'
    ? `<circle fill="none" stroke="${shade}" stroke-width="6" cx="50" cy="50" r="28"/>`
    : `<path ${LINE} fill="${shade}" d="M50 20 58 40 80 41 63 55 69 77 50 65 31 77 37 55 20 41 42 40Z"/>`);

/** Runder Stein mit Glanzlicht (Go) bzw. Murmel (Sternhalma). */
export const paperMarble = (fill: string): string =>
  `<circle ${LINE} fill="${fill}" cx="50" cy="50" r="46"/><path fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="8" stroke-linecap="round" d="M24 40Q30 24 46 20"/>`;

export const paperCross = (): string =>
  `<path ${LINE} fill="#d6453d" d="M22 8 50 36 78 8 92 22 64 50 92 78 78 92 50 64 22 92 8 78 36 50 8 22Z"/>`;

export const paperRing = (): string =>
  `<path ${LINE} fill="#3672c9" fill-rule="evenodd" d="M50 6a44 44 0 1 1 0 88a44 44 0 1 1 0-88ZM50 28a22 22 0 1 0 0 44a22 22 0 1 0 0-44Z"/>`;

/** Treffer: rot-gelber Platsch. */
export const paperHit = (): string =>
  `<path ${LINE} fill="#d6453d" d="M50 4 60 30 88 14 74 42 98 52 72 62 84 90 57 74 48 98 38 74 12 88 26 62 2 50 28 40 14 12 40 30Z"/><circle fill="${GOLD}" cx="50" cy="52" r="15"/>`;

/** Fehlschuss: Wasserring. */
export const paperMiss = (): string =>
  `<circle ${LINE} fill="#7fc4ea" cx="50" cy="50" r="34"/><circle fill="none" stroke="#fff" stroke-width="7" cx="50" cy="50" r="17"/>`;

/** Schiff über `length` Felder (je 100 Einheiten), von oben gesehen, Bug rechts. */
export function paperShip(length: number): string {
  const w = length * 100;
  const hull = `<path ${LINE} fill="#9a5f34" d="M6 30Q6 22 16 22H${w - 45}Q${w - 14} 28 ${w - 4} 50Q${w - 14} 72 ${w - 45} 78H16Q6 78 6 70Z"/>`;
  const deck = `<path ${LINE} fill="#e9bd8a" d="M20 36H${w - 48}Q${w - 28} 42 ${w - 22} 50Q${w - 28} 58 ${w - 48} 64H20Z"/>`;
  const sails = Array.from({ length: length - 1 }, (_, i) => {
    const x = 100 * (i + 1);
    return `<path ${LINE} fill="#fffaf0" d="M${x - 8} 14Q${x + 20} 50 ${x - 8} 86Q${x + 6} 50 ${x - 8} 14Z"/><circle fill="${INK}" cx="${x - 8}" cy="50" r="7"/>`;
  }).join('');
  return hull + deck + sails;
}

/** Hase in Spielerfarbe, von vorn. */
export const paperHare = (fill: string): string =>
  `<path ${LINE} fill="${fill}" d="M36 46Q18 8 31 3Q46 4 47 40Z"/><path ${LINE} fill="${fill}" d="M64 46Q82 8 69 3Q54 4 53 40Z"/>` +
  `<path fill="#f4a9b8" d="M36 34Q27 13 33 11Q40 14 41 32ZM64 34Q73 13 67 11Q60 14 59 32Z"/><ellipse ${LINE} fill="${fill}" cx="50" cy="65" rx="36" ry="31"/>` +
  `<circle fill="#fff" cx="37" cy="56" r="7"/><circle fill="#fff" cx="63" cy="56" r="7"/><circle fill="${INK}" cx="38" cy="57" r="4"/><circle fill="${INK}" cx="62" cy="57" r="4"/>` +
  `<ellipse fill="#f4a9b8" cx="50" cy="67" rx="6" ry="4"/>`;

/** Maulwurf im Erdhügel. */
export const paperMole = (): string =>
  `<path ${LINE} fill="#5b4a66" d="M16 84Q12 18 50 14Q88 18 84 84Z"/><circle fill="#fff" cx="36" cy="40" r="6"/><circle fill="#fff" cx="64" cy="40" r="6"/>` +
  `<circle fill="${INK}" cx="37" cy="41" r="3.5"/><circle fill="${INK}" cx="63" cy="41" r="3.5"/><ellipse ${LINE} fill="#f4a9b8" cx="50" cy="55" rx="14" ry="9"/>` +
  `<path ${LINE} fill="#9a5f34" d="M4 92Q8 72 28 74Q38 66 52 72Q66 66 76 76Q94 74 96 92Z"/>` +
  `<ellipse ${LINE} fill="#f4a9b8" cx="23" cy="72" rx="10" ry="7"/><ellipse ${LINE} fill="#f4a9b8" cx="77" cy="72" rx="10" ry="7"/>`;

/** Rübe mit Blättern. */
export const paperTurnip = (): string =>
  `<path ${LINE} fill="#3f9a55" d="M50 40Q22 30 20 6Q42 8 50 34Q50 10 62 2Q76 20 54 36Q68 18 90 20Q82 40 52 42Z"/>` +
  `<path ${LINE} fill="#fbf0d6" d="M18 56Q18 36 50 36T82 56Q80 78 54 88L50 98L46 88Q20 78 18 56Z"/><path ${LINE} fill="#8e5bb5" d="M18 56Q18 36 50 36T82 56Q66 62 50 58Q34 62 18 56Z"/>`;

/** Gummiente in Spielerfarbe, schwimmt nach rechts. */
export const paperDuck = (fill: string): string =>
  `<path ${LINE} fill="${fill}" d="M6 56Q14 48 30 56Q40 54 44 46Q34 36 38 24Q44 8 60 9Q78 12 77 30Q76 40 69 45Q90 52 92 68Q86 92 50 92Q12 90 6 56Z"/>` +
  `<path ${LINE} fill="#f08c2e" d="M75 22Q94 21 97 29Q90 38 73 34Z"/><circle fill="${INK}" cx="61" cy="24" r="5"/><circle fill="#fff" cx="63" cy="22" r="1.8"/>` +
  `<path fill="none" stroke="${INK}" stroke-opacity=".5" stroke-width="4" stroke-linecap="round" d="M32 66Q48 58 66 66Q58 80 44 77"/>`;

/** Die hellen und dunklen Steine aller Brettspiele. */
export const PAPER_SIDES = {
  w: { fill: '#fbf0d6', shade: '#d9b98a', eye: INK },
  b: { fill: '#4b4160', shade: '#8d80ad', eye: '#ffffff' },
} as const;
