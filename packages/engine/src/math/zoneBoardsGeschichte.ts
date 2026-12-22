/*
 * Bildzonen-Tafeln für Geschichte (#2006, Lernart „Bild-Hotspot“): Burg, Kloster, römisches Haus, Gesellschaftspyramiden, Dreifelderwirtschaft und
 * Gewaltenteilung. Selbst gezeichnete Schemata ohne Schrift. Zonenlisten und Aufruf: `docs/spiele/werkzeuge-schemata.md`.
 */
import { blob, boardOf, box, core, EDGE, INK, line, oval, paint, poly, ringPart, TONE, tube, zone, type Pt } from './zoneBoardsDraw';
import { at, conifer, cow, flow, frame, house, leafTree, person, straight } from './zoneBoardsParts';
import type { ZoneBoard } from './zoneBoards';

const STONE = '#b9b4a6';
const STONE_DARK = '#9a968a';

/** Mauer mit Zinnen als Umriss. */
function battlement(x: number, y: number, w: number, h: number, step = 8, tooth = 6): Pt[] {
  const k = Math.max(1, Math.round((w / step - 1) / 2));
  const s = w / (2 * k + 1);
  const top: Pt[] = [];
  for (let i = 0; i <= 2 * k; i++) {
    const level = i % 2 === 0 ? y : y + tooth;
    top.push([x + i * s, level], [x + (i + 1) * s, level]);
  }
  return [[x, y + h], ...top, [x + w, y + h]];
}

const slit = (x: number, y: number, w = 4, h = 9): string => paint(box(x - w / 2, y, w, h), INK, 0);
const archWindow = (x: number, y: number, w = 7, h = 12): string => paint(poly([x - w / 2, y + h], [x - w / 2, y + 3], [x, y], [x + w / 2, y + 3], [x + w / 2, y + h]), '#4a5260', 1);

// ---------------------------------------------------------------- Burg (8 Zonen)

function castle(): ZoneBoard {
  const hill = blob([24, 262], [40, 214], [66, 168], [110, 140], [180, 132], [252, 140], [300, 168], [324, 214], [340, 262], [180, 276]);
  const moat = poly([0, 232], [60, 226], [180, 224], [300, 226], [360, 232], [360, 266], [180, 270], [0, 266]);
  const keep = poly(...battlement(96, 34, 42, 100, 7), [96, 134]);
  const keepRoof = poly([100, 36], [117, 12], [134, 36]);
  const hall = poly([190, 134], [190, 88], [202, 62], [262, 62], [274, 88], [274, 134]);
  const chapel = poly([146, 134], [146, 100], [160, 80], [174, 100], [174, 134]);
  const ring = poly(...battlement(66, 114, 228, 40, 9));
  const strip = poly([66, 154], [294, 154], [318, 186], [42, 186]);
  const outer = poly(...battlement(42, 184, 276, 40, 9));
  const gate = poly(...battlement(146, 156, 68, 68, 8), [146, 224]);
  const bridge = poly([164, 222], [196, 222], [204, 270], [156, 270]);
  const body =
    paint(hill, TONE.green, 0, 'fill-opacity="0.55"') +
    paint(moat, TONE.blue) + [[20, 250, 60], [84, 242, 130], [226, 244, 280], [292, 256, 340]].map(([a, y, b]) => line([[a!, y!], [(a! + b!) / 2, y! - 3], [b!, y!]], 1.6, '#d6e6f5')).join('') +
    paint(hall, TONE.cream) + paint(poly([186, 90], [202, 60], [262, 60], [278, 90]), TONE.red) + [204, 222, 242, 260].map((x) => archWindow(x, 96)).join('') + paint(box(250, 46, 7, 16), STONE) +
    paint(chapel, TONE.cream) + paint(poly([143, 102], [160, 78], [177, 102]), TONE.redDeep) + straight([[160, 78], [160, 62]], 2.4, EDGE) + straight([[155, 67], [165, 67]], 2.4, EDGE) +
    paint(keepRoof, TONE.redDeep) + paint(keep, STONE_DARK) + slit(117, 54) + slit(117, 78) + slit(117, 100) +
    paint(strip, TONE.green) + [82, 104, 246, 272].map((x, i) => leafTree(x, 176 + (i % 2) * 4, 0.55, TONE.greenDeep)).join('') +
    paint(ring, STONE) + [84, 106, 128, 232, 254, 276].map((x) => slit(x, 130)).join('') + paint(poly([171, 154], [171, 138], [180, 132], [189, 138], [189, 154]), '#5b4a3a', 1.4) +
    paint(outer, STONE) + [62, 90, 118, 242, 270, 298].map((x) => slit(x, 200)).join('') +
    paint(gate, STONE_DARK) + slit(156, 174) + slit(204, 174) +
    paint(poly([164, 224], [164, 198], [180, 186], [196, 198], [196, 224]), '#4b3c2e') +
    paint(bridge, TONE.brown) + [232, 242, 252, 261].map((y, i) => straight([[162.5 - i * 1.7, y], [197.5 + i * 1.7, y]], 1.3)).join('') +
    straight([[163, 196], [157, 264]], 1.8, INK, 'stroke-dasharray="3 3"') + straight([[197, 196], [203, 264]], 1.8, INK, 'stroke-dasharray="3 3"');
  return boardOf('Burg', 360, 292, body, [
    zone(keep, [52, 52], [106, 66]),
    zone(hall, [322, 72], [256, 82]),
    zone(ring, [24, 112], [76, 142]),
    zone(bridge, [112, 272], [170, 254]),
    zone(moat, [322, 270], [286, 250]),
    zone(gate, [180, 170]),
    zone(strip, [336, 156], [290, 172]),
    zone(chapel, [168, 34], [160, 92]),
  ]);
}

