import { sound } from '../lib/sound';
import { KnsBanner, KnsButton, useInputContext } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { t } from '../i18n';
import { applyUpdateNow, useUpdateReady } from '../lib/appUpdate';
import { formatDuration } from '@brett-und-blatt/brezelbach';
import { unseenSummary, useMissionRewards } from '../lib/missionRewards';
import { checkNotice, type RewardNotice } from '../lib/rewards';
import { loadQuests, onQuestCompleted, questDefsNow, takeCompletedQuests } from '../lib/questStore';
import { navigate, paths, useRoute } from '../lib/router';
import { dismissStorageFull, useStorageFull } from '../lib/storageFull';
import { FriendInvites } from './FriendInvites';
import { PassDeletedNotice, PassDeletionNotice, PassGoneNotice } from './pass/PassNotices';

/** Höchstens so viele Meldungen gleichzeitig; weitere warten, bis eine geschlossen ist. */
export const NOTICES_MAX = 3;

/** Routen, auf denen der gesammelte Stufen-Hinweis erscheinen darf (nie mitten in einer Partie). */
const REWARD_ROUTES = new Set(['menu', 'home', 'pass']);

/** Routen, auf denen der Hinweis auf Backzeit für Missionen erscheint (nie mitten in einer Partie, nicht im Dorf selbst). */
const MISSION_ROUTES = new Set(['menu', 'home', 'pass', 'redeem', 'connect']);

/** Keine Einladungen mitten in einer Partie, an einem Tisch oder auf Bildschirmen für alle. */
const NO_INVITE_ROUTES = new Set(['play', 'room', 'display', 'tournament', 'tournamentBeamer', 'tournamentEmbed', 'series', 'seriesEmbed']);

/** Sagt eine neu erschienene Meldung einmal an (Screenreader), ohne den Fokus zu nehmen. */
function useAnnounceOnce(text: string | null) {
  const ctx = useInputContext();
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (!text || said.current === text) return;
    said.current = text;
    ctx?.announce(text);
  }, [text, ctx]);
}

function StorageFullNotice() {
  useAnnounceOnce(t('storage.full'));
  return (
    <KnsBanner tone="danger" title={t('storage.full.title')} onClose={dismissStorageFull}>
      <p>{t('storage.full')}</p>
    </KnsBanner>
  );
}

function UpdateNotice() {
  useAnnounceOnce(t('update.available'));
  return (
    <KnsBanner
      tone="info"
      action={
        <KnsButton variant="primary" onClick={applyUpdateNow}>
          {t('update.apply')}
        </KnsButton>
      }
    >
      <p>{t('update.available')}</p>
    </KnsBanner>
  );
}

function RewardNoticeBanner({ notice, onClose }: { notice: RewardNotice; onClose: () => void }) {
  useAnnounceOnce(notice.text);
  return (
    <KnsBanner
      tone="success"
      title={`🏅 ${notice.title}`}
      onClose={onClose}
      action={
        <KnsButton
          variant="primary"
          onClick={() => {
            onClose();
            navigate(paths.pass);
          }}
        >
          {t('console.notice.toPass')}
        </KnsButton>
      }
    >
      <p>{notice.text}</p>
    </KnsBanner>
  );
}

/** Backzeit für Missionen ist angekommen (im Hintergrund gebucht); eingesammelt wird in Brezelbach. */
function MissionNotice({ minutes, onClose }: { minutes: number; onClose: () => void }) {
  const text = `✴ ${formatDuration(minutes * 60)} Backzeit sind in deinem Dorf angekommen`;
  useAnnounceOnce(text);
  return (
    <KnsBanner
      tone="success"
      title={text}
      onClose={onClose}
      action={
        <KnsButton
          variant="primary"
          onClick={() => {
            onClose();
            navigate(paths.brezelbach);
          }}
        >
          Zum Dorf
        </KnsButton>
      }
    >
      <p>Belohnung für deine Mission zu Hause – sammle sie in Mutschelland ein!</p>
    </KnsBanner>
  );
}

