/*
 * Bildzonen-Tafeln für Musik (#2006, Lernart „Bild-Hotspot“): Oktavlagen auf der Klaviatur, Sitzordnung im Orchester und Teile von Instrumenten.
 * Selbst gezeichnete Schemata ohne Schrift. Die klingende Figur `klaviatur(…)` liegt in `music/figures.ts`. Zonenlisten und Aufruf:
 * `docs/spiele/werkzeuge-schemata.md`.
 */
import { blob, boardOf, box, core, EDGE, INK, line, oval, paint, pipes, poly, rim, ringPart, TONE, tube, zone, type Pt } from './zoneBoardsDraw';
import { at, person, straight } from './zoneBoardsParts';
import type { ZoneBoard } from './zoneBoards';

const WOOD = '#c98a4b';
const WOOD_DARK = '#8a5a33';
const BLACK = '#33373e';
const BRASS = '#e0b64a';
const SILVER = '#c3cad2';
const STRING = '#f4f1e6';

// ---------------------------------------------------------------- Oktavlagen auf der Klaviatur (7 Zonen)

function octaves(): ZoneBoard {
  const [x0, w, top, h] = [10, 7.6, 52, 74];
  // 52 weiße Tasten: Subkontra-A und -H, sieben volle Oktaven ab C, zuletzt das fünfgestrichene c
  const key = (i: number): number => x0 + i * w;
  const octave = (n: number): ReturnType<typeof box> => box(key(2 + 7 * n), top, 7 * w, h);
  const tint = ['#f7f3e8', '#d9e4ee'];
  const body =
    Array.from({ length: 52 }, (_, i) => paint(box(key(i), top, w, h), i < 2 || i === 51 ? '#c9ccd0' : tint[Math.floor((i - 2) / 7) % 2]!, 1)).join('') +
    Array.from({ length: 51 }, (_, i) => (i < 2 ? i === 0 : [0, 1, 3, 4, 5].includes((i - 2) % 7)) ? paint(box(key(i + 1) - 2.3, top, 4.6, h * 0.6), BLACK, 0.8) : '').join('') +
    Array.from({ length: 8 }, (_, n) => straight([[key(2 + 7 * n), top], [key(2 + 7 * n), top + h]], 2.6)).join('') +
    // Rahmen und Orientierung: das eingestrichene c trägt einen Punkt
    paint(box(x0 - 4, top - 8, 52 * w + 8, 8), WOOD_DARK, 2) + paint(oval(key(23) + w / 2, top + h - 9, 2.9), '#e8590c', 1);
  return boardOf('Oktavlagen auf der Klaviatur', 416, 180, body, Array.from({ length: 7 }, (_, n) => {
    const x = key(2 + 7 * n) + 3.5 * w;
    return zone(octave(n), n % 2 ? [x, 22] : [x, 157], [x, n % 2 ? top + 54 : top + 60]);
  }));
}

// ---------------------------------------------------------------- Sitzordnung im Sinfonieorchester (9 Zonen)

