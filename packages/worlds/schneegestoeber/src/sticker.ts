import { ITEM_TYPES, type ItemType } from './items';

/*
 * Die Funde als Aufkleber (Cornelius 25.12.2026): je Gegenstand eine selbst gezeichnete Figur aus wenigen Flächen, mit Tuschekontur
 * und weißem Stanzrand wie bei der 2D-Spielfigur. Aus denselben Daten entstehen das Bildblatt der drehenden Funde in 3D
 * (`ui/Funde.tsx`) und das Zeichen in Leiste und Beutel (`hud.ts`). Ohne Schrift, damit die Rückseite gespiegelt stimmt.
 */

export type StickerId = ItemType | 'cap';
export const STICKER_IDS: readonly StickerId[] = [...ITEM_TYPES, 'cap'];

/** Kantenlänge des Zeichenfelds; der Rand liegt darin. */
export const STICKER_BOX = 100;
export const STICKER_INK = '#2b2233';
/** Linienbreiten im Zeichenfeld, von unten nach oben: weißer Stanzrand, Tuschekontur um alles, Innenlinien. */
export const STICKER_LINES = { rim: 15, contour: 6, inner: 2 } as const;

/** Eine Fläche (`fill`) oder ein dicker Strich (`width`, etwa Henkel und Seil) in der Farbe `paint`. */
export interface StickerShape {
  d: string;
  paint: string;
  width?: number;
}

const fill = (d: string, paint: string): StickerShape => ({ d, paint });
const line = (d: string, paint: string, width: number): StickerShape => ({ d, paint, width });
const circle = (x: number, y: number, r: number): string => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const oval = (x: number, y: number, rx: number, ry: number): string => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;

const WOOD = '#a86a32';
const SNOW = '#f4f9ff';
const CUP = 'M24 40H70V68Q70 84 56 84H38Q24 84 24 68Z';

