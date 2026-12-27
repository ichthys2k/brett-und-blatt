import { GeoBuilder, MOVE, TEAM, TEAM_DARK, TEAM_LIGHT, roundRect, starShape } from '../geo';
import { CREAM, GOLD, INK, SKIN, WOOD, WOOD_DARK, crown, face, feet, hand } from '../kit';
import { pips } from './dora';

/* Aufgestellte Dinge der Schneeball-Arena (Schaf, Schneefass, Dominosteine) und das zum Riesen gekrönte Bäuerchen. */

export function schaf(b: GeoBuilder): void {
  const wool = '#f7f2e8';
  for (const x of [0.17, -0.17]) for (const z of [0.2, -0.2]) b.moving((x > 0) === (z > 0) ? MOVE.footL : MOVE.footR, [x, 0.25, z], () => b.tube(0.055, 0.05, 0.28, INK, { at: [x, 0.14, z] }, 5));
  b.ball(0.33, wool, { at: [0, 0.47, -0.04], scale: [1, 0.9, 1.2] }, 9, 6);
  for (const [x, y, z] of [[0.2, 0.6, 0.12], [-0.2, 0.6, 0.12], [0.18, 0.62, -0.24], [-0.18, 0.62, -0.24], [0, 0.72, -0.05], [0, 0.55, -0.42]] as const) b.ball(0.16, wool, { at: [x, y, z] }, 6, 4);
  b.ball(0.19, '#4a4152', { at: [0, 0.66, 0.4], scale: [0.9, 1, 1] }, 9, 6);
  for (const s of [1, -1]) {
    b.eye([s * 0.075, 0.7, 0.56], 0.055, [-0.1, s * 0.3, 0]);
    b.ball(0.08, '#4a4152', { at: [s * 0.22, 0.73, 0.37], scale: [1.4, 0.5, 0.8], rot: [0, 0, -s * 0.4] }, 6, 4);
  }
  b.ball(0.1, wool, { at: [0, 0.85, 0.36] }, 6, 4);
  // Halsband in Teamfarbe mit Glöckchen.
  b.ring(0.17, 0.045, TEAM, { at: [0, 0.57, 0.3], rot: [Math.PI / 2 - 0.5, 0, 0] }, 10, 4);
  b.ball(0.06, GOLD, { at: [0, 0.45, 0.45] }, 6, 4);
}

export function fass(b: GeoBuilder): void {
  b.lathe([[0, 0.02], [0.36, 0.04], [0.45, 0.4], [0.36, 0.78], [0, 0.8]], WOOD, {}, 14);
  for (const [r, y] of [[0.4, 0.16], [0.4, 0.66]] as const) b.ring(r, 0.035, TEAM, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
  b.ring(0.33, 0.04, WOOD_DARK, { at: [0, 0.8, 0], rot: [Math.PI / 2, 0, 0] }, 12, 4);
  b.dome(0.31, '#ffffff', { at: [0, 0.79, 0], scale: [1, 0.6, 1] }, 10, 3);
  for (const [x, z] of [[0.1, 0.06], [-0.12, -0.02], [0.01, -0.13]] as const) b.ball(0.11, '#f2f8ff', { at: [x, 0.98, z] }, 7, 5);
  face(b, 0.46, 0.44, 0.09, { up: 0, spread: 0.36, cheeks: false, mouth: false });
}

function domino(b: GeoBuilder, w: number, h: number, d: number): void {
  b.slab(roundRect(w, h, w * 0.14), d, CREAM, { at: [0, h / 2 + 0.02, 0] }, 0.02, 2);
  b.box(w * 0.82, 0.045, d + 0.05, TEAM, { at: [0, h / 2 + 0.02, 0] });
  b.box(w * 0.6, 0.09, d + 0.02, TEAM_DARK, { at: [0, h + 0.02, 0] });
}

export function stein(b: GeoBuilder): void {
  domino(b, 0.55, 1.2, 0.17);
  pips(b, [[-0.12, 0.95], [0.12, 0.75]], 0.115, 0.055);
  pips(b, [[-0.12, 0.45], [0, 0.33], [0.12, 0.21]], 0.115, 0.055);
}

export function doppelsechs(b: GeoBuilder): void {
  domino(b, 0.8, 1.6, 0.3);
  const six = (y: number): [number, number][] => [-0.2, 0.2].flatMap((x) => [-0.21, 0, 0.21].map((dy): [number, number] => [x, y + dy]));
  pips(b, [...six(1.22), ...six(0.42)], 0.18, 0.065);
  b.ball(0.1, GOLD, { at: [0, 1.72, 0] }, 7, 5);
}

export function riese(b: GeoBuilder): void {
  feet(b, 0.32, 0.27, WOOD_DARK, 0.1);
  b.lathe([[0, 0.2], [0.72, 0.2], [0.76, 0.34], [0.55, 0.62], [0.36, 1.1], [0.42, 1.34]], TEAM, {}, 14);
  b.ring(0.44, 0.11, CREAM, { at: [0, 1.34, 0], rot: [Math.PI / 2, 0, 0] }, 12, 5);
  b.ball(0.52, SKIN, { at: [0, 1.82, 0] }, 12, 8);
  face(b, 1.8, 0.52, 0.17, { up: 0.06, spread: 0.43 });
  b.group({ rot: [-0.08, 0, 0] }, () => crown(b, 2.3, 0.3, 0.3, 5));
  for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
    b.moving(move, [s * 0.5, 1.2, 0], () => {
      b.ball(0.2, TEAM_LIGHT, { at: [s * 0.58, 1.08, 0.04], scale: [0.9, 1.6, 0.9], rot: [0, 0, s * 0.5] }, 7, 5);
      hand(b, [s * 0.78, 0.78, 0.14], 0.2, CREAM);
    });
  }
}

