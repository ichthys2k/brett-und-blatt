/*
 * Rollende Kugel (#2112): eine kleine, eigene Rechnung für Bälle auf beliebigen Dreiecksflächen – Rampen, Mulden, Brücken,
 * Röhren und Loopings – ohne Rapier und ohne three. Gebaut für den Minigolf-Park; der Radius, die Reibung und die Flächen
 * sind Angaben, deshalb rollt damit auch eine mannshohe Kugel durchs Hindernisrennen.
 *
 * Auf jedem Gerät dieselbe Bahn: gerechnet wird in festen Schritten und nur mit + − · ÷ und Wurzel. Diese fünf sind nach
 * IEEE 754 überall bitgleich; `Math.sin`, `Math.cos` und `Math.hypot` sind es nicht und kommen hier nicht vor (Winkel über
 * `turnSin`/`turnCos`). Wer denselben Startpunkt, dieselbe Geschwindigkeit und denselben Takt einsetzt, bekommt denselben
 * Endpunkt – deshalb genügt im Netz der Schlag, nicht der Weg.
 */

export type RollVec = [number, number, number];

/** Schritte je Sekunde. */
export const ROLL_HZ = 240;
const DT = 1 / ROLL_HZ;
const CELL = 0.5;
/** Unter diesem Knick (cos 34°) folgt die Kugel der Fläche ohne Verlust: Rampenfuß, Buckel, Facetten eines Loopings. */
const SMOOTH = 0.83;

/** Dreiecke als Eckenliste (je drei Ecken, neun Zahlen) und je Dreieck ein Stoff (Nummer in `materials`). */
export interface RollMesh {
  points: readonly number[];
  material: readonly number[];
}

export interface RollMaterial {
  /** Rückprall 0…1. */
  bounce: number;
  /** Rollwiderstand: fester Anteil (m/s²) und Anteil je m/s. */
  drag: number;
  dragSpeed: number;
}

/** Bewegtes Teil: dreht sich um eine waagerechte oder senkrechte Achse durch `at` oder gleitet hin und her. */
export interface RollMover {
  mesh: RollMesh;
  at: RollVec;
  kind: 'spin' | 'slide';
  /** `spin`: Drehachse. `slide`: Richtung. */
  axis: 0 | 1 | 2;
  /** Dauer einer Runde in Schritten (ganze Zahl). */
  period: number;
  /** Versatz in Schritten. */
  phase?: number;
  /** `slide`: Ausschlag zu jeder Seite (m). */
  reach?: number;
  /** `spin`: andersherum. */
  reverse?: boolean;
}

export interface RollWorldSpec {
  radius: number;
  mesh: RollMesh;
  materials: readonly RollMaterial[];
  movers?: readonly RollMover[];
  gravity?: number;
  /** Kugelmitte darunter: im Aus. */
  outY: number;
  /** Loch: Mitte des Rands auf Bodenhöhe und Radius. */
  cup?: { at: RollVec; radius: number };
  /** Höchsttempo (m/s); der Weg je Schritt muss unter dem Radius bleiben. */
  maxSpeed?: number;
}

interface Tris {
  t: Float64Array;
  mat: readonly number[];
  grid: Map<number, number[]>;
  /** Umkugel um den Ursprung (bewegte Teile). */
  reach: number;
}

export interface RollWorld {
  spec: RollWorldSpec;
  still: Tris;
  moving: { mover: RollMover; tris: Tris }[];
}

export interface RollBall {
  p: RollVec;
  v: RollVec;
  /** Normale der Fläche, auf der die Kugel rollt; `null` in der Luft. */
  n: RollVec | null;
  air: number;
  still: number;
}

/** Aufprall: wo, wie hart (m/s senkrecht zur Fläche) und auf welchen Stoff. */
export interface RollHit {
  tick: number;
  at: RollVec;
  speed: number;
  material: number;
}

export type RollEnd = 'rest' | 'cup' | 'out' | 'time';

export interface RollRun {
  /** Kugelmitte alle `ROLL_SAMPLE` Schritte, je drei Zahlen; der letzte Punkt ist das Ende. */
  path: Float32Array;
  ticks: number;
  hits: RollHit[];
  end: RollEnd;
  stop: RollVec;
}

