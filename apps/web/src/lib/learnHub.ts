import { derivableCounts, learnItemsOf, LEARN_KIND_LABELS, LEARN_KINDS, Rng, type GameLearn, type LearnKind, type LearnMappings } from '@brett-und-blatt/engine';
import { type LearnSource } from '@brett-und-blatt/ui';

/*
 * Daten des Lernen-Hubs (#794): Stapel aller Quellen mit den Lernarten, die sich aus ihnen gewinnen lassen, und welche Spiele dazu
 * passen. Reine Logik; die Seiten stehen in `console/learn/ConsoleLearnHub.tsx`.
 */

export interface DeckEntry {
  /** Schlüssel wie in `LearnPicker`: `<Quelle>:<Stapel-id>`. */
  key: string;
  source: LearnSource;
  deckId: number;
  label: string;
  /** Einträge je Lernart, direkt im Stapel. */
  direct: Partial<Record<LearnKind, number>>;
  /** Einträge je Lernart nach dem Ableiten (z. B. Paare → Auswahlfragen). */
  derived: Record<LearnKind, number>;
  notes: number;
}

/** Alle Stapel mit mindestens einem Lerneintrag. */
export function deckEntries(sources: readonly LearnSource[], mappings: LearnMappings): DeckEntry[] {
  const rng = Rng.fromSeed('hub', 'lern');
  const out: DeckEntry[] = [];
  for (const source of sources) {
    for (const deck of source.col.decks) {
      const items = learnItemsOf(source.col, [deck.id], mappings);
      if (items.length === 0) continue;
      const direct: Partial<Record<LearnKind, number>> = {};
      for (const item of items) direct[item.kind] = (direct[item.kind] ?? 0) + 1;
      out.push({ key: `${source.key}:${deck.id}`, source, deckId: deck.id, label: deck.name.replace(/^Brett & Blatt::/, '').replace(/::/g, ' › '), direct, derived: derivableCounts(items, rng), notes: items.length });
    }
  }
  return out;
}

/** Abzeichen der Lernarten, z. B. „30 Paare · 12 Auswahlfragen“. */
export function kindBadges(counts: Partial<Record<LearnKind, number>>): string {
  return LEARN_KINDS.filter((k) => (counts[k] ?? 0) > 0)
    .map((k) => `${counts[k]} ${counts[k] === 1 ? LEARN_KIND_LABELS[k].one : LEARN_KIND_LABELS[k].many}`)
    .join(' · ');
}

export type GameFit = { fits: true; kind: LearnKind; count: number } | { fits: false; kind: LearnKind; count: number; need: number };

/** Passt der Stapel zu einem Spiel? Die beste Lernart des Spiels (die mit den meisten Einträgen) zählt. */
export function gameFit(learn: GameLearn, derived: Record<LearnKind, number>): GameFit {
  const best = [...learn.kinds].sort((a, b) => derived[b] - derived[a])[0]!;
  const count = derived[best];
  return count >= learn.min ? { fits: true, kind: best, count } : { fits: false, kind: best, count, need: learn.min };
}

/** Kurztext dazu, z. B. „passt: 120 Auswahlfragen“ oder „braucht 15 Auswahlfragen, hat 8“. */
export function fitText(fit: GameFit): string {
  const many = LEARN_KIND_LABELS[fit.kind].many;
  return fit.fits ? `passt: ${fit.count} ${many}` : `braucht ${fit.need} ${many}, hat ${fit.count}`;
}
