/*
 * Kugelbahnen des Rumpelpfads: mannshohe Kugeln rollen einen Hang hinab den Läufern entgegen. Gerechnet wird mit
 * der gemeinsamen Ballphysik `@brett-und-blatt/physik3d/roll`; Gelände und Wurf nutzen nur + − · ÷ und `turnSin`, damit der
 * Weg auf jedem Gerät Zahl für Zahl gleich ist. Welche Kugel wann startet, folgt allein aus der Serverzeit: Jeder Wurf wird
 * einmal durchgerechnet und danach nur noch zur passenden Zeit abgelesen. Über das Netz geht nichts.
 *
 * Kinderregel: Ein Treffer ist ein Stoß zur Seite mit kurzem Stolpern, kein Schaden. An der Palisade am Fuß des Hangs
 * zerplatzt die Kugel; dahinter ist es sicher. Frei von three.js, React und Rapier.
 */
import { ROLL_HZ, rollAt, rollRun, rollWorld, turnCos, turnSin, type RollRun, type RollVec, type RollWorld } from '@brett-und-blatt/physik3d/roll';
import type { ObstacleHit, Vec3 } from '@brett-und-blatt/welt3d/light';

/** Halbe Breite (Z) der Bahn, wie beim ganzen Weg. */
export const BALL_ROAD_HALF_WIDTH = 8;
/** So lange (ms) blinkt das Kugeltor, bevor die Kugel losrollt. */
export const BALL_WARN_MS = 900;
/** Stoßstärke (m/s): die größte, die der Bewegungskern annimmt. */
export const BALL_PUSH_STRENGTH = 9;
/** Hüpfer (m/s nach oben) beim Treffer: Die Figur fliegt ein Stück zurück, statt nur zu bremsen. */
export const BALL_LIFT = 5.5;
/** Körperradius und -höhe einer Figur für die Trefferprüfung (wie bei Drehbalken und Klopfern). */
const BODY_RADIUS = 0.3;
const BODY_HEIGHT = 1.4;
/** Abstand der Stützstellen des Geländes (m). */
const STEP_X = 1.5;
const STEP_Z = 1.6;
/** So weit reicht das Gelände unter dem Kugeltor auf die Hochebene. */
const TOP_RUN = 4;
/** Höher als 14 s läuft kein Wurf. */
const RUN_LIMIT = 14 * ROLL_HZ;

const MAT_GROUND = 0;
const MAT_WALL = 1;
const MAT_PALISADE = 2;

/** Ein Wurf: Tor (Index in `gates`), Tempo hangabwärts und quer (m/s). */
export interface BallLaunch {
  gate: number;
  speed: number;
  side: number;
}

export interface BallRoad {
  id: string;
  /** Vorderkante der Palisade, Fuß des Hangs, Oberkante des Hangs. */
  palisadeX: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** `hang`: Buckelwiese; `rinne`: Mulde, in der die Kugeln pendeln, mit einer Randrinne je Seite. */
  shape: 'hang' | 'rinne';
  radius: number;
  /** Tore (Z) und die X-Lage der Torwand. */
  gates: readonly number[];
  gateX: number;
  intervalMs: number;
  /** Folge der Würfe: je Takt eine Gruppe gleichzeitig startender Kugeln. */
  pattern: readonly (readonly BallLaunch[])[];
  colors: readonly [string, string];
}

/** Grat (Z) zwischen Mulde und Randrinne; liegt auf einer Stützstelle des Geländes. */
const RIM = 4.8;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Höhe des Hangs; vor und hinter ihm liegt er eben auf der Höhe der Anschlussböden. */
export function roadHeight(road: BallRoad, x: number, z: number): number {
  const u = clamp01((x - road.x0) / (road.x1 - road.x0));
  const base = road.y0 + (road.y1 - road.y0) * u;
  // An beiden Enden flach auslaufen, damit der Hang bündig an die Böden anschließt.
  const fade = clamp01(u * 8) * clamp01((1 - u) * 8);
  if (road.shape === 'rinne') {
    // Breite Mulde, daneben je Seite eine flache Randrinne: Auch am Geländer entlang kommen Kugeln.
    const a = z < 0 ? -z : z;
    const q = a / RIM;
    return base + (a <= RIM ? 0.9 * q * q : 0.9 - 0.4 * clamp01((a - RIM) / 1.6)) * fade;
  }
  return base + (0.24 * turnSin(x / 13) * turnCos(z / 16) + 0.3 * turnSin(x / 21 + z / 13)) * fade;
}

export interface RoadGrid {
  xs: readonly number[];
  zs: readonly number[];
  /** Höhe je Stützstelle, `y[ix][iz]`. */
  y: readonly (readonly number[])[];
}

