import { type LearnMappings } from '@brett-und-blatt/engine';
import { compareTopics, learnTopics, withoutOfficialCopies, type CatalogTopic, type LearnLevel, type LearnSource, type LearnTopic } from '@brett-und-blatt/ui';

/*
 * Themenliste ohne Pakete: Die offiziellen Themen kommen aus dem vorab gebauten Verzeichnis (`inhalte/themen.json`), Stoff auf dem
 * Gerät (Karteikasten, Anki-Pakete) wird direkt gezählt und dazugelegt. Die Einträge eines Themas lädt erst `useFullTopics`.
 */

/** Ein Thema der Liste. Bei offiziellen Paketen nennen die Teile nur die Herkunft, ihre Einträge fehlen; abgeleitete Zahlen gibt es noch nicht. */
export type TopicSummary = Omit<LearnTopic, 'derived'>;

const OFFICIAL_PREFIX = 'bub:';

const officialPart = (pfad: string): LearnTopic['parts'][number] => ({
  source: { key: `${OFFICIAL_PREFIX}${pfad}`, group: 'Offizielle Pakete', col: { notetypes: [], decks: [], notes: [], cards: [] } as unknown as LearnSource['col'] },
  items: [],
});

/** Pfade der offiziellen Pakete eines Themas. */
export const officialPaths = (topic: Pick<LearnTopic, 'parts'>): string[] => topic.parts.filter((p) => p.source.key.startsWith(OFFICIAL_PREFIX)).map((p) => p.source.key.slice(OFFICIAL_PREFIX.length));

export function topicList(catalog: readonly CatalogTopic[], local: readonly LearnSource[], mappings: LearnMappings, level: LearnLevel | null = null): TopicSummary[] {
  const byKey = new Map<string, TopicSummary>();
  for (const topic of catalog) {
    const stats = level && topic.byLevel ? topic.byLevel[level] : topic;
    if (!stats) continue;
    const { key, subject, grade, nr, packs } = topic;
    const { levels, direct, notes, calm } = stats;
    byKey.set(key, { key, subject, grade, topic: topic.topic, ...(nr ? { nr } : {}), levels, direct, notes, calm, own: false, parts: packs.map(officialPart) });
  }
  // Neben dem offiziellen Thema zählen übernommene Karten nicht noch einmal.
  const added = new Map(learnTopics(local.map(withoutOfficialCopies), mappings, level, { counts: false }).map((t) => [t.key, t]));
  for (const mine of learnTopics(local, mappings, level, { counts: false })) {
    const { derived: _derived, ...summary } = mine;
    const other = byKey.get(mine.key);
    if (!other) {
      byKey.set(mine.key, summary);
      continue;
    }
    const extra = added.get(mine.key);
    const direct = { ...other.direct };
    for (const [kind, n] of Object.entries(extra?.direct ?? {}) as [keyof typeof direct, number][]) direct[kind] = (direct[kind] ?? 0) + n;
    byKey.set(mine.key, {
      ...other,
      ...(!other.nr && mine.nr ? { nr: mine.nr } : {}),
      levels: (['g', 'm', 'e'] as const).filter((l) => other.levels.includes(l) || mine.levels.includes(l)),
      direct,
      notes: other.notes + (extra?.notes ?? 0),
      calm: other.calm && mine.calm,
      own: mine.own,
      parts: [...mine.parts, ...other.parts],
    });
  }
  return [...byKey.values()].sort(compareTopics);
}
