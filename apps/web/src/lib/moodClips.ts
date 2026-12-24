import type { Result, SeatId } from '@brett-und-blatt/engine';
import { isStickerLook } from '@brett-und-blatt/ui';
import map from './avatarMap.json';

/**
 * Gefühls-Clips (#1420): kurze Clips (vorwärts und zurück, beginnen und enden im Standbild) für Bot-Porträts und
 * Tavernengäste, die einmal spielen, etwa Freude des Siegers in der Siegerehrung. Nur die Adressen stehen im Bundle;
 * geladen wird erst, wenn ein Clip wirklich gebraucht wird und Bewegung erlaubt ist.
 */
export const MOODS = ['freude', 'enttaeuschung', 'aerger', 'staunen'] as const;
export type Mood = (typeof MOODS)[number];

const BOT_CLIPS = import.meta.glob<string>('../../../../packages/ui/src/bots/bewegt/bot-*.{webm,mp4}', { eager: true, query: '?url', import: 'default' });
const GUEST_CLIPS = import.meta.glob<string>('../assets/avatare/gefuehle/avatar-*.{webm,mp4}', { eager: true, query: '?url', import: 'default' });

/** Ersatz, wenn ein Gefühl fehlt: Tavernengäste haben Ärger statt Enttäuschung. */
const FALLBACK: Partial<Record<Mood, Mood>> = { enttaeuschung: 'aerger' };

function clipPath(value: string, mood: string, ext: string): string | undefined {
  if (value.startsWith('bot:')) return value.startsWith('bot:mst-') ? undefined : `../../../../packages/ui/src/bots/bewegt/bot-${value.slice(4)}-${mood}.${ext}`;
  const id = (map as Record<string, string>)[value.replace(/️/g, '')];
  // Die gemalten Gefühls-Clips passen nicht zum Aufkleber.
  return id && !isStickerLook() ? `../assets/avatare/gefuehle/avatar-${id}-${mood}.${ext}` : undefined;
}

function urls(value: string, mood: string): { src: string; type: string }[] {
  const files = value.startsWith('bot:') ? BOT_CLIPS : GUEST_CLIPS;
  return (['webm', 'mp4'] as const).flatMap((ext) => {
    const path = clipPath(value, mood, ext);
    const src = path ? files[path] : undefined;
    return src ? [{ src, type: `video/${ext}` }] : [];
  });
}

/** Adressen des Gefühls-Clips zu einem Avatar-Wert (Emoji oder `bot:<kennung>`), WebM zuerst; ohne Clip leer. */
export function moodClipUrls(value: string, mood: string): { src: string; type: string }[] {
  const direct = urls(value, mood);
  const fallback = FALLBACK[mood as Mood];
  return direct.length > 0 || !fallback ? direct : urls(value, fallback);
}

/** Gefühl eines Platzes nach dem Partieende: Sieger freuen sich, die anderen sind enttäuscht; Unentschieden ohne Clip. */
export function seatMood(result: Result | null | undefined, seat: SeatId): Mood | undefined {
  if (!result || result.kind === 'draw') return undefined;
  if (result.kind === 'loss') return 'enttaeuschung';
  return result.winners.includes(seat) ? 'freude' : 'enttaeuschung';
}
