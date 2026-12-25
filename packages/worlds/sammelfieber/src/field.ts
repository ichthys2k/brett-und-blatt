import type { RoundPlan } from '@brett-und-blatt/welt3d/light';
import { ICE_FRICTION, type SurfaceProps, type WorldPlatformSpec } from '@brett-und-blatt/physik3d/character';
import { platformPositionAt, rotatingBarAngle, squareWave } from '@brett-und-blatt/physik3d/time';
import { createVoxelRng, type VoxelBox } from '@brett-und-blatt/welt3d/light';
import { ISLANDS, type IslandId, type IslandSpec } from './islands';

/*
 * Reines Gelände von „Sammelfieber“ (#1690): drei Inseln mit Hügeln, Bach, Brücken und Anlagen (Eis, Förderbänder,
 * Sprungfelder, Aufwind, Drehbalken, Schiebetore, Türme mit Leiter) als Daten aus `islands.ts`. Jede Insel ist
 * punktsymmetrisch (halbe Drehung um die Mitte), damit zwei Teams dieselben Wege haben; Lage und Drehung der Anlage
 * hängen vom Seed ab. Strikt frei von `three`, React und DOM.
 */

/** Halbe Kantenlänge der Karte; begehbar ist der Kreis `WALK_RADIUS`, dahinter fällt der Strand ins Meer. */
export const ARENA_HALF = 25;
export const WALK_RADIUS = 24.4;
export const BASE_RADIUS = 3.2;
export const ROUND_DURATION_MS = 180_000;
export const CARRY_CAP = 4;
export const ITEM_PICK_RADIUS = 1.05;
/** Menschen ziehen Mutscheln aus etwas größerer Entfernung an (Magnet). */
export const MAGNET_RADIUS = 1.7;
export const ITEM_RESPAWN_MS = 14_000;
/** Sammelstücke, die von Anfang an liegen und nachwachsen. */
export const ITEM_COUNT = 40;
/** Je Mutschelregen fallen so viele Stücke zusätzlich; sie wachsen nicht nach. */
export const RAIN_COUNT = 12;
/** Beginn der beiden Mutschelregen (Spielzeit in ms). */
export const RAIN_STARTS = [45_000, 122_000] as const;
/** In diesem Abstand (ms) fällt ein Stück nach dem anderen. */
export const RAIN_GAP_MS = 550;
export const ITEM_TOTAL = ITEM_COUNT + RAIN_COUNT * RAIN_STARTS.length;
/** Wartezeit „kommt nicht wieder“ (reines JSON, deshalb keine Unendlichkeit). */
export const NEVER_MS = 9_000_000;
export const GOLD_VALUE = 3;
export const PLAYER_RADIUS = 0.45;
export const GROUND_Y = 0;
/** Wasserspiegel von Meer und Bach. */
export const WATER_Y = -0.35;
/** Höchste Stufe (m), die eine Figur ohne Sprung nimmt. */
export const STEP_MAX = 0.5;
/** Gewinnstufen für 1, 2 und 3 Sterne bei einem Menschen; `starThresholds` rechnet sie auf mehr Leute hoch. */
export const STAR_THRESHOLDS = [60, 120, 200] as const;

/** Riesen-Teigkugel: Radius (m), Wert beim Abliefern, Ruhezeit bis zur nächsten. */
export const BALL_RADIUS = 0.95;
export const BALL_VALUE = 12;
export const BALL_RESPAWN_MS = 25_000;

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
/** Wo ein Sammelstück liegt: Wiese, Hügel, Bach, Eis, Band, im Wirkungskreis von Balken/Tor, oben auf dem Turm oder aus dem Regen. */
export type FieldItemSpot = 'wiese' | 'huegel' | 'bach' | 'eis' | 'band' | 'balken' | 'tor' | 'turm' | 'regen';

