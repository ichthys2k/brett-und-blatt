/*
 * Minigolf (#2112, B1): reine Logik ohne three und ohne Rapier. Ein Ball rollt in der Ebene (x nach rechts,
 * z nach vorn zur Kamera), prallt an Banden und Hindernissen ab, wird von Sand gebremst, von Eis kaum, und
 * fällt ins Loch, wenn er langsam genug darüberrollt. Alles läuft in festen Schritten (`GOLF_DT`) und ist damit
 * deterministisch: derselbe Schlag gibt immer dieselbe Bahn (wichtig für Tests und später für Mehrspieler).
 * Kinderregeln: kein Schaden, keine Strafschläge; Wasser setzt den Ball nur zurück; nach `GOLF_MAX_STROKES`
 * Schlägen zählt die Bahn trotzdem als geschafft.
 */

/** Achsenparalleles Rechteck: linke obere Ecke und Größe (Meter). */
export interface GolfRect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export type GolfSurface = 'grass' | 'sand' | 'ice' | 'water';

export interface GolfZone extends GolfRect {
  surface: Exclude<GolfSurface, 'grass'>;
}

/** Hindernis, das sich als Funktion der Schrittzahl hin und her bewegt (Klopfer). */
export interface GolfMover {
  /** Ruhelage der Mitte. */
  cx: number;
  cz: number;
  w: number;
  d: number;
  /** Bewegungsrichtung: `x` oder `z`. */
  axis: 'x' | 'z';
  /** Ausschlag in Metern. */
  amp: number;
  /** Dauer einer Hin-und-her-Bewegung in Sekunden. */
  period: number;
  /** Phase in Sekunden. */
  phase: number;
}

export interface GolfLevel {
  id: string;
  name: string;
  /** Richtwert für die Schläge (kein Strafwert). */
  par: number;
  /** Spielfläche von (0,0) bis (w,d). */
  w: number;
  d: number;
  tee: { x: number; z: number };
  hole: { x: number; z: number };
  walls: readonly GolfRect[];
  zones: readonly GolfZone[];
  movers: readonly GolfMover[];
  /** Kurzer Hinweis unter dem Namen. */
  hint: string;
}

export const GOLF_DT = 1 / 120;
export const GOLF_BALL_RADIUS = 0.18;
export const GOLF_HOLE_RADIUS = 0.3;
/** Schneller als das fliegt der Ball über das Loch hinweg. */
export const GOLF_SINK_SPEED = 4.2;
export const GOLF_MAX_STROKES = 8;
export const GOLF_MIN_SPEED = 1.4;
export const GOLF_MAX_SPEED = 11;
/** Unter dieser Geschwindigkeit bleibt der Ball liegen. */
export const GOLF_REST_SPEED = 0.06;
/** Rückprall von Banden. */
export const GOLF_BOUNCE = 0.82;
/** Rollwiderstand je Untergrund (1/s, Geschwindigkeit fällt wie exp(-k·t)). */
export const GOLF_DRAG: Readonly<Record<GolfSurface, number>> = { grass: 1.5, sand: 6.5, ice: 0.3, water: 1.5 };
/** Sicherheitsgrenze eines Schlags in Schritten (60 s). */
export const GOLF_MAX_TICKS = 60 * 120;