/** Stützstellen des Geländes: dieselben Dreiecke für Kugel, Figur und Bild. */
export function roadGrid(road: BallRoad): RoadGrid {
  const xs: number[] = [];
  const from = road.palisadeX;
  const to = road.x1 + TOP_RUN;
  const nx = Math.ceil((to - from) / STEP_X);
  for (let i = 0; i <= nx; i += 1) xs.push(from + ((to - from) * i) / nx);
  const zs: number[] = [];
  const nz = Math.round((BALL_ROAD_HALF_WIDTH * 2) / STEP_Z);
  for (let i = 0; i <= nz; i += 1) zs.push(-BALL_ROAD_HALF_WIDTH + STEP_Z * i);
  return { xs, zs, y: xs.map((x) => zs.map((z) => roadHeight(road, x, z))) };
}

/** Geländenetz des Hangs (nur zwischen `x0` und `x1`; davor und dahinter liegen gewöhnliche Böden). */
export function roadTrimesh(road: BallRoad): { vertices: Float32Array; indices: Uint32Array; nx: number; nz: number } {
  const nx = Math.ceil((road.x1 - road.x0) / STEP_X);
  const nz = Math.round((BALL_ROAD_HALF_WIDTH * 2) / STEP_Z);
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= nx; i += 1) {
    const x = road.x0 + ((road.x1 - road.x0) * i) / nx;
    for (let k = 0; k <= nz; k += 1) {
      const z = -BALL_ROAD_HALF_WIDTH + STEP_Z * k;
      vertices.push(x, roadHeight(road, x, z), z);
    }
  }
  const at = (i: number, k: number) => i * (nz + 1) + k;
  for (let i = 0; i < nx; i += 1)
    for (let k = 0; k < nz; k += 1) indices.push(at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i, k), at(i + 1, k + 1), at(i + 1, k));
  return { vertices: Float32Array.from(vertices), indices: Uint32Array.from(indices), nx, nz };
}

const quad = (a: RollVec, b: RollVec, c: RollVec, d: RollVec): number[] => [...a, ...b, ...c, ...a, ...c, ...d];

/** Ballwelt eines Hangs: Gelände, Seitenwände und die Palisade am Fuß. */
export function roadRollWorld(road: BallRoad): RollWorld {
  const points: number[] = [];
  const material: number[] = [];
  const add = (tris: number[], mat: number) => {
    points.push(...tris);
    for (let i = 0; i < tris.length; i += 9) material.push(mat);
  };
  const g = roadGrid(road);
  for (let i = 0; i + 1 < g.xs.length; i += 1)
    for (let k = 0; k + 1 < g.zs.length; k += 1)
      add(
        quad([g.xs[i]!, g.y[i]![k]!, g.zs[k]!], [g.xs[i]!, g.y[i]![k + 1]!, g.zs[k + 1]!], [g.xs[i + 1]!, g.y[i + 1]![k + 1]!, g.zs[k + 1]!], [g.xs[i + 1]!, g.y[i + 1]![k]!, g.zs[k]!]),
        MAT_GROUND,
      );
  const from = g.xs[0]!;
  const to = g.xs[g.xs.length - 1]!;
  const low = Math.min(road.y0, road.y1) - 2;
  const high = Math.max(road.y0, road.y1) + 12;
  const w = BALL_ROAD_HALF_WIDTH;
  for (const z of [-w, w]) add(quad([from, low, z], [from, high, z], [to, high, z], [to, low, z]), MAT_WALL);
  add(quad([from, low, -w], [from, high, -w], [from, high, w], [from, low, w]), MAT_PALISADE);
  return rollWorld({
    radius: road.radius,
    mesh: { points, material },
    materials: [
      { bounce: 0.35, drag: 0.05, dragSpeed: 0.12 },
      { bounce: 0.4, drag: 0.05, dragSpeed: 0.12 },
      { bounce: 0, drag: 0, dragSpeed: 0 },
    ],
    outY: low - 4,
  });
}

/** Startlage eines Wurfs: im Kugeltor, über Kopfhöhe. */
export function launchFrom(road: BallRoad, launch: BallLaunch): RollVec {
  return [road.gateX, road.y1 + 2.4 + road.radius, road.gates[launch.gate]!];
}

/** Ein durchgerechneter Wurf; `durationMs` bis zum Zerplatzen an der Palisade. */
export interface BallRun {
  run: RollRun;
  durationMs: number;
  /** Aufprall auf den Hang nach dem Tor (ms), für Staub und Klang. */
  landMs: number;
}

const worlds = new Map<string, RollWorld>();
const runs = new Map<string, BallRun>();
const launchKey = (road: BallRoad, l: BallLaunch) => `${road.id}:${l.gate}:${l.speed}:${l.side}`;

/** Rechnet einen Wurf einmal je Gerät durch (einige Millisekunden) und merkt ihn sich. */
export function ballRun(road: BallRoad, launch: BallLaunch): BallRun {
  const key = launchKey(road, launch);
  let done = runs.get(key);
  if (!done) {
    let world = worlds.get(road.id);
    if (!world) {
      world = roadRollWorld(road);
      worlds.set(road.id, world);
    }
    const run = rollRun(world, launchFrom(road, launch), [-launch.speed, 0, launch.side], { limit: RUN_LIMIT });
    const end = run.hits.find((h) => h.material === MAT_PALISADE)?.tick ?? run.ticks;
    done = { run, durationMs: (end * 1000) / ROLL_HZ, landMs: ((run.hits[0]?.tick ?? 0) * 1000) / ROLL_HZ };
    runs.set(key, done);
  }
  return done;
}

