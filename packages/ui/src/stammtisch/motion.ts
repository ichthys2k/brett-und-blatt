import { FIGURE_LINES } from './lines';
import { MAEXLE_LINES } from './lines-maexle';
import { SKAT_LINES } from './lines-skat';
import { FIGURE_TELLS } from './tells';
import { lineKey, spokenText } from './voices';
import type { ChatLineKind } from './narrator';

/**
 * Bewegte Figuren des Märchenstammtischs (#1395, Probe mit Rumpelstilzchen): kurze Clips aus dem gemalten Porträt,
 * lokal mit Wan 2.2 erzeugt (`docs/grafik/lokal-erzeugen.md`). Jeder Clip beginnt und endet im Standbild, darum lassen
 * sie sich beliebig aneinanderreihen. Dateien: `bewegt/mst-<figur>-<bewegung>.webm|mp4`; nur die Adressen stehen im
 * Bundle, geladen wird erst beim Abspielen.
 *
 * Lippensynchrone Clips (#1423, InfiniteTalk): liegen unter `lippensync/<figur>-<hash>.mp4` mit demselben FNV-1a-Hash
 * wie die Sprach-MP3s (`voices.ts`). Auch hier stehen nur die Adressen im Bundle, geladen wird erst beim Sprechen.
 */
export const MOTIONS = ['ruhe', 'sprechen1', 'sprechen2', 'sprechen3', 'freude', 'aerger', 'staunen', 'traurig', 'nachdenken', 'stark', 'schwach'] as const;
export type Motion = (typeof MOTIONS)[number];

const files = import.meta.glob<string>('./bewegt/mst-*.{webm,mp4}', { eager: true, query: '?url', import: 'default' });
const lipsyncFiles = import.meta.glob<string>('./lippensync/*.mp4', { eager: true, query: '?url', import: 'default' });
const idleFiles = import.meta.glob<string>('./ruhe/*.mp4', { eager: true, query: '?url', import: 'default' });

/** Quellen eines Clips (WebM zuerst, MP4 für ältere Safari) oder leer. */
export function motionSources(figure: string, motion: Motion): { src: string; type: string }[] {
  return (['webm', 'mp4'] as const).flatMap((ext) => {
    const src = files[`./bewegt/mst-${figure}-${motion}.${ext}`];
    return src ? [{ src, type: `video/${ext}` }] : [];
  });
}

/**
 * Alle Ruhe-Varianten einer Figur für zufällige, nahtlose Pausen-Schleifen (`ruhe/<figur>-ruhe<n>.mp4`),
 * mit Rückfall auf die einzelne Ruhe-Schleife aus `bewegt/mst-<figur>-ruhe.*`.
 */
export function idleSources(figure: string): { src: string; type: string }[][] {
  const prefix = `./ruhe/${figure}-ruhe`;
  const multi = Object.keys(idleFiles)
    .filter((k) => k.startsWith(prefix))
    .sort()
    .map((k) => [{ src: idleFiles[k]!, type: 'video/mp4' }]);
  if (multi.length > 0) return multi;
  const single = motionSources(figure, 'ruhe');
  return single.length > 0 ? [single] : [];
}

/** Wählt den nächsten Ruhe-Clip zufällig aus (bei ≥ 2 Varianten nie zweimal denselben direkt hintereinander). */
export function pickNextIdle(
  variants: readonly { src: string; type: string }[][],
  lastIndex: number,
  random: () => number = Math.random,
): { index: number; sources: { src: string; type: string }[] } | null {
  if (variants.length === 0) return null;
  if (variants.length === 1) return { index: 0, sources: variants[0]! };
  const pool = variants.map((_, i) => i).filter((i) => i !== lastIndex);
  const index = pool[Math.floor(random() * pool.length)] ?? 0;
  return { index, sources: variants[index]! };
}

/** Adresse des lippensynchronen Clips für genau diese Zeile (#1423) oder `null`. */
export function lipsyncSource(figure: string, said: string | undefined): string | null {
  if (!said || said.includes('{') || spokenText(said) === '') return null;
  return lipsyncFiles[`./lippensync/${figure}-${lineKey(said)}.mp4`] ?? null;
}

/** Hat die Figur lippensynchrone Einzelclips (#1423)? */
export function hasLipsync(figure: string): boolean {
  const prefix = `./lippensync/${figure}-`;
  return Object.keys(lipsyncFiles).some((k) => k.startsWith(prefix));
}

/** Hat die Figur bewegte Clips (Ruhe-Schleifen aus #1395 oder Lippensync-Clips aus #1423)? */
export function hasMotion(figure: string): boolean {
  return idleSources(figure).length > 0 || hasLipsync(figure);
}

// Welche Bewegung zu welcher Art von Zeile passt. Ärger statt Enttäuschung bei Figuren, die vor Wut stampfen.
const BY_KIND: Partial<Record<ChatLineKind | string, Motion>> = {
  begruessung: 'sprechen1',
  mitgehen: 'sprechen1',
  schieben: 'sprechen2',
  erhoehen: 'sprechen3',
  allIn: 'sprechen3',
  gewinnt: 'freude',
  passen: 'traurig',
  verliert: 'traurig',
  ausgeschieden: 'traurig',
};
const ANGRY: Readonly<Record<string, readonly string[]>> = { rumpelstilzchen: ['verliert', 'ausgeschieden'] };

function kindOf(figure: string, text: string): string | null {
  for (const table of [FIGURE_LINES, MAEXLE_LINES, SKAT_LINES]) {
    const lines = table[figure];
    if (!lines) continue;
    for (const [kind, list] of Object.entries(lines)) if (list?.includes(text)) return kind;
  }
  return null;
}

/**
 * Bewegung zur Sprechblase einer Figur: Marotten (Gesten in *Sternchen*) zeigen ihre Geste, bekannte Zeilen das
 * passende Gefühl, alles andere eine Sprechbewegung nach dem Ton der Zeile. Ohne Blase die Ruhe-Schleife.
 */
export function motionFor(figure: string, said: string | undefined): Motion {
  if (!said) return 'ruhe';
  const trimmed = said.trim();
  const tells = FIGURE_TELLS[figure];
  if (tells?.strong.includes(trimmed)) return 'stark';
  if (tells?.weak.includes(trimmed)) return 'schwach';
  if (/^\*[^*]+\*$/.test(trimmed)) return 'nachdenken';
  const kind = kindOf(figure, said);
  if (kind && ANGRY[figure]?.includes(kind)) return 'aerger';
  const byKind = kind ? BY_KIND[kind] : undefined;
  if (byKind) return byKind;
  if (/!.*!/.test(trimmed)) return 'sprechen3';
  if (/\?\s*$/.test(trimmed)) return 'staunen';
  if (/…|\.\.\./.test(trimmed)) return 'sprechen2';
  return 'sprechen1';
}
