/*
 * Bildzonen-Tafeln zum Körper des Menschen (#2006): Herz, Verdauung, Auge, Skelett u. a. Schemata wie im Schulbuch, von vorn gesehen –
 * die rechte Körperseite liegt also links im Bild. Keine Schrift im Bild. Zonenlisten und Aufruf: `docs/spiele/werkzeuge-schemata.md`.
 */
import { blob, boardOf, box, core, EDGE, INK, line, mirror, oval, paint, pipes, poly, rim, ringPart, smooth, TONE, tube, zone, type Pt, type Shape } from './zoneBoardsDraw';
import type { ZoneBoard } from './zoneBoards';

// ---------------------------------------------------------------- Herz (11 Zonen)

function heart(): ZoneBoard {
  const muscle = blob([84, 150], [74, 184], [82, 228], [112, 272], [160, 306], [214, 324], [246, 312], [268, 272], [278, 222], [280, 176], [270, 146], [236, 132], [190, 134], [130, 134]);
  const rightAtrium = blob([96, 156], [90, 178], [100, 198], [126, 203], [147, 192], [150, 168], [138, 150], [116, 146]);
  const rightVentricle = blob([102, 218], [112, 248], [142, 280], [184, 300], [200, 296], [190, 262], [178, 228], [166, 206], [150, 208], [126, 214]);
  const leftAtrium = blob([212, 156], [209, 178], [222, 194], [246, 197], [264, 184], [266, 162], [250, 148], [228, 147]);
  const leftVentricle = blob([199, 214], [204, 242], [214, 274], [230, 296], [246, 274], [257, 240], [260, 214], [240, 208], [216, 208]);
  const septum = poly([174, 208], [190, 208], [198, 240], [208, 276], [218, 304], [206, 304], [198, 266], [186, 232]);
  const aortaLine: Pt[] = [[212, 214], [188, 176], [165, 136], [153, 92], [164, 52], [198, 36], [232, 48], [247, 78], [250, 128], [250, 220], [250, 334]];
  // dicht abgetastet, damit Teilstücke genau auf der ganzen Kurve liegen
  const aortaCurve = smooth(aortaLine, false, 6);
  const trunk: Pt[] = [[160, 214], [170, 180], [188, 142], [200, 104]];
  const branch: Pt[] = [[112, 98], [150, 100], [200, 102], [250, 98], [290, 90]];
  const cavaTop: Pt[] = [[110, 40], [110, 90], [114, 156]];
  const cavaLow: Pt[] = [[110, 192], [104, 240], [104, 326]];
  const veins: Pt[][] = [[[254, 162], [282, 154], [304, 148]], [[254, 182], [282, 182], [304, 184]]];
  const flap = (pts: Pt[]): string => line(pts, 3.2, '#ffffff') + line(pts, 1.6);
  const body =
    pipes([{ pts: cavaLow, w: 20 }], TONE.blue) + paint(oval(104, 335, 11.5, 5), TONE.blueDeep, 1.8) +
    pipes([{ pts: aortaLine, w: 24 }], TONE.red) + paint(oval(250, 343, 13.5, 5), TONE.redDeep, 1.8) +
    paint(muscle, TONE.pink, 2.5) +
    pipes([{ pts: cavaTop, w: 22 }], TONE.blue) + paint(oval(110, 32, 12.5, 5), TONE.blueDeep, 1.8) +
    pipes(veins.map((pts) => ({ pts, w: 13 })), TONE.red) + paint(oval(309, 147, 3.6, 8), TONE.redDeep, 1.8) + paint(oval(309, 184, 3.6, 8), TONE.redDeep, 1.8) +
    paint(leftAtrium, TONE.red) +
    paint(leftVentricle, TONE.red) +
    paint(rightAtrium, TONE.blue) +
    paint(rightVentricle, TONE.blue) +
    // offene Übergänge der Gefäße und Venen in die Höhlen
    core([[111, 140], [115, 170]], 22, TONE.blue) +
    core([[243, 165], [262, 160]], 13, TONE.red) +
    core([[243, 182], [262, 182]], 13, TONE.red) +
    core([[126, 194], [128, 222]], 22, TONE.blue) +
    core([[240, 188], [240, 222]], 22, TONE.red) +
    // aufsteigende Aorta liegt vor dem Herzmuskel, der absteigende Teil dahinter
    pipes([{ pts: aortaCurve.slice(0, 25), w: 24 }], TONE.red) + core(aortaCurve.slice(18, 44), 24, TONE.red) +
    core([[216, 222], [224, 236]], 27, TONE.red) +
    pipes([{ pts: trunk, w: 22 }, { pts: branch, w: 16 }], TONE.blue) +
    core([[157, 222], [148, 246]], 27, TONE.blue) +
    paint(oval(104, 98, 3.6, 9.5), TONE.blueDeep, 1.8) + paint(oval(296, 88, 3.6, 9.5), TONE.blueDeep, 1.8) +
    // Segelklappen (rechts und links) und Taschenklappen
    flap([[114, 206], [118, 216], [125, 226]]) + flap([[140, 204], [137, 216], [130, 226]]) +
    flap([[228, 204], [232, 214], [238, 224]]) + flap([[253, 204], [249, 214], [242, 224]]) +
    flap([[150, 200], [153, 210], [160, 211], [162, 203]]) + flap([[162, 203], [166, 213], [173, 212], [174, 205]]) +
    flap([[193, 206], [198, 215], [204, 212], [204, 203]]) + flap([[204, 203], [211, 210], [217, 205], [214, 196]]);
  return boardOf('Herz im Längsschnitt', 340, 352, body, [
    zone(rightAtrium, [20, 150], [104, 176]),
    zone(rightVentricle, [20, 262], [134, 256]),
    zone(leftAtrium, [320, 226], [254, 178]),
    zone(leftVentricle, [320, 276], [234, 256]),
    zone(septum, [150, 328], [202, 272]),
    zone(poly([108, 202], [146, 200], [142, 228], [114, 228]), [20, 206], [117, 213]),
    zone(poly([147, 197], [178, 200], [176, 217], [147, 214]), [56, 104], [157, 206]),
    zone(tube(aortaLine.slice(2, 9), 26), [270, 24], [214, 40]),
    zone(tube(branch, 19), [320, 60], [276, 93]),
    zone(tube(veins[0]!, 16), [320, 118], [290, 151]),
    zone(tube(cavaTop.slice(0, 2).concat([[112, 134]]), 26), [50, 40], [106, 62]),
  ]);
}