export const GOLF_LEVELS: readonly GolfLevel[] = [
  {
    id: 'wiese',
    name: 'Wiese',
    par: 2,
    w: 12,
    d: 4,
    tee: { x: 1.5, z: 2 },
    hole: { x: 10.5, z: 2 },
    walls: [],
    zones: [],
    movers: [],
    hint: 'Ziehen, zielen, loslassen.',
  },
  {
    id: 'knick',
    name: 'Knick',
    par: 3,
    w: 12,
    d: 8,
    tee: { x: 1.5, z: 6.5 },
    hole: { x: 10.5, z: 1.5 },
    walls: [{ x: 5.4, z: 2.8, w: 0.6, d: 5.2 }],
    zones: [],
    movers: [],
    hint: 'Die Bande hilft beim Abprallen.',
  },
  {
    id: 'sandkasten',
    name: 'Sandkasten',
    par: 3,
    w: 12,
    d: 6,
    tee: { x: 1.5, z: 3 },
    hole: { x: 10.5, z: 3 },
    walls: [],
    zones: [{ surface: 'sand', x: 4, z: 1, w: 4, d: 5 }],
    movers: [],
    hint: 'Sand bremst. Am oberen Rand geht es ohne.',
  },
  {
    id: 'eisbahn',
    name: 'Eisbahn',
    par: 3,
    w: 12,
    d: 6,
    tee: { x: 1.5, z: 3 },
    hole: { x: 10.5, z: 3 },
    walls: [{ x: 6, z: 2, w: 0.6, d: 2 }],
    zones: [{ surface: 'ice', x: 3, z: 0, w: 6, d: 6 }],
    movers: [],
    hint: 'Auf Eis rollt der Ball fast ewig.',
  },
  {
    id: 'teich',
    name: 'Teich',
    par: 4,
    w: 12,
    d: 8,
    tee: { x: 1.5, z: 2 },
    hole: { x: 10.5, z: 2 },
    walls: [],
    zones: [{ surface: 'water', x: 4, z: 0, w: 4, d: 6 }],
    movers: [],
    hint: 'Im Wasser geht es zurück zum letzten Platz, ohne Strafe.',
  },
  {
    id: 'klopfer',
    name: 'Klopfer',
    par: 3,
    w: 14,
    d: 4,
    tee: { x: 1.5, z: 2 },
    hole: { x: 12.5, z: 2 },
    walls: [],
    zones: [],
    movers: [{ cx: 7, cz: 2, w: 0.7, d: 2, axis: 'z', amp: 1, period: 3.2, phase: 0 }],
    hint: 'Warte auf die Lücke.',
  },
];

export type GolfPhase = 'aim' | 'rolling' | 'sunk';

export interface GolfBall {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Letzter Ruheplatz (Rücksetzpunkt bei Wasser). */
  restX: number;
  restZ: number;
  strokes: number;
  phase: GolfPhase;
  /** Schritte seit dem Schlag (Uhr der Klopfer läuft immer weiter, siehe `clock`). */
  clock: number;
  /** Letzter Schlag endete im Wasser. */
  splashed: boolean;
  /** Zähler echter Aufpralle an Bande oder Klopfer (für Klänge; leises Streifen zählt nicht). */
  bounces: number;
}

export function createBall(level: GolfLevel): GolfBall {
  return {
    x: level.tee.x,
    z: level.tee.z,
    vx: 0,
    vz: 0,
    restX: level.tee.x,
    restZ: level.tee.z,
    strokes: 0,
    phase: 'aim',
    clock: 0,
    splashed: false,
    bounces: 0,
  };
}

/** Mittelpunkt und Maße eines Klopfers nach `clock` Schritten. */
export function moverRect(m: GolfMover, clock: number): GolfRect {
  const off = m.amp * Math.sin(((clock * GOLF_DT + m.phase) / m.period) * Math.PI * 2);
  const cx = m.axis === 'x' ? m.cx + off : m.cx;
  const cz = m.axis === 'z' ? m.cz + off : m.cz;
  return { x: cx - m.w / 2, z: cz - m.d / 2, w: m.w, d: m.d };
}

function inRect(r: GolfRect, x: number, z: number): boolean {
  return x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d;
}

export function surfaceAt(level: GolfLevel, x: number, z: number): GolfSurface {
  for (const zone of level.zones) if (inRect(zone, x, z)) return zone.surface;
  return 'grass';
}

/** Zählt einen Aufprall, wenn er laut genug ist (Klang). */
function countBounce(ball: GolfBall, normalSpeed: number): void {
  if (Math.abs(normalSpeed) > 0.8) ball.bounces += 1;
}

