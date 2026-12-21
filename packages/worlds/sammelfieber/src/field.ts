import type { RoundPlan } from '@brett-und-blatt/welt3d/light';
import {
  ICE_FRICTION,
  type SurfaceProps,
  type WorldPlatformSpec,
} from '@brett-und-blatt/physik3d/character';
import { platformPositionAt, rotatingBarAngle, squareWave } from '@brett-und-blatt/physik3d/time';
import {
  createVoxelRng,
  voxelPlatform,
  voxelRock,
  voxelTree,
  type VoxelBlueprint,
  type VoxelBox,
} from '@brett-und-blatt/welt3d/light';

/*
 * Reines Gelände von „Sammelfieber“ (#1690): Insel, Hindernisse, Sammelplätze und Deko entstehen
 * deterministisch aus dem Seed und den Voxel-Generatoren von `welt3d` (keine Zusatz-Assets).
 * Neu (Bewegungskern M0–M6): Eisfläche, Förderbänder, Sprungfeld, Aufwind, Drehbalken, Schiebetor und
 * ein Aussichtsturm mit Leiter sind reine Leveldaten; Lage und Drehung der Anlage hängen vom Seed ab
 * (vier Drehungen, optional gespiegelt), die Anordnung bleibt gleich. Strikt frei von `three`, React und DOM.
 */

export const ARENA_HALF = 17;
export const BASE_RADIUS = 3.2;
export const ROUND_DURATION_MS = 180_000;
export const CARRY_CAP = 4;
export const ITEM_PICK_RADIUS = 1.05;
export const ITEM_RESPAWN_MS = 14_000;
export const ITEM_COUNT = 24;
export const GOLD_VALUE = 3;
export const PLAYER_RADIUS = 0.45;
export const GROUND_Y = 0;
/** Gewinnstufen für 1, 2 und 3 Sterne bei Rundenende (gemeinsamer Vorrat, Wert in Punkten). */
export const STAR_THRESHOLDS = [30, 60, 90] as const;

/** Drehbalken: Breite und Höhe (m); wer höher als `BAR_HEIGHT` springt, fliegt darüber. */
export const BAR_WIDTH = 0.35;
export const BAR_HEIGHT = 0.95;
/** Schiebetor: Höhe (m). */
export const GATE_HEIGHT = 1.2;
/** Stärke (m/s) der Stöße durch Balken und Tor (ohne Schaden, nur Stolpern). */
export const BAR_PUSH = 5.5;
export const GATE_PUSH = 5;
/** Kapselradius der Figuren an Podestwänden (entspricht dem Radius des Bewegungskerns, damit Kantengriff passt). */
export const PODIUM_RADIUS = 0.28;
/** Wie nah (m) an der Wand eine Kante greifbar bzw. Wandkontakt gemeldet wird. */
export const LEDGE_REACH_DIST = 0.62;
export const WALL_CONTACT_DIST = PODIUM_RADIUS + 0.1;

export type FieldItemKind = 'brezel' | 'gold';
/** Wo ein Sammelstück liegt: Wiese, Eis, Band, im Wirkungskreis von Balken/Tor oder oben auf dem Turm. */
export type FieldItemSpot = 'wiese' | 'eis' | 'band' | 'balken' | 'tor' | 'turm';

export interface FieldItem {
  id: string;
  kind: FieldItemKind;
  value: number;
  x: number;
  z: number;
  /** Höhe der Standfläche (Turmspitze); fehlt auf dem Boden. */
  y?: number;
  spot: FieldItemSpot;
}

export interface FieldObstacle {
  id: string;
  kind: 'tree' | 'rock';
  x: number;
  z: number;
  r: number;
  seed: number;
}

export interface FieldDecor {
  id: string;
  x: number;
  z: number;
  seed: number;
}

export interface FieldRect {
  x: number;
  z: number;
  hx: number;
  hz: number;
}

/** Eisfläche: Reibung auf `ICE_FRICTION`. */
export interface FieldIce extends FieldRect {
  id: string;
}

/**
 * Förderband: trägt jede Figur, die darauf steht, mit `[vx, vz]` (m/s). Ein Wechselband kehrt die Richtung im Takt der
 * Spielzeit um (`squareWave`, kein Netzverkehr nötig).
 */