// ---------------------------------------------------------------- Umriss von Kopf (Profil nach links) und Rumpf

const TORSO: Pt[] = [
  [166, 12], [134, 20], [122, 42], [120, 56], [108, 72], [119, 78], [116, 88], [122, 94], [122, 106], [140, 113], [148, 124], [142, 138], [100, 146], [76, 166],
  [72, 220], [82, 290], [74, 360], [78, 432], [262, 432], [266, 360], [258, 290], [268, 220], [264, 166], [240, 146], [204, 138], [198, 116], [214, 84], [216, 48], [198, 20],
];

// ---------------------------------------------------------------- Verdauungsorgane (10 Zonen)

function digestion(): ZoneBoard {
  const mouth = blob([121, 84], [138, 78], [160, 80], [170, 90], [160, 98], [140, 98], [124, 92]);
  const gullet: Pt[] = [[166, 90], [174, 112], [176, 150], [182, 184], [200, 202]];
  const stomach = blob([196, 196], [204, 182], [224, 172], [244, 184], [250, 212], [236, 238], [208, 252], [180, 252], [166, 246], [168, 234], [186, 230], [200, 216]);
  const liver = blob([90, 212], [100, 188], [128, 178], [164, 180], [188, 192], [176, 208], [150, 222], [124, 236], [100, 242]);
  const gall = blob([132, 226], [142, 224], [146, 236], [142, 248], [133, 250], [128, 240]);
  const pancreas = blob([152, 266], [164, 258], [192, 260], [226, 246], [250, 240], [246, 252], [220, 266], [190, 276], [162, 280]);
  const duodenum: Pt[] = [[170, 241], [152, 248], [143, 266], [146, 288], [166, 300]];
  const gut: Pt[] = [[158, 298], [184, 304], [212, 300], [216, 314], [180, 319], [138, 314], [136, 330], [176, 335], [216, 330], [214, 346], [178, 351], [140, 346], [140, 362], [174, 367], [206, 362]];
  const ileum: Pt[] = [[142, 361], [128, 362], [114, 362]];
  const colon: Pt[] = [[108, 372], [106, 340], [104, 306], [114, 290], [150, 292], [190, 288], [230, 284], [244, 294], [244, 340], [242, 372], [224, 390], [196, 384], [182, 392], [172, 406], [170, 422]];
  const caecum = blob([95, 366], [94, 386], [106, 396], [120, 386], [121, 366]);
  const appendix: Pt[] = [[108, 392], [106, 406], [114, 414]];
  const body =
    paint(blob(...TORSO), TONE.skin, 2.5, 'fill-opacity="0.35"') +
    paint(mouth, TONE.red) +
    pipes([{ pts: gullet, w: 10 }], TONE.pink) +
    paint(stomach, TONE.pink) +
    pipes([{ pts: colon.slice(0, 11), w: 20 }, { pts: colon.slice(10), w: 15 }], TONE.brown) +
    pipes([{ pts: appendix, w: 6 }], TONE.brown) +
    paint(caecum, TONE.brown) +
    pipes([{ pts: ileum, w: 11 }, { pts: duodenum, w: 12 }, { pts: gut, w: 11 }], TONE.orange) +
    paint(pancreas, TONE.yellow) +
    paint(liver, TONE.redDeep) +
    paint(gall, TONE.green) +
    paint(oval(170, 429, 8, 4), INK, 1.5);
  return boardOf('Verdauungsorgane', 340, 440, body, [
    zone(mouth, [50, 60], [136, 88]),
    zone(tube(gullet, 14), [300, 110], [176, 142]),
    zone(liver, [20, 180], [112, 208]),
    zone(gall, [20, 236], [137, 240]),
    zone(stomach, [320, 180], [232, 206]),
    zone(pancreas, [320, 236], [236, 252]),
    zone(blob([132, 300], [150, 290], [184, 296], [218, 292], [224, 320], [222, 348], [212, 370], [174, 376], [134, 368], [130, 336]), [176, 333]),
    zone(tube(colon.slice(2, 11), 24), [320, 330], [244, 332]),
    zone(caecum, [20, 370], [106, 382]),
    zone(oval(170, 428, 14, 8), [262, 408], [173, 428]),
  ]);
}

// ---------------------------------------------------------------- Auge (12 Zonen)

function eye(): ZoneBoard {
  const [cx, cy] = [185, 150];
  const flip = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [x, 2 * cy - y] as const);
  const at = (r: number, deg: number): Pt => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const sclera = ringPart(cx, cy, 90, 99, -140, 140, 22);
  const choroid = ringPart(cx, cy, 82, 90, -138, 138, 22);
  const retina = ringPart(cx, cy, 73, 82, -118, 118, 20);
  const cornea = blob([110, 86], [90, 106], [76, 132], [73, 150], [76, 168], [90, 194], [110, 214], [115, 206], [98, 188], [85, 166], [82, 150], [85, 134], [98, 112], [115, 94]);
  const muscle: Pt[] = [[113, 96], [126, 86], [141, 84], [142, 96], [130, 110], [119, 110]];
  const irisTop: Pt[] = [[116, 104], [122, 109], [114, 124], [109, 136], [104, 134], [108, 118]];
  const lens = oval(134, 150, 14, 31);
  const nerve: Pt[] = [at(84, 22), at(112, 23), [322, 212]];
  const inner = ringPart(cx, cy, 0, 74, -179.9, 179.9, 40);
  const blind = ringPart(cx, cy, 70, 84, 15, 29, 4);
  const yellow = ringPart(cx, cy, 72, 83, -7, 7, 4);
  const body =
    pipes([{ pts: nerve, w: 22 }], TONE.yellow) +
    // Glaskörper und vordere Kammern
    `<circle cx="${cx}" cy="${cy}" r="82" fill="${TONE.teal}" fill-opacity="0.22"/>` +
    paint(blob([110, 90], [84, 118], [76, 150], [84, 182], [110, 210], [122, 150]), TONE.blue, 0, 'fill-opacity="0.25"') +
    paint(sclera, TONE.white) + paint(choroid, TONE.redDeep) + paint(retina, TONE.orange) +
    core([at(83, 22), at(104, 22.7)], 19, TONE.yellow) +
    [-5, 0, 5].map((d) => line([[268, 183 + d], [286, 191 + d], [318, 211 + d]], 1)).join('') +
    paint(ringPart(cx, cy, 74, 82, -8, 8), '#f3dc6b', 1.8) +
    paint(cornea, '#b9d6ea') +
    [[126, 104, 131, 121], [132, 100, 136, 120]].map(([a, b, c, d]) => line([[a!, b!], [c!, d!]], 1.4, EDGE) + line([[a!, 300 - b!], [c!, 300 - d!]], 1.4, EDGE)).join('') +
    paint(blob(...muscle), TONE.red) + paint(blob(...flip(muscle)), TONE.red) +
    paint(blob(...irisTop), TONE.greenDeep) + paint(blob(...flip(irisTop)), TONE.greenDeep) +
    paint(lens, '#cfe3ee');
  return boardOf('Auge im Schnitt', 340, 300, body, [
    zone(cornea, [20, 150], [77, 150]),
    zone(blob(...irisTop), [36, 62], [111, 124]),
    zone(box(98, 137, 16, 26), [36, 236], [106, 152]),
    zone(lens, [92, 24], [134, 134]),
    zone(blob(...flip(muscle)), [92, 276], [130, 204]),
    zone(oval(204, 150, 48, 54), [200, 150]),
    zone(retina, [170, 24], at(77, -88)),
    zone(choroid, [226, 24], at(86, -64)),
    zone(sclera, [284, 40], at(95, -44)),
    zone(yellow, [320, 116], at(79, 0)),
    zone(blind, [214, 276], at(77, 22)),
    zone(tube([at(102, 22.5), [300, 197], [322, 212]], 26), [300, 262], [302, 203]),
  ]);
}