export const STICKER_SHAPES: Readonly<Record<StickerId, readonly StickerShape[]>> = {
  // Astgabel mit rotem Gummiband.
  sling: [
    line('M50 86V58M50 58Q26 50 26 18M50 58Q74 50 74 18', WOOD, 13),
    line('M26 20Q50 56 74 20', '#e0444a', 6),
    fill(oval(50, 39, 10, 7), '#5b3a1e'),
  ],
  // Fäustling, der einen Schneeball hält.
  arm: [
    fill('M30 88V68Q18 60 20 46Q24 38 32 46L34 50V38Q36 28 52 28Q70 28 72 44V68L68 88Z', '#d8432f'),
    fill('M28 76H71V90H28Z', '#f4f1ea'),
    fill(circle(56, 27, 17), SNOW),
  ],
  // Roter Ballon an einer Astgabel.
  balloon: [
    line('M50 90V76M50 76L36 62M50 76L64 62', WOOD, 9),
    fill(oval(50, 36, 25, 28), '#e05590'),
    fill('M44 62L50 68L56 62Z', '#e05590'),
    fill(oval(40, 25, 6, 9), '#ffd3e6'),
  ],
  // Kantiger Eisball.
  ice: [
    fill('M50 10L80 26L88 58L68 86H34L12 60L20 26Z', '#8fdcf7'),
    fill('M50 10L62 40L88 58L80 26Z', '#c8f1ff'),
    fill('M12 60L40 56L34 86Z', '#4fb4dc'),
    fill('M40 56L62 40L68 86H34Z', '#6fcbec'),
  ],
  // Brauner Matschball mit Spritzern.
  slush: [
    fill('M24 52Q18 30 40 28Q52 14 66 28Q88 30 80 52Q90 74 68 76Q58 92 42 80Q18 82 24 52Z', '#8b6b4a'),
    fill(circle(40, 46, 7), '#5f4630'),
    fill(circle(62, 62, 9), '#6d5138'),
    fill(circle(84, 82, 7), '#8b6b4a'),
    fill(circle(16, 22, 6), '#8b6b4a'),
  ],
  // Stäubender Pulverschnee: drei Bällchen mit Funkeln.
  powder: [
    fill(circle(34, 62, 20), SNOW),
    fill(circle(66, 66, 17), '#dbe9fa'),
    fill(circle(56, 38, 19), SNOW),
    fill('M20 12L24 24L36 28L24 32L20 44L16 32L4 28L16 24Z', '#ffd54a'),
    fill('M82 30L85 39L94 42L85 45L82 54L79 45L70 42L79 39Z', '#ffd54a'),
  ],
  // Tasse Kakao mit Sahne und Dampf.
  cocoa: [
    line('M70 50Q88 50 86 62Q84 72 68 72', '#d8432f', 8),
    fill(CUP, '#d8432f'),
    fill('M26 40Q28 28 40 32Q46 20 56 30Q68 28 68 40Z', '#f7e7cf'),
    line('M36 24Q30 18 36 10M58 22Q52 16 58 8', '#b9a79c', 5),
    fill(circle(47, 62, 9), '#7b4a2e'),
  ],
  // Suppenschüssel mit Löffel.
  soup: [
    line('M62 46L86 14', '#aeb9c4', 9),
    fill('M12 46H88Q86 80 62 84H38Q14 80 12 46Z', '#2f66c4'),
    fill(oval(50, 46, 38, 10), '#f0a030'),
    fill(circle(38, 45, 4), '#3f8f4f'),
    fill(circle(54, 48, 4), '#e0444a'),
    fill('M36 84H64L60 92H40Z', '#244f9b'),
  ],
  // Wärmflasche mit Herz.
  bottle: [
    fill('M40 8H60V22H40Z', '#8f2a20'),
    fill('M30 30Q42 26 42 18H58Q58 26 70 30Q80 34 78 46V80Q76 92 64 92H36Q24 92 22 80V46Q20 34 30 30Z', '#d8432f'),
    fill('M50 74Q30 60 36 50Q44 44 50 53Q56 44 64 50Q70 60 50 74Z', '#ffd3d0'),
  ],
  // Gestreifter Schal.
  scarf: [
    fill('M16 26Q50 8 84 26Q90 40 80 46Q50 30 20 46Q10 40 16 26Z', '#3f9d55'),
    fill('M54 38L76 40L82 86H60Z', '#3f9d55'),
    fill('M57 56L79 57L80 68L58 68Z', '#f2c14e'),
    line('M63 86V94M71 86V94M79 86V94', '#f2c14e', 4),
  ],
  // Blaue Bommelmütze.
  beanie: [
    fill('M18 70Q16 28 50 26Q84 28 82 70Z', '#2f7fd4'),
    fill('M14 66H86V86H14Z', '#f4f1ea'),
    fill(circle(50, 20, 13), '#f4f1ea'),
    line('M34 68V84M50 68V84M66 68V84', '#2f7fd4', 4),
  ],
  // Lila Winterjacke.
  jacket: [
    fill('M34 14H66L90 34L94 74L80 76L74 48V90H26V48L20 76L6 74L10 34Z', '#8e44ad'),
    fill('M38 14L50 30L62 14Z', '#f4f1ea'),
    line('M50 30V88', '#f2c14e', 4),
    line('M32 68H42M58 68H68', '#5b2a72', 5),
  ],
  // Sprungfeder mit Pfeil nach oben.
  spring: [
    line('M28 88H72M28 88L72 76L28 66L72 56L32 46', '#f2b01e', 9),
    fill('M24 38H76V48H24Z', '#d8432f'),
    fill('M50 4L68 24H58V32H42V24H32Z', '#3f9d55'),
  ],
  // Zwei Schneeschuhe.
  snowshoes: [
    fill(oval(31, 50, 19, 41), '#c9874a'),
    fill(oval(69, 50, 19, 41), '#c9874a'),
    fill(oval(31, 50, 11, 31), '#f7e7cf'),
    fill(oval(69, 50, 11, 31), '#f7e7cf'),
    line('M20 40H42M20 60H42M58 40H80M58 60H80', '#5b3a1e', 5),
  ],
  // Gleitschirm mit Leinen und Sitz.
  glider: [
    line('M12 40L50 82M36 40L50 82M64 40L50 82M88 40L50 82', '#5b5266', 3),
    fill('M6 42Q10 10 50 10Q90 10 94 42Q84 32 72 40Q62 30 50 40Q38 30 28 40Q16 32 6 42Z', '#16a085'),
    fill('M34 13Q50 7 66 13L62 34Q56 34 50 40Q44 34 38 34Z', '#f2c14e'),
    fill(circle(50, 84, 9), '#d8432f'),
  ],
  // Aufgespannter Regenschirm.
  umbrella: [
    line('M50 50V80Q50 92 40 90Q34 88 34 80', '#7b4a2e', 7),
    fill('M8 50Q12 12 50 12Q88 12 92 50Q82 40 71 50Q60 40 50 50Q40 40 29 50Q18 40 8 50Z', '#e74c3c'),
    fill('M50 12Q70 18 71 50Q60 40 50 50Q40 40 29 50Q30 18 50 12Z', '#f4f1ea'),
    line('M50 12V5', '#7b4a2e', 5),
  ],
  // Mauer aus Schneeblöcken mit Zinnen.
  wallkit: [
    fill('M10 40H30V26H44V40H56V26H70V40H90V86H10Z', '#dcebf7'),
    line('M10 55H90M10 71H90M36 40V55M64 40V55M24 55V71M50 55V71M76 55V71M36 71V86M64 71V86', '#8ea9c4', 3),
  ],
  // Goldenes Glöckchen.
  bell: [
    fill(circle(50, 16, 9), '#d4a017'),
    fill('M24 70Q28 62 28 48Q30 22 50 22Q70 22 72 48Q72 62 76 70L86 76V80H14V76Z', '#f2c14e'),
    fill(circle(50, 86, 9), '#a86a32'),
    line('M38 44Q40 34 48 32', '#fff1bf', 6),
  ],
  // Rote Zipfelmütze (liegt, wo jemand eingeschneit wurde).
  cap: [
    fill('M16 72Q20 30 54 20Q86 12 90 46L80 50Q76 34 66 36Q80 52 82 72Z', '#d8432f'),
    fill('M10 68H88V86H10Z', '#f4f1ea'),
    fill(circle(85, 54, 11), '#f4f1ea'),
  ],
};

