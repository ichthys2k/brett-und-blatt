import { EMPTY_PICTURES } from '../pictures';
import { KnsButton, KnsEmpty, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import type { ReactNode } from 'react';
import { t } from '../../i18n';
import { backzeitWaits } from '../../lib/questRewards';
import type { QuestEntry } from '../../lib/questSources';
import { choosableEntries, chosenText, collectableEntries, rewardLabel, questLockHref, questMeadowHref, questStandHref, questWorldHref, rewardsText } from './questBook';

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

function entryMeta(entry: QuestEntry, doneAt: number | undefined, claimed: number | undefined): ReactNode {
  const { def, view } = entry;
  const reward = rewardsText(def);
  const chosen = chosenText(def, claimed);
  return (
    <span className="kns-quest-meta">
      {def.binding && <span className="kns-quest-binding">🔔 {def.binding.label}</span>}
      {def.giver && !def.binding && <span>{def.giver}</span>}
      {def.text && <span>{def.text}</span>}
      {view.goals.map((goal) => (
        <GoalLine key={goal.id} text={goal.text} n={goal.n} target={goal.target} />
      ))}
      {view.status === 'locked' && <span>{t('quests.locked')}</span>}
      {chosen && <span>{t(def.rewardChoice ? 'quests.chosen' : 'quests.collected', { text: chosen })}</span>}
      {reward && !chosen && <span>{t(reward.choice ? 'quests.choice' : 'quests.reward', { text: reward.text })}</span>}
      {view.status === 'done' && <span>{doneAt ? t('quests.doneOn', { date: day(doneAt) }) : t('quests.doneNoDate')}</span>}
    </span>
  );
}

/** Eine Quest als Zeile; „Los“ gibt es nur, wo die Quest einen Einstieg hat (Klassenaufgaben), „Zur Welt“ bei offenen Quests mit Welt-Ziel (Q5.2, #1687). */
export function QuestRow({ entry, doneAt, claimed, onProblem }: { entry: QuestEntry; doneAt?: number; claimed?: number; onProblem: (text: string | null) => void }) {
  const { def, view, start } = entry;
  const canStart = Boolean(start) && view.status === 'open';
  // Eine Quest hat entweder einen Einstieg (Klassenaufgabe) oder ein Welt-Ziel; „Zur Welt“ ist eine Adresse, kein Fenster.
  const worldHref = canStart ? null : questWorldHref(entry);
  const lockHref = canStart || worldHref ? null : questLockHref(entry);
  const standHref = canStart || worldHref || lockHref ? null : questStandHref(entry);
  const meadowHref = canStart || worldHref || lockHref || standHref ? null : questMeadowHref(entry);
  const label = `${def.title}: ${view.goals.map((g) => `${g.text}, ${t('quests.goalOf', { n: Math.min(g.n, g.target), target: g.target })}`).join('; ')}`;
  return (
    <KnsListItem
      title={def.title}
      leading={view.status === 'done' ? '✅' : def.binding ? '🔔' : '📜'}
      meta={entryMeta(entry, doneAt, claimed)}
      label={label}
      focusId={`quest:${def.id}`}
      {...(canStart ? { trailing: `${t('quests.go')} ›`, onActivate: () => void Promise.resolve(start?.()).then((problem) => onProblem(problem ?? null), () => onProblem(t('quests.startFailed'))) } : {})}
      {...(worldHref ? { trailing: `${t('quests.toWorld')} ›`, href: worldHref } : {})}
      {...(lockHref ? { trailing: `${t('quests.toLocks')} ›`, href: lockHref } : {})}
      {...(meadowHref ? { trailing: `${t('quests.toMeadow')} ›`, href: meadowHref } : {})}
      {...(standHref ? { trailing: `${t('quests.toStand')} ›`, href: standHref } : {})}
    />
  );
}


export function QuestOpenList({ entries, onProblem }: { entries: readonly QuestEntry[]; onProblem: (text: string | null) => void }) {
  if (entries.length === 0) return <KnsEmpty image={EMPTY_PICTURES.keineQuests} title={t('quests.empty.open')} text={t('quests.empty.openText')} />;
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

/** Auswahl der Belohnung: je fertiger Quest ohne Wahl drei Knöpfe. Die Wahl gilt nur einmal (Bestätigung in `onChoose`). */
export function QuestChoices({ entries, onChoose }: { entries: readonly QuestEntry[]; onChoose: (entry: QuestEntry, index: number) => void }) {
  if (entries.length === 0) return null;
  return (
    <>
      {entries.map((entry) => (
        <KnsSection key={entry.def.id} title={`🎁 ${t('quests.choose')}: ${entry.def.title}`} hint={t('quests.chooseHint')}>
          <div className="kns-quest-choices" role="group" aria-label={`${t('quests.choose')}: ${entry.def.title}`}>
            {(entry.def.rewards ?? []).map((reward, index) => (
              <KnsButton key={index} variant="secondary" size="l" onClick={() => onChoose(entry, index)}>
                {rewardLabel(reward)}
              </KnsButton>
            ))}
          </div>
        </KnsSection>
      ))}
    </>
  );
}

/** Feste Belohnung abholen: je fertiger Quest ein Knopf. Das Abholen gilt nur einmal (Bestätigung in `onCollect`). */
export function QuestCollect({ entries, onCollect }: { entries: readonly QuestEntry[]; onCollect: (entry: QuestEntry) => void }) {
  if (entries.length === 0) return null;
  return (
    <>
      {entries.map((entry) => {
        const first = entry.def.rewards?.[0];
        // Passt die Backzeit heute nicht in die Tagesration, bleibt sie bereit: ein ruhiger Hinweis statt des Standardtexts (Q2.4).
        const waits = first?.kind === 'backzeit' && backzeitWaits(first.minutes, entry.def.id);
        return (
          <KnsSection key={entry.def.id} title={`🎁 ${t('quests.collect')}: ${entry.def.title}`} hint={waits ? t('quests.collectWaits') : t('quests.fixedHint')}>
            <div className="kns-quest-choices" role="group" aria-label={`${t('quests.collect')}: ${entry.def.title}`}>
              {(entry.def.rewards ?? []).map((reward, index) => (
                <KnsButton key={index} variant="secondary" size="l" onClick={() => onCollect(entry)}>
                  {rewardLabel(reward)}
                </KnsButton>
              ))}
            </div>
          </KnsSection>
        );
      })}
    </>
  );
}

export function QuestDoneList({
  entries,
  done,
  claimed = {},
  onChoose,
  onCollect,
  onProblem,
}: {
  entries: readonly QuestEntry[];
  done: Readonly<Record<string, number>>;
  claimed?: Readonly<Record<string, number>>;
  onChoose?: (entry: QuestEntry, index: number) => void;
  onCollect?: (entry: QuestEntry) => void;
  onProblem: (text: string | null) => void;
}) {
  if (entries.length === 0) return <KnsEmpty image={EMPTY_PICTURES.sammelbuchLeer} title={t('quests.empty.done')} text={t('quests.empty.doneText')} />;
  return (
    <>
      {onChoose && <QuestChoices entries={choosableEntries(entries, claimed)} onChoose={onChoose} />}
      {onCollect && <QuestCollect entries={collectableEntries(entries, claimed)} onCollect={onCollect} />}
      <KnsSection title={`✅ ${t('quests.tab.done')}`}>
        <KnsList>
          {entries.map((entry) => (
            <QuestRow key={entry.def.id} entry={entry} {...(done[entry.def.id] ? { doneAt: done[entry.def.id] } : {})} {...(claimed[entry.def.id] !== undefined ? { claimed: claimed[entry.def.id] } : {})} onProblem={onProblem} />
          ))}
        </KnsList>
      </KnsSection>
    </>
  );
}
