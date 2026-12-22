/*
 * Bildzonen-Tafeln für Erdkunde (#2006, Lernart „Bild-Hotspot“): Gesteinskreislauf, Höhenstufen, Schalenbau, Wasserkreislauf, Vulkan, Stadt und
 * Klimazonen. Selbst gezeichnete Schemata ohne Schrift und nicht maßstäblich. Karten liegen in `geo/maps.ts`, die Figuren `vulkan(…)`,
 * `erdschalen(…)` und `wasserkreislauf(…)` mit festen Nummern in `geoFigures.ts`. Zonenlisten und Aufruf: `docs/spiele/werkzeuge-schemata.md`.
 */
import { blob, boardOf, box, core, INK, line, oval, paint, pipes, poly, rim, ringPart, smooth, TONE, tube, zone, type Pt } from './zoneBoardsDraw';
import { at, cloud, conifer, cow, flow, house, leafTree, straight, sun } from './zoneBoardsParts';
import type { ZoneBoard } from './zoneBoards';

const SKY = '#cfe3f2';
const LAVA = '#e2603a';
const ROCK = '#9d9488';

// ---------------------------------------------------------------- Gesteinskreislauf (7 Zonen)

function rockCycle(): ZoneBoard {
  const surface: Pt[] = [[0, 128], [22, 116], [48, 84], [64, 62], [82, 62], [98, 86], [120, 112], [148, 104], [170, 82], [186, 94], [208, 120], [230, 136], [252, 146]];
  const ground = poly(...surface, [262, 158], [290, 172], [380, 180], [380, 290], [0, 290]);
  const sea = poly([244, 142], [380, 142], [380, 182], [290, 174], [262, 160]);
  const loose = poly([254, 152], [264, 158], [290, 172], [380, 180], [380, 198], [286, 190], [256, 172], [240, 152]);
  const solid = poly([240, 154], [256, 173], [286, 191], [380, 199], [380, 234], [284, 226], [240, 204], [222, 176]);
  const meta = poly([140, 236], [186, 214], [226, 206], [282, 229], [380, 237], [380, 288], [150, 288]);
  const magma = blob([22, 262], [40, 236], [70, 226], [104, 234], [122, 258], [112, 284], [70, 290], [30, 286]);
  const pluton = blob([106, 214], [112, 178], [128, 160], [146, 164], [156, 186], [152, 210], [132, 222]);
  const cone = poly([0, 128], [22, 116], [48, 84], [64, 62], [82, 62], [98, 86], [120, 112], [128, 128], [96, 138], [40, 140], [0, 142]);
  const peak = poly([148, 104], [170, 82], [186, 94], [208, 120], [196, 128], [170, 116], [150, 118], [134, 116], [134, 108]);
  const wave = (x: number, y: number): string => line([[x, y], [x + 8, y - 3], [x + 16, y], [x + 24, y - 3], [x + 32, y]], 1.5, '#dcebf7');
  const fold = (y: number): string => line([[150, y + 8], [176, y - 6], [204, y + 6], [234, y - 6], [264, y + 6], [296, y - 4], [330, y + 6], [376, y - 2]], 2, '#5d4f63');
  const body =
    paint(box(0, 0, 380, 290), SKY, 0) + paint(ground, '#c7b190', 2.2) +
    paint(meta, '#b79ab8', 1.8) + [244, 256, 268, 280].map((y) => fold(y)).join('') +
    paint(solid, '#d8c07c', 1.8) + line([[236, 176], [258, 190], [286, 203], [378, 211]], 1.6, '#8a7440') + line([[244, 194], [284, 215], [378, 223]], 1.6, '#8a7440') +
    paint(sea, TONE.blue, 1.8) + wave(284, 150) + wave(330, 158) + wave(302, 166) +
    paint(loose, '#ead9a0', 1.8) + Array.from({ length: 16 }, (_, i) => paint(oval(270 + i * 7, 171.5 + Math.min(12, i * 1.3) + (i % 3) * 3, 1.5), '#8a7440', 0)).join('') +
    paint(magma, LAVA, 2) + core([[46, 262], [70, 252], [98, 262]], 7, TONE.yellow) +
    // Schlot und Vulkankegel aus erkalteter Lava
    paint(cone, '#6d6a70', 2) + line([[20, 128], [48, 98], [66, 74]], 1.4, '#a29ea6') + line([[104, 122], [88, 96], [80, 76]], 1.4, '#a29ea6') +
    pipes([{ pts: [[73, 236], [74, 160], [73, 66]], w: 9 }], LAVA) + core([[72, 238], [72, 232]], 13, LAVA) + line([[80, 64], [92, 82], [106, 104]], 5, LAVA) +
    paint(cloud(82, 34, 0.75), TONE.grey, 1.6) +
    paint(pluton, '#d9a7a0', 2) + [[120, 184], [134, 174], [144, 190], [124, 204], [138, 208], [132, 190]].map(([x, y], i) => paint(poly(...at(x!, y!)([[-3, 2], [0, -3], [4, 0], [1, 3]])), i % 2 ? INK : TONE.white, 0.8)).join('') +
    // Gipfel mit Schutt, Fluss trägt ihn zum Meer
    paint(peak, ROCK, 1.8) + [[156, 100], [172, 96], [184, 106], [196, 118], [166, 108]].map(([x, y]) => paint(poly(...at(x!, y!)([[-4, 3], [-2, -3], [3, -3], [5, 2]])), '#c9c2b6', 1)).join('') +
    line([[204, 121], [226, 135], [250, 147]], 6, TONE.blueDeep) +
    // Kreislaufpfeile
    flow([[196, 74], [226, 88], [250, 118]], TONE.orange, 5) + flow([[348, 188], [354, 202], [354, 214]], TONE.orange, 5) + flow([[322, 220], [318, 236], [306, 250]], TONE.orange, 5) + flow([[196, 270], [162, 278], [128, 270]], TONE.orange, 5) + flow([[112, 236], [126, 230], [136, 214]], TONE.orange, 5);
  return boardOf('Gesteinskreislauf', 380, 290, body, [
    zone(magma, [24, 226], [48, 270]),
    zone(cone, [22, 66], [46, 112]),
    zone(pluton, [176, 172], [148, 184]),
    zone(peak, [160, 46], [172, 104]),
    zone(loose, [356, 118], [334, 184]),
    zone(solid, [356, 206], [300, 208]),
    zone(meta, [260, 262]),
  ]);
}

