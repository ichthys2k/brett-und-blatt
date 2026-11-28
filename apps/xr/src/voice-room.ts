/**
 * Sprechen im Raum (VR-Taverne T6, #913) als reine Rechnung: An welchem Tisch steht oder sitzt
 * jemand, und wie laut hört man eine Stimme zusätzlich zur Abschwächung durch den Abstand?
 * Mit „Tischgespräch“ hört man Leute an anderen Tischen nur als leises Murmeln.
 */
import { TABLES } from './world';

/** Bis zu diesem Abstand von der Tischmitte (Platte + Stuhl + etwas Luft) gehört man zu einem Tisch. */
export const AT_TABLE = 1.5;
/** Lautstärke von Stimmen außerhalb des eigenen Tisches bei „Tischgespräch“ (Murmeln). */
export const MURMUR = 0.12;

/** Abschwächung mit dem Abstand (Web Audio, Modell „inverse“): bis `ref` voll, dann ref / (ref + roll·(d − ref)). */
export const VOICE_DISTANCE = { ref: 1.0, rolloff: 1.4 } as const;

/** Tisch zu einem Punkt (Index in `TABLES`) oder `null`, wenn man frei im Raum steht. */
export function tableOf(x: number, z: number): number | null {
  let best: number | null = null;
  let bestD = AT_TABLE;
  TABLES.forEach((t, i) => {
    const d = Math.hypot(x - t.center[0], z - t.center[2]);
    if (d <= bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/**
 * Zusätzlicher Faktor (0…1) für eine Stimme. Ohne Tischgespräch immer 1 (nur der Abstand zählt).
 * Mit Tischgespräch: gleicher Tisch 1; sonst Murmeln – auch wer frei im Raum steht, hört Tische nur
 * gedämpft, aber zwei Stehende nah beieinander (unter 2 m) hören sich normal.
 */
export function audibility(listener: { x: number; z: number }, speaker: { x: number; z: number }, tableTalk: boolean): number {
  if (!tableTalk) return 1;
  const a = tableOf(listener.x, listener.z);
  const b = tableOf(speaker.x, speaker.z);
  if (a !== null && a === b) return 1;
  if (a === null && b === null && Math.hypot(listener.x - speaker.x, listener.z - speaker.z) < 2) return 1;
  return MURMUR;
}

/** Lautstärke durch den Abstand allein (wie der Panner rechnet), für Tests und die Anzeige. */
export function distanceGain(d: number, ref = VOICE_DISTANCE.ref, rolloff = VOICE_DISTANCE.rolloff): number {
  return ref / (ref + rolloff * (Math.max(d, ref) - ref));
}

/** Kopfnicken beim Sprechen: Neigung (rad) aus Pegel (0…1) und Zeit. */
export function talkNod(level: number, t: number): number {
  const l = Math.min(1, Math.max(0, level) * 8);
  return l * (Math.sin(t * 11) * 0.05 + Math.sin(t * 17.3) * 0.03);
}
