/** Aufladen (`recharge.ts`): Aufgabe wählen, lösen und die Lösung ansehen. Ohne Zeitdruck; falsch kostet nichts. */
import { CHARGE_GAIN, type ChargeMove, type RechargeView } from '@brett-und-blatt/engine';
import { MathText } from '../math/MathText';
import { QuizPanel } from '../packs/withQuizUi';
import { DrawTask } from './DrawTask';
import './charge.css';

const LEVEL_NAMES = { leicht: 'Leichte Aufgabe', knifflig: 'Knifflige Aufgabe', zeichnen: 'Zeichenaufgabe' } as const;

export interface ChargeBodyProps {
  charge: RechargeView;
  seat: number;
  onMove: (move: ChargeMove) => void;
  /** Was eine Aufgabe einbringt, z. B. „+2 Tatendrang“. */
  gain: (amount: number) => string;
  /** Text, wenn in dieser Runde nichts mehr geht. */
  full: string;
}

export function ChargeBody({ charge, seat, onMove, gain, full }: ChargeBodyProps) {
  const { left, current, last } = charge.seats[seat]!;
  if (current?.drawing) return <DrawTask key={current.id} question={current.question} solution={current.drawing} onRate={(ok) => onMove({ type: 'chargeAnswer', option: ok ? 0 : 1 })} />;
  if (current)
    return (
      <QuizPanel
        key={current.id}
        question={current}
        kicker={`${LEVEL_NAMES[current.level]}: ${gain(CHARGE_GAIN[current.level])}`}
        disabled={false}
        onAnswer={(option) => onMove({ type: 'chargeAnswer', option })}
        onType={current.typed ? (text) => onMove({ type: 'chargeTyped', text }) : undefined}
      />
    );
  return (
    <>
      {last && (
        <p className="bub-charge-result" role="status">
          {last.right ? (
            `${last.question.drawing ? 'Gut gezeichnet!' : 'Richtig!'} ${gain(CHARGE_GAIN[last.level])}.`
          ) : last.question.drawing ? (
            'Nicht schlimm. Die Zeichenaufgabe kommt später wieder.'
          ) : (
            <>
              Noch nicht. Zu „<MathText text={last.question.question} />“ passt: <b><MathText text={last.question.options[last.question.correct] ?? ''} /></b>. Die Aufgabe kommt später wieder.
            </>
          )}
          {last.question.info && (
            <span>
              {' '}
              <MathText text={last.question.info} />
            </span>
          )}
        </p>
      )}
      {left > 0 ? (
        <div className="bub-charge-choice">
          {charge.levels.map((level) => (
            <button key={level} type="button" className="bub-game-button bub-game-primary" onClick={() => onMove({ type: 'charge', level })}>
              {LEVEL_NAMES[level]} ({gain(CHARGE_GAIN[level])})
            </button>
          ))}
        </div>
      ) : (
        <p>{full}</p>
      )}
    </>
  );
}
