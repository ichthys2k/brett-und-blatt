import { askConfirm, KnsBanner, KnsEmpty, KnsSection, KnsSplit, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { chooseQuestReward, payClaimed } from '../../lib/questRewards';
import { useQuestEntries, type QuestEntry } from '../../lib/questSources';
import { setQuestsHidden, useQuests } from '../../lib/questStore';
import { paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { ConsoleStamps, ConsoleTrophies } from '../pass/PassRewards';
import { QUEST_PAGES, doneEntries, openEntries, parseQuestPage, rewardLabel, type QuestPage } from './questBook';
import { QuestDoneList, QuestOpenList } from './QuestLists';

type MessageKey = Parameters<typeof t>[0];

const ICONS: Record<QuestPage, string> = { open: '📜', stamps: '🔖', done: '✅' };

/**
 * Quest-Buch (#1652, Vorhaben #1648): ein Buch mit den Seiten Offen, Stempel und Pokale und Geschafft. Die Seite
 * „Stempel und Pokale“ zeigt die vorhandenen Anzeigen des Passes. Ist das Buch ausgeblendet (Einstellung des Passes),
 * steht hier nur der Schalter zum Einblenden. Nichts verfällt und nichts zählt herunter.
 */
export function ConsoleQuestBook({ tab }: { tab?: string }) {
  const state = useQuests();
  const entries = useQuestEntries();
  const [current, setCurrent] = useState<QuestPage>(() => parseQuestPage(tab));
  const [problem, setProblem] = useState<string | null>(null);
  const select = (id: string) => {
    const next = parseQuestPage(id);
    setCurrent(next);
    window.history.replaceState(window.history.state, '', `${paths.quests}?seite=${next}`);
  };
  // Gewählte Teile, die auf diesem Gerät noch fehlen (Abgleich, Absturz zwischen Wahl und Gutschrift), nachholen.
  useEffect(() => {
    payClaimed(state);
  }, [state]);
  const choose = async (entry: QuestEntry, index: number) => {
    const reward = entry.def.rewards?.[index];
    if (!reward) return;
    const ok = await askConfirm({ title: t('quests.chooseAsk', { text: rewardLabel(reward) }), text: t('quests.chooseAskText') });
    if (!ok) return;
    setProblem(chooseQuestReward(entry.def, index) ? null : t('quests.chooseFailed'));
  };
  const hidden = state.hidden === true;
  const open = openEntries(entries);
  const done = doneEntries(entries, state.done);
  return (
    <ConsoleFrame tab="pass">
      <div className="kns-page kns-quest-book">
        <header className="kns-page-head">
          <div className="kns-page-heading">
            <h1 className="kns-title">📖 {t('console.sub.quests')}</h1>
          </div>
        </header>
        {hidden ? (
          <>
            <KnsEmpty icon="📖" title={t('quests.hidden.title')} text={t('quests.hidden.text')} />
            <KnsSection>
              <KnsToggleRow label={t('quests.show')} checked={false} onChange={() => setQuestsHidden(false)} />
            </KnsSection>
          </>
        ) : (
          <KnsSplit label={t('quests.tabs')} nav={QUEST_PAGES.map((id) => ({ id, icon: ICONS[id], label: t(`quests.tab.${id}` as MessageKey) }))} current={current} onSelect={select}>
            <div className="kns-pass">
              {problem && <KnsBanner tone="danger" title={problem} onClose={() => setProblem(null)} />}
              {current === 'open' && <QuestOpenList entries={open} onProblem={setProblem} />}
              {current === 'stamps' && (
                <>
                  <ConsoleStamps />
                  <ConsoleTrophies />
                </>
              )}
              {current === 'done' && <QuestDoneList entries={done} done={state.done} claimed={state.claimed} onChoose={(entry, index) => void choose(entry, index)} onProblem={setProblem} />}
            </div>
          </KnsSplit>
        )}
      </div>
    </ConsoleFrame>
  );
}
