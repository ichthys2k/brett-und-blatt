import { can, type TournamentView } from '@brett-und-blatt/online';
import { KnsBanner, KnsButton, KnsConfirm, KnsEmpty, KnsPage, KnsSection, KnsSplit, KnsTextRow, KnsActionRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t, type MessageKey } from '../../i18n';
import { GAME_SERVER } from '../../lib/online';
import { isOfflineCode } from '../../lib/offlineTournament';
import { roleList } from '../../lib/orgLabels';
import { saveOwnProfile } from '../../lib/playerPass';
import { findGame } from '../../lib/registry';
import { capsOf, clock, disciplineName, hasSeries, isEveningView, isLocalView, seriesNote } from '../../lib/tournamentText';
import { useTournamentPage } from '../../lib/useTournamentPage';
import { PrintView, type PrintKind } from '../../components/TournamentPrint';
import { ConsoleFrame } from '../ConsoleFrame';
import { ConsoleProfileForm } from '../ConsoleProfileForm';
import { ConsolePush } from '../ConsolePush';
import { History, MyMatches, Podium, RoundStart, Schedule, Standings, StandingsTable } from './TournamentDisplay';
import { ExportSection, FieldBoard, LeaderTools, NextPhase, OfflineBar, TableRounds } from './TournamentPlay';
import { HonorList, TournamentHonors } from './TournamentHonors';
import { LocalSignup, OnlineSignup, LateJoinPanel, LateRequests } from './TournamentSetup';

type Tab = 'overview' | 'plan' | 'table' | 'history' | 'lead';
const ICONS: Record<Tab, string> = { overview: '🏠', plan: '🗓️', table: '📊', history: '🕘', lead: '🛠' };

/**
 * Turnierseite der Konsole (#646, U10b), Muster „Detail mit Kategorien“: Kopf mit Name, Spiel, Form und Leitung;
 * in der Anmeldung die Einschreibung (online oder vor Ort), danach Kategorien Übersicht, Spielplan, Tabelle, Verlauf
 * und Leitung. Neu gebaut aus `Kns…`-Bausteinen (Festlegung 10); Verbindung und Ableitungen teilt sie mit der
 * klassischen Seite (`lib/useTournamentPage.ts`, `lib/tournamentText.ts`, `lib/tournamentManage.ts`).
 */
