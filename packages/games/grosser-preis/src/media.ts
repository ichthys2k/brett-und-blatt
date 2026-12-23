/*
 * Eigene Bilder, Ton und Video in eigenen Tafeln: reine Logik ohne DOM (Arten, Grenzen, Markierung). Die Dateien liegen nur auf
 * dem Gerät (`mediaStore.ts`); im Spielstand steht allein die zufällige Kennung.
 */

export type MediaKind = 'image' | 'audio' | 'video';

/** Kennung einer Datei: zufällig, ohne Bezug zu Name oder Inhalt. */
export const MEDIA_ID = /^m[0-9a-f]{24}$/;
export const isMediaId = (value: unknown): value is string => typeof value === 'string' && MEDIA_ID.test(value);

export const newMediaId = (): string => `m${Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')}`;

/** Lage auf dem Bild als Anteil von Breite und Höhe (0 bis 1). */
export interface MediaMark {
  x: number;
  y: number;
}

const unit = (n: number): number => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;
export const clampMark = (x: number, y: number): MediaMark => ({ x: unit(x), y: unit(y) });

export const MB = 1024 * 1024;
/** Höchstgröße der gewählten Datei. Bilder werden danach verkleinert und neu kodiert. */
export const MEDIA_MAX: Record<MediaKind, number> = { image: 25 * MB, audio: 10 * MB, video: 50 * MB };
/** Längste Seite eines gespeicherten Bilds. */
export const IMAGE_EDGE = 1600;

const TYPES: Record<string, [MediaKind, string]> = {
  jpg: ['image', 'image/jpeg'],
  jpeg: ['image', 'image/jpeg'],
  png: ['image', 'image/png'],
  webp: ['image', 'image/webp'],
  gif: ['image', 'image/gif'],
  mp3: ['audio', 'audio/mpeg'],
  ogg: ['audio', 'audio/ogg'],
  wav: ['audio', 'audio/wav'],
  m4a: ['audio', 'audio/mp4'],
  mp4: ['video', 'video/mp4'],
  webm: ['video', 'video/webm'],
};

export const MEDIA_ACCEPT = Object.keys(TYPES).map((ext) => `.${ext}`).join(',');

const KIND_NAMES: Record<MediaKind, string> = { image: 'Bild', audio: 'Ton', video: 'Video' };

/** Art und Dateityp nach der Endung, oder warum die Datei nicht passt. */
export function classifyMedia(name: string, size: number): { kind: MediaKind; type: string } | { error: string } {
  const found = TYPES[name.slice(name.lastIndexOf('.') + 1).toLowerCase()];
  if (!found) return { error: 'Diese Art von Datei geht nicht. Möglich sind Bilder (jpg, png, webp, gif), Ton (mp3, ogg, wav, m4a) und Video (mp4, webm).' };
  const [kind, type] = found;
  if (size <= 0) return { error: 'Die Datei ist leer.' };
  if (size > MEDIA_MAX[kind]) return { error: `Die Datei ist zu groß: ${(size / MB).toFixed(1).replace('.', ',')} MB, für ${KIND_NAMES[kind]} höchstens ${MEDIA_MAX[kind] / MB} MB. Bitte kürzer oder kleiner speichern.` };
  return { kind, type };
}

/** Größe, auf die ein Bild gebracht wird; nie vergrößert. */
export function fitSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, IMAGE_EDGE / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Kennungen aller Dateien, auf die diese Tafeln zeigen. */
export const mediaIdsOf = (boards: readonly { categories: readonly { entries: readonly { media?: string }[] }[] }[]): string[] =>
  boards.flatMap((board) => board.categories.flatMap((category) => category.entries.flatMap((entry) => (entry.media ? [entry.media] : []))));
