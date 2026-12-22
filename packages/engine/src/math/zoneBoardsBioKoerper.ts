/*
 * Weitere Bildzonen-Tafeln zum Körper des Menschen (#2006): Reflexbogen, Wirbelsäule, Darmzotte, Armmuskeln. Selbst gezeichnete Schemata ohne
 * Schrift, Ergänzung zu `zoneBoardsBioMensch.ts`. Zonenlisten und Aufruf: `docs/spiele/werkzeuge-schemata.md`.
 */
import { blob, boardOf, core, INK, line, oval, paint, pipes, poly, rim, smooth, TONE, tube, zone, type Pt, type Shape } from './zoneBoardsDraw';
import { straight } from './zoneBoardsParts';
import type { ZoneBoard } from './zoneBoards';

// ---------------------------------------------------------------- Reflexbogen (7 Zonen)

function reflexArc(): ZoneBoard {
  const arm = blob([30, 222], [52, 212], [96, 216], [150, 222], [206, 228], [236, 214], [262, 180], [290, 152], [330, 146], [352, 170], [350, 204], [326, 236], [296, 268], [262, 288], [220, 286], [150, 268], [96, 256], [60, 246], [30, 236]);
  const cord = oval(224, 78, 72, 50);
  const matter = blob([188, 48], [200, 56], [212, 72], [224, 74], [236, 72], [248, 56], [260, 48], [258, 62], [246, 80], [256, 98], [254, 110], [240, 108], [232, 88], [224, 84], [216, 88], [208, 108], [194, 110], [192, 98], [202, 80], [190, 62]);
  const sense: Pt[] = [[46, 224], [58, 190], [70, 140], [94, 82], [124, 54], [160, 44], [192, 54]];
  const motor: Pt[] = [[200, 102], [190, 128], [204, 158], [238, 186], [276, 204]];
  const muscle = blob([226, 240], [238, 222], [256, 196], [284, 172], [316, 160], [320, 172], [304, 200], [276, 226], [246, 242]);
  const ganglion = oval(128, 52, 14, 10);
  const inter: Pt[] = [[197, 58], [208, 72], [207, 86], [201, 100]];
  const flame = blob([36, 262], [30, 254], [36, 240], [42, 254]);
  const body =
    paint(arm, TONE.skin, 2.4) +
    line([[222, 262], [160, 246], [100, 236]], 15) + line([[222, 262], [160, 246], [100, 236]], 11, TONE.bone) + line([[240, 262], [290, 218], [328, 182]], 17) + line([[240, 262], [290, 218], [328, 182]], 13, TONE.bone) + paint(oval(232, 262, 11), TONE.bone, 1.8) +
    paint(muscle, TONE.red, 2) + line([[240, 234], [264, 206], [304, 174]], 1.4, '#8f3a35') + line([[250, 236], [276, 212], [308, 180]], 1.4, '#8f3a35') + line([[226, 240], [214, 250]], 4, TONE.white) +
    // Kerze unter der Fingerspitze
    paint(poly([29, 264], [43, 264], [43, 296], [29, 296]), TONE.cream, 1.8) + paint(flame, TONE.orange, 1.6) +
    paint(cord, TONE.cream, 2.4) + paint(matter, TONE.pink, 1.8) + straight([[224, 128], [224, 108]], 2) + straight([[224, 28], [224, 46]], 2) + paint(oval(224, 79, 2.4), INK, 0) +
    pipes([{ pts: sense, w: 5 }], TONE.blueDeep) + paint(ganglion, TONE.blue, 1.8) + paint(oval(128, 52, 4), TONE.blueDeep, 1) +
    pipes([{ pts: motor, w: 5 }], TONE.redDeep) + line([[270, 200], [282, 196], [290, 188]], 3, TONE.redDeep) + line([[270, 200], [274, 212], [268, 222]], 3, TONE.redDeep) + paint(oval(200, 101, 5), TONE.redDeep, 1.4) +
    line(inter, 5.4) + line(inter, 2.8, TONE.green) + paint(oval(208.5, 78, 5), TONE.green, 1.4) +
    // Sinneszellen in der Fingerspitze
    [[42, 230], [48, 234], [53, 229]].map(([x, y]) => paint(oval(x!, y!, 3), TONE.yellow, 1.2)).join('');
  return boardOf('Reflexbogen', 360, 304, body, [
    zone(oval(47, 231, 11, 8), [92, 283], [50, 234]),
    zone(tube(sense.slice(0, 5), 11), [28, 120], [72, 134]),
    zone(ganglion, [84, 26], [120, 50]),
    zone(cord, [322, 52], [280, 80]),
    zone(tube(inter, 9), [140, 104], [207, 82]),
    zone(tube(motor.slice(1), 11), [150, 172], [206, 160]),
    zone(muscle, [328, 262], [292, 206]),
  ]);
}

