import { KnsButton, KnsDialog, KnsEmpty, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { formatTimeAgo, openRoomSeatsText } from '../components/OpenRooms';
import { TournamentsPanel } from '../components/TournamentsPanel';
import { t } from '../i18n';
import { GAME_SERVER, useOpenRooms } from '../lib/online';
import { paths } from '../lib/router';
import { storage, type KnownTournament } from '../lib/storage';
import { ConsoleFrame } from './ConsoleFrame';

const PHASE_ICON: Record<NonNullable<KnownTournament['phase']>, string> = { signup: '📝', running: '▶️', finished: '🏁' };

/**
 * Turniere der Konsole (#645, U10a), Muster „Liste mit Aktion“: „Turnier anlegen“ als Hauptaktion (der
 * vorhandene Assistent in einem Fenster), die eigenen und die ausgeschriebenen Turniere als Listen, Serien,
 * Vorlagen und Aufräumen unter „Verwalten“ (eingebettet aus `components/TournamentsPanel.tsx`).
 */
export function ConsoleTournaments() {
  const profile = storage.loadProfile();
  const openRooms = useOpenRooms();
  const [dialog, setDialog] = useState<null | 'create' | 'manage'>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!GAME_SERVER || !profile) {
    return (
      <ConsoleFrame tab="online">
        <KnsPage title={t('console.tournaments.title')}>
          {!GAME_SERVER ? (
            <KnsEmpty icon="🏆" title={t('online.unavailable')} />
          ) : (
            <KnsEmpty icon="🪪" title={t('console.tournaments.needName')} action={<KnsLinkRow label={t('console.pass.chooseName')} href={paths.pass} />} />
          )}
        </KnsPage>
      </ConsoleFrame>
    );
  }

  const known = storage.loadTournaments();
  const mine = known.filter((item) => !item.archived);
  const open = openRooms?.filter((room) => room.tournament) ?? null;

  return (
    <ConsoleFrame tab="online">
      <KnsPage
        title={t('console.tournaments.title')}
        subtitle={t('console.tournaments.subtitle')}
        actions={
          <>
            <KnsButton variant="primary" data-kns-autofocus="" aria-haspopup="dialog" onClick={() => setDialog('create')}>
              ➕ {t('tournament.create')}
            </KnsButton>
            <KnsButton aria-haspopup="dialog" onClick={() => setDialog('manage')}>
              ⚙️ {t('console.tournaments.manage')}
            </KnsButton>
          </>
        }
      >
        <div className="kns-tournaments">
          <KnsSection title={t('console.tournaments.mine', { n: mine.length })}>
            <div className="kns-tournaments-list">
              {mine.length === 0 ? (
                <KnsEmpty icon="🏆" title={t('console.tournaments.none')} />
              ) : (
                <KnsList>
                  {mine.map((item) => (
                    <KnsListItem
                      key={item.code}
                      leading={item.phase ? PHASE_ICON[item.phase] : '🏆'}
                      title={item.name || item.code}
                      meta={[item.leader ? t('console.tournaments.leader') : '', item.phase ? t(`console.tournaments.phase.${item.phase}` as Parameters<typeof t>[0]) : ''].filter(Boolean).join(' · ') || undefined}
                      href={paths.tournament(item.code)}
                    />
                  ))}
                </KnsList>
              )}
            </div>
          </KnsSection>

          <KnsSection title={t('console.tournaments.open')}>
            <div className="kns-tournaments-list" aria-live="polite">
              {!open || open.length === 0 ? (
                <KnsEmpty icon={open ? '🌙' : '⏳'} title={open ? t('console.tournaments.noneOpen') : t('online.connecting')} />
              ) : (
                <KnsList>
                  {open.map((room) => (
                    <KnsListItem
                      key={room.code}
                      leading={room.gameEmoji}
                      title={room.gameName}
                      meta={`${room.hostAvatar} ${room.hostName} · ${openRoomSeatsText(room)} · ${formatTimeAgo(room.updatedAt, now)}`}
                      trailing={t('home.openGames.signUp')}
                      href={paths.tournament(room.code)}
                    />
                  ))}
                </KnsList>
              )}
            </div>
          </KnsSection>
        </div>
      </KnsPage>

      {dialog === 'create' && (
        <KnsDialog title={t('tournament.create')} size="l" onClose={() => setDialog(null)}>
          <div className="kns-tournaments-embed">
            <TournamentsPanel profile={profile} view="create" />
          </div>
        </KnsDialog>
      )}
      {dialog === 'manage' && (
        <KnsDialog title={t('console.tournaments.manage')} size="l" onClose={() => setDialog(null)}>
          <div className="kns-tournaments-embed">
            <TournamentsPanel profile={profile} view="manage" />
          </div>
        </KnsDialog>
      )}
    </ConsoleFrame>
  );
}
