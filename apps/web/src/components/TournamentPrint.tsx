import type { StandingRow, TournamentView } from '@brett-und-blatt/online';
import { useEffect, type ReactNode } from 'react';
import { Button } from './controls';
import { t } from '../i18n';
import { findGame } from '../lib/registry';
import { bracketTrees } from '../lib/tournamentBracket';
import { GROUP_LETTERS, clock, fieldName, hasSeries, isLocalView, matchTitle, printableMatches, resultText, stageTitle, useLookup, withScore } from '../lib/tournamentText';

/* Druckansicht der Turniere (W-058 Stufe 2): Spielplan, Spielberichtsbögen, Tischrunden, Urkunden; seit #696 hier statt in `screens/Tournament.tsx`, gemeinsam für die Konsole (`console/tournament/ConsoleTournament.tsx`). */

/** Tabelle der Wertung (auch auf der klassischen Turnierseite und im Beamer). */
export function Table({ view, rows, highlight, buchholz = false }: { view: TournamentView; rows: StandingRow[]; highlight: number; buchholz?: boolean }) {
  const { players, label } = useLookup(view);
  const lives = view.settings.format === 'lives';
  const series = !withScore(view) && hasSeries(view);
  const score = withScore(view) || series;
  const cell = 'px-1 py-1 text-center tabular-nums';
  return (
    <table className="w-full table-fixed text-sm">
      <thead className="text-xs text-muted">
        <tr>
          <th className="w-7 px-1 text-left">{t('tournament.table.place')}</th>
          <th className="px-1 text-left">{t('tournament.table.player')}</th>
          <th className="w-7">{t('tournament.table.played')}</th>
          <th className="w-7">{t('tournament.table.wins')}</th>
          <th className="w-7">{t('tournament.table.draws')}</th>
          <th className="w-7">{t('tournament.table.losses')}</th>
          {buchholz && <th className="w-8">{t('tournament.table.buchholz')}</th>}
          {score && <th className="w-12">{series ? t('tournament.table.games') : t('tournament.table.score')}</th>}
          {score && <th className="w-9">{t('tournament.table.diff')}</th>}
          {lives ? <th className="w-10">❤️</th> : <th className="w-8">{t('tournament.table.points')}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const withdrawn = players.get(row.player)?.withdrawn;
          return (
            <tr key={row.player} className={`border-t border-line ${row.player === view.you ? 'bg-accent/10 font-semibold' : ''} ${withdrawn ? 'text-muted line-through' : ''}`}>
              <td className={`px-1 py-1 tabular-nums ${index < highlight ? 'font-bold text-accent' : ''}`}>{index + 1}</td>
              <td className="truncate px-1 py-1">{label(row.player)}</td>
              <td className={cell}>{row.played}</td>
              <td className={cell}>{row.wins}</td>
              <td className={cell}>{row.draws}</td>
              <td className={cell}>{row.losses}</td>
              {buchholz && <td className={cell}>{row.buchholz}</td>}
              {score && (
                <td className={cell}>
                  {row.scored}:{row.conceded}
                </td>
              )}
              {score && <td className={cell}>{row.scored - row.conceded > 0 ? `+${row.scored - row.conceded}` : row.scored - row.conceded}</td>}
              <td className={`${cell} font-bold`}>{row.points}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export type PrintKind = 'plan' | 'sheets' | 'tables' | 'certificates' | 'bracket';

/** Tischrunden zum Drucken: Sitzplan je Runde oder ein Zettel je offenem Tisch. */
function PrintTables({ view, sheets, heading }: { view: TournamentView; sheets: boolean; heading: ReactNode }) {
  const { label } = useLookup(view);
  const games = view.tableGames.filter((g) => !sheets || g.status !== 'done');
  if (sheets) {
    return (
      <div className="grid grid-cols-2 gap-4">
        {games.map((g) => (
          <div key={g.id} className="break-inside-avoid rounded border-2 border-black p-3 text-sm">
            <p className="text-xs">
              {view.settings.name} · {t('tournament.round', { n: g.stage + 1 })} · {fieldName(view, g.index)}
            </p>
            {g.seats.map((id) => (
              <div key={id} className="mt-2 flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-base font-bold">{label(id)}</span>
                <span className="h-9 w-14 border-2 border-black" />
              </div>
            ))}
            <p className="mt-2 text-xs">{t('tournament.print.tableSheet')}</p>
            <p className="mt-4 border-t border-black pt-1 text-xs">{t('tournament.print.signature')}</p>
          </div>
        ))}
      </div>
    );
  }
  const stages = [...new Set(games.map((g) => g.stage))];
  return (
    <>
      {heading}
      {stages.map((stage) => (
        <section key={stage} className="mb-4 break-inside-avoid">
          <h2 className="mb-1 font-bold">{t('tournament.round', { n: stage + 1 })}</h2>
          <table className="w-full border-collapse text-sm">
            <tbody>
              {games
                .filter((g) => g.stage === stage)
                .map((g) => (
                  <tr key={g.id} className="border-b border-gray-300">
                    <td className="w-24 py-1 pr-2 text-xs">{fieldName(view, g.index)}</td>
                    <td className="py-1">{g.seats.map((id, i) => `${label(id)}${g.places ? ` (${g.places[i]! + 1}.)` : ''}`).join(' · ')}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}

/** Turnierbaum (#595): Spalten je Runde, Paarungen untereinander gleichmäßig verteilt, schwarz-weiß-tauglich, A4 quer. */
function PrintBracket({ view, heading }: { view: TournamentView; heading: ReactNode }) {
  const { slotLabel } = useLookup(view);
  const trees = bracketTrees(view, slotLabel);
  return (
    <div className="bub-bracket-print">
      <style>{'@media print { @page { size: A4 landscape; margin: 10mm; } }'}</style>
      {heading}
      {trees.map((tree) => (
        <section key={tree.title} className="mb-4 break-inside-avoid">
          {trees.length > 1 && <h2 className="mb-1 font-bold">{tree.title}</h2>}
          <div className="flex gap-3" style={{ minHeight: `${Math.max(...tree.columns.map((c) => c.boxes.length)) * 22}mm` }}>
            {tree.columns.map((column) => (
              <div key={column.key} className="flex min-w-0 flex-1 flex-col">
                <p className="mb-1 border-b-2 border-black text-center text-xs font-bold uppercase">{column.label}</p>
                <div className="flex flex-1 flex-col justify-around gap-2">
                  {column.boxes.map((b) => (
                    <div key={b.id} className="break-inside-avoid border-2 border-black text-xs">
                      {b.sides.map((side, i) => (
                        <div key={i} className={`flex items-center gap-1 px-1 py-1 ${i === 0 ? 'border-b border-black' : ''} ${side.winner ? 'font-bold' : ''}`}>
                          <span className="min-w-0 flex-1 truncate">{side.name || '…'}</span>
                          <span className="w-6 text-right tabular-nums">{side.score ?? (side.winner ? '✔' : '')}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function PrintView({ view, kind, onClose }: { view: TournamentView; kind: PrintKind; onClose: () => void }) {
  const { label } = useLookup(view);
  useEffect(() => {
    const timer = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(timer);
  }, []);
  const local = isLocalView(view);
  const unit = local && view.settings.result && view.settings.result !== 'winner' ? t(`tournament.result.${view.settings.result}`) : '';
  const heading = (
    <header className="mb-3">
      <h1 className="text-2xl font-bold">🏆 {view.settings.name}</h1>
      <p className="text-sm">
        {view.disciplines.length > 0 ? (view.settings.sport ?? t('tournament.multiSport')) : local ? view.settings.sport : findGame(view.settings.gameId)?.name} · {t(`tournament.format.${view.settings.format}`)} · {new Date(view.serverNow).toLocaleDateString('de-DE')}
      </p>
    </header>
  );
  const stages = [...new Set(printableMatches(view).map((m) => m.stage))];
  return (
    <div className="bub-print min-h-full bg-white p-6 text-black">
      <div className="mb-4 flex gap-2 print:hidden">
        <Button onClick={() => window.print()}>🖨️ {t('tournament.print.now')}</Button>
        <Button onClick={onClose}>{t('tournament.boardClose')}</Button>
      </div>
      {view.settings.format === 'tables' && (kind === 'plan' || kind === 'sheets') && <PrintTables view={view} sheets={kind === 'sheets'} heading={heading} />}
      {kind === 'plan' && view.settings.format !== 'tables' && (
        <>
          {heading}
          {stages.map((stage) => (
            <section key={stage} className="mb-4 break-inside-avoid">
              <h2 className="mb-1 font-bold">{stageTitle(view, stage)}</h2>
              <table className="w-full border-collapse text-sm">
                <tbody>
                  {printableMatches(view)
                    .filter((m) => m.stage === stage)
                    .map((m) => (
                      <tr key={m.id} className="border-b border-gray-300">
                        {view.schedule && <td className="w-14 py-1 text-xs tabular-nums">{m.plannedAt !== undefined ? clock(m.plannedAt) : ''}</td>}
                        {/* In Liga und Schweizer System steht die Runde schon in der Überschrift. */}
                        {view.settings.format !== 'league' && view.settings.format !== 'swiss' && <td className="w-40 py-1 pr-2 text-xs">{matchTitle(view, m)}</td>}
                        <td className="py-1">{m.slots[0].player ? label(m.slots[0].player) : '…'}</td>
                        <td className="w-6 text-center">–</td>
                        <td className="py-1">{m.slots[1].player ? label(m.slots[1].player) : '…'}</td>
                        <td className="w-20 text-right font-bold tabular-nums">{resultText(m) || '___ : ___'}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </section>
          ))}
        </>
      )}
      {kind === 'bracket' && <PrintBracket view={view} heading={heading} />}
      {kind === 'sheets' && view.settings.format !== 'tables' && (
        <div className="grid grid-cols-2 gap-4">
          {printableMatches(view)
            .filter((m) => !m.outcome && m.slots[0].player && m.slots[1].player)
            .map((m) => (
              <div key={m.id} className="break-inside-avoid rounded border-2 border-black p-3 text-sm">
                <p className="text-xs">
                  {view.settings.name} · {matchTitle(view, m)}
                  {m.field !== undefined && ` · ${fieldName(view, m.field)}`}
                  {m.plannedAt !== undefined && ` · ${clock(m.plannedAt)}`}
                  {m.referee && ` · ${t('tournament.referee', { name: label(m.referee) })}`}
                </p>
                {[0, 1].map((side) => (
                  <div key={side} className="mt-2 flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-base font-bold">{label(m.slots[side]!.player)}</span>
                    <span className="h-9 w-14 border-2 border-black" />
                  </div>
                ))}
                <p className="mt-2 text-xs">{unit ? `${unit} eintragen` : t('tournament.print.markWinner')}</p>
                <p className="mt-4 border-t border-black pt-1 text-xs">{t('tournament.print.signature')}</p>
              </div>
            ))}
        </div>
      )}
      {kind === 'tables' && (
        <>
          {heading}
          {view.groups.map((g, index) => (
            <section key={index} className="mb-4 break-inside-avoid">
              <h2 className="font-bold">{t('tournament.group', { name: GROUP_LETTERS[index] ?? String(index + 1) })}</h2>
              <Table view={view} rows={g.table} highlight={2} />
            </section>
          ))}
          {view.table.length > 0 && <Table view={view} rows={view.table} highlight={view.phase === 'finished' ? 3 : 0} buchholz={view.settings.format === 'swiss'} />}
          {view.matches.some((m) => m.group === null && view.stages[m.stage]?.kind !== 'swiss' && view.stages[m.stage]?.kind !== 'league') && (
            <section className="mt-4">
              <h2 className="font-bold">{t('tournament.bracket')}</h2>
              <ul className="text-sm">
                {printableMatches(view)
                  .filter((m) => m.group === null)
                  .map((m) => (
                    <li key={m.id}>
                      {matchTitle(view, m)}: {label(m.slots[0].player)} – {label(m.slots[1].player)} {resultText(m)}
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </>
      )}
      {kind === 'certificates' &&
        view.podium.map((id, index) => (
          <section key={id} className="flex min-h-[90vh] break-after-page flex-col items-center justify-center gap-6 border-8 border-double border-black p-10 text-center">
            <p className="text-5xl">{['🥇', '🥈', '🥉'][index]}</p>
            <h1 className="text-4xl font-bold">{t('tournament.print.certificate')}</h1>
            <p className="text-xl">{view.settings.name}</p>
            <p className="text-4xl font-bold">{view.players.find((p) => p.id === id)?.name}</p>
            <p className="text-2xl">{t('tournament.print.place', { n: index + 1 })}</p>
            <p className="text-sm">
              {view.disciplines.length > 0 ? (view.settings.sport ?? t('tournament.multiSport')) : local ? view.settings.sport : findGame(view.settings.gameId)?.name} · {new Date(view.serverNow).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
            <p className="mt-10 w-64 border-t border-black pt-1 text-sm">{view.leaderName}</p>
          </section>
        ))}
    </div>
  );
}