// ---------------------------------------------------------------- Skelett (12 Zonen)

/** Röhrenknochen von a nach b: Schaft und verdickte Enden. */
function bone(a: Pt, b: Pt, w: number, head = w * 0.85): { svg: string; shape: Shape } {
  const ends = (r: number, color: string): string => [a, b].map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="${color}"/>`).join('');
  return { svg: rim([a, b], w) + ends(head + 2, INK) + ends(head, TONE.bone) + core([a, b], w, TONE.bone), shape: tube([a, b], w + 6, w + 6, 1) };
}

function skeleton(): ZoneBoard {
  const axis = 170;
  const both = (draw: (m: (pts: Pt[]) => Pt[]) => string): string => draw((p) => p) + draw((p) => mirror(axis, p));
  const pairOf = (a: Pt, b: Pt, w: number): string => both((m) => bone(m([a])[0]!, m([b])[0]!, w).svg);
  const skull = blob([170, 10], [150, 16], [145, 34], [151, 50], [156, 62], [170, 68], [184, 62], [189, 50], [195, 34], [190, 16]);
  const clavicle: Pt[] = [[166, 94], [146, 92], [120, 88]];
  const ribs: Pt[][] = Array.from({ length: 8 }, (_, i) => {
    const y = 100 + i * 10;
    const out = [24, 30, 34, 36, 37, 37, 35, 32][i]!;
    const end = Math.min(y + 14, 152 + (i - 4) * 9);
    const front = i < 5 ? 6 : 6 + (i - 4) * 6;
    if (i > 5) return [[axis - 4, y - 4], [axis - out + 8, y - 1], [axis - out + 1, y + 9], [axis - out + 5, y + 18]] as Pt[];
    return [[axis - 4, y - 4], [axis - out + 6, y - 2], [axis - out, y + 9], [axis - out + 9, y + 18], [axis - front, Math.min(end + 4, y + 18)]] as Pt[];
  });
  const pelvis = blob([170, 226], [152, 214], [128, 206], [120, 218], [128, 238], [142, 246], [150, 262], [164, 264], [170, 256], [176, 264], [190, 262], [198, 246], [212, 238], [220, 218], [212, 206], [188, 214]);
  const vertebrae = Array.from({ length: 16 }, (_, i) => box(axis - 6 - (i > 10 ? 1.5 : 0), 70 + i * 9.4, 12 + (i > 10 ? 3 : 0), 7.6));
  const humerus = bone([113, 98], [103, 172], 7);
  const ulna = bone([107, 181], [99, 246], 4.5, 4.5);
  const radius = bone([94, 188], [84, 244], 4.5, 4.5);
  const femur = bone([138, 246], [150, 336], 9);
  const tibia = bone([153, 358], [153, 436], 8, 7);
  const fibula = bone([139, 362], [142, 436], 3.5, 4);
  const hand: Pt[][] = [[[90, 252], [84, 274], [80, 288]], [[91, 253], [89, 277], [87, 292]], [[93, 253], [94, 277], [94, 291]], [[95, 253], [98, 274], [100, 286]], [[88, 251], [77, 262], [72, 272]]];
  const foot = blob([146, 444], [160, 444], [161, 454], [150, 464], [130, 465], [128, 459], [140, 452]);
  const body =
    vertebrae.map((v) => paint(v, TONE.bone, 1.5)).join('') +
    both((m) => ribs.map((r) => rim(m(r), 3.6) + core(m(r), 3.6, TONE.bone)).join('')) +
    paint(blob([165, 98], [175, 98], [174, 116], [174, 148], [170, 158], [166, 148], [166, 116]), TONE.bone, 1.6) +
    // Schulterblätter hinter den Rippen angedeutet
    both((m) => paint(blob(...m([[118, 92], [134, 98], [131, 122], [124, 128], [118, 110]])), TONE.bone, 1.4)) +
    both((m) => rim(m(clavicle), 5) + core(m(clavicle), 5, TONE.bone)) +
    paint(pelvis, TONE.bone) +
    both((m) => paint(blob(...m([[150, 246], [158, 246], [161, 254], [154, 257]])), INK, 0, 'fill-opacity="0.45"')) +
    paint(blob([162, 220], [178, 220], [175, 240], [170, 248], [165, 240]), TONE.bone, 1.4) +
    pairOf([113, 98], [103, 172], 7) + pairOf([107, 181], [99, 246], 4.5) + pairOf([94, 188], [84, 244], 4.5) +
    both((m) => hand.map((f) => rim(m(f), 2.2)).join('') + hand.map((f) => core(m(f), 2.2, TONE.bone)).join('')) +
    pairOf([138, 246], [150, 336], 9) + pairOf([139, 362], [142, 436], 3.5) + pairOf([153, 358], [153, 436], 8) +
    both((m) => paint(oval(m([[151, 347]])[0]![0], 347, 7, 7.5), TONE.cream, 2)) +
    both((m) => paint(blob(...m(foot.mask.kind === 'polygon' ? foot.mask.points.filter((_, i) => i % 2 === 0) : [])), TONE.bone, 1.8)) +
    paint(skull, TONE.bone) +
    [160, 180].map((x) => paint(oval(x, 38, 6, 6.5), INK, 0, 'fill-opacity="0.6"')).join('') +
    paint(poly([170, 44], [166, 51], [174, 51]), INK, 0, 'fill-opacity="0.6"') +
    line([[161, 58], [179, 58]], 1.6) + [165, 170, 175].map((x) => line([[x, 56], [x, 60.5]], 1.1)).join('');
  const rightRibs = blob([180, 98], [198, 100], [208, 118], [210, 150], [207, 176], [196, 182], [186, 172], [180, 160]);
  return boardOf('Skelett des Menschen', 340, 474, body, [
    zone(skull, [250, 30], [184, 28]),
    zone(tube(clavicle, 9), [50, 60], [140, 91]),
    zone(rightRibs, [320, 130], [203, 142]),
    zone(box(161, 164, 18, 50), [320, 200], [172, 196]),
    zone(humerus.shape, [30, 114], [108, 132]),
    zone(ulna.shape, [30, 162], [106.4, 184]),
    zone(radius.shape, [30, 218], [89, 218]),
    zone(pelvis, [320, 256], [206, 226]),
    zone(femur.shape, [50, 310], [145, 300]),
    zone(oval(151, 347, 9, 9.5), [50, 358], [150, 347]),
    zone(tibia.shape, [240, 400], [155, 400]),
    zone(fibula.shape, [50, 410], [140, 404]),
  ]);
}

// ---------------------------------------------------------------- Atmungsorgane (8 Zonen)

function breathing(): ZoneBoard {
  const trunkLine: Pt[] = [...TORSO.slice(0, 15), [74, 290], [80, 352], [260, 352], [266, 290], ...TORSO.slice(21)];
  const nose = blob([112, 71], [122, 58], [140, 52], [158, 54], [167, 64], [160, 73], [140, 76], [122, 76]);
  const mouth = blob([121, 86], [138, 82], [156, 84], [160, 90], [140, 97], [124, 93]);
  const throat: Pt[] = [[166, 66], [171, 84], [170, 104]];
  const windpipe: Pt[] = [[170, 126], [170, 160], [170, 198]];
  const lungR = blob([146, 164], [126, 166], [106, 188], [92, 226], [84, 272], [84, 306], [104, 304], [130, 294], [152, 292], [156, 262], [154, 226], [153, 190]);
  const lungL = blob([194, 164], [214, 166], [234, 188], [248, 226], [256, 272], [256, 306], [236, 304], [212, 294], [206, 280], [196, 264], [188, 240], [186, 210], [187, 186]);
  const diaphragm: Pt[] = [[80, 324], [104, 314], [134, 306], [160, 308], [172, 314], [186, 308], [210, 306], [238, 314], [260, 324]];
  const bronchi: { pts: Pt[]; w: number }[] = [
    { pts: [[170, 194], [152, 208], [130, 224]], w: 9 }, { pts: [[170, 194], [190, 208], [212, 222]], w: 9 },
    { pts: [[134, 221], [120, 214], [110, 206]], w: 5 }, { pts: [[132, 223], [116, 240], [104, 262]], w: 5 }, { pts: [[132, 223], [134, 246], [128, 272]], w: 5 },
    { pts: [[208, 220], [222, 212], [230, 204]], w: 5 }, { pts: [[210, 221], [226, 240], [238, 262]], w: 5 }, { pts: [[210, 221], [212, 246], [222, 274]], w: 5 },
  ];
  const sacs: Pt[] = [[280, 92], [296, 86], [308, 97], [272, 107], [288, 106], [303, 113], [284, 121]];
  const body =
    paint(blob(...trunkLine), TONE.skin, 2.5, 'fill-opacity="0.35"') +
    paint(mouth, TONE.pink, 1.5, 'fill-opacity="0.6"') +
    paint(nose, TONE.blue) +
    pipes([{ pts: throat, w: 11 }], TONE.pink) +
    paint(lungR, TONE.pink) + paint(lungL, TONE.pink) +
    line([[90, 236], [120, 246], [153, 236]], 1.4) + line([[100, 256], [124, 276], [138, 293]], 1.4) + line([[190, 244], [220, 256], [252, 262]], 1.4) +
    pipes([...bronchi, { pts: windpipe, w: 12 }], TONE.blue) +
    Array.from({ length: 8 }, (_, i) => line([[164, 134 + i * 7.4], [170, 136 + i * 7.4], [176, 134 + i * 7.4]], 1.5)).join('') +
    paint(poly([161, 106], [179, 106], [181, 116], [177, 127], [163, 127], [159, 116]), TONE.yellow) +
    pipes([{ pts: diaphragm, w: 7 }], TONE.redDeep) +
    // Lupe mit Lungenbläschen
    line([[236, 210], [258, 130]], 1.4, EDGE) + `<circle cx="236" cy="210" r="5" fill="none" stroke="${INK}" stroke-width="1.6"/>` +
    paint(oval(288, 100, 38, 38), TONE.white, 2.2) +
    pipes([{ pts: [[266, 72], [276, 84], [288, 98]], w: 6 }], TONE.blue) +
    sacs.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10.5" fill="${INK}"/>`).join('') + sacs.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8.8" fill="${TONE.pink}"/>`).join('') +
    line([[274, 116], [286, 112], [294, 100], [306, 104]], 2.4, TONE.redDeep) + line([[280, 98], [292, 94], [300, 104], [296, 118]], 2.4, TONE.blueDeep);
  return boardOf('Atmungsorgane', 340, 360, body, [
    zone(nose, [50, 40], [130, 65]),
    zone(tube(throat, 15), [230, 30], [171, 84]),
    zone(poly([161, 106], [179, 106], [181, 116], [177, 127], [163, 127], [159, 116]), [50, 110], [164, 116]),
    zone(tube(windpipe, 16, 16, 2), [30, 160], [168, 156]),
    zone(tube(bronchi[0]!.pts, 13), [30, 214], [148, 211]),
    zone(lungR, [30, 270], [98, 278]),
    zone(blob([272, 88], [296, 76], [318, 95], [313, 118], [286, 132], [264, 114]), [312, 30], [297, 88]),
    zone(tube(diaphragm, 11, 11, 2), [312, 290], [248, 318]),
  ]);
}