/** Alle verschiedenen Würfe einer Bahn (zum Vorrechnen in kleinen Häppchen). */
export function roadLaunches(road: BallRoad): BallLaunch[] {
  const seen = new Map<string, BallLaunch>();
  for (const l of road.pattern.flat()) seen.set(launchKey(road, l), l);
  return [...seen.values()];
}

export interface LiveBall {
  /** Eindeutig je Wurf: Takt und Platz in der Gruppe. */
  key: string;
  gate: number;
  pos: Vec3;
  vel: Vec3;
  /** Alter seit dem Losrollen (ms); negativ, solange das Tor nur warnt. */
  ageMs: number;
  /** 0 bis 1: wächst im Tor heran. */
  scale: number;
}

/** Alle Kugeln einer Bahn zur Serverzeit: reine Funktion der Zeit, auf jedem Gerät gleich. */
export function ballsAt(road: BallRoad, serverMs: number): LiveBall[] {
  if (!Number.isFinite(serverMs)) return [];
  const out: LiveBall[] = [];
  const last = Math.floor(serverMs / road.intervalMs);
  const n = road.pattern.length;
  const back = Math.ceil((BALL_WARN_MS + (RUN_LIMIT * 1000) / ROLL_HZ) / road.intervalMs);
  for (let slot = last; slot >= last - back; slot -= 1) {
    const age = serverMs - slot * road.intervalMs - BALL_WARN_MS;
    const group = road.pattern[((slot % n) + n) % n]!;
    group.forEach((launch, i) => {
      const r = ballRun(road, launch);
      if (age >= r.durationMs) return;
      const t = Math.max(0, age) / 1000;
      const pos = rollAt(r.run, t);
      const next = rollAt(r.run, t + 0.05);
      const vel: Vec3 = age < 0 ? [0, 0, 0] : [(next[0] - pos[0]) * 20, (next[1] - pos[1]) * 20, (next[2] - pos[2]) * 20];
      out.push({ key: `${road.id}:${slot}:${i}`, gate: launch.gate, pos, vel, ageMs: age, scale: clamp01((age + BALL_WARN_MS) / (BALL_WARN_MS * 0.6)) });
    });
  }
  return out;
}

/** Treffer eines Hindernisses; `lift` hebt die Figur zusätzlich an (Kugeln). */
export interface RumpelHit extends ObstacleHit {
  lift?: number;
}

/**
 * Trifft eine rollende Kugel die Figur bei `pos` (Fußpunkt)? Der Stoß geht mit der Kugel und zugleich aus ihrer Bahn heraus,
 * damit niemand den ganzen Hang hinuntergeschoben wird.
 */
export function ballHit(road: BallRoad, ball: LiveBall, pos: Vec3): RumpelHit | null {
  if (ball.ageMs < 0) return null;
  const dx = pos[0] - ball.pos[0];
  const dz = pos[2] - ball.pos[2];
  // Nächster Punkt der Körperachse zur Kugelmitte.
  const y = Math.max(pos[1] + BODY_RADIUS, Math.min(pos[1] + BODY_HEIGHT - BODY_RADIUS, ball.pos[1]));
  const dy = y - ball.pos[1];
  const reach = road.radius + BODY_RADIUS;
  if (dx * dx + dy * dy + dz * dz >= reach * reach) return null;
  const v = Math.hypot(ball.vel[0], ball.vel[2]) || 1;
  const [fx, fz] = [ball.vel[0] / v, ball.vel[2] / v];
  // Seite, auf der die Figur zur Kugelbahn steht; genau in der Mitte entscheidet die Wegmitte.
  const cross = fx * dz - fz * dx;
  const side = Math.abs(cross) > 0.05 ? Math.sign(cross) : pos[2] > 0 ? 1 : -1;
  const dirX = fx * 0.85 - fz * side * 0.53;
  const dirZ = fz * 0.85 + fx * side * 0.53;
  const len = Math.hypot(dirX, dirZ) || 1;
  return { dir: [dirX / len, dirZ / len], strength: BALL_PUSH_STRENGTH, by: ball.key, lift: BALL_LIFT };
}

/** Erster Treffer aller Kugeln einer Bahn; außerhalb der Bahn kostet die Abfrage nichts. */
export function roadHit(road: BallRoad, serverMs: number, pos: Vec3): RumpelHit | null {
  if (pos[0] < road.palisadeX - 1 || pos[0] > road.x1 + TOP_RUN) return null;
  for (const ball of ballsAt(road, serverMs)) {
    const hit = ballHit(road, ball, pos);
    if (hit) return hit;
  }
  return null;
}
