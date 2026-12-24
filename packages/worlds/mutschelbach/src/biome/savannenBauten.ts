/*
 * Ausstattung der Savanne (#2426): Affenbrotbäume, Granitkuppen, ein Ausguck am Wasserloch, Grün am Ufer, Termitenhügel,
 * Büsche und bunte Grasflecken. Orte und Streuung wie in `biome.ts`: nichts wird gespeichert, und wo Spielende bauen, fällt
 * der Ort weg.
 */
import type { Ort, OrtTeil, Schicht } from '../biome';
import { WASSERLOCH } from '../ferne';
import { WASSER_Y } from '../relief';
import { hash2, valueNoise } from '../rng';

const RINDE = [168, 122, 92] as const;
const LAUB = [
  [116, 150, 62],
  [146, 164, 66],
] as const;
const GRANIT = [
  [178, 136, 108],
  [198, 156, 120],
  [152, 118, 100],
] as const;
const TERMITEN = [178, 104, 62] as const;
const HOLZ = [146, 100, 64] as const;
const STROH = [214, 170, 88] as const;

const flaeche = (x: number, z: number, hx: number, hz = hx): Ort['flaeche'] => [x - hx, z - hz, x + hx, z + hz];
const natur = (model: string, x: number, z: number, scale: number | [number, number, number], mehr: Partial<OrtTeil> = {}): OrtTeil => ({ model, x, z, scale, ...mehr });

/** Ein Affenbrotbaum: dicker Stamm, flache Äste mit Laubpolstern, Wurzelwerk und Gras. `g` ist die Größe. */
export function affenbrotbaum(id: string, x: number, z: number, g = 1): Ort {
  const basis = [x, z] as const;
  const w = (i: number) => hash2(2436 + i, Math.round(x), Math.round(z));
  const hoch = 8 * g;
  const teile: OrtTeil[] = [
    natur('stump_round', x, z, [13 * g, hoch / 0.16, 11 * g], { basis, dy: -0.3, farbe: RINDE, kern: [1.7 * g, hoch, 1.7 * g] }),
    natur('stump_round', x, z, [10 * g, 16 * g, 10 * g], { basis, dy: hoch - 1.6, rotY: 45, farbe: RINDE }),
  ];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + w(i);
    const r = (i % 2 === 0 ? 3.6 : 2.2) * g;
    const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
    const dy = hoch + (i % 3) * 0.8 * g - 0.2;
    teile.push(
      // Ast: von der Mitte zum Laubpolster.
      natur('log', (x + px) / 2, (z + pz) / 2, [4 * g, 5 * g, r / 0.7], { basis, dy: hoch - 0.6 + (i % 3) * 0.4 * g, rotY: 90 - (a * 180) / Math.PI, farbe: RINDE }),
      natur('plant_bushLarge', px, pz, [9 * g, 7 * g, 9 * g], { basis, dy, rotY: i * 60, farbe: LAUB[i % 2]! }),
    );
  }
  teile.push(natur('plant_bushLarge', x, z, [10 * g, 9 * g, 10 * g], { basis, dy: hoch + 1.4 * g, farbe: LAUB[1] }));
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2;
    const r = (2.8 + (i % 3)) * g;
    teile.push(natur(i % 4 === 0 ? 'rock_smallC' : 'grass_large', x + Math.cos(a) * r, z + Math.sin(a) * r, i % 4 === 0 ? 3 : [4, 6, 4], { dy: -0.1, farbe: i % 4 === 0 ? GRANIT[0] : STROH }));
  }
  return { id, flaeche: flaeche(x, z, 6 * g), teile };
}

