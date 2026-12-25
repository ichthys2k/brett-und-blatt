import { ChargeDialog, Die3D, LearnPicker, ScorePop, useLatestEvent, useRollCounter, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import {
  CATEGORY_LABELS,
  LOWER_CATEGORIES,
  UPPER_CATEGORIES,
  calculateScore,
  type Category,
  type KniffelMove,
  type KniffelView,
} from '../rules';
import { RECHARGE_MIN_ITEMS } from '@brett-und-blatt/engine';
import { useState } from 'react';
import './styles.css';

const nameOf = (names: string[], seat: number) => names[seat] ?? `Platz ${seat + 1}`;

function Board({ view, legalMoves, onMove, viewer, seatNames, events, handOnly, hint }: BoardProps<KniffelView, KniffelMove>) {
  const [learning, setLearning] = useState(false);
  const rollKey = useRollCounter(events);
  const scoredPop = useLatestEvent(events, (e) => e.type === 'scored');
  // Fünf Gleiche leuchten golden auf.
  const allSame = view.dice !== null && view.dice.values.every((v) => v === view.dice!.values[0]);
  const myTurn = viewer !== 'spectator' && viewer === view.turn && !view.finished;
  const canRoll = myTurn && legalMoves.some((m) => m.type === 'roll');
  const own = view.charge?.seats[view.turn];
  const canLearn = myTurn && !!own && (own.left > 0 || own.current !== null);
  const canHold = myTurn && view.phase === 'roll' && view.rollsLeft > 0 && view.dice !== null;
  const scorable = new Set(myTurn ? legalMoves.flatMap((m) => (m.type === 'score' ? [m.category] : [])) : []);
  // Tipp: Würfel zum Halten oder Lösen, Würfel-Knopf oder Feld der Tafel.
  const hintDie = hint?.type === 'toggleHold' || hint?.type === 'hold' || hint?.type === 'unhold' ? hint.index : null;
  const hintCategory = hint?.type === 'score' ? hint.category : null;
  // Hand-Ansicht (#100): nur die eigene Spalte der Tafel, die anderen zeigt der Tisch-Bildschirm.
  const seats = handOnly && viewer !== 'spectator' ? [viewer] : view.sheets.map((_, seat) => seat);

  const cell = (seat: number, category: Category) => {
    const filled = view.sheets[seat]!.scores[category];
    if (typeof filled === 'number') {
      const pop = scoredPop.event;
      if (pop && pop.seat === seat && pop.category === category)
        return (
          <span className="kniffel-scored">
            <span key={scoredPop.count} className="bub-plop">
              {filled}
            </span>
            <ScorePop value={filled} trigger={scoredPop.count} big={category === 'kniffel' && filled > 0} />
          </span>
        );
      return <span>{filled}</span>;
    }
    if (seat === view.turn && scorable.has(category) && view.dice) {
      const potential = calculateScore(category, view.dice.values);
      return (
        <button type="button" className={`kniffel-fill${hintCategory === category ? ' kniffel-hint' : ''}`} data-zero={potential === 0 ? 'true' : undefined} onClick={() => onMove({ type: 'score', category })} aria-label={`${CATEGORY_LABELS[category]} mit ${potential} Punkten eintragen`}>
          {potential}
        </button>
      );
    }
    return null;
  };

  const row = (category: Category) => (
    <tr key={category}>
      <th scope="row">{CATEGORY_LABELS[category]}</th>
      {seats.map((seat) => (
        <td key={seat} data-turn={seat === view.turn ? 'true' : undefined}>
          {cell(seat, category)}
        </td>
      ))}
    </tr>
  );

  const sumRow = (label: string, pick: (seat: number) => number, strong = false) => (
    <tr className={strong ? 'kniffel-total' : 'kniffel-sum'}>
      <th scope="row">{label}</th>
      {seats.map((seat) => (
        <td key={seat} data-turn={seat === view.turn ? 'true' : undefined}>
          {pick(seat)}
        </td>
      ))}
    </tr>
  );

  const status = view.finished
    ? 'Spiel beendet'
    : !view.dice
      ? `${nameOf(seatNames, view.turn)} würfelt`
      : view.rollsLeft > 0
        ? `${view.rollsLeft} ${view.rollsLeft === 1 ? 'Wurf' : 'Würfe'} übrig – Würfel antippen zum Halten`
        : 'Kategorie wählen';

  return (
    <div className="kniffel">
      <div className="kniffel-dice-area">
        <div className="kniffel-status">{status}</div>
        <div className="kniffel-dice">
          {(view.dice?.values ?? [1, 2, 3, 4, 5]).map((value, i) => (
            <button
              key={i}
              type="button"
              className={`kniffel-die${hintDie === i ? ' kniffel-hint' : ''}`}
              data-held={view.dice?.held[i] ? 'true' : undefined}
              data-empty={view.dice ? undefined : 'true'}
              onClick={() => canHold && onMove({ type: 'toggleHold', index: i })}
              disabled={!canHold}
              aria-pressed={view.dice?.held[i] ?? false}
              aria-label={view.dice ? `Würfel ${i + 1}: ${value}${view.dice.held[i] ? ', gehalten' : ''}` : `Würfel ${i + 1}`}
            >
              <Die3D
                value={view.dice ? value : null}
                rollKey={rollKey}
                still={view.dice?.held[i]}
                held={view.dice?.held[i]}
                crit={allSame}
                inviting={canRoll && !view.dice}
                delayMs={i * 45}
                className="kniffel-die3d"
              />
            </button>
          ))}
        </div>
        {canRoll ? (
          <button type="button" className={`kniffel-roll bub-game-button bub-game-primary${hint?.type === 'roll' ? ' kniffel-hint' : ''}`} onClick={() => onMove({ type: 'roll' })}>
            {view.dice === null ? 'Würfeln' : `Nochmal würfeln (${view.rollsLeft})`}
          </button>
        ) : null}
        {canLearn ? (
          <button type="button" className="bub-game-button" onClick={() => setLearning(true)}>
            Aufgabe für einen Wurf
          </button>
        ) : null}
        {learning && myTurn && view.charge ? (
          <ChargeDialog charge={view.charge} seat={view.turn} onMove={onMove} gain={() => '+1 Wurf'} full="In diesem Zug gibt es keine Aufgabe mehr." onClose={() => setLearning(false)} />
        ) : null}
      </div>

      <div className="kniffel-sheet-wrap">
        <table className="kniffel-sheet">
          <thead>
            <tr>
              <th scope="col" />
              {seats.map((seat) => (
                <th key={seat} scope="col" data-turn={seat === view.turn ? 'true' : undefined}>
                  {nameOf(seatNames, seat)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {UPPER_CATEGORIES.map(row)}
            {sumRow('Summe oben', (s) => view.sheets[s]!.upperSum)}
            {sumRow('Bonus (ab 63)', (s) => view.sheets[s]!.upperBonus)}
            {LOWER_CATEGORIES.map(row)}
            {sumRow('Gesamt', (s) => view.sheets[s]!.total, true)}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export const gameUi: GameUi<KniffelView, KniffelMove> = {
  SetupExtra: ({ options, setOption }) =>
    options.aufgaben === 'an' ? <LearnPicker classRiddles="auto" options={options} setOption={setOption} optionId="stoff" kind="choice" min={RECHARGE_MIN_ITEMS} images="files" /> : null,
  learning: {
    report: (view, seat) => (view.charge?.results ?? []).filter((r) => r.seat === seat).map((r) => ({ row: r.row, sure: r.right, ...(r.trap ? { trap: r.trap } : {}) })),
  },
  handView: true,
  Board,
  SeatSymbol: ({ className = '' }) => <span className={className}>🎲</span>,
  seatLabel: (seat) => `Spieler ${seat + 1}`,
  sounds: { rolled: 'wuerfeln', scored: 'stein-setzen' },
};