/** Alle so viele Schritte hält `rollRun` einen Punkt fest (60 je Sekunde). */
export const ROLL_SAMPLE = 4;

/** Sinus eines Anteils einer vollen Drehung, bitgleich auf jedem Gerät (Taylor-Reihe bis x¹³ im ersten Achtelkreis). */
export function turnSin(turn: number): number {
  let u = turn - Math.floor(turn);
  let sign = 1;
  if (u >= 0.5) {
    u -= 0.5;
    sign = -1;
  }
  if (u > 0.25) u = 0.5 - u;
  const x = u * 6.283185307179586;
  const q = x * x;
  return sign * x * (1 + (q / -6) * (1 + (q / -20) * (1 + (q / -42) * (1 + (q / -72) * (1 + (q / -110) * (1 + q / -156))))));
}

export function turnCos(turn: number): number {
  return turnSin(turn + 0.25);
}

const key = (x: number, z: number) => x * 4096 + z;

function prepare(mesh: RollMesh, radius: number): Tris {
  const t = Float64Array.from(mesh.points);
  const grid = new Map<number, number[]>();
  let reach2 = 0;
  for (let i = 0; i < t.length; i += 3) reach2 = Math.max(reach2, t[i]! * t[i]! + t[i + 1]! * t[i + 1]! + t[i + 2]! * t[i + 2]!);
  for (let i = 0; i < t.length; i += 9) {
    const x0 = Math.floor((Math.min(t[i]!, t[i + 3]!, t[i + 6]!) - radius) / CELL);
    const x1 = Math.floor((Math.max(t[i]!, t[i + 3]!, t[i + 6]!) + radius) / CELL);
    const z0 = Math.floor((Math.min(t[i + 2]!, t[i + 5]!, t[i + 8]!) - radius) / CELL);
    const z1 = Math.floor((Math.max(t[i + 2]!, t[i + 5]!, t[i + 8]!) + radius) / CELL);
    for (let x = x0; x <= x1; x += 1)
      for (let z = z0; z <= z1; z += 1) {
        const k = key(x, z);
        const list = grid.get(k);
        if (list) list.push(i);
        else grid.set(k, [i]);
      }
  }
  return { t, mat: mesh.material, grid, reach: Math.sqrt(reach2) };
}

export function rollWorld(spec: RollWorldSpec): RollWorld {
  return {
    spec,
    still: prepare(spec.mesh, spec.radius),
    moving: (spec.movers ?? []).map((mover) => ({ mover, tris: prepare(mover.mesh, spec.radius) })),
  };
}

/** Lage eines bewegten Teils: Drehung als Sinus/Kosinus und Verschiebung. */
export interface RollPose {
  s: number;
  c: number;
  shift: number;
}

/** Lage zum Takt `tick` (Schritte seit einem gemeinsamen Nullpunkt). */
export function moverPose(m: RollMover, tick: number): RollPose {
  const at = tick + (m.phase ?? 0);
  const turn = (at - Math.floor(at / m.period) * m.period) / m.period;
  if (m.kind === 'slide') return { s: 0, c: 1, shift: (m.reach ?? 0) * turnSin(turn) };
  return { s: m.reverse ? -turnSin(turn) : turnSin(turn), c: turnCos(turn), shift: 0 };
}

function toWorld(m: RollMover, pose: RollPose, q: RollVec): RollVec {
  const a = ((m.axis + 1) % 3) as 0 | 1 | 2;
  const b = ((m.axis + 2) % 3) as 0 | 1 | 2;
  const out: RollVec = [0, 0, 0];
  if (m.kind === 'slide') {
    out[a] = q[a];
    out[b] = q[b];
    out[m.axis] = q[m.axis] + pose.shift;
  } else {
    out[m.axis] = q[m.axis];
    out[a] = q[a] * pose.c - q[b] * pose.s;
    out[b] = q[a] * pose.s + q[b] * pose.c;
  }
  return [out[0] + m.at[0], out[1] + m.at[1], out[2] + m.at[2]];
}

