import { LEARN_KIND_LABELS, LEARN_KINDS, type GameLearn, type LearnKind, type LearnMappings } from '@brett-und-blatt/engine';
import { learnTopics, type LearnLevel, type LearnSource, type LearnTopic } from '@brett-und-blatt/ui';

/*
 * Daten des Lernen-Hubs (#794, Themen #1186): Themen aller Quellen mit den Lernarten, die sich aus ihnen gewinnen lassen, und welche Spiele dazu
 * passen. Reine Logik; die Seiten stehen in `console/learn/ConsoleLearnHub.tsx`.
 */

/** Ein Thema des Hubs (#1186): gleiches Thema aus allen Quellen zusammen (Logik in `packages/ui`, `learnTopics`). */
export type TopicEntry = LearnTopic;

/** Alle Themen aller Quellen, optional nur ein Niveau. */
export function topicEntries(sources: readonly LearnSource[], mappings: LearnMappings, level: LearnLevel | null = null): TopicEntry[] {
  return learnTopics(sources, mappings, level);
}

/** Filter der Stoffe (#1186): Fach, Klasse, Niveau und Suche. `''` heißt „alle“, `'-'` bei der Klasse „ohne Angabe“. */
export interface TopicFilter {
  subject: string;
  grade: string;
  level: LearnLevel | '';
  query: string;
}

export const NO_FILTER: TopicFilter = { subject: '', grade: '', level: '', query: '' };

/** `contentHits`: Themen, deren Pakete geladen und in deren Einträgen die Suche schon gefunden wurde. */
export function filterTopics<T extends Pick<TopicEntry, 'key' | 'subject' | 'grade' | 'topic' | 'nr' | 'parts'>>(topics: readonly T[], filter: TopicFilter, contentHits?: ReadonlySet<string>): T[] {
  const needle = filter.query.trim().toLocaleLowerCase('de');
  return topics.filter(
    (t) =>
      (!filter.subject || t.subject === filter.subject) &&
      (!filter.grade || (filter.grade === '-' ? !t.grade : t.grade === filter.grade)) &&
      (!needle || contentHits?.has(t.key) || `${t.subject} ${t.topic} ${t.nr ?? ''}`.toLocaleLowerCase('de').includes(needle) || t.parts.some((p) => p.items.some((i) => JSON.stringify(i).toLocaleLowerCase('de').includes(needle)))),
  );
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
