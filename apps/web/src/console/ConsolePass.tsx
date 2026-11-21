import { KnsBanner, KnsButton, KnsChoiceRow, KnsEmpty, KnsLinkRow, KnsList, KnsListItem, KnsSection, KnsSplit } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { AccountPanel } from '../components/AccountPanel';
import { AlbumBook } from '../components/AlbumBook';
import { Avatar } from '../components/Avatar';
import { CardBackPicker } from '../components/CardBackPicker';
import { ProfileForm } from '../components/OnlineParts';
import { PlayerPassPanel } from '../components/PlayerPassPanel';
import { RescueHint } from '../components/RescueHint';
import { ShareDialog } from '../components/ShareDialog';
import { StampBook } from '../components/StampBook';
import { TrophyCabinet } from '../components/TrophyCabinet';
import { t } from '../i18n';
import { pinnedList } from '../lib/chronik';
import { hasReplay, loadBookRecent, loadChronik, pinGame, unpinGame } from '../lib/chronikStore';
import { GAME_SERVER } from '../lib/online';
import { saveOwnProfile } from '../lib/playerPass';
import { findGame } from '../lib/registry';
import { paths } from '../lib/router';
import { storage, type Profile } from '../lib/storage';
import { BotRating, OUTCOME_ICON, describe } from '../screens/Pass';
import { ConsoleFrame } from './ConsoleFrame';
import { PASS_TABS, parsePassTab, type PassTab } from './passTabs';

type MessageKey = Parameters<typeof t>[0];

const ICONS: Record<PassTab, string> = { overview: '🪪', stamps: '🔖', trophies: '🏆', album: '🖼️', stats: '📊' };

/** Profil-Kopf: Avatar, Name und „Name ändern“ (bzw. das Formular, solange es noch kein Profil gibt). */
function ProfileHead({ profile, onSaved }: { profile: Profile | null; onSaved: (profile: Profile) => void }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <KnsSection title={t('online.profile')}>
        <div className="kns-pass-embed kns-pass-form">
          <ProfileForm
            initial={profile}
            submitLabel="OK"
            onSave={(next) => {
              saveOwnProfile(next);
              onSaved(next);
              setEditing(false);
            }}
          />
        </div>
      </KnsSection>
    );
  }
  return (
    <div className="kns-pass-head">
      <span className="kns-pass-avatar" aria-hidden="true">
        {profile ? <Avatar value={profile.avatar} /> : '🙂'}
      </span>
      <div className="kns-pass-name">
        <h1 className="kns-title">{profile ? profile.name : t('console.pass.noProfile')}</h1>
      </div>
      <KnsButton variant={profile ? 'secondary' : 'primary'} onClick={() => setEditing(true)}>
        ✏️ {profile ? t('online.name') : t('console.pass.chooseName')}
      </KnsButton>
    </div>
  );
}

