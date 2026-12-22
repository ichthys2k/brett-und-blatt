/*
 * Bildzonen-Tafeln für Biologie (#2006, Lernart „Bild-Hotspot“): Blüte, Nervenzelle, Insekt u. a.; der Körper des Menschen liegt in
 * `zoneBoardsBioMensch.ts`. Selbst gezeichnete Schemata ohne Schrift. Zonenlisten und Aufruf: `docs/spiele/werkzeuge-schemata.md`.
 */
import { blob, boardOf, box, core, EDGE, INK, line, mirror, oval, paint, pipes, poly, rim, ringPart, smooth, TONE, tube, zone, type Pt, type Shape } from './zoneBoardsDraw';
import { BODY_ZONE_BOARDS } from './zoneBoardsBioKoerper';
import { HUMAN_ZONE_BOARDS } from './zoneBoardsBioMensch';
import type { ZoneBoard } from './zoneBoards';

// ---------------------------------------------------------------- Blüte (5 und 8 Zonen auf demselben Bild)

function flower(): { simple: ZoneBoard; detail: ZoneBoard } {
  const m = (pts: Pt[]): Pt[] => mirror(170, pts);
  const petal: Pt[] = [[152, 230], [110, 220], [70, 190], [46, 146], [44, 98], [60, 68], [82, 86], [90, 134], [112, 184], [150, 216]];
  const sepal: Pt[] = [[154, 248], [118, 248], [80, 234], [50, 206], [84, 216], [120, 230], [154, 234]];
  const cup = blob([146, 226], [170, 230], [194, 226], [192, 246], [181, 260], [178, 270], [162, 270], [159, 260], [148, 246]);
  const outer: Pt[] = [[154, 226], [128, 178], [114, 130]];
  const inner: Pt[] = [[160, 226], [148, 172], [142, 118]];
  const ovary = blob([170, 172], [156, 184], [150, 204], [156, 224], [170, 230], [184, 224], [190, 204], [184, 184]);
  const style = poly([166.5, 180], [173.5, 180], [173, 98], [167, 98]);
  const stigma = blob([156, 90], [162, 84], [170, 87], [178, 84], [184, 90], [178, 99], [170, 101], [162, 99]);
  const seed = oval(170, 205, 7.5, 11);
  const anther = (x: number, y: number, tilt: number): string => paint(oval(x, y, 7.5, 13), TONE.yellow, 2, `transform="rotate(${tilt} ${x} ${y})"`) + line([[x - 7 * Math.sin((-tilt * Math.PI) / 180), y - 8], [x, y + 8]], 1.2);
  const stalk = (pts: Pt[]): string => rim(pts, 2.6) + core(pts, 2.6, TONE.cream);
  const body =
    paint(blob([170, 226], [124, 188], [108, 120], [128, 66], [170, 48], [212, 66], [232, 120], [216, 188]), TONE.rose, 1.6, 'fill-opacity="0.35"') +
    pipes([{ pts: [[170, 262], [170, 280], [168, 312]], w: 12 }], TONE.greenDeep) +
    paint(blob(...sepal), TONE.green) + paint(blob(...m(sepal)), TONE.green) +
    paint(blob(...petal), TONE.rose) + paint(blob(...m(petal)), TONE.rose) +
    [outer, inner, m(outer), m(inner)].map(stalk).join('') +
    anther(112, 118, -14) + anther(141, 106, -6) + anther(228, 118, 14) + anther(199, 106, 6) +
    paint(cup, TONE.greenDeep) +
    paint(style, '#b5cf8a') + paint(ovary, '#b5cf8a') + paint(oval(170, 205, 12, 17), TONE.cream, 1.4) + paint(seed, TONE.orange, 1.8) + paint(stigma, TONE.green);
  const label = 'Blüte im Längsschnitt';
  const pistil = poly([156, 86], [184, 86], [180, 100], [174, 102], [175, 174], [188, 190], [190, 210], [182, 226], [158, 226], [150, 210], [152, 190], [165, 174], [166, 102], [160, 100]);
  const stamen = poly([238, 104], [226, 102], [218, 112], [219, 128], [206, 170], [180, 222], [188, 226], [214, 178], [229, 132], [238, 122]);
  return {
    simple: boardOf(label, 340, 320, body, [
      zone(blob(...sepal), [20, 246], [78, 226]),
      zone(blob(...petal), [20, 100], [62, 124]),
      zone(stamen, [320, 60], [226, 118]),
      zone(pistil, [170, 22], [170, 92]),
      zone(cup, [270, 286], [180, 250]),
    ]),
    detail: boardOf(label, 340, 320, body, [
      zone(blob(...sepal), [20, 246], [78, 226]),
      zone(blob(...petal), [20, 100], [62, 124]),
      zone(oval(228, 118, 10, 15), [320, 60], [230, 114]),
      zone(tube(m(outer), 9), [320, 130], [213, 175]),
      zone(stigma, [206, 22], [176, 91]),
      zone(poly([163, 176], [177, 176], [176, 102], [164, 102]), [120, 22], [169, 136]),
      zone(ovary, [320, 200], [185, 200]),
      zone(oval(170, 205, 9, 12.5), [80, 294], [169, 208]),
      zone(cup, [270, 286], [180, 250]),
    ]),
  };
}