// ---------------------------------------------------------------- Kloster als Grundriss mit Einrichtung (8 Zonen)

const FLOOR = '#e9e2d0';

function monastery(): ZoneBoard {
  const church = poly([44, 48], [196, 48], [196, 28], [232, 28], [232, 48], [262, 48], [274, 54], [280, 66], [280, 74], [274, 86], [262, 92], [232, 92], [232, 112], [196, 112], [196, 92], [44, 92]);
  const walk = frame(102, 118, 130, 110, 17);
  const court = box(119, 135, 96, 76);
  const dorm = box(238, 118, 46, 110);
  const refectory = box(116, 234, 112, 44);
  const kitchen = box(44, 234, 66, 44);
  const scriptorium = box(234, 234, 50, 44);
  const store = box(44, 118, 52, 110);
  const garden = box(296, 118, 46, 160);
  const beds = [0, 1, 2, 3].flatMap((i) => [244, 264].map((x) => paint(box(x, 124 + i * 26, 14, 20), TONE.blue, 1.3) + paint(box(x + 2, 126 + i * 26, 10, 5), TONE.white, 0.8)));
  const table = (x: number, y: number): string => paint(box(x, y, 88, 7), TONE.brown, 1.4) + Array.from({ length: 8 }, (_, i) => paint(oval(x + 6 + i * 11, y - 3.5, 2.6), TONE.orange, 0.9) + paint(oval(x + 6 + i * 11, y + 10.5, 2.6), TONE.orange, 0.9)).join('');
  const desk = (x: number, y: number): string => paint(box(x, y, 15, 9), TONE.brown, 1.3) + paint(box(x + 3, y + 1.5, 9, 6), TONE.white, 0.8) + straight([[x + 9, y + 5], [x + 14, y - 3]], 1.2) + paint(oval(x + 7.5, y + 13, 2.8), TONE.orange, 0.9);
  const barrel = (x: number, y: number): string => paint(oval(x, y, 7), TONE.brown, 1.4) + paint(oval(x, y, 4), TONE.orange, 0.8);
  const body =
    paint(church, FLOOR, 3.4) + [64, 84, 104, 124, 144, 164, 184].map((x) => paint(oval(x, 60, 2.6), STONE_DARK, 1) + paint(oval(x, 80, 2.6), STONE_DARK, 1)).join('') +
    paint(box(252, 63, 8, 14), TONE.redDeep, 1.4) + straight([[268, 63], [268, 77]], 2.6) + straight([[264, 67], [272, 67]], 2.6) + [74, 94, 114, 134, 154].map((x) => straight([[x, 66], [x, 74]], 2.4, TONE.brown)).join('') +
    paint(court, TONE.green, 2) + paint(oval(167, 173, 11), STONE, 1.6) + paint(oval(167, 173, 6.5), TONE.blue, 1.2) + [[132, 148], [202, 148], [132, 198], [202, 198]].map(([x, y]) => paint(oval(x!, y!, 5), TONE.greenDeep, 1.2)).join('') +
    paint(walk, '#d8c49c', 0) + straight([[102, 118], [232, 118], [232, 228], [102, 228], [102, 118]], 2.2) + straight([[119, 135], [215, 135], [215, 211], [119, 211], [119, 135]], 2) + Array.from({ length: 7 }, (_, i) => paint(oval(119 + i * 16, 135, 2.3), STONE_DARK, 0.9) + paint(oval(119 + i * 16, 211, 2.3), STONE_DARK, 0.9)).join('') + Array.from({ length: 4 }, (_, i) => paint(oval(119, 150 + i * 15.2, 2.3), STONE_DARK, 0.9) + paint(oval(215, 150 + i * 15.2, 2.3), STONE_DARK, 0.9)).join('') +
    paint(dorm, FLOOR, 2.6) + beds.join('') +
    paint(refectory, FLOOR, 2.6) + table(128, 243) + table(128, 263) +
    paint(kitchen, FLOOR, 2.6) + paint(box(48, 238, 18, 14), STONE, 1.4) + paint(blob([53, 249], [54, 243], [57, 239], [60, 243], [61, 249]), TONE.orange, 1) + paint(box(74, 256, 28, 12), TONE.brown, 1.4) + paint(oval(82, 262, 4), STONE_DARK, 1) + paint(oval(94, 262, 4), TONE.redDeep, 1) + paint(oval(90, 244, 4.5), INK, 0) + paint(oval(90, 244, 2.8), TONE.yellow, 0) +
    paint(scriptorium, FLOOR, 2.6) + desk(239, 240) + desk(262, 240) + desk(239, 260) + desk(262, 260) +
    paint(store, FLOOR, 2.6) + [[56, 132], [72, 132], [56, 150], [72, 150]].map(([x, y]) => barrel(x!, y!)).join('') + [[52, 184], [66, 188], [54, 204], [72, 206]].map(([x, y]) => paint(blob([x! - 6, y! + 7], [x! - 6, y! - 2], [x! - 2, y! - 7], [x! + 3, y! - 7], [x! + 6, y! - 1], [x! + 7, y! + 7]), TONE.cream, 1.3)).join('') +
    paint(garden, TONE.brown, 2.2, 'fill-opacity="0.35"') + [0, 1, 2, 3, 4, 5, 6].map((i) => paint(box(301, 124 + i * 22, 36, 14), '#8a6748', 1.2) + [308, 319, 330].map((x) => paint(oval(x, 131 + i * 22, 4), [TONE.green, TONE.greenDeep, TONE.rose][i % 3]!, 1)).join('')).join('');
  return boardOf('Kloster (Grundriss)', 360, 320, body, [
    zone(church, [120, 22], [120, 70]),
    zone(walk, [152, 164], [111, 164]),
    zone(dorm, [320, 86], [272, 148]),
    zone(refectory, [172, 300], [172, 266]),
    zone(scriptorium, [262, 300], [256, 262]),
    zone(garden, [338, 300], [326, 262]),
    zone(store, [20, 172], [64, 166]),
    zone(kitchen, [78, 300], [80, 262]),
  ]);
}

