/*
 * Bildzonen-Tafeln für Chemie (#2006, Lernart „Bild-Hotspot“): Versuchsaufbauten und Kohlenstoffkreislauf. Selbst gezeichnete Schemata ohne Schrift
 * (Plus und Minus sind gezeichnete Striche). Das Periodensystem liegt in `chem/pse.ts`. Zonenlisten und Aufruf: `docs/spiele/werkzeuge-schemata.md`.
 */
import { blob, boardOf, box, core, INK, line, oval, paint, pipes, poly, rim, TONE, tube, zone, type Pt } from './zoneBoardsDraw';
import { cloud, cow, flow, leafTree, straight } from './zoneBoardsParts';
import type { ZoneBoard } from './zoneBoards';

/** Glas: durchscheinende Füllung mit Umriss in der Schriftfarbe. */
const GLASS = TONE.blue;
const glass = (shape: ReturnType<typeof poly>, width = 2.4): string => paint(shape, GLASS, width, 'fill-opacity="0.16"');
const METAL = '#8f979f';
const plus = (x: number, y: number, r: number, color = '#ffffff', width = 2.2): string => straight([[x - r, y], [x + r, y]], width, color) + straight([[x, y - r], [x, y + r]], width, color);
const minus = (x: number, y: number, r: number, color = '#ffffff', width = 2.2): string => straight([[x - r, y], [x + r, y]], width, color);

// ---------------------------------------------------------------- Titration (7 Zonen)

function titration(): ZoneBoard {
  const stand = poly([48, 322], [84, 322], [84, 26], [92, 26], [92, 322], [128, 322], [128, 336], [48, 336]);
  const tubeShape = poly([181, 22], [201, 22], [199, 28], [199, 204], [194, 214], [188, 214], [183, 204], [183, 28]);
  const fill = poly([184.5, 74], [197.5, 74], [197.5, 204], [193, 212], [189, 212], [184.5, 204]);
  const tap = poly([181, 214], [201, 214], [201, 218], [222, 215], [222, 227], [201, 224], [201, 228], [181, 228]);
  const flask = poly([177, 246], [205, 246], [205, 250], [202, 252], [202, 270], [236, 316], [232, 322], [150, 322], [146, 316], [180, 270], [180, 252], [177, 250]);
  const sample = poly([162.5, 295], [219.5, 295], [234, 316], [231, 320.5], [151, 320.5], [148, 316]);
  const stirrer = poly([138, 324], [244, 324], [250, 346], [132, 346]);
  const body =
    paint(stand, METAL, 2) + paint(box(80, 96, 16, 14), INK, 0) + straight([[90, 103], [178, 103]], 7) + straight([[90, 103], [178, 103]], 3.6, METAL) + paint(poly([174, 95], [206, 95], [206, 111], [174, 111]), TONE.brown, 1.8) +
    glass(tubeShape) + paint(fill, TONE.blue, 0) + line([[184.5, 74], [191, 77], [197.5, 74]], 1.8, TONE.blueDeep) + paint(poly([174, 97], [184, 97], [184, 109], [174, 109]), TONE.brown, 0) +
    Array.from({ length: 16 }, (_, i) => straight([[199, 38 + i * 10.4], [i % 5 === 0 ? 190 : 194, 38 + i * 10.4]], 1.4)).join('') +
    paint(poly([188, 226], [194, 226], [193, 256], [189, 256]), '#cfe0ee', 1.6) + paint(tap, TONE.orange, 1.8) + paint(oval(191, 221, 4), TONE.redDeep, 1.4) +
    paint(blob([191, 262], [194, 269], [191, 273], [188, 269]), TONE.blue, 1.2) +
    glass(flask) + paint(sample, '#e58ab0', 0) + line([[162.5, 295], [191, 297], [219.5, 295]], 1.8, TONE.redDeep) +
    paint(stirrer, '#6f7680', 2) + paint(oval(154, 336, 5), TONE.white, 1.3) + straight([[154, 336], [157, 332]], 1.4) + paint(oval(230, 336, 3), TONE.green, 1.1) + paint(poly([178, 313], [204, 313], [204, 319], [178, 319]), TONE.white, 1.4);
  return boardOf('Titration', 300, 356, body, [
    zone(stand, [36, 180], [87, 190]),
    zone(tubeShape, [246, 34], [192, 56]),
    zone(fill, [250, 136], [193, 146]),
    zone(tap, [270, 200], [216, 221]),
    zone(flask, [270, 262], [206, 280]),
    zone(sample, [274, 308], [222, 308]),
    zone(stirrer, [112, 288], [146, 330]),
  ]);
}

