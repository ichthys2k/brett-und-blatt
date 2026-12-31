/*
 * Großprojekte in 3D (#2577, Z5): ein festes Netz je Bauplatz, das mit jedem Zehntel des laufenden Abschnitts neu entsteht, dazu
 * die beweglichen Teile; höchstens drei Zeichenaufrufe. Ein weiteres Projekt bekommt hier seine Zeichnung (`PAINTERS`).
 * Gezeichnet wird entlang +x vom unteren zum oberen Ende, 0 ist die Mitte der ersten Fläche; Höhen sind echte Höhen in Metern.
 */
import { kindOf, type ProjectId } from '@brett-und-blatt/fabrik-gelaende/projects';
import { Group, Mesh, MeshLambertMaterial, type BufferGeometry } from 'three';
import { Koerper } from '../echazwerk/haeuser';
import type { ProjectView } from './projectSite';

const [WOOD, WOOD_LIGHT, STONE, STONE_LIGHT, ROPE, ROOF, RED, YELLOW, IRON, EARTH] =
  ['#6b4426', '#c08a4f', '#a39c8f', '#ddd2ba', '#e6c27a', '#b8432c', '#d8432f', '#f4c542', '#4d4a52', '#9b7b52'];

interface Stand {
  /** Mitte der Fläche auf der x-Achse, halbe Kante, höchste und tiefste Stelle des Bodens. */
  x: number;
  half: number;
  y: number;
  low: number;
}
type Point = readonly [x: number, y: number, z: number];

interface Painter {
  /** `parts`: je Abschnitt 0 bis 1. `plain`: ohne Kleinteile. */
  still(k: Koerper, stands: readonly Stand[], parts: readonly number[], plain: boolean): void;
  /** Bewegliche Teile um ihren Aufhängepunkt; das zweite ist die Ladung. */
  moving?: readonly ((k: Koerper) => void)[];
  /** Wo sie im fertigen Projekt zu dieser Zeit (Sekunden) sind und ob Ladung dabei ist. */
  ride?(stands: readonly Stand[], seconds: number): { at: Point; loaded: boolean; swing?: number; heading?: number };
}

/** Abgesteckte Fläche mit Schnur, Schild und Stapeln: so beginnt jede Baustelle. */
function staked(k: Koerper, stands: readonly Stand[], plain: boolean): void {
  for (const { x, half, y, low } of stands) {
    const e = half - 0.15;
    const corners = [[-e, -e], [e, -e], [e, e], [-e, e]] as const;
    corners.forEach(([a, b], n) => {
      const [c, d] = corners[(n + 1) % 4]!;
      k.quader(x + a, low - 0.3, b, 0.16, y - low + 1.3, 0.16, RED);
      k.latte([x + a, y + 0.75, b], [x + c, y + 0.75, d], 0.07, YELLOW);
    });
  }
  const { x, y, half } = stands[0]!;
  k.quader(x, y - 0.4, half + 0.3, 0.16, 2.2, 0.16, WOOD);
  k.quader(x, y + 1.2, half + 0.42, 1.9, 0.8, 0.1, YELLOW);
  if (plain) return;
  // Ein Schild ohne Wörter: Pfeil nach oben.
  k.quader(x, y + 1.3, half + 0.49, 0.14, 0.4, 0.04, IRON);
  k.dreieck([x - 0.25, y + 1.62, half + 0.51], [x + 0.25, y + 1.62, half + 0.51], [x, y + 1.93, half + 0.51], IRON);
  for (const [dx, h] of [[-0.8, 0.3], [0.5, 0.55]] as const) k.quader(x + dx, y - 0.4, -0.6, 0.9, h + 0.4, 0.6, STONE, STONE_LIGHT);
  for (const n of [0, 1, 2]) k.quader(x - 0.2, y + 0.16 * n, 0.9, 2.4, 0.14, 0.3, WOOD_LIGHT);
}

/** Höhe des Seils über den drei Fundamenten; am Mast geht es am höchsten. */
const HOLD = [4.6, 6.4, 4.6] as const;
/** Seitlicher Abstand der beiden Seile: eines trägt den Korb. */
const APART = 0.8;
const FOOT = 0.5;
/** Teile je Seilfeld. */
const BITS = 6;

/** Das Seil als Punkte vom unteren zum oberen Ende, leicht durchhängend. */
function ropeOf(stands: readonly Stand[], z: number): Point[] {
  const hold = stands.map((s, i): Point => [s.x, s.y + HOLD[i]!, z]);
  return hold.slice(1).flatMap((to, i) => {
    const from = hold[i]!;
    return Array.from({ length: BITS + (i === hold.length - 2 ? 1 : 0) }, (_, n): Point => {
      const t = n / BITS;
      return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - Math.sin(Math.PI * t) * 0.35, z];
    });
  });
}

