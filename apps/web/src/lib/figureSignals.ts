import { reactionClip } from '@brett-und-blatt/engine';
import { useSyncExternalStore } from 'react';

/*
 * Figuren-Reaktionen am Online-Tisch (#1585): Kommt ein Signal mit `clip` (Kennung aus dem Reaktionsrad), merkt sich
 * dieser kleine Speicher je Mitglied den Clip und einen Zähler, damit dieselbe Figur denselben Clip noch einmal spielt.
 * Die Figur selbst (`MemberFigure`) liest ihn mit `useMemberClip`; bei „Bewegung reduzieren“ spielt `PlayerFigure`
 * ohnehin nichts ab, dann bleibt es beim Emoji-Signal.
 */

export interface MemberClip {
  clip: string;
  play: number;
}

const clips = new Map<string, MemberClip>();
const listeners = new Set<() => void>();

/** Merkt die Reaktion eines Mitglieds; unbekannte Kennungen fallen auf `stehen` (reaktionClip) und bewegen nichts. */
export function noteMemberClip(memberId: string, reactionId: string): void {
  const clip = reactionClip(reactionId);
  clips.set(memberId, { clip, play: (clips.get(memberId)?.play ?? 0) + 1 });
  for (const listener of listeners) listener();
}

/** Spielt bei einem Mitglied einen Katalog-Clip direkt ab (Begegnungen, #1585: `ENCOUNTERS[kind].clip`). */
export function noteMemberClipName(memberId: string, clip: string): void {
  clips.set(memberId, { clip, play: (clips.get(memberId)?.play ?? 0) + 1 });
  for (const listener of listeners) listener();
}

export function useMemberClip(memberId: string | undefined): MemberClip | undefined {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => (memberId ? clips.get(memberId) : undefined),
    () => undefined,
  );
}
