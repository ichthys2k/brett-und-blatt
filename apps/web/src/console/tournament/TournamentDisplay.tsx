import { READY_WINDOW_MS, type StandingRow, type TournamentView } from '@brett-und-blatt/online';
import { KnsBanner, KnsButton, KnsChoiceRow, KnsEmpty, KnsInfoRow, KnsList, KnsListItem, KnsSection, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { paths } from '../../lib/router';
import {
  GROUP_LETTERS,
  clock,
  deadlineNote,
  disciplineName,
  disciplineOfStage,
  fieldName,
  hasSeries,
  isEveningView,
  isLocalView,
  koMatchName,
  matchTitle,
  matchdayName,
  outcomeNote,
  roundName,
  useLookup,
  withScore,
  type Match,
  type Send,
} from '../../lib/tournamentText';
import { findGame } from '../../lib/registry';
import { CoinFlip, type CoinSide } from './CoinFlip';

/*
 * Anzeige-Bausteine der Turnierseite in der Konsole (#646): Tabelle, Partien als Zeilen, Baum mit Runden-Chips,
 * Siegertreppchen, Verlauf, „Deine Partie“, Rundenstart am Turnierabend, Wünsche beim Spieleabend. Alles aus
 * `Kns…`-Bausteinen; Texte und Ableitungen aus `lib/tournamentText.ts`.
 */

/** Rangtabelle; die eigene Zeile ist hervorgehoben, Aufsteiger (`highlight`) sind markiert. */
export function StandingsTable({ view, rows, highlight, buchholz = false }: { view: TournamentView; rows: StandingRow[]; highlight: number; buchholz?: boolean }) {
  const { players, label } = useLookup(view);
  const lives = view.settings.format === 'lives';
  const series = !withScore(view) && hasSeries(view);
  const score = withScore(view) || series;
  return (
    <div className="kns-scroll-x">
      <table className="kns-table">
        <thead>
          <tr>
            <th scope="col">{t('tournament.table.place')}</th>
            <th scope="col">{t('tournament.table.player')}</th>
            <th scope="col">{t('tournament.table.played')}</th>
            <th scope="col">{t('tournament.table.wins')}</th>
            <th scope="col">{t('tournament.table.draws')}</th>
            <th scope="col">{t('tournament.table.losses')}</th>
            {buchholz && <th scope="col">{t('tournament.table.buchholz')}</th>}
            {score && <th scope="col">{series ? t('tournament.table.games') : t('tournament.table.score')}</th>}
            {score && <th scope="col">{t('tournament.table.diff')}</th>}
            <th scope="col">{lives ? '❤️' : t('tournament.table.points')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const diff = row.scored - row.conceded;
            return (
              <tr key={row.player} aria-current={row.player === view.you ? 'true' : undefined} className={players.get(row.player)?.withdrawn ? 'kns-table-out' : undefined}>
                <td className={index < highlight ? 'kns-table-up' : undefined}>{index + 1}</td>
                <td>{label(row.player)}</td>
                <td>{row.played}</td>
                <td>{row.wins}</td>
                <td>{row.draws}</td>
                <td>{row.losses}</td>
                {buchholz && <td>{row.buchholz}</td>}
                {score && (
                  <td>
                    {row.scored}:{row.conceded}
                  </td>
                )}
                {score && <td>{diff > 0 ? `+${diff}` : diff}</td>}
                <td>
                  <strong>{row.points}</strong>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Eine Partie als Zeile: „A – B“, Ergebnis, Stand; mit A in den Raum (eigene Partie) bzw. zum Zuschauen. */
export function MatchItem({ view, m, title }: { view: TournamentView; m: Match; title?: string }) {
  const { slotLabel } = useLookup(view);
  const mine = m.slots.some((slot) => slot.player && slot.player === view.you);
  const names = m.slots.map((slot, side) => {
    const name = m.outcome?.bye && !slot.player ? t('tournament.bye') : slotLabel(slot);
    return m.outcome?.winner === side ? `🏅 ${name}` : name;
  });
  const score = m.outcome?.score ? m.outcome.score.join(':') : null;
  const note = outcomeNote(m);
  const status = m.status === 'running' ? (m.field !== undefined ? `📍 ${fieldName(view, m.field)}` : `🔴 ${t('tournament.live')}`) : undefined;
  const meta = [title, score, m.tableReport ? t('tournament.atTable.pending') : null, note && !m.outcome?.bye ? note : null, m.replays > 0 && !m.outcome ? t('tournament.replay') : null].filter(Boolean).join(' · ') || undefined;
  return (
    <KnsListItem
      className={mine ? 'kns-match-mine' : undefined}
      leading={mine ? '📍' : m.outcome ? '✔️' : '⚔️'}
      title={names.join(' – ')}
      meta={meta}
      trailing={status}
      href={m.status === 'running' && m.roomCode ? paths.room(m.roomCode) : undefined}
      label={m.status === 'running' && m.roomCode ? `${names.join(' – ')}: ${mine ? t('tournament.toGame') : t('tournament.watch')}` : undefined}
    />
  );
}

/** Partien als Liste. */
export function MatchList({ view, matches, titleOf }: { view: TournamentView; matches: Match[]; titleOf?: (m: Match) => string | undefined }) {
  if (matches.length === 0) return <KnsEmpty title="–" />;
  return (
    <KnsList>
      {matches.map((m) => (
        <MatchItem key={m.id} view={view} m={m} title={titleOf?.(m)} />
      ))}
    </KnsList>
  );
}

interface BracketColumn {
  key: string;
  label: string;
  deadline: number;
  matches: Match[];
}

/** Ein Baum als Runden-Chips und Liste der Partien der gewählten Runde (auch am Fernseher lesbar, nie zu breit). */
function Bracket({ view, title, hint, columns }: { view: TournamentView; title: string; hint?: string; columns: BracketColumn[] }) {
  const own = [...columns].reverse().find((column) => column.matches.some((m) => m.slots.some((s) => s.player && s.player === view.you)))?.key;
  const live = columns.find((column) => column.matches.some((m) => !m.outcome))?.key;
  const [picked, setPicked] = useState<string | null>(null);
  const shown = columns.find((column) => column.key === (picked ?? own ?? live)) ?? columns[0];
  if (!shown) return null;
  return (
    <KnsSection title={title} hint={hint}>
      <div className="kns-chip-row" role="group" aria-label={title}>
        {columns.map((column) => (
          <button key={column.key} type="button" className="kns-chip" aria-pressed={column.key === shown.key} onClick={() => setPicked(column.key)}>
            {column.key === own && '📍 '}
            {column.label}
          </button>
        ))}
      </div>
      {!isLocalView(view) && <KnsInfoRow label={shown.label} value={deadlineNote(view, shown.deadline)} />}
      <div className="kns-tournament-list">
        <MatchList view={view} matches={shown.matches} titleOf={(m) => (m.thirdPlace ? t('tournament.thirdPlace') : koMatchName(m.id))} />
      </div>
    </KnsSection>
  );
}

function KnockoutBracket({ view }: { view: TournamentView }) {
  const columns = view.stages.flatMap((stage, index) => (stage.kind === 'ko' ? [{ key: String(index), label: roundName(stage.round), deadline: stage.deadline, matches: view.matches.filter((m) => m.stage === index && !m.id.startsWith('c')) }] : []));
  const placement = view.matches.filter((m) => m.id.startsWith('c')).sort((a, b) => (a.placeFor ?? 0) - (b.placeFor ?? 0) || a.stage - b.stage);
  return (
    <>
      <Bracket view={view} title={t('tournament.bracket')} columns={columns} />
      {placement.length > 0 && (
        <KnsSection title={t('tournament.placements')}>
          <div className="kns-tournament-list">
            <MatchList view={view} matches={placement} titleOf={(m) => t('tournament.placeMatch', { n: m.placeFor ?? 0 })} />
          </div>
          {view.ranking.map((id, index) => (
            <KnsInfoRow key={id} label={`${index + 1}.`} value={view.players.find((p) => p.id === id)?.name ?? ''} />
          ))}
        </KnsSection>
      )}
    </>
  );
}

function doubleColumns(view: TournamentView, prefix: 'w' | 'l'): BracketColumn[] {
  const rounds = new Map<number, Match[]>();
  for (const m of view.matches) {
    if (!m.id.startsWith(prefix)) continue;
    if (m.outcome?.bye && !m.slots[0].player && !m.slots[1].player) continue;
    const round = Number(m.id.slice(1).split('-')[0]);
    rounds.set(round, [...(rounds.get(round) ?? []), m]);
  }
  return [...rounds.entries()].sort(([a], [b]) => a - b).map(([round, matches]) => ({ key: String(round), label: t('tournament.round', { n: round }), deadline: view.stages[matches[0]!.stage]?.deadline ?? 0, matches }));
}

function DoubleBracket({ view }: { view: TournamentView }) {
  const finals = view.matches.filter((m) => m.id === 'gf' || m.id === 'gf2').map((m) => ({ key: m.id, label: koMatchName(m.id), deadline: view.stages[m.stage]?.deadline ?? 0, matches: [m] }));
  return (
    <>
      <Bracket view={view} title={t('tournament.upper')} hint={t('tournament.doubleHint')} columns={doubleColumns(view, 'w')} />
      <Bracket view={view} title={t('tournament.lower')} columns={doubleColumns(view, 'l')} />
      <Bracket view={view} title={t('tournament.finals')} columns={finals} />
    </>
  );
}

/** Rundenweise Partien (Schweizer System neueste zuerst, Liga vorwärts). */
function Rounds({ view }: { view: TournamentView }) {
  const league = view.settings.format === 'league';
  const rounds = [...new Set(view.matches.map((m) => m.stage))].sort((a, b) => (league ? a - b : b - a));
  return (
    <>
      {rounds.map((stage) => {
        const discipline = disciplineOfStage(view, stage);
        return (
          <KnsSection key={stage} title={`${league ? matchdayName(view, stage) : t('tournament.round', { n: stage + 1 })}${discipline ? ` · ${disciplineName(view, discipline)}` : ''}`}>
            <div className="kns-tournament-list">
              <MatchList view={view} matches={view.matches.filter((m) => m.stage === stage)} />
            </div>
          </KnsSection>
        );
      })}
    </>
  );
}

/** Spielplan: Baum, Gruppen oder Runden – je nach Form. */
export function Schedule({ view }: { view: TournamentView }) {
  if (view.settings.format === 'knockout') return <KnockoutBracket view={view} />;
  if (view.settings.format === 'double') return <DoubleBracket view={view} />;
  if (view.settings.format === 'world') {
    return (
      <>
        <KnockoutBracket view={view} />
        {view.groups.map((_, index) => (
          <KnsSection key={index} title={`${t('tournament.group', { name: GROUP_LETTERS[index]! })} · ${t('tournament.matchesDone', { done: view.matches.filter((m) => m.group === index && m.outcome).length, all: view.matches.filter((m) => m.group === index).length })}`}>
            <div className="kns-tournament-list">
              <MatchList view={view} matches={view.matches.filter((m) => m.group === index)} />
            </div>
          </KnsSection>
        ))}
      </>
    );
  }
  return <Rounds view={view} />;
}

/** Tabellen: Gruppen (WM-Form) bzw. Gesamttabelle und Disziplin-Tabellen. */
export function Standings({ view }: { view: TournamentView }) {
  if (view.settings.format === 'knockout' || view.settings.format === 'double') {
    return <KnsEmpty icon="🌳" title={t('console.tournament.noTable')} />;
  }
  if (view.settings.format === 'world') {
    return (
      <>
        <KnsBanner>{t('tournament.advances')}</KnsBanner>
        {view.groups.map((group, index) => (
          <KnsSection
            key={index}
            title={t('tournament.group', { name: GROUP_LETTERS[index]! })}
            hint={group.settled ? t('tournament.final') : [t('tournament.provisional'), deadlineNote(view, view.stages[0]!.deadline)].filter(Boolean).join(', ')}
          >
            <StandingsTable view={view} rows={group.table} highlight={2} />
          </KnsSection>
        ))}
      </>
    );
  }
  const hint = [
    `${t(view.settings.format === 'league' ? 'tournament.matchday' : 'tournament.round', { n: Math.min(view.currentStage + 1, view.stages.length) })} / ${view.stages.length}`,
    deadlineNote(view, view.stages[view.currentStage]?.deadline ?? 0),
    view.phase === 'finished' ? t('tournament.final') : t('tournament.provisional'),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <KnsSection title={view.disciplines.length > 0 ? t('tournament.overall') : t('tournament.table')} hint={hint}>
        <StandingsTable view={view} rows={view.table.length > 0 ? view.table : view.swissTable} highlight={view.phase === 'finished' ? 1 : 0} buchholz={view.settings.format === 'swiss'} />
      </KnsSection>
      {view.disciplineTables.filter(({ table }) => table.some((row) => row.played > 0)).map(({ id, table }) => (
        <KnsSection key={id} title={t('tournament.disciplineTable', { name: disciplineName(view, id) })}>
          <StandingsTable view={view} rows={table} highlight={0} />
        </KnsSection>
      ))}
    </>
  );
}

/** Siegertreppchen nach dem Ende. */
export function Podium({ view }: { view: TournamentView }) {
  const { label } = useLookup(view);
  const medals = ['🥇', '🥈', '🥉'];
  return (
    <KnsSection title={t('tournament.ended')}>
      {view.podium.length === 0 ? <KnsInfoRow label={t('tournament.bothLost')} value="" /> : view.podium.map((id, index) => <KnsInfoRow key={id} label={`${medals[index]} ${label(id)}`} value={index === 0 ? '🏆' : ''} />)}
    </KnsSection>
  );
}

/** Zuletzt gespielt und (online) noch offen. */
export function History({ view }: { view: TournamentView }) {
  const { label } = useLookup(view);
  const recent = view.matches
    .filter((m) => m.outcome && !m.outcome.bye)
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
    .slice(0, 6);
  const open = view.matches.filter((m) => m.status === 'open');
  const showOpen = view.phase === 'running' && !isLocalView(view);
  return (
    <>
      <KnsSection title={t('tournament.recent')}>
        {recent.length === 0 && <KnsInfoRow label="–" value="" />}
        {recent.map((m) => {
          const { winner } = m.outcome!;
          const note = outcomeNote(m);
          const text = winner === null ? `${label(m.slots[0].player)} – ${label(m.slots[1].player)}` : t('tournament.beat', { a: label(m.slots[winner].player), b: label(m.slots[1 - winner]!.player) });
          const score = m.outcome!.score ? (winner === 1 ? [...m.outcome!.score].reverse() : m.outcome!.score).join(':') : '';
          return <KnsInfoRow key={m.id} label={text} value={[score, note ? `(${note})` : ''].filter(Boolean).join(' ')} />;
        })}
      </KnsSection>
      {showOpen && (
        <KnsSection title={`${t('tournament.open')} (${open.length})`}>
          {open.map((m) => (
            <KnsInfoRow key={m.id} label={`${label(m.slots[0].player)} – ${label(m.slots[1].player)}`} value={matchTitle(view, m)} />
          ))}
        </KnsSection>
      )}
    </>
  );
}

/** Turnierabend: Die Leitung startet die Runde; alle anderen sehen, dass es gleich losgeht. */
export function RoundStart({ view, send }: { view: TournamentView; send: Send }) {
  if (!isEveningView(view) || view.phase !== 'running') return null;
  const stage = view.stages[view.currentStage];
  const name = stage?.kind === 'ko' ? roundName(stage.round) : t('tournament.round', { n: view.currentStage + 1 });
  if (view.startableStage !== null) {
    return view.isLeader ? (
      <KnsButton variant="primary" size="l" data-kns-autofocus="" onClick={() => send({ type: 'startRound' })}>
        ▶️ {t('tournament.startRound', { name })}
      </KnsButton>
    ) : (
      <KnsBanner title={`🌙 ${t('tournament.roundSoon', { name })}`} />
    );
  }
  if (!stage?.startedAt) return null;
  return <KnsBanner>⏱️ {t('tournament.roundRunning', { name, time: clock(stage.deadline) })}</KnsBanner>;
}

/** Deine Partien (online): Gegner, Frist, „Bereit“ bzw. „Zur Partie“. */
export function MyMatches({ view, send }: { view: TournamentView; send: Send }) {
  const { label } = useLookup(view);
  const [offset] = useState(() => view.serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now() + offset), 15_000);
    return () => window.clearInterval(timer);
  }, [offset]);
  const current = Math.max(now, view.serverNow);
  if (!view.you) return view.isLeader ? <KnsBanner>{t('tournament.spectating')}</KnsBanner> : null;
  if (view.phase === 'finished') return null;
  const active = view.matches.filter((m) => m.slots.some((s) => s.player === view.you) && (m.status === 'open' || m.status === 'running'));
  return (
    <KnsSection title={t('tournament.mine')}>
      {active.length === 0 && <KnsInfoRow label={t('tournament.allDone')} value="" />}
      {active.map((m) => {
        const side = m.slots.findIndex((s) => s.player === view.you);
        const other = m.slots[1 - side]!.player;
        const iAmReady = m.readyAt[side] !== null && current - m.readyAt[side]! < READY_WINDOW_MS;
        const otherReady = m.readyAt[1 - side] !== null && current - m.readyAt[1 - side]! < READY_WINDOW_MS;
        const stage = view.stages[m.stage];
        // Nach einem Münzwurf nennt erst die Münze das Spiel, die Zeile darüber würde es vorwegnehmen.
        const hint = stage ? [matchTitle(view, tossed(view, m) ? { ...m, gameId: undefined } : m), deadlineNote(view, stage.deadline), m.replays > 0 ? t('tournament.replay') : ''].filter(Boolean).join(' · ') : undefined;
        return (
          <div key={m.id} className="kns-my-match">
            <KnsInfoRow label={t('tournament.yourTurn', { name: label(other) })} hint={hint} value={otherReady && !iAmReady ? `✅ ${t('tournament.opponentReady', { name: label(other) })}` : ''} />
            <Toss view={view} match={m} side={side} />
            <div className="kns-my-match-actions">
              {isEveningView(view) && stage?.startedAt === undefined ? (
                <KnsBanner>🌙 {t('tournament.heldHint')}</KnsBanner>
              ) : m.tableReport ? (
                <TableAnswer view={view} match={m} side={side} other={label(other)} send={send} />
              ) : view.settings.pairChoice === true && !m.gameId ? (
                <PickGame view={view} match={m} side={side} other={label(other)} send={send} />
              ) : m.status === 'running' ? (
                m.roomCode && (
                  <a className="kns-button kns-button-primary kns-button-l" href={paths.room(m.roomCode)} data-kns-autofocus="">
                    ▶️ {t('tournament.toGame')}
                  </a>
                )
              ) : iAmReady ? (
                <>
                  <KnsBanner>{t('tournament.waitingFor', { name: label(other) })}</KnsBanner>
                  <KnsButton onClick={() => send({ type: 'ready', match: m.id, ready: false })}>{t('tournament.notReady')}</KnsButton>
                </>
              ) : (
                <KnsButton variant="primary" size="l" data-kns-autofocus="" onClick={() => send({ type: 'ready', match: m.id, ready: true })}>
                  ✅ {t('tournament.ready')}
                </KnsButton>
              )}
              {view.settings.tablePlay && !m.tableReport && !(isEveningView(view) && stage?.startedAt === undefined) && <TableEntry view={view} match={m} side={side} other={label(other)} send={send} />}
            </div>
          </div>
        );
      })}
    </KnsSection>
  );
}

/** Die beiden Wünsche, wenn sie verschieden waren und der Server gelost hat. */
function tossed(view: TournamentView, match: Match): [string, string] | null {
  const [a, b] = match.picks ?? [null, null];
  return view.settings.pairChoice === true && a && b && a !== b && (match.gameId === a || match.gameId === b) ? [a, b] : null;
}

/** Der Münzwurf über der Partie, wenn die beiden Verschiedenes gewählt haben. */
function Toss({ view, match, side }: { view: TournamentView; match: Match; side: number }) {
  const { label } = useLookup(view);
  const wishes = tossed(view, match);
  if (!wishes) return null;
  const coinSide = (id: string, index: number): CoinSide => ({ name: label(match.slots[index]!.player), game: disciplineName(view, id), emoji: findGame(id)?.emoji ?? '🎲' });
  return <CoinFlip key={match.id} sides={[coinSide(wishes[0], 0), coinSide(wishes[1], 1)]} winner={match.gameId === wishes[0] ? 0 : 1} you={side} seenKey={`bub:muenzwurf:${view.code}:${match.id}:${view.you}`} />;
}

/** Am Tisch gespielt: eigenes Ergebnis melden. Es zählt erst, wenn die andere Seite „Stimmt“ tippt. */
function TableEntry({ view, match, side, other, send }: { view: TournamentView; match: Match; side: number; other: string; send: Send }) {
  const [open, setOpen] = useState(false);
  const [game, setGame] = useState('');
  const needsGame = view.settings.pairChoice === true && !match.gameId;
  const report = (winner: 0 | 1 | 'draw') => send({ type: 'reportTable', match: match.id, winner, ...(needsGame ? { game } : {}) });
  if (!open) return <KnsButton onClick={() => setOpen(true)}>🪑 {t('tournament.atTable.button')}</KnsButton>;
  return (
    <div className="kns-my-match-table">
      <KnsBanner>🪑 {t('tournament.atTable.report', { name: other })}</KnsBanner>
      {needsGame && <KnsChoiceRow label={t('tournament.atTable.which')} mode="dialog" search={t('tournament.searchGame')} value={game} onChange={setGame} choices={view.disciplines.map((d) => ({ value: d.id, label: disciplineName(view, d.id) }))} />}
      {needsGame && !game ? null : (
        <>
          <KnsButton onClick={() => report(side as 0 | 1)}>🏅 {t('tournament.atTable.iWon')}</KnsButton>
          <KnsButton onClick={() => report((1 - side) as 0 | 1)}>{t('tournament.winner', { name: other })}</KnsButton>
          <KnsButton onClick={() => report('draw')}>{t('tournament.draw')}</KnsButton>
        </>
      )}
      <KnsButton onClick={() => setOpen(false)}>{t('tournament.atTable.cancel')}</KnsButton>
    </div>
  );
}

/** Eine offene Meldung: Wer gemeldet hat, wartet; die andere Seite bestätigt oder lehnt ab. */
function TableAnswer({ view, match, side, other, send }: { view: TournamentView; match: Match; side: number; other: string; send: Send }) {
  const report = match.tableReport!;
  const mine = report.side === side;
  const result = report.winner === 'draw' ? t('tournament.draw') : report.winner === side ? t('tournament.atTable.youWon') : t('tournament.winner', { name: other });
  const gameId = report.game ?? match.gameId;
  const text = [result, gameId ? disciplineName(view, gameId) : ''].filter(Boolean).join(' · ');
  if (mine) {
    return (
      <>
        <KnsBanner>⏳ {t('tournament.atTable.waiting', { result: text, name: other })}</KnsBanner>
        <KnsButton onClick={() => send({ type: 'reportTable', match: match.id, winner: null })}>{t('tournament.atTable.withdraw')}</KnsButton>
      </>
    );
  }
  return (
    <>
      <KnsBanner>🪑 {t('tournament.atTable.claims', { result: text, name: other })}</KnsBanner>
      <KnsButton variant="primary" size="l" data-kns-autofocus="" onClick={() => send({ type: 'answerTable', match: match.id, ok: true })}>
        ✅ {t('tournament.atTable.yes')}
      </KnsButton>
      <KnsButton onClick={() => send({ type: 'answerTable', match: match.id, ok: false })}>{t('tournament.atTable.no')}</KnsButton>
    </>
  );
}

/** Bis zu so vielen Disziplinen stehen sie als Knöpfe an jeder Partie. */
const PICK_CHIPS_MAX = 10;

/** Freie Spielwahl (#1644): Das Paar einigt sich auf ein Spiel aus der Liste. */
function PickGame({ view, match, side, other, send }: { view: TournamentView; match: Match; side: number; other: string; send: Send }) {
  const mine = match.picks?.[side] ?? null;
  const theirs = match.picks?.[1 - side] ?? null;
  return (
    <>
      <KnsBanner>
        🎲 {t('tournament.pickTitle')}
        {mine && <> · {t('tournament.pickYours', { game: disciplineName(view, mine), name: other })}</>}
        {theirs && !mine && <> · {t('tournament.pickTheirs', { name: other, game: disciplineName(view, theirs) })}</>}
      </KnsBanner>
      {view.disciplines.length > PICK_CHIPS_MAX ? (
        // Viele Disziplinen: eine Zeile mit durchsuchbarer Liste statt Dutzender Knöpfe je Partie.
        <KnsChoiceRow label={t('tournament.pickGame')} mode="dialog" search={t('tournament.searchGame')} value={mine ?? ''} onChange={(id) => send({ type: 'pick', match: match.id, discipline: id })} choices={view.disciplines.map((d) => ({ value: d.id, label: disciplineName(view, d.id) }))} />
      ) : (
        <span className="kns-chip-row">
          {view.disciplines.map((d) => (
            <KnsButton key={d.id} variant={mine === d.id ? 'primary' : undefined} onClick={() => send({ type: 'pick', match: match.id, discipline: d.id })}>
              {disciplineName(view, d.id)}
            </KnsButton>
          ))}
        </span>
      )}
    </>
  );
}

/** Spieleabend: Disziplinen mit Wünschen (in der Anmeldung ankreuzbar). */
export function Wishes({ view, send }: { view: TournamentView; send: Send }) {
  if (view.disciplines.length === 0) return null;
  const canWish = view.settings.wishes === true && view.you !== null && view.phase === 'signup';
  const count = (n: number) => (n === 1 ? t('tournament.wishCountOne') : t('tournament.wishCount', { n }));
  return (
    <KnsSection title={canWish ? t('tournament.wishTitle') : t('tournament.disciplineList')} hint={canWish ? t('tournament.wishesHint') : undefined}>
      {view.disciplines.map((d) =>
        canWish ? (
          <KnsToggleRow
            key={d.id}
            label={disciplineName(view, d.id)}
            hint={view.settings.wishes ? count(d.wishes) : undefined}
            checked={view.yourWishes.includes(d.id)}
            onChange={(on) => send({ type: 'wish', disciplines: on ? [...view.yourWishes, d.id] : view.yourWishes.filter((id) => id !== d.id) })}
          />
        ) : (
          <KnsInfoRow key={d.id} label={disciplineName(view, d.id)} value={view.settings.wishes ? count(d.wishes) : ''} />
        ),
      )}
    </KnsSection>
  );
}