export interface FieldBelt extends FieldRect {
  id: string;
  vx: number;
  vz: number;
  /** Takt (ms) und Versatz des Richtungswechsels; fehlt bei festen Bändern. */
  periodMs?: number;
  offsetMs?: number;
}

/** Sprungfeld (Trampolin): `bounce` ist die Absprunggeschwindigkeit in m/s. */
export interface FieldPad {
  id: string;
  x: number;
  z: number;
  r: number;
  bounce: number;
}

/** Windzone (Aufwind): Beschleunigung `accel` (m/s²) in einem senkrechten Zylinder bis `top`. */
export interface FieldWind {
  id: string;
  x: number;
  z: number;
  r: number;
  top: number;
  accel: readonly [number, number, number];
}

/** Drehbalken um `(x, z)`: Halblänge `half`, Umlaufzeit `periodMs`, `dir` = ±1 (Drehsinn). */
export interface FieldBar {
  id: string;
  x: number;
  z: number;
  half: number;
  periodMs: number;
  offsetMs: number;
  dir: 1 | -1;
}

/** Schiebetor: fährt zwischen zwei Punkten hin und her (nach `platformPositionAt`). */
export interface FieldGate {
  id: string;
  spec: WorldPlatformSpec;
  hx: number;
  hz: number;
}

/** Leiter an einer Podestwand: Zone vor der Wand, `normal` zeigt von der Wand weg. */
export interface FieldLadder extends FieldRect {
  normal: readonly [number, number];
}

/** Podest (Aussichtsturm): begehbare Oberseite in der Höhe `top`, Wände sind fest. */
export interface FieldPodium extends FieldRect {
  id: string;
  top: number;
  ladder: FieldLadder;
}

export interface Field {
  seed: string;
  /** Drehung (Viertelschritte) und Spiegelung der Anlage, aus dem Seed. */
  rot: number;
  mirror: boolean;
  obstacles: readonly FieldObstacle[];
  items: readonly FieldItem[];
  decor: readonly FieldDecor[];
  ice: readonly FieldIce[];
  belts: readonly FieldBelt[];
  pads: readonly FieldPad[];
  winds: readonly FieldWind[];
  bars: readonly FieldBar[];
  gates: readonly FieldGate[];
  podiums: readonly FieldPodium[];
}

const cache = new Map<string, Field>();

const r3 = (n: number): number => {
  const v = Math.round(n * 1000) / 1000;
  return v === 0 ? 0 : v;
};

// ---------------------------------------------------------------------------
// Anlage in Grundlage (Kanonische Lage), danach gedreht/gespiegelt.

interface Frame {
  rot: number;
  mirror: boolean;
}

const point = (f: Frame, x: number, z: number): [number, number] => {
  let px = f.mirror ? -x : x;
  let pz = z;
  for (let i = 0; i < f.rot; i += 1) {
    const nx = -pz;
    pz = px;
    px = nx;
  }
  return [r3(px), r3(pz)];
};
const vec = (f: Frame, x: number, z: number): [number, number] => point(f, x, z);
const rect = (f: Frame, x: number, z: number, hx: number, hz: number): FieldRect => {
  const [px, pz] = point(f, x, z);
  const swap = f.rot % 2 === 1;
  return { x: px, z: pz, hx: swap ? hz : hx, hz: swap ? hx : hz };
};

interface Special {
  kind: FieldItemKind;
  x: number;
  z: number;
  y?: number;
  spot: FieldItemSpot;
}

