/*
 * Ausstattung von Donautal (Kennung `albpass`) und Achalm (#2426): helle Kalkfelsen, Steinmännchen, die Albhütte am Pass, Weinberg,
 * Schäferkarren und Gipfelrast. Alles sind Teile von Orten (`biome.ts`): nichts wird gespeichert, und wo Spielende
 * bauen, fällt der Ort weg.
 */
import type { Ort, OrtTeil, Schicht } from '../biome';
import { ALBWEG } from '../ferne';
import { ACHALM } from '../geografie';
import { LAGEN, toLokal } from '../lage';
import { hash2, valueNoise } from '../rng';
import { wand, type Seite } from './wuestenBauten';

type Farbe = readonly [number, number, number];

/** Weißer Jura: helle Kalkbänke, leicht warm. */
const KALK = [
  [230, 222, 198],
  [252, 244, 222],
  [206, 200, 182],
] as const;
const HOLZ = [150, 104, 68] as const;
const SCHINDEL = [150, 70, 52] as const;
const LATSCHE = [64, 112, 70] as const;
const WACHOLDER = [72, 118, 84] as const;

const flaeche = (x: number, z: number, hx: number, hz = hx): Ort['flaeche'] => [x - hx, z - hz, x + hx, z + hz];
const teil = (kit: string, model: string, x: number, z: number, scale: number, mehr: Partial<OrtTeil> = {}): OrtTeil => ({ kit, model, x, z, scale, ...mehr });
const natur = (model: string, x: number, z: number, scale: number | [number, number, number], mehr: Partial<OrtTeil> = {}): OrtTeil => ({ model, x, z, scale, ...mehr });

/**
 * Eine Gruppe Kalkfelsen: eine hohe Felsnadel, zwei niedrige daneben, Geröll und Latschen. `tief`
 * versenkt die Blöcke so weit, dass sie auch am Hang nicht schweben.
 */
export function kalkfels(id: string, x: number, z: number, breit: number, hoch: number, tief = 4): Ort {
  const w = (i: number, k: number) => hash2(2429 + k, Math.round(x) + i, Math.round(z));
  const teile: OrtTeil[] = [];
  const tuerme: readonly (readonly [dx: number, dz: number, b: number, h: number])[] = [
    [0, 0, 1, 1],
    [0.85, 0.35, 0.65, 0.55],
    [-0.7, 0.55, 0.5, 0.35],
  ];
  tuerme.forEach(([dx, dz, bf, hf], n) => {
    const px = x + dx * breit;
    const pz = z + dz * breit;
    const basis = [px, pz] as const;
    const h = hoch * hf;
    const b = breit * bf;
    // Ein Sockel bis unter den Hang, darauf eine zerklüftete Nadel mit Nebenzacke.
    teile.push(
      { model: 'stone_largeA', x: px, z: pz, basis, dy: -tief, rotY: w(n, 3) * 360, scale: [b * 1.5, (tief + h * 0.3) / 0.3, b * 1.2], farbe: KALK[2], kern: [b * 0.4, h * 0.9, b * 0.36] as const },
      { model: 'stone_tallA', x: px, z: pz, basis, dy: -0.4, rotY: w(n, 4) * 360, scale: [b * 1.25, h * 0.9, b * 1.8], farbe: KALK[n % 3]! },
      { model: 'stone_tallA', x: px + b * 0.3, z: pz + (w(n, 2) - 0.5) * b * 0.4, basis, dy: -0.4, rotY: w(n, 5) * 360, scale: [b * 0.95, h * 0.58, b * 1.35], farbe: KALK[(n + 1) % 3]! },
      { model: 'stone_largeB', x: px - b * 0.35, z: pz + b * 0.25, basis, dy: -0.6, rotY: w(n, 6) * 360, scale: [b * 0.9, b * 1.3, b * 0.8], farbe: KALK[(n + 2) % 3]! },
    );
  });
  teile.push(natur('plant_bushLarge', x - breit * 0.45, z + breit * 0.55, breit * 0.8, { dy: hoch * 0.1, farbe: LATSCHE }));
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2 + w(i, 7);
    const r = breit * 1.15 + w(i, 8) * 2;
    const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
    teile.push(
      i % 3 === 0
        ? natur('plant_bushDetailed', px, pz, 3 + w(i, 9) * 2, { dy: -0.2, farbe: LATSCHE })
        : natur(i % 2 === 0 ? 'rock_largeB' : 'rock_smallA', px, pz, 2 + w(i, 9) * 2.4, { dy: -0.4, rotY: w(i, 10) * 360, farbe: KALK[i % 3]! }),
    );
  }
  return { id, flaeche: flaeche(x, z, breit * 1.3 + 2), teile };
}