// ---------------------------------------------------------------- Ohr (10 Zonen)

function ear(): ZoneBoard {
  const pinna = blob([92, 62], [70, 48], [46, 58], [36, 88], [44, 124], [52, 152], [58, 182], [74, 192], [86, 176], [88, 154], [98, 144], [98, 118], [90, 100], [96, 80]);
  const canal = blob([88, 118], [110, 124], [140, 122], [172, 118], [172, 152], [140, 148], [110, 148], [88, 148]);
  const cavity = blob([172, 112], [180, 90], [204, 82], [230, 90], [240, 112], [240, 150], [228, 168], [200, 172], [180, 162], [172, 150]);
  const drum = blob([169, 110], [175, 112], [181, 134], [177, 158], [171, 160], [174, 134]);
  const hammer = blob([190, 92], [182, 98], [184, 110], [188, 118], [182, 132], [179, 142], [186, 144], [194, 124], [199, 112], [200, 98]);
  const anvil = blob([202, 96], [200, 108], [206, 116], [212, 128], [212, 142], [218, 142], [220, 126], [218, 112], [216, 98]);
  const stirrup = blob([216, 138], [222, 132], [238, 126], [242, 130], [242, 152], [238, 156], [222, 148]);
  const canals: Pt[][] = [[[250, 118], [238, 92], [246, 64], [264, 58], [272, 82], [262, 114]], [[258, 116], [274, 88], [296, 76], [308, 90], [296, 110], [268, 122]], [[254, 122], [262, 104], [286, 98], [300, 112], [290, 126], [264, 128]]];
  const spiral: Pt[] = [[252, 140], [272, 138], [296, 146], [306, 166], [294, 188], [272, 192], [258, 178], [262, 162], [278, 157], [289, 167], [282, 178], [273, 173]];
  const nerve: Pt[] = [[298, 158], [318, 146], [346, 136]];
  const duct: Pt[] = [[214, 164], [230, 192], [252, 218], [270, 246]];
  const body =
    paint(blob([88, 62], [140, 42], [220, 30], [310, 36], [342, 70], [346, 140], [340, 214], [300, 240], [220, 236], [140, 216], [92, 190], [84, 126]), TONE.skin, 1.6, 'fill-opacity="0.35"') +
    paint(pinna, TONE.skin) + line([[84, 72], [62, 66], [52, 88], [60, 122], [70, 148]], 2) + line([[86, 92], [72, 96], [74, 118]], 2) +
    paint(canal, TONE.brown) +
    pipes([{ pts: duct, w: 12 }], TONE.teal) +
    paint(cavity, '#cfe0de') + core([[212, 158], [222, 180]], 12, TONE.teal) +
    pipes([{ pts: nerve, w: 11 }], TONE.yellow) +
    pipes([{ pts: canals[0]!, w: 7 }], TONE.violet) + pipes([{ pts: canals[1]!, w: 7 }], TONE.violet) + pipes([{ pts: canals[2]!, w: 7 }], TONE.violet) +
    paint(blob([242, 116], [262, 112], [272, 126], [266, 146], [248, 150], [241, 134]), TONE.violet) +
    pipes([{ pts: spiral, w: 12 }], TONE.pink) +
    paint(drum, TONE.red) + paint(hammer, TONE.bone) + paint(anvil, TONE.cream) + paint(stirrup, TONE.bone) + paint(blob([224, 141], [236, 135], [236, 148]), '#cfe0de', 1.4);
  return boardOf('Ohr im Schnitt', 360, 270, body, [
    zone(pinna, [26, 36], [48, 76]),
    zone(canal, [120, 246], [126, 138]),
    zone(drum, [172, 246], [176, 152]),
    zone(hammer, [130, 24], [188, 102]),
    zone(anvil, [184, 24], [209, 104]),
    zone(stirrup, [224, 246], [234, 152]),
    zone(blob([236, 60], [264, 50], [280, 74], [308, 72], [314, 92], [304, 128], [266, 130], [242, 116]), [250, 24], [262, 62]),
    zone(blob([250, 134], [280, 132], [306, 146], [313, 168], [300, 194], [272, 200], [254, 186]), [334, 206], [298, 180]),
    zone(tube(nerve, 15), [336, 60], [328, 143]),
    zone(tube(duct, 16), [310, 250], [256, 224]),
  ]);
}