/** Stelle auf dem Seil, `t` von 0 bis 1. */
function along(points: readonly Point[], t: number): Point {
  const at = Math.min(points.length - 1.0001, Math.max(0, t * (points.length - 1)));
  const [a, b] = [points[Math.floor(at)]!, points[Math.floor(at) + 1]!];
  const part = at - Math.floor(at);
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part, a[2]];
}

/** Rad aus einem Stück, damit es auch von weitem eines ist, mit Nabe und dunklen Speichen. */
function wheel(k: Koerper, x: number, y: number, z: number, r: number, thick: number, color: string): void {
  k.zacken(x, y, z, r, r * 0.94, 7, thick, color);
  k.rad(x, y, z, r * 0.8, thick + 0.06, 6, WOOD);
}

/** Der Korb, aufgehängt an diesem Punkt; `grown` unter 1: noch im Bau, ohne Seile. */
function basket(k: Koerper, [x, y, z]: Point = [0, 0, 0], grown = 1): void {
  const [bottom, h] = [y - 2.5, 0.8 * grown];
  k.quader(x, bottom, z, 1.3, 0.12, 0.9, WOOD);
  for (const s of [-1, 1]) {
    k.quader(x, bottom, z + s * 0.42, 1.3, h, 0.09, WOOD_LIGHT);
    k.quader(x + s * 0.62, bottom, z, 0.09, h, 0.9, WOOD_LIGHT);
  }
  if (grown < 1) return;
  for (const s of [-1, 1]) for (const t of [-0.4, 0.4]) k.latte([x + s * 0.58, bottom + h, z + t], [x, y - 0.15, z], 0.07, ROPE);
  wheel(k, x, y + 0.1, z, 0.26, 0.16, IRON);
}

/** Ein Weg hinauf oder hinunter und die Pause an jedem Ende (Sekunden). */
const [TRIP, REST] = [9, 3];

/** Die Kirche steht auf einem gemeinsamen Boden, auch wenn das Gelände darunter ungleich ist. */
const floorOf = (stands: readonly Stand[]): number => Math.max(...stands.map((s) => s.y)) + FOOT;
/** Höhe der Mauern, des Turms bis zur Glockenstube und Aufhängung der Glocken darüber. */
const [WALL, TOWER, BELFRY] = [4.6, 10, 2.6];
/** Alle so viele Sekunden läuten die Glocken eine Weile. */
const [PEAL_EVERY, PEAL] = [24, 7];

/** Zwei Glocken an einem Joch, Aufhängung im Nullpunkt. */
function bells(k: Koerper): void {
  k.quader(0, -0.1, 0, 0.18, 0.2, 2, WOOD);
  for (const z of [-0.55, 0.55]) k.dreh(0, -1.15, z, [[0.45, 0], [0.34, 0.2], [0.28, 0.7], [0.12, 0.95]], 8, YELLOW);
}

/** Höhe des Wehrgangs und der Türme; so lange braucht der Wächter für einen Weg (Sekunden). */
const [WALK, KEEP, ROUND] = [3.2, 6.4, 14];

/** Der Nachtwächter mit Laterne, die Füße im Nullpunkt. */
function watchman(k: Koerper): void {
  for (const z of [-0.14, 0.14]) k.quader(0, 0, z, 0.2, 0.5, 0.18, IRON);
  k.quader(0, 0.5, 0, 0.42, 0.75, 0.55, RED);
  k.rund(0, 1.25, 0, 0.2, 0.2, 0.36, 6, STONE_LIGHT);
  k.dreh(0, 1.55, 0, [[0.36, 0], [0.18, 0.12], [0.05, 0.4]], 6, IRON);
  k.quader(0.3, 0.5, 0.42, 0.07, 1.4, 0.07, WOOD);
  k.quader(0.3, 1.85, 0.42, 0.24, 0.3, 0.24, YELLOW, IRON);
}

/** Höhe des Felsens über dem höheren Boden und so lange braucht der Storch für eine Runde (Sekunden). */
const [ROCK, CIRCLE] = [3, 12];

/** Ein Storch mit ausgebreiteten Flügeln. */
function stork(k: Koerper): void {
  k.quader(0, 0, 0, 0.3, 0.3, 0.8, STONE_LIGHT);
  k.quader(0, 0.2, 0.55, 0.14, 0.14, 0.4, STONE_LIGHT);
  k.quader(0, 0.22, 0.95, 0.08, 0.08, 0.42, RED);
  for (const s of [-1, 1]) k.platte([s * 0.15, 0.28, 0.25], [s * 1.5, 0.55, 0], [s * 1.4, 0.55, -0.25], [s * 0.15, 0.28, -0.25], IRON);
}

const WATER = '#4a90c2';
/** Fluss unter der Neckarbrücke: gedeckter als die Gefäße, damit er in der Wiese liegt. */
const [DEEP, SHALLOW, FOAM, GRAVEL, REED] = ['#4f8598', '#6fa0a6', '#c5dde0', '#b0a484', '#5f7d3a'];
const LEAF = '#4f8a3a';
/** Höhe der Fahrbahn über dem Boden; so lange braucht der Kahn, ein Stamm und eine Schmetterlingsrunde (Sekunden). */
const [DECK, PUNT, SLIDE, FLUTTER] = [3, 10, 5, 9];

