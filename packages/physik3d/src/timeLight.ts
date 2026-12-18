/**
 * Hindernisse als Funktion der Serverzeit (#1764, M5), Rapier-frei und deterministisch.
 *
 * Bewegte Plattformen, Drehbalken und andere Taktgeber werden nie je Bild übertragen: jeder Client rechnet ihre Lage
 * aus der gemeinsamen (geschätzten) Serverzeit. Dieselbe Zeit ergibt auf jedem Gerät dieselbe Lage. Förderbänder haben
 * eine feste Bandgeschwindigkeit (`SurfaceProps.conveyor`) und hängen deshalb nicht von der Zeit ab; wechselt ein Band
 * die Richtung im Takt, gibt `squareWave` den Takt vor.
 */
import { sampleMovingPlatform, type WorldPlatformSpec } from './characterLight';
import type { Vec3 } from './colliders';

/** Phase 0 bis < 1 eines Takts der Länge `periodMs` zur Serverzeit `serverTimeMs`, verschoben um `offsetMs`. */
export function phaseAt(serverTimeMs: number, periodMs: number, offsetMs = 0): number {
  if (!Number.isFinite(serverTimeMs) || !Number.isFinite(periodMs) || periodMs <= 0) return 0;
  const off = Number.isFinite(offsetMs) ? offsetMs : 0;
  const t = (serverTimeMs + off) % periodMs;
  const phase = (t < 0 ? t + periodMs : t) / periodMs;
  return phase >= 1 ? 0 : phase;
}

/** Drehwinkel (rad, 0 bis < 2π) eines Drehbalkens mit Umlaufzeit `periodMs`. */
export function rotatingBarAngle(serverTimeMs: number, periodMs: number, offsetMs = 0): number {
  return phaseAt(serverTimeMs, periodMs, offsetMs) * Math.PI * 2;
}

/** Rechtecktakt: `true` im ersten `duty`-Anteil des Takts (Standard Hälfte), z. B. für ein Band, das die Richtung wechselt. */
export function squareWave(serverTimeMs: number, periodMs: number, offsetMs = 0, duty = 0.5): boolean {
  return phaseAt(serverTimeMs, periodMs, offsetMs) < duty;
}

/** Lage einer bewegten Plattform zur Serverzeit (`speed`, `pauseSec` und `phase` stehen in der Beschreibung). */
export function platformPositionAt(spec: WorldPlatformSpec, serverTimeMs: number): Vec3 {
  return sampleMovingPlatform(spec, (Number.isFinite(serverTimeMs) ? serverTimeMs : 0) / 1000);
}

/** Tempo-Grenzen für die Plausibilitätsprüfung eigener Posen; gleiche Form wie `WorldMovementLimits` der Online-Pakete. */
export interface MovementLimits {
  maxHorizontalSpeed: number;
  maxUpSpeed: number;
  maxDownSpeed: number;
}

/**
 * Leitet die größten möglichen Tempi aus der Bewegungskonfiguration ab: Sprint, Hecht, Wandsprung, Stoß (waagerecht);
 * Sprungfeder, Wandsprung, Trampolin (aufwärts); freier Fall (abwärts). `extras` nimmt Werte des Levels auf
 * (Förderband, Trampolin-Absprung, Sprungfeder mit eigenem `boost`, bewegte Plattformen).
 */
export function movementLimitsFor(
  config: {
    sprintSpeed: number;
    diveSpeed: number;
    wallJumpSpeed: number;
    wallJumpUpSpeed: number;
    springBoostSpeed: number;
    maxFallSpeed: number;
    bounceHeldFactor: number;
  },
  extras: { conveyorSpeed?: number; bounceSpeed?: number; boostSpeed?: number; platformSpeed?: number; pushStrength?: number } = {},
): MovementLimits {
  const horizontal = Math.max(
    config.sprintSpeed,
    config.diveSpeed,
    config.wallJumpSpeed,
    extras.pushStrength ?? 9,
  ) + (extras.conveyorSpeed ?? 0) + (extras.platformSpeed ?? 0);
  const up = Math.max(
    config.springBoostSpeed,
    config.wallJumpUpSpeed,
    extras.boostSpeed ?? 0,
    (extras.bounceSpeed ?? 0) * config.bounceHeldFactor,
  ) + (extras.platformSpeed ?? 0);
  return { maxHorizontalSpeed: horizontal, maxUpSpeed: up, maxDownSpeed: config.maxFallSpeed };
}