/**
 * Riesen-Mutschelmann: Sein Bauch ist eine Mutschel, der Reutlinger Hefestern mit acht Zacken. Der Stern liegt flach, damit
 * man ihn von oben und aus jeder Laufrichtung erkennt.
 */
export function mutschelmann(b: GeoBuilder): void {
  const crust = '#c9812f';
  const dough = '#f0c277';
  feet(b, 0.34, 0.3, '#a86a2c', 0.1);
  b.tube(0.3, 0.42, 0.9, dough, { at: [0, 0.6, 0] }, 9);
  b.slab(starShape(8, 1.15, 0.68), 0.24, crust, { at: [0, 1.22, 0], rot: [-Math.PI / 2, 0, 0] }, 0.06);
  b.slab(starShape(8, 0.82, 0.52), 0.14, dough, { at: [0, 1.42, 0], rot: [-Math.PI / 2, 0, 0] }, 0.04);
  b.ball(0.52, dough, { at: [0, 1.46, 0], scale: [1, 0.6, 1] }, 12, 8);
  b.ball(0.46, dough, { at: [0, 2.15, 0.04] }, 12, 8);
  face(b, 2.13, 0.46, 0.15, { up: 0.06, spread: 0.45 });
  b.ball(0.2, crust, { at: [0, 2.65, 0], scale: [1.1, 0.8, 1.1] }, 9, 6);
  // Schal in Teamfarbe und die Arme.
  b.ring(0.36, 0.13, TEAM, { at: [0, 1.8, 0.04], rot: [Math.PI / 2, 0, 0] }, 14, 5);
  b.box(0.2, 0.4, 0.09, TEAM_LIGHT, { at: [0.2, 1.62, 0.46] });
  for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
    b.moving(move, [s * 0.6, 1.5, 0], () => hand(b, [s * 0.84, 1.62, 0.3], 0.22, TEAM));
  }
}

/** Maulwurfshügel: dunkle Erde im Schnee mit kleiner Nase, die herausschaut. */
export function huegel(b: GeoBuilder): void {
  const earth = '#8a5f3c';
  b.lathe([[0, 0.34], [0.2, 0.3], [0.4, 0.14], [0.52, 0.02]], earth, {}, 12);
  b.ball(0.11, '#ff9fb0', { at: [0, 0.38, 0] }, 7, 5);
  for (const [x, z, r] of [[0.34, 0.2, 0.1], [-0.3, 0.28, 0.08], [-0.36, -0.2, 0.11], [0.22, -0.34, 0.09]] as const) b.ball(r, '#6f4a2e', { at: [x, 0.08, z] }, 6, 4);
  b.ring(0.5, 0.035, TEAM, { at: [0, 0.04, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
}

/** Loch eines Gangs: dunkle Öffnung mit Erdrand und Pfosten in Teamfarbe. */
export function loch(b: GeoBuilder): void {
  b.tube(0.46, 0.46, 0.03, INK, { at: [0, 0.03, 0] }, 16);
  b.ring(0.52, 0.11, '#8a5f3c', { at: [0, 0.05, 0], rot: [Math.PI / 2, 0, 0] }, 16, 5);
  b.tube(0.035, 0.035, 0.5, WOOD, { at: [0.55, 0.25, -0.2] }, 5);
  b.box(0.28, 0.16, 0.03, TEAM, { at: [0.7, 0.42, -0.2] });
}

/** Schneeriese: drei dicke Schneekugeln im Mantel aus Teamfarbe, Eiskrone, große Fäustlinge. Eine Figur im Riesenmantel. */
export function schneeriese(b: GeoBuilder): void {
  const snow = '#f4f9ff';
  const ice = '#9fe0ff';
  feet(b, 0.46, 0.4, '#b9d4ee', 0.12);
  b.ball(0.82, snow, { at: [0, 0.9, 0], scale: [1, 0.9, 0.95] }, 14, 9);
  b.ball(0.64, snow, { at: [0, 1.82, 0] }, 14, 9);
  b.ball(0.5, snow, { at: [0, 2.66, 0.04] }, 14, 9);
  face(b, 2.64, 0.5, 0.15, { up: 0.08, spread: 0.45 });
  b.tube(0, 0.1, 0.36, '#ff8a2a', { at: [0, 2.58, 0.66], rot: [Math.PI / 2, 0, 0] }, 7);
  // Mantel und Kragen in Teamfarbe.
  b.lathe([[1.02, 0.3], [0.86, 1.1], [0.66, 2.0], [0.46, 2.26]], TEAM, { at: [0, 0, -0.2], scale: [1, 1, 0.82] }, 14);
  b.ring(0.46, 0.14, CREAM, { at: [0, 2.24, 0], rot: [Math.PI / 2, 0, 0] }, 14, 5);
  for (const y of [1.55, 1.9]) b.ball(0.09, INK, { at: [0, y, 0.62] }, 7, 5);
  // Eiskrone.
  b.ring(0.34, 0.07, ice, { at: [0, 3.06, 0], rot: [Math.PI / 2, 0, 0] }, 12, 4);
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    b.tube(0, 0.11, 0.46, ice, { at: [Math.sin(a) * 0.32, 3.34, Math.cos(a) * 0.32] }, 5);
  }
  b.ball(0.11, GOLD, { at: [0, 3.66, 0] }, 7, 5);
  for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
    b.moving(move, [s * 0.7, 1.95, 0], () => {
      b.ball(0.24, TEAM_DARK, { at: [s * 0.82, 1.78, 0.04], scale: [0.9, 1.5, 0.9], rot: [0, 0, s * 0.55] }, 8, 6);
      hand(b, [s * 1.1, 1.36, 0.2], 0.3, TEAM_LIGHT);
    });
  }
}