// ---------------------------------------------------------------- Römisches Stadthaus als Grundriss (8 Zonen)

function domus(): ZoneBoard {
  const wall = box(28, 52, 326, 156);
  const entry = box(28, 116, 68, 28);
  const atrium = poly([96, 96], [182, 96], [182, 164], [96, 164]);
  const pool = box(120, 114, 38, 32);
  const bed = box(96, 52, 42, 44);
  const study = box(182, 100, 46, 60);
  const dining = box(182, 160, 56, 48);
  const kitchen = box(182, 52, 56, 48);
  const garden = box(238, 52, 116, 156);
  const col = (x: number, y: number): string => paint(oval(x, y, 4), TONE.white, 1.4);
  const room = (x: number, y: number, w: number, h: number): string => paint(box(x, y, w, h), FLOOR, 2.6);
  const bunk = (x: number, y: number): string => paint(box(x, y, 14, 24), TONE.blue, 1.3) + paint(box(x + 2, y + 2, 10, 6), TONE.white, 0.9);
  const body =
    paint(wall, FLOOR, 4.5) +
    [52, 144].map((y) => room(28, y, 68, 64) + paint(box(34, y + (y < 100 ? 10 : 30), 8, 26), TONE.brown, 1.3)).join('') + [66, 80, 172, 190].map((y) => paint(oval(74, y, 5), TONE.orange, 1.2)).join('') +
    paint(atrium, '#e2cfa6', 2.6) +
    paint(entry, '#d9c08c', 2.6) + straight([[28, 118], [28, 142]], 5, TONE.brown) + straight([[92, 121], [92, 139]], 3, '#e2cfa6') +
    paint(pool, STONE, 1.8) + paint(box(124, 118, 30, 24), TONE.blue, 1.4) + line([[128, 127], [134, 125], [140, 128], [147, 125]], 1.4, '#e4eef8') + line([[130, 136], [137, 134], [144, 137]], 1.4, '#e4eef8') +
    [[116, 110], [162, 110], [116, 150], [162, 150]].map(([x, y]) => col(x!, y!)).join('') +
    room(96, 52, 42, 44) + room(138, 52, 44, 44) + room(96, 164, 42, 44) + room(138, 164, 44, 44) + bunk(102, 58) + bunk(164, 58) + bunk(102, 178) + bunk(164, 178) +
    [[117, 96], [160, 96], [117, 164], [160, 164]].map(([x, y]) => straight([[x! - 6, y!], [x! + 6, y!]], 4, FLOOR)).join('') +
    paint(study, FLOOR, 2.6) + straight([[182, 108], [182, 152]], 4, FLOOR) + straight([[228, 108], [228, 152]], 4, FLOOR) + paint(box(202, 116, 12, 28), TONE.brown, 1.4) + paint(box(204, 121, 8, 7), TONE.white, 0.9) + paint(oval(194, 130, 4.5), TONE.orange, 1.2) + paint(box(204, 133, 8, 6), TONE.white, 0.9) +
    paint(dining, FLOOR, 2.6) + paint(poly([190, 167], [226, 167], [226, 178], [201, 178], [201, 192], [226, 192], [226, 203], [190, 203]), TONE.redDeep, 1.5) + paint(oval(217, 185, 6), TONE.brown, 1.3) + paint(oval(217, 185, 2.5), TONE.green, 0.8) + straight([[201, 178], [190, 167]], 1.2) + straight([[201, 192], [190, 203]], 1.2) +
    paint(kitchen, FLOOR, 2.6) + paint(box(188, 57, 32, 13), STONE, 1.4) + [196, 211].map((x) => paint(blob([x - 5, 68], [x - 4, 62], [x, 58], [x + 4, 62], [x + 5, 68]), TONE.orange, 1)).join('') + paint(blob([197, 94], [193, 87], [196, 80], [201, 80], [204, 87], [200, 94]), TONE.brown, 1.2) + paint(blob([213, 94], [209, 87], [212, 80], [217, 80], [220, 87], [216, 94]), TONE.brown, 1.2) +
    paint(garden, '#e2cfa6', 2.6) + paint(box(262, 76, 68, 108), TONE.green, 1.8) + paint(box(284, 112, 24, 36), STONE, 1.4) + paint(box(288, 116, 16, 28), TONE.blue, 1.2) + [[273, 90], [319, 90], [273, 170], [319, 170], [296, 94], [296, 166]].map(([x, y]) => paint(oval(x!, y!, 6), TONE.greenDeep, 1.2)).join('') +
    [262, 279, 296, 313, 330].map((x) => col(x, 76) + col(x, 184)).join('') + [98, 119, 141, 162].map((y) => col(262, y) + col(330, y)).join('');
  return boardOf('Römisches Stadthaus (Grundriss)', 380, 264, body, [
    zone(entry, [44, 22], [58, 130]),
    zone(atrium, [104, 238], [106, 156]),
    zone(pool, [162, 238], [140, 134]),
    zone(bed, [112, 22], [128, 76]),
    zone(study, [252, 22], [218, 112]),
    zone(dining, [226, 238], [208, 172]),
    zone(garden, [330, 238], [318, 194]),
    zone(kitchen, [184, 22], [210, 74]),
  ]);
}