function toLocal(m: RollMover, pose: RollPose, p: RollVec): RollVec {
  const q: RollVec = [p[0] - m.at[0], p[1] - m.at[1], p[2] - m.at[2]];
  if (m.kind === 'slide') {
    q[m.axis] -= pose.shift;
    return q;
  }
  const a = ((m.axis + 1) % 3) as 0 | 1 | 2;
  const b = ((m.axis + 2) % 3) as 0 | 1 | 2;
  const out: RollVec = [0, 0, 0];
  out[m.axis] = q[m.axis];
  out[a] = q[a] * pose.c + q[b] * pose.s;
  out[b] = q[b] * pose.c - q[a] * pose.s;
  return out;
}

/** Nächster Punkt eines Dreiecks (nach Ericson, Real-Time Collision Detection 5.1.5); schreibt nach `cp`. */
const cp: RollVec = [0, 0, 0];
function closest(t: Float64Array, i: number, x: number, y: number, z: number): void {
  const ax = t[i]!;
  const ay = t[i + 1]!;
  const az = t[i + 2]!;
  const abx = t[i + 3]! - ax;
  const aby = t[i + 4]! - ay;
  const abz = t[i + 5]! - az;
  const acx = t[i + 6]! - ax;
  const acy = t[i + 7]! - ay;
  const acz = t[i + 8]! - az;
  const apx = x - ax;
  const apy = y - ay;
  const apz = z - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  let v = 0;
  let w = 0;
  if (d1 > 0 || d2 > 0) {
    const ab2 = abx * abx + aby * aby + abz * abz;
    const abac = abx * acx + aby * acy + abz * acz;
    const ac2 = acx * acx + acy * acy + acz * acz;
    const d3 = d1 - ab2;
    const d4 = d2 - abac;
    const d5 = d1 - abac;
    const d6 = d2 - ac2;
    const vc = d1 * d4 - d3 * d2;
    const vb = d5 * d2 - d1 * d6;
    const va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) v = 1;
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3);
    else if (d6 >= 0 && d5 <= d6) w = 1;
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6);
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      v = 1 - w;
    } else {
      const sum = va + vb + vc;
      v = vb / sum;
      w = vc / sum;
    }
  }
  cp[0] = ax + abx * v + acx * w;
  cp[1] = ay + aby * v + acy * w;
  cp[2] = az + abz * v + acz * w;
}

export function rollBall(p: RollVec, v: RollVec): RollBall {
  return { p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], n: null, air: 0, still: 0 };
}

/**
 * Ein Schritt. `tick` ist der gemeinsame Takt (für bewegte Teile), `onHit` meldet Aufpralle ab 0,3 m/s.
 * Liefert, womit die Kugel zur Ruhe kam, sonst `null`.
 */
