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