/** Sammelstücke an den Anlagen (Grundlage); danach füllt der Zufall die Wiese bis `ITEM_COUNT` auf. */
const SPECIAL_ITEMS: readonly Special[] = [
  { kind: 'brezel', x: -11.5, z: 6.3, spot: 'eis' },
  { kind: 'brezel', x: -7.5, z: 6.3, spot: 'eis' },
  { kind: 'brezel', x: -11.5, z: 8.7, spot: 'eis' },
  { kind: 'brezel', x: -7.5, z: 8.7, spot: 'eis' },
  { kind: 'brezel', x: 12.8, z: 0.5, spot: 'band' },
  { kind: 'brezel', x: 10, z: 0.5, spot: 'band' },
  { kind: 'brezel', x: 0.5, z: -11.8, spot: 'band' },
  { kind: 'brezel', x: 0.5, z: -8, spot: 'band' },
  { kind: 'brezel', x: 5, z: 10, spot: 'band' },
  { kind: 'brezel', x: -10.8, z: -0.5, spot: 'balken' },
  { kind: 'brezel', x: -7.2, z: -0.5, spot: 'balken' },
  { kind: 'gold', x: 13, z: -9, spot: 'balken' },
  { kind: 'brezel', x: 15.6, z: 8, spot: 'tor' },
  { kind: 'gold', x: -10.6, z: -9.5, y: 3, spot: 'turm' },
  { kind: 'gold', x: -9.4, z: -9.5, y: 3, spot: 'turm' },
];

const PODIUM_TOP = 3;

function buildAnlage(f: Frame) {
  const ice: FieldIce[] = [{ id: 'eis0', ...rect(f, -9.5, 7.5, 4, 3) }];
  const beltDir = (x: number, z: number): [number, number] => vec(f, x, z);
  const belts: FieldBelt[] = [
    { id: 'band0', ...rect(f, 10, 0.5, 3.5, 1.1), ...asVel(beltDir(-3.2, 0)) },
    { id: 'band1', ...rect(f, 0.5, -10, 1.1, 3.5), ...asVel(beltDir(0, -2.4)) },
    { id: 'band2', ...rect(f, 5, 10, 3.2, 1.1), ...asVel(beltDir(3, 0)), periodMs: 8000, offsetMs: 0 },
  ];
  const [padX, padZ] = point(f, -6.5, -9.5);
  const pads: FieldPad[] = [{ id: 'pilz0', x: padX, z: padZ, r: 1.3, bounce: 12 }];
  const [windX, windZ] = point(f, -13.6, -9.5);
  const winds: FieldWind[] = [{ id: 'wind0', x: windX, z: windZ, r: 1.2, top: 4.8, accel: [0, 33, 0] }];
  const [bax, baz] = point(f, -9, -0.5);
  const [bbx, bbz] = point(f, 11.5, -9);
  const flip = f.mirror ? -1 : 1;
  const bars: FieldBar[] = [
    { id: 'balken0', x: bax, z: baz, half: 3.2, periodMs: 7000, offsetMs: 0, dir: (1 * flip) as 1 | -1 },
    { id: 'balken1', x: bbx, z: bbz, half: 3, periodMs: 5500, offsetMs: 2000, dir: (-1 * flip) as 1 | -1 },
  ];
  const [g0x, g0z] = point(f, 14.8, 3.5);
  const [g1x, g1z] = point(f, 14.8, 12.5);
  const swap = f.rot % 2 === 1;
  const gates: FieldGate[] = [
    {
      id: 'tor0',
      spec: { id: 'tor0', size: [1, GATE_HEIGHT, 2.8], start: [g0x, 0, g0z], end: [g1x, 0, g1z], speed: 2.5, pauseSec: 0.8 },
      hx: swap ? 1.4 : 0.5,
      hz: swap ? 0.5 : 1.4,
    },
  ];
  const tower = rect(f, -10, -9.5, 1.6, 1.6);
  const [lx, lz] = point(f, -10, -7.5);
  const [nx, nz] = vec(f, 0, 1);
  const swapL = f.rot % 2 === 1;
  const podiums: FieldPodium[] = [
    {
      id: 'turm0',
      ...tower,
      top: PODIUM_TOP,
      ladder: { x: lx, z: lz, hx: swapL ? 0.4 : 0.5, hz: swapL ? 0.5 : 0.4, normal: [nx, nz] },
    },
  ];
  return { ice, belts, pads, winds, bars, gates, podiums };
}

function asVel(v: [number, number]): { vx: number; vz: number } {
  return { vx: v[0], vz: v[1] };
}

// ---------------------------------------------------------------------------
// Abstände für die Zufallsverteilung (nichts Zufälliges liegt in einer Anlage).

const rectGap = (x: number, z: number, r: FieldRect): number => Math.hypot(Math.max(Math.abs(x - r.x) - r.hx, 0), Math.max(Math.abs(z - r.z) - r.hz, 0));

