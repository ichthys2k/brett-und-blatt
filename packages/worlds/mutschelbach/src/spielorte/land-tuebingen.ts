/*
 * Spiel-Schauplätze in Tübingen und im Ammertal: Neckarfront, Schloss Hohentübingen, Roseck, Festwiese Entringen,
 * Wasserschloss Poltringen und Ruine Kräheneck. Wo die Welt schon etwas zeigt (Roseck, Poltringen, die Mauern auf dem
 * Kräheneck), steht die Nachbildung nur in der Miniaturwelt.
 */
import type { KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { landOrt, type Deko } from './land';
import { KACHEL, NATUR, TOWN, teil, type Bauwerk, type OrtTeil, type SpielOrt } from './teile';

type Farbe = readonly [number, number, number];
const CASTLE = 'castle-kit';

const WASSER: Farbe = [86, 152, 196];
const MAUER: Farbe = [176, 168, 154];
const KALK: Farbe = [224, 218, 198];
const KALK_DUNKEL: Farbe = [196, 188, 166];
const CREME: Farbe = [240, 231, 206];
const ZIEGEL: Farbe = [176, 80, 58];
const SCHIEFER: Farbe = [84, 96, 110];
const HOLZ: Farbe = [126, 88, 56];
const DUNKEL: Farbe = [62, 56, 60];
const GOLD: Farbe = [224, 180, 72];
const WEIDE: Farbe = [158, 190, 84];

const bunt = (t: OrtTeil, farbe: Farbe): OrtTeil => ({ ...t, farbe });
/** Quader: Mitte (x, z), Unterkante y, Kanten w × h × d. */
const klotz = (x: number, y: number, z: number, w: number, h: number, d: number, farbe: Farbe, solid = false): OrtTeil => bunt(teil(TOWN, 'wall-block', x, y, z, [w, h, d], 0, solid), farbe);
/** Spitzes Dach über einem Grundriss von w × d. */
const dach = (x: number, y: number, z: number, w: number, h: number, d: number, farbe: Farbe): OrtTeil => bunt(teil(TOWN, 'roof-high-point', x, y, z, [w / 1.1, h, d / 1.1]), farbe);
const ding = (kit: string, model: string, x: number, y: number, z: number, scale: number | KenneyVec3, farbe?: Farbe, rotY: KenneyRotY = 0, solid = false): OrtTeil => {
  const t = teil(kit, model, x, y, z, scale, rotY, solid);
  return farbe ? bunt(t, farbe) : t;
};

/** Runder Turm mit Kegeldach; `s` ist der Maßstab (Breite etwa 0,9 · s). */
function rundturm(x: number, z: number, s: number, wand: Farbe, helm: Farbe): OrtTeil[] {
  return [
    ding(CASTLE, 'tower-hexagon-base', x, 0, z, s, wand, 0, true),
    ding(CASTLE, 'tower-hexagon-mid', x, 1.31 * s, z, s, wand),
    ding(CASTLE, 'tower-hexagon-roof', x, 1.77 * s, z, s, helm),
  ];
}

/** Trauerweide: runde Krone mit hängenden Zweigen ringsum. */
function weide(x: number, z: number, s = 4.2): OrtTeil[] {
  const out = [ding(NATUR, 'tree_fat', x, 0, z, s, WEIDE, 0, true)];
  for (let i = 0; i < 12; i += 1) out.push(ding(NATUR, 'hanging_moss', x, s * (i % 2 ? 0.34 : 0.42), z, s * 0.75, WEIDE, i * 30));
  return out;
}

/* ---------- Neckarfront ---------- */

function neckarufer(): Bauwerk {
  const teile: OrtTeil[] = [klotz(0, 0, -7.4, 27, 0.3, 5, WASSER), klotz(0, 0, -10.2, 27, 0.55, 0.6, MAUER, true)];
  const haeuser: readonly [hoch: number, farbe: Farbe][] = [
    [6.2, [217, 118, 74]],
    [7.6, [234, 223, 196]],
    [5.6, [127, 163, 184]],
    [7, [201, 83, 75]],
    [6, [185, 201, 138]],
    [7.4, [233, 192, 106]],
  ];
  haeuser.forEach(([h, farbe], i) => {
    const x = -10.6 + i * 3.3;
    teile.push(klotz(x, 0, -12.1, 3.2, h, 3, farbe, true), dach(x, h, -12.1, 3.5, 2.6, 3.4, i % 2 ? ZIEGEL : [150, 70, 52]));
    for (let y = 1.4; y < h - 1; y += 1.8) for (const s of [-1, 1]) teile.push(klotz(x + s * 0.75, y, -10.55, 0.7, 0.95, 0.12, DUNKEL));
  });
  // Der Hölderlinturm, gelb und rund.
  teile.push(...rundturm(10.8, -11.4, 3.8, [238, 200, 98], SCHIEFER));
  // Stocherkähne mit Stocherer und Stange.
  for (const [x, z, f] of [[-5, -6.4, HOLZ], [6.5, -8.2, [150, 108, 70]]] as const) {
    teile.push(ding(NATUR, 'canoe', x, 0.26, z, [4.4, 2.6, 5.4], f, 90));
    teile.push(ding('mini-characters', 'male-b', x - 2.2, 0.5, z, 1.9));
    teile.push(klotz(x - 2.7, 0.2, z, 0.1, 3.6, 0.1, [196, 166, 112]));
    teile.push(ding('mini-characters', 'female-c', x + 0.8, 0.45, z, 1.5));
  }
  return { name: 'ufer', teile };
}

const NECKARFRONT = landOrt({
  id: 'neckarfront',
  name: 'Neckarfront',
  text: 'Unter den Trauerweiden, mit Blick auf die bunten Häuser.',
  tisch: [2, 6],
  spiele: [{ id: 'describe-duel', knopf: 'Verboten! spielen' }],
  schmuck: [
    ['survival-kit', 'signpost', -4.4, -1.4, KACHEL, 0, true],
    [TOWN, 'lantern', 4.4, -2, KACHEL * 0.9, 0, true],
    [TOWN, 'lantern', -4.4, 2.2, KACHEL * 0.9, 0, true],
    ['holiday-kit', 'bench', 5, 0.6, 1.8, 270, true],
    [NATUR, 'pot_large', 3.6, -3.6, 2.4, 0, true],
    [NATUR, 'flower_redA', 3.6, -3.6, 2.6, 0, false, 0.4],
    [NATUR, 'lily_large', -3, -12.6, 3, 0, false, 0.15],
    [NATUR, 'lily_small', 1.4, -11.8, 3, 0, false, 0.15],
  ],
  bauten: () => [neckarufer(), { name: 'weiden', teile: [...weide(-11, -1.5), ...weide(11.2, -2, 4), ...weide(-11.4, 7, 3.6)] }],
  boden: '#8aa45c',
});

/* ---------- Schloss Hohentübingen ---------- */

/** Das Schlossportal und der Museumssaal mit seinen Funden unter offenem Säulengang. */
function museumssaal(): Bauwerk {
  const ocker: Farbe = [226, 200, 150];
  const elfenbein: Farbe = [238, 226, 194];
  const teile: OrtTeil[] = [];
  for (const s of [-1, 1]) {
    teile.push(klotz(2 + s * 7.4, 0, -16.5, 9, 6.4, 3.4, ocker, true));
    for (let i = 0; i < 3; i += 1) {
      const x = 2 + s * (4.4 + i * 2.8);
      teile.push(dach(x, 6.4, -16.5, 3.1, 2.8, 3.8, ZIEGEL), klotz(x, 3.4, -14.75, 0.9, 1.5, 0.12, DUNKEL), klotz(x, 1, -14.75, 0.9, 1.3, 0.12, DUNKEL));
    }
  }
  // Das Portal: zwei Säulenpaare, Gebälk, Wappen und Giebel.
  for (const s of [-1, 1]) for (const dx of [2.2, 3.1]) teile.push(ding(TOWN, 'pillar-stone', 2 + s * dx, 0, -14.6, [3.4, 5.6, 3.4], KALK, 0, true));
  teile.push(klotz(2, 5.6, -15.2, 7.4, 1.1, 2, KALK), klotz(2, 6.7, -15.2, 5, 1.6, 1.6, ocker), klotz(2, 8.3, -15.2, 2.8, 0.8, 1.4, KALK));
  teile.push(klotz(2, 6.9, -14.35, 1.6, 1.2, 0.15, GOLD), klotz(2, 0, -17, 4.6, 5.6, 2, DUNKEL, true), dach(2, 9.1, -15.2, 2.4, 2, 1.8, SCHIEFER));
  // Funde auf Sockeln: Mammut, Löwe, Pferd (Hirsch), Bär (Koala) aus Elfenbein, dazu Säule und Tontöpfe.
  (['animal-elephant', 'animal-lion', 'animal-deer', 'animal-koala'] as const).forEach((m, i) => {
    const x = [-9.5, -5, 8.5, 12.5][i]!;
    teile.push(klotz(x, 0, -10.5, 1.9, 1, 1.9, KALK_DUNKEL, true), klotz(x, 1, -10.5, 2.2, 0.15, 2.2, KALK), ding('cube-pets', m, x, 1.15, -10.5, 1.15, elfenbein));
  });
  for (const x of [-7.3, 10.5]) teile.push(ding(NATUR, 'pot_large', x, 0, -10, 2.6, [186, 106, 70], 0, true), ding(NATUR, 'statue_obelisk', x, 0, -12.4, 3.4, elfenbein, 0, true));
  return { name: 'saal', teile };
}

const HOHENTUEBINGEN = landOrt({
  id: 'hohentuebingen',
  name: 'Schloss Hohentübingen',
  text: 'Vor dem Museumssaal mit den Funden aus der Eiszeit.',
  tisch: [8, 3],
  spiele: [{ id: 'timeline', knopf: 'Zeitstrahl spielen' }],
  schmuck: [
    // Ein kleiner Zeitstrahl aus Pfosten und Fähnchen.
    [TOWN, 'planks', 0, -3.4, [7.6, 1.6, 0.18], 0, false, 0.02],
    ...[-3.4, -1.7, 0, 1.7, 3.4].flatMap((x, i): Deko[] => [[TOWN, 'pillar-wood', x, -3.4, [1, 1.1, 1]], [TOWN, i % 2 ? 'banner-green' : 'banner-red', x - 0.62, -3.4, 1.6, 0, false, 0.2]]),
    ['survival-kit', 'chest', -4.6, -0.6, KACHEL * 1.3, 90, true],
    ['survival-kit', 'workbench', 4.6, -0.8, KACHEL * 1.2, 270, true],
    [TOWN, 'lantern', -4.6, 2.4, KACHEL * 0.9, 0, true],
    [TOWN, 'lantern', 4.6, 2.4, KACHEL * 0.9, 0, true],
  ],
  bauten: () => [
    museumssaal(),
    { name: 'turm-west', teile: rundturm(-14, -15.5, 5, [226, 200, 150], ZIEGEL) },
    { name: 'turm-ost', teile: rundturm(17, -15.5, 4.6, [226, 200, 150], ZIEGEL) },
    {
      name: 'westfluegel',
      teile: [-9, -5.4, -1.8].flatMap((z) => [klotz(-15.5, 0, z, 3.2, 5.6, 3.6, CREME, true), dach(-15.5, 5.6, z, 3.6, 2.6, 3.8, ZIEGEL), klotz(-13.85, 2.4, z, 0.12, 1.4, 0.9, DUNKEL)]),
    },
  ],
  boden: '#b6a684',
});

/* ---------- Schloss Roseck ---------- */

/** Das Schloss, wie die Welt es zeigt (`ammerauenNetz.ts`), für die Miniaturwelt; Mitte der Kuppe bei z = −3. */
function roseckNachbau(): Bauwerk[] {
  const haus: OrtTeil[] = [klotz(-1.5, 0, -8.5, 13, 8.5, 7, CREME)];
  for (let i = 0; i < 4; i += 1) haus.push(dach(-6.4 + i * 3.27, 8.5, -8.5, 3.6, 4, 7.4, ZIEGEL));
  // Staffelgiebel.
  for (const x of [-8, 5]) for (let i = 0; i < 4; i += 1) haus.push(klotz(x, 8.5 + i * 1.15, -8.5, 0.6, 1.15, 8 * (1 - i / 4.2), CREME));
  for (const y of [1.4, 3.9, 6.4]) for (let i = 0; i < 4; i += 1) haus.push(klotz(-6.4 + i * 3, y, -4.95, 0.8, 1.2, 0.12, DUNKEL));
  const fluegel = [klotz(-6.75, 0, -2, 4.5, 5, 6, CREME), dach(-6.75, 5, -3.5, 4.8, 2.4, 3.2, ZIEGEL), dach(-6.75, 5, -0.5, 4.8, 2.4, 3.2, ZIEGEL)];
  const turm = [
    klotz(7.2, 0, -7.5, 4.4, 15, 4.4, CREME),
    klotz(7.2, 14.6, -7.5, 5, 0.4, 5, MAUER),
    dach(7.2, 15, -7.5, 5.3, 6, 5.3, SCHIEFER),
    klotz(7.2, 21, -7.5, 0.1, 1.6, 0.1, DUNKEL),
    klotz(7.8, 22, -7.5, 1.2, 0.55, 0.06, GOLD),
    ...[4, 8, 12].map((y) => klotz(7.2, y, -5.25, 0.7, 1.1, 0.12, DUNKEL)),
  ];
  const mauer: OrtTeil[] = [];
  for (let i = 0; i < 36; i += 1) {
    const w = (i / 36) * Math.PI * 2;
    const [dx, dz] = [Math.cos(w) * 12.5, Math.sin(w) * 12.5];
    if (dz > 0 && Math.abs(dx) < 2.8) continue;
    mauer.push(klotz(dx, 0, dz - 3, 2.2, 1.8, 2.2, KALK_DUNKEL));
    if (i % 2 === 0) mauer.push(klotz(dx, 1.8, dz - 3, 1.1, 0.8, 1.1, KALK));
  }
  for (const s of [-1, 1]) mauer.push(klotz(s * 2.7, 0, 9.4, 1.2, 3.6, 1.4, KALK_DUNKEL), dach(s * 2.7, 3.6, 9.4, 1.5, 1.4, 1.6, ZIEGEL));
  const reben: OrtTeil[] = [];
  for (const s of [-1, 1]) for (const x of [16.5, 19, 21]) for (let z = -8; z <= 8; z += 3.2) reben.push(ding(NATUR, 'plant_bushDetailed', s * x, 0, z, 2.4, [110, 156, 54]));
  return [
    { name: 'hauptbau', teile: haus, nurMiniatur: true },
    { name: 'seitenfluegel', teile: fluegel, nurMiniatur: true },
    { name: 'bergfried', teile: turm, nurMiniatur: true },
    { name: 'ringmauer', teile: mauer, nurMiniatur: true },
    { name: 'reben', teile: reben, nurMiniatur: true },
  ];
}

const ROSECK = landOrt({
  id: 'roseck',
  name: 'Schloss Roseck',
  text: 'Im Schlosshof hoch über den Weinbergen.',
  tisch: [0.8, 1.5],
  spiele: [{ id: 'quartett', knopf: 'Quartett spielen' }],
  schmuck: [
    // Vier Fähnchen für die vier Karten eines Quartetts.
    ...([[-3.8, -3, 'banner-red'], [3.8, -3, 'banner-green'], [-3.8, 3.4, 'banner-green'], [5.4, 3, 'banner-red']] as const).flatMap(([x, z, m]): Deko[] => [
      [TOWN, 'pillar-wood', x, z, [1.2, 2.8, 1.2], 0, true],
      [TOWN, m, x - 0.6, z, KACHEL * 0.7, 0, false, 1.6],
    ]),
    ['survival-kit', 'barrel', 5.2, -1, KACHEL * 1.2, 0, true],
    ['survival-kit', 'barrel', 5.3, 0, KACHEL * 1.2, 0, true],
    [NATUR, 'pot_large', -3.8, 0.4, 2.4, 0, true],
    [NATUR, 'flower_redA', -3.8, 0.4, 2.6, 0, false, 0.4],
  ],
  bauten: roseckNachbau,
  boden: '#a99a72',
});

/* ---------- Festwiese Entringen ---------- */

const ROT: Farbe = [200, 62, 56];
const WEISS: Farbe = [244, 238, 222];

function festzelt(): Bauwerk {
  const teile: OrtTeil[] = [];
  for (let i = 0; i < 18; i += 1) teile.push(klotz(-8.5 + i, 0, -16.2, 1, 3.4, 0.25, i % 2 ? WEISS : ROT, true));
  for (const x of [-9, -3, 3, 9]) for (const z of [-16, -10]) teile.push(ding(TOWN, 'pillar-wood', x, 0, z, [1.6, 3.4, 1.6], HOLZ, 0, true));
  [-6, 0, 6].forEach((x, i) => {
    teile.push(dach(x, 3.4, -13, 6.4, 4.2, 6.6, i === 1 ? WEISS : ROT), klotz(x, 7.5, -13, 0.12, 1.4, 0.12, DUNKEL), klotz(x + 0.55, 8.4, -13, 1, 0.5, 0.06, i === 1 ? ROT : GOLD));
  });
  // Zackenborte über dem Eingang.
  for (let i = 0; i < 18; i += 1) teile.push(klotz(-8.5 + i, i % 2 ? 2.9 : 3.1, -9.8, 1, i % 2 ? 0.6 : 0.4, 0.12, i % 2 ? ROT : WEISS));
  return { name: 'festzelt', teile };
}

/** Lichterketten zwischen Masten, in x-Richtung (`laengs` false) oder z-Richtung. */
function lichterkette(x: number, z: number, glieder: number, laengs: boolean): OrtTeil[] {
  const out: OrtTeil[] = [];
  const an = (d: number): [number, number] => (laengs ? [x, z + d] : [x + d, z]);
  for (let i = 0; i < glieder; i += 1) {
    const [px, pz] = an(i * 2 + 1);
    out.push(teil('holiday-kit', 'lights-colored', px, 2.9, pz, 2, laengs ? 90 : 0));
  }
  for (const d of [0, glieder * 2]) {
    const [px, pz] = an(d);
    out.push(ding(TOWN, 'pillar-wood', px, 0, pz, [1, 3.6, 1], HOLZ, 0, true));
  }
  return out;
}

const FESTWIESE = landOrt({
  id: 'festwiese-entringen',
  name: 'Festwiese Entringen',
  text: 'Festzelt, Lichterketten und viele lange Tische.',
  tisch: [-3, 4],
  spiele: [
    { id: 'bingo', knopf: 'Bingo spielen' },
    { id: 'ten-stages', knopf: 'Zehn Stufen spielen' },
  ],
  schmuck: [
    // Zehn Stufen aus Klötzen, daneben die Lostrommel.
    ...Array.from({ length: 10 }, (_, i): Deko => [TOWN, 'wall-block', -5, 3 - i * 0.6, [0.55, 0.16 * (i + 1), 0.55], 0, true]),
    [TOWN, 'wheel', 4.4, -1.6, KACHEL * 1.6, 90, true],
    ['survival-kit', 'barrel', 4.8, 0.6, KACHEL * 1.2, 0, true],
    ['holiday-kit', 'present-a-cube', 4.4, 2.4, 1.2, 0, true],
    ['holiday-kit', 'present-b-round', 5, 3.2, 1.2, 0, true],
  ],
  bauten: () => {
    const maibaum: OrtTeil[] = [ding(TOWN, 'pillar-wood', 13, 0, -11, [2.4, 13, 2.4], WEISS, 0, true), dach(13, 13, -11, 1.4, 1.4, 1.4, ROT)];
    for (const y of [3, 6, 9]) maibaum.push(klotz(13, y, -11, 2.6, 0.2, 0.2, HOLZ), klotz(13, y - 0.6, -11, 0.5, 0.5, 0.35, y === 6 ? GOLD : ROT));
    maibaum.push(ding('holiday-kit', 'wreath-decorated', 13, 10.6, -10.7, 2.6));
    return [
      festzelt(),
      { name: 'maibaum', teile: maibaum },
      { name: 'kette-west', teile: lichterkette(-13, -9, 7, true) },
      { name: 'kette-ost', teile: lichterkette(13.5, -8, 7, true) },
      { name: 'kette-nord', teile: lichterkette(-8, -7.5, 8, false) },
      {
        name: 'buden',
        teile: [teil(TOWN, 'stall-red', -15.5, 0, -12, KACHEL, 90, true), teil(TOWN, 'stall-green', -15.5, 0, -8, KACHEL, 90, true), teil(TOWN, 'stall-red', 15.5, 0, -2, KACHEL, 270, true), teil('survival-kit', 'box', 15.5, 0, 1, KACHEL * 1.4, 0, true)],
      },
    ];
  },
  boden: '#86a552',
});

/* ---------- Wasserschloss Poltringen ---------- */

/** Teich, Steg und Schloss, wie die Welt sie zeigt (`ammerDoerfer.ts`); als ein breites Bauwerk, damit nichts auseinanderrückt. */
function wasserschlossNachbau(): Bauwerk {
  const rosa: Farbe = [238, 220, 196];
  const teile: OrtTeil[] = [
    // Teich rundum, in der Mitte die Insel.
    klotz(0, 0, -8.75, 22, 0.14, 4.5, WASSER),
    klotz(0, 0, 8.75, 22, 0.14, 4.5, WASSER),
    klotz(-8.75, 0, 0, 4.5, 0.14, 13, WASSER),
    klotz(8.75, 0, 0, 4.5, 0.14, 13, WASSER),
    klotz(0, 0, 0, 13, 0.4, 13, [128, 160, 92]),
    klotz(0, 0, -11.25, 23, 0.5, 0.5, MAUER),
    klotz(-11.25, 0, 0, 0.5, 0.5, 22, MAUER),
    klotz(11.25, 0, 0, 0.5, 0.5, 22, MAUER),
    klotz(0, 0.25, 9, 2.4, 0.2, 5.4, HOLZ),
    // Das Schloss mit Tor und Fenstern.
    klotz(0, 0.4, -0.75, 8, 6, 6.5, rosa),
    klotz(0, 0.4, 2.55, 1.6, 2.4, 0.15, HOLZ),
  ];
  for (const x of [-2, 2]) teile.push(dach(x, 6.4, -0.75, 4.4, 3.6, 7, ZIEGEL));
  for (const y of [1.6, 4.2]) for (const x of [-2.8, 2.8]) teile.push(klotz(x, y, 2.56, 0.9, 1.3, 0.12, DUNKEL));
  teile.push(klotz(0, 4.2, 2.56, 0.9, 1.3, 0.12, DUNKEL));
  for (const x of [-4.3, 4.3]) for (const z of [-4.2, 2.6]) teile.push(...rundturm(x, z, 3.3, rosa, ZIEGEL));
  // Stege, Geländer und Schilf am Rand.
  for (const s of [-1, 1]) {
    for (const z of [7, 9, 11]) teile.push(klotz(s * 1.2, 0.4, z, 0.16, 0.8, 0.16, HOLZ));
    for (let z = -9; z <= 6; z += 3) teile.push(ding(NATUR, 'crops_bambooStageA', s * 15.8, 0, z, 2.6, [124, 152, 70]), ding(NATUR, 'grass_large', s * 13.6, 0, z + 1.4, 3));
  }
  return { name: 'schloss', teile, nurMiniatur: true };
}

const POLTRINGEN = landOrt({
  id: 'poltringen',
  name: 'Wasserschloss Poltringen',
  text: 'Am Steg über dem Schlossteich.',
  tisch: [0, 14],
  spiele: [{ id: 'elevens', knopf: 'Elf zuerst! spielen' }],
  schmuck: [
    [TOWN, 'lantern', -3, -2, KACHEL * 0.9, 0, true],
    [TOWN, 'lantern', 3, -2, KACHEL * 0.9, 0, true],
    ['holiday-kit', 'bench', -5, 0, 1.8, 90, true],
    ['survival-kit', 'bucket', 4.6, -0.8, KACHEL, 0, true],
    [NATUR, 'canoe', 5.4, 0.6, 2.4, 0, true],
    [NATUR, 'flower_yellowA', -4.2, -1.8, 2.6],
    [NATUR, 'flower_purpleA', 4.2, -1.8, 2.6],
  ],
  bauten: () => [wasserschlossNachbau(), { name: 'weiden', teile: [...weide(-14.5, 12.5, 3.8), ...weide(14.5, 12.5, 3.8), ...weide(-15, -14, 4), ...weide(15, -14, 4)] }],
  boden: '#8aa458',
});

/* ---------- Ruine Kräheneck ---------- */

/** Bröckelnde Kalkwand in x-Richtung: Säulen verschiedener Höhe mit Fensterlöchern. */
function kalkwand(x: number, z: number, hoehen: readonly number[]): OrtTeil[] {
  const out: OrtTeil[] = [];
  hoehen.forEach((h, i) => {
    const px = x + i * 1.6;
    out.push(klotz(px, 0, z, 1.6, h, 1.3, i % 2 ? KALK : KALK_DUNKEL, true));
    if (h > 4 && i % 2 === 0) out.push(klotz(px, 2.4, z + 0.68, 0.6, 1.2, 0.1, DUNKEL));
  });
  return out;
}

const kraehe = (x: number, y: number, z: number, rotY: KenneyRotY = 0): OrtTeil => ding('cube-pets', 'animal-parrot', x, y, z, 0.42, [38, 36, 46], rotY);

const KRAEHENECK = landOrt({
  id: 'kraeheneck',
  name: 'Ruine Kräheneck',
  text: 'Zwischen alten Kalkwänden krächzen die Krähen.',
  tisch: [-3, 6],
  spiele: [{ id: 'drachenspiel', knopf: 'Drachenspiel spielen' }],
  schmuck: [
    ['survival-kit', 'campfire-pit', -4.6, 0, KACHEL * 1.2, 0, true],
    ['survival-kit', 'chest', -4.4, -2.6, KACHEL * 1.3, 0, true],
    [NATUR, 'stone_smallA', 4.4, -1.6, 2.4],
    [NATUR, 'stone_smallA', 5, -0.6, 1.6],
    // Ein Drachenei im Nest.
    [NATUR, 'campfire_stones', 4.4, 1.6, 2.2],
    ['cube-pets', 'animal-chick', 4.4, 1.6, 0.45, 0, false, 0.15],
    [TOWN, 'lantern', 3.4, -3.4, KACHEL * 0.9, 0, true],
  ],
  bauten: () => [
    // Die große Nordwand mit Eckturm.
    { name: 'nordwand', teile: [...kalkwand(-11, -13, [4.2, 6.4, 5.2, 7.4, 3.6, 2.2, 4.8, 5.8, 3]), kraehe(-9.4, 6.4, -13), kraehe(-6.2, 7.4, -13, 90), kraehe(0.2, 5.8, -13, 270)] },
    {
      name: 'eckturm',
      teile: [
        klotz(-14, 0, -13, 4, 10, 4, KALK, true),
        ...[[-1.4, -1.4, 2], [1.4, -1.4, 1.2], [-1.4, 1.4, 0.7]].map(([dx, dz, h]) => klotz(-14 + dx!, 10, -13 + dz!, 1.2, h!, 1.2, KALK_DUNKEL)),
        klotz(-14, 6, -10.95, 0.9, 1.6, 0.12, DUNKEL),
        klotz(-14, 2.6, -10.95, 0.9, 1.6, 0.12, DUNKEL),
        kraehe(-15.4, 12, -14.4),
        kraehe(-12.6, 11.2, -14.4, 180),
        kraehe(-14, 10, -12),
      ],
    },
    // Die Mauerreste, die die Welt schon zeigt.
    {
      name: 'reste',
      nurMiniatur: true,
      teile: [
        klotz(13, 0, -6, 9, 3.4, 1.2, KALK),
        klotz(8.5, 0, -1, 1.2, 2.2, 9, KALK_DUNKEL),
        klotz(15.5, 0, -10, 4, 6.5, 4, KALK),
        klotz(15.5, 6.5, -11.4, 1.2, 1.4, 1.2, KALK_DUNKEL),
        klotz(15, 0, 3, 5, 1.4, 1.1, KALK_DUNKEL),
        kraehe(11, 3.4, -6),
        kraehe(15.5, 6.5, -9.4, 90),
        kraehe(8.5, 2.2, 1, 270),
      ],
    },
    {
      name: 'truemmer',
      teile: [
        ...([[-13, -4, 'rock_largeB'], [-15, 2, 'rock_smallA'], [4, -15, 'rock_largeA'], [-1, -10, 'rock_smallB'], [7, -11, 'rock_largeC']] as const).map(([x, z, m]) => ding(NATUR, m, x, 0, z, 2.4, KALK, 0, true)),
        ding(NATUR, 'tree_thin', -15.5, 0, -6, 4, [96, 84, 70], 0, true),
        ding(NATUR, 'tree_pineTallA', 14, 0, -15, 4.5, undefined, 0, true),
        ding(NATUR, 'tree_pineTallA', 10, 0, -16, 3.6, undefined, 0, true),
      ],
    },
  ],
  boden: '#94a06a',
});

export const TUEBINGEN_ORTE: readonly SpielOrt[] = [NECKARFRONT, HOHENTUEBINGEN, ROSECK, FESTWIESE, POLTRINGEN, KRAEHENECK];