/** x des Albwegs auf der Höhe `z`, beides lokal wie der Albpass (`lage.ts`; `ALBWEG` steht in Weltkoordinaten). */
function wegX(z: number): number {
  const weg = ALBWEG.map(([x, wz]) => toLokal(LAGEN.albpass, x, wz));
  for (let i = 1; i < weg.length; i += 1) {
    const [ax, az] = weg[i - 1]!;
    const [bx, bz] = weg[i]!;
    if (z >= az && z <= bz) return ax + ((bx - ax) * (z - az)) / (bz - az);
  }
  return weg.at(-1)![0];
}

/** Steinmännchen mit roter Wegmarke, abwechselnd links und rechts des Albwegs; je eines ist ein eigener Ort. */
export const STEINMAENNCHEN: readonly Ort[] = Array.from({ length: 10 }, (_, i): Ort => {
  const z = 1510 + i * 26;
  const x = Math.round((wegX(z) + (i % 2 === 0 ? 5.6 : -5.6)) * 10) / 10;
  const steine = [3.4, 2.7, 2.1, 1.5];
  let dy = -0.1;
  const teile = steine.map((s, k): OrtTeil => {
    const t = natur('stone_smallA', x, z, s, { dy, rotY: k * 40 + i * 17, farbe: KALK[(i + k) % 3]!, ...(k === 0 ? { kern: [0.5, 1.2, 0.5] as const } : {}) });
    dy += s * 0.13;
    return t;
  });
  teile.push(
    natur('stone_smallA', x, z, [0.9, 1.8, 0.9], { dy, farbe: [214, 70, 56] }),
    natur('flower_yellowA', x + 1.1, z + 0.4, 3.4),
    natur('grass_leafs', x - 1, z - 0.6, 3.2),
  );
  return { id: `steinmann-${i}`, flaeche: flaeche(x, z, 1.6), teile };
});

/** Die Albhütte am Nordende des Passes: Holzhaus mit Satteldach, Holzstoß, Bank, Zaun und Blumen. */
export function albhuette(x: number, z: number): Ort {
  const basis = [x, z] as const;
  const [b, t, hoch] = [8, 8, 3.2];
  const teile: OrtTeil[] = [];
  const seiten: readonly [Seite, number, number][] = [
    ['w', x - b / 2, z],
    ['o', x + b / 2, z],
    ['n', x, z - t / 2],
    ['s', x, z + t / 2],
  ];
  for (const [seite, mx, mz] of seiten) {
    for (const [i, d] of [-2, 2].entries()) {
      const quer = seite === 'w' || seite === 'o';
      // Die Tür zeigt nach Osten zum Weg.
      const model = seite === 'o' && i === 0 ? 'wall-wood-door' : 'wall-wood-window-shutters';
      teile.push(wand(model, quer ? mx : mx + d, quer ? mz + d : mz, seite, 4, hoch, [196, 142, 96], { basis }));
    }
  }
  teile[0] = { ...teile[0]!, basis };
  teile.push(
    teil('fantasy-town-kit', 'roof-high-gable', x, z, 1, { basis, dy: hoch - 0.05, scale: [b + 1, 3.6, t + 1], farbe: SCHINDEL, kern: [b / 2 + 0.2, hoch + 1.4, t / 2 + 0.2] }),
    teil('fantasy-town-kit', 'chimney', x - 1.6, z - 2, 2.2, { basis, dy: hoch + 1.6 }),
    teil('fantasy-town-kit', 'stall-bench', x + 5.2, z + 2.4, 1.6),
    natur('log_stack', x - 5.6, z + 1.4, 4, { kern: [1, 1.2, 1.4] }),
    natur('stump_round', x - 5.6, z - 2.4, 4),
    teil('survival-kit', 'barrel', x + 4.9, z - 3.4, 3, { kern: [0.4, 1.1, 0.4] }),
    teil('survival-kit', 'bucket', x + 5.9, z - 2.6, 3),
    teil('fantasy-town-kit', 'lantern', x + 5.8, z + 5.2, 1.8, { kern: [0.2, 2.8, 0.2] }),
    ...[-6, -3, 0, 3, 6].map((d) => natur('fence_simple', x + d, z + 8.4, 3, { kern: [1.5, 1, 0.15] })),
    ...Array.from({ length: 16 }, (_, i) => natur(i % 2 ? 'flower_redA' : 'flower_yellowA', x - 6.5 + i * 0.85, z + 7.2 + (i % 3) * 0.3, 4)),
  );
  return { id: 'albhuette', flaeche: flaeche(x, z, 10, 9.5), teile };
}

