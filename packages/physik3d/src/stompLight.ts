/**
 * Gegner zum Draufspringen (Seitenansicht-Jump'n'Run), Rapier-frei und deterministisch.
 *
 * Ein Gegner läuft (oder schwebt) auf einem festen Weg hin und her; seine Lage ist eine reine Funktion der Zeit
 * (Serverzeit online, Schrittzeit allein), wie bei Drehbalken und Plattformen. Die Figur trifft ihn von oben (Draufspringen:
 * der Gegner wird platt, die Figur federt ab) oder von der Seite (sanfter Stoß mit kurzem Stolpern, kein Schaden). Stachelige
 * Gegner lassen sich nicht betreten: auch von oben gibt es nur den sanften Stoß. Kinderregeln: nichts kostet ein Leben, besiegte
 * Gegner kommen nach einer Weile wieder.
 */
import type { Vec3 } from './colliders';

export type EnemyKind = 'walker' | 'flyer' | 'spiky';

export interface EnemySpec {
  id: string;
  kind: EnemyKind;
  /** Wegpunkte des Hin-und-her-Wegs (Fußpunkt, bei Flatterern Mitte der Schwebelinie). */
  from: Vec3;
  to: Vec3;
  /** Tempo in m/s entlang des Wegs. */
  speed: number;
  /** Pause an den Wegenden in Millisekunden. */
  pauseMs?: number;
  /** Zeitversatz in Millisekunden, damit mehrere Gegner nicht im Gleichschritt laufen. */
  offsetMs?: number;
  /** Schwebebewegung (nur Flatterer): Auf-und-ab-Höhe in m und Umlaufzeit. */
  bobHeight?: number;
  bobPeriodMs?: number;
}

export interface EnemyPose {
  pos: Vec3;
  /** Blickrichtung entlang des Wegs: +1 vorwärts (from → to), -1 zurück. */
  dir: 1 | -1;
}

export interface StompConfig {
  /** Gegnerabmessungen: Trefferradius (waagerecht) und Höhe über dem Fußpunkt. */
  enemyRadius: number;
  enemyHeight: number;
  /** Kapselradius der Figur. */
  playerRadius: number;
  /** Fußpunkt darf höchstens so weit unter der Oberkante des Gegners liegen, um noch als „von oben“ zu zählen. */
  stompTolerance: number;
  /** Mindest-Fallgeschwindigkeit (m/s, positiv = abwärts), damit der Treffer zählt; 0 lässt auch Stehen zu. */
  minFallSpeed: number;
  /** Abfederung nach einem Draufspringen (m/s nach oben), mit gehaltener Sprungtaste höher. */
  bounceSpeed: number;
  bounceSpeedHeld: number;
  /** Stoß bei Seitentreffer (m/s, unter dem Höchstwert des Kerns). */
  bumpStrength: number;
  /** Wie lange ein besiegter Gegner fehlt. */
  respawnMs: number;
}

export const DEFAULT_STOMP_CONFIG: Readonly<StompConfig> = {
  enemyRadius: 0.5,
  enemyHeight: 0.8,
  playerRadius: 0.28,
  stompTolerance: 0.3,
  minFallSpeed: 0.5,
  bounceSpeed: 9,
  bounceSpeedHeld: 13,
  bumpStrength: 5,
  respawnMs: 15000,
};

const r3 = (n: number): number => Math.round(n * 1000) / 1000;

/** Länge des Wegs in m. */
export function enemyPathLength(spec: Pick<EnemySpec, 'from' | 'to'>): number {
  return Math.hypot(spec.to[0] - spec.from[0], spec.to[1] - spec.from[1], spec.to[2] - spec.from[2]);
}

