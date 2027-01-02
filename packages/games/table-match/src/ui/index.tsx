/** Oberfläche der Tischpartie: ein paar große Knöpfe, sonst nichts. */
import { HelperPanel } from '@brett-und-blatt/helfer/ui';
import { type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { useState } from 'react';
import type { Outcome, TableMatchMove, TableMatchState } from '../rules';
import './styles.css';

function Board(props: BoardProps<TableMatchState, TableMatchMove>) {
  const { view, legalMoves, onMove, seatNames, systemDueAt } = props;
  const result = <Agreement {...props} />;
  // Ohne Helfer sieht die Tischpartie aus wie immer.
  if (!view.helpers) return result;
  const claimOf = (seat: number) => legalMoves.find((m) => m.type === 'claim' && m.outcome === seat);
  return (
    <HelperPanel
      helpers={view.helpers}
      legalMoves={view.done ? [] : legalMoves}
      onMove={onMove}
      seatNames={seatNames}
      active={view.active}
      dueAt={systemDueAt}
      resultLabel="Wer gewinnt?"
      showResult={!!view.claim || !!view.done}
      onSuggestWinner={legalMoves.some((m) => m.type === 'claim') ? (seat) => onMove(claimOf(seat)!) : undefined}
    >
      {result}
    </HelperPanel>
  );
}

/** Ergebnis vorschlagen, zustimmen oder verschenken. */
function Agreement({ view, legalMoves, onMove, seatNames, viewer }: BoardProps<TableMatchState, TableMatchMove>) {
  const [giving, setGiving] = useState(false);
  const name = (seat: number) => seatNames[seat] ?? `Platz ${seat + 1}`;
  const text = (outcome: Outcome) =>
    outcome === 'coin' ? 'Die Münze entscheidet' : outcome === 'draw' ? 'Unentschieden' : outcome === viewer ? 'Du hast gewonnen' : `${name(outcome)} hat gewonnen`;
  const { claim, done } = view;
  const claims = legalMoves.filter((m) => m.type === 'claim');
  const agree = legalMoves.find((m) => m.type === 'agree');
  const reject = legalMoves.find((m) => m.type === 'reject');
  const give = legalMoves.find((m) => m.type === 'give');
  const left = view.active.filter(Boolean).length;
  const button = (label: string, move: TableMatchMove, kind = '') => (
    <button key={label} type="button" className={`bub-game-button ${kind}`} onClick={() => onMove(move)}>
      {label}
    </button>
  );

  if (done) {
    return (
      <div className="tmatch">
        <p className="tmatch-big">{done.coin ? '🪙 ' : '🏁 '}{done.winner === null ? 'Unentschieden' : `${name(done.winner)} gewinnt`}</p>
      </div>
    );
  }
  return (
    <div className="tmatch">
      {view.rejectedBy !== null && !claim && <p className="tmatch-note">{name(view.rejectedBy)} ist nicht einverstanden. Klärt es und tippt noch einmal.</p>}
      {claim ? (
        <>
          <p className="tmatch-big">{text(claim.outcome)}</p>
          <p className="tmatch-note">
            {claim.by === viewer ? 'Dein Vorschlag.' : `Vorschlag von ${name(claim.by)}.`} Zugestimmt: {claim.agreed.length} von {left}.
          </p>
          {agree && button('✅ Stimmt', agree, 'bub-game-button-primary')}
          {reject && button(agree ? 'Stimmt nicht' : 'Zurücknehmen', reject)}
        </>
      ) : claims.length > 0 ? (
        <>
          <p className="tmatch-note">Spielt am Tisch. Wer hat gewonnen?</p>
          {claims.map((move) => move.outcome !== 'coin' && button(`${move.outcome === 'draw' ? '🤝' : '🏅'} ${text(move.outcome)}`, move))}
          {claims.map((move) => move.outcome === 'coin' && button('🪙 Nicht spielen, Münze werfen', move))}
        </>
      ) : (
        <p className="tmatch-note">Die anderen spielen noch.</p>
      )}
      {give &&
        (giving ? (
          <>
            <p className="tmatch-note">{left > 2 ? 'Du scheidest aus. Sicher?' : 'Die andere Person gewinnt. Sicher?'}</p>
            {button('🎁 Ja, Sieg verschenken', give, 'bub-game-button-danger')}
            <button type="button" className="bub-game-button" onClick={() => setGiving(false)}>Doch nicht</button>
          </>
        ) : (
          <button type="button" className="bub-game-button" onClick={() => setGiving(true)}>🎁 Sieg verschenken</button>
        ))}
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: number; className?: string }) {
  return <span className={`tmatch-seat ${className}`}>{seat + 1}</span>;
}

export const gameUi: GameUi<TableMatchState, TableMatchMove> = {
  Board,
  SeatSymbol,
  sounds: { roll: 'wuerfeln', glassEnd: 'zeit-um', flip: 'wuerfel-einzeln', starter: 'wuerfel-halten', spin: 'wuerfel-einzeln' },
  seatLabel: (seat) => `Platz ${seat + 1}`,
};