// ---------------------------------------------------------------- Gesellschaft als Pyramide

/** Stufe einer Pyramide mit Spitze (cx, top): waagerechter Streifen zwischen y1 und y2; `k` ist die halbe Breite je Einheit Höhe. */
const layer = (cx: number, top: number, k: number, y1: number, y2: number, from = -1, to = 1): Pt[] => [
  [cx + from * k * (y1 - top), y1],
  [cx + to * k * (y1 - top), y1],
  [cx + to * k * (y2 - top), y2],
  [cx + from * k * (y2 - top), y2],
];

const crown = (x: number, y: number, s: number): string => paint(poly(...at(x, y, s)([[-6, 0], [-7, -8], [-3, -4], [0, -9], [3, -4], [7, -8], [6, 0]])), TONE.yellow, 1.3);

function egypt(): ZoneBoard {
  const [cx, top, k] = [170, 6, 0.56];
  const cut = [6, 72, 114, 156, 198, 240, 284];
  const parts = cut.slice(0, 6).map((y, i) => poly(...layer(cx, top, k, y, cut[i + 1]!)));
  const tones = [TONE.yellow, TONE.orange, '#d9b98a', '#c9d3a4', '#b8cbd6', '#c3b299'];
  // Pharao: gestreiftes Kopftuch, Krummstab; Wesir: Amtsstab; Priester: kahler Kopf, weißes Gewand; Schreiber: sitzt mit Papyrus
  const pharaoh = person(170, 70, 0.95, TONE.blueDeep) + paint(poly([161, 50], [163, 37], [170, 33], [177, 37], [179, 50], [175, 47], [175, 40], [165, 40], [165, 47]), TONE.yellow, 1.3) + line([[181, 69], [181, 50], [185, 46], [188, 50]], 2.2, TONE.redDeep);
  const vizier = person(170, 111, 0.94, TONE.white) + straight([[181, 110], [181, 82]], 2.6, TONE.brown) + line([[166, 92], [170, 97], [174, 92]], 2, TONE.yellow);
  const priest = (x: number): string => person(x, 153, 0.94, TONE.white) + straight([[x - 5, 133], [x + 6, 146]], 3.4, TONE.yellow);
  const official = (x: number): string => person(x, 153, 0.94, TONE.redDeep) + paint(blob([x - 6, 124], [x - 6, 119], [x, 117], [x + 6, 119], [x + 6, 124]), INK, 0.8);
  const scribe = (x: number): string =>
    paint(blob([x - 13, 195], [x - 12, 188], [x - 5, 185], [x + 5, 185], [x + 12, 188], [x + 13, 195]), TONE.white, 1.5) + paint(blob([x - 6, 187], [x - 5, 176], [x, 173], [x + 5, 176], [x + 6, 187]), TONE.skin, 1.5) + paint(oval(x, 169, 4.8), TONE.skin, 1.5) +
    paint(box(x - 7, 184, 15, 7), '#f3e7bd', 1.2) + straight([[x + 4, 187], [x + 11, 177]], 1.6);
  const artisan = (x: number, tool: 'hammer' | 'pot'): string =>
    person(x, 237, 0.94, TONE.teal) + (tool === 'hammer' ? straight([[x + 7, 224], [x + 15, 212]], 2.4, TONE.brown) + paint(poly([x + 9, 210], [x + 14, 205], [x + 21, 212], [x + 16, 217]), STONE_DARK, 1.2) : paint(blob([x + 14, 237], [x + 9, 230], [x + 11, 223], [x + 12, 218], [x + 20, 218], [x + 21, 223], [x + 23, 230], [x + 18, 237]), TONE.redDeep, 1.3));
  const farmer = (x: number): string => person(x, 281, 0.98, TONE.green) + straight([[x + 11, 280], [x + 11, 249]], 2.4, TONE.brown) + straight([[x + 11, 250], [x + 20, 254]], 3.6, STONE_DARK);
  const wheat = (x: number): string => [-4, 0, 4].map((d) => line([[x + d / 2, 281], [x + d, 258]], 1.6, '#8a6a1e') + paint(oval(x + d * 1.3, 255, 2.2, 5), TONE.yellow, 1)).join('');
  const body = parts.map((p, i) => paint(p, tones[i]!, 2.2)).join('') + pharaoh + vizier + priest(150) + priest(170) + official(192) + [118, 152, 186, 220].map(scribe).join('') + artisan(94, 'pot') + artisan(136, 'hammer') + artisan(180, 'pot') + artisan(222, 'hammer') + [62, 108, 154, 200, 246].map((x) => farmer(x) + wheat(x + 28)).join('');
  return {
    ...boardOf('Gesellschaft im alten Ägypten', 340, 296, body, [
      zone(parts[0]!, [230, 24], [178, 28]),
      zone(parts[1]!, [80, 74], [146, 90]),
      zone(parts[2]!, [286, 100], [228, 136]),
      zone(parts[3]!, [40, 142], [92, 178]),
      zone(parts[4]!, [316, 180], [282, 224]),
      zone(parts[5]!, [20, 212], [28, 272]),
    ]),
    ask: { what: 'Welche Gruppe ist markiert?', where: (l) => `Wo steht diese Gruppe: ${l}?` },
  };
}