function orchestra(): ZoneBoard {
  const [cx, cy] = [180, 262];
  const part = (r1: number, r2: number, a: number, b: number): ReturnType<typeof ringPart> => ringPart(cx, cy, r1, r2, a, b);
  const on = (r: number, deg: number): Pt => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const first = part(50, 152, 184, 218);
  const second = part(50, 122, 220, 262);
  const viola = part(50, 122, 264, 306);
  const cello = part(50, 122, 308, 348);
  const bass = part(126, 172, 316, 348);
  const wood = part(126, 168, 226, 312);
  const brass = part(172, 208, 232, 308);
  const drums = part(212, 246, 240, 300);
  const spread = (r: number, a: number, b: number, n: number, f: (x: number, y: number) => string): string => Array.from({ length: n }, (_, i) => f(...(on(r, a + ((b - a) * (i + 0.5)) / n) as [number, number]))).join('');
  const fiddle = (s: number, color: string) => (x: number, y: number): string => paint(blob(...at(x, y, s)([[0, -7], [5, -5], [3.4, 0], [6, 5], [0, 9], [-6, 5], [-3.4, 0], [-5, -5]])), color, 1.1) + straight(at(x, y, s)([[0, 1], [0, -16]]), 2.2 * s);
  const pipe = (x: number, y: number): string => straight([[x - 5, y + 7], [x + 5, y - 7]], 5) + straight([[x - 5, y + 7], [x + 5, y - 7]], 2.4, WOOD) + [-3, 0, 3].map((d) => paint(oval(x + d, y - d * 1.4, 0.9), INK, 0)).join('');
  const horn = (x: number, y: number): string => straight([[x - 9, y], [x + 4, y]], 5) + straight([[x - 9, y], [x + 4, y]], 2.4, BRASS) + paint(poly([x + 3, y - 1.6], [x + 10, y - 7], [x + 10, y + 7], [x + 3, y + 1.6]), BRASS, 1.2);
  const drum = (x: number, y: number): string => paint(poly([x - 9, y - 4], [x + 9, y - 4], [x + 7, y + 7], [x - 7, y + 7]), TONE.redDeep, 1.3) + paint(oval(x, y - 4, 9, 3.6), TONE.white, 1.3);
  const body =
    paint(first, '#efc9a0', 1.8) + paint(second, '#f3deb0', 1.8) + paint(viola, '#d8d3a2', 1.8) + paint(cello, '#cfae92', 1.8) + paint(bass, '#b89c8c', 1.8) + paint(wood, '#bcd6b4', 1.8) + paint(brass, '#f0dc94', 1.8) + paint(drums, '#cfc6df', 1.8) +
    spread(70, 184, 218, 2, fiddle(0.72, WOOD)) + spread(100, 184, 218, 3, fiddle(0.72, WOOD)) + spread(132, 184, 218, 4, fiddle(0.72, WOOD)) +
    spread(70, 220, 262, 2, fiddle(0.72, WOOD)) + spread(102, 220, 262, 4, fiddle(0.72, WOOD)) +
    spread(70, 264, 306, 2, fiddle(0.88, WOOD_DARK)) + spread(102, 264, 306, 3, fiddle(0.88, WOOD_DARK)) +
    spread(72, 308, 348, 2, fiddle(1.05, WOOD)) + spread(103, 308, 348, 3, fiddle(1.05, WOOD)) +
    spread(149, 316, 348, 3, fiddle(1.4, WOOD_DARK)) + spread(147, 226, 312, 9, pipe) + spread(190, 232, 308, 8, horn) + spread(229, 240, 300, 6, drum) +
    paint(box(162, 246, 36, 20), WOOD_DARK, 1.8) + person(180, 260, 0.95, BLACK) + straight([[187, 242], [198, 228]], 1.8, EDGE);
  const board = boardOf('Sitzordnung im Orchester', 360, 290, body, [
    zone(first, [22, 158], on(120, 200)),
    zone(second, on(88, 241)),
    zone(viola, on(88, 285)),
    zone(cello, [292, 272], on(90, 343)),
    zone(bass, [340, 160], on(160, 332)),
    zone(wood, [54, 96], on(140, 229)),
    zone(brass, [318, 74], on(196, 304)),
    zone(drums, [270, 24], on(236, 293)),
    zone(blob([172, 262], [172, 246], [174, 230], [180, 226], [186, 230], [188, 246], [188, 262]), [128, 272], [178, 248]),
  ]);
  return { ...board, ask: { what: 'Welcher Platz ist markiert?', where: (l) => `Wo ist dieser Platz: ${l}?` } };
}

// ---------------------------------------------------------------- Gitarre (9 Zonen), Kopf links

