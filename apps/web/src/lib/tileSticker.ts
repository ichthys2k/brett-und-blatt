/*
 * Aussehen „Sticker“, Etappe 3: je Spiel ein Aufkleber für die Kachel, dazu die Zeichen der Reiter. Alles aus
 * Bausteinen gezeichnet (Karten, Würfel, Steine, die Papierfiguren der Spiele), keine Bilddateien.
 */
import { baseGameId } from '@brett-und-blatt/engine';
import { paperChess, paperDuck, paperHare, paperMarble, paperMole, paperPawn, paperSvg, paperTurnip, paperUri } from '@brett-und-blatt/ui';

const INK = '#2b2233';
const RED = '#d6453d';
const BLUE = '#3672c9';
const GREEN = '#3f9a55';
const GOLD = '#f0b429';
const CREAM = '#fbf0d6';
const DARK = '#4b4160';
const WOOD = '#9a5f34';
const PINK = '#f4a9b8';
const VIOLET = '#8e5bb5';
const SKY = '#7fc4ea';
const L = `stroke="${INK}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"`;

/** Verschiebt und verkleinert einen Baustein (Zeichnung 100 × 100) auf den Platz `x`, `y`. */
const at = (body: string, x: number, y: number, scale: number, turn = 0): string =>
  `<g transform="translate(${x} ${y}) rotate(${turn} ${50 * scale} ${50 * scale}) scale(${scale})">${body}</g>`;

const path = (d: string, fill: string): string => `<path ${L} fill="${fill}" d="${d}"/>`;
const circle = (x: number, y: number, r: number, fill: string): string => `<circle ${L} fill="${fill}" cx="${x}" cy="${y}" r="${r}"/>`;
const rect = (x: number, y: number, w: number, h: number, fill: string, r = 8): string => `<rect ${L} fill="${fill}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const dot = (x: number, y: number, r: number, fill = INK): string => `<circle fill="${fill}" cx="${x}" cy="${y}" r="${r}"/>`;
const line = (d: string, color = INK, width = 6): string => `<path fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const text = (value: string, x: number, y: number, size: number, fill = INK): string =>
  `<text x="${x}" y="${y}" font-family="system-ui,sans-serif" font-size="${size}" font-weight="800" text-anchor="middle" fill="${fill}">${value}</text>`;

type Suit = 'heart' | 'diamond' | 'spade' | 'club';
const SUIT: Record<Suit, string> = {
  heart: `<path fill="${RED}" d="M50 78C10 50 18 22 36 24Q46 25 50 36Q54 25 64 24C82 22 90 50 50 78Z"/>`,
  diamond: `<path fill="${RED}" d="M50 20 76 50 50 80 24 50Z"/>`,
  spade: `<path fill="${INK}" d="M50 18C90 48 80 72 62 68Q56 67 53 62L60 82H40L47 62Q44 67 38 68C20 72 10 48 50 18Z"/>`,
  club: `<circle fill="${INK}" cx="50" cy="34" r="15"/><circle fill="${INK}" cx="33" cy="58" r="15"/><circle fill="${INK}" cx="67" cy="58" r="15"/><path fill="${INK}" d="M46 54H54L60 82H40Z"/>`,
};

/** Spielkarte mit Farbe oder Zeichen in der Mitte. */
const card = (face: string, fill = '#fffaf0'): string => rect(20, 4, 60, 92, fill, 9) + face;
const suit = (s: Suit): string => at(SUIT[s], 25, 25, 0.5);
/** Zwei Karten als Fächer. */
const fan = (back: string, front: string): string => at(back, -4, 8, 0.9, -14) + at(front, 18, 6, 0.9, 10);

const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[50, 50]],
  2: [[30, 30], [70, 70]],
  3: [[30, 30], [50, 50], [70, 70]],
  4: [[30, 30], [70, 30], [30, 70], [70, 70]],
  5: [[30, 30], [70, 30], [50, 50], [30, 70], [70, 70]],
  6: [[30, 26], [70, 26], [30, 50], [70, 50], [30, 74], [70, 74]],
};
const die = (n: number, fill = CREAM, pip = INK): string => rect(10, 10, 80, 80, fill, 18) + PIPS[n]!.map(([x, y]) => dot(x, y, 8, pip)).join('');
const dice = (a: number, b: number, fillA = CREAM, fillB = RED): string => at(die(a, fillA), -2, 2, 0.66, -10) + at(die(b, fillB, fillB === CREAM ? INK : '#fff'), 34, 32, 0.66, 12);