/** Ein Stocherkahn mit Fahrer, quer zur Brücke. */
function punt(k: Koerper): void {
  k.quader(0, 0, 0, 0.9, 0.3, 3, WOOD, WOOD_LIGHT);
  k.quader(0, 0.3, -0.9, 0.3, 0.8, 0.3, IRON);
  k.rund(0, 1.1, -0.9, 0.18, 0.18, 0.3, 6, STONE_LIGHT);
  k.latte([0.3, 2, -0.9], [0.7, 0, -1.7], 0.07, WOOD);
}

/** Zwei Stämme, längs zur Rutsche. */
function logs(k: Koerper): void {
  for (const z of [-0.2, 0.2]) k.quader(0, 0, z, 1.8, 0.35, 0.35, WOOD, WOOD_LIGHT);
}

function butterflies(k: Koerper): void {
  for (const [x, y, z, color] of [[0, 0, 0, YELLOW], [1.2, 0.5, 0.8, RED], [-0.9, 0.3, -1.1, STONE_LIGHT]] as const) {
    for (const s of [-1, 1]) k.dreieck([x, y, z], [x + s * 0.35, y + 0.25, z + 0.18], [x + s * 0.35, y + 0.1, z - 0.18], color);
  }
}

/** Oberkante der Rutsche über jeder Fläche, vom unteren zum oberen Ende. */
const CHUTE = [0.8, 1.8, 3] as const;
const chuteAt = (stands: readonly Stand[]): Point[] => stands.map((s, i): Point => [s.x, s.y + CHUTE[i]!, 0]);

/** Ein Flusslauf quer unter der Brücke: leicht geschwungen, an beiden Enden schmaler, mit unregelmäßigem Kiesufer. */
function river(k: Koerper, middle: number, half: number, floor: number): void {
  const END = 12;
  const cut = (z: number) => {
    const wide = half * (1 - 0.75 * Math.abs(z / END) ** 3);
    const at = middle + Math.sin(z * 0.3) * 0.8;
    return { left: at - wide, right: at + wide, at, wide };
  };
  const strip = (z0: number, z1: number, from: readonly [number, number], to: readonly [number, number], y: number, color: string) =>
    k.viereck([from[1], y, z1], [to[1], y, z1], [to[0], y, z0], [from[0], y, z0], color);
  for (let z = -END; z < END; z++) {
    const [near, far] = [cut(z), cut(z + 1)];
    const [pebble, next] = [0.5 + 0.3 * Math.abs(Math.sin(z * 2.3)), 0.5 + 0.3 * Math.abs(Math.sin((z + 1) * 2.3))];
    strip(z, z + 1, [near.left - pebble, far.left - next], [near.right + pebble, far.right + next], floor - 0.3, GRAVEL);
    strip(z, z + 1, [near.left, far.left], [near.right, far.right], floor - 0.27, SHALLOW);
    strip(z, z + 1, [near.at - near.wide * 0.6, far.at - far.wide * 0.6], [near.at + near.wide * 0.6, far.at + far.wide * 0.6], floor - 0.26, DEEP);
    // Glitzern auf dem Wasser.
    if (z % 3 === 0) k.quader(near.at + Math.sin(z * 5) * near.wide * 0.7, floor - 0.27, z + 0.5, 1.2, 0.02, 0.08, FOAM);
    // Schilf und Steine am Ufer, abwechselnd links und rechts.
    const bank = z % 2 === 0 ? near.left - pebble : near.right + pebble;
    if (z % 5 === 0) for (const d of [0, 0.25, 0.5]) k.quader(bank + d * 0.4, floor - 0.3, z + d, 0.07, 0.7 - d * 0.5, 0.07, REED);
    else if (z % 4 === 0) k.quader(bank, floor - 0.35, z, 0.55, 0.3, 0.45, STONE, STONE_LIGHT);
  }
}