// ---------------------------------------------------------------- Nervenzelle (7 Zonen)

function neuron(): ZoneBoard {
  const dendrites: Pt[][] = [
    [[70, 92], [44, 72], [28, 44]], [[52, 78], [32, 74], [14, 78]], [[84, 84], [84, 58], [72, 30]], [[85, 62], [98, 44], [102, 26]],
    [[62, 104], [38, 112], [14, 108]], [[70, 114], [50, 136], [36, 166]], [[54, 132], [34, 134], [16, 146]], [[88, 116], [88, 142], [78, 172]], [[88, 140], [100, 156], [106, 176]],
  ];
  const soma = blob([80, 72], [66, 78], [54, 92], [58, 108], [70, 122], [86, 128], [100, 118], [112, 107], [112, 97], [102, 84]);
  const sheaths = [132, 184, 236].map((x) => blob([x, 91], [x + 6, 86], [x + 21, 85], [x + 36, 86], [x + 42, 91], [x + 42, 113], [x + 36, 118], [x + 21, 119], [x + 6, 118], [x, 113]));
  const ends: { pts: Pt[]; at: Pt }[] = [{ pts: [[290, 102], [310, 88], [324, 60]], at: [327, 52] }, { pts: [[290, 102], [314, 100], [334, 102]], at: [342, 102] }, { pts: [[290, 102], [310, 118], [324, 146]], at: [327, 154] }];
  const body =
    pipes([...dendrites.map((pts, i) => ({ pts, w: [6, 4, 6, 4, 6, 6, 4, 6, 4][i]! }))], TONE.violet) +
    pipes([{ pts: [[104, 102], [200, 102], [292, 102]], w: 8 }, ...ends.map((e) => ({ pts: e.pts, w: 5 }))], TONE.violet) +
    ends.map((e) => paint(oval(e.at[0], e.at[1], 11, 10), TONE.violet)).join('') +
    paint(soma, TONE.violet) +
    core([[70, 92], [60, 84]], 6, TONE.violet) + core([[84, 84], [84, 70]], 6, TONE.violet) + core([[64, 104], [52, 107]], 6, TONE.violet) + core([[72, 112], [62, 121]], 6, TONE.violet) + core([[88, 116], [88, 130]], 6, TONE.violet) + core([[96, 102], [120, 102]], 8, TONE.violet) +
    sheaths.map((s) => paint(s, TONE.yellow)).join('') +
    core([[120, 102], [290, 102]], 8, TONE.violet) + line([[118, 97], [288, 97]], 1.4) + line([[118, 107], [288, 107]], 1.4) +
    paint(oval(82, 99, 13, 13), TONE.blueDeep) + paint(oval(85, 97, 4), INK, 0, 'fill-opacity="0.6"');
  return boardOf('Nervenzelle', 360, 210, body, [
    zone(tube([[64, 125], [54, 132], [34, 134], [16, 146]], 13), [30, 184], [31, 135]),
    zone(soma, [130, 28], [102, 92]),
    zone(oval(82, 99, 14, 14), [140, 184], [84, 104]),
    zone(tube([[112, 102], [200, 102], [290, 102]], 13, 13, 2), [294, 184], [282, 103]),
    zone(sheaths[1]!, [206, 28], [205, 92]),
    zone(box(173, 90, 12, 24), [204, 184], [179, 103]),
    zone(oval(327, 52, 13, 12), [276, 28], [322, 52]),
  ]);
}

// ---------------------------------------------------------------- Insekt am Beispiel Honigbiene (9 Zonen)