function gateRect(g: FieldGate): FieldRect {
  const { start, end } = g.spec;
  return { x: (start[0] + end[0]) / 2, z: (start[2] + end[2]) / 2, hx: Math.abs(start[0] - end[0]) / 2 + g.hx, hz: Math.abs(start[2] - end[2]) / 2 + g.hz };
}

function clearOfAnlage(a: ReturnType<typeof buildAnlage>, x: number, z: number, margin: number): boolean {
  for (const r of a.ice) if (rectGap(x, z, r) < margin) return false;
  for (const r of a.belts) if (rectGap(x, z, r) < margin) return false;
  for (const p of a.pads) if (Math.hypot(x - p.x, z - p.z) < p.r + margin) return false;
  for (const w of a.winds) if (Math.hypot(x - w.x, z - w.z) < w.r + margin) return false;
  for (const b of a.bars) if (Math.hypot(x - b.x, z - b.z) < b.half + margin) return false;
  for (const g of a.gates) if (rectGap(x, z, gateRect(g)) < margin) return false;
  for (const p of a.podiums) {
    if (rectGap(x, z, p) < margin + 0.5) return false;
    if (rectGap(x, z, p.ladder) < margin) return false;
  }
  return true;
}

export function buildField(seed: string): Field {
  const hit = cache.get(seed);
  if (hit) return hit;
  const rng = createVoxelRng(`sammelfieber/${seed}`);
  const limit = ARENA_HALF - 1.4;
  const frame: Frame = { rot: rng.int(0, 3), mirror: rng.int(0, 1) === 1 };
  const anlage = buildAnlage(frame);

  const items: FieldItem[] = SPECIAL_ITEMS.map((s, i) => {
    const [x, z] = point(frame, s.x, s.z);
    return {
      id: `i${i}`,
      kind: s.kind,
      value: s.kind === 'gold' ? GOLD_VALUE : 1,
      x,
      z,
      ...(s.y ? { y: s.y } : {}),
      spot: s.spot,
    };
  });

  const obstacles: FieldObstacle[] = [];
  for (let attempt = 0; attempt < 600 && obstacles.length < 10; attempt += 1) {
    const x = r3(rng.range(-limit, limit));
    const z = r3(rng.range(-limit, limit));
    const kind = obstacles.length % 3 === 2 ? 'rock' : 'tree';
    const r = kind === 'tree' ? 0.7 : 0.95;
    if (Math.hypot(x, z) < BASE_RADIUS + 3.5) continue;
    if (!clearOfAnlage(anlage, x, z, r + 1.2)) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 3)) continue;
    if (items.some((it) => Math.hypot(it.x - x, it.z - z) < r + 1.4)) continue;
    obstacles.push({ id: `o${obstacles.length}`, kind, x, z, r, seed: rng.int(1, 9999) });
  }

  for (let attempt = 0; attempt < 3000 && items.length < ITEM_COUNT; attempt += 1) {
    const x = r3(rng.range(-limit, limit));
    const z = r3(rng.range(-limit, limit));
    if (Math.hypot(x, z) < BASE_RADIUS + 2) continue;
    if (!clearOfAnlage(anlage, x, z, 1.2)) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.4)) continue;
    if (items.some((it) => Math.hypot(it.x - x, it.z - z) < 2.6)) continue;
    const gold = items.length % 6 === 5;
    items.push({ id: `i${items.length}`, kind: gold ? 'gold' : 'brezel', value: gold ? GOLD_VALUE : 1, x, z, spot: 'wiese' });
  }

  const decor: FieldDecor[] = [];
  for (let i = 0; i < 16; i += 1) {
    const x = r3(rng.range(-limit, limit));
    const z = r3(rng.range(-limit, limit));
    if (Math.hypot(x, z) < BASE_RADIUS + 0.8) continue;
    if (!clearOfAnlage(anlage, x, z, 0.3)) continue;
    decor.push({ id: `d${i}`, x, z, seed: rng.int(1, 9999) });
  }

  const field: Field = { seed, rot: frame.rot, mirror: frame.mirror, obstacles, items, decor, ...anlage };
  cache.set(seed, field);
  if (cache.size > 24) cache.delete(cache.keys().next().value as string);
  return field;
}