const PAINTERS: Record<ProjectId, Painter> = {
  bridge: {
    still(k, stands, parts, plain) {
      const [piers, arches, deck, rail] = parts as [number, number, number, number];
      if (piers < 1) staked(k, stands, plain);
      const floor = floorOf(stands);
      const [a, b, c] = stands as [Stand, Stand, Stand];
      if (piers === 1) river(k, (a.x + c.x) / 2, (c.x - a.x) / 2 - 1, floor);
      if (piers > 0) for (const { x, low } of stands) k.quader(x, low - 0.4, 0, 2, (floor - low + 0.4) + DECK * 0.75 * piers, 3, STONE, STONE_LIGHT);
      if (arches > 0) for (const [from, to] of [[a.x + 1, b.x - 1], [b.x + 1, c.x - 1]] as const) {
        const span = to - from;
        const steps = 6;
        for (let i = 0; i < Math.round(steps * arches); i++) {
          const at = (n: number): Point => [from + (span * n) / steps, floor + 0.6 + Math.sin((Math.PI * n) / steps) * (DECK - 1), 0];
          for (const z of [-1.2, 1.2]) k.latte([at(i)[0], at(i)[1], z], [at(i + 1)[0], at(i + 1)[1], z], 0.45, STONE_LIGHT);
        }
      }
      if (deck > 0) k.quader((a.x - 1 + a.x - 1 + (c.x - a.x + 2) * deck) / 2, floor + DECK - 0.1, 0, (c.x - a.x + 2) * deck, 0.35, 3.2, STONE_LIGHT, deck === 1 ? EARTH : STONE_LIGHT);
      if (rail === 1) {
        for (const z of [-1.5, 1.5]) {
          k.quader((a.x + c.x) / 2, floor + DECK + 0.85, z, c.x - a.x + 2, 0.12, 0.12, IRON);
          for (let x = a.x - 1; x <= c.x + 1; x += 1.5) k.quader(x, floor + DECK + 0.25, z, 0.1, 0.6, 0.1, IRON);
        }
        for (const { x } of stands) {
          k.quader(x, floor + DECK + 0.25, 1.5, 0.16, 1.8, 0.16, WOOD);
          k.quader(x, floor + DECK + 2.05, 1.5, 0.35, 0.4, 0.35, YELLOW, IRON);
        }
      }
    },
    moving: [punt],
    ride(stands, seconds) {
      const s = (seconds % (2 * PUNT)) / PUNT;
      const t = s < 1 ? s : 2 - s;
      return { at: [(stands[0]!.x + stands[1]!.x) / 2, floorOf(stands) - 0.25, -4 + 8 * t], loaded: false, heading: s < 1 ? 0 : Math.PI };
    },
  },
  slide: {
    still(k, stands, parts, plain) {
      const [posts, chute, pool] = parts as [number, number, number];
      if (posts < 1) staked(k, stands, plain);
      const line = chuteAt(stands);
      if (posts > 0) for (let i = 0; i <= 8; i++) {
        const [x, y] = along(line, i / 8);
        const ground = along(stands.map((s): Point => [s.x, s.low, 0]), i / 8)[1];
        for (const z of [-0.6, 0.6]) k.quader(x, ground - 0.4, z, 0.22, (y - ground + 0.3) * posts, 0.22, WOOD);
      }
      if (chute > 0) for (let i = 0; i < Math.round(12 * chute); i++) {
        // Von oben nach unten gezimmert.
        const [from, to] = [along(line, 1 - i / 12), along(line, 1 - (i + 1) / 12)];
        k.latte(from, to, 0.5, WOOD_LIGHT);
        for (const z of [-0.45, 0.45]) k.latte([from[0], from[1] + 0.35, z], [to[0], to[1] + 0.35, z], 0.16, WOOD);
      }
      if (pool === 1) {
        const { x, low } = stands[0]!;
        const at = x - 1.3;
        k.quader(at, low - 0.3, 0, 2, 0.75, 2.4, STONE, STONE_LIGHT);
        k.quader(at, low + 0.45, 0, 1.6, 0.06, 2, WATER);
      }
    },
    moving: [logs],
    ride(stands, seconds) {
      const t = (seconds % SLIDE) / SLIDE;
      const [x, y] = along(chuteAt(stands), 1 - t * t);
      return { at: [x, y + 0.25, 0], loaded: false };
    },
  },
  terraces: {
    still(k, stands, parts, plain) {
      const [walls, posts, vines, press] = parts as [number, number, number, number];
      if (walls < 1) staked(k, stands, plain);
      const [low, high] = stands as [Stand, Stand];
      // Vier Stufen vom unteren zum oberen Ende.
      const [from, to] = [low.x - low.half, high.x + high.half];
      const step = (to - from) / 4;
      const top = (i: number): number => low.y + 0.6 + (Math.max(high.y, low.y) - low.y + 2.4) * (i / 3);
      if (walls > 0) for (let i = 0; i < 4; i++) {
        const x = from + step * (i + 0.5);
        const under = low.low - 0.4;
        k.quader(x, under, 0, step, (top(i) - under) * walls, 5.4, STONE, EARTH);
      }
      if (posts > 0) for (let i = 0; i < 4; i++) for (let n = 0; n < 5; n++) {
        const x = from + step * (i + 0.5);
        const z = -2 + n;
        if (i === 3 && press > 0) continue;
        k.quader(x, top(i), z, 0.1, 1.1 * posts, 0.1, WOOD);
        if (vines > 0) {
          k.rund(x, top(i) + 0.35, z, 0.2 * vines, 0.4 * vines, 0.7 * vines, 6, LEAF);
          if (vines === 1 && !plain && n % 2 === 0) k.quader(x + 0.3, top(i) + 0.4, z, 0.2, 0.3, 0.2, '#6a3d7a');
        }
      }
      if (press > 0) {
        const x = from + step * 3.5;
        k.quader(x, top(3), 0, 2.2, 1.7 * press, 2.6, STONE_LIGHT);
        if (press === 1) {
          k.dach(x, top(3) + 1.7, 0, 2.6, 1.3, 3, ROOF, STONE_LIGHT);
          k.quader(x - 1.12, top(3), 0, 0.04, 1.2, 0.8, WOOD);
        }
      }
    },
    moving: [butterflies],
    ride(stands, seconds) {
      const a = ((seconds % FLUTTER) / FLUTTER) * Math.PI * 2;
      const mid = (stands[0]!.x + stands[1]!.x) / 2;
      return { at: [mid + Math.cos(a) * 4, Math.max(stands[0]!.y, stands[1]!.y) + 4 + Math.sin(a * 5) * 0.3, Math.sin(a * 2) * 2], loaded: false, heading: -a };
    },
  },
  castle: {
    still(k, stands, parts, plain) {
      const [rock, walls, roofs, tower, bridge] = parts as [number, number, number, number, number];
      if (rock < 1) staked(k, stands, plain);
      const [gate, keep] = stands as [Stand, Stand];
      const top = Math.max(gate.y, keep.y) + ROCK;
      // Der Felsen verjüngt sich nach oben; unten liegt das kleine Widerlager der Brücke.
      if (rock > 0) {
        const low = keep.low - 0.4;
        k.dreh(keep.x, low, 0, [[keep.half * 1.35, 0], [keep.half * 1.15, (top - low) * rock]], 7, STONE, STONE_LIGHT);
        k.quader(gate.x, gate.low - 0.4, 0, 2.6, (top - gate.low + 0.4) * rock, 2.2, STONE, STONE_LIGHT);
      }
      const x = keep.x;
      if (walls > 0) {
        k.quader(x + 0.3, top, 0, 3.8, 3.2 * walls, 3.4, STONE_LIGHT);
        if (walls === 1) for (const z of [-1.72, 1.72]) for (const dx of [-0.9, 0.3, 1.5]) k.quader(x + dx, top + 1.2, z, 0.45, 1, 0.04, IRON);
        if (walls === 1) k.quader(x - 1.62, top, 0, 0.04, 1.8, 1.1, WOOD);
      }
      if (roofs > 0) {
        k.dach(x + 0.3, top + 3.2, 0, 4.2, 2 * roofs, 3.8, ROOF, STONE_LIGHT);
        if (roofs === 1) for (const z of [-1.5, 1.5]) k.dreh(x - 1.5, top + 3.2, z, [[0.4, 0], [0.4, 0.8], [0.02, 1.9]], 6, ROOF);
      }
      if (tower > 0) {
        k.rund(x + 1.9, top, 1.2, 1.1, 0.95, 6.4 * tower, 10, STONE_LIGHT, STONE);
        if (tower === 1) {
          for (let i = 0; i < 8; i++) k.quader(x + 1.9 + Math.cos((i * Math.PI) / 4) * 0.95, top + 6.4, 1.2 + Math.sin((i * Math.PI) / 4) * 0.95, 0.35, 0.45, 0.35, STONE_LIGHT, STONE);
          k.dreh(x + 1.9, top + 6.4, 1.2, [[0.75, 0], [0.02, 2.2]], 10, ROOF);
        }
      }
      if (bridge > 0) {
        const [from, to] = [gate.x + 1.2, x - 1.6];
        const end = from + (to - from) * bridge;
        k.quader((from + end) / 2, top - 0.2, 0, end - from, 0.2, 1.3, WOOD_LIGHT, WOOD);
        if (bridge === 1) for (const z of [-0.6, 0.6]) k.latte([from, top, z], [to, top + 1.9, z], 0.08, IRON);
      }
    },
    moving: [stork],
    ride(stands, seconds) {
      const a = ((seconds % CIRCLE) / CIRCLE) * Math.PI * 2;
      const keep = stands[1]!;
      // Der Schnabel zeigt in Flugrichtung.
      return { at: [keep.x + 1.9 + Math.cos(a) * 3.2, Math.max(stands[0]!.y, keep.y) + ROCK + 9 + Math.sin(a * 2) * 0.4, 1.2 + Math.sin(a) * 3.2], loaded: false, heading: -a };
    },
  },
  wall: {
    still(k, stands, parts, plain) {
      const [ground, walls, gate, towers, flags] = parts as [number, number, number, number, number];
      if (ground < 1) staked(k, stands, plain);
      const floor = floorOf(stands);
      const [first, mid, last] = stands as [Stand, Stand, Stand];
      const low = Math.min(...stands.map((s) => s.low)) - 0.4;
      // Zwei Mauerstücke zwischen den drei Flächen; in der Mitte bleibt das Tor offen.
      const runs = [[first.x, mid.x - 1.1], [mid.x + 1.1, last.x]] as const;
      if (ground > 0) for (const [from, to] of runs) k.quader((from + to) / 2, low, 0, to - from, (floor - low) * ground, 2, STONE, STONE_LIGHT);
      if (walls > 0) for (const [from, to] of runs) {
        k.quader((from + to) / 2, floor, 0, to - from, WALK * walls, 1.4, STONE_LIGHT, STONE);
        if (walls === 1) for (let x = from + 0.4; x < to - 0.2; x += 1.2) for (const z of [-0.55, 0.55]) k.quader(x, floor + WALK, z, 0.6, 0.6, 0.3, STONE_LIGHT, STONE);
      }
      if (gate > 0) {
        for (const x of [mid.x - 0.85, mid.x + 0.85]) k.quader(x, floor, 0, 0.14, 2.3 * gate, 0.2, IRON);
        if (gate === 1) {
          // Die Flügel stehen offen.
          for (const s of [-1, 1]) k.quader(mid.x + s * 0.95, floor, 1.45, 0.16, 2.3, 1.1, WOOD, WOOD_LIGHT);
          k.quader(mid.x, floor + 2.3, 0, 2.6, WALK - 2.3, 1.4, STONE_LIGHT, STONE);
        }
      }
      if (towers > 0) for (const { x, y, low: under } of [first, last]) {
        k.quader(x, under - 0.4, 0, 3, floor - under + 0.4 + KEEP * towers, 3, STONE_LIGHT, STONE);
        if (towers === 1) {
          k.dach(x, floor + KEEP, 0, 3.5, 2.4, 3.5, ROOF, STONE_LIGHT);
          for (const z of [-1.52, 1.52]) k.quader(x, floor + KEEP - 1.6, z, 0.5, 0.9, 0.04, IRON);
        } else if (!plain) for (const a of [-1.7, 1.7]) for (const b of [-1.7, 1.7]) k.quader(x + a, y, b, 0.12, floor - y + KEEP * towers + 1, 0.12, WOOD);
      }
      if (flags === 1) for (const { x } of [first, last]) {
        const top = floor + KEEP + 2.3;
        k.quader(x, top, 0, 0.12, 1.8, 0.12, WOOD);
        k.platte([x, top + 1.7, 0], [x + 1.3, top + 1.35, 0], [x + 1.3, top + 1.3, 0], [x, top + 0.9, 0], RED);
      }
    },
    moving: [watchman],
    ride(stands, seconds) {
      const s = seconds % (2 * ROUND);
      const t = (s < ROUND ? s : 2 * ROUND - s) / ROUND;
      const [from, to] = [stands[0]!.x + 2, stands[2]!.x - 2];
      return { at: [from + (to - from) * t, floorOf(stands) + WALK, 0], loaded: false };
    },
  },
  church: {
    still(k, stands, parts, plain) {
      const [ground, walls, roof, tower, belfry] = parts as [number, number, number, number, number];
      if (ground < 1) staked(k, stands, plain);
      const floor = floorOf(stands);
      const [west, east, high] = stands as [Stand, Stand, Stand];
      // Langhaus über die beiden großen Flächen, der Turm auf der kleinen.
      // Bis an den Turm, damit es ein Gebäude ist.
      const [from, to] = [west.x - west.half + 0.3, high.x - (high.half - 0.4)];
      const [mid, long, wide] = [(from + to) / 2, to - from, west.half * 2 - 1.2];
      if (ground > 0) {
        k.quader((from + to) / 2, floor - 0.4, 0, to - from, 0.4 * ground, wide, STONE, STONE_LIGHT);
        for (const { x, half, low } of stands) k.quader(x, low - 0.4, 0, half * 2 - 0.3, (floor - low + 0.4) * ground, half * 2 - 0.3, STONE, STONE_LIGHT);
      }
      if (walls > 0) {
        const tall = WALL * walls;
        for (const z of [-wide / 2, wide / 2]) {
          k.quader(mid, floor, z, long, tall, 0.5, STONE_LIGHT);
          if (walls === 1) for (let x = from + 1.1; x < to - 0.6; x += 1.9) {
            k.quader(x, floor + 1.2, z + Math.sign(z) * 0.27, 0.7, 2.4, 0.04, IRON);
            if (!plain) k.quader(x + 0.95, floor, z + Math.sign(z) * 0.4, 0.3, WALL * 0.8, 0.35, STONE);
          }
        }
        k.quader(from, floor, 0, 0.5, tall, wide, STONE_LIGHT);
        k.quader(to - 0.25, floor, 0, 0.5, tall, wide, STONE_LIGHT);
        if (walls === 1) k.quader(from - 0.27, floor, 0, 0.04, 2.4, 1.6, WOOD);
      }
      if (roof > 0) k.dach(mid, floor + WALL, 0, long + 0.4, 3.2 * roof, wide + 0.7, ROOF, STONE_LIGHT);
      const side = high.half * 2 - 0.8;
      if (tower > 0) k.quader(high.x, floor, 0, side, TOWER * tower, side, STONE_LIGHT, STONE);
      if (tower === 1) {
        // Uhr und darüber die offene Glockenstube.
        for (const z of [-side / 2 - 0.02, side / 2 + 0.02]) k.quader(high.x, floor + TOWER - 2, z, 1.1, 1.1, 0.04, YELLOW);
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.quader(high.x + a * (side / 2 - 0.2), floor + TOWER, b * (side / 2 - 0.2), 0.4, BELFRY, 0.4, STONE);
      }
      if (ground === 1 && tower > 0 && tower < 1 && !plain) for (const a of [-1, 1]) for (const b of [-1, 1]) k.quader(high.x + a * (side / 2 + 0.3), floor, b * (side / 2 + 0.3), 0.12, TOWER * tower + 1, 0.12, WOOD);
      if (belfry === 1) {
        // Spitze Haube und der Engel darauf.
        const top = floor + TOWER + BELFRY;
        k.quader(high.x, top, 0, side + 0.3, 0.25, side + 0.3, STONE, STONE_LIGHT);
        k.dreh(high.x, top + 0.25, 0, [[side * 0.68, 0], [0.12, 4]], 4, ROOF);
        const angel = top + 4.25;
        k.dreh(high.x, angel, 0, [[0.28, 0], [0.1, 0.7]], 6, YELLOW);
        k.rund(high.x, angel + 0.7, 0, 0.14, 0.14, 0.28, 6, YELLOW);
        for (const s of [-1, 1]) k.dreieck([high.x, angel + 0.6, 0], [high.x, angel + 0.95, s * 0.7], [high.x, angel + 0.2, s * 0.25], YELLOW);
      }
    },
    moving: [bells],
    ride(stands, seconds) {
      const s = seconds % PEAL_EVERY;
      return { at: [stands[2]!.x, floorOf(stands) + TOWER + BELFRY - 0.2, 0], loaded: false, swing: s < PEAL ? Math.sin(s * 4) * 0.6 * Math.sin((Math.PI * s) / PEAL) : 0 };
    },
  },
  lift: {
    still(k, stands, parts, plain) {
      const [ground, mast, rope, box] = parts as [number, number, number, number];
      if (ground < 1) staked(k, stands, plain);
      // Fundament: wächst Schicht um Schicht aus dem Boden.
      if (ground > 0) for (const { x, half, y, low } of stands) {
        const tall = (y - low + 0.4 + FOOT) * ground;
        k.quader(x, low - 0.4, 0, half * 2 - 0.3, tall, half * 2 - 0.3, STONE, STONE_LIGHT);
      }
      if (ground === 1 && mast < 1) for (const { x, half, y } of stands) for (const a of [-1, 1]) for (const b of [-1, 1]) k.quader(x + a * (half - 0.25), y, b * (half - 0.25), 0.12, 1.4 + 3.2 * mast, 0.12, YELLOW);
      if (mast > 0) stands.forEach(({ x, y, half }, i) => {
        const foot = y + FOOT;
        const top = HOLD[i]! - FOOT + 0.35;
        const tall = top * mast;
        const wide = half - 0.55;
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
          // Der Mast ist schmal: Der Korb fährt außen an ihm vorbei.
          const [z, inner] = [b * (i === 1 ? 0.25 : wide), i === 1 ? 0.6 : wide];
          k.latte([x + a * inner, foot, z], [x + a * (inner + ((i === 1 ? 0.12 : wide) - inner) * mast), foot + tall, z], 0.26, WOOD);
          if (!plain && mast === 1 && a === 1) k.latte([x - inner, foot + 0.3, z], [x + inner * 0.8, foot + top * 0.7, z], 0.13, WOOD_LIGHT);
        }
        if (mast < 1) return;
        const z = i === 1 ? APART : wide;
        for (const a of i === 1 ? [0] : [-wide, 0, wide]) k.quader(x + a, foot + top - 0.12, 0, 0.26, 0.26, z * 2 + 0.6, WOOD);
        for (const b of [-APART, APART]) wheel(k, x, y + HOLD[i]!, b, i === 1 ? 0.35 : 0.55, 0.16, WOOD_LIGHT);
        if (i !== 1) k.dach(x, foot + top + 0.75, 0, half * 2 + 0.4, 1.3, half * 2 + 0.5, ROOF, WOOD_LIGHT);
        if (i !== 1) for (const a of [-wide, wide]) for (const b of [-z, z]) k.quader(x + a, foot + top, b, 0.2, 0.8, 0.2, WOOD);
      });
      // Das Tretrad an der oberen Station zieht.
      if (mast === 1 && !plain) {
        const { x, y } = stands[2]!;
        wheel(k, x + 0.5, y + FOOT + 1.25, -0.7, 1.15, 0.6, WOOD_LIGHT);
      }
      if (rope > 0) for (const [n, z] of [APART, -APART].entries()) {
        // Erst das eine, dann das andere: vom Tal nach oben gezogen.
        const pulled = Math.min(1, Math.max(0, rope * 2 - n));
        const points = ropeOf(stands, z);
        const count = Math.round(pulled * (points.length - 1));
        for (let i = 0; i < count; i++) k.latte(points[i]!, points[i + 1]!, 0.15, ROPE);
      }
      if (box > 0 && box < 1) {
        const { x, y } = stands[0]!;
        basket(k, [x, y + FOOT + 2.5, APART], box);
      }
      if (box === 1) {
        // Zum Richtfest eine Fahne auf dem Mast.
        const { x, y } = stands[1]!;
        const top = y + HOLD[1] + 0.3;
        k.quader(x, top, 0, 0.12, 1.9, 0.12, WOOD);
        k.platte([x, top + 1.8, 0], [x + 1.3, top + 1.45, 0], [x + 1.3, top + 1.4, 0], [x, top + 1, 0], RED);
      }
    },
    moving: [(k) => basket(k), (k) => {
      for (const [x, z, y] of [[-0.3, -0.18, 0], [0.3, -0.2, 0], [0, 0.2, 0], [0, 0, 0.42]] as const) k.quader(x, -2.36 + y, z, 0.5, 0.42, 0.38, STONE, STONE_LIGHT);
    }],
    ride(stands, seconds) {
      const s = seconds % (2 * (TRIP + REST));
      const up = s < TRIP + REST;
      const t = Math.min(1, (up ? s : s - TRIP - REST) / TRIP);
      const eased = t * t * (3 - 2 * t);
      return { at: along(ropeOf(stands, APART), up ? eased : 1 - eased), loaded: up };
    },
  },
};