// ---------------------------------------------------------------- Gelenk (6 Zonen)

function joint(): ZoneBoard {
  const upper = blob([144, 10], [196, 10], [194, 50], [204, 84], [216, 112], [204, 138], [170, 150], [136, 138], [124, 112], [136, 84], [146, 50]);
  const lower = blob([144, 290], [142, 250], [128, 220], [108, 200], [102, 176], [124, 186], [146, 194], [170, 197], [194, 194], [216, 186], [238, 176], [232, 200], [212, 220], [198, 250], [196, 290]);
  const cartTop = blob([121, 112], [120, 128], [136, 146], [170, 157], [204, 146], [220, 128], [219, 112], [204, 130], [170, 142], [136, 130]);
  const cartLow = blob([100, 172], [104, 184], [134, 198], [170, 204], [206, 198], [236, 184], [240, 172], [212, 180], [170, 188], [128, 180]);
  const gap = blob([112, 112], [126, 126], [142, 142], [170, 150], [198, 142], [214, 126], [228, 112], [242, 146], [240, 176], [206, 188], [170, 192], [134, 188], [100, 176], [98, 146]);
  const capsule: Pt[] = [[134, 92], [106, 108], [90, 144], [94, 184], [116, 214]];
  const right = mirror(170, capsule);
  const bandLine: Pt[] = [[208, 78], [250, 104], [266, 146], [256, 196], [208, 236]];
  const body =
    paint(gap, '#9cc7e0', 0) +
    paint(upper, TONE.bone, 2.2) + paint(lower, TONE.bone, 2.2) +
    paint(cartTop, TONE.teal) + paint(cartLow, TONE.teal) +
    pipes([{ pts: capsule, w: 8 }], TONE.pink) + pipes([{ pts: right, w: 8 }], TONE.pink) +
    pipes([{ pts: bandLine, w: 10 }], TONE.brown);
  return boardOf('Gelenk im Schnitt', 340, 300, body, [
    zone(poly([136, 84], [204, 84], [212, 98], [216, 112], [204, 131], [170, 143], [136, 131], [124, 112], [128, 98]), [290, 40], [184, 100]),
    zone(poly([106, 181], [128, 188], [150, 194], [170, 197], [190, 194], [212, 188], [234, 181], [232, 200], [212, 220], [128, 220], [108, 200]), [290, 270], [190, 209]),
    zone(cartTop, [40, 70], [136, 139]),
    zone(blob([116, 132], [140, 153], [170, 163], [200, 153], [224, 132], [236, 156], [230, 172], [206, 178], [170, 184], [134, 178], [110, 172], [104, 156]), [40, 230], [122, 158]),
    zone(tube(capsule, 13), [36, 150], [91, 150]),
    zone(tube(bandLine, 15), [314, 150], [265, 150]),
  ]);
}