// ---------------------------------------------------------------------------
// Abfragen für die Simulation (alles reine Funktionen der Zeit und der Lage).

const inRect = (x: number, z: number, r: FieldRect): boolean => Math.abs(x - r.x) <= r.hx && Math.abs(z - r.z) <= r.hz;

/** Bandtempo `[vx, vz]` zur Spielzeit `timeMs` (Wechselband kehrt im Takt um). */
export function beltVelocity(belt: FieldBelt, timeMs: number): [number, number] {
  const sign = belt.periodMs && !squareWave(timeMs, belt.periodMs, belt.offsetMs ?? 0) ? -1 : 1;
  return [belt.vx * sign, belt.vz * sign];
}

/** Oberfläche des Bodens an einer Stelle (Eis, Band, Sprungfeld); `null` = gewöhnliche Wiese. Podeste sind normaler Boden. */
export function surfaceAt(field: Field, x: number, z: number, timeMs: number): SurfaceProps | null {
  for (const p of field.pads) if (Math.hypot(x - p.x, z - p.z) <= p.r) return { bounce: p.bounce };
  for (const b of field.belts) if (inRect(x, z, b)) return { conveyor: beltVelocity(b, timeMs) };
  for (const i of field.ice) if (inRect(x, z, i)) return { friction: ICE_FRICTION };
  return null;
}

/** Summe der Windbeschleunigungen (m/s²) an einer Stelle; `null` ohne Windzone. */
export function windAt(field: Field, x: number, y: number, z: number): [number, number, number] | null {
  let out: [number, number, number] | null = null;
  for (const w of field.winds) {
    if (y < -0.01 || y > w.top || Math.hypot(x - w.x, z - w.z) > w.r) continue;
    out = [(out?.[0] ?? 0) + w.accel[0], (out?.[1] ?? 0) + w.accel[1], (out?.[2] ?? 0) + w.accel[2]];
  }
  return out;
}

/** Höhe der Standfläche an einer Stelle: Podestoberseite oder Boden. */
export function groundHeightAt(field: Field, x: number, z: number): number {
  for (const p of field.podiums) if (inRect(x, z, p)) return p.top;
  return GROUND_Y;
}

/** Schiebt einen Punkt (Fußpunkt, Höhe `y`) aus Podestwänden heraus, solange die Füße unter der Oberseite sind. */
export function resolvePodiums(field: Field, x: number, y: number, z: number, radius = PODIUM_RADIUS): [number, number] {
  let px = x;
  let pz = z;
  for (const p of field.podiums) {
    if (y >= p.top - 0.02) continue;
    const hx = p.hx + radius;
    const hz = p.hz + radius;
    const dx = px - p.x;
    const dz = pz - p.z;
    if (Math.abs(dx) >= hx || Math.abs(dz) >= hz) continue;
    // kleinste Eindringtiefe bestimmt die Austrittsseite
    const outX = hx - Math.abs(dx);
    const outZ = hz - Math.abs(dz);
    if (outX < outZ) px = p.x + (dx >= 0 ? hx : -hx);
    else pz = p.z + (dz >= 0 ? hz : -hz);
  }
  return [px, pz];
}

/** Leiter-Zone an dieser Stelle (Füße im Bereich bis 0,5 m über der Oberkante), sonst `null`. */
export function ladderAt(field: Field, x: number, y: number, z: number): { normal: [number, number, number] } | null {
  for (const p of field.podiums) {
    const l = p.ladder;
    if (inRect(x, z, l) && y >= -0.01 && y <= p.top + 0.5) return { normal: [l.normal[0], 0, l.normal[1]] };
  }
  return null;
}

interface Face {
  normal: [number, number];
  /** Abstand der Figurenachse zur Wandebene (> 0 = davor) und Seitenabstand zur Wandmitte. */
  dist: number;
  inSpan: boolean;
}

function facesOf(p: FieldPodium, x: number, z: number): Face[] {
  const dx = x - p.x;
  const dz = z - p.z;
  return [
    { normal: [1, 0], dist: dx - p.hx, inSpan: Math.abs(dz) <= p.hz + 0.05 },
    { normal: [-1, 0], dist: -dx - p.hx, inSpan: Math.abs(dz) <= p.hz + 0.05 },
    { normal: [0, 1], dist: dz - p.hz, inSpan: Math.abs(dx) <= p.hx + 0.05 },
    { normal: [0, -1], dist: -dz - p.hz, inSpan: Math.abs(dx) <= p.hx + 0.05 },
  ];
}