const stone = (fill: string): string => paperMarble(fill);
/** Quadratisches Plättchen mit Zeichen. */
const tile = (value: string, fill = CREAM, color = INK, size = 52): string => rect(12, 12, 76, 76, fill, 14) + text(value, 50, 50 + size * 0.35, size, color);
const two = (a: string, b: string): string => at(a, -2, 0, 0.64, -8) + at(b, 36, 36, 0.64, 8);
const bubble = (value: string, fill: string, color = '#fff'): string => path('M10 14Q10 6 20 6H80Q90 6 90 14V62Q90 72 80 72H52L30 94 34 72H20Q10 72 10 62Z', fill) + text(value, 50, 56, 50, color);
const crown = path('M12 80 6 26 30 46 50 14 70 46 94 26 88 80Z', GOLD) + dot(50, 62, 7, RED) + dot(28, 64, 5, BLUE) + dot(72, 64, 5, BLUE);
const star = (fill = GOLD): string => path('M50 4 63 36 97 39 71 61 80 94 50 76 20 94 29 61 3 39 37 36Z', fill);
const bell = path('M50 8Q76 12 76 46Q76 64 90 74H10Q24 64 24 46Q24 12 50 8Z', GOLD) + circle(50, 85, 10, GOLD) + circle(50, 8, 6, GOLD);
const target = circle(50, 50, 46, '#fffaf0') + circle(50, 50, 30, RED) + circle(50, 50, 13, '#fffaf0') + line('M50 50 86 14', INK) + path('M76 8 92 8 92 24Z', BLUE);
const castle = (fill: string): string => path('M14 94V26H28V38H38V20H62V38H72V26H86V94Z', fill) + path('M40 94V70Q40 58 50 58T60 70V94Z', WOOD) + line('M50 20V4') + path('M50 4H72L66 11 72 18H50Z', RED);
const ladder = line('M30 94 38 6M70 94 62 6', WOOD, 10) + line('M34 76H66M36 56H64M37 36H63M38 17H62', WOOD, 8);
const tree = path('M42 94V68H58V94Z', WOOD) + path('M50 4Q80 8 76 32Q96 44 82 62Q74 74 50 70Q26 74 18 62Q4 44 24 32Q20 8 50 4Z', GREEN);
const face = (fill: string, ears: string): string =>
  ears + path('M14 52Q14 22 50 22T86 52Q86 92 50 92T14 52Z', fill) + dot(36, 50, 6) + dot(64, 50, 6) + path('M42 66H58L50 75Z', PINK) + line('M50 75V80', INK, 4);
const cat = face(DARK, path('M18 42 14 6 42 26ZM82 42 86 6 58 26Z', DARK)) + dot(36, 49, 3, GOLD) + dot(64, 49, 3, GOLD);
const wolf = face('#9a96a6', path('M18 44 16 2 46 26ZM82 44 84 2 54 26Z', '#9a96a6')) + path('M28 66 50 94 72 66Z', '#fffaf0') + dot(50, 70, 7);
const dragon =
  path('M30 24 22 4 44 18ZM68 24 80 4 56 18Z', GOLD) + path('M18 44Q18 14 50 14T82 44Q92 58 82 74Q70 94 50 94T18 74Q8 58 18 44Z', GREEN) + dot(36, 42, 7) + dot(64, 42, 7) + dot(42, 72, 4) + dot(58, 72, 4) + line('M32 82Q50 90 68 82', INK, 4);