/** Eine Granitkuppe: aufgetürmte runde Blöcke mit einem Wackelstein obenauf, Gestrüpp und einem Kaktus-artigen Dorn. */
export function granitkuppe(id: string, x: number, z: number, g = 1): Ort {
  const basis = [x, z] as const;
  const w = (i: number, k: number) => hash2(2437 + k, Math.round(x) + i, Math.round(z));
  const bloecke: readonly (readonly [model: string, dx: number, dz: number, dy: number, sx: number, sy: number])[] = [
    ['rock_largeA', 0, 0, -0.8, 11, 11],
    ['rock_largeB', 5, 1.6, -0.6, 8, 9],
    ['rock_largeC', -4.6, 2.6, -0.8, 8, 7],
    ['rock_largeA', 1, -4.4, -0.6, 7, 8],
    ['rock_largeB', 0.6, 0.4, 3.2, 6.4, 8],
    ['rock_largeC', -0.6, -0.4, 5.8, 3.6, 4.4],
  ];
  const teile = bloecke.map(([model, dx, dz, dy, sx, sy], i): OrtTeil =>
    natur(model, x + dx * g, z + dz * g, [sx * g, sy * g, sx * 0.85 * g], { basis, dy: dy * g, rotY: w(i, 1) * 360, farbe: GRANIT[i % 3]!, ...(i < 4 ? { kern: [sx * 0.3 * g, sy * 0.34 * g, sx * 0.3 * g] as const } : {}) }),
  );
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2 + w(i, 2);
    const r = (7 + w(i, 3) * 3) * g;
    const art = i % 3;
    teile.push(natur(art === 0 ? 'plant_bushLarge' : art === 1 ? 'grass_large' : 'rock_smallA', x + Math.cos(a) * r, z + Math.sin(a) * r, art === 1 ? [4, 7, 4] : 4 + w(i, 4) * 3, { dy: -0.2, farbe: art === 0 ? LAUB[0] : art === 1 ? STROH : GRANIT[i % 3]! }));
  }
  return { id, flaeche: flaeche(x, z, 9 * g), teile };
}

/** Holzausguck mit Dach, über zwei Stufen zu ersteigen; Blick nach Osten aufs Wasserloch. */
export function ausguck(x: number, z: number): Ort {
  const basis = [x, z] as const;
  const bohlen = (px: number, pz: number, b: number, t: number, h: number, farbe: readonly [number, number, number] = HOLZ): OrtTeil => ({ kit: 'fantasy-town-kit', model: 'planks', x: px, z: pz, basis, scale: [b, h / 0.06, t], farbe, kern: [b / 2, h, t / 2] });
  const teile: OrtTeil[] = [
    bohlen(x, z, 6, 6, 1.8),
    bohlen(x - 3.8, z, 1.6, 2.4, 1.2),
    bohlen(x - 5.4, z, 1.6, 2.4, 0.6),
    ...[-2.8, 2.8].flatMap((dx) => [-2.8, 2.8].map((dz): OrtTeil => ({ kit: 'fantasy-town-kit', model: 'pillar-wood', x: x + dx, z: z + dz, basis, dy: 1.8, scale: [1.6, 2.9, 1.6], farbe: HOLZ }))),
    { kit: 'fantasy-town-kit', model: 'roof-point', x, z, basis, dy: 4.6, scale: [7.4, 4.2, 7.4], farbe: STROH },
    ...[-1.5, 1.5].map((dz) => natur('fence_simple', x + 2.9 - 1.38, z + dz, 3, { basis, dy: 1.8, rotY: 270 })),
    ...[-1.5, 1.5].map((dx) => natur('fence_simple', x + dx, z - 1.52, 3, { basis, dy: 1.8 })),
    { kit: 'fantasy-town-kit', model: 'stall-bench', x: x + 0.8, z: z + 1.6, basis, dy: 1.8, scale: 1.4 },
    { kit: 'castle-kit', model: 'flag-pennant', x, z, basis, dy: 6.5, scale: 2.4, farbe: [220, 80, 56] },
    { kit: 'survival-kit', model: 'barrel', x: x + 1.6, z: z + 5, scale: 3, kern: [0.4, 1.1, 0.4] },
    { kit: 'survival-kit', model: 'box', x: x - 0.4, z: z + 4.6, scale: 3.4 },
  ];
  return { id: 'ausguck', flaeche: flaeche(x - 1.4, z, 6, 6), teile };
}