const EMPTY = 'leer';

export class ProjectScene {
  readonly root = new Group();
  private readonly stuff = new MeshLambertMaterial({ vertexColors: true });
  private readonly still = new Mesh<BufferGeometry, MeshLambertMaterial>(undefined, this.stuff);
  private moving: Mesh<BufferGeometry, MeshLambertMaterial>[] = [];
  private stands: Stand[] = [];
  private painter: Painter | null = null;
  private kind: ProjectId | null = null;
  private key = EMPTY;
  private done = false;

  constructor(private readonly plain: boolean) {
    this.root.visible = false;
    this.root.add(this.still);
  }

  /** Zeigt diesen Stand; `null`: keine Baustelle. */
  set(view: ProjectView | null): void {
    // In Zehnteln: So wächst es sichtbar, ohne mit jeder Ware neu gebaut zu werden.
    const parts = view?.progress.parts.map((p) => Math.floor(p * 10 + 1e-9) / 10) ?? [];
    const key = view ? `${view.kind}|${Object.values(view.place).join()}|${view.pads.map((p) => `${p.level}:${p.low}`).join()}|${parts.join()}` : EMPTY;
    if (key === this.key) return;
    this.key = key;
    this.root.visible = view !== null;
    this.done = view?.progress.done ?? false;
    if (!view) {
      this.kind = null;
      this.clear();
      return;
    }
    if (this.kind !== view.kind) {
      this.kind = view.kind;
      this.clear();
      this.painter = PAINTERS[view.kind];
      this.moving = (this.painter.moving ?? []).map((draw) => new Mesh(form(draw), this.stuff));
      if (this.moving.length > 0) this.root.add(...this.moving);
    }
    const { x, y, turn } = view.place;
    this.root.position.set(x, 0, y);
    this.root.rotation.y = (-turn * Math.PI) / 2;
    this.stands = kindOf(view.kind).pads.map(({ along: at, size }, i) => ({ x: at, half: size / 2, y: view.pads[i]!.level / 100, low: view.pads[i]!.low / 100 }));
    this.still.geometry.dispose();
    this.still.geometry = form((k) => this.painter!.still(k, this.stands, parts, this.plain));
    for (const mesh of this.moving) mesh.visible = false;
  }

  /** Einmal je Bild. `still`: Es fährt nichts, der Korb wartet beladen unten. */
  update(tick: number, still: boolean): void {
    const ride = this.done && this.painter?.ride?.(this.stands, still ? 0 : tick / 20);
    if (!ride) return;
    this.moving.forEach((mesh, i) => {
      mesh.position.set(...ride.at);
      mesh.rotation.set(0, ride.heading ?? 0, ride.swing ?? 0);
      mesh.visible = i === 0 || ride.loaded;
    });
  }

  private clear(): void {
    for (const mesh of this.moving) {
      this.root.remove(mesh);
      mesh.geometry.dispose();
    }
    this.moving = [];
  }

  dispose(): void {
    this.clear();
    this.still.geometry.dispose();
    this.stuff.dispose();
  }
}

function form(draw: (k: Koerper) => void): BufferGeometry {
  const k = new Koerper();
  draw(k);
  return k.fertig();
}