export function rollStep(world: RollWorld, ball: RollBall, tick: number, onHit?: (hit: RollHit) => void): RollEnd | null {
  const { spec } = world;
  const g = spec.gravity ?? 9.81;
  const r = spec.radius;
  const { p, v } = ball;
  const n0 = ball.n;
  if (n0) {
    // Beim Rollen geht ein Teil der Lageenergie in die Drehung: längs der Fläche wirken 5/7 der Schwerkraft.
    const gn = -g * n0[1];
    v[0] += (2 / 7) * gn * n0[0] * DT;
    v[1] += (-g + (2 / 7) * (g + gn * n0[1])) * DT;
    v[2] += (2 / 7) * gn * n0[2] * DT;
  } else v[1] -= g * DT;

  const cup = spec.cup;
  let overCup = false;
  if (cup) {
    const dx = cup.at[0] - p[0];
    const dz = cup.at[2] - p[2];
    const d2 = dx * dx + dz * dz;
    const low = p[1] < cup.at[1] + r * 1.2 && p[1] > cup.at[1] - r * 4;
    overCup = low && d2 < cup.radius * cup.radius;
    // Kleine Hilfe am Lochrand: Langsame Bälle zieht es hinein.
    if (low && d2 < cup.radius * cup.radius * 5 && d2 > 1e-9 && v[0] * v[0] + v[2] * v[2] < 4) {
      const d = Math.sqrt(d2);
      v[0] += (dx / d) * 2.4 * DT;
      v[2] += (dz / d) * 2.4 * DT;
    }
  }

  const top = spec.maxSpeed ?? r * ROLL_HZ * 0.8;
  const speed2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
  if (speed2 > top * top) {
    const f = top / Math.sqrt(speed2);
    v[0] *= f;
    v[1] *= f;
    v[2] *= f;
  }
  p[0] += v[0] * DT;
  p[1] += v[1] * DT;
  p[2] += v[2] * DT;

  let ground: RollVec | null = null;
  let groundMat = 0;
  for (let round = 0; round < 6; round += 1) {
    // Tiefste Berührung zuerst: So bleibt die Kugel an keiner Naht zwischen zwei Teilen hängen.
    let best = r * r - 1e-12;
    let bx = 0;
    let by = 0;
    let bz = 0;
    let mat = -1;
    let hitMover: { mover: RollMover; q: RollVec } | null = null;
    const near = world.still.grid.get(key(Math.floor(p[0] / CELL), Math.floor(p[2] / CELL)));
    if (near) {
      const t = world.still.t;
      for (const i of near) {
        closest(t, i, p[0], p[1], p[2]);
        const dx = p[0] - cp[0];
        const dy = p[1] - cp[1];
        const dz = p[2] - cp[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < best) {
          best = d2;
          bx = dx;
          by = dy;
          bz = dz;
          mat = world.still.mat[i / 9]!;
        }
      }
    }
    for (const { mover, tris } of world.moving) {
      const ox = p[0] - mover.at[0];
      const oy = p[1] - mover.at[1];
      const oz = p[2] - mover.at[2];
      const far = tris.reach + (mover.reach ?? 0) + r;
      if (ox * ox + oy * oy + oz * oz > far * far) continue;
      const pose = moverPose(mover, tick);
      const q = toLocal(mover, pose, p);
      const list = tris.grid.get(key(Math.floor(q[0] / CELL), Math.floor(q[2] / CELL)));
      if (!list) continue;
      for (const i of list) {
        closest(tris.t, i, q[0], q[1], q[2]);
        const dx = q[0] - cp[0];
        const dy = q[1] - cp[1];
        const dz = q[2] - cp[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < best) {
          best = d2;
          mat = tris.mat[i / 9]!;
          const c: RollVec = [cp[0], cp[1], cp[2]];
          const w = toWorld(mover, pose, c);
          bx = p[0] - w[0];
          by = p[1] - w[1];
          bz = p[2] - w[2];
          hitMover = { mover, q: c };
        }
      }
    }
    if (mat < 0) break;
    const d = Math.sqrt(best);
    if (d < 1e-9) {
      // Mitte genau auf einer Fläche: nach oben heraus.
      p[1] += r;
      break;
    }
    const nx = bx / d;
    const ny = by / d;
    const nz = bz / d;
    p[0] += nx * (r - d);
    p[1] += ny * (r - d);
    p[2] += nz * (r - d);
    let ux = 0;
    let uy = 0;
    let uz = 0;
    if (hitMover) {
      const a = toWorld(hitMover.mover, moverPose(hitMover.mover, tick), hitMover.q);
      const b = toWorld(hitMover.mover, moverPose(hitMover.mover, tick + 1), hitMover.q);
      ux = (b[0] - a[0]) * ROLL_HZ;
      uy = (b[1] - a[1]) * ROLL_HZ;
      uz = (b[2] - a[2]) * ROLL_HZ;
    }
    const vn = (v[0] - ux) * nx + (v[1] - uy) * ny + (v[2] - uz) * nz;
    if (vn < 0) {
      const follow = !hitMover && n0 !== null && n0[0] * nx + n0[1] * ny + n0[2] * nz > SMOOTH;
      if (follow) {
        const before = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
        v[0] -= vn * nx;
        v[1] -= vn * ny;
        v[2] -= vn * nz;
        const after = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
        // Nur an echten Knicken: Der Druck der Schwerkraft auf ebener Bahn darf nicht zu Tempo werden.
        if (after > 0.09 && -vn > g * DT * 1.6) {
          const f = Math.sqrt(before / after);
          const keep = f < 1.2 ? f : 1.2;
          v[0] *= keep;
          v[1] *= keep;
          v[2] *= keep;
        }
      } else {
        const hard = -vn > 0.3;
        const e = hard ? spec.materials[mat]!.bounce : 0;
        v[0] -= (1 + e) * vn * nx;
        v[1] -= (1 + e) * vn * ny;
        v[2] -= (1 + e) * vn * nz;
        if (hard && onHit) onHit({ tick, at: [p[0] - nx * r, p[1] - ny * r, p[2] - nz * r], speed: -vn, material: mat });
      }
    }
    if (!hitMover) {
      const bySame = n0 ? n0[0] * nx + n0[1] * ny + n0[2] * nz : ny;
      const byGround = ground ? (n0 ? n0[0] * ground[0] + n0[1] * ground[1] + n0[2] * ground[2] : ground[1]) : -2;
      if (bySame > 0.5 && bySame > byGround) {
        ground = [nx, ny, nz];
        groundMat = mat;
      }
    }
  }

  if (ground) {
    ball.n = ground;
    ball.air = 0;
    const m = spec.materials[groundMat]!;
    const s = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    const loss = (m.drag + m.dragSpeed * s) * DT;
    const f = s > loss ? (s - loss) / s : 0;
    v[0] *= f;
    v[1] *= f;
    v[2] *= f;
    ball.still = s < 0.05 && !overCup ? ball.still + 1 : 0;
  } else {
    ball.air += 1;
    ball.still = 0;
    // Winzige Hopser über Kanten zählen noch als Rollen.
    if (ball.air > 3) ball.n = null;
  }

  if (cup) {
    const dx = cup.at[0] - p[0];
    const dz = cup.at[2] - p[2];
    if (dx * dx + dz * dz < cup.radius * cup.radius && p[1] < cup.at[1] + r * 0.2 && p[1] > cup.at[1] - r * 4) return 'cup';
  }
  if (p[1] < spec.outY) return 'out';
  return ball.still > ROLL_HZ / 4 ? 'rest' : null;
}

