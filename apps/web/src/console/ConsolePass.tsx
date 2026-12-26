import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsEmpty, KnsLinkRow, KnsList, KnsListItem, KnsSection, KnsSplit, KnsToggleRow } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { withPassPet } from '@brett-und-blatt/engine';
import { PlayerFigure } from '@brett-und-blatt/ui';
import { Avatar } from '../components/Avatar';
import { useFigure } from '../lib/figureStore';
import { ConsolePassSwitch } from './pass/ConsolePassSwitch';
import { useActiveLook } from '../lib/look';
import { ConsoleFigure } from './pass/ConsoleFigure';
import { ConsoleProfileForm } from './ConsoleProfileForm';
import { ConsoleAccountOffer, ConsolePlayerPass } from './pass/PassAccount';
import { ConsoleSecurity, securityGaps } from './pass/PassSecurity';
import { ConsolePassData } from './pass/PassData';
import { t } from '../i18n';
import { pinnedList } from '../lib/chronik';
import { hasReplay, loadBookRecent, loadChronik, pinGame, unpinGame } from '../lib/chronikStore';
import { GAME_SERVER } from '../lib/online';
import { setQuestsHidden, useQuests } from '../lib/questStore';
import { saveOwnProfile } from '../lib/playerPass';
import { findGame } from '../lib/registry';
import { paths } from '../lib/router';
import { storage, type Profile } from '../lib/storage';
import { OUTCOME_ICON, describe } from '../lib/passText';
import { ConsoleAlbum, ConsoleBotRating, ConsoleCardBacks, ConsoleStamps, ConsoleTrophies } from './pass/PassRewards';
import { ConsolePartialPass, ConsoleShare } from './pass/PassShare';
import { ConsoleFrame } from './ConsoleFrame';
import { PASS_TABS, parsePassTab, type PassTab } from './passTabs';

type MessageKey = Parameters<typeof t>[0];

const ICONS: Record<PassTab, string> = { overview: '🪪', stamps: '🔖', trophies: '🏆', album: '🖼️', stats: '📊' };

/**
 * Profil-Kopf: Passbild und Spielfigur mit Begleiter, Name und „Name und Begleiter“ (bzw. das Formular, solange es
 * noch kein Profil gibt). Bild und Figur öffnen zusammen den einen Baukasten (seit 14.12.2026 statt der getrennten
 * Porträtgalerie): Ein neues Tier dort ist sofort Passbild und Begleiter.
 */