/** Grüner Saum ums Wasserloch: Schilf, Palmen, Blüten und Seerosen; der Zugang von Norden bleibt offen. */
export const UFER_GRUEN: readonly OrtTeil[] = [
  ...Array.from({ length: 70 }, (_, i): OrtTeil | null => {
    const w = (k: number) => hash2(2438 + k, i, 3);
    const a = (i / 70) * Math.PI * 2 + w(1) * 0.08;
    const r = WASSERLOCH.r + 1.8 + w(2) * 6;
    const [x, z] = [WASSERLOCH.x + Math.cos(a) * r, WASSERLOCH.z + Math.sin(a) * r];
    if (z < WASSERLOCH.z - 18) return null;
    const art = w(3);
    const rotY = w(4) * 360;
    if (art < 0.45) return natur('grass_leafsLarge', x, z, 5 + w(5) * 3, { rotY, farbe: [134, 188, 74] });
    if (art < 0.8) return natur('plant_flatTall', x, z, 4 + w(5) * 3, { rotY, farbe: [168, 190, 80] });
    return natur(['flower_redA', 'flower_yellowA', 'flower_purpleA'][i % 3]!, x, z, 5, { rotY });
  }).filter((t): t is OrtTeil => t !== null),
  ...[0.3, 0.9, 2.4, 3.4, 4.0].map((a, i): OrtTeil => natur(i % 2 ? 'tree_palmBend' : 'tree_palmDetailedTall', WASSERLOCH.x + Math.cos(a) * (WASSERLOCH.r + 11), WASSERLOCH.z + Math.sin(a) * (WASSERLOCH.r + 11), 6 + (i % 3), { rotY: i * 70, farbe: [132, 186, 76], kern: [0.4, 5, 0.4] })),
  ...Array.from({ length: 11 }, (_, i): OrtTeil => {
    const a = 0.4 + i * 0.55;
    const r = 7 + (i % 3) * 3.2;
    return natur(i % 3 === 0 ? 'lily_large' : 'lily_small', WASSERLOCH.x + Math.cos(a) * r, WASSERLOCH.z + Math.sin(a) * r, 8, { basis: [WASSERLOCH.x, WASSERLOCH.z], dy: WASSER_Y + 1.72, rotY: i * 47 });
  }),
];

/** Termitenhügel, Dornbüsche und bunte Grasflecken zwischen den Schirmbäumen. */
export const SAVANNEN_SCHICHTEN: readonly Schicht[] = [
  {
    raster: 34,
    abstand: 2.4,
    gross: true,
    waehle: (w) => {
      if (w(4) > 0.45) return null;
      const s = 2 + w(5) * 1.8;
      return { model: 'rock_tallC', scale: [s, s * 1.5, s], farbe: TERMITEN, kern: [s * 0.3, s * 1.1], dazu: { model: 'rock_tallA', dy: -0.3, scale: [s * 1.5, s * 0.8, s * 0.7], farbe: TERMITEN } };
    },
  },
  {
    raster: 11,
    abstand: 1.4,
    waehle: (w, x, z) => {
      if (w(4) > (valueNoise(2439, x, z, 55) > 0.52 ? 0.6 : 0.12)) return null;
      const s = 4.5 + w(5) * 3.5;
      return { model: w(6) < 0.5 ? 'plant_bushLarge' : 'plant_bushDetailed', scale: [s, s * 0.85, s], farbe: LAUB[Math.floor(w(7) * 2)]! };
    },
  },
  {
    // Flecken in rötlichem und hellem Gold.
    raster: 4.6,
    abstand: 1,
    waehle: (w, x, z) => {
      if (valueNoise(2440, x, z, 24) < 0.66 || w(4) > 0.6) return null;
      const s = 2.6 + w(6) * 1.4;
      return { model: 'grass_leafs', scale: [s, s * 1.3, s], farbe: valueNoise(2441, x, z, 20) < 0.5 ? [222, 156, 72] : [236, 204, 100] };
    },
  },
];