// ---------------------------------------------------------------- Elektrolyse einer Kupferchlorid-Lösung (7 Zonen)

function electrolysis(): ZoneBoard {
  const source = box(120, 16, 100, 46);
  const beaker = poly([66, 128], [274, 128], [268, 134], [268, 296], [262, 304], [78, 304], [72, 296], [72, 134]);
  const solution = poly([73.5, 160], [266.5, 160], [266.5, 295], [261, 302], [79, 302], [73.5, 295]);
  const anode = box(104, 92, 17, 178);
  const cathode = box(219, 92, 17, 178);
  const copper = poly([213, 192], [219, 188], [219, 270], [236, 270], [236, 188], [242, 192], [243, 230], [241, 276], [214, 276], [212, 236]);
  const cation = (x: number, y: number): string => paint(oval(x, y, 9.5), TONE.redDeep, 1.6) + plus(x - 4, y, 2.6, '#ffffff', 1.6) + plus(x + 4, y, 2.6, '#ffffff', 1.6);
  const anion = (x: number, y: number): string => paint(oval(x, y, 8.5), TONE.greenDeep, 1.6) + minus(x, y, 4);
  const wire = (pts: Pt[], color: string): string => straight(pts, 6) + straight(pts, 3, color);
  const body =
    wire([[138, 60], [138, 76], [112.5, 76], [112.5, 96]], TONE.red) + wire([[202, 60], [202, 76], [227.5, 76], [227.5, 96]], TONE.blue) +
    paint(source, TONE.grey, 2.2) + paint(oval(138, 44, 9), TONE.redDeep, 1.6) + plus(138, 44, 5) + paint(oval(202, 44, 9), TONE.blueDeep, 1.6) + minus(202, 44, 5) + paint(oval(170, 38, 13), TONE.white, 1.6) + straight([[170, 44], [177, 31]], 1.8) +
    paint(solution, '#8ccbc6', 0) + line([[73.5, 160], [170, 162], [266.5, 160]], 1.8, '#4f8f8a') + glass(beaker, 2.8) +
    paint(copper, '#c4703f', 1.8) + paint(anode, '#565c64', 1.8) + paint(box(219, 92, 17, 98), '#565c64', 1.8) + paint(box(219, 188, 17, 82), '#a85a30', 1.2) +
    [[98, 182], [94, 206], [99, 228], [95, 250], [127, 192], [130, 176], [100, 166], [128, 214]].map(([x, y], i) => paint(oval(x!, y!, 3 + (i % 3)), '#eef7d2', 1.1)).join('') +
    cation(186, 184) + cation(168, 226) + cation(190, 254) + [[150, 198], [146, 250], [186, 208], [164, 274], [206, 284], [148, 172]].map(([x, y]) => anion(x!, y!)).join('') +
    flow([[178, 236], [190, 239], [205, 237]], TONE.redDeep, 3) + flow([[138, 238], [132, 239], [124, 238]], TONE.greenDeep, 3);
  return boardOf('Elektrolyse', 340, 350, body, [
    zone(source, [250, 26], [214, 24]),
    zone(anode, [62, 82], [112, 116]),
    zone(cathode, [280, 90], [228, 116]),
    zone(solution, [30, 208], [84, 270]),
    zone(oval(186, 184, 11), [170, 130], [184, 180]),
    zone(oval(164, 274, 10), [164, 328], [164, 276]),
    zone(copper, [310, 236], [240, 236]),
  ]);
}

// ---------------------------------------------------------------- Destillation (8 Zonen)

