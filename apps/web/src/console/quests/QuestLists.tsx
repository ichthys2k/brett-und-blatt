import { KnsEmpty, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import type { ReactNode } from 'react';
import { t } from '../../i18n';
import type { QuestEntry } from '../../lib/questSources';
import { rewardsText } from './questBook';

/** Die Listen „Offen“ und „Geschafft“ des Quest-Buchs (#1652), getrennt vom Rahmen, damit sie ohne Pass-Seiten rendern. */

const day = (at: number) => new Date(at).toLocaleDateString('de-DE', { dateStyle: 'medium' });

/** Fortschritt eines Ziels als Balken mit Text; der Balken ist nur Zierde, der Text sagt es auch dem Vorleser. */
function GoalLine({ text, n, target }: { text: string; n: number; target: number }) {
  const have = Math.min(n, target);
  const percent = Math.min(100, Math.round((have / target) * 100));
  return (
    <span className="kns-quest-goal">
      <span className="kns-quest-goal-text">
        {have >= target ? '✓ ' : '○ '}
        {text} · {t('quests.goalOf', { n: have, target })}
      </span>
      <span className="kns-level-bar kns-quest-bar" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </span>
    </span>
  );
}

function entryMeta(entry: QuestEntry, doneAt: number | undefined): ReactNode {
  const { def, view } = entry;
  const reward = rewardsText(def);
  return (
    <span className="kns-quest-meta">
      {def.binding && <span className="kns-quest-binding">🔔 {def.binding.label}</span>}
      {def.giver && !def.binding && <span>{def.giver}</span>}
      {def.text && <span>{def.text}</span>}
      {view.goals.map((goal) => (
        <GoalLine key={goal.id} text={goal.text} n={goal.n} target={goal.target} />
      ))}
      {view.status === 'locked' && <span>{t('quests.locked')}</span>}
      {reward && <span>{t(reward.choice ? 'quests.choice' : 'quests.reward', { text: reward.text })}</span>}
      {view.status === 'done' && <span>{doneAt ? t('quests.doneOn', { date: day(doneAt) }) : t('quests.doneNoDate')}</span>}
    </span>
  );
}

/** Eine Quest als Zeile; „Los“ gibt es nur, wo die Quest einen Einstieg hat (Klassenaufgaben). */
export function QuestRow({ entry, doneAt, onProblem }: { entry: QuestEntry; doneAt?: number; onProblem: (text: string | null) => void }) {
  const { def, view, start } = entry;
  const canStart = Boolean(start) && view.status === 'open';
  const label = `${def.title}: ${view.goals.map((g) => `${g.text}, ${t('quests.goalOf', { n: Math.min(g.n, g.target), target: g.target })}`).join('; ')}`;
  return (
    <KnsListItem
      title={def.title}
      leading={view.status === 'done' ? '✅' : def.binding ? '🔔' : '📜'}
      meta={entryMeta(entry, doneAt)}
      label={label}
      focusId={`quest:${def.id}`}
      {...(canStart ? { trailing: `${t('quests.go')} ›`, onActivate: () => void Promise.resolve(start?.()).then((problem) => onProblem(problem ?? null)) } : {})}
    />
  );
}


export function QuestOpenList({ entries, onProblem }: { entries: readonly QuestEntry[]; onProblem: (text: string | null) => void }) {
  if (entries.length === 0) return <KnsEmpty icon="📜" title={t('quests.empty.open')} text={t('quests.empty.openText')} />;
  return (
    <KnsSection title={`📜 ${t('quests.tab.open')}`}>
      <KnsList>
        {entries.map((entry) => (
          <QuestRow key={entry.def.id} entry={entry} onProblem={onProblem} />
        ))}
      </KnsList>
    </KnsSection>
  );
}

export function QuestDoneList({ entries, done, onProblem }: { entries: readonly QuestEntry[]; done: Readonly<Record<string, number>>; onProblem: (text: string | null) => void }) {
  if (entries.length === 0) return <KnsEmpty icon="✅" title={t('quests.empty.done')} text={t('quests.empty.doneText')} />;
  return (
    <KnsSection title={`✅ ${t('quests.tab.done')}`}>
      <KnsList>
        {entries.map((entry) => (
          <QuestRow key={entry.def.id} entry={entry} {...(done[entry.def.id] ? { doneAt: done[entry.def.id] } : {})} onProblem={onProblem} />
        ))}
      </KnsList>
    </KnsSection>
  );
}
