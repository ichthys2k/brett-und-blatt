/*
 * Der Stocherkahn als Netz: flacher Boden, an beiden Enden gleich und hochgezogen, leicht ausgestellte Bordwände aus
 * Lärche, Spanten, Sitzbrettleisten, Sitzbretter mit Lehnbrettern, der Stand des Stocherers mit Klappe für den Anker,
 * Ringe und Kette. Ursprung auf der Wasserlinie, Bug nach +z.
 */
import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, TorusGeometry } from 'three';
import { KAHN, SITZBRETTER } from '../stocherkahn/masse';
import { netz, type Teil } from './netz';

/** Querschnitte: Lage, halbe Breite oben, Unterkante, Oberkante. */
const SPANT: readonly (readonly [number, number, number, number])[] = [
  [-5.2, 0.46, 0.27, 0.52], [-4.9, 0.56, 0.17, 0.48], [-4.3, 0.69, 0.0, 0.43], [-3.6, 0.75, -0.13, 0.4],
  [0, 0.78, -0.15, 0.38],
  [3.6, 0.75, -0.13, 0.4], [4.3, 0.69, 0.0, 0.43], [4.9, 0.56, 0.17, 0.48], [5.2, 0.46, 0.27, 0.52],
];
const WAND = 0.06;

/** Halbe Innenbreite und Bodenhöhe an der Stelle `z`. */
export function innen(z: number): { halb: number; boden: number; oben: number } {
  let i = 1;
  while (i < SPANT.length - 1 && SPANT[i]![0] < z) i += 1;
  const [a, b] = [SPANT[i - 1]!, SPANT[i]!];
  const t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])));
  const misch = (k: 1 | 2 | 3) => a[k] + (b[k] - a[k]) * t;
  return { halb: misch(1) - WAND, boden: Math.max(KAHN.boden, misch(2) + 0.05), oben: misch(3) };
}

type P = readonly [number, number, number];