/** Zeichnet in Schichten: erst der Stanzrand, dann die Kontur um alles, dann die Flächen mit Innenlinien. */
export function stickerLayers(id: StickerId): { d: string; fill: string; stroke: string; width: number }[] {
  const shapes = STICKER_SHAPES[id];
  const around = (paint: string, extra: number) => shapes.map((s) => ({ d: s.d, fill: s.width ? 'none' : paint, stroke: paint, width: (s.width ?? 0) + extra }));
  return [
    ...around('#ffffff', STICKER_LINES.rim),
    ...around(STICKER_INK, STICKER_LINES.contour),
    ...shapes.flatMap((s) =>
      s.width
        ? [{ d: s.d, fill: 'none', stroke: s.paint, width: s.width }]
        : [{ d: s.d, fill: s.paint, stroke: STICKER_INK, width: STICKER_LINES.inner }],
    ),
  ];
}

/** Der Aufkleber als SVG-Adresse für Leiste und Beutel. */
export function stickerUrl(id: StickerId): string {
  const paths = stickerLayers(id)
    .map((l) => `<path d="${l.d}" fill="${l.fill}" stroke="${l.stroke}" stroke-width="${l.width}" stroke-linejoin="round" stroke-linecap="round"/>`)
    .join('');
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STICKER_BOX} ${STICKER_BOX}">${paths}</svg>`)}`;
}
