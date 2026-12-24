import { isStickerLook, ROOMS, unlockedRooms } from '@brett-und-blatt/ui';

/**
 * Geheimnis des Gastgebers und Raum-Themen (#1069, F6): gewonnene Abende am Märchenstammtisch und der gewählte Raum,
 * je Gerät (wie die Gesprächsfäden). Raumbilder unter `packages/ui/src/stammtisch/rooms/mst-raum-<id>.webp`.
 */
const WINS_KEY = 'brett-und-blatt:stammtisch-siege';
const ROOM_KEY = 'brett-und-blatt:stammtisch-raum';

const ROOM_FILES = import.meta.glob<string>('../../../../packages/ui/src/stammtisch/rooms/*.webp', { eager: true, query: '?url', import: 'default' });
const ROOM_VIDEO_FILES = import.meta.glob<string>('../../../../packages/ui/src/stammtisch/rooms/*.mp4', { eager: true, query: '?url', import: 'default' });
const ROOM_STICKERS = import.meta.glob<string>('../../../../packages/ui/src/stammtisch/rooms-sticker/*.svg', { eager: true, query: '?url', import: 'default' });
export const roomImage = (id: string): string | undefined =>
  (isStickerLook() ? ROOM_STICKERS[`../../../../packages/ui/src/stammtisch/rooms-sticker/mst-raum-${id}.svg`] : undefined) ??
  ROOM_FILES[`../../../../packages/ui/src/stammtisch/rooms/mst-raum-${id}.webp`];
/** Im Aussehen „Sticker“ steht der Raum still: Der gefilmte Raum würde den Aufkleber verdecken. */
export const roomVideo = (id: string): string | undefined =>
  isStickerLook() ? undefined : ROOM_VIDEO_FILES[`../../../../packages/ui/src/stammtisch/rooms/mst-raum-${id}.mp4`];

export function loadStammtischWins(): number {
  try {
    const n = Number(localStorage.getItem(WINS_KEY) ?? 0);
    return Number.isInteger(n) && n > 0 ? Math.min(n, 100_000) : 0;
  } catch {
    return 0;
  }
}

/** Ein gewonnener Abend mehr; liefert die neue Zahl. */
export function addStammtischWin(): number {
  const wins = loadStammtischWins() + 1;
  try {
    localStorage.setItem(WINS_KEY, String(wins));
  } catch {
    /* privater Modus: dann eben ohne Gedächtnis */
  }
  return wins;
}

/** Gewählter Raum; nur offene Räume zählen, sonst der Gewölbekeller. */
export function loadStammtischRoom(wins: number): string {
  try {
    const id = localStorage.getItem(ROOM_KEY) ?? 'keller';
    return unlockedRooms(wins).includes(id) && ROOMS.some((r) => r.id === id) ? id : 'keller';
  } catch {
    return 'keller';
  }
}

export function saveStammtischRoom(id: string): void {
  try {
    localStorage.setItem(ROOM_KEY, id);
  } catch {
    /* egal */
  }
}