function estates(): ZoneBoard {
  const [cx, top, k] = [170, 8, 0.6];
  const king = poly(...layer(cx, top, k, 8, 88));
  const clergy = poly(...layer(cx, top, k, 88, 150, -1, 0));
  const nobles = poly(...layer(cx, top, k, 88, 150, 0, 1));
  const citizens = poly(...layer(cx, top, k, 150, 208));
  const peasants = poly(...layer(cx, top, k, 208, 268));
  const bishop = person(148, 146, 1.2, TONE.violet) + paint(poly([142, 106], [142, 97], [148, 88.5], [154, 97], [154, 106]), TONE.white, 1.4) + straight([[148, 93], [148, 104]], 1.6, TONE.redDeep) + straight([[145, 97], [151, 97]], 1.6, TONE.redDeep) + line([[163, 146], [163, 112], [167, 106], [165, 101]], 2.4, TONE.yellow);
  const monk = person(116, 146, 1.1, TONE.brown) + paint(ringPart(116, 113, 3.6, 7.6, 180, 360), TONE.brown, 1.2);
  const knight = person(190, 146, 1.2, TONE.grey) + paint(blob([183, 112], [183, 104], [190, 100], [197, 104], [197, 112]), STONE_DARK, 1.5) + straight([[185, 109], [195, 109]], 2) + paint(poly([198, 122], [211, 122], [211, 133], [204.5, 141], [198, 133]), TONE.redDeep, 1.5) + straight([[181, 144], [181, 112]], 2.2) + straight([[178, 119], [184, 119]], 2.2);
  const lady = person(225, 146, 1.02, TONE.rose) + paint(poly([221, 112], [225, 101], [229, 112]), TONE.blue, 1.3);
  const trader = (x: number, coat: string): string => person(x, 204, 1.08, coat) + paint(blob([x - 9, 170], [x - 5, 164], [x + 5, 164], [x + 9, 170]), INK, 0.8);
  const farmer = (x: number): string => person(x, 264, 1.05, TONE.green) + paint(blob([x - 10, 231], [x - 4, 225], [x + 4, 225], [x + 10, 231]), TONE.yellow, 1.2);
  const fork = (x: number): string => straight([[x, 263], [x, 236]], 2.2, TONE.brown) + [-5, 0, 5].map((d) => straight([[x, 238], [x + d, 236], [x + d, 226]], 1.7)).join('');
  const body =
    paint(king, TONE.yellow, 2.2) + paint(clergy, '#cdbfe0', 2.2) + paint(nobles, '#c6d3e2', 2.2) + paint(citizens, '#dcc3a0', 2.2) + paint(peasants, '#c2cfa2', 2.2) +
    person(170, 84, 1.15, TONE.redDeep) + crown(170, 47, 1) + straight([[182, 82], [182, 60]], 2.4, TONE.brown) + paint(oval(182, 58, 3), TONE.yellow, 1.2) +
    bishop + monk + knight + lady +
    [100, 146, 194, 240].map((x, i) => trader(x, [TONE.blueDeep, TONE.teal, TONE.orange, TONE.redDeep][i]!)).join('') + paint(blob([117, 204], [114, 195], [119, 188], [116, 184], [126, 184], [123, 188], [128, 195], [125, 204]), TONE.cream, 1.3) + straight([[208, 192], [218, 178]], 2.4, TONE.brown) + paint(poly([212, 176], [217, 171], [224, 178], [219, 183]), STONE_DARK, 1.2) +
    [68, 118, 170, 222, 272].map((x) => farmer(x) + (x < 260 ? fork(x + 24) : '')).join('');
  return {
    ...boardOf('Gesellschaft im Mittelalter', 340, 280, body, [
      zone(king, [236, 30], [178, 30]),
      zone(clergy, [50, 72], [134, 104]),
      zone(nobles, [294, 92], [210, 108]),
      zone(citizens, [30, 146], [82, 186]),
      zone(peasants, [318, 182], [308, 248]),
    ]),
    ask: { what: 'Welche Gruppe ist markiert?', where: (l) => `Wo steht diese Gruppe: ${l}?` },
  };
}

