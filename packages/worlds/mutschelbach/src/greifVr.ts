/*
 * Greifenflug in der Brille: Der Körper dreht sich ruhig mit dem Greif, die Augen sitzen über dem Sattel, und in Kurven und bei
 * vollem Tempo dunkeln die Ränder ab (gegen Übelkeit). Der Horizont bleibt gerade: Neigung und Schräglage wirken nicht auf den Blick.
 * Reine Rechnung ohne three, React und DOM.
 */
import { FLUG_TEMPO } from './greifen';

/** In der Brille fliegt der Greif etwas gemächlicher als am Bildschirm. */
export const FLUG_VR_TEMPO = 0.75;
/** Augenhöhe über dem Fußpunkt des Greifs: Sattel (0,98 m) und ein sitzender Oberkörper. */
export const REIT_AUGE = 1.75;
/** So schnell dreht der Flug den Blick höchstens (Bogenmaß je Sekunde, rund 34°). */
export const DREH_MAX = 0.6;

/** Nächste Blickdrehung des Flugs: folgt der Flugrichtung `ziel` weich und höchstens mit `DREH_MAX`. */
export function flugDrehen(alt: number, ziel: number, dt: number): number {
  const diff = Math.atan2(Math.sin(ziel - alt), Math.cos(ziel - alt));
  const weich = diff * (1 - Math.exp(-dt * 2));
  return alt + Math.max(-DREH_MAX * dt, Math.min(DREH_MAX * dt, weich));
}

/** Stärke der Randabdunklung 0..1 aus Tempo (m/s am Bildschirm) und Drehrate (Bogenmaß je Sekunde). */
export function flugVignette(tempo: number, drehrate: number): number {
  const fahrt = Math.max(0, Math.min(1, tempo / FLUG_TEMPO));
  const kurve = Math.max(0, Math.min(1, Math.abs(drehrate) / DREH_MAX));
  return Math.min(0.85, 0.4 * fahrt + 0.45 * kurve);
}
