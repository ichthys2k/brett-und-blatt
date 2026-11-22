import { can, MAX_SCORE, bestOfStage, checkSeriesScore, seriesTarget, READY_WINDOW_MS, TOURNAMENT_MIN_PLAYERS, type TournamentView } from '@brett-und-blatt/online';
import { useEffect, useState } from 'react';
import { Button, Section } from '../components/controls';
import { t } from '../i18n';
import { navigate, paths } from '../lib/router';
import { storage } from '../lib/storage';
import { useTournament } from '../lib/tournament';
import { FullscreenButton, Stage, useWakeLock } from './Display';
import { Table } from '../components/TournamentPrint';
import { GUEST } from '../lib/useTournamentPage';
import { GROUP_LETTERS, type Match, type Send, capsOf, clock, deadlineNote, deadlineShort, disciplineName, disciplineOfStage, drawAllowed, fieldName, isEveningView, isLocalView, koMatchName, matchTitle, matchdayName, outcomeNote, roundName, useLookup, withScore } from '../lib/tournamentText';

/**
 * Schlichte Ansicht zum Einbetten in eine andere Seite (iframe): ohne Kopfzeile und Bedienelemente, nur Stand,
 * Tabellen und Baum. Sie zeigt, was auch der öffentliche Zuschaulink zeigt, also nur Turniere vor Ort mit Zuschaulink.
 */
export function TournamentEmbedScreen({ code }: { code: string }) {
  const [state] = useTournament(code, GUEST);
  const view = state.view;
  if (!view) return <div className="p-4 text-sm text-muted">{state.status === 'gone' ? t('tournament.notFound') : state.closed !== null ? t('tournament.embedClosed') : t('online.connecting')}</div>;
  const tables = view.settings.format === 'tables';
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-3">
      <h1 className="truncate text-xl font-bold">🏆 {view.settings.name}</h1>
      {view.phase === 'finished' && <Podium view={view} />}
      {view.phase === 'signup' ? (
        <p className="text-sm text-muted">{t('tournament.entrantsCount', { n: view.players.filter((p) => !p.pair).length, min: TOURNAMENT_MIN_PLAYERS[view.settings.format] })}</p>
      ) : tables ? (
        <TableRounds view={view} send={null} />
      ) : (
        <>
          {isLocalView(view) && <FieldBoard view={view} send={null} />}
          <Progress view={view} />
        </>
      )}
      <p className="text-center text-xs text-muted">
        <a className="underline" href={`${window.location.origin}${window.location.pathname}${paths.tournament(code)}`} target="_blank" rel="noopener">
          {t('tournament.embedMore')}
        </a>
      </p>
    </div>
  );
}

/**
 * Turnier-Bildschirm für Fernseher oder Beamer (#212): dieselben Bausteine wie die Einbettungsansicht, aber groß auf der
 * Bühne des Tisch-Bildschirms (Vollbild, Wake Lock), ohne Bedienung. Bei mehreren Teilen wechselt die Ansicht
 * alle 20 Sekunden zwischen „Als Nächstes“ (Tische, Aufruf) und „Stand“ (Baum bzw. Tabelle).
 */
const BEAMER_ROTATE_MS = 20_000;