/** Ruhiger Hinweis, dass eine Quest geschafft ist (#1652): kein Vollbild, kein Klang, kein Fokus. */
function QuestNotice({ titles, onClose }: { titles: string[]; onClose: () => void }) {
  // Mehrere auf einmal als eine Meldung: Gestapelt verdecken sie am Handy das Siegerfenster samt „Revanche“.
  const text = titles.length === 1 ? t('quests.notice', { title: titles[0]! }) : t('quests.notice.many', { count: titles.length });
  useAnnounceOnce(text);
  return (
    <KnsBanner
      tone="success"
      title={`📜 ${text}`}
      onClose={onClose}
      action={
        <KnsButton
          variant="primary"
          onClick={() => {
            onClose();
            navigate(paths.quests);
          }}
        >
          {t('quests.notice.open')}
        </KnsButton>
      }
    >
      {titles.length > 1 ? <p>{titles.join(' · ')}</p> : null}
    </KnsBanner>
  );
}

/** Neu geschaffte Quests des aktiven Passes als Titel; bei ausgeblendetem Quest-Buch bleibt es still. */
function useQuestNotices(): { titles: string[]; close: () => void } {
  const [titles, setTitles] = useState<string[]>([]);
  useEffect(() => {
    const collect = () => {
      const ids = takeCompletedQuests();
      if (ids.length === 0 || loadQuests().hidden === true) return;
      const defs = questDefsNow();
      const found = ids.flatMap((id) => defs.find((def) => def.id === id)?.title ?? []);
      if (found.length > 0) sound.play('ui-holz-belohnung');
      if (found.length > 0) setTitles((prev) => [...prev, ...found.filter((title) => !prev.includes(title))]);
    };
    collect();
    return onQuestCompleted(collect);
  }, []);
  return { titles, close: () => setTitles([]) };
}

/**
 * Gemeinsamer Meldungsstapel der Konsole (#653, U15): oben rechts (Hochformat: oben über die Breite), höchstens
 * drei Meldungen, weitere warten. Meldungen nehmen nie den Fokus; ihre Knöpfe erreicht man mit dem Steuerkreuz.
 * Wann eine Meldung erscheint, entscheiden weiter `lib/appUpdate.ts` und `lib/rewards.ts`.
 */
export function ConsoleNotices() {
  const route = useRoute();
  const updateReady = useUpdateReady();
  const storageFull = useStorageFull();
  const [reward, setReward] = useState<RewardNotice | null>(null);
  const mission = unseenSummary(useMissionRewards());
  const missionKey = mission.ids.join(',');
  const quests = useQuestNotices();
  const [missionClosed, setMissionClosed] = useState('');
  // Nur einmal beim Start prüfen (wie `RewardBanner`); im StrictMode findet der zweite Aufruf nichts mehr.
  useEffect(() => {
    const found = checkNotice('start');
    if (found) setReward(found);
  }, []);

  const notices: ReactElement[] = [];
  if (storageFull) notices.push(<StorageFullNotice key="storage-full" />);
  if (updateReady) notices.push(<UpdateNotice key="update" />);
  if (mission.count > 0 && missionClosed !== missionKey && MISSION_ROUTES.has(route.name)) notices.push(<MissionNotice key="mission" minutes={mission.minutes} onClose={() => setMissionClosed(missionKey)} />);
  if (quests.titles.length > 0) notices.push(<QuestNotice key="quests" titles={quests.titles} onClose={quests.close} />);
  if (reward && REWARD_ROUTES.has(route.name)) notices.push(<RewardNoticeBanner key="reward" notice={reward} onClose={() => setReward(null)} />);

  return (
    <div className="kns-notices" role="region" aria-label={t('console.notice.region')}>
      <PassGoneNotice />
      {!NO_INVITE_ROUTES.has(route.name) && <FriendInvites />}
      {!NO_INVITE_ROUTES.has(route.name) && <PassDeletedNotice />}
      {!NO_INVITE_ROUTES.has(route.name) && <PassDeletionNotice quiet={route.name === 'pass'} />}
      {notices.slice(0, NOTICES_MAX)}
    </div>
  );
}
