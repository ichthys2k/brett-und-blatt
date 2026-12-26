import { isStickerLook } from '@brett-und-blatt/ui';
import map from './avatarMap.json';

/**
 * Gemalte Avatare (#312): Zu jedem Emoji der Auswahlliste gibt es ein Tavernengast-Bild, das Spiele als Motiv nutzen
 * (als Profilbild einer Person dient es nicht mehr, siehe `profilePicture.ts`). Hier wird das Emoji dem Bild zugeordnet (Abbildung aus `scripts/grafik/manifeste/avatare.json`).
 */
const FILES = import.meta.glob<string>('../assets/avatare/avatar-*.webp', { eager: true, query: '?url', import: 'default' });

// Im Aussehen „Sticker“ ersetzt ein Aufkleber das gemalte Porträt, in allen Größen; die gemalten Schleifen entfallen dann.
const STICKERS = import.meta.glob<string>('../assets/sticker/avatare/avatar-*.svg', { eager: true, query: '?no-inline', import: 'default' });

const stickerOf = (id: string): string | undefined => (isStickerLook() ? STICKERS[`../assets/sticker/avatare/avatar-${id}.svg`] : undefined);

function avatarId(emoji: string): string | undefined {
  return (map as Record<string, string>)[emoji.replace(/\uFE0F/g, '')];
}

/** Bild zu einem Avatar-Emoji; ohne Bild `undefined` (dann bleibt das Emoji). */
export function avatarUrl(emoji: string): string | undefined {
  const id = avatarId(emoji);
  return id ? (stickerOf(id) ?? FILES[`../assets/avatare/avatar-${id}.webp`]) : undefined;
}

// Bewegte Fassungen (#1395): kurze, nahtlose Schleifen (WebM/VP9, dazu MP4/H.264 für Safari) für Bühne und
// Auswahlkacheln der Porträt- und Tierauswahl. Nur die Adressen stehen im Bundle; geladen wird erst, wenn sichtbar und Bewegung erlaubt ist.
const CLIPS = import.meta.glob<string>('../assets/avatare/bewegt/avatar-*.{webm,mp4}', { eager: true, query: '?url', import: 'default' });

/** Adressen der Schleife zu einem Avatar-Emoji (WebM zuerst), sonst leer. */
export function avatarClipUrls(emoji: string): { src: string; type: string }[] {
  const id = avatarId(emoji);
  if (!id || stickerOf(id)) return [];
  return (['webm', 'mp4'] as const).flatMap((ext) => {
    const src = CLIPS[`../assets/avatare/bewegt/avatar-${id}.${ext}`];
    return src ? [{ src, type: `video/${ext}` }] : [];
  });
}