/** Kürzester Abstand zwischen Ball und Rechteck; schiebt den Ball hinaus und spiegelt die Geschwindigkeit. */
function collideRect(ball: GolfBall, r: GolfRect, rvx = 0, rvz = 0): void {
  const nx = Math.max(r.x, Math.min(ball.x, r.x + r.w));
  const nz = Math.max(r.z, Math.min(ball.z, r.z + r.d));
  let dx = ball.x - nx;
  let dz = ball.z - nz;
  let dist = Math.hypot(dx, dz);
  if (dist >= GOLF_BALL_RADIUS) return;
  if (dist < 1e-9) {
    // Mittelpunkt im Rechteck (z. B. von einem Klopfer überrollt): zur nächsten Kante hinaus.
    const left = ball.x - r.x;
    const right = r.x + r.w - ball.x;
    const top = ball.z - r.z;
    const bottom = r.z + r.d - ball.z;
    const m = Math.min(left, right, top, bottom);
    dx = m === left ? -1 : m === right ? 1 : 0;
    dz = m === top ? -1 : m === bottom ? 1 : 0;
    dist = 0;
    ball.x = nx + dx * (m + GOLF_BALL_RADIUS);
    ball.z = nz + dz * (m + GOLF_BALL_RADIUS);
  } else {
    dx /= dist;
    dz /= dist;
    ball.x = nx + dx * GOLF_BALL_RADIUS;
    ball.z = nz + dz * GOLF_BALL_RADIUS;
  }
  const rel = (ball.vx - rvx) * dx + (ball.vz - rvz) * dz;
  if (rel < 0) {
    countBounce(ball, rel);
    ball.vx -= (1 + GOLF_BOUNCE) * rel * dx;
    ball.vz -= (1 + GOLF_BOUNCE) * rel * dz;
  }
}

/** Schlag: Richtung `angle` (Bogenmaß, 0 = nach +x, π/2 = nach +z), Stärke 0..1. Nur im Zielen erlaubt. */
export function shoot(ball: GolfBall, angle: number, power: number): boolean {
  if (ball.phase !== 'aim') return false;
  const p = Math.max(0, Math.min(1, power));
  if (p <= 0) return false;
  const speed = GOLF_MIN_SPEED + p * (GOLF_MAX_SPEED - GOLF_MIN_SPEED);
  ball.vx = Math.cos(angle) * speed;
  ball.vz = Math.sin(angle) * speed;
  ball.strokes += 1;
  ball.phase = 'rolling';
  ball.splashed = false;
  return true;
}