// ---------------------------------------------------------------- Wirbelsäule von der Seite, Bauch links (7 Zonen)

function spine(): ZoneBoard {
  const mid = smooth([[150, 24], [141, 50], [140, 74], [152, 100], [170, 136], [178, 174], [172, 214], [156, 248], [143, 284], [144, 312], [158, 340]], false, 24);
  const lengths = mid.map((_, i) => (i ? Math.hypot(mid[i]![0] - mid[i - 1]![0], mid[i]![1] - mid[i - 1]![1]) : 0)).reduce<number[]>((all, d) => [...all, (all[all.length - 1] ?? 0) + d], []);
  const total = lengths[lengths.length - 1]!;
  /** Punkt und Richtung bei der Bogenlänge `s`. */
  const on = (s: number): { p: Pt; u: Pt } => {
    const i = Math.max(1, Math.min(mid.length - 1, lengths.findIndex((l) => l >= s)));
    const [a, b] = [mid[i - 1]!, mid[i]!];
    const d = lengths[i]! - lengths[i - 1]!;
    const t = (s - lengths[i - 1]!) / d;
    return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], u: [(b[0] - a[0]) / d, (b[1] - a[1]) / d] };
  };
  const put = (s: number, front: number): Pt => {
    const { p, u } = on(s);
    // nach vorn (links) positiv
    return [p[0] - u[1] * front, p[1] + u[0] * front];
  };
  // 7 Hals-, 12 Brust-, 5 Lendenwirbel mit Höhe, Tiefe und Länge des Dornfortsatzes
  const kinds = [...Array.from({ length: 7 }, (_, i) => ({ h: 10.4, w: 19 + i * 0.7, d: 15 + i * 1.6, tilt: 3 })), ...Array.from({ length: 12 }, (_, i) => ({ h: 12.4 + i * 0.35, w: 24 + i * 0.9, d: 25, tilt: 10 })), ...Array.from({ length: 5 }, (_, i) => ({ h: 18.6, w: 36 + i, d: 22, tilt: 2 }))];
  const scale = total / kinds.reduce((sum, k) => sum + k.h, 0);
  let s = 0;
  const vertebrae = kinds.map((k) => {
    const [a, b] = [s, s + k.h * scale];
    s = b;
    const gap = k.w > 34 ? 4 : 2.6;
    const body = poly(put(a + gap / 2, k.w / 2), put(a + gap / 2, -k.w / 2), put(b - gap / 2, -k.w / 2), put(b - gap / 2, k.w / 2));
    const m = (a + b) / 2;
    // gleich dicke Fortsätze, auch wo sich die Wirbelsäule nach hinten einwölbt
    const { u } = on(m);
    const [root, tip] = [put(m, -k.w / 2 - 1), put(m, -k.w / 2 - k.d)];
    const t = k.h * 0.27;
    const along = (p: Pt, d: number): Pt => [p[0] + u[0] * d, p[1] + u[1] * d];
    const process = poly(along(root, -t), along(tip, k.tilt - t), along(tip, k.tilt + t), along(root, t));
    return { a, b, k, body, process };
  });
  const disc = (i: number): Shape => {
    const v = vertebrae[i]!;
    return poly(put(v.b - 2.6, v.k.w / 2 + 1), put(v.b - 2.6, -v.k.w / 2 - 1), put(Math.min(total, v.b + 2.6), -v.k.w / 2 - 1), put(Math.min(total, v.b + 2.6), v.k.w / 2 + 1));
  };
  const region = (from: number, to: number): Shape => {
    const part = vertebrae.slice(from, to + 1);
    return poly(...part.flatMap((v): Pt[] => [put(v.a + 1, v.k.w / 2 + 3), put(v.b - 1, v.k.w / 2 + 3)]), ...part.flatMap((v): Pt[] => [put(v.a + 1, -v.k.w / 2 - 3), put(v.b - 1, -v.k.w / 2 - 3)]).reverse());
  };
  const sacrum = blob([139, 346], [160, 338], [180, 336], [196, 352], [204, 374], [200, 396], [190, 394], [178, 376], [160, 360]);
  const tail = blob([188, 398], [200, 399], [199, 410], [191, 420], [181, 424], [181, 417], [188, 409]);
  const colors = (i: number): string => (i < 7 ? TONE.orange : i < 19 ? TONE.bone : TONE.teal);
  const body =
    vertebrae.map((v, i) => paint(v.process, colors(i), 1.6)).join('') +
    core(mid.filter((_, i) => i >= 24 && i % 24 === 0), 10, INK) +
    vertebrae.slice(0, -1).map((_, i) => paint(disc(i), TONE.blue, 1)).join('') +
    vertebrae.map((v, i) => paint(v.body, colors(i), 1.7)).join('') +
    paint(sacrum, TONE.violet, 2) + line([[158, 350], [176, 344]], 1.3) + line([[172, 362], [190, 354]], 1.3) + line([[184, 376], [200, 370]], 1.3) + paint(tail, TONE.rose, 1.8) + line([[184, 412], [195, 414]], 1.1);
  return boardOf('Wirbelsäule von der Seite', 300, 436, body, [
    zone(region(0, 6), [70, 52], [134, 62]),
    zone(region(7, 18), [92, 168], [168, 180]),
    zone(region(19, 23), [66, 262], [134, 270]),
    zone(sacrum, [94, 380], [166, 356]),
    zone(tail, [130, 416], [188, 417]),
    zone(disc(20), [66, 316], put(vertebrae[20]!.b, 12)),
    zone(vertebrae[12]!.process, [262, 144], put((vertebrae[12]!.a + vertebrae[12]!.b) / 2 + 6, -vertebrae[12]!.k.w / 2 - 16)),
  ]);
}

