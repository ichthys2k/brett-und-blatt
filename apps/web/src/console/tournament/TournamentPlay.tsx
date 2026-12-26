import { EVENING_EXTEND_CHOICES, FORMATS, MAX_SCORE, READY_WINDOW_MS, bestOfStage, can, checkSeriesScore, seriesTarget, type TournamentView } from '@brett-und-blatt/online';
import { askAlert, askConfirm, KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsCode, KnsConfirm, KnsDialog, KnsInfoRow, KnsList, KnsListItem, KnsSection, KnsStepperRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { QrCode } from '../../components/OnlineParts';
import { t } from '../../i18n';
import { hasCalendarTimes } from '../../lib/calendar';
import { isOfflineCode, loadOfflineRecord } from '../../lib/offlineTournament';
import { navigate, paths } from '../../lib/router';
import { storage } from '../../lib/storage';
import type { TournamentState } from '../../lib/tournament';
import { exportCalendar, exportJson, exportMatchesCsv, exportTableCsv, hasTableExport } from '../../lib/tournamentExport';
import { nextPhaseChoices, nextPhaseFormats, nextPhaseRanking, startNextPhase, syncOffline, type NextPhaseFormat } from '../../lib/tournamentManage';
import { hasBracket } from '../../lib/tournamentBracket';
import { capsOf, clock, drawAllowed, fieldName, isEveningView, isLocalView, matchTitle, printableMatches, useLookup, withScore, type Match, type Send } from '../../lib/tournamentText';
import { GUEST } from '../../lib/useTournamentPage';
import type { PrintKind } from '../../components/TournamentPrint';
import { HelpersSection, LeadershipSection, ScheduleSection, SpectatorSection, LateJoinToggle, TablePlayToggle } from './TournamentSetup';

/*
 * Laufendes Turnier in der Konsole (#646): Ergebnisse eintragen (Fenster mit Zählern), Felder vor Ort, Tischrunden,
 * nächste Phase, Abgleich ohne Netz, Leitungs-Werkzeuge, Kalender, Druck und Herunterladen.
 */

/** Ergebnis einer Partie: Sieger, Spielstand oder Best-of-N; auch zum Berichtigen. */
export function ResultDialog({ view, m, send, onClose, override = false }: { view: TournamentView; m: Match; send: Send; onClose: () => void; override?: boolean }) {
  const { label } = useLookup(view);
  const bestOf = bestOfStage(view, m.stage);
  const series = !withScore(view) && bestOf > 1;
  const scored = withScore(view) || series;
  const [a, setA] = useState(m.outcome?.score?.[0] ?? 0);
  const [b, setB] = useState(m.outcome?.score?.[1] ?? 0);
  const enter = (message: { score: [number, number] } | { winner: 0 | 1 | 'draw' | 'none' }) => {
    if (override) send({ type: 'setResult', match: m.id, winner: 'winner' in message ? message.winner : 'none' });
    else send({ type: 'enterResult', match: m.id, ...(message as { score: [number, number] } | { winner: 0 | 1 | 'draw' }) });
    onClose();
  };
  const problem = series ? checkSeriesScore([a, b], bestOf) : a === b && !drawAllowed(view, m) ? t('console.tournament.noDraw') : null;
  const max = series ? seriesTarget(bestOf) : MAX_SCORE;
  const unit = series ? t('tournament.seriesGames') : t(`tournament.result.${view.settings.result ?? 'goals'}`);
  const title = `${label(m.slots[0].player)} – ${label(m.slots[1].player)}`;
  if (override || !scored) {
    return (
      <KnsDialog title={title} size="s" onClose={onClose}>
        <KnsSection hint={override ? t('tournament.setResult') : matchTitle(view, m)}>
          {([0, 1] as const).map((side) => (
            <KnsActionRow key={side} label={label(m.slots[side].player)} action={`🏅 ${t('console.tournament.wins')}`} variant="primary" onAction={() => enter({ winner: side })} />
          ))}
          {(override ? m.group !== null || view.settings.format === 'swiss' : drawAllowed(view, m)) && <KnsActionRow label={t('tournament.draw')} action="🤝" onAction={() => enter({ winner: 'draw' })} />}
          {override && <KnsActionRow label={t('tournament.noWinner')} action="✖️" onAction={() => enter({ winner: 'none' })} />}
        </KnsSection>
      </KnsDialog>
    );
  }
  return (
    <KnsDialog
      title={title}
      size="s"
      onClose={onClose}
      actions={
        <KnsButton variant="primary" disabled={problem !== null} onClick={() => enter({ score: [a, b] })}>
          ✔️ {t('tournament.enter')}
        </KnsButton>
      }
    >
      <KnsSection hint={series ? t('tournament.seriesHint', { n: bestOf, need: seriesTarget(bestOf) }) : matchTitle(view, m)}>
        <KnsStepperRow label={label(m.slots[0].player)} hint={unit} value={a} min={0} max={max} onChange={setA} />
        <KnsStepperRow label={label(m.slots[1].player)} hint={unit} value={b} min={0} max={max} onChange={setB} />
      </KnsSection>
      {problem && (series || a + b > 0) && <KnsBanner tone="warning">{problem}</KnsBanner>}
    </KnsDialog>
  );
}

/** Felder vor Ort: was gerade läuft und was als Nächstes dran ist; mit `send` lässt sich eintragen. */
export function FieldBoard({ view, send }: { view: TournamentView; send: Send | null }) {
  const { label } = useLookup(view);
  const [entering, setEntering] = useState<Match | null>(null);
  if (view.phase !== 'running') return null;
  const running = view.matches.filter((m) => m.status === 'running').sort((a, b) => (a.field ?? 0) - (b.field ?? 0));
  const next = view.matches.filter((m) => m.status === 'open' && m.slots.every((s) => s.player)).sort((a, b) => a.stage - b.stage);
  const shown = view.fields > 0 ? next.slice(0, 8) : next;
  const waitingSince = Math.min(...next.flatMap((m) => (m.plannedAt !== undefined ? [m.plannedAt] : [])));
  const delay = Number.isFinite(waitingSince) ? Math.floor((view.serverNow - waitingSince) / 60_000) : 0;
  const meta = (m: Match) => [m.status === 'running' ? `📍 ${fieldName(view, m.field ?? 0)}` : '', matchTitle(view, m), m.plannedAt !== undefined ? `🕑 ${t('tournament.about', { time: clock(m.plannedAt) })}` : '', m.referee ? `🟨 ${t('tournament.referee', { name: label(m.referee) })}` : ''].filter(Boolean).join(' · ');
  const item = (m: Match, atField: boolean) => (
    <KnsListItem
      key={m.id}
      className={atField ? 'kns-match-live' : undefined}
      title={`${label(m.slots[0].player)} – ${label(m.slots[1].player)}`}
      meta={meta(m)}
      onActivate={send ? () => setEntering(m) : undefined}
      label={send ? `${t('tournament.enter')}: ${label(m.slots[0].player)} – ${label(m.slots[1].player)}` : undefined}
      trailing={send ? '✏️' : undefined}
    />
  );
  return (
    <>
      {delay >= 3 && <KnsBanner tone="warning">⏱️ {t('tournament.delay', { n: delay })}</KnsBanner>}
      {running.length > 0 && (
        <KnsSection title={t('tournament.atFields')}>
          <div className="kns-tournament-list">
            <KnsList>{running.map((m) => item(m, true))}</KnsList>
          </div>
        </KnsSection>
      )}
      <KnsSection title={`${t('tournament.upNext')} (${next.length})`}>
        {next.length === 0 && <KnsInfoRow label={t('tournament.noneOpen')} value="" />}
        <div className="kns-tournament-list">
          <KnsList>{shown.map((m) => item(m, false))}</KnsList>
        </div>
      </KnsSection>
      {send && view.settings.gameId && running.length > 0 && <KnsActionRow label={`🎲 ${t('tournament.playHere')}`} action="↗" onAction={() => window.open(paths.setup(view.settings.gameId!), '_blank', 'noopener')} />}
      {entering && send && <ResultDialog view={view} m={entering} send={send} onClose={() => setEntering(null)} />}
    </>
  );
}

type TableGameView = TournamentView['tableGames'][number];

/** Ergebnis eines Tisches: Punkte im Spiel (Plätze ergeben sich) oder direkt die Plätze. */
function TableResultDialog({ view, game, send, onClose }: { view: TournamentView; game: TableGameView; send: Send; onClose: () => void }) {
  const { label } = useLookup(view);
  const [mode, setMode] = useState<'places' | 'scores'>(isLocalView(view) && (view.settings.result === 'points' || view.settings.lowWins === true) ? 'scores' : 'places');
  const [places, setPlaces] = useState(() => game.seats.map((_, i) => (game.places?.[i] ?? i) + 1));
  const [scores, setScores] = useState(() => game.seats.map((_, i) => game.scores?.[i] ?? 0));
  const values = mode === 'scores' ? scores : places;
  const set = (i: number, v: number) => (mode === 'scores' ? setScores : setPlaces)(values.map((x, j) => (j === i ? v : x)));
  return (
    <KnsDialog
      title={`📍 ${fieldName(view, game.index)}`}
      size="s"
      onClose={onClose}
      actions={
        <KnsButton
          variant="primary"
          onClick={() => {
            send(mode === 'scores' ? { type: 'enterTable', table: game.id, scores } : { type: 'enterTable', table: game.id, places: places.map((n) => n - 1) });
            onClose();
          }}
        >
          ✔️ {t('tournament.save')}
        </KnsButton>
      }
    >
      <KnsSection>
        <KnsChoiceRow<'places' | 'scores'>
          label={t('console.tournament.enterBy')}
          value={mode}
          onChange={setMode}
          choices={[
            { value: 'places', label: t('tournament.enterPlaces') },
            { value: 'scores', label: t('tournament.enterScores') },
          ]}
        />
        {game.seats.map((id, i) => (
          <KnsStepperRow key={id} label={label(id)} value={values[i]!} min={mode === 'scores' ? -9999 : 1} max={mode === 'scores' ? 9999 : game.seats.length} onChange={(v) => set(i, v)} />
        ))}
      </KnsSection>
    </KnsDialog>
  );
}

/** Tischrunden: Tische je Runde, Bereit, Zur Partie und Eintragen. */
export function TableRounds({ view, send }: { view: TournamentView; send: Send | null }) {
  const { label } = useLookup(view);
  const [entering, setEntering] = useState<TableGameView | null>(null);
  const rounds = [...new Set(view.tableGames.map((g) => g.stage))].sort((a, b) => b - a);
  const mayEnter = send !== null && can(capsOf(view), 'enterResult');
  return (
    <>
      {rounds.map((stage) => (
        <KnsSection key={stage} title={t('tournament.round', { n: stage + 1 })}>
          {view.tableGames
            .filter((g) => g.stage === stage)
            .map((g) => {
              const mine = send !== null && view.you !== null && g.seats.includes(view.you);
              const seat = view.you ? g.seats.indexOf(view.you) : -1;
              const iAmReady = seat >= 0 && g.readyAt[seat] !== null && view.serverNow - g.readyAt[seat]! < READY_WINDOW_MS;
              const held = isEveningView(view) && view.stages[g.stage]?.startedAt === undefined;
              const order = g.seats.map((_, i) => i).sort((a, b) => (g.places ? g.places[a]! - g.places[b]! : 0));
              const state = g.status === 'done' ? (g.walkover ? t('tournament.walkover') : t('tournament.final')) : g.status === 'running' ? `🔴 ${t('tournament.live')}` : held ? t('tournament.waitingStart') : '';
              return (
                <div key={g.id} className={`kns-tgame${mine && g.status !== 'done' ? ' kns-match-mine' : ''}`}>
                  <KnsInfoRow label={`📍 ${fieldName(view, g.index)}`} value={state} />
                  <ol className="kns-tgame-seats">
                    {order.map((i) => (
                      <li key={i} className={g.seats[i] === view.you ? 'kns-tgame-you' : undefined}>
                        <span className="kns-tgame-place">{g.places ? `${g.places[i]! + 1}.` : ''}</span>
                        <span className="kns-tgame-name">{label(g.seats[i]!)}</span>
                        {g.scores && <span className="kns-tgame-score">{g.scores[i]}</span>}
                      </li>
                    ))}
                  </ol>
                  <div className="kns-my-match-actions">
                    {!isLocalView(view) && mine && g.status === 'open' && !held && (
                      <KnsButton variant={iAmReady ? 'secondary' : 'primary'} onClick={() => send?.({ type: 'ready', match: g.id, ready: !iAmReady })}>
                        {iAmReady ? t('tournament.notReady') : `✅ ${t('tournament.ready')}`}
                      </KnsButton>
                    )}
                    {mine && g.status === 'running' && g.roomCode && (
                      <KnsButton variant="primary" onClick={() => navigate(paths.room(g.roomCode!))}>
                        ▶️ {t('tournament.toGame')}
                      </KnsButton>
                    )}
                    {mayEnter && <KnsButton onClick={() => setEntering(g)}>{g.status === 'done' ? `✏️ ${t('tournament.correct')}` : `✔️ ${t('tournament.enter')}`}</KnsButton>}
                  </div>
                </div>
              );
            })}
        </KnsSection>
      ))}
      {entering && send && <TableResultDialog view={view} game={entering} send={send} onClose={() => setEntering(null)} />}
    </>
  );
}

/** Nächste Phase vor Ort: Die Besten werden gesetzt Teilnehmer eines neuen Turniers. */
export function NextPhase({ view }: { view: TournamentView }) {
  const ranked = nextPhaseRanking(view);
  const players = view.players.filter((p) => !p.pair && !p.withdrawn);
  const [format, setFormat] = useState<NextPhaseFormat>('knockout');
  const [take, setTake] = useState('0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (ranked.length < 4 || players.length < 4) return null;
  const n = Number(take);
  // Unter der Mindestzahl der Form gilt „alle“ (die Auswahl bietet solche Zahlen gar nicht erst an).
  const count = n >= FORMATS[format].minPlayers && n < ranked.length ? n : ranked.length;
  const start = async () => {
    const profile = storage.loadProfile();
    if (!profile) return;
    setBusy(true);
    setError(null);
    try {
      navigate(paths.tournament(await startNextPhase(view, format, count, profile, t('tournament.phase2'))));
    } catch {
      setError(t('online.serverError'));
      setBusy(false);
    }
  };
  return (
    <KnsSection title={`➡️ ${t('tournament.nextPhase')}`} hint={t('tournament.nextPhaseHint')}>
      <KnsChoiceRow<NextPhaseFormat> label={t('tournament.nextPhaseFormat')} mode="dialog" value={format} onChange={setFormat} choices={nextPhaseFormats(ranked.length).map((f) => ({ value: f, label: t(`tournament.format.${f}`) }))} />
      <KnsChoiceRow
        label={t('tournament.nextPhaseTake')}
        mode="dialog"
        value={take}
        onChange={setTake}
        choices={[{ value: '0', label: t('tournament.nextPhaseAll', { n: ranked.length }) }, ...nextPhaseChoices(ranked.length, format).map((c) => ({ value: String(c), label: t('tournament.nextPhaseBest', { n: c }) }))]}
      />
      <KnsActionRow label={t('tournament.nextPhaseStart', { n: count })} action="➡️" variant="primary" disabled={busy} onAction={() => void start()} />
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </KnsSection>
  );
}

/** Hinweis und Abgleich für ein Turnier ohne Netz auf diesem Gerät. */
export function OfflineBar({ code }: { code: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const record = loadOfflineRecord(code);
  if (record?.syncedCode) {
    return <KnsBanner title={`✅ ${t('tournament.offlineDone')}`} action={<KnsButton variant="primary" onClick={() => navigate(paths.tournament(record.syncedCode!))}>{t('tournament.offlineOpen')}</KnsButton>} />;
  }
  const sync = async () => {
    setBusy(true);
    setError(null);
    const outcome = await syncOffline(code, storage.loadProfile() ?? GUEST);
    setBusy(false);
    if (!outcome.ok) return setError(outcome.error);
    if (outcome.seriesError) void askAlert(t('series.syncFailed', { error: outcome.seriesError }));
    navigate(paths.tournament(outcome.code));
  };
  return (
    <>
      <KnsBanner
        tone="warning"
        title={`📴 ${t('tournament.offlineBar')}`}
        action={
          <KnsButton variant="primary" disabled={busy || !online} onClick={() => void sync()}>
            {busy ? t('tournament.offlineSyncing') : t('tournament.offlineSync')}
          </KnsButton>
        }
      >
        {!online ? t('tournament.offlineNoNet') : undefined}
      </KnsBanner>
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </>
  );
}

/** Leitungs-Werkzeuge während des Turniers. */
export function LeaderTools({ view, code, state, send, onBoard }: { view: TournamentView; code: string; state: TournamentState; send: Send; onBoard: () => void }) {
  const { label, players } = useLookup(view);
  const [correcting, setCorrecting] = useState<Match | null>(null);
  const [override, setOverride] = useState(false);
  const [picking, setPicking] = useState<'correct' | 'set' | null>(null);
  const [withdrawing, setWithdrawing] = useState<{ id: string; name: string } | null>(null);
  const [claimShown, setClaimShown] = useState(false);
  const local = isLocalView(view);
  const offline = isOfflineCode(code);
  const claim = state.claim;
  useEffect(() => setClaimShown(claim !== null), [claim]);
  const claimLink = claim && `${window.location.origin}${window.location.pathname}${paths.tournament(code)}?neu=${claim.code}`;
  const correctable = view.matches.filter((m) => m.outcome && !m.outcome.bye && m.slots[0].player && m.slots[1].player);
  const settable = view.matches.filter((m) => m.status !== 'waiting' && m.slots[0].player && m.slots[1].player);
  const pickList = picking === 'correct' ? correctable : settable;
  const running = view.phase === 'running';
  return (
    <>
      <KnsSection title={`🛠 ${t('tournament.tools')}`}>
        <KnsActionRow label={`📺 ${t('tournament.board')}`} action={t('console.tournament.open')} onAction={onBoard} />
        {running && <LateJoinToggle view={view} send={send} />}
        {running && <TablePlayToggle view={view} send={send} />}
        {view.phase !== 'signup' && !offline && <KnsToggleRow label={t('tournament.keepLong')} hint={t('tournament.keepLongHint')} checked={view.keepLong} onChange={(on) => send({ type: 'keepLong', on })} />}
        {local && running && view.settings.format !== 'tables' && <KnsStepperRow label={t('tournament.fieldCount')} value={view.fields} min={0} max={32} onChange={(count) => send({ type: 'setFields', count })} />}
        {view.phase !== 'signup' && local && view.settings.format !== 'tables' && correctable.length > 0 && <KnsActionRow label={t('tournament.correct')} action="✏️" onAction={() => setPicking('correct')} />}
        {running && !local && view.settings.format !== 'tables' && settable.length > 0 && <KnsActionRow label={t('tournament.setResult')} action="⚖️" onAction={() => setPicking('set')} />}
        {running && !local && !isEveningView(view) && (
          <div className="kns-row">
            <span className="kns-row-text">
              <span className="kns-row-label">{t('console.tournament.extendDays')}</span>
            </span>
            <span className="kns-row-control kns-chip-row">
              {[1, 3, 7].map((n) => (
                <KnsButton key={n} aria-label={t('tournament.extend', { n })} onClick={() => send({ type: 'extend', days: n })}>
                  {n === 1 ? t('console.tournament.plusDay') : t('console.tournament.plusDays', { n })}
                </KnsButton>
              ))}
            </span>
          </div>
        )}
        {running && isEveningView(view) && view.stages[view.currentStage]?.startedAt !== undefined && (
          <div className="kns-row">
            <span className="kns-row-text">
              <span className="kns-row-label">{t('console.tournament.extendMinutes')}</span>
            </span>
            <span className="kns-row-control kns-chip-row">
              {EVENING_EXTEND_CHOICES.map((n) => (
                <KnsButton key={n} onClick={() => send({ type: 'extend', days: 0, minutes: n })}>
                  {t('tournament.extendMinutes', { n })}
                </KnsButton>
              ))}
            </span>
          </div>
        )}
        {running && !local && (
          <KnsActionRow
            label={`🏁 ${t('tournament.endNow')}`}
            action="🏁"
            onAction={async () => {
              if (await askConfirm({ title: t('tournament.endNow'), text: t(view.settings.format === 'league' && !isEveningView(view) ? 'tournament.endNowConfirmAll' : 'tournament.endNowConfirm', { name: view.settings.name }), action: t('tournament.endNow'), danger: true })) send({ type: 'endTournament' });
            }}
          />
        )}
        {local && offline && <KnsInfoRow label={t('tournament.offlineNoSpectators')} value="" />}
      </KnsSection>

      {running && (
        <KnsSection title={`👥 ${t('tournament.entrants')}`}>
          <div className="kns-tournament-list">
            <KnsList>
              {view.players
                .filter((p) => !p.pair)
                .map((p) => (
                  <KnsListItem
                    key={p.id}
                    className={p.withdrawn ? 'kns-withdrawn' : undefined}
                    title={label(p.id)}
                    meta={p.withdrawn ? t('console.tournament.withdrawn') : undefined}
                    actions={
                      <>
                        {!local && (
                          <KnsButton variant="quiet" onClick={() => send({ type: 'reissue', player: p.id })}>
                            🔑 {t('tournament.reissue')}
                          </KnsButton>
                        )}
                        {!p.withdrawn && (
                          <KnsButton variant="quiet" onClick={() => setWithdrawing({ id: p.id, name: p.name })}>
                            {t('tournament.withdraw')}
                          </KnsButton>
                        )}
                      </>
                    }
                  />
                ))}
            </KnsList>
          </div>
        </KnsSection>
      )}
      {local && running && (view.settings.format === 'swiss' || view.lateJoinOpen) && <LateEntry view={view} send={send} />}
      {local && !offline && <SpectatorSection view={view} code={code} send={send} />}
      {local && !offline && view.phase !== 'finished' && <HelpersSection view={view} code={code} send={send} />}
      {local && view.phase !== 'finished' && view.settings.format !== 'tables' && <ScheduleSection view={view} send={send} />}
      {!offline && <LeadershipSection view={view} code={code} state={state} send={send} />}

      {picking && (
        <KnsDialog title={picking === 'correct' ? t('tournament.correct') : t('tournament.setResult')} size="m" onClose={() => setPicking(null)}>
          <div className="kns-tournament-list">
            <KnsList>
              {pickList.map((m) => (
                <KnsListItem
                  key={m.id}
                  title={`${players.get(m.slots[0].player!)?.name} – ${players.get(m.slots[1].player!)?.name}`}
                  meta={[matchTitle(view, m), m.outcome?.score ? m.outcome.score.join(':') : ''].filter(Boolean).join(' · ')}
                  onActivate={() => {
                    setOverride(picking === 'set');
                    setCorrecting(m);
                    setPicking(null);
                  }}
                />
              ))}
            </KnsList>
          </div>
        </KnsDialog>
      )}
      {correcting && <ResultDialog view={view} m={correcting} send={send} override={override} onClose={() => setCorrecting(null)} />}
      {withdrawing && (
        <KnsConfirm
          title={t('tournament.withdrawConfirm', { name: withdrawing.name })}
          action={t('tournament.withdraw')}
          danger
          onCancel={() => setWithdrawing(null)}
          onConfirm={() => {
            send({ type: 'withdraw', player: withdrawing.id });
            setWithdrawing(null);
          }}
        />
      )}
      {claimShown && claim && claimLink && (
        <KnsDialog title={`🔑 ${t('tournament.reissue')}`} size="m" onClose={() => setClaimShown(false)}>
          <div className="kns-link-dialog">
            <p>{t('tournament.reissued', { name: players.get(claim.player)?.name ?? '' })}</p>
            <QrCode text={claimLink} label={t('tournament.reissue')} />
            <KnsCode value={claim.code} label={t('tournament.reissue')} />
          </div>
        </KnsDialog>
      )}
    </>
  );
}

/** Nachmeldung beim Schweizer System vor Ort. */
function LateEntry({ view, send }: { view: TournamentView; send: Send }) {
  const [name, setName] = useState('');
  const count = view.players.length;
  useEffect(() => setName(''), [count]);
  return (
    <KnsSection title={t('tournament.lateEntry')}>
      <div className="kns-row kns-row-wide">
        <label className="kns-row-text">
          <span className="kns-row-label">{t('console.tournament.lateName')}</span>
        </label>
        <span className="kns-row-control">
          <input className="kns-input" value={name} maxLength={30} aria-label={t('console.tournament.lateName')} onChange={(event) => setName(event.target.value)} />
          <KnsButton disabled={!name.trim()} onClick={() => send({ type: 'addEntrants', names: [name.trim()] })}>
            ➕
          </KnsButton>
        </span>
      </div>
    </KnsSection>
  );
}

/** Kalender, Druck und Herunterladen. */
export function ExportSection({ view, onPrint, mayPrint }: { view: TournamentView; onPrint: (kind: PrintKind) => void; mayPrint: boolean }) {
  const { label } = useLookup(view);
  const calendar = view.phase !== 'finished' && hasCalendarTimes(view, false);
  const mineCalendar = calendar && hasCalendarTimes(view, true);
  if (!calendar && !(mayPrint && view.phase !== 'signup')) return null;
  const kinds: [PrintKind, string][] = [
    ['plan', `📋 ${t('tournament.print.plan')}`],
    ['sheets', `📝 ${t('tournament.print.sheets')}`],
    ['tables', `📊 ${t('tournament.print.tables')}`],
    ...(hasBracket(view) ? ([['bracket', `🌳 ${t('tournament.print.bracket')}`]] as [PrintKind, string][]) : []),
    ...(view.phase === 'finished' ? ([['certificates', `🏅 ${t('tournament.print.certificates')}`]] as [PrintKind, string][]) : []),
  ];
  const sheetsEmpty = view.settings.format !== 'tables' && !printableMatches(view).some((m) => !m.outcome && m.slots[0].player && m.slots[1].player);
  return (
    <>
      {calendar && (
        <KnsSection title={`📅 ${t('console.tournament.calendar')}`}>
          {mineCalendar && <KnsActionRow label={t('tournament.cal.mine')} action="📅" onAction={() => exportCalendar(view, true, label)} />}
          <KnsActionRow label={t('tournament.cal.all')} action="📅" onAction={() => exportCalendar(view, false, label)} />
        </KnsSection>
      )}
      {mayPrint && view.phase !== 'signup' && (
        <KnsSection title={`🖨️ ${t('tournament.print')}`} hint={sheetsEmpty ? t('tournament.print.sheetsEmpty') : undefined}>
          {kinds.map(([kind, text]) => (
            <KnsActionRow key={kind} label={text} action="🖨️" onAction={() => onPrint(kind)} />
          ))}
          <KnsActionRow label={t('tournament.csv.matches')} action="⬇️" onAction={() => exportMatchesCsv(view)} />
          <KnsActionRow label={t('tournament.csv.table')} action="⬇️" disabled={!hasTableExport(view)} onAction={() => exportTableCsv(view)} />
          <KnsActionRow label="JSON" action="⬇️" onAction={() => exportJson(view)} />
        </KnsSection>
      )}
    </>
  );
}