function flaechen(vierecke: readonly (readonly [P, P, P, P])[]): BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  vierecke.forEach((v, i) => {
    for (const p of v) pos.push(...p);
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function rumpf(): Teil[] {
  const aussen: [P, P, P, P][] = [];
  const drin: [P, P, P, P][] = [];
  const boden: [P, P, P, P][] = [];
  const rand: [P, P, P, P][] = [];
  for (let i = 1; i < SPANT.length; i += 1) {
    const [za, wa, ua, oa] = SPANT[i - 1]!;
    const [zb, wb, ub, ob] = SPANT[i]!;
    const [fa, fb] = [innen(za).boden, innen(zb).boden];
    for (const s of [-1, 1]) {
      aussen.push([[s * wa * 0.86, ua, za], [s * wb * 0.86, ub, zb], [s * wb, ob, zb], [s * wa, oa, za]]);
      drin.push([[s * (wa * 0.88 - WAND), fa, za], [s * (wb * 0.88 - WAND), fb, zb], [s * (wb - WAND), ob, zb], [s * (wa - WAND), oa, za]]);
      rand.push([[s * (wa + 0.02), oa + 0.02, za], [s * (wb + 0.02), ob + 0.02, zb], [s * (wb - WAND - 0.02), ob + 0.02, zb], [s * (wa - WAND - 0.02), oa + 0.02, za]]);
    }
    aussen.push([[-wa * 0.86, ua, za], [-wb * 0.86, ub, zb], [wb * 0.86, ub, zb], [wa * 0.86, ua, za]]);
    boden.push([[-(wa * 0.88 - WAND), fa, za], [-(wb * 0.88 - WAND), fb, zb], [wb * 0.88 - WAND, fb, zb], [wa * 0.88 - WAND, fa, za]]);
  }
  for (const e of [SPANT[0]!, SPANT[SPANT.length - 1]!]) {
    const [z, w, u, o] = e;
    aussen.push([[-w * 0.86, u, z], [w * 0.86, u, z], [w, o, z], [-w, o, z]]);
  }
  const null3 = [0, 0, 0] as const;
  return [
    [flaechen(aussen), '#8a5631', null3],
    [flaechen(drin), '#b47f4c', null3],
    [flaechen(boden), '#c0925f', null3],
    [flaechen(rand), '#5e3b20', null3],
  ];
}

/** `vertaeut`: mit Kette und Lehnbrettern als Stapel, wie er am Steg liegt. */
export function kahnGeo(vertaeut = false): BufferGeometry {
  const teile: Teil[] = rumpf();
  // Spanten: Bodenhölzer und Kniee.
  for (let z = -3.9; z <= 3.9; z += 0.65) {
    const i = innen(z);
    teile.push([new BoxGeometry(i.halb * 2 * 0.9, 0.035, 0.09), '#8f6038', [0, i.boden + 0.018, z]]);
    for (const s of [-1, 1]) teile.push([new BoxGeometry(0.05, i.oben - i.boden, 0.09), '#8f6038', [s * (i.halb - 0.04), (i.oben + i.boden) / 2, z], [0, 0, -s * 0.12]]);
  }
  // Sitzbrettleisten, darauf die Sitzbretter.
  for (const s of [-1, 1]) teile.push([new BoxGeometry(0.07, 0.05, 6.4), '#5e3b20', [s * 0.66, KAHN.sitz - 0.05, 0.05]]);
  SITZBRETTER.forEach((z, i) => {
    teile.push([new BoxGeometry(1.4, 0.045, 0.27), i % 2 ? '#d3a96f' : '#c99a5f', [0, KAHN.sitz, z]]);
    // Lehnbretter: an beiden Enden zwischen Bordwand und Leiste gesteckt, leicht nach außen geneigt.
    if (!vertaeut) for (const s of [-1, 1]) teile.push([new BoxGeometry(0.035, 0.46, 0.55), '#dab77f', [s * 0.69, KAHN.sitz + 0.2, z], [0, 0, -s * 0.24]]);
  });
  if (vertaeut) for (let n = 0; n < 5; n += 1) teile.push([new BoxGeometry(0.55, 0.035, 0.5), n % 2 ? '#dab77f' : '#cfa76d', [0.02 * (n % 3), KAHN.boden + 0.06 + n * 0.04, 3.45]]);
  // Stand des Stocherers am Heck (mit Klappe über dem Ankerfach) und das kleine Deck am Bug.
  for (let z = -4.95; z <= -3.5; z += 0.21) teile.push([new BoxGeometry(innen(z).halb * 2, 0.05, 0.19), '#a9743f', [0, KAHN.stand - 0.025, z]]);
  teile.push([new BoxGeometry(0.62, 0.012, 0.55), '#7d522d', [0, KAHN.stand + 0.004, -3.95]]);
  teile.push([new TorusGeometry(0.05, 0.012, 5, 10).rotateX(Math.PI / 2), '#4a4f55', [0, KAHN.stand + 0.02, -3.78]]);
  for (let z = 3.9; z <= 4.95; z += 0.21) teile.push([new BoxGeometry(innen(z).halb * 2, 0.05, 0.19), '#a9743f', [0, KAHN.stand - 0.025, z]]);
  // Querholz unter jedem Deck.
  for (const z of [-3.48, 3.85]) teile.push([new BoxGeometry(innen(z).halb * 2, KAHN.stand - KAHN.boden, 0.07), '#7d522d', [0, (KAHN.stand + KAHN.boden) / 2, z]]);
  // Ringe an beiden Enden; am Bug die Kette mit dem Stahlseil.
  for (const s of [-1, 1]) teile.push([new TorusGeometry(0.09, 0.018, 6, 12), '#4a4f55', [0, 0.47, s * 5.22]]);
  if (vertaeut) {
    for (let i = 0; i < 7; i += 1) teile.push([new TorusGeometry(0.05, 0.012, 5, 8).rotateY(i % 2 ? Math.PI / 2 : 0), '#4a4f55', [0, 0.4 - i * 0.075, 5.27 + i * 0.008]]);
    // Die Stange liegt flach im Kahn.
    teile.push([new CylinderGeometry(0.035, 0.035, KAHN.stange, 7).rotateX(Math.PI / 2), '#d8b98a', [-0.45, KAHN.boden + 0.1, -0.4]]);
  }
  return netz(teile);
}

/** Die Stange: Holz, unten mit Eisenschuh, Mitte im Ursprung, Fuß bei −y. */
export function stangeGeo(): BufferGeometry {
  const l = KAHN.stange;
  return netz([
    [new CylinderGeometry(0.031, 0.036, l, 8), '#d9b27a', [0, 0, 0]],
    [new CylinderGeometry(0.05, 0.05, 0.22, 8), '#43474d', [0, -l / 2 + 0.11, 0]],
    [new CylinderGeometry(0.038, 0.006, 0.18, 8), '#43474d', [0, -l / 2 - 0.08, 0]],
    [new CylinderGeometry(0.045, 0.045, 0.06, 8), '#2b5d76', [0, l / 2 - 0.5, 0]],
  ]);
}