function Chronik() {
  const [version, setVersion] = useState(0);
  const [gameFilter, setGameFilter] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const chronik = loadChronik();
  const pinnedIds = new Set(pinnedList(chronik).map((item) => item.id));
  const rows = useMemo(() => {
    const recent = loadBookRecent();
    const ids = new Set(recent.map((game) => game.id));
    const extra = pinnedList(loadChronik()).flatMap((item) => (item.game && !ids.has(item.id) ? [item.game] : []));
    return [...recent, ...extra].sort((a, b) => b.endedAt - a.endedAt);
  }, [version]);
  const gameIds = [...new Set(rows.map((game) => game.gameId))];
  const shown = gameFilter ? rows.filter((game) => game.gameId === gameFilter) : rows;
  const nameOf = (id: string) => findGame(id)?.name ?? id;
  return (
    <KnsSection title={t('pass.chronik')} hint={t('pass.chronik.intro')}>
      {gameIds.length > 1 && (
        <KnsChoiceRow label={t('pass.chronik.filter')} value={gameFilter} mode="dialog" onChange={setGameFilter} choices={[{ value: '', label: t('pass.chronik.all') }, ...gameIds.map((id) => ({ value: id, label: nameOf(id) }))]} />
      )}
      <div className="kns-pass-list">
        {shown.length === 0 ? (
          <KnsEmpty icon="📖" title={t('pass.chronik.empty')} />
        ) : (
          <KnsList>
            {shown.map((game) => {
              const pinned = pinnedIds.has(game.id);
              const when = new Date(game.endedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
              const meta = [when, t(`pass.chronik.mode.${game.mode}` as MessageKey), describe(game), pinned ? `📌 ${t('pass.chronik.pinned')} · ${hasReplay(game.id) ? t('pass.chronik.replay') : t('pass.chronik.noReplay')}` : '']
                .filter(Boolean)
                .join(' · ');
              return (
                <KnsListItem
                  key={game.id}
                  leading={OUTCOME_ICON[game.outcome]}
                  title={`${nameOf(game.gameId)} · ${t(`pass.chronik.${game.outcome}` as MessageKey)}${game.score !== undefined ? ` · ${game.score}` : ''}`}
                  meta={meta}
                  actions={
                    <KnsButton
                      variant="quiet"
                      aria-label={`${pinned ? t('pass.chronik.unpin') : t('pass.chronik.pin')}: ${nameOf(game.gameId)}`}
                      aria-pressed={pinned}
                      onClick={() => {
                        setMessage(null);
                        if (pinned) unpinGame(game.id);
                        else {
                          const result = pinGame(game);
                          if (!result.ok) setMessage(t(result.reason === 'limit' ? 'pass.chronik.limit' : 'pass.chronik.size'));
                        }
                        setVersion((v) => v + 1);
                      }}
                    >
                      {pinned ? '📍' : '📌'}
                    </KnsButton>
                  }
                />
              );
            })}
          </KnsList>
        )}
        {message && <KnsBanner tone="danger">{message}</KnsBanner>}
      </div>
    </KnsSection>
  );
}

/**
 * Pass der Konsole (#644, U9), Muster „Profil“: Kopf mit Avatar und Name, darunter Kategorien Übersicht, Stempel,
 * Pokale, Album und Statistik. Stempelheft, Pokalschrank, Album, Kartenrücken und Bot-Wertung sind die Bausteine
 * der klassischen Seite (`screens/Pass.tsx`) und eingebettet; die Chronik ist eine `KnsList`.
 */
export function ConsolePass({ tab }: { tab?: string }) {
  const [profile, setProfile] = useState<Profile | null>(() => storage.loadProfile());
  const [current, setCurrent] = useState<PassTab>(() => parsePassTab(tab));
  const select = (id: string) => {
    const next = parsePassTab(id);
    setCurrent(next);
    window.history.replaceState(window.history.state, '', `${paths.pass}?reiter=${next}`);
  };
  return (
    <ConsoleFrame tab="pass">
      <div className="kns-page">
        <ProfileHead profile={profile} onSaved={setProfile} />
        <KnsSplit label={t('console.pass.tabs')} nav={PASS_TABS.map((id) => ({ id, icon: ICONS[id], label: t(`console.pass.tab.${id}` as MessageKey) }))} current={current} onSelect={select}>
          <div className="kns-pass">
            {current === 'overview' && (
              <>
                <div className="kns-pass-embed">
                  <RescueHint />
                  <ShareDialog online={Boolean(GAME_SERVER)} />
                </div>
                <KnsSection>
                  <KnsLinkRow label={`📚 ${t('console.pass.packages')}`} href={paths.library} />
                  {GAME_SERVER && <KnsLinkRow label={`🔐 ${t('console.pass.account')}`} hint={t('console.pass.accountHint')} href={paths.account} />}
                </KnsSection>
              </>
            )}
            {current === 'stamps' && (
              <div className="kns-pass-embed">
                <StampBook />
              </div>
            )}
            {current === 'trophies' && (
              <div className="kns-pass-embed">
                <TrophyCabinet />
              </div>
            )}
            {current === 'album' && (
              <div className="kns-pass-embed">
                <AlbumBook />
                <CardBackPicker />
              </div>
            )}
            {current === 'stats' && (
              <>
                <Chronik />
                <div className="kns-pass-embed">
                  <BotRating />
                </div>
              </>
            )}
          </div>
        </KnsSplit>
      </div>
    </ConsoleFrame>
  );
}

/** Unterreiter „Konto“ (#644): Anmeldung, Geräte und Sicherheit des Passes. */
export function ConsoleAccount() {
  const [, setVersion] = useState(0);
  return (
    <ConsoleFrame tab="pass">
      <div className="kns-page">
        <header className="kns-page-head">
          <div className="kns-page-heading">
            <h1 className="kns-title">{t('console.pass.account')}</h1>
            <p className="kns-page-sub">{t('console.pass.accountHint')}</p>
          </div>
        </header>
        {GAME_SERVER ? (
          <div className="kns-pass-embed">
            <AccountPanel />
            <PlayerPassPanel onChange={() => setVersion((v) => v + 1)} />
          </div>
        ) : (
          <KnsEmpty icon="🔐" title={t('online.unavailable')} />
        )}
      </div>
    </ConsoleFrame>
  );
}