// ---------------------------------------------------------------- Zahn (7 Zonen)

function tooth(): ZoneBoard {
  const dentin = blob([112, 84], [130, 74], [150, 84], [170, 88], [190, 84], [210, 74], [228, 84], [236, 116], [230, 150], [224, 190], [214, 240], [202, 288], [192, 286], [186, 240], [178, 204], [170, 192], [162, 204], [154, 240], [148, 286], [138, 288], [126, 240], [116, 190], [110, 150], [104, 116]);
  const enamel = blob([98, 150], [90, 116], [96, 78], [120, 56], [146, 64], [170, 72], [194, 64], [220, 56], [244, 78], [250, 116], [242, 150], [233, 146], [236, 114], [226, 90], [208, 80], [190, 90], [170, 94], [150, 90], [132, 80], [114, 90], [104, 114], [107, 146]);
  const pulp = blob([140, 116], [146, 122], [170, 128], [194, 122], [200, 116], [206, 136], [204, 170], [200, 220], [197, 280], [193, 280], [190, 220], [182, 178], [170, 168], [158, 178], [150, 220], [147, 280], [143, 280], [140, 220], [136, 170], [134, 136]);
  const cementL = blob([101, 154], [107, 152], [116, 192], [128, 242], [139, 288], [136, 294], [122, 244], [108, 194]);
  const cementR = blob(...mirror(170, [[101, 154], [107, 152], [116, 192], [128, 242], [139, 288], [136, 294], [122, 244], [108, 194]]));
  const jaw = poly([50, 200], [104, 196], [118, 244], [134, 300], [152, 300], [160, 244], [170, 212], [180, 244], [188, 300], [206, 300], [222, 244], [236, 196], [290, 200], [290, 326], [50, 326]);
  const gumL = blob([50, 172], [72, 158], [92, 148], [99, 156], [106, 194], [104, 202], [50, 206]);
  const gumR = blob(...mirror(170, [[50, 172], [72, 158], [92, 148], [99, 156], [106, 194], [104, 202], [50, 206]]));
  const body =
    // Wurzelhaut: schmaler Spalt zwischen Zahn und Knochen
    paint(box(102, 170, 136, 130), '#e9c4bd', 0) +
    paint(jaw, TONE.bone) + [[70, 240], [92, 268], [72, 300], [112, 306], [250, 236], [268, 270], [240, 300], [170, 280], [172, 310], [104, 232]].map(([x, y]) => paint(oval(x!, y!, 4, 3), TONE.brown, 0, 'opacity="0.7"')).join('') +
    paint(gumL, TONE.pink) + paint(gumR, TONE.pink) +
    paint(cementL, TONE.brown, 1.6) + paint(cementR, TONE.brown, 1.6) +
    paint(dentin, TONE.yellow) +
    paint(pulp, TONE.pink) +
    [[145, 1], [195, -1]].map(([x, s]) => line([[x! + 12 * s!, 128], [x! + 2 * s!, 170], [x! - 1 * s!, 230], [x! - 1, 318]], 2, TONE.redDeep) + line([[x! + 18 * s!, 134], [x! + 7 * s!, 176], [x! + 2 * s!, 230], [x! + 2, 318]], 2, TONE.blueDeep)).join('') +
    paint(enamel, TONE.white, 2.2);
  return boardOf('Backenzahn im Schnitt', 340, 336, body, [
    zone(enamel, [60, 40], [104, 84]),
    zone(dentin, [280, 40], [218, 108]),
    zone(pulp, [170, 26], [170, 142]),
    zone(gumR, [316, 140], [268, 176]),
    zone(cementL, [24, 220], [112, 206]),
    zone(jaw, [316, 250], [262, 252]),
    zone(poly([140, 180], [151, 180], [151, 322], [141, 322]), [90, 310], [145, 314]),
  ]);
}

// ---------------------------------------------------------------- Haut (8 Zonen)