/** Die nächste Podestwand in Reichweite (Füße unter der Oberkante); `null`, wenn keine nah ist. */
function nearestFace(field: Field, x: number, y: number, z: number, maxDist: number): { p: FieldPodium; face: Face } | null {
  let best: { p: FieldPodium; face: Face } | null = null;
  for (const p of field.podiums) {
    if (y >= p.top - 0.02) continue;
    for (const face of facesOf(p, x, z)) {
      if (!face.inSpan || face.dist < -0.05 || face.dist > maxDist) continue;
      if (!best || face.dist < best.face.dist) best = { p, face };
    }
  }
  return best;
}

/** Wandkontakt (für Rutschen und Wandsprung) an einer Podestwand; nur in der Luft sinnvoll. */
export function wallNormalAt(field: Field, x: number, y: number, z: number): [number, number, number] | null {
  const hit = nearestFace(field, x, y, z, WALL_CONTACT_DIST);
  return hit ? [hit.face.normal[0], 0, hit.face.normal[1]] : null;
}

/** Greifbare Kante: Podestwand in Reichweite mit begehbarer Oberseite. */
export function ledgeAt(field: Field, x: number, y: number, z: number): { normal: [number, number, number]; top: number; dist: number } | null {
  const hit = nearestFace(field, x, y, z, LEDGE_REACH_DIST);
  if (!hit) return null;
  return { normal: [hit.face.normal[0], 0, hit.face.normal[1]], top: hit.p.top, dist: Math.max(0.01, hit.face.dist) };
}

/** Lage des Schiebetors zur Spielzeit (Mittelpunkt auf dem Boden). */
export function gatePosition(gate: FieldGate, timeMs: number): [number, number] {
  const p = platformPositionAt(gate.spec, timeMs);
  return [p[0], p[2]];
}

/** Winkel (rad) eines Drehbalkens zur Spielzeit. */
export function barAngle(bar: FieldBar, timeMs: number): number {
  return bar.dir * rotatingBarAngle(timeMs, bar.periodMs, bar.offsetMs);
}

/** Wirft eine Figur zurück, wenn sie einen Drehbalken oder das Schiebetor berührt: Stoßrichtung und Stärke, sonst `null`. */
export function hazardPush(
  field: Field,
  x: number,
  y: number,
  z: number,
  timeMs: number,
): { dir: [number, number]; strength: number; source: string } | null {
  if (y < BAR_HEIGHT) {
    for (const bar of field.bars) {
      const a = barAngle(bar, timeMs);
      const c = Math.cos(a);
      const s = Math.sin(a);
      const rx = x - bar.x;
      const rz = z - bar.z;
      const along = Math.max(-bar.half, Math.min(bar.half, rx * c + rz * s));
      if (Math.hypot(rx - c * along, rz - s * along) > BAR_WIDTH / 2 + PLAYER_RADIUS) continue;
      // Bahngeschwindigkeit des Balkenpunkts: wirft die Figur in Drehrichtung weiter.
      const omega = (bar.dir * Math.PI * 2) / bar.periodMs;
      let vx = -rz * omega;
      let vz = rx * omega;
      let len = Math.hypot(vx, vz);
      if (len < 1e-6) {
        vx = -s * bar.dir;
        vz = c * bar.dir;
        len = 1;
      }
      return { dir: [r3(vx / len), r3(vz / len)], strength: BAR_PUSH, source: bar.id };
    }
  }
  if (y < GATE_HEIGHT) {
    for (const gate of field.gates) {
      const [gx, gz] = gatePosition(gate, timeMs);
      if (Math.abs(x - gx) > gate.hx + PLAYER_RADIUS || Math.abs(z - gz) > gate.hz + PLAYER_RADIUS) continue;
      let dx = x - gx;
      let dz = z - gz;
      let len = Math.hypot(dx, dz);
      if (len < 1e-6) {
        dx = 1;
        dz = 0;
        len = 1;
      }
      return { dir: [r3(dx / len), r3(dz / len)], strength: GATE_PUSH, source: gate.id };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Voxel-Geometrie

/** Schiebt alle Boxen eines Blaupausen-Objekts an eine Stelle auf der Insel. */
function placed(blueprint: VoxelBlueprint, x: number, y: number, z: number): VoxelBox[] {
  return blueprint.boxes.map((b) => ({ ...b, at: [b.at[0] + x, b.at[1] + y, b.at[2] + z] as const }));
}

/** Boden der Insel: vier Wiesenplatten, die Oberseite liegt auf `GROUND_Y`. */
export function buildGroundBoxes(): VoxelBox[] {
  const half = ARENA_HALF + 1;
  const w = half;
  const boxes: VoxelBox[] = [];
  const height = 0.8;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const plate = voxelPlatform({ id: `sf-boden-${sx}${sz}`, width: w, depth: w, height, theme: 'wiese', origin: 'bottom' });
      boxes.push(...placed(plate, (sx * w) / 2, GROUND_Y - height, (sz * w) / 2));
    }
  }
  return boxes;
}

/** Bäume und Felsen als zusammengeführte Boxen (Hindernisse mit Kollisionskreis). */
export function buildObstacleBoxes(field: Field): VoxelBox[] {
  const boxes: VoxelBox[] = [];
  for (const o of field.obstacles) {
    const blueprint =
      o.kind === 'tree'
        ? voxelTree({ seed: o.seed, id: `sf-baum-${o.id}`, height: 3 })
        : voxelRock({ seed: o.seed, id: `sf-fels-${o.id}`, size: 1.5 });
    boxes.push(...placed(blueprint, o.x, GROUND_Y, o.z));
  }
  return boxes;
}

const slab = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string): VoxelBox => ({
  at: [x, y, z],
  size: [sx, sy, sz],
  color,
  outline: false,
});