function ProfileHead({ profile, onSaved }: { profile: Profile | null; onSaved: (profile: Profile) => void }) {
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const figure = useFigure();
  if (editing) {
    return (
      <ConsoleProfileForm
        initial={profile}
        submitLabel="OK"
        onSave={(next) => {
          saveOwnProfile(next);
          onSaved(next);
          setEditing(false);
        }}
      />
    );
  }
  return (
    <div className="kns-pass-head">
      {profile ? (
        <button type="button" className="kns-pass-me" aria-label={t('figure.companion')} title={t('figure.companion')} onClick={() => setPicking(true)}>
          <span className="kns-pass-avatar" aria-hidden="true">
            <Avatar value={profile.avatar} />
          </span>
          <span className="kns-pass-me-figure" aria-hidden="true">
            <PlayerFigure spec={withPassPet(figure, profile.avatar)} view="all" size="100%" clip="stehen" idle />
          </span>
        </button>
      ) : (
        <span className="kns-pass-avatar" aria-hidden="true">
          🙂
        </span>
      )}
      <div className="kns-pass-name">
        <h1 className="kns-title">{profile ? profile.name : t('console.pass.noProfile')}</h1>
      </div>
      <KnsButton variant={profile ? 'secondary' : 'primary'} onClick={() => setEditing(true)}>
        ✏️ {profile ? t('console.pass.editProfile') : t('console.pass.chooseName')}
      </KnsButton>
      {profile && picking && (
        <ConsoleFigure
          name={profile.name}
          avatar={profile.avatar}
          start="tier"
          onClose={() => setPicking(false)}
          onAvatar={(avatar) => {
            const next = { ...profile, avatar };
            saveOwnProfile(next);
            onSaved(next);
          }}
        />
      )}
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
 * Pokale, Album und Statistik. Stempel, Pokale, Album, Kartenrücken, Bot-Wertung, Teilen und Rettungskarte sind
 * seit dem Neubau Konsolen-Teile (`console/pass/`); die Chronik ist eine `KnsList`.
 */
export function ConsolePass({ tab }: { tab?: string }) {
  const [profile, setProfile] = useState<Profile | null>(() => storage.loadProfile());
  const [current, setCurrent] = useState<PassTab>(() => parsePassTab(tab));
  // Aussehen „Sticker“: Oben rechts führt das eigene Bild hierher, „Wer spielt?“ steht deshalb im Pass.
  const sticker = useActiveLook() === 'sticker';
  const [switching, setSwitching] = useState(false);
  const select = (id: string) => {
    const next = parsePassTab(id);
    setCurrent(next);
    window.history.replaceState(window.history.state, '', `${paths.pass}?reiter=${next}`);
  };
  return (
    <ConsoleFrame tab="me">
      <div className="kns-page">
        <ProfileHead profile={profile} onSaved={setProfile} />
        <KnsSplit label={t('console.pass.tabs')} nav={PASS_TABS.map((id) => ({ id, icon: ICONS[id], label: t(`console.pass.tab.${id}` as MessageKey) }))} current={current} onSelect={select}>
          <div className="kns-pass">
            {current === 'overview' && (
              <>
                <ConsolePartialPass link={Boolean(GAME_SERVER)} />
                {GAME_SERVER && <ConsoleAccountOffer />}
                <KnsSection>
                  {sticker && <KnsActionRow label={t('passes.button')} action={t('console.pass.switch')} onAction={() => setSwitching(true)} />}
                  <ConsoleShare online={Boolean(GAME_SERVER)} />
                  <KnsLinkRow label={`📚 ${t('console.pass.packages')}`} href={paths.library} />
                  <QuestBookSwitch />
                  {GAME_SERVER && <KnsLinkRow label={t('console.pass.account')} hint={securityGaps() > 0 ? t('security.gaps', { n: securityGaps() }) : t('console.pass.accountHint')} href={paths.account} />}
                </KnsSection>
                <ConsolePassData />
              </>
            )}
            {current === 'stamps' && (
              <ConsoleStamps />
            )}
            {current === 'trophies' && (
              <ConsoleTrophies />
            )}
            {current === 'album' && (
              <>
                <ConsoleAlbum />
                <ConsoleCardBacks />
              </>
            )}
            {current === 'stats' && (
              <>
                <Chronik />
                <ConsoleBotRating />
              </>
            )}
          </div>
        </KnsSplit>
        {switching && createPortal(<ConsolePassSwitch onClose={() => setSwitching(false)} />, document.body)}
      </div>
    </ConsoleFrame>
  );
}

/** Quest-Buch im Pass ein- oder ausblenden (#1652): mit Link zum Buch, solange es sichtbar ist. */
function QuestBookSwitch() {
  const shown = useQuests().hidden !== true;
  return (
    <>
      <KnsToggleRow label={t('quests.show')} hint={t('quests.showHint')} checked={shown} onChange={(on) => setQuestsHidden(!on)} />
      {shown && <KnsLinkRow label={`📖 ${t('console.sub.quests')}`} href={paths.quests} />}
    </>
  );
}

/** Unterreiter „Geräte & Sicherheit“ (#644, neu geordnet #736): Zustand der Sicherung, Kästchen, Geräte verbinden; alte Wege eingeklappt. */
export function ConsoleAccount() {
  const [, setVersion] = useState(0);
  const [older, setOlder] = useState(false);
  return (
    <ConsoleFrame tab="me">
      <div className="kns-page">
        <header className="kns-page-head">
          <div className="kns-page-heading">
            <h1 className="kns-title">{t('console.pass.account')}</h1>
            <p className="kns-page-sub">{t('console.pass.accountHint')}</p>
          </div>
        </header>
        {GAME_SERVER ? (
          <>
            <ConsolePartialPass />
            <ConsoleAccountOffer />
            <ConsoleSecurity />
            <KnsSection>
              <KnsToggleRow label={t('security.older')} hint={t('security.olderHint')} checked={older} onChange={setOlder} />
            </KnsSection>
            {older && <ConsolePlayerPass onChange={() => setVersion((v) => v + 1)} />}
          </>
        ) : (
          <KnsEmpty icon="🔐" title={t('online.unavailable')} />
        )}
      </div>
    </ConsoleFrame>
  );
}