// ---------------------------------------------------------------- Höhenstufen der Alpen (7 Zonen)

function altitudeZones(): ZoneBoard {
  // Bergflanken: halbe Breite je Höhe (Stützpunkte), daraus Streifen
  const edge: [number, number, number][] = [[14, 176, 184], [44, 156, 204], [66, 142, 216], [92, 126, 232], [124, 102, 254], [152, 84, 274], [198, 50, 306], [236, 22, 338], [276, 6, 354]];
  const xs = (y: number): [number, number] => {
    const i = Math.max(1, edge.findIndex((e) => e[0] >= y));
    const [a, b] = [edge[i - 1]!, edge[i]!];
    const t = (y - a[0]) / (b[0] - a[0]);
    return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  const band = (y1: number, y2: number): ReturnType<typeof poly> => {
    const mid = edge.filter((e) => e[0] > y1 && e[0] < y2);
    return poly([xs(y1)[0], y1], [xs(y1)[1], y1], ...mid.map((e): Pt => [e[2], e[0]]), [xs(y2)[1], y2], [xs(y2)[0], y2], ...mid.map((e): Pt => [e[1], e[0]]).reverse());
  };
  const [ice, rock, meadow, shrub, needle, mixed, valley] = [band(14, 52), band(52, 92), band(92, 128), band(128, 154), band(154, 198), band(198, 240), band(240, 276)];
  const row = (x1: number, x2: number, step: number, f: (x: number, i: number) => string): string => {
    let out = '';
    for (let x = x1, i = 0; x <= x2; x += step, i++) out += f(x, i);
    return out;
  };
  const flower = (x: number, y: number, color: string): string => straight([[x, y], [x, y - 5]], 1.3, '#3f6f3b') + paint(oval(x, y - 7, 2.4), color, 0.9);
  const body =
    paint(box(0, 0, 360, 290), SKY, 0) + paint(poly([0, 276], [360, 276], [360, 290], [0, 290]), TONE.green, 0) +
    paint(ice, '#f4f8fb') + line([[176, 24], [170, 36], [174, 48]], 1.4, TONE.blue) + line([[186, 26], [190, 38], [186, 50]], 1.4, TONE.blue) +
    paint(rock, ROCK) + [[150, 74], [166, 64], [184, 72], [202, 66], [158, 86], [176, 86], [196, 84], [214, 84]].map(([x, y]) => paint(poly(...at(x!, y!)([[-6, 4], [-3, -4], [3, -5], [7, 3]])), '#c3bbae', 1.1)).join('') +
    paint(meadow, '#a8cc7d') + row(127, 232, 15, (x, i) => flower(x, 108 + (i % 2) * 14, [TONE.yellow, TONE.rose, TONE.violet][i % 3]!)) + cow(160, 124, 0.9) + cow(206, 122, 0.9) +
    paint(shrub, '#8fae74') + row(100, 262, 13, (x, i) => paint(blob(...at(x, 148 + (i % 2) * 3, 0.9)([[-7, 0], [-6, -6], [-1, -9], [5, -7], [7, 0]])), TONE.greenDeep, 1.2)) +
    paint(needle, '#7f9f78') + row(86, 278, 14, (x, i) => conifer(x, 180 + (i % 2) * 14, 0.92)) +
    paint(mixed, '#b2c98a') + row(56, 312, 17, (x, i) => (i % 3 === 2 ? conifer(x, 222 + (i % 2) * 13, 0.9) : leafTree(x, 222 + (i % 2) * 13, 0.92, i % 2 ? TONE.green : '#9dbb5a'))) +
    paint(valley, '#dcd08f') + [34, 244, 262, 280, 298, 316].map((x) => line([[x, 272], [x + 8, 246]], 2, '#a68c3a')).join('') + house(96, 270, 20, 12) + house(126, 271, 20, 12) + paint(box(158, 252, 9, 20), TONE.white, 1.4) + paint(poly([156, 252], [162.5, 240], [169, 252]), TONE.redDeep, 1.4) + house(167, 272, 18, 12, TONE.white) + leafTree(206, 272, 0.8) + leafTree(72, 270, 0.8);
  return boardOf('Höhenstufen in den Alpen', 360, 290, body, [
    zone(valley, [20, 224], [30, 262]),
    zone(mixed, [338, 206], [312, 226]),
    zone(needle, [38, 162], [80, 180]),
    zone(shrub, [306, 118], [264, 146]),
    zone(meadow, [72, 98], [116, 116]),
    zone(rock, [262, 66], [218, 76]),
    zone(ice, [122, 22], [168, 38]),
  ]);
}

// ---------------------------------------------------------------- Schalenbau der Erde (5 Zonen; Kruste dicker gezeichnet)

function earthLayers(): ZoneBoard {
  const [cx, cy] = [170, 150];
  const [from, to] = [-72, 62];
  const r = [26, 70, 108, 124, 134];
  const [inner, outer, lower, upper, crust] = [ringPart(cx, cy, 0, r[0]!, from, to), ringPart(cx, cy, r[0]!, r[1]!, from, to), ringPart(cx, cy, r[1]!, r[2]!, from, to, 18), ringPart(cx, cy, r[2]!, r[3]!, from, to, 18), ringPart(cx, cy, r[3]!, r[4]!, from, to, 18)];
  const land = [
    blob([70, 72], [94, 50], [128, 42], [140, 58], [126, 74], [130, 92], [108, 104], [92, 96], [76, 92]),
    blob([104, 128], [128, 118], [146, 134], [152, 158], [138, 186], [124, 208], [112, 190], [104, 160]),
    blob([44, 148], [58, 140], [68, 158], [62, 182], [50, 190], [42, 168]),
    blob([132, 250], [160, 242], [192, 250], [196, 264], [160, 272], [136, 264]),
  ];
  const swirl = (w: number): string => {
    const [c, s] = [Math.cos((w * Math.PI) / 180), Math.sin((w * Math.PI) / 180)];
    return line(smooth([[cx + 40 * c, cy + 40 * s], [cx + 52 * c - 6 * s, cy + 52 * s + 6 * c], [cx + 60 * c, cy + 60 * s]], false, 3), 2, '#c98a1e');
  };
  const body =
    paint(oval(cx, cy, r[4]!), TONE.blue, 2.6) + land.map((l) => paint(l, TONE.green, 1.6)).join('') +
    paint(crust, '#7a5a3e') + paint(upper, '#c96f45') + paint(lower, TONE.orange) + paint(outer, '#efc04a') + [-52, -26, 0, 26, 48].map(swirl).join('') + paint(inner, '#fbe9a0');
  return boardOf('Schalenbau der Erde', 340, 300, body, [
    zone(crust, [318, 60], [292, 104]),
    zone(upper, [320, 226], [277, 196]),
    zone(lower, [278, 26], [222, 78]),
    zone(outer, [244, 280], [200, 186]),
    zone(inner, [96, 214], [184, 150]),
  ]);
}

// ---------------------------------------------------------------- Wasserkreislauf (7 Zonen)

function waterCycle(): ZoneBoard {
  const land = poly([0, 104], [26, 70], [50, 96], [72, 120], [104, 140], [150, 160], [204, 176], [222, 196], [240, 280], [0, 280]);
  const soil = poly([0, 172], [60, 186], [130, 202], [196, 212], [226, 220], [232, 244], [180, 238], [110, 228], [50, 212], [0, 200]);
  const sea = poly([204, 178], [360, 178], [360, 280], [240, 280], [230, 240], [222, 198]);
  const river: Pt[] = [[52, 100], [70, 122], [104, 143], [150, 163], [206, 180]];
  const rainCloud = cloud(74, 34, 1);
  const seaCloud = cloud(232, 46, 1.02);
  const rain = poly([44, 54], [106, 54], [98, 124], [60, 104], [40, 82], [34, 74]);
  const vapour = (x: number): string => flow([[x, 172], [x + 5, 150], [x - 3, 128], [x + 2, 108]], '#d5e7f5', 5);
  const drop = (x: number, y: number): string => paint(blob([x, y - 5], [x + 3, y + 1], [x, y + 4], [x - 3, y + 1]), TONE.blueDeep, 0.9);
  const seep = (x: number, y: number): string => flow([[x, y], [x + 1, y + 14], [x + 2, y + 30]], TONE.blueDeep, 4);
  const body =
    paint(box(0, 0, 360, 280), SKY, 0) + sun(334, 28) +
    paint(land, '#c0a076', 2.2) + line([[0, 104], [26, 70], [50, 96], [72, 120], [104, 140], [150, 160], [204, 176]], 1, INK) +
    paint(poly([12, 88], [26, 70], [39, 84], [32, 88], [26, 84], [20, 90]), TONE.white, 1.4) +
    paint(soil, TONE.blue, 1.8) + Array.from({ length: 13 }, (_, i) => paint(oval(12 + i * 17, 187 + i * 2.7 + (i % 2) * 8, 2), '#d9c7a4', 0)).join('') +
    paint(sea, TONE.blue, 2.2) + [[256, 196], [300, 206], [264, 226], [312, 244]].map(([x, y]) => line([[x!, y!], [x! + 9, y! - 3], [x! + 18, y!], [x! + 27, y! - 3], [x! + 36, y!]], 1.6, '#dcebf7')).join('') +
    rim(river, 5) + core(river, 5, TONE.blueDeep) + conifer(122, 148, 0.8) + conifer(136, 154, 0.8) + leafTree(170, 166, 0.8) +
    [[48, 62], [62, 66], [76, 62], [90, 66], [102, 62], [54, 78], [70, 82], [84, 78], [98, 84], [64, 94], [80, 98], [92, 108]].map(([x, y]) => drop(x!, y!)).join('') +
    paint(rainCloud, TONE.grey, 1.8) + paint(seaCloud, TONE.white, 1.8) + flow([[184, 36], [156, 28], [124, 32]], TONE.orange, 5) +
    [272, 300, 328].map(vapour).join('') + [[40, 134], [90, 154], [146, 176]].map(([x, y]) => seep(x!, y!)).join('');
  return boardOf('Kreislauf des Wassers', 360, 280, body, [
    zone(poly([262, 106], [340, 106], [340, 176], [262, 176]), [336, 82], [315, 142]),
    zone(seaCloud, [232, 46]),
    zone(poly([122, 20], [188, 20], [188, 44], [122, 44]), [176, 82], [158, 30]),
    zone(rain, [132, 120], [97, 94]),
    zone(tube(river, 12), [196, 134], [164, 167]),
    zone(poly([28, 130], [102, 148], [158, 172], [160, 214], [100, 198], [28, 176]), [22, 230], [42, 156]),
    zone(poly([0, 176], [60, 190], [130, 206], [196, 216], [224, 224], [230, 242], [180, 236], [110, 226], [50, 210], [0, 198]), [120, 260], [122, 218]),
  ]);
}

// ---------------------------------------------------------------- Schichtvulkan im Querschnitt (7 Zonen)

function volcano(): ZoneBoard {
  const cone: Pt[] = [[20, 214], [70, 188], [106, 152], [132, 112], [148, 84], [164, 92], [180, 92], [196, 84], [212, 112], [238, 152], [274, 188], [324, 214]];
  const crust = poly([0, 212], [20, 214], [324, 214], [340, 212], [340, 340], [0, 340]);
  const chamber = blob([88, 306], [104, 284], [140, 272], [172, 268], [206, 272], [242, 284], [256, 306], [236, 326], [172, 332], [108, 326]);
  const layerLine = (d: number): Pt[][] => [
    [[20 + d * 2.1, 214], [74 + d * 1.1, 194 + d * 0.2], [112 + d * 0.6, 160], [140 + d * 0.4, 118], [153 + d * 0.3, 94]],
    [[324 - d * 2.1, 214], [270 - d * 1.1, 194 + d * 0.2], [232 - d * 0.6, 160], [204 - d * 0.4, 118], [191 - d * 0.3, 94]],
  ];
  const plume = blob([158, 84], [150, 66], [126, 60], [112, 44], [122, 26], [146, 20], [164, 10], [190, 12], [208, 24], [230, 28], [236, 48], [218, 62], [194, 66], [186, 84]);
  const ventLine: Pt[] = [[172, 274], [171, 200], [172, 96]];
  const sideLine: Pt[] = [[172, 204], [206, 184], [238, 158]];
  const lavaLine: Pt[] = [[150, 90], [136, 116], [112, 154], [76, 192], [44, 210]];
  const crater = poly([148, 84], [164, 97], [180, 97], [196, 84], [188, 80], [172, 84], [156, 80]);
  const body =
    paint(plume, TONE.grey, 2) + [[140, 40], [170, 32], [200, 44], [172, 58]].map(([x, y]) => line([[x! - 9, y!], [x!, y! - 6], [x! + 8, y!], [x! + 2, y! + 5]], 1.6, '#6b737c')).join('') + [[120, 78], [226, 74], [108, 66], [238, 86]].map(([x, y]) => paint(oval(x!, y!, 3.2), LAVA, 1.2)).join('') +
    paint(crust, '#b59a78', 2.2) + [240, 262].map((y) => line([[0, y], [60, y + 3], [100, y]], 1.4, '#8a7355') + line([[244, y], [290, y + 3], [340, y]], 1.4, '#8a7355')).join('') +
    paint(poly(...cone), '#8f7f72', 2.2) +
    [14, 30, 46].flatMap((d, i) => layerLine(d).map((l) => line(l, 7, i % 2 ? '#c9bba4' : '#5f5450'))).join('') +
    paint(chamber, LAVA, 2.2) + core([[118, 304], [150, 292], [196, 296], [228, 306]], 8, TONE.yellow) +
    pipes([{ pts: ventLine, w: 13 }, { pts: sideLine, w: 7 }], LAVA) + core([[172, 282], [172, 268]], 18, LAVA) +
    paint(crater, LAVA, 2) + paint(poly([226, 158], [234, 146], [246, 148], [254, 168]), '#8f7f72', 1.8) + paint(oval(240, 148, 6, 2.6), LAVA, 1.4) + core([[230, 164], [239, 152]], 5, LAVA) +
    rim(lavaLine, 8) + core(lavaLine, 8, LAVA) + line(lavaLine, 2.4, TONE.yellow);
  return boardOf('Vulkan im Querschnitt', 340, 340, body, [
    zone(chamber, [40, 300], [104, 300]),
    zone(tube(ventLine, 16), [116, 238], [168, 242]),
    zone(crater, [270, 92], [184, 90]),
    zone(tube(lavaLine, 12), [36, 164], [82, 187]),
    zone(plume, [66, 40], [122, 42]),
    zone(poly([224, 172], [228, 154], [234, 144], [246, 145], [254, 162], [252, 178]), [310, 134], [248, 158]),
    zone(poly(...cone), [306, 254], [256, 200]),
  ]);
}

// ---------------------------------------------------------------- Stadtmodell (7 Zonen)

function city(): ZoneBoard {
  const around = poly([4, 4], [356, 4], [356, 296], [4, 296]);
  const town = blob([44, 150], [58, 84], [110, 42], [182, 30], [252, 44], [302, 88], [316, 150], [300, 216], [250, 258], [180, 270], [108, 256], [60, 214]);
  const living = blob([58, 148], [68, 94], [112, 56], [164, 44], [174, 92], [138, 108], [122, 138], [124, 168], [94, 196], [68, 184]);
  const industry = blob([190, 44], [248, 54], [292, 92], [304, 138], [252, 142], [236, 116], [208, 98], [192, 90]);
  const towers = blob([238, 156], [304, 154], [292, 208], [250, 246], [208, 254], [204, 210], [226, 192]);
  const park = blob([76, 206], [106, 186], [136, 188], [154, 204], [190, 208], [192, 256], [150, 258], [108, 244], [84, 226]);
  const core_ = blob([132, 146], [146, 116], [180, 104], [214, 116], [230, 146], [216, 180], [180, 194], [146, 180]);
  // alles um die Stadt herum: Rechteck mit der Stadt als Loch
  const rimPoints = town.mask.kind === 'polygon' ? town.mask.points : [];
  const outskirts = poly([4, 150], [4, 4], [356, 4], [356, 296], [4, 296], [4, 150], rimPoints[0]!, ...[...rimPoints].reverse());
  const block = (x: number, y: number, w: number, h: number, color: string): string => paint(box(x, y - h, w, h), color, 1.5) + Array.from({ length: Math.floor((h - 4) / 7) }, (_, i) => straight([[x + 3, y - h + 5 + i * 7], [x + w - 3, y - h + 5 + i * 7]], 1.7, '#f3f0e6')).join('');
  const factory = (x: number, y: number): string => paint(box(x + 27, y - 32, 6, 32), TONE.redDeep, 1.4) + paint(cloud(x + 38, y - 38, 0.24), TONE.grey, 1.2) + paint(poly([x, y], [x, y - 13], [x + 8, y - 20], [x + 8, y - 13], [x + 16, y - 20], [x + 16, y - 13], [x + 25, y - 20], [x + 25, y]), TONE.grey, 1.5) + [4, 12, 20].map((d) => paint(box(x + d - 1.5, y - 8, 4, 4), TONE.yellow, 0.8)).join('');
  const rail: Pt[] = [[4, 268], [54, 236], [120, 180], [150, 168]];
  const road = (pts: Pt[]): string => line(pts, 8) + line(pts, 5, '#8c9198') + line(pts, 1, '#ffffff', 'stroke-dasharray="5 5"');
  const field = (x: number, y: number, w: number, h: number, color: string): string => paint(box(x, y, w, h), color, 1.3) + Array.from({ length: Math.floor(h / 7) }, (_, i) => straight([[x + 3, y + 5 + i * 7], [x + w - 3, y + 5 + i * 7]], 1.1, '#8a7a3c')).join('');
  const body =
    paint(around, '#b9d39a', 2) + field(12, 14, 44, 30, '#e0cf86') + field(12, 52, 30, 28, '#c9b384') + field(306, 224, 42, 30, '#e0cf86') + field(312, 16, 36, 30, '#c9b384') + leafTree(296, 34, 0.8) + leafTree(284, 284, 0.8) + leafTree(300, 288, 0.8) + leafTree(76, 28, 0.8) +
    house(14, 180, 13, 8) + house(30, 186, 13, 8) + house(14, 204, 13, 8) + house(318, 280, 12, 8) + house(334, 284, 12, 8) +
    paint(town, '#d8d3c6', 2) +
    paint(living, '#eadfbd', 1.6) + [[74, 128], [94, 112], [112, 96], [130, 82], [98, 84], [118, 70], [144, 66], [72, 152], [92, 142], [78, 176], [100, 170], [108, 126], [148, 90]].map(([x, y]) => house(x!, y!, 12, 7.5)).join('') +
    paint(industry, '#cdbcc9', 1.6) + factory(202, 86) + factory(246, 96) + factory(256, 134) +
    paint(towers, '#cfdbe4', 1.6) + block(246, 192, 13, 30, TONE.blueDeep) + block(266, 192, 13, 30, TONE.blueDeep) + block(284, 184, 12, 26, TONE.blueDeep) + block(220, 236, 13, 30, TONE.blueDeep) + block(242, 232, 13, 30, TONE.blueDeep) + block(262, 224, 13, 26, TONE.blueDeep) +
    paint(park, TONE.green, 1.6) + [[96, 212], [116, 206], [134, 212], [112, 234], [134, 242], [180, 224], [170, 246]].map(([x, y]) => leafTree(x!, y!, 0.75, TONE.greenDeep)).join('') + paint(blob([144, 226], [158, 220], [168, 228], [160, 236], [148, 236]), TONE.blue, 1.4) +
    road([[4, 116], [60, 128], [130, 148]]) + road([[230, 150], [300, 150], [356, 142]]) + road([[182, 194], [198, 240], [204, 296]]) +
    line(rail, 5) + line(rail, 2.4, '#ffffff', 'stroke-dasharray="5 5"') +
    paint(core_, '#efc78e', 1.8) + block(150, 176, 14, 34, TONE.redDeep) + block(166, 180, 15, 58, TONE.teal) + block(183, 182, 14, 46, TONE.violet) + block(199, 172, 14, 32, TONE.redDeep) + paint(box(146, 134, 8, 14), TONE.white, 1.3) + paint(poly([144, 134], [150, 121], [156, 134]), TONE.redDeep, 1.3);
  return boardOf('Aufbau einer Stadt', 360, 300, body, [
    zone(core_, [180, 74], [180, 110]),
    zone(living, [84, 62], [112, 104]),
    zone(industry, [288, 60], [278, 104]),
    zone(towers, [330, 192], [288, 200]),
    zone(park, [126, 278], [138, 248]),
    zone(outskirts, [24, 226], [62, 264]),
  ]);
}

// ---------------------------------------------------------------- Klimazonen auf der Erdscheibe (7 Zonen)

function climateZones(): ZoneBoard {
  const [cx, cy, R] = [170, 150, 132];
  // Breitengrade in gleichen Abständen (nicht als Kugelprojektion), damit auch die Polargebiete groß genug sind
  const yOf = (deg: number): number => cy - (R * deg) / 90;
  const xOf = (deg: number): number => R * Math.sqrt(Math.max(0, 1 - (deg / 90) ** 2));
  /** Gürtel zwischen zwei Breiten als Bogenstück der Scheibe. */
  const arc = (a: number, b: number, side: 1 | -1, steps = 8): Pt[] => Array.from({ length: steps + 1 }, (_, i) => {
    const deg = a + ((b - a) * i) / steps;
    return [cx + side * xOf(deg), yOf(deg)] as const;
  });
  const belt = (a: number, b: number): Pt[] => [...arc(a, b, 1), ...arc(b, a, -1)];
  /** Beide Gürtel (Nord und Süd) als eine Maske; die Verbindung läuft am rechten Rand der Scheibe. */
  const both = (a: number, b: number): ReturnType<typeof poly> => poly(...arc(a, b, 1), ...arc(b, a, -1), ...arc(a, -a, 1), ...arc(-a, -b, -1), ...arc(-b, -a, 1), ...arc(-a, a, 1));
  const tropic = 23.5;
  const polar = 66.5;
  const paintBelt = (a: number, b: number, color: string): string => paint(poly(...belt(a, b)), color, 1.6);
  const lat = (deg: number, extra = '', width = 2): string => straight([[cx - xOf(deg), yOf(deg)], [cx + xOf(deg), yOf(deg)]], width, INK, extra);
  const land = [
    // schematisch: Amerika links, Europa, Afrika und Asien rechts, Antarktis unten
    blob([84, 72], [104, 52], [134, 46], [140, 62], [126, 80], [120, 98], [104, 104], [110, 122], [98, 122], [84, 98]),
    blob([106, 136], [124, 132], [142, 150], [146, 162], [134, 186], [126, 214], [118, 226], [114, 200], [104, 162]),
    blob([172, 74], [184, 50], [210, 42], [236, 52], [258, 78], [262, 98], [248, 116], [240, 132], [230, 116], [214, 112], [202, 92], [184, 94], [170, 90]),
    blob([166, 104], [188, 98], [208, 106], [216, 126], [226, 136], [214, 152], [212, 176], [198, 202], [188, 200], [184, 174], [180, 152], [162, 144], [156, 122]),
    blob([256, 176], [272, 168], [284, 178], [280, 194], [262, 196]),
    blob([112, 258], [140, 250], [180, 254], [222, 250], [230, 258], [206, 274], [170, 280], [134, 274]),
  ];
  const line_ = (deg: number): ReturnType<typeof poly> => both(deg - 1.6, deg + 1.6);
  const body =
    paintBelt(polar, 90, '#e4eef6') + paintBelt(-90, -polar, '#e4eef6') + paintBelt(40, polar, '#8fbf8a') + paintBelt(-polar, -40, '#8fbf8a') + paintBelt(tropic, 40, '#ecc55c') + paintBelt(-40, -tropic, '#ecc55c') + paintBelt(-tropic, tropic, '#e08a5a') +
    land.map((l) => `${l.open} fill="#4a4338" fill-opacity="0.28" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`).join('') +
    [tropic, -tropic, polar, -polar].map((d) => lat(d, 'stroke-dasharray="7 4"', 2.4)).join('') + lat(0, '', 4.5) + paint(oval(cx, cy, R), 'none', 2.8);
  const at_ = (deg: number, x: number): Pt => [x, yOf(deg)];
  return boardOf('Klimazonen der Erde', 340, 300, body, [
    zone(both(polar + 1.6, 90), [260, 22], [186, yOf(77)]),
    zone(both(41, polar - 1.6), [306, 58], at_(54, 254)),
    zone(both(tropic + 1.6, 39), [320, 108], at_(31, 284)),
    zone(poly(...belt(-tropic + 1.6, tropic - 1.6)), [20, 204], at_(-12, 60)),
    zone(poly(...belt(-1.6, 1.6)), [20, 152], at_(0, 52)),
    zone(line_(tropic), [22, 98], at_(tropic, 60)),
    zone(line_(polar), [62, 40], at_(polar, 100)),
  ]);
}

/** Alle Schaubilder für Erdkunde; der Schlüssel ist der Name der Figur (`[a-z]+`). */
export const GEOGRAPHY_ZONE_BOARDS: Readonly<Record<string, ZoneBoard>> = {
  gesteinskreislauf: rockCycle(),
  hoehenstufen: altitudeZones(),
  erdaufbau: earthLayers(),
  wasserkreis: waterCycle(),
  vulkanschnitt: volcano(),
  stadtmodell: city(),
  klimazonen: climateZones(),
};