// ---------------------------------------------------------------- Darmzotte (6 Zonen)

function villus(): ZoneBoard {
  const cx = 160;
  /** Halbe Breite der Zotte in der Höhe y (oben rund). */
  const contour = (half: number, top: number): Pt[] => {
    const pts: Pt[] = [];
    for (let y = 312; y > top + half; y -= 14) pts.push([cx - half - (y > 280 ? (y - 280) * 0.5 : 0), y]);
    for (let w = 180; w <= 360; w += 15) pts.push([cx + half * Math.cos((w * Math.PI) / 180), top + half + half * Math.sin((w * Math.PI) / 180)]);
    return [...pts, ...pts.slice(0, -13).reverse().map(([x, y]) => [2 * cx - x, y] as const)];
  };
  const [outside, skin, inside] = [contour(69, 25), contour(64, 30), contour(43, 51)];
  const wall = poly(...skin, ...[...inside].reverse());
  const brush = poly(...outside, ...[...skin].reverse());
  const lymph = tube([[160, 100], [160, 200], [160, 356]], 17);
  const artery: Pt[] = [[26, 344], [92, 342], [128, 330], [130, 290], [130, 220]];
  const vein: Pt[] = [[294, 344], [228, 342], [192, 330], [190, 290], [190, 220]];
  const net: Pt[][] = [
    [[130, 226], [128, 180], [130, 134], [142, 96], [160, 82], [178, 96], [190, 134], [192, 180], [190, 226]],
    [[128, 190], [144, 176], [160, 184], [176, 172], [192, 186]], [[129, 148], [146, 138], [160, 146], [176, 136], [191, 148]], [[136, 112], [150, 116], [166, 110], [184, 114]], [[130, 226], [146, 214], [162, 222], [178, 212], [190, 226]],
  ];
  const body =
    paint(poly([0, 312], [76, 312], [90, 306], [230, 306], [244, 312], [320, 312], [320, 372], [0, 372]), TONE.pink, 0) + line([[0, 312], [76, 312]], 2) + line([[244, 312], [320, 312]], 2) +
    paint(brush, '#8a5a3c', 1.2) + skin.slice(1, -1).map((p, i) => straight([p, outside[i + 1]!], 1.4, TONE.cream)).join('') +
    paint(poly(...skin), TONE.orange, 2) + paint(poly(...inside), '#f3dfcf', 2) + paint(poly([117, 300], [203, 300], [212, 316], [108, 316]), '#f3dfcf', 0) + paint(poly([84, 312], [236, 312], [236, 326], [84, 326]), TONE.pink, 0) +
    skin.map((p, i) => straight([p, inside[i]!], 1.5)).join('') +
    skin.slice(0, -1).map((p, i) => {
      const [q, a, b] = [skin[i + 1]!, inside[i]!, inside[i + 1]!];
      return paint(oval((p[0] + q[0]) * 0.2 + (a[0] + b[0]) * 0.3, (p[1] + q[1]) * 0.2 + (a[1] + b[1]) * 0.3, 3), TONE.redDeep, 0.8);
    }).join('') +
    paint(lymph, TONE.yellow, 2) + paint(oval(160, 100, 8.5, 6), TONE.yellow, 0) + line([[151.5, 101], [154, 95], [160, 93], [166, 95], [168.5, 101]], 2) +
    net.map((l) => rim(l, 3)).join('') + net.map((l, i) => core(l, 3, i % 2 ? TONE.violet : TONE.rose)).join('') +
    pipes([{ pts: artery, w: 9 }], TONE.red) + pipes([{ pts: vein, w: 9 }], TONE.blueDeep);
  return boardOf('Darmzotte im Längsschnitt', 320, 372, body, [
    zone(brush, [252, 60], [218, 66]),
    zone(wall, [46, 150], [104, 160]),
    zone(blob([126, 226], [123, 180], [125, 134], [138, 92], [160, 76], [182, 92], [195, 134], [197, 180], [194, 226], [160, 230]), [270, 128], [191, 142]),
    zone(poly([151, 232], [169, 232], [169, 356], [151, 356]), [276, 236], [165, 262]),
    zone(tube(artery, 13), [46, 296], [74, 343]),
    zone(tube(vein, 13), [280, 296], [248, 343]),
  ]);
}