function skin(): ZoneBoard {
  const top: Pt[] = [[50, 74], [80, 70], [110, 74], [140, 70], [170, 74], [200, 70], [230, 74], [260, 70], [290, 74]];
  const wave: Pt[] = [[290, 104], [276, 112], [262, 102], [246, 112], [230, 102], [214, 112], [198, 102], [182, 112], [166, 102], [150, 112], [134, 102], [118, 112], [102, 102], [86, 112], [70, 102], [50, 106]];
  const epi = poly(...smooth(top, false, 3), ...smooth(wave, false, 3));
  const dermis = poly(...[...wave].reverse(), [290, 206], [50, 206]);
  const fat = box(50, 206, 240, 70);
  const hair: Pt[] = [[136, 214], [128, 160], [116, 100], [98, 24]];
  const gland = blob([134, 128], [148, 122], [162, 128], [166, 144], [158, 156], [144, 156], [132, 150], [126, 142]);
  const sweat: Pt[] = [[230, 72], [226, 90], [232, 110], [228, 140], [230, 170], [228, 196]];
  const coil: Pt[] = [[228, 196], [212, 204], [214, 218], [234, 218], [246, 208], [238, 200], [222, 210], [228, 226], [244, 224]];
  const cell = (x: number, y: number): string => paint(oval(x, y, 13, 11), '#ecd488', 1.4);
  const body =
    paint(fat, TONE.yellow) + Array.from({ length: 9 }, (_, i) => cell(64 + i * 26.5, 236)).join('') + Array.from({ length: 8 }, (_, i) => cell(77 + i * 26.5, 258)).join('') +
    paint(dermis, TONE.pink) + paint(epi, TONE.skin) + line([[50, 82], [110, 82], [170, 82], [230, 82], [290, 82]], 1.2) +
    // Blutgefäße
    pipes([{ pts: [[50, 194], [110, 190], [180, 196], [290, 190]], w: 6 }, { pts: [[180, 196], [186, 160], [184, 126]], w: 3.5 }], TONE.red) + pipes([{ pts: [[50, 180], [100, 176], [182, 183], [290, 177]], w: 6 }, { pts: [[196, 183], [196, 156], [186, 126]], w: 3.5 }], TONE.blue) +
    // Haar in seiner Wurzelscheide mit Talgdrüse
    pipes([{ pts: [[138, 218], [128, 160], [114, 94], [110, 78]], w: 13 }], TONE.skin) + paint(blob([128, 208], [142, 206], [148, 218], [138, 228], [127, 220]), TONE.skin) +
    paint(gland, TONE.orange) + line(hair, 5) + line(hair, 2.2, TONE.brown) +
    // Schweißdrüse
    pipes([{ pts: sweat, w: 4 }, { pts: coil, w: 6 }], TONE.teal) +
    paint(oval(262, 128, 9, 13), TONE.violet) + [120, 126, 132].map((y) => line([[255, y + 2], [262, y], [269, y + 2]], 1.2)).join('') + line([[262, 141], [264, 160], [290, 164]], 2.4, TONE.violet);
  return boardOf('Haut im Schnitt', 340, 296, body, [
    zone(epi, [20, 60], [58, 90]),
    zone(dermis, [20, 146], [78, 146]),
    zone(fat, [20, 240], [66, 238]),
    zone(tube(hair, 9), [150, 30], [102, 42]),
    zone(gland, [206, 30], [152, 136]),
    zone(blob([204, 200], [228, 190], [252, 200], [256, 222], [240, 236], [214, 230]), [320, 256], [246, 220]),
    zone(tube([[50, 194], [110, 190], [180, 196], [290, 190]], 12, 12, 2), [320, 200], [278, 191]),
    zone(oval(262, 128, 11, 15), [320, 110], [266, 128]),
  ]);
}

// ---------------------------------------------------------------- Blutkreislauf (8 Zonen)

function circulation(): ZoneBoard {
  const lung: Pt[][] = [[[164, 70], [158, 52], [140, 38], [116, 44], [102, 74], [100, 104], [116, 112], [148, 104], [162, 96]], []];
  lung[1] = mirror(170, lung[0]!);
  const right = blob([168, 178], [140, 168], [116, 178], [110, 206], [124, 234], [150, 252], [168, 256]);
  const left = blob(...mirror(170, [[168, 178], [140, 168], [116, 178], [110, 206], [124, 234], [150, 252], [168, 256]]));
  const toLung: Pt[] = [[142, 186], [130, 156], [84, 146], [72, 110], [84, 80], [116, 76]];
  const fromLung: Pt[] = [[224, 76], [256, 80], [268, 110], [256, 146], [210, 156], [198, 186]];
  const toBody: Pt[] = [[198, 236], [232, 258], [268, 276], [272, 320], [256, 344], [222, 346]];
  const fromBody: Pt[] = [[118, 346], [84, 344], [68, 320], [72, 276], [108, 258], [142, 236]];
  const net = (y: number, a: string, b: string): string =>
    [-14, 0, 14].map((d) => line([[122, y], [140, y + d], [172, y + d]], 3, b) + line([[168, y + d], [200, y + d], [218, y]], 3, a)).join('');
  const tip = (x: number, y: number, deg: number): string => `<path d="M-7 -6L7 0L-7 6Z" transform="translate(${x} ${y}) rotate(${deg})" fill="#ffffff" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`;
  const tissue = blob([104, 346], [116, 322], [170, 314], [224, 322], [236, 346], [224, 370], [170, 378], [116, 370]);
  const body =
    paint(blob(...lung[0]!), TONE.pink) + paint(blob(...lung[1]!), TONE.pink) + paint(tissue, TONE.skin) +
    pipes([{ pts: toLung, w: 13 }], TONE.blue) + pipes([{ pts: fromBody, w: 13 }], TONE.blue) + pipes([{ pts: fromLung, w: 13 }], TONE.red) + pipes([{ pts: toBody, w: 13 }], TONE.red) +
    net(76, TONE.redDeep, TONE.blueDeep) + net(346, TONE.redDeep, TONE.blueDeep) +
    paint(right, TONE.blue, 2.4) + paint(left, TONE.red, 2.4) + line([[112, 204], [140, 210], [167, 206]], 2) + line([[173, 206], [200, 210], [228, 204]], 2) +
    tip(73, 116, -88) + tip(267, 116, 88) + tip(273, 304, 90) + tip(68, 304, -90) + tip(134, 206, 90) + tip(206, 206, 90);
  return boardOf('Blutkreislauf (Schema)', 340, 392, body, [
    zone(blob(...lung[1]!), [250, 26], [212, 52]),
    zone(tissue, [300, 372], [214, 366]),
    zone(right, [30, 206], [124, 194]),
    zone(left, [310, 206], [218, 194]),
    zone(tube(toLung, 18), [26, 90], [77, 98]),
    zone(tube(fromLung, 18), [314, 90], [264, 98]),
    zone(tube(toBody, 18), [316, 286], [271, 290]),
    zone(tube(fromBody, 18), [24, 286], [70, 290]),
  ]);
}

// ---------------------------------------------------------------- Geschlechtsorgane (nüchterne Schnitte für Klasse 6 und 8)

