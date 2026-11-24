/**
 * Gemalte Teile für Maulwurfsgänge (#785): Gangplättchen, Maulwurfshügel, Rübe und Rasenrand. Fehlt ein Bild,
 * bleibt die gezeichnete Fassung; gezeigt werden die Bilder nur im Aussehen „Taverne“ (CSS `mt-paint`,
 * `mt-fig-paint`), im Aussehen „Schlicht“ und bei hohem Kontrast bleibt das gezeichnete Brett.
 */
import type { Kind } from '../rules';

const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

export type PaintName = 'gang-i' | 'gang-l' | 'gang-t' | 'maulwurfshuegel' | 'rand' | 'ruebe';

export const paintImage = (name: PaintName): string | undefined => BILDER[`./bilder/mg-${name}.webp`];

/** Grunddrehung der gemalten Plättchen gegenüber `BASE_MASK` (Gerade N–S, Kurve N–O, Abzweig N–O–W): das gemalte T öffnet nach W, O und S. */
const BASE_TURN: Record<Kind, number> = { I: 0, L: 0, T: 2 };

/** Gemaltes Gangplättchen und seine Drehung in Grad für eine Teilart und Drehung (Vierteldrehungen im Uhrzeigersinn). */
export function tilePaint(kind: Kind, rot: number): { url: string; degrees: number } | undefined {
  const url = paintImage(`gang-${kind.toLowerCase()}` as PaintName);
  return url ? { url, degrees: ((BASE_TURN[kind] + rot) % 4) * 90 } : undefined;
}