const book = (fill: string): string => path('M50 20Q32 8 8 14V84Q32 78 50 90Q68 78 92 84V14Q68 8 50 20Z', fill) + path('M50 24Q34 14 14 19V76Q34 72 50 82Q66 72 86 76V19Q66 14 50 24Z', '#fffaf0') + line('M50 24V82', INK, 4);
const bag = (mark: string): string => path('M36 26Q12 46 14 70Q16 94 50 94T86 70Q88 46 64 26L74 8Q62 14 50 8Q38 14 26 8Z', '#c99a5b') + line('M36 26H64') + text(mark, 50, 74, 38);
const clock = circle(50, 54, 40, '#fffaf0') + line('M50 54V30M50 54 68 62') + path('M40 4H60V14H40Z', RED);
const hourglass = path('M20 6H80V16Q78 36 58 50Q78 64 80 84V94H20V84Q22 64 42 50Q22 36 20 16Z', SKY) + path('M32 84Q36 68 50 64Q64 68 68 84Z', GOLD) + path('M34 24H66L50 40Z', GOLD);
const magnifier = line('M62 62 90 90', WOOD, 14) + circle(42, 42, 34, SKY) + line('M26 36Q30 24 42 22', '#fff', 7);
const bolt = path('M60 2 20 56H44L36 98 82 40H56Z', GOLD);
const wheel = circle(50, 50, 44, '#fffaf0') + path('M50 50V6A44 44 0 0 1 88 28Z', RED) + path('M50 50 88 72A44 44 0 0 1 50 94Z', BLUE) + path('M50 50 12 72A44 44 0 0 1 12 28Z', GREEN) + path('M50 50 88 28A44 44 0 0 1 88 72Z', GOLD) + circle(50, 50, 9, CREAM);
const mask = path('M8 22Q30 10 50 24Q70 10 92 22Q94 66 72 72Q60 74 50 60Q40 74 28 72Q6 66 8 22Z', VIOLET) + path('M22 36Q32 28 42 40Q30 48 22 36ZM58 40Q68 28 78 36Q70 48 58 40Z', '#fffaf0');
const plane = path('M6 52Q10 40 30 42L44 14H58L52 42H74L86 26H96L90 52Q88 62 76 62H52L56 88H44L28 62Q6 64 6 52Z', RED) + dot(24, 51, 5, '#fff');
const wall = ([[2, 68], [35, 68], [68, 68], [18, 40], [52, 40], [35, 12]] as const).map(([x, y]) => rect(x, y, 30, 24, RED, 5)).join('');
const chain = `<g fill="none" stroke="${INK}" stroke-width="20"><ellipse cx="34" cy="50" rx="24" ry="17"/><ellipse cx="66" cy="50" rx="24" ry="17"/></g><g fill="none" stroke="${GOLD}" stroke-width="10"><ellipse cx="34" cy="50" rx="24" ry="17"/><ellipse cx="66" cy="50" rx="24" ry="17"/></g>`;
const basket = line('M26 46Q28 8 50 8T74 46', WOOD, 8) + circle(34, 42, 14, RED) + circle(60, 40, 14, GREEN) + path('M8 46H92L80 92H20Z', '#c99a5b') + line('M16 62H84M20 76H80', WOOD, 5);
const bowl = circle(32, 40, 17, GREEN) + circle(64, 34, 16, GREEN) + circle(50, 46, 14, RED) + tileLetter('A', 56, 8) + path('M8 50H92Q88 92 50 92T8 50Z', SKY);
function tileLetter(value: string, x: number, y: number): string {
  return rect(x, y, 30, 30, CREAM, 6) + text(value, x + 15, y + 23, 24);
}
const vinyl = circle(50, 50, 46, DARK) + circle(50, 50, 18, RED) + dot(50, 50, 4, '#fff') + line('M22 36Q28 24 40 18', '#8d80ad', 5);
const runner = circle(60, 16, 12, '#e9bd8a') + line('M54 32 42 58 60 72 56 94M42 58 28 76 10 76M52 38 74 50 90 42M50 36 30 34 22 48', BLUE, 11);
const hand = path('M28 94Q14 70 14 56Q20 48 30 62V20Q36 10 42 20V46V12Q50 2 56 12V46V16Q64 8 70 18V48V30Q78 22 84 32V68Q84 94 56 94Z', '#e9bd8a');
const ball = (value: string, fill: string): string => circle(50, 50, 44, fill) + circle(50, 50, 24, '#fffaf0') + text(value, 50, 62, 32);
const hole = path('M6 76Q14 40 50 40T94 76Q72 92 50 92T6 76Z', WOOD) + `<ellipse fill="${INK}" cx="50" cy="66" rx="24" ry="14"/>`;
const domino = rect(24, 2, 52, 96, CREAM, 10) + line('M30 50H70', INK, 5) + [[38, 16], [62, 34], [50, 25]].map(([x, y]) => dot(x!, y!, 6)).join('') + [[38, 64], [62, 64], [38, 84], [62, 84]].map(([x, y]) => dot(x!, y!, 6)).join('');
const grid = (cells: string): string => line('M37 8V92M63 8V92M8 37H92M8 63H92', INK, 6) + cells;
const cross = (x: number, y: number): string => line(`M${x - 9} ${y - 9} ${x + 9} ${y + 9}M${x + 9} ${y - 9} ${x - 9} ${y + 9}`, RED, 9);
const ring = (x: number, y: number): string => `<circle fill="none" stroke="${BLUE}" stroke-width="8" cx="${x}" cy="${y}" r="10"/>`;

