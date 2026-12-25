import { LEARN_KINDS, type ImageDisplay } from './learnItems';
import type { LearnKind } from '../types';

/*
 * Verweis auf mitgelieferten Lernstoff (docs/jugendschutz.md): An öffentlichen Tischen schickt die Oberfläche als Wert der Option `lern`
 * nicht den Stoff, sondern nur Thema, Lernart und was das Spiel von Bildern zeigt. Der Spieleserver sucht das Thema im Verzeichnis der
 * offiziellen Pakete und setzt den Stoff selbst ein (`packages/online/src/officialLearn.ts`). Kein Spiel liest den Verweis: Für
 * `decodeLearnOption` ist er ungültig.
 */

export interface LearnTopicRef {
  /** Schlüssel des Themas (`thema:<Fach>|<Klasse>|<Thema>`, `CatalogTopic.key`). */
  topic: string;
  kind: LearnKind;
  display: ImageDisplay;
}

const TOPIC_KEY_MAX = 200;
export const LEARN_REF_MAX = 400;

export function encodeLearnRef({ topic, kind, display }: LearnTopicRef): string {
  return JSON.stringify({ thema: topic, k: kind, ...(display.images ? { b: display.images === 'files' ? 2 : 1 } : {}), ...(display.emojis ? { m: 1 } : {}) });
}

/** Liest einen Verweis; null, wenn der Wert keiner ist. */
export function decodeLearnRef(value: string): LearnTopicRef | null {
  if (value.length > LEARN_REF_MAX || !value.startsWith('{"thema":')) return null;
  let v: { thema?: unknown; k?: unknown; b?: unknown; m?: unknown };
  try {
    v = JSON.parse(value) as typeof v;
  } catch {
    return null;
  }
  if (typeof v.thema !== 'string' || !v.thema.startsWith('thema:') || v.thema.length > TOPIC_KEY_MAX) return null;
  if (typeof v.k !== 'string' || !(LEARN_KINDS as readonly string[]).includes(v.k)) return null;
  return { topic: v.thema, kind: v.k as LearnKind, display: { ...(v.b === 2 ? { images: 'files' as const } : v.b === 1 ? { images: true } : {}), ...(v.m === 1 ? { emojis: true } : {}) } };
}