export function TournamentBeamerScreen({ code }: { code: string }) {
  const [state] = useTournament(code, storage.loadProfile() ?? GUEST);
  const view = state.view;
  const [page, setPage] = useState(0);
  useWakeLock();
  const tables = view?.settings.format === 'tables';
  const showNext = Boolean(view && view.phase !== 'signup' && view.phase !== 'finished' && !tables && isLocalView(view));
  const pages = view && view.phase !== 'signup' ? (showNext ? 2 : 1) : 1;
  useEffect(() => {
    if (pages < 2) return;
    const id = window.setInterval(() => setPage((p) => (p + 1) % pages), BEAMER_ROTATE_MS);
    return () => window.clearInterval(id);
  }, [pages]);
  if (!view) return <div className="grid min-h-dvh place-items-center p-8 text-center text-3xl">{state.status === 'gone' ? t('tournament.notFound') : state.closed !== null ? t('tournament.embedClosed') : t('online.connecting')}</div>;
  const current = showNext ? page % 2 : 0;
  return (
    <>
      <Stage>
        <div className="bub-beamer mx-auto flex h-full max-w-[1200px] flex-col gap-3 overflow-hidden p-6">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="truncate text-4xl font-bold">🏆 {view.settings.name}</h1>
            {showNext && (
              <p className="shrink-0 text-lg text-muted" aria-live="polite">
                {current === 0 ? t('tournament.beamerNext') : t('tournament.beamerStanding')} · {current + 1}/2
              </p>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-hidden text-lg">
            {view.phase === 'signup' ? (
              <p className="text-2xl text-muted">{t('tournament.entrantsCount', { n: view.players.filter((p) => !p.pair).length, min: TOURNAMENT_MIN_PLAYERS[view.settings.format] })}</p>
            ) : view.phase === 'finished' ? (
              <>
                <Podium view={view} />
                <Progress view={view} />
              </>
            ) : tables ? (
              <TableRounds view={view} send={null} />
            ) : current === 0 && showNext ? (
              <FieldBoard view={view} send={null} />
            ) : (
              <Progress view={view} />
            )}
          </div>
        </div>
      </Stage>
      <FullscreenButton />
    </>
  );
}

// ---------------------------------------------------------------------------
// Einschreibung

// ---------------------------------------------------------------------------
// Vor Ort: Tische und Ergebnisse

/** Was gerade an den Tischen läuft und was als Nächstes dran ist; die Leitung trägt hier ein. */
function FieldBoard({ view, send }: { view: TournamentView; send: Send | null }) {
  const { label } = useLookup(view);
  if (view.phase !== 'running') return null;
  const running = view.matches.filter((m) => m.status === 'running').sort((a, b) => (a.field ?? 0) - (b.field ?? 0));
  const next = view.matches.filter((m) => m.status === 'open' && m.slots.every((s) => s.player)).sort((a, b) => a.stage - b.stage);
  const shown = view.fields > 0 ? next.slice(0, 8) : next;
  // Verzug: Die früheste noch nicht aufgerufene Partie hätte schon beginnen sollen.
  const waitingSince = Math.min(...next.flatMap((m) => (m.plannedAt !== undefined ? [m.plannedAt] : [])));
  const delay = Number.isFinite(waitingSince) ? Math.floor((view.serverNow - waitingSince) / 60_000) : 0;
  const extra = (m: Match) => (
    <>
      {m.plannedAt !== undefined && <span>🕑 {t('tournament.about', { time: clock(m.plannedAt) })}</span>}
      {m.referee && <span> · 🟨 {t('tournament.referee', { name: label(m.referee) })}</span>}
    </>
  );
  const names = (m: Match) => (
    <p className="min-w-0 truncate font-semibold">
      {label(m.slots[0].player)} <span className="font-normal text-muted">–</span> {label(m.slots[1].player)}
    </p>
  );
  return (
    <>
      {delay >= 3 && <p className="rounded-xl bg-warning/15 px-3 py-2 text-sm font-semibold text-warning">⏱️ {t('tournament.delay', { n: delay })}</p>}
      {running.length > 0 && (
        <Section title={t('tournament.atFields')}>
          <ul className="grid gap-2 md:grid-cols-2">
            {running.map((m) => (
              <li key={m.id} className="space-y-2 rounded-2xl border-2 border-accent bg-accent/5 p-3">
                <p className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span className="rounded-full bg-accent px-2 py-0.5 font-semibold text-white">📍 {fieldName(view, m.field ?? 0)}</span>
                  <span className="truncate">{matchTitle(view, m)}</span>
                </p>
                {names(m)}
                {(m.referee || m.plannedAt !== undefined) && <p className="text-xs text-muted">{extra(m)}</p>}
                {send && view.settings.gameId && (
                  <a className="block text-sm font-semibold text-accent underline" href={paths.setup(view.settings.gameId)} target="_blank" rel="noopener">
                    🎲 {t('tournament.playHere')}
                  </a>
                )}
                {send && <ResultForm key={m.id} view={view} m={m} send={send} />}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={`${t('tournament.upNext')} (${next.length})`}>
        {next.length === 0 && <p className="text-sm text-muted">{t('tournament.noneOpen')}</p>}
        <ul className="space-y-2">
          {shown.map((m) => (
            <li key={m.id} className="space-y-1 rounded-xl border border-line bg-surface p-2 text-sm">
              <p className="truncate text-xs text-muted">
                {matchTitle(view, m)}
                {m.plannedAt !== undefined && ` · ${t('tournament.about', { time: clock(m.plannedAt) })}`}
              </p>
              {names(m)}
              {send &&
                (view.fields > 0 ? (
                  <details>
                    <summary className="cursor-pointer text-xs text-muted">{t('tournament.enter')}</summary>
                    <ResultForm key={m.id} view={view} m={m} send={send} />
                  </details>
                ) : (
                  <ResultForm key={m.id} view={view} m={m} send={send} />
                ))}
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

/** Spielstand oder Sieger eintragen; auch zum Berichtigen eines Ergebnisses. */
function ResultForm({ view, m, send, onDone }: { view: TournamentView; m: Match; send: Send; onDone?: () => void }) {
  const { label } = useLookup(view);
  const [a, setA] = useState(m.outcome?.score?.[0]?.toString() ?? '');
  const [b, setB] = useState(m.outcome?.score?.[1]?.toString() ?? '');
  const enter = (message: { score: [number, number] } | { winner: 0 | 1 | 'draw' }) => {
    send({ type: 'enterResult', match: m.id, ...message });
    onDone?.();
  };
  const bestOf = bestOfStage(view, m.stage);
  if (!withScore(view) && bestOf > 1) return <SeriesForm view={view} m={m} bestOf={bestOf} enter={enter} />;
  if (!withScore(view)) {
    return (
      <div className="grid grid-cols-2 gap-2">
        {([0, 1] as const).map((side) => (
          <Button key={side} className="text-xs" onClick={() => enter({ winner: side })}>
            🏅 {t('tournament.winner', { name: label(m.slots[side].player) })}
          </Button>
        ))}
        {drawAllowed(view, m) && (
          <Button className="col-span-2 text-xs" onClick={() => enter({ winner: 'draw' })}>
            {t('tournament.draw')}
          </Button>
        )}
      </div>
    );
  }
  const unit = t(`tournament.result.${view.settings.result ?? 'goals'}`);
  const valid = [a, b].every((v) => /^\d{1,3}$/.test(v) && Number(v) <= MAX_SCORE) && (a !== b || drawAllowed(view, m));
  const input = (value: string, set: (v: string) => void, side: 0 | 1) => (
    <input
      className="min-h-11 w-16 rounded-xl border border-line bg-surface px-2 text-center text-lg tabular-nums"
      type="number"
      inputMode="numeric"
      min={0}
      max={MAX_SCORE}
      aria-label={`${unit} ${label(m.slots[side].player)}`}
      value={value}
      onChange={(e) => set(e.target.value)}
    />
  );
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) enter({ score: [Number(a), Number(b)] });
      }}
    >
      {input(a, setA, 0)}
      <span className="text-lg font-bold">:</span>
      {input(b, setB, 1)}
      <Button type="submit" variant="primary" className="flex-1 text-sm" disabled={!valid}>
        {t('tournament.enter')}
      </Button>
    </form>
  );
}

/** „Best of 3“, mit eigenem Wert für die K.-o.-Phase. */
/** Best of N vor Ort: gewonnene Partien je Seite; das Formular prüft den Stand. */
function SeriesForm({ view, m, bestOf, enter }: { view: TournamentView; m: Match; bestOf: number; enter: (message: { score: [number, number] }) => void }) {
  const { label } = useLookup(view);
  const [a, setA] = useState(m.outcome?.score?.[0]?.toString() ?? '');
  const [b, setB] = useState(m.outcome?.score?.[1]?.toString() ?? '');
  const filled = [a, b].every((v) => /^\d$/.test(v));
  const problem = filled ? checkSeriesScore([Number(a), Number(b)], bestOf) : null;
  const input = (value: string, set: (v: string) => void, side: 0 | 1) => (
    <input
      className="min-h-11 w-16 rounded-xl border border-line bg-surface px-2 text-center text-lg tabular-nums"
      type="number"
      inputMode="numeric"
      min={0}
      max={seriesTarget(bestOf)}
      aria-label={`${t('tournament.seriesGames')} ${label(m.slots[side].player)}`}
      value={value}
      onChange={(e) => set(e.target.value)}
    />
  );
  return (
    <form
      className="space-y-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (filled && !problem) enter({ score: [Number(a), Number(b)] });
      }}
    >
      <p className="text-xs text-muted">{t('tournament.seriesHint', { n: bestOf, need: seriesTarget(bestOf) })}</p>
      <div className="flex items-center gap-2">
        {input(a, setA, 0)}
        <span className="text-lg font-bold">:</span>
        {input(b, setB, 1)}
        <Button type="submit" variant="primary" className="flex-1 text-sm" disabled={!filled || problem !== null}>
          {t('tournament.enter')}
        </Button>
      </div>
      {problem && <p className="text-xs text-warning">{problem}</p>}
    </form>
  );
}

type TableGameView = TournamentView['tableGames'][number];

/** Tischrunden (Stufe 3 Teil 3): Tabelle, die Tische je Runde, Bereit und Eintragen. */
function TableRounds({ view, send }: { view: TournamentView; send: Send | null }) {
  const rounds = [...new Set(view.tableGames.map((g) => g.stage))].sort((a, b) => b - a);
  return (
    <>
      <Section title={t('tournament.table')}>
        <p className="text-xs text-muted">
          {[`${t('tournament.round', { n: Math.min(view.currentStage + 1, view.stages.length) })} / ${view.stages.length}`, deadlineNote(view, view.stages[view.currentStage]?.deadline ?? 0), view.phase === 'finished' ? t('tournament.final') : t('tournament.provisional')].filter(Boolean).join(' · ')}
        </p>
        <Table view={view} rows={view.table} highlight={view.phase === 'finished' ? 1 : 0} />
        <p className="text-xs text-muted">{t('tournament.tablesPoints')}</p>
      </Section>
      {rounds.map((stage) => (
        <Section key={stage} title={t('tournament.round', { n: stage + 1 })}>
          <ul className="grid gap-2 md:grid-cols-2">
            {view.tableGames
              .filter((g) => g.stage === stage)
              .map((g) => (
                <TableCard key={g.id} view={view} game={g} send={send} />
              ))}
          </ul>
        </Section>
      ))}
    </>
  );
}

function TableCard({ view, game, send }: { view: TournamentView; game: TableGameView; send: Send | null }) {
  const { label } = useLookup(view);
  const [editing, setEditing] = useState(false);
  const mine = send !== null && view.you !== null && game.seats.includes(view.you);
  const seat = view.you ? game.seats.indexOf(view.you) : -1;
  const iAmReady = seat >= 0 && game.readyAt[seat] !== null && view.serverNow - game.readyAt[seat]! < READY_WINDOW_MS;
  const held = isEveningView(view) && view.stages[game.stage]?.startedAt === undefined;
  const mayEnter = send !== null && can(capsOf(view), 'enterResult');
  const order = game.seats.map((_, i) => i).sort((a, b) => (game.places ? game.places[a]! - game.places[b]! : 0));
  return (
    <li className={`space-y-2 rounded-2xl border-2 p-3 ${mine && game.status !== 'done' ? 'border-accent bg-accent/5' : 'border-line bg-surface'}`}>
      <p className="flex items-center justify-between gap-2 text-xs text-muted">
        <span className="rounded-full bg-accent px-2 py-0.5 font-semibold text-white">📍 {fieldName(view, game.index)}</span>
        <span>{game.status === 'done' ? (game.walkover ? t('tournament.walkover') : t('tournament.final')) : game.status === 'running' ? `🔴 ${t('tournament.live')}` : held ? t('tournament.waitingStart') : ''}</span>
      </p>
      <ol className="space-y-0.5 text-sm">
        {order.map((i) => (
          <li key={i} className={`flex gap-2 ${game.seats[i] === view.you ? 'font-semibold' : ''}`}>
            <span className="w-6 text-right tabular-nums text-muted">{game.places ? `${game.places[i]! + 1}.` : ''}</span>
            <span className="min-w-0 flex-1 truncate">{label(game.seats[i]!)}</span>
            {game.scores && <span className="tabular-nums text-muted">{game.scores[i]}</span>}
          </li>
        ))}
      </ol>
      {!isLocalView(view) && mine && game.status === 'open' && !held && (
        <Button variant={iAmReady ? 'secondary' : 'primary'} className="w-full" onClick={() => send?.({ type: 'ready', match: game.id, ready: !iAmReady })}>
          {iAmReady ? t('tournament.notReady') : `✅ ${t('tournament.ready')}`}
        </Button>
      )}
      {mine && game.status === 'running' && game.roomCode && (
        <Button variant="primary" className="w-full" onClick={() => navigate(paths.room(game.roomCode!))}>
          ▶️ {t('tournament.toGame')}
        </Button>
      )}
      {isLocalView(view) && game.status !== 'done' && mayEnter && view.settings.gameId && (
        <a className="block text-sm font-semibold text-accent underline" href={paths.setup(view.settings.gameId)} target="_blank" rel="noopener">
          🎲 {t('tournament.playHere')}
        </a>
      )}
      {mayEnter && send && (game.status !== 'done' || editing) && <TableResultForm view={view} game={game} send={send} onDone={() => setEditing(false)} />}
      {mayEnter && game.status === 'done' && !editing && (
        <button type="button" className="text-xs text-muted underline" onClick={() => setEditing(true)}>
          {t('tournament.correct')}
        </button>
      )}
    </li>
  );
}

/** Ergebnis eines Tisches: Punkte im Spiel (Plätze ergeben sich) oder direkt die Plätze. */
function TableResultForm({ view, game, send, onDone }: { view: TournamentView; game: TableGameView; send: Send; onDone: () => void }) {
  const { label } = useLookup(view);
  const [byScore, setByScore] = useState(isLocalView(view) && (view.settings.result === 'points' || view.settings.lowWins === true));
  const [values, setValues] = useState<string[]>(() => game.seats.map((_, i) => (byScore ? String(game.scores?.[i] ?? '') : String((game.places?.[i] ?? i) + 1))));
  const numbers = values.map((v) => Number(v));
  const valid = values.every((v) => v.trim() !== '' && Number.isInteger(Number(v)));
  const FIELD = 'min-h-10 w-20 rounded-lg border border-line bg-surface px-2 text-right tabular-nums';
  return (
    <form
      className="space-y-2 border-t border-line pt-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        send(byScore ? { type: 'enterTable', table: game.id, scores: numbers } : { type: 'enterTable', table: game.id, places: numbers.map((n) => n - 1) });
        onDone();
      }}
    >
      <div className="flex gap-2 text-xs">
        {[false, true].map((score) => (
          <button
            key={String(score)}
            type="button"
            className={`rounded-full border px-2 py-0.5 ${byScore === score ? 'border-accent bg-accent/10 font-semibold' : 'border-line'}`}
            onClick={() => {
              setByScore(score);
              setValues(game.seats.map((_, i) => (score ? '' : String(i + 1))));
            }}
          >
            {score ? t('tournament.enterScores') : t('tournament.enterPlaces')}
          </button>
        ))}
      </div>
      {game.seats.map((id, i) => (
        <label key={id} className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate">{label(id)}</span>
          <input className={FIELD} type="number" inputMode="numeric" min={byScore ? undefined : 1} max={byScore ? undefined : game.seats.length} value={values[i]} onChange={(e) => setValues(values.map((v, j) => (j === i ? e.target.value : v)))} aria-label={`${label(id)}: ${byScore ? t('tournament.enterScores') : t('tournament.enterPlaces')}`} />
        </label>
      ))}
      <Button type="submit" className="w-full" disabled={!valid}>
        ✔️ {t('tournament.save')}
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Tabellen und Baum

function Progress({ view }: { view: TournamentView }) {
  if (view.settings.format === 'knockout') return <KnockoutBracket view={view} />;
  if (view.settings.format === 'double') return <DoubleBracket view={view} />;
  return view.settings.format === 'world' ? (
    <>
      <KnockoutBracket view={view} />
      <Section title={t('tournament.groups')}>
        <p className="text-sm text-muted">{t('tournament.advances')}</p>
        <div className="grid gap-3 md:grid-cols-2">
          {view.groups.map((group, index) => (
            <div key={index} className="min-w-0 space-y-1">
              <h3 className="font-semibold">
                {t('tournament.group', { name: GROUP_LETTERS[index]! })} <span className="text-xs font-normal text-muted">({group.settled ? t('tournament.final') : [t('tournament.provisional'), deadlineNote(view, view.stages[0]!.deadline)].filter(Boolean).join(', ')})</span>
              </h3>
              <Table view={view} rows={group.table} highlight={2} />
              <GroupMatches view={view} group={index} />
            </div>
          ))}
        </div>
      </Section>
    </>
  ) : (
    <>
      <Section title={view.disciplines.length > 0 ? t('tournament.overall') : t('tournament.table')}>
        <p className="text-xs text-muted">
          {[
            `${t(view.settings.format === 'league' ? 'tournament.matchday' : 'tournament.round', { n: Math.min(view.currentStage + 1, view.stages.length) })} / ${view.stages.length}`,
            deadlineNote(view, view.stages[view.currentStage]?.deadline ?? 0),
            view.phase === 'finished' ? t('tournament.final') : t('tournament.provisional'),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <Table view={view} rows={view.table.length > 0 ? view.table : view.swissTable} highlight={view.phase === 'finished' ? 1 : 0} buchholz={view.settings.format === 'swiss'} />
      </Section>
      {view.disciplineTables.length > 0 && (
        <Section title={t('tournament.disciplineList')}>
          {view.disciplineTables.map(({ id, table }) => (
            <details key={id} className="rounded-xl border border-line p-2">
              <summary className="cursor-pointer font-semibold">{t('tournament.disciplineTable', { name: disciplineName(view, id) })}</summary>
              <Table view={view} rows={table} highlight={0} />
            </details>
          ))}
        </Section>
      )}
      <SwissRounds view={view} />
    </>
  );
}

/** Eine Partie als Kärtchen: zwei Zeilen, Sieger fett, der eigene Weg hervorgehoben. */
function MatchCard({ view, m, title }: { view: TournamentView; m: Match; title?: string }) {
  const { slotLabel } = useLookup(view);
  const mine = m.slots.some((s) => s.player && s.player === view.you);
  const note = outcomeNote(m);
  return (
    <div className={`min-w-0 rounded-xl border bg-surface p-2 text-sm shadow-sm ${mine ? 'border-2 border-accent' : 'border-line'}`}>
      {title && <p className="truncate text-[11px] text-muted">{title}</p>}
      {m.slots.map((slot, side) => {
        const won = m.outcome?.winner === side;
        const lost = m.outcome && m.outcome.winner !== null && !won;
        return (
          <p key={side} className={`flex gap-2 ${won ? 'font-bold' : ''} ${lost ? 'text-muted' : ''} ${slot.player ? '' : 'text-xs text-muted italic'}`}>
            <span className="min-w-0 flex-1 truncate">
              {won && '🏅 '}
              {m.outcome?.bye && !slot.player ? t('tournament.bye') : slotLabel(slot)}
            </span>
            {m.outcome?.score && <span className="tabular-nums">{m.outcome.score[side]}</span>}
          </p>
        );
      })}
      {m.status === 'running' && (
        <p className="mt-1 flex items-center justify-between gap-2 text-xs font-semibold text-accent">
          <span>{m.field !== undefined ? `📍 ${fieldName(view, m.field)}` : `🔴 ${t('tournament.live')}`}</span>
          {m.roomCode && !mine && (
            <button type="button" className="underline" onClick={() => navigate(paths.room(m.roomCode!))}>
              {t('tournament.watch')}
            </button>
          )}
        </p>
      )}
      {note && !m.outcome?.bye && <p className="text-[11px] text-muted">{note}</p>}
      {m.replays > 0 && !m.outcome && <p className="text-[11px] text-muted">{t('tournament.replay')}</p>}
    </div>
  );
}

function GroupMatches({ view, group }: { view: TournamentView; group: number }) {
  const matches = view.matches.filter((m) => m.group === group);
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted">
        {t('tournament.matchesDone', { done: matches.filter((m) => m.outcome).length, all: matches.length })}
      </summary>
      <div className="mt-1 grid grid-cols-2 gap-1">
        {matches.map((m) => (
          <MatchCard key={m.id} view={view} m={m} />
        ))}
      </div>
    </details>
  );
}

function SwissRounds({ view }: { view: TournamentView }) {
  // Eine Liga steht von Anfang an fest und liest sich vorwärts; im Schweizer System zuerst die neueste Runde.
  const league = view.settings.format === 'league';
  const rounds = [...new Set(view.matches.map((m) => m.stage))].sort((a, b) => (league ? a - b : b - a));
  return (
    <>
      {rounds.map((stage) => (
        <Section key={stage} title={`${league ? matchdayName(view, stage) : t('tournament.round', { n: stage + 1 })}${disciplineOfStage(view, stage) ? ` · ${disciplineName(view, disciplineOfStage(view, stage)!)}` : ''}`}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            {view.matches
              .filter((m) => m.stage === stage)
              .map((m) => (
                <MatchCard key={m.id} view={view} m={m} />
              ))}
          </div>
        </Section>
      ))}
    </>
  );
}

interface BracketColumn {
  key: string;
  label: string;
  deadline: number;
  matches: Match[];
}

/**
 * Ein Baum. Breit: alle Runden nebeneinander. Handy: je Runde eine Ansicht mit Reitern,
 * damit die Seite nie waagerecht rollt; die Reiter zeigen zugleich, wo man im Baum steht.
 */
function Bracket({ view, title, hint, columns }: { view: TournamentView; title: string; hint?: string; columns: BracketColumn[] }) {
  const own = [...columns].reverse().find((column) => column.matches.some((m) => m.slots.some((s) => s.player && s.player === view.you)))?.key;
  const [picked, setPicked] = useState<string | null>(null);
  const live = columns.find((column) => column.matches.some((m) => !m.outcome))?.key;
  const shown = columns.find((column) => column.key === (picked ?? own ?? live)) ?? columns[0];
  if (!shown) return null;
  return (
    <Section title={title}>
      {hint && <p className="text-sm text-muted">{hint}</p>}
      <div className="md:hidden">
        <div role="tablist" className="mb-2 flex flex-wrap gap-1">
          {columns.map((column) => (
            <button
              key={column.key}
              type="button"
              role="tab"
              aria-selected={column.key === shown.key}
              className={`min-h-9 rounded-full border px-3 text-xs ${column.key === shown.key ? 'border-accent bg-accent/10 font-semibold' : 'border-line bg-surface'}`}
              onClick={() => setPicked(column.key)}
            >
              {column.key === own && '📍 '}
              {column.label}
            </button>
          ))}
        </div>
        {!isLocalView(view) && <p className="mb-1 text-xs text-muted">{deadlineNote(view, shown.deadline)}</p>}
        <div className="space-y-2">
          {shown.matches.map((m) => (
            <MatchCard key={m.id} view={view} m={m} title={koMatchName(m.id)} />
          ))}
        </div>
      </div>
      <div className="hidden gap-3 md:flex">
        {columns.map((column) => (
          <div key={column.key} className="flex min-w-0 flex-1 flex-col">
            <p className="truncate text-center text-xs font-semibold">{column.label}</p>
            {!isLocalView(view) && <p className="mb-2 truncate text-center text-[11px] text-muted">{deadlineShort(view, column.deadline)}</p>}
            <div className="flex flex-1 flex-col justify-around gap-2">
              {column.matches.map((m) => (
                <MatchCard key={m.id} view={view} m={m} title={m.thirdPlace ? t('tournament.thirdPlace') : undefined} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** Der Baum von WM-Form und K.-o. */
function KnockoutBracket({ view }: { view: TournamentView }) {
  // Platzierungsspiele (Kennung „c…“) stehen in einem eigenen Abschnitt, nicht im Hauptbaum.
  const columns = view.stages.flatMap((stage, index) => (stage.kind === 'ko' ? [{ key: String(index), label: roundName(stage.round), deadline: stage.deadline, matches: view.matches.filter((m) => m.stage === index && !m.id.startsWith('c')) }] : []));
  const placement = view.matches.filter((m) => m.id.startsWith('c')).sort((a, b) => (a.placeFor ?? 0) - (b.placeFor ?? 0) || a.stage - b.stage);
  return (
    <>
      <Bracket view={view} title={t('tournament.bracket')} columns={columns} />
      {placement.length > 0 && (
        <Section title={t('tournament.placements')}>
          <ul className="grid gap-2 md:grid-cols-2">
            {placement.map((m) => (
              <MatchCard key={m.id} view={view} m={m} title={t('tournament.placeMatch', { n: m.placeFor ?? 0 })} />
            ))}
          </ul>
          {view.ranking.length > 0 && (
            <ol className="mt-3 space-y-0.5 text-sm">
              {view.ranking.map((id, i) => (
                <li key={id} className="flex gap-2">
                  <span className="w-8 text-right tabular-nums text-muted">{i + 1}.</span>
                  <span className="min-w-0 flex-1 truncate">{view.players.find((p) => p.id === id)?.name}</span>
                </li>
              ))}
            </ol>
          )}
        </Section>
      )}
    </>
  );
}

/** Runden einer Seite des Doppel-K.-o., Partien ohne jeden Spieler fallen weg. */
function doubleColumns(view: TournamentView, prefix: 'w' | 'l'): BracketColumn[] {
  const rounds = new Map<number, Match[]>();
  for (const m of view.matches) {
    if (!m.id.startsWith(prefix)) continue;
    if (m.outcome?.bye && !m.slots[0].player && !m.slots[1].player) continue;
    const round = Number(m.id.slice(1).split('-')[0]);
    rounds.set(round, [...(rounds.get(round) ?? []), m]);
  }
  return [...rounds.entries()]
    .sort(([a], [b]) => a - b)
    .map(([round, matches]) => ({ key: String(round), label: t('tournament.round', { n: round }), deadline: view.stages[matches[0]!.stage]?.deadline ?? 0, matches }));
}

function DoubleBracket({ view }: { view: TournamentView }) {
  const finals = view.matches
    .filter((m) => m.id === 'gf' || m.id === 'gf2')
    .map((m) => ({ key: m.id, label: koMatchName(m.id), deadline: view.stages[m.stage]?.deadline ?? 0, matches: [m] }));
  return (
    <>
      <Bracket view={view} title={t('tournament.upper')} hint={t('tournament.doubleHint')} columns={doubleColumns(view, 'w')} />
      <Bracket view={view} title={t('tournament.lower')} columns={doubleColumns(view, 'l')} />
      <Bracket view={view} title={t('tournament.finals')} columns={finals} />
    </>
  );
}

function Podium({ view }: { view: TournamentView }) {
  const { label } = useLookup(view);
  const medals = ['🥇', '🥈', '🥉'];
  return (
    <Section title={t('tournament.ended')}>
      {view.podium.length === 0 && <p className="text-muted">{t('tournament.bothLost')}</p>}
      <ol className="space-y-1 text-lg">
        {view.podium.map((id, index) => (
          <li key={id} className={index === 0 ? 'font-bold' : ''}>
            {medals[index]} {label(id)}
          </li>
        ))}
      </ol>
    </Section>
  );
}
// ---------------------------------------------------------------------------
// Druck und Export (W-058 Stufe 2): über den Browser, „Als PDF speichern“ inklusive.


/** Druckansicht: weiß, ohne Bedienelemente im Druck; der Druckdialog öffnet sich gleich. */