export function ConsoleTournament({ code, claim, helper, leader }: { code: string; claim?: string; helper?: string; leader?: string }) {
  const [board, setBoard] = useState(false);
  const [honoring, setHonoring] = useState(false);
  const [printing, setPrinting] = useState<PrintKind | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [deleting, setDeleting] = useState(false);
  const [claimInput, setClaimInput] = useState('');
  const { profile, setProfile, state, send, view, optionText } = useTournamentPage(code, claim, helper, leader);

  const frame = (content: React.ReactNode, title: string = view?.settings.name ?? state.closed ?? t('tournament.title'), subtitle?: React.ReactNode, actions?: React.ReactNode) => (
    <ConsoleFrame tab="together">
      <KnsPage title={`🏆 ${title}`} subtitle={subtitle} actions={actions} className="kns-tournament">
        {content}
        {state.error && (
          <KnsBanner tone="danger" floating>
            {state.error}
          </KnsBanner>
        )}
        {state.status === 'reconnecting' && (
          <KnsBanner tone="warning" floating>
            {t('online.reconnecting')}
          </KnsBanner>
        )}
      </KnsPage>
    </ConsoleFrame>
  );

  if (!GAME_SERVER) return frame(<KnsEmpty icon="🏆" title={t('online.unavailable')} />);
  if (!profile && !view && state.closed === null && state.status !== 'gone') return frame(<KnsEmpty icon="⏳" title={t('online.connecting')} />);
  if (!profile && !(view && isLocalView(view))) {
    return frame(
      <ConsoleProfileForm
        initial={null}
        submitLabel={t('online.enter')}
        onSave={(next) => {
          saveOwnProfile(next);
          setProfile(next);
        }}
      />,
      t('tournament.title'),
    );
  }
  if (state.status === 'gone') return frame(<KnsEmpty icon="🏆" title={t('tournament.notFound')} />);
  if (state.closed !== null) {
    return frame(
      <KnsSection hint={t('tournament.closed', { name: state.closed })}>
        <KnsTextRow label={t('tournament.claim')} value={claimInput} maxLength={20} onChange={setClaimInput} />
        <KnsActionRow label={t('tournament.claimSend')} action="🔑" variant="primary" disabled={!claimInput.trim()} onAction={() => send({ type: 'claim', code: claimInput })} />
      </KnsSection>,
    );
  }
  if (!view) return frame(<KnsEmpty icon="⏳" title={t('online.connecting')} />);
  if (printing) return <PrintView view={view} kind={printing} onClose={() => setPrinting(null)} />;
  if (board) return <Board view={view} onClose={() => setBoard(false)} />;
  if (honoring && view.phase === 'finished') {
    return (
      <TournamentHonors
        view={view}
        onClose={() => {
          setHonoring(false);
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        }}
      />
    );
  }

  const local = isLocalView(view);
  const offline = isOfflineCode(code);
  const caps = capsOf(view);
  const game = findGame(view.settings.gameId);
  const subtitle = [
    view.disciplines.length > 0 ? `🎲 ${view.settings.sport ?? t('tournament.multiSport')}` : local ? `${game?.emoji ?? '🏟️'} ${view.settings.sport ?? ''}`.trim() : `${game?.emoji ?? ''} ${game?.name ?? ''}`.trim(),
    t(`tournament.format.${view.settings.format}`),
    t('tournament.leader', { name: view.leaderName }),
  ].join(' · ');
  const notes = [
    view.disciplines.length > 10 ? t('tournament.disciplineCount', { n: view.disciplines.length }) : view.disciplines.map((d) => disciplineName(view, d.id)).join(' · '),
    isEveningView(view) ? `🌙 ${t('tournament.evening', { n: view.settings.minutes ?? 0 })}` : '',
    hasSeries(view) ? `🔁 ${seriesNote(view)}` : '',
    optionText.join(' · '),
  ].filter(Boolean);
  const others = view.players.filter((p) => !p.withdrawn && !p.pair).length;
  const actions = view.mayDelete ? (
    <KnsButton variant="quiet" aria-label={t('tournament.delete')} onClick={() => setDeleting(true)}>
      🗑️ {t('tournament.delete')}
    </KnsButton>
  ) : undefined;
  const push = !local && !offline && view.you && state.push != null ? <ConsolePush enabled={state.push} onEnable={(message) => send(message)} onDisable={() => send({ type: 'pushUnsubscribe' })} /> : null;
  const head = (
    <>
      {offline && <OfflineBar code={code} />}
      {notes.length > 0 && <p className="kns-tournament-notes">{notes.join(' · ')}</p>}
      {view.rulesChanged && <KnsBanner tone="warning">⚠️ {t('tournament.rulesChanged')}</KnsBanner>}
      {view.phase === 'running' && view.endsAt !== null && <KnsBanner>⏱️ {t('tournament.endsAt', { time: clock(view.endsAt) })}</KnsBanner>}
      {view.ended && <KnsBanner>🏁 {t(view.ended.all ? 'tournament.endedAll' : view.ended.byLeader ? 'tournament.endedByLeader' : 'tournament.endedByTime', { n: view.ended.stages })}</KnsBanner>}
      {view.orgRoles.length > 0 && <KnsBanner>🏛️ {t('console.tournament.orgRole', { roles: roleList(view.orgRoles) })}</KnsBanner>}
    </>
  );
  const confirmDelete = deleting && (
    <KnsConfirm
      title={t('tournament.delete')}
      text={t(view.phase === 'signup' && others === 0 ? 'tournament.deleteConfirmEmpty' : 'tournament.deleteConfirm', { name: view.settings.name, n: others })}
      action={`🗑️ ${t('tournament.delete')}`}
      danger
      onCancel={() => setDeleting(false)}
      onConfirm={() => {
        setDeleting(false);
        send({ type: 'delete' });
      }}
    />
  );

  if (view.phase === 'signup') {
    return frame(
      <>
        {head}
        {local ? <LocalSignup view={view} code={code} state={state} send={send} /> : <OnlineSignup view={view} code={code} state={state} send={send} />}
        {push}
        {confirmDelete}
      </>,
      view.settings.name,
      subtitle,
      actions,
    );
  }

  const tables = view.settings.format === 'tables';
  const leads = can(caps, 'tools');
  const bracketOnly = view.settings.format === 'knockout' || view.settings.format === 'double';
  const tabs: Tab[] = ['overview', ...(tables ? [] : (['plan'] as Tab[])), ...(bracketOnly ? [] : (['table'] as Tab[])), ...(tables ? [] : (['history'] as Tab[])), ...(leads ? (['lead'] as Tab[]) : [])];
  const current = tabs.includes(tab) ? tab : 'overview';
  return frame(
    <>
      {head}
      <KnsSplit label={t('console.tournament.tabs')} nav={tabs.map((id) => ({ id, icon: ICONS[id], label: t(`console.tournament.tab.${id}` as MessageKey) }))} current={current} onSelect={(id) => setTab(id as Tab)}>
        <div className="kns-tournament-body">
          {current === 'overview' && (
            <>
              {view.phase === 'finished' && (
                <>
                  <KnsButton
                    variant="primary"
                    size="l"
                    data-kns-autofocus=""
                    onClick={() => {
                      // Vollbild gibt es nicht überall (iPhone); dann füllt die Ehrung das Fenster.
                      void document.documentElement.requestFullscreen?.().catch(() => {});
                      setHonoring(true);
                    }}
                  >
                    {t('tournament.honors.open')}
                  </KnsButton>
                  <Podium view={view} />
                  <HonorList view={view} />
                </>
              )}
              {view.phase === 'finished' && local && view.isLeader && <NextPhase view={view} />}
              <RoundStart view={view} send={send} />
              {view.helperRole === 'helper' && <KnsBanner>🤝 {t('tournament.youHelp')}</KnsBanner>}
              {view.helperRole === 'coleader' && <KnsBanner>🛠 {t('tournament.youColead')}</KnsBanner>}
              {view.phase === 'running' && <LateRequests view={view} send={send} />}
              {view.phase === 'running' && <LateJoinPanel view={view} send={send} />}
              {tables ? <TableRounds view={view} send={send} /> : local ? <FieldBoard view={view} send={can(caps, 'enterResult') ? send : null} /> : view.players.some((p) => p.id === view.you && p.pending) ? null : <MyMatches view={view} send={send} />}
              {view.phase === 'running' && push}
              {!leads && <ExportSection view={view} onPrint={setPrinting} mayPrint={can(caps, 'print')} />}
            </>
          )}
          {current === 'plan' && <Schedule view={view} />}
          {current === 'table' &&
            (tables ? (
              <KnsSection title={t('tournament.table')} hint={t('tournament.tablesPoints')}>
                <StandingsTable view={view} rows={view.table} highlight={view.phase === 'finished' ? 1 : 0} />
              </KnsSection>
            ) : (
              <Standings view={view} />
            ))}
          {current === 'history' && <History view={view} />}
          {current === 'lead' && (
            <>
              <LeaderTools view={view} code={code} state={state} send={send} onBoard={() => setBoard(true)} />
              <ExportSection view={view} onPrint={setPrinting} mayPrint={can(caps, 'print')} />
            </>
          )}
        </div>
      </KnsSplit>
      {confirmDelete}
    </>,
    view.settings.name,
    subtitle,
    actions,
  );
}

/** Tafel für den großen Bildschirm vor Ort: Felder, Stand bzw. Tischrunden, ohne Bedienung. */
function Board({ view, onClose }: { view: TournamentView; onClose: () => void }) {
  return (
    <div className="kns-tournament-board">
      <header className="kns-tournament-board-head">
        <h1>🏆 {view.settings.name}</h1>
        <KnsButton data-kns-autofocus="" onClick={onClose}>
          {t('tournament.boardClose')}
        </KnsButton>
      </header>
      {view.settings.format === 'tables' ? (
        <TableRounds view={view} send={null} />
      ) : (
        <>
          {isLocalView(view) && <FieldBoard view={view} send={null} />}
          <Standings view={view} />
          <Schedule view={view} />
        </>
      )}
    </div>
  );
}