/** Feste Teile der Anlagen: Eis, Bandplatten, Sprungfeld, Windring, Balkenpfosten, Torschiene, Turm samt Leiter. */
export function buildMechanicBoxes(field: Field): VoxelBox[] {
  const boxes: VoxelBox[] = [];
  for (const i of field.ice) {
    boxes.push(slab(i.x, 0.03, i.z, i.hx * 2, 0.06, i.hz * 2, '#bfe9ff'));
    boxes.push(slab(i.x, 0.065, i.z, i.hx * 2 - 0.8, 0.02, i.hz * 2 - 0.8, '#e4f6ff'));
  }
  for (const b of field.belts) {
    boxes.push(slab(b.x, 0.04, b.z, b.hx * 2, 0.08, b.hz * 2, '#4b505a'));
    const alongX = b.hx >= b.hz;
    const edge = (sign: number): VoxelBox =>
      alongX
        ? slab(b.x, 0.1, b.z + sign * (b.hz - 0.06), b.hx * 2, 0.14, 0.12, '#e9b92f')
        : slab(b.x + sign * (b.hx - 0.06), 0.1, b.z, 0.12, 0.14, b.hz * 2, '#e9b92f');
    boxes.push(edge(1), edge(-1));
  }
  for (const p of field.pads) {
    boxes.push(slab(p.x, 0.05, p.z, p.r * 2, 0.1, p.r * 2, '#d8433a'));
    boxes.push(slab(p.x, 0.07, p.z, p.r * 1.4, 0.1, p.r * 1.4, '#fbf5e6'));
    boxes.push(slab(p.x, 0.09, p.z, p.r * 0.7, 0.1, p.r * 0.7, '#d8433a'));
  }
  for (const w of field.winds) {
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      boxes.push(slab(w.x + Math.cos(a) * w.r, 0.1, w.z + Math.sin(a) * w.r, 0.22, 0.2, 0.22, k % 2 === 0 ? '#cfeeff' : '#ffffff'));
    }
  }
  for (const bar of field.bars) {
    boxes.push(slab(bar.x, 0.45, bar.z, 0.5, 0.9, 0.5, '#7b5130'));
  }
  for (const g of field.gates) {
    const { start, end } = g.spec;
    const w = Math.abs(start[0] - end[0]) + g.hx * 2;
    const d = Math.abs(start[2] - end[2]) + g.hz * 2;
    boxes.push(slab((start[0] + end[0]) / 2, 0.02, (start[2] + end[2]) / 2, w, 0.04, d, '#9a8f7a'));
  }
  for (const p of field.podiums) {
    boxes.push(slab(p.x, (p.top - 0.1) / 2, p.z, p.hx * 2, p.top - 0.1, p.hz * 2, '#c9a66b'));
    boxes.push(slab(p.x, p.top - 0.05, p.z, p.hx * 2, 0.1, p.hz * 2, '#8a6a3a'));
    // Fahne auf der Ecke
    boxes.push(slab(p.x + p.hx - 0.2, p.top + 0.5, p.z + p.hz - 0.2, 0.07, 1, 0.07, '#6d4c2f'));
    boxes.push(slab(p.x + p.hx - 0.2 - 0.25, p.top + 0.85, p.z + p.hz - 0.2, 0.5, 0.3, 0.04, '#d2562f'));
    // Leiter an der Wand: zwei Holme, Sprossen alle 0,4 m
    const l = p.ladder;
    const [nx, nz] = l.normal;
    const faceX = nz === 0 ? p.x + nx * p.hx : l.x;
    const faceZ = nx === 0 ? p.z + nz * p.hz : l.z;
    const across = nx === 0 ? [1, 0] : [0, 1];
    for (const s of [-1, 1]) {
      boxes.push(slab(faceX + nx * 0.06 + across[0]! * s * 0.4, p.top / 2 + 0.2, faceZ + nz * 0.06 + across[1]! * s * 0.4, 0.08, p.top + 0.4, 0.08, '#7b5130'));
    }
    for (let k = 0; k * 0.4 < p.top + 0.2; k += 1) {
      boxes.push({
        at: [faceX + nx * 0.06, 0.25 + k * 0.4, faceZ + nz * 0.06],
        size: nx === 0 ? [0.8, 0.07, 0.08] : [0.08, 0.07, 0.8],
        color: '#b98a52',
        outline: false,
      });
    }
  }
  return boxes;
}

