import { listingTime } from '@brett-und-blatt/online';
import { KnsActionRow, KnsButton, KnsEmpty, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { formatTimeAgo, openRoomSeatsText } from '../components/OpenRooms';
import { t } from '../i18n';
import { GAME_SERVER, useOpenRooms } from '../lib/online';
import { paths } from '../lib/router';
import { knownSeries } from '../lib/seriesServer';
import { storage, type KnownTournament, type TournamentTemplate } from '../lib/storage';
import { isOfflineCode } from '../lib/offlineTournament';
import { forgetTournaments, pruneGoneTournaments } from '../lib/tournamentManage';
import { passChanged } from '../lib/playerPass';
import { ConsoleFrame } from './ConsoleFrame';
import { ConsoleTournamentCreate } from './ConsoleTournamentCreate';
import { SeriesCreateDialog, SeriesEvalDialog, TemplateDialog, TidyDialog } from './ConsoleTournamentManage';

const PHASE_ICON: Record<NonNullable<KnownTournament['phase']>, string> = { signup: '📝', running: '▶️', finished: '🏁' };

type Dialog = null | { kind: 'create' } | { kind: 'tidy' } | { kind: 'series' } | { kind: 'eval' } | { kind: 'template'; template: TournamentTemplate };

/**
 * Turniere der Konsole (#645, U10a), Muster „Liste mit Aktion“: „Turnier anlegen“ als Hauptaktion (Assistent aus
 * Zeilen), eigene Turniere mit Archiv und Aufräumen, Vorlagen, Serien und die ausgeschriebenen Turniere. Alles aus
 * `Kns…`-Bausteinen; die Abläufe teilen sich klassische Seite und Konsole (`lib/useTournamentDraft.ts`,
 * `lib/tournamentManage.ts`).
 */
export function ConsoleTournaments() {
  const profile = storage.loadProfile();
  const openRooms = useOpenRooms();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [, setVersion] = useState(0);
  const changed = () => {
    setVersion((n) => n + 1);
    passChanged();
  };
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  // Verwaiste Turniere hat der Server gelöscht: beim Öffnen der Seite auch aus der Liste nehmen.
  useEffect(() => {
    if (!GAME_SERVER) return;
    void pruneGoneTournaments(storage.loadTournaments()).then((gone) => {
      if (gone.length === 0) return;
      setVersion((n) => n + 1);
      passChanged();
    });
  }, []);

  if (!GAME_SERVER || !profile) {
    return (
      <ConsoleFrame tab="together">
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
  const active = known.filter((item) => !item.archived);
  const archived = known.filter((item) => item.archived);
  const templates = storage.loadTemplates();
  const series = knownSeries();
  const open = openRooms?.filter((room) => room.tournament) ?? null;
  const meta = (item: KnownTournament) =>
    [isOfflineCode(item.code) ? `📴 ${t('tournament.offline')}` : '', item.leader ? t('console.tournaments.leader') : '', item.phase ? t(`console.tournaments.phase.${item.phase}` as Parameters<typeof t>[0]) : ''].filter(Boolean).join(' · ') || undefined;
  const archive = (code: string, on: boolean) => {
    storage.updateTournament(code, { archived: on });
    changed();
  };

  return (
    <ConsoleFrame tab="together">
      <KnsPage
        title={t('console.tournaments.title')}
        subtitle={t('tournament.hint')}
        actions={
          <>
            <KnsButton variant="primary" data-kns-autofocus="" aria-haspopup="dialog" onClick={() => setDialog({ kind: 'create' })}>
              ➕ {t('tournament.create')}
            </KnsButton>
            <KnsButton aria-haspopup="dialog" onClick={() => setDialog({ kind: 'series' })}>
              📈 {t('series.create')}
            </KnsButton>
          </>
        }
      >
        <div className="kns-tournaments">
          <KnsSection title={t('console.tournaments.mine', { n: active.length })}>
            <div className="kns-tournaments-list">
              {active.length === 0 ? (
                <KnsEmpty icon="🏆" title={t('console.tournaments.none')} />
              ) : (
                <KnsList>
                  {active.map((item) => (
                    <KnsListItem
                      key={item.code}
                      leading={item.phase ? PHASE_ICON[item.phase] : '🏆'}
                      title={item.name || item.code}
                      meta={meta(item)}
                      href={paths.tournament(item.code)}
                      actions={
                        <>
                          <KnsButton variant="quiet" aria-label={`${t('tournament.archive')}: ${item.name}`} onClick={() => archive(item.code, true)}>
                            🗄️
                          </KnsButton>
                          <KnsButton
                            variant="quiet"
                            aria-label={`${t('tournament.removeFromList')}: ${item.name}`}
                            onClick={() => {
                              forgetTournaments([item.code]);
                              changed();
                            }}
                          >
                            ✕
                          </KnsButton>
                        </>
                      }
                    />
                  ))}
                </KnsList>
              )}
            </div>
            {known.length > 1 && <KnsActionRow label={`🧹 ${t('tournament.tidy')}`} hint={t('console.tournaments.tidyHint')} action={t('console.options.choose')} onAction={() => setDialog({ kind: 'tidy' })} />}
          </KnsSection>

          {archived.length > 0 && (
            <KnsSection title={`🗄️ ${t('tournament.archived', { n: archived.length })}`}>
              <div className="kns-tournaments-list">
                <KnsList>
                  {archived.map((item) => (
                    <KnsListItem
                      key={item.code}
                      leading="🏆"
                      title={item.name || item.code}
                      href={paths.tournament(item.code)}
                      actions={
                        <KnsButton variant="quiet" aria-label={`${t('tournament.unarchive')}: ${item.name}`} onClick={() => archive(item.code, false)}>
                          ↩
                        </KnsButton>
                      }
                    />
                  ))}
                </KnsList>
              </div>
            </KnsSection>
          )}

          {templates.length > 0 && (
            <KnsSection title={`📑 ${t('tournament.templates', { n: templates.length })}`}>
              <div className="kns-tournaments-list">
                <KnsList>
                  {templates.map((template) => (
                    <KnsListItem
                      key={template.name}
                      leading="➕"
                      title={template.name}
                      onActivate={() => setDialog({ kind: 'template', template })}
                      actions={
                        <KnsButton
                          variant="quiet"
                          aria-label={`${t('tournament.templateDelete')}: ${template.name}`}
                          onClick={() => {
                            storage.deleteTemplate(template.name);
                            changed();
                          }}
                        >
                          ✕
                        </KnsButton>
                      }
                    />
                  ))}
                </KnsList>
              </div>
            </KnsSection>
          )}

          <KnsSection title={`📈 ${t('console.tournaments.series')}`}>
            {series.length === 0 ? <KnsEmpty title={t('console.tournaments.seriesNone')} /> : series.map((entry) => <KnsLinkRow key={entry.code} label={`📈 ${entry.name}`} href={paths.series(entry.code)} />)}
            {known.length >= 2 && <KnsActionRow label={t('tournament.series')} hint={t('tournament.seriesAbout')} action={t('tournament.series')} onAction={() => setDialog({ kind: 'eval' })} />}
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
                      meta={`${room.hostAvatar} ${room.hostName} · ${openRoomSeatsText(room)} · ${formatTimeAgo(listingTime(room), now)}`}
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

      {dialog?.kind === 'create' && <ConsoleTournamentCreate profile={profile} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'tidy' && <TidyDialog known={known} profile={profile} onChanged={changed} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'series' && <SeriesCreateDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'eval' && <SeriesEvalDialog known={known} profile={profile} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'template' && <TemplateDialog template={dialog.template} profile={profile} onClose={() => setDialog(null)} />}
    </ConsoleFrame>
  );
}
