import { KnsEmpty, KnsList, KnsSection } from '@brett-und-blatt/ui';
import { t } from '../../i18n';
import type { QuestEntry } from '../../lib/questSources';
import { QuestRow } from './QuestLists';
import { seasonGroups, todayEntries } from './questBook';

/*
 * Abschnitte „Heute“ und „Zeit der Feste“ des Quest-Buchs (Q7, #1659) aus den vorhandenen Bausteinen. Beide sind Angebote: keine
 * Zähler über Tage, keine Folgen, nichts verfällt. Die Zeilen sind dieselben wie in „Offen“ (Steuerkreuz und A, Ziele ab 44 px).
 */

const date = (at: number) => new Date(at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });

/** „Heute“: die Quest des Tages und der Woche. */
export function QuestToday({ entries, now, onProblem }: { entries: readonly QuestEntry[]; now: number; onProblem: (text: string | null) => void }) {
  const today = todayEntries(entries, now);
  if (today.length === 0) return null;
  return (
    <KnsSection title={`☀️ ${t('quests.today.title')}`} hint={t('quests.today.hint')}>
      <KnsList>
        {today.map((entry) => (
          <QuestRow key={entry.def.id} entry={entry} onProblem={onProblem} />
        ))}
      </KnsList>
    </KnsSection>
  );
}

/** „Zeit der Feste“: laufende Festzeiten mit ihren Quests; sonst ein ruhiger Hinweis auf die nächste. */
export function QuestSeasons({ entries, now, onProblem }: { entries: readonly QuestEntry[]; now: number; onProblem: (text: string | null) => void }) {
  const { current, next } = seasonGroups(entries, now);
  if (current.length === 0) {
    return (
      <KnsEmpty icon="🎉" title={t('quests.fest.title')} text={next ? t('quests.fest.none', { name: next.season.name, date: date(next.from) }) : t('quests.fest.nothing')} />
    );
  }
  return (
    <>
      {current.map(({ span, entries: list }) => (
        <KnsSection key={`${span.season.id}-${span.year}`} title={`${span.season.emoji} ${span.season.name}`} hint={t('quests.fest.hint', { text: span.season.text, date: date(span.until) })}>
          <KnsList>
            {list.map((entry) => (
              <QuestRow key={entry.def.id} entry={entry} onProblem={onProblem} />
            ))}
          </KnsList>
        </KnsSection>
      ))}
    </>
  );
}
