import { askConfirm, KnsBanner, KnsEmpty, KnsLinkRow, KnsSection, KnsSplit, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { claimQuest, payClaimed, type QuestPayout } from '../../lib/questRewards';
import { useQuestEntries, type QuestEntry } from '../../lib/questSources';
import { hasOpenHomeQuest } from '../../lib/homeQuests';
import { useHome } from '../../lib/homeQuestStore';
import { setQuestsHidden, useQuests } from '../../lib/questStore';
import { passBook } from '../../lib/passes';
import { paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { QUEST_PAGES, backzeitNote, doneEntries, parseQuestPage, plainOpenEntries, rewardLabel, todayEntries, type QuestPage } from './questBook';
import { QuestDoneList, QuestOpenList } from './QuestLists';
import { OpenChainList, unfinishedChains } from './OpenChains';
import { useChains } from '../../lib/raetsel';
import { QuestSeasons, QuestToday } from './QuestTimed';
import { CustomQuestPage } from './CustomQuestPage';
import { RiddlePage } from './RiddlePage';
import { StoryPage } from './StoryPage';
import { StandPlayer } from './StandPlayer';

type MessageKey = Parameters<typeof t>[0];

const ICONS: Record<QuestPage, string> = { open: '📜', geschichten: '📚', raetsel: '🔑', stand: '✴', eigene: '✏️', done: '✅' };

/**
 * Quest-Buch (#1652, Vorhaben #1648): ein Buch mit den Seiten Offen, Geschichten (#2452) und Geschafft. Stempel und
 * Pokale stehen im Stickerbuch des Passes (Link oben). Ist das Buch ausgeblendet (Einstellung des Passes),
 * steht hier nur der Schalter zum Einblenden. Nichts verfällt und nichts zählt herunter.
 */
export function ConsoleQuestBook({ tab, chain, quest }: { tab?: string; chain?: string; quest?: string }) {
  const state = useQuests();
  const home = useHome();
  const entries = useQuestEntries();
  const [current, setCurrent] = useState<QuestPage>(() => parseQuestPage(tab));
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Meldungen stehen oben auf der Seite, geklickt wird oft weiter unten: ins Bild holen, damit niemand sie übersieht.
  const messages = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (problem || notice) messages.current?.scrollIntoView?.({ block: 'nearest' });
  }, [problem, notice]);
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
    finish(claimQuest(entry.def, index));
  };
  const collect = async (entry: QuestEntry) => {
    const reward = entry.def.rewards?.[0];
    if (!reward) return;
    const ok = await askConfirm({ title: t('quests.collectAsk', { text: rewardLabel(reward) }), text: t('quests.collectAskText') });
    if (!ok) return;
    finish(claimQuest(entry.def, 0));
  };
  /** Nach dem Auszahlen: bei Backzeit eine ruhige Meldung, sonst nur ein Hinweis, wenn es nicht geklappt hat. */
  const finish = (payout: QuestPayout | null) => {
    if (!payout) return setProblem(t('quests.chooseFailed'));
    setProblem(null);
    if (payout.reward.kind === 'backzeit') {
      const note = backzeitNote(payout.reward.minutes, payout);
      setNotice(t(`quests.backzeit.${note.key}` as MessageKey, { minutes: note.minutes }));
    } else setNotice(null);
  };
  // Frühere Seite „Stempel und Pokale“ (alte Links): sie ist jetzt das Stickerbuch.
  useEffect(() => {
    if (tab === 'stamps') window.location.replace(`${paths.pass}?reiter=stickers`);
  }, [tab]);
  const hidden = state.hidden === true;
  const now = Date.now();
  const open = plainOpenEntries(entries);
  // Gibt es „Heute“-Aufgaben, braucht „Offen“ den Leerhinweis nicht.
  const hasToday = todayEntries(entries, now).length > 0;
  const done = doneEntries(entries, state.done);
  const chains = unfinishedChains(useChains());
  return (
    <ConsoleFrame tab="learn">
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
              <KnsLinkRow label={`📖 ${t('quests.stickerbook')}`} hint={t('quests.stickerbookHint')} href={`${paths.pass}?reiter=stickers`} />
              {passBook.activeIsGuest() && <KnsBanner tone="info" title={t('quests.guest')} />}
              <div ref={messages} className="kns-quest-messages">
                {problem && <KnsBanner tone="info" title={problem} onClose={() => setProblem(null)} />}
                {notice && <KnsBanner tone="info" title={notice} onClose={() => setNotice(null)} />}
              </div>
              {current === 'open' && (
                <>
                  {home.firstTask && hasOpenHomeQuest(home, state.done) && <KnsBanner tone="info" title={t('quests.homeFirst.banner')} />}
                  <QuestToday entries={entries} now={now} onProblem={setProblem} />
                  <QuestSeasons entries={entries} now={now} onProblem={setProblem} />
                  {(open.length > 0 || (!hasToday && chains.length === 0)) && <QuestOpenList entries={open} onProblem={setProblem} />}
                  <OpenChainList chains={chains} />
                </>
              )}
              {current === 'geschichten' && <StoryPage />}
              {current === 'raetsel' && <RiddlePage chain={chain} />}
              {current === 'stand' && <StandPlayer />}
              {current === 'eigene' && <CustomQuestPage quest={quest} />}
              {current === 'done' && <QuestDoneList entries={done} done={state.done} claimed={state.claimed} onChoose={(entry, index) => void choose(entry, index)} onCollect={(entry) => void collect(entry)} onProblem={setProblem} />}
            </div>
          </KnsSplit>
        )}
      </div>
    </ConsoleFrame>
  );
}
