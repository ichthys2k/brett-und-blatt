import { rotatingBarAngle } from '@brett-und-blatt/physik3d/time';
import type { Vec3 } from '@brett-und-blatt/welt3d/light';
import type { GipfelBarSpec } from './courses';

/*
 * Bewegte Hindernisse als Funktion der Zeit (Serverzeit online, Schrittzeit allein): Drehbalken und ihr Stoß. Rein
 * deterministisch, ohne three, React und Rapier. Kinderregel: der Balken schadet nie, er wirft die Figur zurück und lässt sie
 * kurz stolpern (`applyPush` im Bewegungskern).
 */

/** Höhe und Breite des Balkens, Kapselradius der Figur, Stoßstärke (m/s, unter dem Höchstwert 9 des Kerns). */
export const BAR_HEIGHT = 0.9;
export const BAR_WIDTH = 0.5;
export const BAR_PLAYER_RADIUS = 0.28;
export const BAR_PUSH = 6;

const r3 = (n: number): number => Math.round(n * 1000) / 1000;

/** Winkel (rad) des Balkens zur Zeit `timeMs`. */
export function gipfelBarAngle(bar: GipfelBarSpec, timeMs: number): number {
  return bar.dir * rotatingBarAngle(timeMs, bar.periodMs, bar.offsetMs ?? 0);
}

export interface BarPush {
  dir: [number, number];
  strength: number;
  source: string;
}

/** Trifft die Figur (Fußpunkt `pos`) einen Drehbalken, kommt Richtung (in Drehrichtung weiter) und Stärke heraus, sonst `null`. */
export function gipfelBarPush(bars: readonly GipfelBarSpec[], pos: Readonly<Vec3>, timeMs: number): BarPush | null {
  for (const bar of bars) {
    const dy = pos[1] - bar.pos[1];
    if (dy > BAR_HEIGHT || dy < -0.6) continue;
    const a = gipfelBarAngle(bar, timeMs);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const rx = pos[0] - bar.pos[0];
    const rz = pos[2] - bar.pos[2];
    const along = Math.max(-bar.half, Math.min(bar.half, rx * c + rz * s));
    if (Math.hypot(rx - c * along, rz - s * along) > BAR_WIDTH / 2 + BAR_PLAYER_RADIUS) continue;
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
  return null;
}
