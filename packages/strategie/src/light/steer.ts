import { FlowCache, flowDirection } from './flow';
import { clampToMap, isBlockedAt, lineFree, nearestFree, type StratMap } from './map';

/*
 * Bewegung vieler Figuren: gemeinsames Flussfeld, das letzte Stück geradeaus, dazu weiches Auseinanderrücken über ein
 * Nachbarschaftsraster. Ändert die übergebenen Körper an Ort und Stelle (die Welt kopiert ihren Stand vorher).
 */

export interface SteerBody {
  x: number;
  z: number;
  yaw: number;
  /** Halbmesser in Metern. */
  r: number;
  /** Höchsttempo in m/s (bereits mit allen Zuschlägen). */
  speed: number;
  /** Ziel oder `null` (steht; lässt sich aber wegschieben). */
  goal: readonly [number, number] | null;
  /** Ab diesem Abstand gilt das Ziel als erreicht. */
  arrive: number;
  /** Steht fest (Türme, arbeitende Helfer): schiebt andere, wird selbst nicht geschoben. */
  anchored?: boolean;
  /** Ausgabe: bewegt sich in diesem Schritt. */
  moving?: boolean;
  /** Sekunden ohne nennenswerten Fortschritt (Gedränge am Ziel). */
  stuck?: number;
  /** Fällt aus der Verdrängung heraus (nasse Figur auf dem Heimweg). */
  ghost?: boolean;
}

export class NeighborGrid<T extends { x: number; z: number }> {
  private readonly cells = new Map<number, T[]>();
  constructor(private readonly edge = 2) {}

  private key(x: number, z: number): number {
    return (Math.floor(x / this.edge) + 512) * 1024 + (Math.floor(z / this.edge) + 512);
  }

  fill(items: Iterable<T>): this {
    this.cells.clear();
    for (const it of items) {
      const k = this.key(it.x, it.z);
      const list = this.cells.get(k);
      if (list) list.push(it);
      else this.cells.set(k, [it]);
    }
    return this;
  }

  /** Ruft `visit` für alles im Umkreis auf (Reihenfolge fest: Zellen, dann Eintrag). */
  near(x: number, z: number, radius: number, visit: (item: T, d2: number) => void): void {
    const r2 = radius * radius;
    const x0 = Math.floor((x - radius) / this.edge);
    const x1 = Math.floor((x + radius) / this.edge);
    const z0 = Math.floor((z - radius) / this.edge);
    const z1 = Math.floor((z + radius) / this.edge);
    for (let cx = x0; cx <= x1; cx += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        const list = this.cells.get((cx + 512) * 1024 + (cz + 512));
        if (!list) continue;
        for (const it of list) {
          const d2 = (it.x - x) ** 2 + (it.z - z) ** 2;
          if (d2 <= r2) visit(it, d2);
        }
      }
    }
  }
}

const TURN = 12;