export interface RollRunOptions {
  /** Gemeinsamer Takt beim Abschlag (bewegte Teile). */
  tick?: number;
  /** Höchstens so viele Schritte (Standard 30 s). */
  limit?: number;
  /** Nach so vielen Aufprallen aufhören (Zielvorschau). */
  maxHits?: number;
}

/** Rechnet einen ganzen Stoß in einem Zug durch; abgespielt wird danach nur noch der Weg. */
export function rollRun(world: RollWorld, from: RollVec, velocity: RollVec, { tick = 0, limit = 30 * ROLL_HZ, maxHits = Infinity }: RollRunOptions = {}): RollRun {
  const ball = rollBall(from, velocity);
  const points: number[] = [from[0], from[1], from[2]];
  const hits: RollHit[] = [];
  let end: RollEnd | null = null;
  let t = 0;
  while (end === null && t < limit && hits.length < maxHits) {
    end = rollStep(world, ball, tick + t, (hit) => hits.push({ ...hit, tick: hit.tick - tick }));
    t += 1;
    if (t % ROLL_SAMPLE === 0) points.push(ball.p[0], ball.p[1], ball.p[2]);
  }
  if (t % ROLL_SAMPLE !== 0) points.push(ball.p[0], ball.p[1], ball.p[2]);
  return { path: Float32Array.from(points), ticks: t, hits, end: end ?? 'time', stop: [ball.p[0], ball.p[1], ball.p[2]] };
}

/** Kugelmitte zur Zeit `seconds` nach dem Stoß (zwischen den Punkten gemittelt). */
export function rollAt(run: RollRun, seconds: number, out: RollVec = [0, 0, 0]): RollVec {
  const last = run.path.length / 3 - 1;
  const at = Math.max(0, Math.min(last, (seconds * ROLL_HZ) / ROLL_SAMPLE));
  const i = Math.min(last, Math.floor(at));
  const k = Math.min(last, i + 1);
  const f = at - i;
  for (let d = 0; d < 3; d += 1) out[d] = run.path[i * 3 + d]! * (1 - f) + run.path[k * 3 + d]! * f;
  return out;
}