function femaleOrgans(): ZoneBoard {
  const wall = blob([170, 66], [136, 62], [118, 76], [124, 106], [142, 142], [152, 172], [152, 190], [188, 190], [188, 172], [198, 142], [216, 106], [222, 76], [204, 62]);
  const lining = blob([170, 84], [146, 82], [138, 90], [148, 112], [160, 142], [165, 160], [175, 160], [180, 142], [192, 112], [202, 90], [194, 82]);
  const cavity = blob([170, 94], [154, 92], [162, 114], [168, 150], [172, 150], [178, 114], [186, 92]);
  const cervix = poly([152, 166], [188, 166], [190, 194], [178, 202], [172, 198], [168, 198], [162, 202], [150, 194]);
  const vagina = blob([146, 186], [150, 210], [152, 240], [150, 272], [190, 272], [188, 240], [190, 210], [194, 186], [184, 204], [170, 208], [156, 204]);
  const tubeLine: Pt[] = [[126, 78], [100, 62], [72, 66], [56, 88], [60, 108]];
  const funnel = blob([54, 100], [66, 100], [76, 116], [70, 122], [64, 117], [58, 124], [52, 117], [45, 119], [46, 110]);
  const ovary = oval(88, 118, 18, 12);
  const m = (p: Pt[]): Pt[] => mirror(170, p);
  const both = (d: (f: (p: Pt[]) => Pt[]) => string): string => d((p) => p) + d(m);
  const body =
    both((f) => line(f([[104, 120], [126, 122], [138, 128]]), 6, INK) + line(f([[104, 120], [126, 122], [138, 128]]), 3, TONE.cream)) +
    both((f) => pipes([{ pts: f(tubeLine), w: 8 }], TONE.orange)) +
    both((f) => paint(blob(...f([[54, 100], [66, 100], [76, 116], [70, 122], [64, 117], [58, 124], [52, 117], [45, 119], [46, 110]])), TONE.orange)) +
    paint(ovary, TONE.cream) + paint(oval(252, 118, 18, 12), TONE.cream) +
    [[80, 116], [90, 122], [96, 114], [244, 114], [252, 122], [260, 116]].map(([x, y]) => paint(oval(x!, y!, 3.2), TONE.yellow, 1.2)).join('') +
    paint(vagina, TONE.rose) + paint(wall, TONE.pink, 2.4) + paint(cervix, TONE.violet) + paint(lining, TONE.red, 1.8) + paint(cavity, TONE.white, 1.2) + line([[170, 154], [170, 199]], 3);
  return boardOf('Weibliche Geschlechtsorgane von vorn (Schnitt)', 340, 292, body, [
    zone(ovary, [30, 170], [82, 124]),
    zone(tube(tubeLine, 13), [60, 24], [84, 62]),
    zone(wall, [250, 24], [206, 78]),
    zone(lining, [150, 24], [158, 90]),
    zone(cervix, [270, 180], [184, 184]),
    zone(vagina, [270, 246], [184, 242]),
  ]);
}

function maleOrgans(): ZoneBoard {
  const bladder = blob([150, 76], [176, 64], [206, 72], [218, 98], [208, 124], [186, 134], [160, 124], [146, 102]);
  const prostate = blob([176, 138], [194, 134], [206, 144], [202, 160], [186, 164], [174, 154]);
  const vesicle = blob([216, 122], [230, 108], [240, 112], [236, 126], [222, 138], [210, 142], [208, 134]);
  const shaft = blob([152, 150], [170, 166], [160, 182], [130, 196], [112, 222], [104, 252], [92, 266], [78, 262], [74, 246], [82, 220], [96, 188], [124, 162]);
  const urethra: Pt[] = [[186, 132], [189, 150], [182, 172], [156, 178], [124, 190], [102, 220], [90, 250], [84, 264]];
  const sac = blob([134, 206], [156, 200], [178, 208], [190, 232], [188, 262], [168, 280], [146, 278], [128, 256], [124, 228]);
  const testis = oval(154, 246, 17, 23);
  const epi = blob([158, 216], [172, 220], [180, 238], [178, 262], [170, 270], [168, 258], [172, 242], [166, 228], [156, 224]);
  const duct: Pt[] = [[172, 262], [184, 240], [180, 206], [150, 150], [136, 108], [146, 66], [184, 50], [222, 70], [228, 104], [208, 138], [194, 146]];
  const body =
    // Umriss von Bauch, Rücken und Oberschenkel als ruhiger Hintergrund
    paint(blob([92, 30], [84, 80], [90, 130], [100, 156], [124, 172], [180, 196], [200, 236], [214, 290], [298, 290], [300, 200], [292, 120], [280, 30]), TONE.skin, 1.6, 'fill-opacity="0.35"') +
    pipes([{ pts: [[270, 40], [262, 84], [268, 128], [250, 166], [246, 200]], w: 18 }], TONE.brown) +
    paint(oval(118, 122, 11, 20), TONE.bone, 1.8, 'transform="rotate(24 118 122)"') +
    paint(sac, TONE.skin, 2.2) + paint(shaft, TONE.pink, 2.2) +
    paint(bladder, TONE.yellow, 2.2) + paint(vesicle, TONE.orange) + paint(prostate, TONE.violet) +
    pipes([{ pts: urethra, w: 5 }], '#f0dc8a') +
    paint(epi, TONE.green) + paint(testis, TONE.cream) +
    pipes([{ pts: duct, w: 4 }], TONE.blue);
  return boardOf('Männliche Geschlechtsorgane von der Seite (Schnitt)', 340, 300, body, [
    zone(bladder, [40, 60], [164, 98]),
    zone(tube(urethra, 10, 10, 3), [40, 160], [110, 208]),
    zone(shaft, [30, 226], [84, 232]),
    zone(testis, [90, 284], [146, 252]),
    zone(epi, [260, 262], [178, 252]),
    zone(sac, [200, 282], [166, 276]),
    zone(tube(duct, 9, 9, 3), [40, 110], [137, 116]),
    zone(prostate, [318, 170], [200, 154]),
    zone(vesicle, [318, 110], [232, 118]),
  ]);
}

export const HUMAN_ZONE_BOARDS: Readonly<Record<string, ZoneBoard>> = {
  herz: heart(),
  verdauung: digestion(),
  auge: eye(),
  skelett: skeleton(),
  atmung: breathing(),
  ohr: ear(),
  gelenk: joint(),
  zahn: tooth(),
  haut: skin(),
  kreislauf: circulation(),
  geschlechtsorganew: femaleOrgans(),
  geschlechtsorganem: maleOrgans(),
};