function guitar(): ZoneBoard {
  const y0 = 112;
  const trunk = blob([246, 72], [268, 56], [296, 58], [318, 70], [342, 54], [374, 46], [402, 62], [412, 92], [413, y0], [412, 132], [402, 162], [374, 178], [342, 170], [318, 154], [296, 166], [268, 168], [246, 152], [238, 132], [236, y0], [238, 92]);
  const board = poly([84, y0 - 12], [274, y0 - 15], [274, y0 + 15], [84, y0 + 12]);
  const head = poly([80, y0 - 12], [70, y0 - 18], [24, y0 - 21], [18, y0], [24, y0 + 21], [70, y0 + 18], [80, y0 + 12]);
  const fret = (i: number): number => 84 + (346 - 84) * (1 - 2 ** (-i / 12));
  const half = (x: number): number => 12 + ((x - 84) / 190) * 3;
  const strings = [-5, -3, -1, 1, 3, 5];
  const pegX = [34, 48, 62];
  const peg = (x: number, side: 1 | -1): string => straight([[x, y0 + side * 18], [x, y0 + side * 27]], 4) + paint(oval(x, y0 + side * 31, 5.4, 4.4), TONE.white, 1.5);
  const body =
    pegX.map((x) => peg(x, -1) + peg(x, 1)).join('') +
    paint(trunk, WOOD, 2.4) + paint(oval(292, y0, 25), WOOD_DARK, 1.4) + paint(oval(292, y0, 20), BLACK, 1.6) +
    paint(head, WOOD_DARK, 2.2) + paint(board, '#5d4334', 2.2) + Array.from({ length: 13 }, (_, i) => fret(i + 1)).filter((x) => x < 270).map((x) => straight([[x, y0 - half(x) + 1], [x, y0 + half(x) - 1]], 2, SILVER)).join('') +
    [3, 5, 7, 9].map((i) => paint(oval((fret(i) + fret(i - 1)) / 2, y0, 2), STRING, 0)).join('') +
    paint(box(342, y0 - 27, 13, 54), WOOD_DARK, 2) + strings.map((d) => line([[pegX[Math.floor((5 - Math.abs(d)) / 2)]!, y0 + d * 2.3], [83, y0 + d * 1.75], [348, y0 + d * 3]], 1.4, STRING)).join('') + pegX.flatMap((x, i) => [-1, 1].map((s) => paint(oval(x, y0 + s * (5 - 2 * (i === 0 ? 0 : i)) * 2.3, 2), SILVER, 0.8))).join('') +
    paint(box(79, y0 - 13, 5, 26), TONE.white, 1.5);
  return boardOf('Gitarre', 420, 224, body, [
    zone(head, [26, 34], [26, 104]),
    zone(oval(62, y0 + 30, 8, 8), [50, 196], [62, y0 + 32]),
    zone(poly([78, y0 - 15], [85, y0 - 15], [85, y0 + 15], [78, y0 + 15]), [90, 34], [81.5, y0 - 10]),
    zone(board, [164, 34], [(fret(7) + fret(8)) / 2, y0 - 10]),
    zone(poly([fret(4) - 2.6, y0 - 14], [fret(4) + 2.6, y0 - 14], [fret(4) + 2.6, y0 + 14], [fret(4) - 2.6, y0 + 14]), [126, 196], [fret(4), y0 + 9]),
    zone(poly([312, y0 - 16], [341, y0 - 17], [341, y0 + 17], [312, y0 + 16]), [306, 30], [326, y0 - 2]),
    zone(oval(292, y0, 20), [222, 196], [290, y0 + 13]),
    zone(poly([341, y0 - 28], [356, y0 - 28], [356, y0 + 28], [341, y0 + 28]), [310, 202], [349, y0 + 22]),
    zone(trunk, [392, 24], [384, 74]),
  ]);
}

// ---------------------------------------------------------------- Geige mit Bogen (9 Zonen), Schnecke links