/** Korb-Rand und Wiesendeko (ohne Kollision). */
export function buildDecorBoxes(field: Field): VoxelBox[] {
  const boxes: VoxelBox[] = [];
  for (const d of field.decor) {
    boxes.push({
      at: [d.x, GROUND_Y + 0.12, d.z],
      size: [0.14, 0.24, 0.14],
      color: d.seed % 2 === 0 ? '#e8c4d8' : '#fff1a8',
      outline: false,
    });
  }
  const ring = 12;
  for (let i = 0; i < ring; i += 1) {
    const a = (i / ring) * Math.PI * 2;
    boxes.push({
      at: [Math.cos(a) * BASE_RADIUS, GROUND_Y + 0.14, Math.sin(a) * BASE_RADIUS],
      size: [0.5, 0.28, 0.5],
      color: i % 2 === 0 ? '#c98644' : '#a4682f',
      outline: false,
    });
  }
  return boxes;
}

/** Schiebt einen Punkt aus Hindernissen heraus und hält ihn auf der Insel (Podeste behandelt `resolvePodiums`). */
export function resolveObstacles(field: Field, x: number, z: number): [number, number] {
  let px = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, x));
  let pz = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, z));
  for (const o of field.obstacles) {
    const dx = px - o.x;
    const dz = pz - o.z;
    const min = o.r + PLAYER_RADIUS;
    const d = Math.hypot(dx, dz);
    if (d < min) {
      if (d < 1e-6) {
        px = o.x + min;
      } else {
        px = o.x + (dx / d) * min;
        pz = o.z + (dz / d) * min;
      }
    }
  }
  return [px, pz];
}

/** Rundenplan im Runden-Rahmen (A1 #2108): eine Etappe „sammeln“; Sammelfieber zählt schon heute eine Teamsumme (`teamScore`). Die Welt rechnet ihre Uhr selbst (feste Dauer), der Plan beschreibt sie für Banner, Ergebnisanzeige und Folgespiele. */
export const SAMMEL_ROUND_PLAN: RoundPlan = {
  stages: [{ id: 'sammeln', label: 'Sammelfieber', countdownMs: 0, runMs: ROUND_DURATION_MS, resultsMs: 0 }],
};