// ---------------------------------------------------------------- Dreifelderwirtschaft (6 Zonen)

function threeFields(): ZoneBoard {
  const winter = poly([10, 10], [214, 10], [190, 72], [128, 96], [104, 130], [10, 130]);
  const forest = poly([222, 10], [330, 10], [330, 92], [252, 92], [204, 60]);
  const summer = poly([240, 100], [330, 100], [330, 270], [226, 270], [218, 178], [230, 146]);
  const fallow = poly([10, 140], [104, 140], [122, 174], [124, 270], [10, 270]);
  const common = poly([134, 184], [168, 192], [208, 184], [216, 270], [134, 270]);
  const village = blob([120, 126], [136, 102], [170, 86], [206, 82], [226, 106], [220, 140], [202, 168], [168, 180], [134, 168], [118, 148]);
  const ear = (x: number, y: number): string => straight([[x, y], [x, y - 15]], 1.4, '#8a6a1e') + paint(oval(x, y - 18, 2.3, 5.5), TONE.yellow, 1);
  const sprout = (x: number, y: number): string => line([[x, y], [x - 1, y - 4], [x - 4, y - 7]], 1.8, '#3f6f3b') + line([[x, y], [x + 1, y - 4], [x + 4, y - 7]], 1.8, '#3f6f3b');
  const grid = (x1: number, x2: number, y: number, step: number, f: (x: number, y: number) => string): string => {
    let out = '';
    for (let x = x1; x <= x2; x += step) out += f(x, y);
    return out;
  };
  const furrow = (y: number, x2: number): string => line([[18, y], [60, y - 3], [x2, y]], 1.5, '#7a5a3e');
  const sheep = (x: number, y: number): string => [-4, 4].map((d) => straight([[x + d, y - 4], [x + d, y]], 1.8)).join('') + paint(oval(x, y - 7, 8, 5), TONE.white, 1.3) + paint(oval(x - 9, y - 9, 3.2), INK, 0);
  const body =
    paint(winter, '#e3c76c', 2) + grid(20, 204, 38, 9.5, ear) + grid(24, 188, 66, 9.5, ear) + grid(20, 126, 94, 9.5, ear) + grid(24, 98, 122, 9.5, ear) +
    paint(forest, '#a9c08f', 2) + [[238, 40], [258, 34], [280, 38], [302, 34], [320, 40], [246, 62], [268, 60], [292, 62], [314, 62], [262, 86], [284, 88], [306, 86], [322, 88]].map(([x, y], i) => (i % 3 === 1 ? leafTree(x!, y!, 0.95, TONE.greenDeep) : conifer(x!, y!, 0.95))).join('') +
    paint(summer, '#b99872', 2) + [118, 136, 154, 172, 190, 208, 226, 244, 262].map((y, i) => grid(i < 1 ? 250 : i < 3 ? 240 : 234, 322, y, 11, sprout)).join('') +
    paint(fallow, '#b08d68', 2) + [156, 172, 188, 204, 220, 236, 252, 264].map((y) => furrow(y, y < 170 ? 104 : 116)).join('') + cow(48, 194, 1.05) + cow(88, 222, 1.05, TONE.white) + cow(42, 252, 1.05, TONE.redDeep) +
    paint(common, '#9cc487', 2) + sheep(160, 218) + sheep(190, 212) + sheep(176, 240) + sheep(152, 256) + paint(blob([188, 252], [198, 246], [210, 250], [208, 262], [194, 264]), TONE.blue, 1.4) + leafTree(202, 234, 0.8) +
    paint(village, '#d9cfb4', 2) + house(132, 134, 18, 11, TONE.cream, TONE.brown) + house(192, 116, 19, 11, TONE.cream, TONE.brown) + house(140, 164, 19, 11, TONE.cream, TONE.brown) + house(186, 158, 18, 11, TONE.cream, TONE.brown) +
    paint(box(159, 118, 22, 20), TONE.white, 1.5) + paint(poly([157, 118], [170, 108], [183, 118]), TONE.red, 1.5) + paint(box(156, 106, 9, 32), TONE.white, 1.5) + paint(poly([154, 106], [160.5, 90], [167, 106]), TONE.redDeep, 1.5);
  return boardOf('Dreifelderwirtschaft im Frühsommer', 340, 280, body, [
    zone(winter, [58, 52]),
    zone(summer, [284, 182]),
    zone(fallow, [80, 178]),
    zone(village, [172, 148]),
    zone(common, [172, 224]),
    zone(forest, [284, 50]),
  ]);
}