function distillation(): ZoneBoard {
  const curve = (cx: number, cy: number, r: number, a: number, b: number): Pt[] => Array.from({ length: 17 }, (_, i) => {
    const w = ((a + ((b - a) * i) / 16) * Math.PI) / 180;
    return [cx + r * Math.cos(w), cy + r * Math.sin(w)] as const;
  });
  const flask = poly(...curve(88, 186, 38, -72, 252), [76, 72], [100, 72]);
  const mixture = poly(...curve(88, 186, 36, 8, 172));
  const thermo = poly([84, 22], [92, 22], [92, 104], [95, 110], [92, 116], [84, 116], [81, 110], [84, 104]);
  const pipe: Pt[] = [[100, 104], [128, 110], [290, 176]];
  const jacket = poly([139, 101], [256, 148.5], [246, 173], [129, 125.5]);
  const waterIn: Pt[] = [[238, 164], [234, 186], [214, 206], [206, 230]];
  const waterOut: Pt[] = [[150, 110], [156, 88], [174, 74], [196, 70]];
  const bottle = poly([276, 200], [304, 200], [304, 204], [301, 206], [301, 224], [330, 278], [326, 286], [254, 286], [250, 278], [279, 224], [279, 206], [276, 204]);
  const product = poly([261.5, 258], [318.5, 258], [329, 278], [325, 284.5], [255, 284.5], [251, 278]);
  const burner = poly([82, 246], [94, 246], [94, 292], [106, 294], [116, 304], [116, 310], [60, 310], [60, 304], [70, 294], [82, 292]);
  const body =
    // Stativring und Brenner
    straight([[24, 310], [24, 60]], 7) + straight([[24, 310], [24, 60]], 3.6, METAL) + straight([[8, 310], [44, 310]], 7) + straight([[8, 310], [44, 310]], 3.6, METAL) + straight([[24, 90], [78, 90]], 6) + straight([[24, 90], [78, 90]], 3, METAL) +
    paint(blob([82, 247], [78, 238], [88, 226], [98, 238], [94, 247]), TONE.orange, 1.6) + paint(blob([85, 247], [84, 242], [88, 236], [92, 242], [91, 247]), TONE.blue, 0.9) + paint(burner, METAL, 1.8) + pipes([{ pts: [[62, 304], [52, 302], [48, 290], [36, 284]], w: 4 }], TONE.orange) +
    paint(mixture, TONE.redDeep, 0) + line([[52.5, 191], [88, 193], [123.5, 191]], 1.8, '#7d2f2b') + glass(flask) + [[74, 206], [90, 212], [104, 204], [82, 198]].map(([x, y]) => paint(oval(x!, y!, 2.8), '#f3d9d4', 0.9)).join('') +
    [[84, 160], [94, 150], [86, 140]].map(([x, y]) => line([[x!, y! + 6], [x! + 3, y! + 2], [x! - 2, y! - 2], [x! + 1, y! - 6]], 1.6, TONE.grey)).join('') +
    paint(poly([74, 64], [102, 64], [100, 78], [76, 78]), TONE.brown, 1.6) + paint(thermo, TONE.white, 1.6) + straight([[88, 108], [88, 52]], 2.4, TONE.redDeep) + paint(oval(88, 111, 4), TONE.redDeep, 0) + [34, 42, 50, 58].map((y) => straight([[88, y], [92, y]], 1.1)).join('') +
    // Kühler: Mantel mit Kühlwasser, innen das Rohr
    pipes([{ pts: waterIn, w: 7 }, { pts: waterOut, w: 7 }], TONE.blue) + paint(jacket, TONE.blue, 2) + rim(pipe, 5) + core(pipe, 5, '#e6eff6') + rim([[284, 173], [290, 180], [290, 212]], 5) + core([[278, 171], [286, 174], [290, 181], [290, 212]], 5, '#e6eff6') +
    flow([[222, 236], [226, 222], [234, 208]], TONE.blueDeep, 4) + flow([[178, 58], [190, 56], [206, 56]], TONE.blueDeep, 4) +
    paint(product, '#cfe6f4', 0) + line([[261.5, 258], [290, 260], [318.5, 258]], 1.8, TONE.blueDeep) + glass(bottle) + [228, 244].map((y) => paint(blob([290, y - 5], [293, y + 1], [290, y + 4], [287, y + 1]), TONE.blue, 1)).join('');
  return boardOf('Destillation', 356, 320, body, [
    zone(burner, [150, 288], [100, 300]),
    zone(flask, [138, 146], [116, 170]),
    zone(mixture, [146, 234], [112, 206]),
    zone(thermo, [136, 34], [90, 44]),
    zone(jacket, [226, 104], [210, 136]),
    zone(tube(waterIn.slice(1), 13), [180, 186], [220, 199]),
    zone(bottle, [334, 214], [300, 226]),
    zone(product, [222, 292], [266, 274]),
  ]);
}