function turnTo(yaw: number, want: number, dt: number): number {
  let d = want - yaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  let out = yaw + d * Math.min(1, TURN * dt);
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

/** Blickwinkel zu einer Richtung: 0 schaut nach +z, positiv dreht nach +x. */
export const yawOf = (dx: number, dz: number): number => Math.atan2(dx, dz);

/** Dreht einen Körper zu einem Punkt (Zielen, Arbeiten). */
export function faceTo(b: { x: number; z: number; yaw: number }, x: number, z: number, dt: number): void {
  if (Math.abs(x - b.x) + Math.abs(z - b.z) < 1e-4) return;
  b.yaw = turnTo(b.yaw, yawOf(x - b.x, z - b.z), dt);
}

/** Ein Schritt für alle Körper. */
export function steerStep<T extends SteerBody>(m: StratMap, flows: FlowCache, bodies: readonly T[], dt: number, scratch = new NeighborGrid<T>(2)): void {
  scratch.fill(bodies.filter((b) => !b.ghost));
  for (const b of bodies) {
    let vx = 0;
    let vz = 0;
    let wants = false;
    if (b.goal && !b.anchored) {
      const dx = b.goal[0] - b.x;
      const dz = b.goal[1] - b.z;
      const dist = Math.hypot(dx, dz);
      if (dist > b.arrive) {
        wants = true;
        // Nah am Ziel mit freier Sicht geradeaus, sonst dem Feld nach.
        const dir = dist < 7 && lineFree(m, b.x, b.z, b.goal[0], b.goal[1], b.r * 0.7) ? ([dx / dist, dz / dist] as [number, number]) : flowDirection(m, flows.get(b.goal[0], b.goal[1]), b.x, b.z);
        if (dir) {
          const v = Math.min(b.speed, dist / Math.max(dt, 1e-3));
          vx = dir[0] * v;
          vz = dir[1] * v;
        }
      }
    }
    if (!b.anchored && !b.ghost) {
      let px = 0;
      let pz = 0;
      scratch.near(b.x, b.z, b.r + 1.4, (o, d2) => {
        if (o === b) return;
        const need = b.r + o.r;
        if (d2 >= need * need) return;
        const d = Math.sqrt(d2);
        // Deckungsgleiche Körper trennt eine feste Richtung aus der Lage im Feld (kein Zufall nötig).
        const ax = d > 1e-4 ? (b.x - o.x) / d : bodies.indexOf(b) % 2 === 0 ? 1 : -1;
        const az = d > 1e-4 ? (b.z - o.z) / d : 0.3;
        const push = (need - d) * (o.anchored ? 1 : wants && !o.goal ? 0.35 : 0.5);
        px += ax * push;
        pz += az * push;
      });
      const pl = Math.hypot(px, pz);
      if (pl > 0) {
        const cap = Math.min(pl, 0.35);
        vx += ((px / pl) * cap) / Math.max(dt, 1e-3) / 3;
        vz += ((pz / pl) * cap) / Math.max(dt, 1e-3) / 3;
      }
    }
    const ox = b.x;
    const oz = b.z;
    let nx = b.x + vx * dt;
    let nz = b.z + vz * dt;
    if (!b.ghost) {
      // An Hindernissen entlanggleiten statt hängen bleiben.
      if (isBlockedAt(m, b.x, b.z)) {
        const free = nearestFree(m, b.x, b.z);
        if (free) {
          const dx = free[0] - b.x;
          const dz = free[1] - b.z;
          const d = Math.hypot(dx, dz) || 1;
          const step = Math.min(d, Math.max(3, b.speed) * dt);
          nx = b.x + (dx / d) * step;
          nz = b.z + (dz / d) * step;
        }
      } else if (isBlockedAt(m, nx, nz)) {
        if (!isBlockedAt(m, nx, b.z)) nz = b.z;
        else if (!isBlockedAt(m, b.x, nz)) nx = b.x;
        else {
          nx = b.x;
          nz = b.z;
        }
      }
    }
    [b.x, b.z] = clampToMap(m, nx, nz, 0.4);
    const went = Math.hypot(b.x - ox, b.z - oz);
    b.moving = wants && went > b.speed * dt * 0.15;
    b.stuck = wants && went < b.speed * dt * 0.35 ? (b.stuck ?? 0) + dt : 0;
    if (wants && went > 1e-4) b.yaw = turnTo(b.yaw, yawOf(b.x - ox, b.z - oz), dt);
  }
}

/**
 * Plätze einer Gruppe um ein Ziel: Reihen quer zur Laufrichtung, die Mitte vorn. Jeder Platz liegt auf freiem Boden.
 * Reihenfolge der Rückgabe = Reihenfolge der Eingabe; nahe Figuren bekommen nahe Plätze (gierige Zuordnung).
 */
export type Formation = 'reihe' | 'haufen' | 'kreis';

export function formationSlots(m: StratMap, units: readonly { x: number; z: number; r: number }[], x: number, z: number, shape: Formation = 'haufen'): [number, number][] {
  const n = units.length;
  if (n === 0) return [];
  if (n === 1) return [nearestFree(m, x, z) ?? [x, z]];
  const gap = Math.max(...units.map((u) => u.r)) * 2 + 0.35;
  const mx = units.reduce((s, u) => s + u.x, 0) / n;
  const mz = units.reduce((s, u) => s + u.z, 0) / n;
  let fx = x - mx;
  let fz = z - mz;
  const fl = Math.hypot(fx, fz);
  if (fl < 0.5) {
    fx = 0;
    fz = -1;
  } else {
    fx /= fl;
    fz /= fl;
  }
  const slots: [number, number][] = [];
  if (shape === 'kreis') {
    const r = Math.max(gap, (n * gap) / (Math.PI * 2));
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      slots.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
    }
  } else {
    const cols = shape === 'reihe' ? Math.min(n, 12) : Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i += 1) {
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, n - row * cols);
      const side = ((i % cols) - (inRow - 1) / 2) * gap;
      const back = row * gap - ((Math.ceil(n / cols) - 1) * gap) / 2;
      slots.push([x - fz * side - fx * back, z + fx * side - fz * back]);
    }
  }
  const free = slots.map(([sx, sz]) => {
    const [cx, cz] = clampToMap(m, sx, sz);
    return nearestFree(m, cx, cz) ?? ([x, z] as [number, number]);
  });
  const out: ([number, number] | null)[] = units.map(() => null);
  const taken = new Set<number>();
  // Nahe zuerst: Jede Figur nimmt den nächsten freien Platz, so kreuzen sich wenige Wege.
  const order = units.map((u, i) => ({ i, d: (u.x - x) ** 2 + (u.z - z) ** 2 })).sort((a, b) => a.d - b.d || a.i - b.i);
  for (const { i } of order) {
    let best = -1;
    let bestD = Infinity;
    for (let s = 0; s < free.length; s += 1) {
      if (taken.has(s)) continue;
      const d = (units[i]!.x - free[s]![0]) ** 2 + (units[i]!.z - free[s]![1]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    taken.add(best);
    out[i] = free[best]!;
  }
  return out as [number, number][];
}