/** Zeichnung je Spiel; `tests` prüft, dass jedes Spiel eine hat. */
const GAMES: Record<string, () => string> = {
  battleship: () => path('M10 62H90L76 88H24Z', WOOD) + line('M50 62V10') + path('M54 12Q86 30 84 52H54Z', '#fffaf0') + path('M46 18Q22 36 20 52H46Z', RED) + line('M4 94Q16 86 28 94T52 94T76 94T96 94', BLUE, 7),
  'bible-quiz': () => book(VIOLET) + at(star(), 62, 0, 0.34),
  bingo: () => at(ball('7', RED), 0, 0, 0.66) + at(ball('42', BLUE), 34, 34, 0.66),
  binokel: () => fan(card(suit('diamond')), card(suit('spade'))),
  'black-peter': () => cat,
  'button-quiz': () => path('M8 86V66Q8 58 18 58H82Q92 58 92 66V86Z', DARK) + path('M22 58Q22 24 50 24T78 58Z', RED) + line('M34 46Q38 36 48 34', '#fff', 6),
  'category-sprint': () => at(tile('A'), 0, 0, 0.8, -8) + line('M44 92 88 40', GOLD, 14) + path('M38 98 42 84 52 92Z', INK),
  checkers: () => at(crown, 4, 0, 0.62) + path('M10 74a40 17 0 0 0 80 0V62H10Z', '#8d80ad') + `<ellipse ${L} fill="${DARK}" cx="50" cy="62" rx="40" ry="17"/>`,
  chess: () => paperChess('n', CREAM),
  'chinese-checkers': () => at(stone(RED), 27, 0, 0.46) + at(stone(BLUE), 2, 46, 0.46) + at(stone(GREEN), 52, 46, 0.46),
  'color-and-shape': () => at(circle(50, 50, 44, RED), 0, 0, 0.5) + at(rect(10, 10, 80, 80, BLUE, 6), 50, 0, 0.5) + at(path('M50 6 94 90H6Z', GREEN), 0, 50, 0.5) + at(star(), 50, 50, 0.5),
  'color-sorter': () => path('M14 70Q2 34 6 22Q30 24 40 50Q36 20 50 4Q64 20 60 50Q70 24 94 22Q98 34 86 70Z', VIOLET) + circle(7, 20, 7, GOLD) + circle(50, 6, 7, GOLD) + circle(93, 20, 7, GOLD) + rect(14, 68, 72, 20, RED),
  'describe-duel': () => bubble('!', RED),
  dominoes: () => at(domino, 0, 0, 1, 14),
  doppelkopf: () => fan(card(suit('club')), card(suit('club'))),
  drachenspiel: () => dragon,
  'dragon-egg': () => path('M50 4Q84 30 84 60Q84 94 50 94T16 60Q16 30 50 4Z', GREEN) + line('M24 50 38 62 50 48 62 62 76 50', GOLD, 7),
  'dragon-towers': () => castle(RED),
  'duck-rally': () => paperDuck(GOLD),
  'einer-gegen-alle': () => target,
  elevens: () => fan(card(suit('heart')), card(text('11', 50, 64, 38))),
  'table-match': () => rect(10, 58, 80, 14, WOOD, 6) + path('M22 72 16 94M78 72 84 94', 'none') + circle(30, 32, 13, RED) + circle(70, 32, 13, BLUE) + at(die(3), 36, 30, 0.28),
  estimate: () => path('M6 74A44 44 0 0 1 94 74Z', '#fffaf0') + line('M20 62 28 66M50 36V46M80 62 72 66') + line('M50 74 68 46', RED, 8) + circle(50, 74, 9, GOLD),
  'factor-grid': () => two(tile('6', SKY), tile('×', GOLD)),
  'four-in-a-row': () => rect(6, 14, 88, 76, BLUE, 12) + [[28, 38, RED], [50, 38, '#fffaf0'], [72, 38, '#fffaf0'], [28, 66, GOLD], [50, 66, RED], [72, 66, GOLD]].map(([x, y, f]) => circle(x as number, y as number, 10, f as string)).join(''),
  'four-player-chess': () => at(paperChess('p', RED), 0, 0, 0.56) + at(paperChess('p', BLUE), 44, 0, 0.56) + at(paperChess('p', GREEN), 0, 44, 0.56) + at(paperChess('p', GOLD), 44, 44, 0.56),
  'fruit-bell': () => bell + circle(80, 78, 15, RED) + line('M80 62 86 52', GREEN, 6),
  go: () => at(stone(DARK), 0, 0, 0.62) + at(stone(CREAM), 38, 36, 0.62),
  gomoku: () => at(stone(CREAM), 0, 60, 0.36) + at(stone(DARK), 16, 48, 0.36) + at(stone(DARK), 32, 32, 0.36) + at(stone(DARK), 48, 16, 0.36) + at(stone(DARK), 64, 0, 0.36),
  'five-wins': () => [0, 1, 2, 3, 4].map((i) => at(tile(''), i * 16, 64 - i * 16, 0.36)).join(''),
  grafschaft: () => at(tree, 46, 14, 0.56) + at(castle('#e9bd8a'), 0, 24, 0.7),
  'grosser-preis': () => bag('€'),
  hangman: () => line('M14 94H60M26 94V8H68V24', WOOD, 9) + at(tile('?'), 40, 22, 0.56),
  kniffel: () => dice(5, 6),
  'knowledge-wheel': () => wheel,
  ligretto: () => fan(card(text('3', 50, 66, 46, '#fff'), RED), card(text('7', 50, 66, 46, '#fff'), BLUE)) + at(bolt, 60, 40, 0.5),
  'low-flight': () => plane,
  ludo: () => at(paperPawn(RED), 0, 6, 0.7) + at(die(4), 46, 44, 0.54, 12),
  maexle: () => dice(2, 1),
  majority: () => at(hand, 4, 6, 0.9),
  'market-stalls': () => path('M8 40 18 10H82L92 40Z', RED) + line('M36 12 32 38M64 12 68 38', '#fffaf0', 9) + line('M16 42V92M84 42V92', WOOD, 8) + rect(12, 62, 76, 16, '#c99a5b', 4) + circle(32, 56, 8, GREEN) + circle(50, 56, 8, GOLD) + circle(68, 56, 8, RED),
  marketplace: () => basket,
  'mau-mau': () => fan(card(suit('heart')), card(suit('spade'))),
  mill: () => line('M14 14H86V86H14ZM32 32H68V68H32ZM50 14V32M50 68V86M14 50H32M68 50H86', INK, 6) + at(stone(CREAM), 0, 0, 0.28) + at(stone(DARK), 72, 72, 0.28) + at(stone(DARK), 36, 0, 0.28),
  'mole-tunnels': () => paperMole(),
  'monastery-garden': () => path('M24 62H76L68 96H32Z', '#c97b48') + line('M50 62V30', GREEN, 8) + path('M50 44Q18 44 14 16Q46 12 50 44ZM50 34Q54 4 86 6Q84 36 50 34Z', GREEN),
  mutscheltag: () => path('M50 2 59 30 84 16 70 41 98 50 70 59 84 84 59 70 50 98 41 70 16 84 30 59 2 50 30 41 16 16 41 30Z', '#e2a85a') + circle(50, 50, 18, '#f3c981'),
  'number-wall': () => wall,
  pairs: () => fan(card(at(star(), 30, 30, 0.4)), card(at(star(), 30, 30, 0.4))),
  poker: () => at(card(suit('spade')), -10, 0, 0.72, -18) + at(card(suit('heart')), 38, 0, 0.72, 18) + at(ball('', RED), 26, 48, 0.5),
  president: () => at(crown, 14, 0, 0.72) + at(card(suit('spade')), 22, 40, 0.58),
  quartett: () => at(card(''), -8, 6, 0.8, -20) + at(card(''), 8, 2, 0.8, -6) + at(card(''), 24, 4, 0.8, 8) + at(card(text('4', 50, 66, 46)), 40, 12, 0.8, 22),
  'record-year': () => vinyl,
  reversi: () => at(stone(DARK), 0, 0, 0.52) + at(stone(CREAM), 48, 0, 0.52) + at(stone(CREAM), 0, 48, 0.52) + at(stone(DARK), 48, 48, 0.52),
  schafkopf: () => fan(card(suit('heart')), card(text('A', 50, 66, 46))),
  scrabble: () => at(tile('A'), 0, 4, 0.56, -10) + at(tile('B'), 44, 8, 0.56, 8) + at(tile('C'), 22, 44, 0.56, -4),
  'six-player-chess': () => path('M50 4 90 27V73L50 96 10 73V27Z', SKY) + at(paperChess('q', CREAM), 18, 16, 0.64),
  skat: () => at(card(suit('club')), -12, 6, 0.8, -16) + at(card(suit('spade')), 10, 2, 0.8) + at(card(suit('heart')), 32, 6, 0.8, 16),
  solitaire: () => at(card(suit('diamond')), -2, -2, 0.7) + at(card(suit('spade')), 14, 14, 0.7) + at(card(suit('heart')), 30, 30, 0.7),
  speed: () => at(card(suit('heart')), 26, 4, 0.9, 12) + line('M4 34H30M10 54H34M4 74H30', BLUE, 8),
  'symbol-match': () => magnifier + at(star(), 26, 26, 0.32),
  tafelrunde: () => path('M50 4 90 18V50Q88 80 50 96Q12 80 10 50V18Z', BLUE) + at(crown, 22, 24, 0.56),
  'target-number': () => target.replace(RED, GREEN) + at(tile('9', GOLD), 0, 56, 0.44),
  'team-relay': () => runner,
  'ten-stages': () => ladder + at(tile('10', GOLD, INK, 44), 48, 50, 0.52),
  'tic-tac-toe': () => grid(cross(22, 22) + ring(50, 50) + cross(78, 78)),
  'tinker-workshop': () => at(tile('⚙', SKY, INK, 56), -2, -2, 0.7) + line('M14 84H86M72 70 88 84 72 98', WOOD, 9),
  timeline: () => hourglass,
  'tower-climb': () => at(rect(14, 10, 72, 80, '#c99a5b'), 0, 40, 0.6) + at(castle(SKY), 36, 0, 0.64),
  'treasure-ladder': () => at(ladder, -12, 0, 1) + at(bag('★'), 46, 46, 0.56),
  'turnip-patch': () => paperTurnip(),
  'ultimate-tic-tac-toe': () => grid(at(grid(''), 39, 39, 0.22) + cross(22, 22) + ring(78, 78) + cross(78, 22)),
  uno: () => fan(card(text('1', 50, 66, 46, '#fff'), GREEN), card(text('!', 50, 68, 52, '#fff'), RED)),
  'whisper-wood': () => tree + dot(40, 40, 5) + dot(60, 40, 5) + line('M42 54Q50 60 58 54'),
  'who-am-i': () => mask,
  'who-has': () => chain,
  'wolves-sheep': () => wolf,
  'word-salad': () => bowl,
};