// ---------------------------------------------------------------- Gasbrenner (7 Zonen)

function burner(): ZoneBoard {
  const outer = blob([132, 148], [126, 116], [134, 74], [150, 26], [166, 74], [174, 116], [168, 148]);
  const inner = blob([139, 148], [138, 128], [150, 88], [162, 128], [161, 148]);
  const pipe = poly([138, 148], [162, 148], [162, 240], [176, 262], [124, 262], [138, 240]);
  const air = poly([116, 266], [184, 266], [184, 278], [116, 278]);
  const block = poly([132, 278], [168, 278], [168, 322], [132, 322]);
  const screw = poly([168, 296], [184, 296], [184, 288], [202, 288], [202, 314], [184, 314], [184, 306], [168, 306]);
  const hose: Pt[] = [[112, 301], [84, 300], [58, 312], [32, 336]];
  const foot = poly([132, 322], [168, 322], [212, 338], [212, 350], [88, 350], [88, 338]);
  const body =
    paint(outer, '#5b8fd6', 2, 'fill-opacity="0.6"') + paint(inner, '#bfe4fb', 1.8) +
    pipes([{ pts: hose, w: 14 }], TONE.orange) + paint(poly([132, 294], [118, 294], [114, 291], [106, 294], [106, 308], [114, 311], [118, 308], [132, 308]), METAL, 1.8) +
    paint(foot, '#6f7680', 2.2) + paint(block, METAL, 2.2) + paint(pipe, METAL, 2.2) + line([[144, 154], [144, 238]], 2.4, '#c9ced3') +
    paint(air, TONE.yellow, 2.2) + [126, 138, 150, 162, 174].map((x) => straight([[x, 268], [x, 276]], 1.6)).join('') +
    paint(screw, TONE.redDeep, 2) + [293, 301, 309].map((y) => straight([[186, y], [200, y]], 1.5)).join('');
  return boardOf('Gasbrenner', 300, 362, body, [
    zone(pipe, [68, 196], [142, 204]),
    zone(air, [240, 252], [180, 272]),
    zone(screw, [254, 300], [198, 300]),
    zone(tube(hose, 17), [26, 276], [66, 308]),
    zone(foot, [262, 344], [204, 344]),
    zone(inner, [236, 116], [156, 128]),
    zone(outer, [222, 52], [154, 60]),
  ]);
}

// ---------------------------------------------------------------- Kohlenstoffkreislauf (7 Zonen)