// ---------------------------------------------------------------- Gewaltenteilung (5 Zonen)

function powers(): ZoneBoard {
  const card = (x: number): ReturnType<typeof blob> => box(x, 44, 96, 104);
  const [law, government, court] = [card(12), card(122), card(232)];
  const people = blob([34, 226], [60, 210], [170, 206], [280, 210], [306, 226], [300, 268], [170, 276], [40, 268]);
  const ballot = poly([84, 168], [116, 168], [116, 192], [84, 192]);
  const seat = (r: number, n: number): string => Array.from({ length: n }, (_, i) => {
    const w = Math.PI + ((i + 0.5) * Math.PI) / n;
    return paint(oval(60 + r * Math.cos(w), 128 + r * Math.sin(w), 4), [TONE.redDeep, TONE.green, TONE.yellow, TONE.blueDeep][Math.floor((i * 4) / n)]!, 1.1);
  }).join('');
  const body =
    paint(law, FLOOR, 2.4) + seat(38, 11) + seat(28, 8) + seat(18, 5) + paint(box(50, 122, 20, 12), TONE.brown, 1.5) + paint(oval(60, 116, 4.2), TONE.skin, 1.3) +
    paint(court, FLOOR, 2.4) + straight([[280, 66], [280, 130]], 4) + straight([[280, 66], [280, 130]], 1.8, TONE.yellow) + paint(poly([264, 136], [268, 129], [292, 129], [296, 136]), TONE.yellow, 1.6) + straight([[250, 76], [310, 76]], 5) + straight([[250, 76], [310, 76]], 2.4, TONE.yellow) + paint(oval(280, 64, 4), TONE.yellow, 1.5) +
    [250, 310].map((x) => straight([[x, 76], [x - 11, 102]], 1.4) + straight([[x, 76], [x + 11, 102]], 1.4) + paint(blob([x - 14, 102], [x + 14, 102], [x + 8, 110], [x - 8, 110]), TONE.yellow, 1.5)).join('') +
    // Regierung am Kabinettstisch, davor Polizei
    paint(government, FLOOR, 2.4) + [142, 158, 174, 190].map((x, i) => paint(blob([x - 7, 92], [x - 6, 81], [x, 78], [x + 6, 81], [x + 7, 92]), [TONE.blueDeep, TONE.redDeep, TONE.grey, TONE.violet][i]!, 1.3) + paint(oval(x, 73, 4.6), TONE.skin, 1.3)).join('') + paint(blob([132, 93], [170, 87], [208, 93], [204, 101], [170, 104], [136, 101]), TONE.brown, 1.6) + [150, 170, 190].map((x) => paint(box(x - 4, 92, 8, 5), TONE.white, 0.8)).join('') +
    [150, 190].map((x) => person(x, 146, 0.95, TONE.blueDeep) + paint(blob([x - 7, 117], [x - 7, 112], [x, 109], [x + 7, 112], [x + 7, 117]), TONE.blueDeep, 1.3) + straight([[x - 7, 117], [x + 8, 117]], 1.8)).join('') +
    // gegenseitige Kontrolle
    [[109, 121], [219, 231]].map(([a, b]) => straight([[a!, 88], [b!, 88]], 3.4, EDGE)).join('') + line([[60, 42], [100, 20], [170, 14], [240, 20], [280, 42]], 2.6, EDGE, 'stroke-dasharray="6 5"') +
    paint(people, '#d7c9a4', 2.2) + [60, 88, 116, 144, 172, 200, 228, 256, 280].map((x, i) => person(x, 266 - (i % 2) * 6, 1, [TONE.teal, TONE.orange, TONE.rose, TONE.green, TONE.blue, TONE.redDeep, TONE.yellow, TONE.violet, TONE.brown][i]!)).join('') +
    flow([[60, 212], [60, 180], [60, 152]], TONE.orange, 7) + paint(ballot, TONE.white, 1.8) + straight([[92, 168], [108, 168]], 3.6) + paint(poly([94, 166], [95, 152], [107, 153], [106, 167]), '#ffffff', 1.4) + straight([[97, 158], [100, 162], [105, 155]], 1.8, TONE.redDeep);
  return {
    ...boardOf('Gewaltenteilung', 340, 288, body, [
      zone(law, [36, 22], [36, 58]),
      zone(government, [170, 34], [170, 58]),
      zone(court, [304, 22], [304, 58]),
      zone(people, [318, 196], [292, 224]),
      zone(ballot, [156, 180], [112, 182]),
    ]),
  };
}

/** Alle Geschichts-Tafeln; der Schlüssel ist der Name der Figur (`[a-z]+`). */
export const HISTORY_ZONE_BOARDS: Readonly<Record<string, ZoneBoard>> = {
  burg: castle(),
  kloster: monastery(),
  domus: domus(),
  aegyptenpyramide: egypt(),
  mittelalterpyramide: estates(),
  dreifelder: threeFields(),
  gewaltenteilung: powers(),
};