/** Zusätzliche Streuung am Pass: Bergwiese mit bunten Polstern, Latschen und hellem Geröll. */
export const ALB_SCHICHTEN: readonly Schicht[] = [
  {
    raster: 4.5,
    abstand: 1,
    waehle: (w, x, z) => {
      const polster = valueNoise(2430, x, z, 22);
      const art = w(4);
      const s = 3 + w(5) * 2;
      if (polster > 0.55 && art < 0.6) return { model: art < 0.3 ? 'flower_yellowA' : 'flower_purpleA', scale: s };
      if (art < 0.3) return { model: art < 0.18 ? 'grass_leafs' : 'grass_large', scale: s, farbe: [128, 164, 82] };
      return null;
    },
  },
  {
    raster: 10,
    abstand: 1.6,
    waehle: (w, x, z) => {
      if (w(4) > (valueNoise(2432, x, z, 48) > 0.5 ? 0.6 : 0.16)) return null;
      const art = w(5);
      const s = 4 + w(6) * 3;
      if (art < 0.55) return { model: art < 0.3 ? 'plant_bushLarge' : 'plant_bushDetailed', scale: s, farbe: LATSCHE };
      if (art < 0.7) return { model: 'tree_pineSmallA', scale: s * 0.7, kern: [0.3, 2] };
      return { model: art < 0.85 ? 'rock_largeB' : 'rock_tallA', scale: s * 0.8, farbe: KALK[Math.floor(w(7) * 3)]!, kern: [s * 0.22, s * 0.3] };
    },
  },
];

/** Wacholderheide, Blumenwiese und Streuobst an den Hängen der Achalm. */
export const ACHALM_SCHICHTEN: readonly Schicht[] = [
  {
    raster: 8.5,
    abstand: 1.6,
    gross: true,
    waehle: (w, x, z) => {
      if (valueNoise(2433, x, z, 52) < 0.52 || w(4) > 0.55) return null;
      const s = 0.8 + w(5) * 0.6;
      return { model: 'tree_pineSmallA', scale: [2.4 * s, 4.6 * s, 2.4 * s], farbe: WACHOLDER, kern: [0.3, 2.4] };
    },
  },
  {
    raster: 6,
    abstand: 1,
    waehle: (w, x, z) => {
      if (valueNoise(2434, x, z, 30) < 0.46 || w(4) > 0.7) return null;
      const art = valueNoise(2435, x, z, 18);
      return { model: art < 0.45 ? 'flower_yellowA' : art < 0.6 ? 'flower_redA' : 'flower_purpleA', scale: 2.4 + w(6) * 1.2 };
    },
  },
  {
    // Streuobst am Hangfuß: lockere, runde Kronen rings um den Berg.
    raster: 14,
    abstand: 2.4,
    gross: true,
    waehle: (w, x, z) => {
      const r = Math.hypot(x - ACHALM.x, z - ACHALM.z);
      if (r < 88 || r > 150 || w(4) > 0.55) return null;
      return { model: w(5) < 0.55 ? 'tree_oak' : 'tree_fat', scale: 3.4 + w(6) * 1.6, kern: [0.3, 3] };
    },
  },
  {
    // Büschel und kleine Sträucher, damit die Hänge nicht glatt wirken.
    raster: 7,
    abstand: 1,
    waehle: (w) => {
      const art = w(4);
      if (art > 0.4) return null;
      const s = 2.8 + w(5) * 1.8;
      return art < 0.33 ? { model: 'grass_leafs', scale: s, farbe: [150, 186, 84] } : { model: 'plant_bushSmall', scale: s };
    },
  },
];