export interface FieldItem {
  id: string;
  kind: FieldItemKind;
  value: number;
  x: number;
  z: number;
  /** Höhe der Standfläche; fehlt auf ebenem Boden (0). */
  y?: number;
  spot: FieldItemSpot;
  /** Nur im Mutschelregen: Spielzeit (ms), zu der das Stück gelandet ist. */
  fallsAtMs?: number;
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

/** Hügel: bis `flat` eben auf Höhe `h`, läuft bis `r` weich aus. */
export interface FieldHill {
  x: number;
  z: number;
  r: number;
  flat: number;
  h: number;
}

/** Brücke über den Bach; die längere Seite ist die Laufrichtung. */
export interface FieldBridge extends FieldRect {
  id: string;
}

export interface Field {
  seed: string;
  island: IslandId;
  hills: readonly FieldHill[];
  /** Bach quer über die Insel (nur manche Inseln). */
  stream: boolean;
  bridges: readonly FieldBridge[];
  /** Körbe der beiden Teams. */
  bases: readonly (readonly [number, number])[];
  /** Liegeplätze der Riesen-Teigkugeln. */
  balls: readonly (readonly [number, number])[];
  /** Mitte der beiden Mutschelregen. */
  rains: readonly (readonly [number, number])[];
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

/** Weltpunkt zurück in die Grundlage (Umkehrung von `point`). */
function unpoint(f: Frame, x: number, z: number): [number, number] {
  let px = x;
  let pz = z;
  for (let i = 0; i < f.rot; i += 1) {
    const nx = pz;
    pz = -px;
    px = nx;
  }
  return [f.mirror ? -px : px, pz];
}

/** Baut beide Hälften der Anlage: Die Liste beschreibt eine Hälfte, die andere ist um 180° gedreht. */
function buildAnlage(f: Frame, spec: IslandSpec) {
  const ice: FieldIce[] = [];
  const belts: FieldBelt[] = [];
  const pads: FieldPad[] = [];
  const winds: FieldWind[] = [];
  const bars: FieldBar[] = [];
  const gates: FieldGate[] = [];
  const podiums: FieldPodium[] = [];
  const hills: FieldHill[] = [];
  const bridges: FieldBridge[] = [];
  const flip = f.mirror ? -1 : 1;
  const swap = f.rot % 2 === 1;
  for (const s of [1, -1] as const) {
    const k = s === 1 ? 0 : 1;
    for (const h of spec.hills) {
      const [x, z] = point(f, h.x * s, h.z * s);
      hills.push({ x, z, r: h.r, flat: h.flat, h: h.h });
    }
    for (const [n, i] of (spec.ice ?? []).entries()) ice.push({ id: `eis${n * 2 + k}`, ...rect(f, i.x * s, i.z * s, i.hx, i.hz) });
    for (const [n, b] of (spec.belts ?? []).entries()) {
      const [vx, vz] = vec(f, b.vx * s, b.vz * s);
      belts.push({ id: `band${n * 2 + k}`, ...rect(f, b.x * s, b.z * s, b.hx, b.hz), vx, vz, ...(b.periodMs ? { periodMs: b.periodMs, offsetMs: 0 } : {}) });
    }
    for (const [n, p] of (spec.pads ?? []).entries()) {
      const [x, z] = point(f, p.x * s, p.z * s);
      pads.push({ id: `pilz${n * 2 + k}`, x, z, r: p.r ?? 1.3, bounce: p.bounce });
    }
    for (const [n, w] of (spec.winds ?? []).entries()) {
      const [x, z] = point(f, w.x * s, w.z * s);
      winds.push({ id: `wind${n * 2 + k}`, x, z, r: 1.2, top: 4.8, accel: [0, 33, 0] });
    }
    for (const [n, b] of (spec.bars ?? []).entries()) {
      const [x, z] = point(f, b.x * s, b.z * s);
      bars.push({ id: `balken${n * 2 + k}`, x, z, half: b.half, periodMs: b.periodMs, offsetMs: 0, dir: flip as 1 | -1 });
    }
    for (const [n, g] of (spec.gates ?? []).entries()) {
      const [ax, az] = point(f, g.x * s, g.z0 * s);
      const [bx, bz] = point(f, g.x * s, g.z1 * s);
      const id = `tor${n * 2 + k}`;
      gates.push({ id, spec: { id, size: [1, GATE_HEIGHT, 2.8], start: [ax, 0, az], end: [bx, 0, bz], speed: 2.5, pauseSec: 0.8 }, hx: swap ? 1.4 : 0.5, hz: swap ? 0.5 : 1.4 });
    }
    for (const [n, t] of (spec.towers ?? []).entries()) {
      const [lx, lz] = point(f, t.x * s, (t.z + 2) * s);
      const [nx, nz] = vec(f, 0, s);
      podiums.push({
        id: `turm${n * 2 + k}`,
        ...rect(f, t.x * s, t.z * s, 1.6, 1.6),
        top: PODIUM_TOP,
        ladder: { x: lx, z: lz, hx: swap ? 0.4 : 0.5, hz: swap ? 0.5 : 0.4, normal: [nx, nz] },
      });
    }
    for (const [n, b] of (spec.bridges ?? []).entries()) bridges.push({ id: `bruecke${n * 2 + k}`, ...rect(f, b.x * s, b.z * s, b.hx, b.hz) });
  }
  return { ice, belts, pads, winds, bars, gates, podiums, hills, bridges };
}

const PODIUM_TOP = 3;

// ---------------------------------------------------------------------------
// Höhenfeld

const smooth = (t: number): number => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

/** Mittellinie des Bachs in der Grundlage: `x` zu `z`. */
const streamX = (z: number): number => 3 * Math.sin(z / 8);

/** Stelle in der Grundlage der Insel (ohne Drehung und Spiegelung): Der Karrenweg läuft dort längs der x-Achse. */
export const canonical = (field: Pick<Field, 'rot' | 'mirror'>, x: number, z: number): [number, number] => unpoint(field, x, z);

/** Liegt die Stelle im Bachbett oder an seiner Böschung? Grobe, billige Probe für die Bodenkarte. */
export function nearStream(f: Pick<Field, 'rot' | 'mirror' | 'stream'>, x: number, z: number): boolean {
  if (!f.stream) return false;
  const [cx, cz] = unpoint(f, x, z);
  return Math.abs(cx - streamX(cz)) < 2.4;
}

/** Wie tief der Bach an einer Stelle eingeschnitten ist (0 bis 1); unter dem Marktplatz läuft er verdeckt. */
function streamCut(f: Pick<Field, 'rot' | 'mirror'>, x: number, z: number): number {
  const [cx, cz] = unpoint(f, x, z);
  const off = Math.abs(cx - streamX(cz));
  if (off > 2.2) return 0;
  return smooth((2.2 - off) / 1.4) * smooth((Math.abs(cz) - 4.8) / 1.4);
}

/** Höhe des gewachsenen Bodens (ohne Brücken und Türme). */
export function terrainHeight(field: Pick<Field, 'rot' | 'mirror' | 'hills' | 'stream'>, x: number, z: number): number {
  let y = 0;
  for (const h of field.hills) {
    const d = Math.hypot(x - h.x, z - h.z);
    if (d < h.r) y = Math.max(y, h.h * smooth((h.r - d) / (h.r - h.flat)));
  }
  if (field.stream) {
    const cut = streamCut(field, x, z);
    if (cut > 0) y = y * (1 - cut) - 0.9 * cut;
  }
  const d = Math.hypot(x, z);
  if (d > 23.6) y -= (d - 23.6) * (d - 23.6) * 0.3;
  return y;
}

/** Laufhöhe einer Brücke: leicht gewölbt, an beiden Enden fast bündig mit dem Ufer. */
export function bridgeHeight(b: FieldBridge, x: number, z: number): number {
  const u = b.hx >= b.hz ? (x - b.x) / b.hx : (z - b.z) / b.hz;
  return 0.12 + 0.45 * (1 - u * u);
}

// ---------------------------------------------------------------------------
// Abstände für die Zufallsverteilung (nichts Zufälliges liegt in einer Anlage).

const rectGap = (x: number, z: number, r: FieldRect): number => Math.hypot(Math.max(Math.abs(x - r.x) - r.hx, 0), Math.max(Math.abs(z - r.z) - r.hz, 0));

function gateRect(g: FieldGate): FieldRect {
  const { start, end } = g.spec;
  return { x: (start[0] + end[0]) / 2, z: (start[2] + end[2]) / 2, hx: Math.abs(start[0] - end[0]) / 2 + g.hx, hz: Math.abs(start[2] - end[2]) / 2 + g.hz };
}

/** Hält eine Stelle `margin` Abstand zu allen Anlagen? */
export function clearOfAnlage(a: Pick<Field, 'ice' | 'belts' | 'pads' | 'winds' | 'bars' | 'gates' | 'podiums' | 'bridges'>, x: number, z: number, margin: number): boolean {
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
  for (const b of a.bridges) if (rectGap(x, z, b) < margin) return false;
  return true;
}

export function buildField(seed: string, island: IslandId = 'bach'): Field {
  const key = `${island}/${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const spec = ISLANDS[island];
  const rng = createVoxelRng(`sammelfieber/${key}`);
  const limit = WALK_RADIUS - 1.6;
  const frame: Frame = { rot: rng.int(0, 3), mirror: rng.int(0, 1) === 1 };
  const anlage = buildAnlage(frame, spec);
  const ground = { rot: frame.rot, mirror: frame.mirror, stream: Boolean(spec.stream), hills: anlage.hills };
  const at = (list: readonly (readonly [number, number])[]) => list.flatMap(([x, z]) => [point(frame, x, z), point(frame, -x, -z)]);
  const bases = at([[-14, 0]]);
  const balls = at([spec.ball]);
  const rains = at([spec.rain]);
  const inStream = (x: number, z: number) => ground.stream && streamCut(ground, x, z) > 0;
  /** Freie Stelle: nicht an Marktplatz, Körben, Karrenweg, Anlagen, Kugelplätzen oder Bach. */
  const free = (x: number, z: number, margin: number): boolean => {
    if (Math.hypot(x, z) > limit || Math.hypot(x, z) < BASE_RADIUS + 2) return false;
    if (Math.abs(unpoint(frame, x, z)[1]) < 1.6 + margin) return false;
    if (bases.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < BASE_RADIUS + margin)) return false;
    if (balls.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 1.4 + margin)) return false;
    return !inStream(x, z) && clearOfAnlage(anlage, x, z, margin);
  };

  // Kleine Buckel lockern die Wiese auf (beide Hälften gleich).
  for (let attempt = 0, n = 0; attempt < 300 && n < 5; attempt += 1) {
    const x = r3(rng.range(-limit, limit));
    const z = r3(rng.range(-limit, limit));
    const r = r3(rng.range(2.4, 3.6));
    if (Math.hypot(x, z) < 7 || !free(x, z, r) || anlage.hills.some((h) => Math.hypot(h.x - x, h.z - z) < h.flat + r + 1.5)) continue;
    if (Math.hypot(x, z) < r) continue;
    const h = r3(rng.range(0.5, 0.9));
    anlage.hills.push({ x, z, r, flat: 0, h }, { x: r3(-x), z: r3(-z), r, flat: 0, h });
    n += 1;
  }

  const top = (x: number, z: number): number => {
    for (const p of anlage.podiums) if (inRect(x, z, p)) return p.top;
    for (const b of anlage.bridges) if (inRect(x, z, b)) return r3(bridgeHeight(b, x, z));
    return r3(terrainHeight(ground, x, z));
  };
  const items: FieldItem[] = [];
  const put = (kind: FieldItemKind, x: number, z: number, spot: FieldItemSpot, fallsAtMs?: number): void => {
    const y = top(x, z);
    items.push({ id: `i${items.length}`, kind, value: kind === 'gold' ? GOLD_VALUE : 1, x, z, ...(y !== 0 ? { y } : {}), spot, ...(fallsAtMs !== undefined ? { fallsAtMs } : {}) });
  };
  for (const s of spec.items) for (const [x, z] of at([[s.x, s.z]])) put(s.gold ? 'gold' : 'brezel', x, z, s.spot);

  const obstacles: FieldObstacle[] = [];
  for (let attempt = 0; attempt < 900 && obstacles.length < 18; attempt += 1) {
    const x = r3(rng.range(-limit, limit));
    const z = r3(rng.range(-limit, limit));
    const kind = obstacles.length % 6 === 4 ? 'rock' : 'tree';
    const r = kind === 'tree' ? 0.55 : 0.95;
    if (!free(x, z, r + 1.2)) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 2.4)) continue;
    if (items.some((it) => Math.hypot(it.x - x, it.z - z) < r + 1.4)) continue;
    if (Math.hypot(2 * x, 2 * z) < 4) continue;
    const look = rng.int(1, 9999);
    obstacles.push({ id: `o${obstacles.length}`, kind, x, z, r, seed: look }, { id: `o${obstacles.length + 1}`, kind, x: r3(-x), z: r3(-z), r, seed: look });
  }

  for (let attempt = 0; attempt < 5000 && items.length < ITEM_COUNT; attempt += 1) {
    const x = r3(rng.range(-limit, limit));
    const z = r3(rng.range(-limit, limit));
    if (!free(x, z, 0.9)) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.4)) continue;
    if (items.some((it) => Math.hypot(it.x - x, it.z - z) < (attempt < 3000 ? 2.6 : 1.4))) continue;
    for (const [px, pz] of [[x, z], [r3(-x), r3(-z)]] as const) put('brezel', px, pz, top(px, pz) > 0.4 ? 'huegel' : 'wiese');
  }
  for (const [n, start] of RAIN_STARTS.entries()) {
    const [cx, cz] = rains[n]!;
    let landed = 0;
    for (let attempt = 0; attempt < 400 && landed < RAIN_COUNT; attempt += 1) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(0.6, 5);
      const x = r3(cx + Math.cos(a) * d);
      const z = r3(cz + Math.sin(a) * d);
      if (attempt < 300 && (Math.hypot(x, z) < BASE_RADIUS + 0.5 || Math.hypot(x, z) > limit)) continue;
      if (anlage.podiums.some((p) => rectGap(x, z, p) < 0.8) || obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.8)) continue;
      if (attempt < 300 && items.some((it) => Math.hypot(it.x - x, it.z - z) < 1)) continue;
      put(landed % 4 === 3 ? 'gold' : 'brezel', x, z, 'regen', start + landed * RAIN_GAP_MS);
      landed += 1;
    }
  }

  const decor: FieldDecor[] = [];
  for (let i = 0; i < 260 && decor.length < 90; i += 1) {
    const x = r3(rng.range(-limit, limit));
    const z = r3(rng.range(-limit, limit));
    if (!free(x, z, 0.3)) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.4)) continue;
    decor.push({ id: `d${i}`, x, z, seed: rng.int(1, 9999) });
  }

  const field: Field = { seed, island, ...frame, stream: ground.stream, bases, balls, rains, obstacles, items, decor, ...anlage };
  cache.set(key, field);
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

/** Steht eine Figur (Füße auf `y`) im Wasser? Dann watet sie langsamer. */
export const inWater = (y: number): boolean => y < WATER_Y - 0.1;

/** Strömung des Bachs `[vx, vz]` (m/s): von der Mitte der Insel zum Meer; `null` außerhalb. */
export function currentAt(field: Field, x: number, y: number, z: number): [number, number] | null {
  if (!field.stream || !inWater(y) || streamCut(field, x, z) < 0.3) return null;
  const cz = unpoint(field, x, z)[1];
  const s = cz < 0 ? -1 : 1;
  const slope = (3 / 8) * Math.cos(cz / 8);
  const len = Math.hypot(slope, 1);
  return vec(field, (s * slope * 1.1) / len, (s * 1.1) / len);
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

export const onBridge = (field: Field, x: number, z: number): boolean => field.bridges.some((b) => inRect(x, z, b));

/**
 * Höhe der Standfläche an einer Stelle: Podestoberseite, Brücke oder Boden. Mit `y` (Höhe der Füße) zählt eine Brücke nur,
 * wenn die Figur nicht unter ihr steht.
 */
export function groundHeightAt(field: Field, x: number, z: number, y = Infinity): number {
  for (const p of field.podiums) if (inRect(x, z, p)) return p.top;
  for (const b of field.bridges) {
    if (!inRect(x, z, b)) continue;
    const deck = bridgeHeight(b, x, z);
    if (y > deck - STEP_MAX) return r3(deck);
  }
  return r3(terrainHeight(field, x, z));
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
  radius = PLAYER_RADIUS,
): { dir: [number, number]; strength: number; source: string } | null {
  if (y < BAR_HEIGHT) {
    for (const bar of field.bars) {
      const a = barAngle(bar, timeMs);
      const c = Math.cos(a);
      const s = Math.sin(a);
      const rx = x - bar.x;
      const rz = z - bar.z;
      const along = Math.max(-bar.half, Math.min(bar.half, rx * c + rz * s));
      if (Math.hypot(rx - c * along, rz - s * along) > BAR_WIDTH / 2 + radius) continue;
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
      if (Math.abs(x - gx) > gate.hx + radius || Math.abs(z - gz) > gate.hz + radius) continue;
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

const slab = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string): VoxelBox => ({
  at: [x, y, z],
  size: [sx, sy, sz],
  color,
  outline: false,
});

/** Feste Teile der Anlagen: Eis, Bandplatten, Windring, Balkenpfosten, Torschiene, Brücken, Turm samt Leiter. */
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
  for (const b of field.bridges) {
    // Bohlen quer zur Laufrichtung, dazu zwei Geländer
    const alongX = b.hx >= b.hz;
    const half = alongX ? b.hx : b.hz;
    const wide = alongX ? b.hz : b.hx;
    const n = 12;
    for (let k = 0; k < n; k += 1) {
      const u = -half + ((k + 0.5) / n) * half * 2;
      const x = alongX ? b.x + u : b.x;
      const z = alongX ? b.z : b.z + u;
      const y = bridgeHeight(b, x, z);
      const step = (half * 2) / n - 0.04;
      boxes.push(slab(x, y - 0.07, z, alongX ? step : wide * 2, 0.14, alongX ? wide * 2 : step, k % 2 ? '#b98a52' : '#a97a45'));
      if (k % 3 === 1) {
        for (const s of [-1, 1]) boxes.push(slab(alongX ? x : b.x + s * wide, y + 0.32, alongX ? b.z + s * wide : z, 0.12, 0.7, 0.12, '#7b5130'));
      }
      for (const s of [-1, 1]) boxes.push(slab(alongX ? x : b.x + s * wide, y + 0.66, alongX ? b.z + s * wide : z, alongX ? step + 0.06 : 0.1, 0.1, alongX ? 0.1 : step + 0.06, '#8a6a3a'));
    }
  }
  for (const p of field.podiums) {
    // Bohlenwand mit dunklen Fugen: Ein einziger glatter Quader sähe aus der Nähe leer aus.
    const planks = 8;
    const high = (p.top - 0.1) / planks;
    boxes.push(slab(p.x, (p.top - 0.1) / 2, p.z, p.hx * 2 - 0.06, p.top - 0.1, p.hz * 2 - 0.06, '#8a6a3a'));
    for (let k = 0; k < planks; k += 1) boxes.push(slab(p.x, (k + 0.5) * high, p.z, p.hx * 2, high - 0.05, p.hz * 2, ['#c9a66b', '#bf9b60', '#d0ae74'][k % 3]!));
    boxes.push(slab(p.x, p.top - 0.05, p.z, p.hx * 2, 0.1, p.hz * 2, '#8a6a3a'));
    // Fahne auf der Ecke (die Leiterseite bleibt frei)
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

/** Schiebt einen Punkt aus Hindernissen heraus und hält ihn auf der Insel (Podeste behandelt `resolvePodiums`). */
export function resolveObstacles(field: Field, x: number, z: number): [number, number] {
  let px = x;
  let pz = z;
  const far = Math.hypot(px, pz);
  if (far > WALK_RADIUS) {
    px *= WALK_RADIUS / far;
    pz *= WALK_RADIUS / far;
  }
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