/** Lage und Blickrichtung des Gegners zur Zeit `timeMs` (Hin und her mit Pausen an den Enden). */
export function enemyPoseAt(spec: EnemySpec, timeMs: number): EnemyPose {
  const len = enemyPathLength(spec);
  const t = (Number.isFinite(timeMs) ? timeMs : 0) + (spec.offsetMs ?? 0);
  let f = 0;
  let dir: 1 | -1 = 1;
  if (len > 1e-6 && spec.speed > 0) {
    const travel = (len / spec.speed) * 1000;
    const pause = Math.max(0, spec.pauseMs ?? 0);
    const cycle = 2 * (travel + pause);
    let c = t % cycle;
    if (c < 0) c += cycle;
    if (c < travel) {
      f = c / travel;
    } else if (c < travel + pause) {
      f = 1;
    } else if (c < 2 * travel + pause) {
      f = 1 - (c - travel - pause) / travel;
      dir = -1;
    } else {
      f = 0;
      dir = -1;
    }
  }
  let y = spec.from[1] + (spec.to[1] - spec.from[1]) * f;
  if (spec.kind === 'flyer' && spec.bobHeight && spec.bobPeriodMs && spec.bobPeriodMs > 0) {
    y += Math.sin((t / spec.bobPeriodMs) * Math.PI * 2) * spec.bobHeight;
  }
  return {
    pos: [
      r3(spec.from[0] + (spec.to[0] - spec.from[0]) * f),
      r3(y),
      r3(spec.from[2] + (spec.to[2] - spec.from[2]) * f),
    ],
    dir,
  };
}

export type EnemyContact =
  | { kind: 'stomp'; enemyId: string; bounce: number }
  | { kind: 'bump'; enemyId: string; dir: [number, number]; strength: number };

/**
 * Prüft einen Gegner gegen die Figur (Fußpunkt `pos`, Geschwindigkeit `vel`). `jumpHeld` macht die Abfederung höher.
 * `null`, wenn sich beide nicht berühren.
 */
export function judgeEnemyContact(
  spec: EnemySpec,
  enemyPos: Readonly<Vec3>,
  pos: Readonly<Vec3>,
  vel: Readonly<Vec3>,
  jumpHeld = false,
  config: Readonly<StompConfig> = DEFAULT_STOMP_CONFIG,
): EnemyContact | null {
  const dx = pos[0] - enemyPos[0];
  const dz = pos[2] - enemyPos[2];
  if (Math.hypot(dx, dz) > config.enemyRadius + config.playerRadius) return null;
  const top = enemyPos[1] + config.enemyHeight;
  const feet = pos[1];
  // Zu weit über oder unter dem Gegner: keine Berührung (die Figur ist ~1,4 m hoch).
  if (feet > top + 0.25 || feet < enemyPos[1] - 1.2) return null;
  const falling = -vel[1] >= config.minFallSpeed;
  const fromAbove = feet >= top - config.stompTolerance && falling;
  if (fromAbove && spec.kind !== 'spiky') {
    return { kind: 'stomp', enemyId: spec.id, bounce: jumpHeld ? config.bounceSpeedHeld : config.bounceSpeed };
  }
  // Seitentreffer (oder Stachelgegner von oben): sanft wegschieben, weg vom Gegner.
  let ux = dx;
  let uz = dz;
  let len = Math.hypot(ux, uz);
  if (len < 1e-6) {
    ux = 1;
    uz = 0;
    len = 1;
  }
  return { kind: 'bump', enemyId: spec.id, dir: [r3(ux / len), r3(uz / len)], strength: config.bumpStrength };
}

/** Der erste Treffer unter allen nicht besiegten Gegnern (`defeated` enthält die Kennungen der gerade fehlenden). */
export function firstEnemyContact(
  specs: readonly EnemySpec[],
  defeated: ReadonlySet<string>,
  timeMs: number,
  pos: Readonly<Vec3>,
  vel: Readonly<Vec3>,
  jumpHeld = false,
  config: Readonly<StompConfig> = DEFAULT_STOMP_CONFIG,
): EnemyContact | null {
  let bump: EnemyContact | null = null;
  for (const spec of specs) {
    if (defeated.has(spec.id)) continue;
    const c = judgeEnemyContact(spec, enemyPoseAt(spec, timeMs).pos, pos, vel, jumpHeld, config);
    if (!c) continue;
    // Draufspringen hat Vorrang vor einem Seitenstoß durch einen anderen Gegner im selben Schritt.
    if (c.kind === 'stomp') return c;
    bump ??= c;
  }
  return bump;
}
