import { figureClipFor, reactionClip } from '@brett-und-blatt/engine';

/*
 * Online-Reaktionen in VR (#1585): Ein `signal` kann neben dem Emoji die Kennung einer Rad-Reaktion (`clip`) tragen.
 * Diese reine Zuordnung macht daraus die Geste der Figur: für die Klötzchen-Figur den Katalog-Clip selbst, für die
 * Kenney-Figur eine ihrer fertigen Bewegungen. Ohne `clip` (oder mit unbekannter Kennung) bleibt es beim Emoji.
 */

export interface SignalEmote {
  /** Name der Bewegung in der Kenney-Figur (siehe `EMOTE_CLIP`). */
  clip: string;
  /** Katalogname für die Klötzchen-Figur (`figureClipFor`). */
  catalog?: string;
}

/** Katalog-Clip → Bewegung der Kenney-Figuren; Bewegungen ohne Eintrag bleiben bei der Klötzchen-Figur. */
export const KENNEY_FOR_CLIP: Readonly<Record<string, string>> = {
  winken: 'interact-right',
  jubeln: 'pick-up',
  klatschen: 'interact-left',
  huepfen: 'pick-up',
  tanzen_1: 'pick-up',
  daumen_hoch: 'emote-yes',
  nicken: 'emote-yes',
  streicheln: 'emote-yes',
  staunen: 'emote-no',
  schade: 'emote-no',
  nachdenken: 'emote-no',
};

/** Geste zu einer empfangenen Reaktion; `null`, wenn nur das Emoji gezeigt wird. */
export function emoteForSignal(clipId: string | undefined): SignalEmote | null {
  if (!clipId) return null;
  const catalog = reactionClip(clipId);
  if (catalog === 'stehen' || !figureClipFor(catalog)) return null;
  return { clip: KENNEY_FOR_CLIP[catalog] ?? '', catalog };
}