// ---------------------------------------------------------------- Armmuskeln (8 Zonen)

function armMuscles(): ZoneBoard {
  const skin = blob([70, 40], [110, 16], [150, 30], [176, 70], [190, 120], [186, 168], [196, 194], [250, 196], [300, 192], [340, 190], [350, 210], [338, 228], [290, 236], [220, 252], [150, 272], [104, 274], [78, 250], [62, 200], [50, 140], [50, 84]);
  const humerus = poly([106, 60], [112, 48], [126, 46], [136, 56], [134, 70], [128, 82], [130, 190], [140, 206], [142, 222], [130, 230], [112, 230], [104, 220], [106, 206], [114, 190], [112, 84]);
  const blade = blob([54, 24], [78, 20], [104, 28], [114, 40], [106, 56], [96, 60], [90, 84], [78, 104], [66, 84], [58, 54]);
  const radius = poly([136, 206], [148, 202], [160, 208], [210, 212], [270, 206], [282, 202], [288, 210], [284, 218], [270, 218], [210, 224], [160, 220], [146, 222], [136, 218]);
  const ulna = poly([96, 224], [106, 224], [114, 234], [128, 236], [142, 228], [150, 232], [210, 234], [272, 224], [282, 224], [284, 230], [274, 234], [212, 246], [148, 250], [112, 254], [98, 246]);
  const biceps = blob([132, 70], [146, 78], [162, 104], [168, 134], [164, 164], [156, 180], [148, 176], [140, 156], [136, 130], [134, 98]);
  const triceps = blob([104, 74], [108, 100], [108, 140], [104, 176], [98, 200], [90, 198], [80, 174], [74, 140], [78, 104], [92, 80]);
  const lowTendon: Pt[] = [[152, 176], [154, 192], [160, 208]];
  const backTendon: Pt[] = [[94, 196], [94, 212], [100, 230]];
  const finger = (y: number, bend: number): string => line([[300, 212], [322, y], [342, y + bend]], 9) + line([[300, 212], [322, y], [342, y + bend]], 5.6, TONE.bone);
  const body =
    paint(skin, TONE.skin, 2.4, 'fill-opacity="0.4"') +
    [200, 208, 216, 222].map((y, i) => finger(y, i)).join('') + paint(blob([284, 204], [298, 202], [306, 210], [304, 222], [290, 228], [282, 220]), TONE.bone, 1.8) +
    paint(blade, TONE.bone, 2) + paint(ulna, '#cdbb92', 2) + paint(humerus, TONE.bone, 2) + paint(radius, TONE.bone, 2) +
    pipes([{ pts: [[134, 74], [130, 60], [122, 44], [110, 36]], w: 5 }, { pts: lowTendon, w: 6 }, { pts: backTendon, w: 6 }, { pts: [[98, 80], [100, 66], [102, 54]], w: 5 }], TONE.white) +
    paint(biceps, TONE.red, 2) + [0, 7, 14].map((d) => line([[137 + d * 0.5, 88 + d], [142 + d, 126], [147 + d * 0.5, 166 - d * 0.3]], 1.4, '#8f3a35')).join('') +
    paint(triceps, TONE.redDeep, 2) + [0, 8, 16].map((d) => line([[93 + d * 0.5, 90], [83 + d, 136], [90 + d * 0.4, 184]], 1.4, '#7d2f2b')).join('');
  return boardOf('Muskeln und Knochen im Arm', 360, 290, body, [
    zone(biceps, [232, 104], [158, 128]),
    zone(triceps, [24, 160], [84, 144]),
    zone(tube(lowTendon, 11), [216, 160], [154, 192]),
    zone(poly([113, 84], [128, 84], [129, 190], [114, 190]), [214, 48], [124, 98]),
    zone(ulna, [252, 270], [214, 240]),
    zone(radius, [286, 160], [246, 213]),
    zone(oval(124, 228, 15, 9), [72, 270], [118, 231]),
    zone(blade, [24, 40], [68, 46]),
  ]);
}

export const BODY_ZONE_BOARDS: Readonly<Record<string, ZoneBoard>> = {
  reflexbogen: reflexArc(),
  wirbelsaeule: spine(),
  darmzotte: villus(),
  armmuskeln: armMuscles(),
};