function violin(): ZoneBoard {
  const y0 = 92;
  const trunk = blob([196, 80], [204, 62], [226, 52], [248, 50], [262, 51], [272, 57], [286, 59], [298, 56], [308, 46], [334, 42], [366, 44], [388, 62], [396, y0], [388, 122], [366, 140], [334, 142], [308, 138], [298, 128], [286, 125], [272, 127], [262, 133], [248, 134], [226, 132], [204, 122], [196, 104]);
  const scroll = blob([44, y0 - 7], [36, y0 - 14], [24, y0 - 13], [16, y0 - 3], [18, y0 + 9], [28, y0 + 14], [40, y0 + 10], [48, y0 + 6]);
  const box_ = poly([44, y0 - 7], [86, y0 - 9], [86, y0 + 9], [44, y0 + 7]);
  const fingerboard = poly([86, y0 - 7], [244, y0 - 12], [244, y0 + 12], [86, y0 + 7]);
  const bridge = poly([288, y0 - 17], [295, y0 - 17], [295, y0 + 17], [288, y0 + 17]);
  const tail = poly([318, y0 - 13], [376, y0 - 6], [376, y0 + 6], [318, y0 + 13]);
  const rest = blob([362, 110], [380, 106], [398, 104], [404, 118], [396, 136], [378, 144], [360, 138], [354, 122]);
  const hole = (s: 1 | -1): Pt[] => [[268, y0 + s * 21], [274, y0 + s * 26], [288, y0 + s * 23], [302, y0 + s * 21], [308, y0 + s * 27]];
  const pegs = [[54, -1], [62, 1], [70, -1], [78, 1]] as const;
  const bow: Pt[] = [[42, 188], [130, 194], [230, 194], [346, 184]];
  const bowMask = poly([36, 180], [48, 180], [130, 188], [230, 188], [334, 178], [360, 176], [362, 204], [334, 208], [42, 206], [36, 200]);
  const body =
    paint(trunk, WOOD, 2.4) +
    pegs.map(([x, s]) => straight([[x, y0], [x, y0 + s * 17]], 5) + straight([[x, y0], [x, y0 + s * 17]], 2.4, BLACK) + paint(oval(x, y0 + s * 21, 4, 5.4), BLACK, 1.5)).join('') +
    paint(box_, WOOD_DARK, 2) + paint(scroll, WOOD_DARK, 2) + line([[42, y0 + 2], [34, y0 + 8], [24, y0 + 5], [23, y0 - 4], [31, y0 - 7], [35, y0 - 1], [30, y0 + 2]], 2) +
    paint(poly([84, y0 - 8], [200, y0 - 11], [200, y0 + 11], [84, y0 + 8]), WOOD_DARK, 1.8) + paint(fingerboard, BLACK, 1.8) + paint(tail, BLACK, 1.8) + straight([[376, y0], [396, y0]], 3) + paint(oval(397, y0, 3), BLACK, 1) +
    ([1, -1] as const).map((s) => line(hole(s), 4.4) + paint(oval(...(hole(s)[0] as [number, number]), 3.2), INK, 0) + paint(oval(...(hole(s)[4] as [number, number]), 3.2), INK, 0)).join('') +
    paint(bridge, '#ecd6a8', 1.7) + [-1.5, -0.5, 0.5, 1.5].map((d, i) => line([[54 + i * 8, y0 + d * 3], [87, y0 + d * 3], [291, y0 + d * 8], [324, y0 + d * 5]], 1.5, STRING)).join('') +
    paint(rest, BLACK, 1.9) + line([[366, 124], [378, 118], [392, 120]], 1.4, SILVER) +
    // Bogen: Stange, Haare, Frosch
    straight([[44, 200], [336, 200]], 4.4) + straight([[44, 200], [336, 200]], 2, STRING) + rim(bow, 3) + core(bow, 3, WOOD_DARK) + paint(poly([36, 184], [46, 185], [50, 202], [42, 203]), WOOD_DARK, 1.4) + paint(poly([326, 186], [350, 184], [350, 204], [330, 204]), BLACK, 1.5) + paint(oval(354, 184, 4.5, 3.5), SILVER, 1.3);
  return boardOf('Geige', 420, 232, body, [
    zone(scroll, [22, 40], [24, y0 - 9]),
    zone(oval(62, y0 + 21, 6, 8), [44, 152], [62, y0 + 23]),
    zone(fingerboard, [142, 34], [150, y0 - 6]),
    zone(tube(hole(1), 11, 11, 2), [250, 166], [284, y0 + 24]),
    zone(bridge, [292, 24], [291.5, y0 - 15]),
    zone(tail, [396, 28], [358, y0 - 4]),
    zone(rest, [396, 172], [388, 134]),
    zone(trunk, [202, 24], [224, 66]),
    zone(bowMask, [150, 154], [170, 197]),
  ]);
}

// ---------------------------------------------------------------- Trompete (6 Zonen), Mundstück links

function trumpet(): ZoneBoard {
  const lead: Pt[] = [[44, 62], [150, 62], [278, 62]];
  const slide: Pt[] = [[272, 62], [298, 63], [310, 76], [312, 90], [310, 104], [298, 117], [272, 118]];
  const lower: Pt[] = [[278, 118], [240, 118], [222, 118]];
  const bellTube: Pt[] = [[168, 118], [120, 118], [96, 116], [82, 104], [80, 92], [86, 82], [104, 78], [200, 78], [316, 78]];
  const bell = poly([306, 73.5], [334, 71], [354, 64], [370, 50], [380, 34], [386, 34], [386, 122], [380, 122], [370, 106], [354, 92], [334, 85], [306, 82.5]);
  const mouth = poly([14, 52], [20, 52], [26, 58], [46, 59.5], [46, 64.5], [26, 66], [20, 72], [14, 72]);
  const valves = [172, 194, 216];
  const body =
    pipes([{ pts: lead, w: 8 }, { pts: lower, w: 8 }], BRASS) + pipes([{ pts: slide, w: 9 }], SILVER) +
    [268, 276].map((x) => paint(box(x - 2, 56, 5, 12), BRASS, 1.4) + paint(box(x - 2, 112, 5, 12), BRASS, 1.4)).join('') +
    line([[300, 122], [310, 130], [322, 128]], 5.5) + line([[300, 122], [310, 130], [322, 128]], 2.6, TONE.redDeep) + paint(oval(300, 121, 4), TONE.redDeep, 1.4) +
    pipes([{ pts: bellTube, w: 8.5 }], BRASS) + paint(bell, BRASS, 2.2) + core([[298, 78], [312, 78]], 8.5, BRASS) + line([[380, 36], [376, 78], [380, 120]], 1.6, '#8f6d1c') +
    valves.map((x) => straight([[x, 40], [x, 26]], 5) + straight([[x, 40], [x, 26]], 2.4, SILVER) + paint(poly([x - 8, 21], [x + 8, 21], [x + 8, 26], [x - 8, 26]), TONE.white, 1.5) + paint(box(x - 9, 40, 18, 104), BRASS, 2) + straight([[x - 9, 50], [x + 9, 50]], 1.6) + straight([[x - 9, 134], [x + 9, 134]], 1.6) + line([[x - 4, 56], [x - 4, 128]], 2, '#f6e3a4')).join('') +
    paint(mouth, SILVER, 1.9) + paint(box(44, 56.5, 8, 11), BRASS, 1.4);
  return boardOf('Trompete', 400, 190, body, [
    zone(mouth, [24, 110], [28, 63]),
    zone(tube([[54, 62], [160, 62]], 11, 11, 2), [104, 26], [108, 62]),
    zone(poly([162, 19], [226, 19], [226, 146], [162, 146]), [194, 168], [194, 128]),
    zone(tube(slide, 12, 12, 3), [282, 26], [300, 65]),
    zone(bell, [350, 154], [362, 92]),
    zone(blob([294, 116], [302, 115], [312, 124], [324, 122], [327, 131], [312, 136], [300, 129]), [268, 162], [312, 130]),
  ]);
}

