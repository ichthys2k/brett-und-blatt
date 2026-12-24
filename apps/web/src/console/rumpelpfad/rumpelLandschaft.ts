/*
 * Landschaft um den Rumpelpfad, frei von three.js: ein langer See, durch den die Strecke läuft, mit Ufern und Hügeln zu
 * beiden Seiten, dazu Bäume, Felsen, Boote und Bauwerke aus den Kenney-Paketen (CC0) als reine Zierde ohne Kollision.
 * Alles fest gewürfelt, damit jedes Gerät dieselbe Gegend zeigt.
 */
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { RUMPEL_CHECKPOINTS, RUMPEL_END_X, RUMPEL_HALF_WIDTH, RUMPEL_WATER_Y, surfaceAt } from './rumpelCourse';

/** Ausdehnung des Geländes und Abstand seiner Stützstellen (m). */
export const LAND = { x0: -90, x1: Math.ceil(RUMPEL_END_X / 6) * 6 + 90, z0: -126, z1: 126, step: 6 } as const;
/** So weit reicht das Wasser neben der Strecke mindestens (m ab Wegmitte). */
export const LAKE_HALF_WIDTH = 15;

/** Abstand zur Strecke als Rechteck, davor und dahinter gerundet. */
function awayFromCourse(x: number, z: number): number {
  const dx = Math.max(-14 - x, x - (RUMPEL_END_X - 6), 0);
  return Math.hypot(dx, z);
}

/** Höhe des Geländes; unter Wasser liegt der Seegrund. */
export function landHeight(x: number, z: number): number {
  const d = awayFromCourse(x, z);
  const shore = LAKE_HALF_WIDTH + 5 + Math.sin(x / 23 + (z > 0 ? 1.4 : 0)) * 3.2;
  const up = d - shore;
  if (up < 0) return RUMPEL_WATER_Y + Math.max(-3, up * 0.45);
  const hills = 7 + 6 * Math.sin(x / 41 + (z > 0 ? 0 : 2.1)) + 4 * Math.sin(z / 27 + x / 63);
  const rise = Math.min(1, up / 60);
  return RUMPEL_WATER_Y + Math.min(2.4, up * 0.42) + rise * rise * (3 - 2 * rise) * (10 + hills) * (1 + Math.max(0, up - 60) / 90);
}

/** Fester Zufall (LCG), nur für die Zierde. */
function dice(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const TREES: readonly [string, number][] = [
  ['tree_default', 5],
  ['tree_oak', 6],
  ['tree_pineRoundA', 6],
  ['tree_pineTallA', 6.5],
  ['tree_fat', 6],
];
const ROCKS = ['rock_largeA', 'rock_largeC', 'rock_tallA', 'rock_tallE'] as const;

function buildDecor(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const rnd = dice(2412);
  const put = (kit: string, model: string, x: number, z: number, scale: number, rotY = rnd() * Math.PI * 2, y = landHeight(x, z)) => {
    out.push({ kit, model, pos: [x, y, z], rotY, scale });
  };
  // Baumgruppen an den Hängen, vorn lichter, hinten dichter.
  for (let x = -60; x < RUMPEL_END_X + 60; x += 7.5) {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k += 1) {
        const px = x + (rnd() - 0.5) * 9;
        const pz = side * (27 + k * 14 + rnd() * 12);
        if (landHeight(px, pz) < RUMPEL_WATER_Y + 1.2) continue;
        const [model, scale] = TREES[Math.floor(rnd() * TREES.length)]!;
        put('nature-kit', model, px, pz, scale * (0.8 + rnd() * 0.6));
      }
      if (rnd() < 0.55) put('nature-kit', ROCKS[Math.floor(rnd() * ROCKS.length)]!, x + rnd() * 5, side * (LAKE_HALF_WIDTH + 2.5 + rnd() * 5), 3 + rnd() * 3);
    }
  }
  // Wald und Hügel hinter dem Start und hinter dem Ziel.
  for (let i = 0; i < 26; i += 1) {
    const back = i % 2 === 0;
    const px = back ? -48 - rnd() * 34 : RUMPEL_END_X + 26 + rnd() * 40;
    const [model, scale] = TREES[i % TREES.length]!;
    put('nature-kit', model, px, (rnd() - 0.5) * 60, scale * (0.9 + rnd() * 0.6));
  }
  // Boote und Bojen auf dem See, wechselnd links und rechts.
  for (let i = 0, x = 14; x < RUMPEL_END_X - 10; i += 1, x += 41) {
    const side = i % 2 === 0 ? -1 : 1;
    put('watercraft-kit', i % 3 === 2 ? 'boat-tug-a' : 'boat-sail-a', x, side * 13.4, 0.9, side * 1.2 + rnd(), RUMPEL_WATER_Y - 0.1);
    put('watercraft-kit', 'buoy-flag', x + 21, -side * 12, 0.9, rnd() * 6, RUMPEL_WATER_Y);
  }
  // Landmarken: von weitem zu sehen, an jedem Abschnitt eine andere.
  const marks: readonly [string, number, number, number][] = [
    ['building-mill', 24, -40, 15],
    ['building-village', 58, 42, 17],
    ['building-castle', 118, -48, 22],
    ['building-watermill', 168, 36, 15],
    ['building-wizard-tower', 214, -42, 19],
    ['building-village', 262, 44, 17],
    ['building-mill', 306, -42, 15],
    ['building-castle', RUMPEL_END_X + 38, 0, 26],
  ];
  for (const [model, x, z, scale] of marks) {
    // Unter dem Sockel der Bauwerke fällt das Gelände: etwas einsinken lassen.
    put('hexagon-kit', model, x, z, scale, z === 0 ? -Math.PI / 2 : z > 0 ? Math.PI : 0, landHeight(x, z) - 0.6);
  }
  // Je Rastplatz zwei Banner am Rand: hier geht es nach einem Sturz weiter.
  for (const cp of RUMPEL_CHECKPOINTS) {
    if (cp.tag === 'start') continue;
    const [x] = cp.position;
    const y = surfaceAt(x) ?? 0;
    for (const side of [-1, 1]) out.push({ kit: 'castle-kit', model: 'flag-banner-long', pos: [x, y, side * (RUMPEL_HALF_WIDTH - 0.35)], rotY: Math.PI, scale: 1.5 });
  }
  return out;
}

export const RUMPEL_DECOR: readonly KenneyPlacement[] = buildDecor();