/** Zeichen der Reiter und der Wege auf der Startseite. */
const NAV: Record<string, () => string> = {
  start: () => path('M16 46H84V92H16Z', CREAM) + path('M6 50 50 10 94 50Z', RED) + path('M40 92V66H60V92Z', WOOD) + rect(64, 58, 14, 14, SKY, 2),
  play: () => die(5),
  learn: () => rect(10, 18, 22, 74, RED, 4) + rect(34, 8, 22, 84, BLUE, 4) + at(rect(0, 0, 22, 76, GREEN, 4), 62, 16, 1, -8),
  together: () => at(paperPawn(RED), -2, 12, 0.66) + at(paperPawn(BLUE), 36, 22, 0.7),
  me: () => paperHare(CREAM),
};

const cache = new Map<string, string>();

function uri(key: string, draw: () => string): string {
  let url = cache.get(key);
  if (!url) {
    url = paperUri(paperSvg(draw()));
    cache.set(key, url);
  }
  return url;
}

/** Aufkleber eines Spiels (auch seiner Quiz-Fassung); `undefined`, wenn es noch keinen gibt. */
export function tileStickerUrl(gameId: string): string | undefined {
  const id = baseGameId(gameId);
  const draw = GAMES[id];
  return draw && uri(id, draw);
}

/** Aufkleber für Reiter und die Wege auf der Startseite. */
export function navStickerUrl(tab: string): string | undefined {
  const draw = NAV[tab];
  return draw && uri(`nav:${tab}`, draw);
}
