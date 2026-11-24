import map from './avatarMap.json';

/**
 * Gemalte Avatare (#312): Zu jedem Emoji der Auswahlliste gibt es ein Tavernengast-Bild. Das Profil speichert
 * weiter das Emoji; hier wird es dem Bild zugeordnet (Abbildung aus `scripts/grafik/manifeste/avatare.json`).
 */
const FILES = import.meta.glob<string>('../assets/avatare/avatar-*.webp', { eager: true, query: '?url', import: 'default' });

// Großfassungen (384 px, #801) für die Bühne der Porträtgalerie; nur die URL steht im Bundle, das Bild lädt erst beim Zeigen.
const LARGE = import.meta.glob<string>('../assets/avatare/gross/avatar-*.webp', { eager: true, query: '?url', import: 'default' });

function avatarId(emoji: string): string | undefined {
  return (map as Record<string, string>)[emoji.replace(/\uFE0F/g, '')];
}

/** Bild zu einem Avatar-Emoji; ohne Bild `undefined` (dann bleibt das Emoji). */
export function avatarUrl(emoji: string): string | undefined {
  const id = avatarId(emoji);
  return id ? FILES[`../assets/avatare/avatar-${id}.webp`] : undefined;
}

/** Großfassung (384 px) zu einem Avatar-Emoji; ohne sie die kleine Fassung. */
export function avatarLargeUrl(emoji: string): string | undefined {
  const id = avatarId(emoji);
  return (id && LARGE[`../assets/avatare/gross/avatar-${id}.webp`]) || avatarUrl(emoji);
}