function carbonCycle(): ZoneBoard {
  const air = poly([0, 0], [380, 0], [380, 62], [0, 62]);
  const ground = poly([0, 192], [60, 188], [150, 194], [250, 192], [282, 204], [300, 236], [316, 320], [0, 320]);
  const humus = poly([0, 192], [60, 188], [150, 194], [250, 192], [264, 197], [266, 216], [150, 216], [60, 211], [0, 214]);
  const sea = poly([274, 200], [380, 200], [380, 320], [316, 320], [302, 236], [286, 206]);
  const coal = poly([14, 262], [70, 252], [130, 260], [190, 252], [252, 262], [250, 282], [190, 274], [130, 282], [70, 274], [14, 284]);
  const oil = blob([96, 304], [126, 294], [168, 292], [208, 300], [192, 312], [140, 314]);
  const gas = (x: number, y: number): string => straight([[x - 9, y], [x + 9, y]], 2.4) + paint(oval(x - 9, y, 4.6), TONE.redDeep, 1.2) + paint(oval(x + 9, y, 4.6), TONE.redDeep, 1.2) + paint(oval(x, y, 5), INK, 0);
  const smoke = cloud(252, 118, 0.42);
  const body =
    paint(air, '#cfe3f2', 0) + paint(poly([0, 62], [380, 62], [380, 206], [0, 206]), '#e3eff7', 0) +
    [[24, 20], [66, 38], [104, 18], [146, 42], [214, 20], [254, 42], [296, 20], [340, 42]].map(([x, y]) => gas(x!, y!)).join('') +
    paint(ground, '#c0a076', 2) + paint(humus, '#7d5d40', 1.8) + [[24, 202], [58, 199], [96, 205], [130, 203], [170, 206], [206, 202], [240, 206]].map(([x, y], i) => (i % 2 ? line([[x! - 7, y!], [x! - 2, y! - 3], [x! + 3, y! + 2], [x! + 8, y! - 1]], 2.6, TONE.pink) : paint(blob([x! - 7, y! + 1], [x!, y! - 4], [x! + 7, y!], [x!, y! + 4]), TONE.orange, 1))).join('') +
    paint(coal, '#3a3f47', 1.8) + line([[24, 270], [70, 262], [130, 270], [190, 262], [242, 270]], 1.6, '#6d747e') + paint(oil, '#54422f', 1.8) +
    paint(sea, TONE.blue, 2) + [[318, 226], [338, 252], [330, 286]].map(([x, y]) => line([[x!, y!], [x! + 9, y! - 3], [x! + 18, y!], [x! + 27, y! - 3], [x! + 36, y!]], 1.6, '#dcebf7')).join('') +
    leafTree(34, 192, 2.1) + leafTree(66, 190, 1.7, TONE.greenDeep) + cow(134, 194, 1.15) +
    // Kraftwerk mit Schornstein
    paint(poly([244, 192], [247, 128], [257, 128], [260, 192]), TONE.redDeep, 1.6) + paint(smoke, TONE.grey, 1.5) + paint(poly([204, 192], [204, 166], [218, 156], [218, 166], [232, 156], [232, 166], [246, 156], [246, 192]), TONE.grey, 1.8) + [211, 225, 238].map((x) => paint(box(x - 3, 174, 7, 7), TONE.yellow, 1)).join('') +
    flow([[48, 66], [46, 92], [48, 128]], TONE.green, 7) + flow([[118, 160], [120, 118], [118, 70]], TONE.orange, 6) + flow([[180, 200], [180, 130], [178, 70]], TONE.brown, 6) + flow([[256, 104], [258, 88], [256, 68]], TONE.redDeep, 7) + flow([[226, 256], [230, 224], [226, 198]], '#3a3f47', 6) +
    flow([[322, 68], [320, 130], [322, 192]], TONE.blueDeep, 6) + flow([[352, 194], [354, 132], [352, 74]], TONE.blueDeep, 6);
  return boardOf('Kreislauf des Kohlenstoffs', 380, 320, body, [
    zone(air, [184, 30]),
    zone(poly([14, 66], [82, 66], [90, 160], [74, 190], [26, 190], [10, 160]), [24, 100], [47, 100]),
    zone(poly([106, 66], [132, 66], [132, 164], [154, 174], [154, 194], [108, 194], [108, 176]), [92, 124], [122, 170]),
    zone(poly([166, 66], [194, 66], [192, 192], [262, 196], [266, 216], [150, 216], [60, 211], [0, 214], [0, 193], [60, 189], [150, 195], [168, 194]), [208, 122], [180, 150]),
    zone(poly([202, 192], [202, 154], [240, 150], [234, 112], [244, 66], [270, 66], [272, 116], [262, 126], [262, 192]), [290, 142], [252, 150]),
    zone(poly([14, 262], [70, 252], [130, 260], [190, 252], [252, 262], [250, 282], [190, 274], [156, 279], [156, 291], [208, 299], [192, 313], [140, 315], [94, 304], [126, 293], [144, 291], [144, 281], [130, 282], [70, 274], [14, 284]), [40, 240], [44, 270]),
    zone(sea, [348, 270]),
  ]);
}

export const CHEMISTRY_ZONE_BOARDS: Readonly<Record<string, ZoneBoard>> = {
  titration: titration(),
  elektrolysezelle: electrolysis(),
  destillation: distillation(),
  gasbrenner: burner(),
  kohlenstoffkreislauf: carbonCycle(),
};