/** Weinberg am Südfuß: Rebzeilen an Pfählen, Trockenmauern und ein Wengerthäusle. */
export function weinberg(x: number, z: number): Ort {
  const teile: OrtTeil[] = [];
  for (let r = 0; r < 6; r += 1) {
    const rz = z - 10 + r * 4;
    for (let i = 0; i < 24; i += 1) {
      const rx = x - 18.4 + i * 1.6;
      teile.push(natur('plant_bushDetailed', rx, rz, [3, 3.6, 2.2], { rotY: (i % 4) * 90, farbe: r % 2 ? [122, 166, 60] : [146, 180, 66] }));
      if (i % 4 === 0) teile.push(teil('fantasy-town-kit', 'pillar-wood', rx - 0.8, rz, 1, { dy: -0.2, scale: [0.9, 1.9, 0.9], farbe: HOLZ }));
      if (i % 4 === 2) teile.push(natur('stone_smallA', rx, rz + 0.55, [1.1, 2.4, 1.1], { dy: 0.3, farbe: [138, 74, 160] }));
    }
    for (let i = 0; i < 16; i += 1) teile.push(natur('stone_smallFlatA', x - 18 + i * 2.4, rz + 2, [5, 6, 3], { dy: -0.1, rotY: i % 2 ? 180 : 0, farbe: KALK[(i + r) % 3]! }));
  }
  const [hx, hz] = [x + 23, z - 2];
  const basis = [hx, hz] as const;
  teile.push(
    teil('fantasy-town-kit', 'wall-block', hx, hz, 1, { basis, dy: -0.3, scale: [3.6, 2.9, 3.6], farbe: KALK[1], kern: [1.8, 2.6, 1.8] }),
    teil('fantasy-town-kit', 'roof-point', hx, hz, 1, { basis, dy: 2.55, scale: [4.4, 3.2, 4.4], farbe: SCHINDEL }),
    teil('survival-kit', 'barrel', hx - 2.8, hz + 2, 3, { kern: [0.4, 1.1, 0.4] }),
    teil('survival-kit', 'barrel', hx - 2.8, hz + 3.4, 3, { kern: [0.4, 1.1, 0.4] }),
    teil('fantasy-town-kit', 'cart', hx + 1, hz + 5, 2.2, { rotY: 90, kern: [1.1, 1.1, 1.1] }),
  );
  return { id: 'weinberg', flaeche: flaeche(x + 3, z, 23, 13), teile };
}

/** Der Schäfer hat hier seinen Karren mit Pferch und Tränke. */
export function schaeferkarren(x: number, z: number): Ort {
  const basis = [x - 4, z] as const;
  return {
    id: 'schaeferkarren',
    flaeche: flaeche(x, z, 8),
    teile: [
      teil('fantasy-town-kit', 'cart', x - 4, z, 2.6, { basis, rotY: 0, kern: [1.3, 2.4, 1.6] }),
      teil('fantasy-town-kit', 'wall-wood-block', x - 4, z, 1, { basis, dy: 1, scale: [2, 1.6, 2.8], farbe: [170, 120, 80] }),
      teil('fantasy-town-kit', 'roof-high-gable', x - 4, z, 1, { basis, dy: 2.55, scale: [2.4, 1.1, 3.2], farbe: [92, 124, 92] }),
      ...[-4, -1, 2].flatMap((d): OrtTeil[] => [natur('fence_simple', x + d + 2, z - 3.4, 3, { kern: [1.5, 1, 0.15] }), natur('fence_simple', x + d + 2, z + 6.4, 3, { kern: [1.5, 1, 0.15] })]),
      ...[-3, 0, 3].map((d) => natur('fence_simple', x + 7.6, z + d, 3, { rotY: 270, kern: [0.15, 1, 1.5] })),
      natur('log', x + 3, z + 1, 4),
      teil('survival-kit', 'bucket', x + 3, z + 2.4, 3),
      natur('campfire_stones', x - 4, z + 4.6, 3.4),
      natur('campfire_logs', x - 4, z + 4.6, 2.8),
    ],
  };
}

/** Rast unter der Burg: Bänke, Wimpel und ein Bett aus Albblumen. */
export function gipfelrast(x: number, z: number): Ort {
  return {
    id: 'gipfelrast',
    flaeche: flaeche(x, z, 6, 4),
    teile: [
      teil('fantasy-town-kit', 'stall-bench', x - 3, z, 1.6, { rotY: 90 }),
      teil('fantasy-town-kit', 'stall-bench', x + 3, z, 1.6, { rotY: 90 }),
      teil('castle-kit', 'flag', x, z + 1, 4.4, { farbe: [190, 66, 50] }),
      ...Array.from({ length: 20 }, (_, i) => {
        const a = (i / 20) * Math.PI * 2;
        return natur(i % 2 ? 'flower_redA' : 'flower_yellowA', x + Math.cos(a) * (1.4 + (i % 3) * 0.3), z + 1 + Math.sin(a) * 1.3, 4);
      }),
    ],
  };
}