// ---------------------------------------------------------------- Querflöte (6 Zonen), Kopfstück links

function flute(): ZoneBoard {
  const y0 = 84;
  const crown = poly([16, y0 - 9], [30, y0 - 9], [30, y0 + 9], [16, y0 + 9]);
  const headJoint = box(30, y0 - 8, 118, 16);
  const middle = box(158, y0 - 8, 158, 16);
  const foot = box(326, y0 - 8, 72, 16);
  const plate = oval(84, y0 - 3, 17, 10);
  const key = (x: number, r = 7.4): string => paint(oval(x, y0 - 4, r), '#eef1f4', 1.6) + paint(oval(x, y0 - 4, r * 0.45), SILVER, 1);
  const body =
    paint(headJoint, SILVER, 2.2) + paint(middle, SILVER, 2.2) + paint(foot, SILVER, 2.2) + paint(crown, '#98a1ab', 2) + straight([[26, y0 - 8], [26, y0 + 8]], 1.4) +
    line([[36, y0 + 3], [144, y0 + 3]], 1.6, '#f3f5f7') + [148, 316].map((x) => paint(box(x, y0 - 10, 11, 20), '#98a1ab', 2)).join('') +
    paint(plate, '#e4e8ec', 1.9) + paint(oval(84, y0 - 4, 6.5, 4.4), INK, 0) +
    straight([[166, y0 + 6], [310, y0 + 6]], 4.4) + straight([[166, y0 + 6], [310, y0 + 6]], 1.8, '#eef1f4') + straight([[332, y0 + 6], [392, y0 + 6]], 4.4) + straight([[332, y0 + 6], [392, y0 + 6]], 1.8, '#eef1f4') +
    [174, 191, 208, 225].map((x) => key(x)).join('') + [246, 264, 282, 300].map((x) => key(x)).join('') + [342, 360, 378].map((x) => key(x, 7)).join('') + paint(blob([232, y0 + 7], [240, y0 + 8], [246, y0 + 16], [238, y0 + 18], [230, y0 + 13]), '#eef1f4', 1.5);
  return boardOf('Querflöte', 416, 168, body, [
    zone(crown, [22, 142], [22, y0 + 4]),
    zone(headJoint, [126, 142], [124, y0 + 3]),
    zone(plate, [84, 24], [84, y0 - 6]),
    zone(poly([158, y0 - 12], [316, y0 - 12], [316, y0 + 12], [158, y0 + 12]), [270, 142], [255, y0 + 6]),
    zone(poly([328, y0 - 12], [398, y0 - 12], [398, y0 + 12], [328, y0 + 12]), [372, 142], [369, y0 + 6]),
    zone(oval(208, y0 - 4, 9), [208, 24], [208, y0 - 5]),
  ]);
}

export const MUSIC_ZONE_BOARDS: Readonly<Record<string, ZoneBoard>> = {
  oktavlagen: octaves(),
  orchester: orchestra(),
  gitarre: guitar(),
  geige: violin(),
  trompete: trumpet(),
  querfloete: flute(),
};
