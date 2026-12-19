import type { Vec3 } from './types';

/*
 * Brücke zwischen Welt-Bühne und Sprachchat (Nähe-Stimmen): Die Bühne meldet jedes Bild, wo wer steht und wohin
 * der Hörer blickt; der Sprachchat der Web-App meldet zurück, wer gerade spricht. Beide Seiten kennen sich nicht,
 * der Bus ist nur ein gemeinsamer Zettel. Frei von three.js und DOM.
 */

export interface VoiceListener {
  pos: Vec3;
  forward: Vec3;
}

export class WorldVoiceBus {
  /** Orte der anderen Mitglieder (Kopfhöhe ist schon eingerechnet). */
  readonly positions = new Map<string, Vec3>();
  /** Wer gerade spricht (Mitglieds-Kennungen, die eigene eingeschlossen). */
  speaking: ReadonlySet<string> = new Set();
  /** Eigene Kennung, damit die Bühne das eigene Sprechsymbol zeigen kann. */
  selfId: string | null = null;
  listener: VoiceListener | null = null;

  publishListener(pos: Vec3, forward: Vec3): void {
    this.listener = { pos, forward };
  }

  publishPosition(id: string, pos: Vec3): void {
    this.positions.set(id, pos);
  }

  forget(id: string): void {
    this.positions.delete(id);
  }

  setSpeaking(ids: Iterable<string>, selfId: string | null): void {
    this.speaking = new Set(ids);
    this.selfId = selfId;
  }

  clear(): void {
    this.positions.clear();
    this.speaking = new Set();
    this.listener = null;
    this.selfId = null;
  }
}

/** Der gemeinsame Bus; es gibt höchstens einen Raum zugleich. */
export const worldVoiceBus = new WorldVoiceBus();

/**
 * Lautstärke einer Stimme nach Abstand (0…1): bis `near` Blöcke voll, dann sanft leiser bis `far`, dahinter still.
 * Ergänzt die Abschwächung des Web-Audio-Panners, damit weit entfernte Stimmen ganz verstummen.
 */
export function voiceAudibility(distance: number, near = 4, far = 40): number {
  if (!Number.isFinite(distance)) return 0;
  if (distance <= near) return 1;
  if (distance >= far) return 0;
  const t = (distance - near) / (far - near);
  return 1 - t * t;
}

/** Nahbereich der Welt-Sprache (#1873): Radius in Blöcken, innerhalb von `full` voll, dahinter leiser bis still. */
export const NEAR_VOICE_RADIUS = 8;
export const NEAR_VOICE_FULL = 2;
/** Höchstens so viele Stimmen zugleich hörbar (die nächsten). */
export const NEAR_VOICE_MAX = 8;

/**
 * Lautstärke je Stimme im Nahbereich (0…1): höchstens `max` Stimmen, die nächsten im Umkreis `radius`; wer weiter weg ist, keinen
 * bekannten Ort hat oder nicht gehört werden soll (`skip`, z. B. stumm geschaltet), bekommt 0. Ohne Hörer (Bühne noch nicht da) hören
 * alle gleichmäßig, aber auch nur `max` (nach Kennung sortiert).
 */
export function nearbyVoices(
  ids: readonly string[],
  listener: Vec3 | null,
  positions: ReadonlyMap<string, Vec3>,
  options: { skip?: ReadonlySet<string>; radius?: number; max?: number; full?: number } = {},
): Map<string, number> {
  const { skip, radius = NEAR_VOICE_RADIUS, max = NEAR_VOICE_MAX, full = NEAR_VOICE_FULL } = options;
  const out = new Map<string, number>();
  const ranked: { id: string; distance: number }[] = [];
  for (const id of ids) {
    out.set(id, 0);
    if (skip?.has(id)) continue;
    if (!listener) {
      ranked.push({ id, distance: 0 });
      continue;
    }
    const at = positions.get(id);
    if (!at) continue;
    const distance = Math.hypot(at[0] - listener[0], at[1] - listener[1], at[2] - listener[2]);
    if (Number.isFinite(distance) && distance < radius) ranked.push({ id, distance });
  }
  ranked.sort((a, b) => a.distance - b.distance || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const { id, distance } of ranked.slice(0, Math.max(0, max))) out.set(id, listener ? voiceAudibility(distance, full, radius) : 1);
  return out;
}