/** Ein fester Schritt. Gibt den neuen Zustand der Phase zurück. */
export function stepBall(level: GolfLevel, ball: GolfBall): GolfPhase {
  ball.clock += 1;
  if (ball.phase !== 'rolling') return ball.phase;

  ball.x += ball.vx * GOLF_DT;
  ball.z += ball.vz * GOLF_DT;

  // Außenbande.
  if (ball.x < GOLF_BALL_RADIUS) {
    ball.x = GOLF_BALL_RADIUS;
    countBounce(ball, ball.vx);
    ball.vx = Math.abs(ball.vx) * GOLF_BOUNCE;
  } else if (ball.x > level.w - GOLF_BALL_RADIUS) {
    ball.x = level.w - GOLF_BALL_RADIUS;
    countBounce(ball, ball.vx);
    ball.vx = -Math.abs(ball.vx) * GOLF_BOUNCE;
  }
  if (ball.z < GOLF_BALL_RADIUS) {
    ball.z = GOLF_BALL_RADIUS;
    countBounce(ball, ball.vz);
    ball.vz = Math.abs(ball.vz) * GOLF_BOUNCE;
  } else if (ball.z > level.d - GOLF_BALL_RADIUS) {
    ball.z = level.d - GOLF_BALL_RADIUS;
    countBounce(ball, ball.vz);
    ball.vz = -Math.abs(ball.vz) * GOLF_BOUNCE;
  }

  for (const wall of level.walls) collideRect(ball, wall);
  for (const mover of level.movers) {
    const now = moverRect(mover, ball.clock);
    const before = moverRect(mover, ball.clock - 1);
    collideRect(ball, now, (now.x - before.x) / GOLF_DT, (now.z - before.z) / GOLF_DT);
  }

  const surface = surfaceAt(level, ball.x, ball.z);
  if (surface === 'water') {
    ball.x = ball.restX;
    ball.z = ball.restZ;
    ball.vx = 0;
    ball.vz = 0;
    ball.phase = 'aim';
    ball.splashed = true;
    return ball.phase;
  }

  const speed = Math.hypot(ball.vx, ball.vz);
  // Loch: langsam genug darüber → hinein; leichte Anziehung nahe dem Rand, damit knappe Putts fallen.
  const hd = Math.hypot(ball.x - level.hole.x, ball.z - level.hole.z);
  if (hd < GOLF_HOLE_RADIUS && speed < GOLF_SINK_SPEED) {
    ball.x = level.hole.x;
    ball.z = level.hole.z;
    ball.vx = 0;
    ball.vz = 0;
    ball.phase = 'sunk';
    return ball.phase;
  }

  const k = Math.exp(-GOLF_DRAG[surface] * GOLF_DT);
  ball.vx *= k;
  ball.vz *= k;
  if (Math.hypot(ball.vx, ball.vz) < GOLF_REST_SPEED) {
    ball.vx = 0;
    ball.vz = 0;
    ball.restX = ball.x;
    ball.restZ = ball.z;
    ball.phase = ball.strokes >= GOLF_MAX_STROKES ? 'sunk' : 'aim';
  }
  return ball.phase;
}

/** Spielt einen Schlag bis zum Stillstand durch (Tests und Vorschau). Gibt die Schrittzahl zurück. */
export function playShot(level: GolfLevel, ball: GolfBall, angle: number, power: number): number {
  if (!shoot(ball, angle, power)) return 0;
  let n = 0;
  while (ball.phase === 'rolling' && n < GOLF_MAX_TICKS) {
    stepBall(level, ball);
    n++;
  }
  return n;
}

/** Winkel von der Kugel zum Zeiger; die Stärke wächst mit dem Zugweg gegen die Richtung (Schleuder). */
export function aimFromDrag(dx: number, dz: number, maxPull = 3): { angle: number; power: number } | null {
  const len = Math.hypot(dx, dz);
  if (len < 0.15) return null;
  return { angle: Math.atan2(-dz, -dx), power: Math.min(1, len / maxPull) };
}

/** Punkte der Bahn: Schläge, bei „sunk“ durch den Deckel höchstens `GOLF_MAX_STROKES`. */
export function holeScore(ball: GolfBall): number {
  return Math.min(ball.strokes, GOLF_MAX_STROKES);
}

export function scoreWord(strokes: number, par: number): string {
  if (strokes === 1) return 'Ass!';
  const d = strokes - par;
  if (d <= -2) return 'Super!';
  if (d === -1) return 'Unter Par!';
  if (d === 0) return 'Par!';
  if (d === 1) return 'Fast Par';
  return 'Geschafft';
}

export const GOLF_BEST_KEY = 'brett-und-blatt:minigolf-best';

/** Bestes Gesamtergebnis je Gerät (keine Rangliste, nur du gegen dich). */
export function loadBestTotal(store: Pick<Storage, 'getItem'> = localStorage): number | null {
  try {
    const n = Number(store.getItem(GOLF_BEST_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function saveBestTotal(total: number, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): number {
  const old = loadBestTotal(store);
  const best = old === null ? total : Math.min(old, total);
  try {
    store.setItem(GOLF_BEST_KEY, String(best));
  } catch {
    /* Speicher gesperrt: ohne Bestwert weiterspielen. */
  }
  return best;
}