function insect(): ZoneBoard {
  const abdomen = blob([192, 110], [214, 98], [246, 98], [276, 112], [296, 138], [302, 158], [282, 162], [246, 160], [214, 150], [194, 134]);
  const thorax = blob([132, 118], [140, 94], [162, 84], [186, 92], [198, 114], [192, 138], [170, 150], [146, 146]);
  const head = blob([112, 92], [98, 100], [90, 120], [94, 142], [108, 154], [122, 146], [130, 124], [126, 102]);
  const eye = blob([110, 102], [100, 112], [101, 130], [110, 136], [117, 124], [117, 108]);
  const feeler: Pt[] = [[98, 104], [84, 84], [80, 76]];
  const feeler2: Pt[] = [[80, 76], [62, 80], [44, 92]];
  const fore = blob([166, 92], [178, 62], [214, 34], [262, 22], [288, 32], [276, 56], [232, 82], [190, 98]);
  const hind = blob([184, 98], [220, 84], [258, 74], [280, 82], [262, 100], [220, 108]);
  const tongue: Pt[] = [[104, 150], [98, 166], [92, 184]];
  const legs: Pt[][] = [[[148, 142], [136, 168], [122, 178], [116, 206], [104, 212]], [[168, 146], [170, 176], [160, 188], [164, 214], [154, 222]], [[184, 140], [206, 168], [222, 176], [226, 206], [240, 216]]];
  const legLine = (pts: Pt[], w: number, color: string): string => `<path d="M${pts.map((p) => p.join(' ')).join('L')}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const band = (x: number, top: number, bottom: number): string => line([[x, top], [x + 7, (top + bottom) / 2], [x + 2, bottom]], 9, TONE.brown);
  const body =
    legs.map((l) => legLine(l, 9, INK) + legLine(l, 5.5, TONE.brown)).join('') +
    paint(poly([298, 154], [318, 166], [297, 162]), TONE.brown, 1.8) +
    paint(abdomen, TONE.yellow) + band(214, 105, 145) + band(236, 104, 153) + band(258, 109, 155) + band(279, 122, 156) + paint(abdomen, 'none') +
    paint(hind, TONE.blue, 1.8, 'fill-opacity="0.45"') + line([[186, 98], [226, 94], [266, 86]], 1.1, EDGE) +
    paint(thorax, TONE.brown) +
    paint(fore, TONE.blue, 1.8, 'fill-opacity="0.45"') + line([[168, 90], [214, 56], [276, 36]], 1.1, EDGE) + line([[172, 92], [226, 72], [268, 54]], 1.1, EDGE) + line([[214, 56], [226, 72]], 1.1, EDGE) + line([[244, 46], [250, 62]], 1.1, EDGE) +
    pipes([{ pts: tongue, w: 4 }], TONE.orange) +
    legLine([[106, 96], [96, 72], [92, 62], [72, 62], [56, 70]], 6, INK) + legLine([[106, 96], [96, 72], [92, 62], [72, 62], [56, 70]], 3, TONE.brown) +
    legLine([...feeler, ...feeler2.slice(1)], 7, INK) + legLine([...feeler, ...feeler2.slice(1)], 3.6, TONE.brown) +
    paint(head, TONE.orange) + paint(eye, '#5b4a57') + line([[106, 110], [112, 120], [107, 130]], 1, TONE.grey) + line([[112, 107], [106, 118], [113, 130]], 1, TONE.grey);
  return boardOf('Insekt (Honigbiene)', 340, 240, body, [
    zone(head, [98, 44], [113, 98]),
    zone(thorax, [150, 48], [154, 98]),
    zone(abdomen, [318, 110], [272, 126]),
    zone(tube([...feeler, ...feeler2.slice(1)], 11, 11, 2), [30, 50], [64, 80]),
    zone(eye, [24, 130], [106, 120]),
    zone(fore, [206, 20], [226, 54]),
    zone(tube(legs[2]!, 13, 13, 1), [268, 216], [226, 192]),
    zone(poly([294, 149], [324, 163], [322, 171], [294, 167]), [318, 204], [310, 163]),
    zone(tube(tongue, 10, 10, 2), [34, 190], [95, 174]),
  ]);
}

// ---------------------------------------------------------------- Synapse (7 Zonen)

function synapse(): ZoneBoard {
  const knob = blob([152, 8], [150, 48], [124, 76], [92, 100], [84, 130], [100, 146], [130, 150], [170, 151], [210, 150], [240, 146], [256, 130], [248, 100], [216, 76], [190, 48], [188, 8]);
  const target = blob([44, 196], [90, 192], [130, 190], [170, 189], [210, 190], [250, 192], [296, 196], [306, 226], [290, 262], [170, 268], [50, 262], [34, 226]);
  const vesicles: Pt[] = [[132, 98], [160, 84], [192, 104], [224, 114], [112, 124], [152, 122]];
  const dots = (x: number, y: number): string => [[-4, -3], [4, -4], [0, 4], [6, 3]].map(([a, b]) => paint(oval(x + a!, y + b!, 2.1), TONE.redDeep, 0)).join('');
  const receptor = (x: number): string => paint(blob([x - 9, 180], [x - 4, 180], [x, 187], [x + 4, 180], [x + 9, 180], [x + 8, 194], [x + 5, 204], [x - 5, 204], [x - 8, 194]), TONE.green, 1.8);
  const free: Pt[] = [[126, 164], [140, 172], [154, 160], [166, 170], [180, 158], [196, 168], [212, 161], [176, 176], [226, 172]];
  const body =
    paint(knob, TONE.violet, 0) + `${knob.open} fill="none" stroke="${INK}" stroke-width="7.5"/>${knob.open} fill="none" stroke="${TONE.orange}" stroke-width="4"/>` +
    paint(target, TONE.teal, 0) + `${target.open} fill="none" stroke="${INK}" stroke-width="7.5"/>${target.open} fill="none" stroke="${TONE.yellow}" stroke-width="4"/>` +
    paint(oval(166, 48, 9, 17), TONE.pink) + line([[161, 36], [170, 42], [161, 48], [170, 54], [162, 60]], 1.6) +
    vesicles.map(([x, y]) => paint(oval(x, y, 11.5), TONE.cream) + dots(x, y)).join('') +
    // ein Bläschen verschmilzt mit der Membran und gibt Botenstoff frei
    `<path d="M178 149C174 128 206 128 202 149" fill="${TONE.cream}" stroke="${INK}" stroke-width="2"/>` + core([[180, 150], [200, 150]], 5, TONE.cream) + dots(190, 143) +
    [100, 142, 190, 238].map(receptor).join('') +
    free.map(([x, y]) => paint(oval(x, y, 3), TONE.redDeep, 1)).join('');
  return boardOf('Synapse', 340, 280, body, [
    zone(knob, [70, 40], [142, 74]),
    zone(oval(132, 98, 13, 13), [30, 90], [128, 96]),
    zone(tube([[90, 138], [102, 147], [130, 150], [172, 151]], 10), [28, 144], [106, 148]),
    zone(tube([[58, 170], [170, 169], [284, 170]], 26, 26, 1), [314, 144], [268, 168]),
    zone(oval(212, 161, 5, 5), [300, 90], [214, 160]),
    zone(blob([228, 178], [248, 178], [247, 196], [243, 206], [233, 206], [229, 196]), [284, 236], [241, 199]),
    zone(tube([[50, 196], [90, 192], [128, 190]], 10), [24, 192], [66, 194]),
  ]);
}

// ---------------------------------------------------------------- DNA-Abschnitt als Leiter (5 Zonen) und Chromosom (5 Zonen)

function dna(): ZoneBoard {
  const rows = [52, 112, 172, 232];
  const sugar = (x: number, y: number, dir: 1 | -1): Pt[] => [[x + 14 * dir, y], [x + 4 * dir, y - 13], [x - 12 * dir, y - 8], [x - 12 * dir, y + 8], [x + 4 * dir, y + 13]];
  // links/rechts je Zeile: Farbe und Form der Basen; Paare mit zwei bzw. drei Wasserstoffbrücken
  const pairs = [{ l: TONE.green, r: TONE.red, bonds: 2 }, { l: TONE.blue, r: TONE.yellow, bonds: 3 }, { l: TONE.red, r: TONE.green, bonds: 2 }, { l: TONE.yellow, r: TONE.blue, bonds: 3 }];
  const long = (c: string): boolean => c === TONE.green || c === TONE.yellow;
  const nucleotide = blob([60, 74], [74, 67], [88, 74], [98, 93], [126, 95], [154, 95], [157, 112], [154, 129], [126, 130], [96, 131], [74, 127], [66, 108], [59, 90]);
  let body = `${nucleotide.open} fill="${TONE.violet}" fill-opacity="0.28" stroke="${EDGE}" stroke-width="1.6" stroke-dasharray="5 4"/>`;
  const strand = (x: number, dir: 1 | -1): string => {
    const px = x - 14 * dir;
    let out = '';
    rows.forEach((y, i) => {
      out += line([[x - 11 * dir, y - 7], [px, y - 30]], 3, EDGE);
      if (i < 3) out += line([[px, y + 30], [x - 11 * dir, y + 7]], 3, EDGE);
    });
    return out + rows.map((y) => paint(oval(px, y - 30, 10), TONE.orange) + paint(poly(...sugar(x, y, dir)), TONE.skin)).join('');
  };
  body += line([[76, 239], [74, 262]], 3, EDGE) + line([[264, 239], [266, 262]], 3, EDGE);
  rows.forEach((y, i) => {
    const { l, r, bonds } = pairs[i]!;
    const split = long(l) ? 176 : 156;
    body += line([[102, y], [112, y]], 3, EDGE) + line([[228, y], [238, y]], 3, EDGE);
    // Purine (lang) mit Spitze, Pyrimidine (kurz) mit Kerbe
    const g = split;
    const notch = bonds === 3;
    const left: Pt[] = notch ? [[112, y - 11], [g - 2, y - 11], [g - 2, y + 11], [112, y + 11]] : [[112, y - 11], [g - 8, y - 11], [g, y], [g - 8, y + 11], [112, y + 11]];
    const right: Pt[] = notch ? [[g + 10, y - 11], [228, y - 11], [228, y + 11], [g + 10, y + 11]] : [[g + 4, y - 11], [228, y - 11], [228, y + 11], [g + 4, y + 11], [g + 12, y]];
    body += (notch ? [-6, 0, 6] : [-5, 5]).map((d) => `<line x1="${g - 6}" y1="${y + d}" x2="${g + 14}" y2="${y + d}" stroke="${EDGE}" stroke-width="1.8" stroke-dasharray="2.5 2"/>`).join('');
    body += paint(poly(...left), l) + paint(poly(...right), r);
  });
  body += strand(88, 1) + strand(252, -1);
  return boardOf('DNA-Abschnitt (Leiterform)', 340, 270, body, [
    zone(oval(266, 82, 12, 12), [318, 70], [268, 80]),
    zone(poly(...sugar(252, 172, -1)), [318, 172], [256, 172]),
    zone(poly([164, 161], [228, 161], [228, 183], [164, 183], [170, 172]), [300, 250], [214, 178]),
    zone(box(152, 100, 16, 24), [170, 20], [160, 108]),
    zone(nucleotide, [20, 112], [67, 100]),
  ]);
}

function chromosome(): ZoneBoard {
  const armL: Pt[] = [[70, 36], [82, 74], [97, 120], [82, 168], [68, 216]];
  const armR: Pt[] = [[134, 36], [122, 74], [107, 120], [122, 168], [138, 216]];
  const loops = (pts: Pt[]): string => smooth(pts, false, 5).slice(1, -1).map(([x, y]) => line([[x - 9, y - 2], [x, y + 2], [x + 9, y - 2]], 1.3)).join('');
  // aus dem unteren Arm löst sich der Faden: erst mit Eiweißkugeln, dann die blanke Doppelhelix
  const thread: Pt[] = [[138, 216], [164, 224], [186, 206], [194, 180], [216, 166]];
  const beads: Pt[] = [[166, 222], [188, 202], [198, 174]];
  const n = 40;
  const helix = (phase: number): Pt[] => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const [x, y] = [214 + 92 * t, 166 - 112 * t];
    const off = 13 * Math.sin(t * Math.PI * 5 + phase);
    return [x + off * 0.77, y + off * 0.63] as const;
  });
  const [a, b] = [helix(0), helix(Math.PI)];
  const body =
    line(thread, 5, EDGE) + line(thread, 2.4, TONE.blue) +
    pipes([{ pts: armL, w: 24 }], TONE.violet) + pipes([{ pts: armR, w: 24 }], TONE.violet) + loops(armL) + loops(armR) +
    paint(oval(102, 120, 16, 10), TONE.redDeep) +
    beads.map(([x, y]) => paint(oval(x, y, 12), TONE.yellow) + line([[x - 11, y + 3], [x, y + 7], [x + 11, y + 2]], 2.6, TONE.blueDeep) + line([[x - 10, y - 4], [x, y], [x + 10, y - 5]], 2.6, TONE.blueDeep)).join('') +
    Array.from({ length: 19 }, (_, i) => a[2 + i * 2]!).map((p, i) => line([p, b[2 + i * 2]!], 2, TONE.grey)).join('') +
    rim(a, 3) + rim(b, 3) + core(a, 3, TONE.blue) + core(b, 3, TONE.red);
  return boardOf('Chromosom und DNA', 340, 250, body, [
    zone(tube(armL, 28), [24, 90], [84, 84]),
    zone(oval(102, 120, 18, 12), [24, 150], [98, 121]),
    zone(oval(134, 32, 15, 14), [190, 30], [138, 30]),
    zone(oval(188, 202, 14, 14), [240, 226], [192, 206]),
    zone(poly([204, 152], [292, 44], [318, 64], [228, 180]), [310, 146], [264, 106]),
  ]);
}

// ---------------------------------------------------------------- Fisch (9 Zonen)

function fish(): ZoneBoard {
  const trunk = blob([42, 124], [58, 104], [90, 86], [140, 74], [196, 76], [246, 94], [284, 110], [298, 114], [298, 130], [284, 134], [246, 148], [196, 164], [140, 168], [90, 158], [58, 142]);
  const tail = blob([290, 112], [310, 92], [338, 66], [342, 74], [330, 104], [328, 122], [330, 142], [342, 172], [336, 178], [310, 154], [290, 132]);
  const dorsal = blob([134, 78], [144, 54], [158, 38], [178, 42], [204, 54], [226, 74], [232, 90], [196, 80]);
  const anal = blob([208, 158], [214, 176], [228, 196], [242, 194], [250, 172], [252, 144], [232, 150]);
  const belly = blob([136, 164], [140, 182], [154, 202], [168, 198], [174, 180], [172, 163]);
  const chest = blob([116, 130], [134, 120], [160, 122], [170, 134], [158, 144], [134, 146]);
  const gill = blob([88, 92], [102, 98], [112, 116], [110, 136], [98, 154], [88, 146], [82, 126], [82, 106]);
  const side: Pt[] = [[112, 112], [160, 106], [220, 114], [292, 121]];
  const rays = (list: readonly (readonly [Pt, Pt])[]): string => list.map(([p, q]) => line([p, q], 1.2)).join('');
  const scales: string[] = [];
  for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) {
    const [x, y] = [132 + i * 17 + (row % 2) * 8.5, [90, 98, 126, 150][row]!];
    if (x < 260 - row * 6 && !(row === 0 && (x < 140 || x > 210)) && !(row === 2 && x < 182) && !(row === 3 && x > 215)) scales.push(line([[x, y - 5], [x + 5, y], [x, y + 5]], 1.1));
  }
  const body =
    paint(tail, TONE.orange) + paint(dorsal, TONE.orange) + paint(anal, TONE.orange) + paint(belly, TONE.orange) +
    rays([[[150, 74], [160, 46]], [[170, 74], [178, 50]], [[190, 76], [200, 60]], [[210, 80], [218, 72]], [[302, 116], [330, 84]], [[304, 122], [324, 120]], [[302, 128], [330, 162]], [[222, 156], [230, 186]], [[238, 152], [242, 182]], [[148, 170], [154, 192]], [[162, 168], [164, 190]]]) +
    paint(trunk, TONE.blue, 2.4) + scales.join('') +
    line(side, 2.2, INK, 'stroke-dasharray="1 5"') + line(side, 1) +
    paint(gill, TONE.teal) + paint(chest, TONE.orange) + rays([[[122, 132], [160, 128]], [[122, 135], [160, 137]]]) +
    paint(oval(66, 114, 7), TONE.white) + paint(oval(65, 114, 3.4), INK, 0) + line([[42, 125], [52, 129], [62, 130]], 2.2);
  return boardOf('Fisch (äußerer Bau)', 360, 240, body, [
    zone(blob([38, 122], [48, 116], [64, 126], [66, 134], [54, 138], [42, 130]), [24, 170], [48, 128]),
    zone(oval(66, 114, 9, 9), [40, 60], [64, 112]),
    zone(gill, [90, 40], [96, 104]),
    zone(chest, [84, 208], [136, 140]),
    zone(belly, [150, 222], [155, 192]),
    zone(anal, [262, 216], [238, 184]),
    zone(tail, [322, 36], [328, 84]),
    zone(dorsal, [214, 26], [184, 54]),
    zone(tube(side, 9, 9, 2), [274, 60], [254, 118]),
  ]);
}

// ---------------------------------------------------------------- Laubblatt im Querschnitt (8 Zonen)

function leaf(): ZoneBoard {
  const [x0, x1] = [50, 290];
  const dot = (x: number, y: number): string => paint(oval(x, y, 3.6, 2.7), '#3f7a3c', 0);
  let body = paint(box(x0, 56, x1 - x0, 186), TONE.green, 0, 'fill-opacity="0.18"');
  body += paint(box(x0, 50, x1 - x0, 7), TONE.yellow, 1.6);
  for (let i = 0; i < 8; i++) body += paint(box(x0 + i * 30, 57, 30, 24), TONE.cream);
  for (let i = 0; i < 15; i++) {
    const x = x0 + i * 16;
    body += paint(blob([x + 1.5, 86], [x + 8, 82], [x + 14.5, 86], [x + 14.5, 112], [x + 14.5, 140], [x + 8, 144], [x + 1.5, 140], [x + 1.5, 112]), TONE.green, 1.8);
    for (let k = 0; k < 4; k++) body += dot(x + 5, 92 + k * 13) + dot(x + 11, 98 + k * 13);
  }
  const sponge: [number, number, number, number][] = [[62, 158, 11, 10], [84, 168, 12, 10], [64, 184, 12, 11], [88, 194, 13, 9], [62, 204, 10, 8], [182, 156, 13, 9], [178, 178, 11, 11], [160, 200, 13, 9], [206, 168, 12, 11], [234, 156, 13, 9], [260, 162, 12, 10], [279, 176, 10, 12], [246, 180, 12, 10], [270, 200, 13, 9], [186, 199, 10, 8]];
  body += sponge.map(([x, y, rx, ry]) => paint(oval(x, y, rx, ry), '#9cc489', 1.8) + dot(x - 5, y - 3) + dot(x + 5, y - 2) + dot(x, y + 5)).join('');
  // Leitbündel mit Gefäßen für Wasser (oben) und Zucker (unten)
  body += paint(oval(129, 178, 27, 25), TONE.skin, 2.2) + [[117, 168], [129, 163], [141, 168], [123, 175], [135, 175]].map(([x, y]) => paint(oval(x!, y!, 5.4), TONE.blue, 1.5)).join('') + [[117, 187], [125, 192], [133, 192], [141, 187], [129, 185]].map(([x, y]) => paint(oval(x!, y!, 4), TONE.orange, 1.4)).join('');
  // untere Epidermis mit Spaltöffnung
  for (const [x, w] of [[50, 30], [80, 30], [110, 30], [140, 30], [170, 28], [246, 22], [268, 22]] as const) body += paint(box(x, 214, w, 22), TONE.cream);
  body += paint(box(x0, 236, 148, 5), TONE.yellow, 1.4) + paint(box(246, 236, 44, 5), TONE.yellow, 1.4);
  const guard: Pt[] = [[199, 214], [212, 212], [218, 222], [214, 236], [200, 238], [198, 226]];
  body += [guard, mirror(222, guard)].map((g) => paint(blob(...g), TONE.greenDeep)).join('') + dot(206, 222) + dot(208, 230) + dot(238, 222) + dot(236, 230);
  return boardOf('Laubblatt im Querschnitt', 340, 280, body, [
    zone(box(x0, 49, x1 - x0, 9), [60, 22], [76, 53]),
    zone(box(x0, 58, x1 - x0, 23), [318, 50], [276, 68]),
    zone(box(x0, 82, x1 - x0, 62), [22, 104], [60, 112]),
    zone(poly([154, 147], [290, 147], [290, 211], [150, 211], [158, 180]), [318, 160], [262, 162]),
    zone(oval(129, 178, 29, 27), [22, 170], [108, 178]),
    zone(box(x0, 213, 148, 23), [40, 260], [66, 225]),
    zone(blob([197, 212], [222, 210], [247, 212], [248, 238], [222, 241], [196, 238]), [222, 262], [210, 232]),
  ]);
}

// ---------------------------------------------------------------- Bakterium (8 Zonen) und Virus (4 Zonen)

function bacterium(): ZoneBoard {
  const rod = (d: number): Shape => blob([110 - d * 0.3, 60 - d], [200, 58 - d], [244 + d * 0.3, 62 - d], [274 + d, 92], [274 + d, 134], [244 + d * 0.3, 162 + d], [200, 166 + d], [110 - d * 0.3, 164 + d], [78 - d, 134], [78 - d, 92]);
  const dnaLine: Pt[] = [[122, 112], [138, 90], [156, 106], [172, 86], [190, 104], [210, 92], [220, 112], [204, 122], [212, 138], [186, 130], [170, 144], [152, 128], [134, 138], [122, 112]];
  const tailLine: Pt[] = [[276, 118], [294, 104], [306, 122], [320, 132], [334, 116], [350, 104]];
  const body =
    pipes([{ pts: tailLine, w: 4 }], TONE.brown) +
    [[100, 52, 92, 34], [130, 46, 128, 28], [166, 44, 168, 26], [202, 44, 208, 26], [102, 172, 88, 202], [134, 178, 130, 196], [168, 180, 170, 198], [204, 180, 210, 198], [238, 172, 246, 188]].map(([a, b, c, d]) => line([[a!, b!], [c!, d!]], 2.4, EDGE)).join('') +
    paint(rod(15), TONE.greenDeep) + paint(rod(5), TONE.orange) + paint(rod(0), '#dcead2', 1.8) +
    line(dnaLine, 7) + line(dnaLine, 3.6, TONE.blue) +
    paint(oval(244, 128, 9.5, 9.5), 'none', 6.5) + `<circle cx="244" cy="128" r="9.5" fill="none" stroke="${INK}" stroke-width="6.5"/><circle cx="244" cy="128" r="9.5" fill="none" stroke="${TONE.red}" stroke-width="3.2"/>` +
    [[96, 100], [104, 126], [100, 146], [124, 76], [150, 72], [196, 74], [150, 152], [196, 154], [226, 150], [120, 150]].map(([x, y]) => paint(oval(x!, y!, 3.6), TONE.violet, 1.3)).join('');
  return boardOf('Bakterium', 360, 230, body, [
    zone(tube([[112, 50], [200, 48], [244, 52]], 12), [150, 20], [160, 49]),
    zone(tube([[112, 167], [200, 169], [243, 165]], 8), [210, 210], [204, 168]),
    zone(oval(244, 92, 19, 19), [280, 26], [246, 90]),
    zone(poly([112, 112], [134, 82], [174, 78], [212, 84], [228, 112], [214, 144], [170, 151], [130, 144]), [90, 24], [138, 91]),
    zone(oval(244, 128, 13, 13), [270, 206], [246, 137]),
    zone(oval(96, 104, 7, 7), [28, 80], [95, 104]),
    zone(tube(tailLine, 12, 12, 2), [338, 66], [321, 130]),
    zone(tube([[102, 172], [88, 202]], 10, 9, 1), [34, 176], [95, 187]),
  ]);
}

function virus(): ZoneBoard {
  const [cx, cy] = [170, 135];
  const ray = (r: number, deg: number): Pt => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const spikes = Array.from({ length: 14 }, (_, i) => (i * 360) / 14 - 90);
  const hexagon = Array.from({ length: 6 }, (_, i) => ray(54, i * 60 - 90));
  const rna: Pt[] = [[142, 122], [154, 106], [164, 124], [174, 104], [186, 120], [198, 116], [192, 134], [178, 130], [164, 140], [150, 134], [146, 152], [164, 158], [176, 146], [190, 154], [180, 168], [166, 170]];
  const body =
    spikes.map((d) => pipes([{ pts: [ray(80, d), ray(95, d)], w: 4 }], TONE.red) + paint(oval(...ray(99, d), 7), TONE.red)).join('') +
    `<circle cx="${cx}" cy="${cy}" r="80" fill="${TONE.yellow}" stroke="${INK}" stroke-width="2.2"/><circle cx="${cx}" cy="${cy}" r="70" fill="#f0e6cb" stroke="${INK}" stroke-width="1.8"/>` +
    paint(poly(...hexagon), TONE.teal, 2.4) + paint(poly(...hexagon.map(([x, y]) => [cx + (x - cx) * 0.82, cy + (y - cy) * 0.82] as const)), '#d5e8e4', 1.8) +
    line(rna, 6.5) + line(rna, 3.4, TONE.blue);
  return boardOf('Virus (Schema)', 340, 270, body, [
    zone(oval(...ray(97, spikes[2]!), 11), [310, 36], ray(100, spikes[2]!)),
    zone(ringPart(cx, cy, 69, 81, 100, 215), [30, 210], ray(75, 150)),
    zone(poly(hexagon[1]!, hexagon[2]!, hexagon[3]!, ...[3, 2, 1].map((i) => [cx + (hexagon[i]![0] - cx) * 0.8, cy + (hexagon[i]![1] - cy) * 0.8] as const)), [310, 220], [212, 142]),
    zone(blob([138, 120], [154, 100], [176, 98], [200, 110], [198, 138], [196, 160], [180, 174], [160, 174], [142, 156], [146, 138]), [40, 50], [153, 108]),
  ]);
}

const FLOWER = flower();

/** Alle Biologie-Tafeln; der Schlüssel ist der Name der Figur (`[a-z]+`). */
export const BIO_ZONE_BOARDS: Readonly<Record<string, ZoneBoard>> = {
  bluete: FLOWER.simple,
  bluetenteile: FLOWER.detail,
  ...HUMAN_ZONE_BOARDS,
  ...BODY_ZONE_BOARDS,
  neuron: neuron(),
  insekt: insect(),
  synapse: synapse(),
  dna: dna(),
  chromosom: chromosome(),
  fisch: fish(),
  laubblatt: leaf(),
  bakterium: bacterium(),
  virus: virus(),
};
