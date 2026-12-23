/** Aufladen: Aufgabe wählen, lösen und die Lösung ansehen. Ohne Zeitdruck; falsch kostet nichts. */
import { CHARGE_GAIN, type ChargeMove, type RechargeView } from '@brett-und-blatt/engine';
import { math, QuizPanel } from '@brett-und-blatt/ui';
import { Panel } from './cards';
import { DrawTask } from './DrawTask';

const LEVEL_NAMES = { leicht: 'Leichte Aufgabe', knifflig: 'Knifflige Aufgabe', zeichnen: 'Zeichenaufgabe' } as const;

export function ChargePanel({ charge, seat, onMove, onClose }: { charge: RechargeView; seat: number; onMove: (move: ChargeMove) => void; onClose: () => void }) {
  const { left, current, last } = charge.seats[seat]!;
  return (
    <Panel title="Aufladen" onClose={onClose}>
      {current?.drawing ? (
        <DrawTask key={current.id} question={current.question} solution={current.drawing} onRate={(ok) => onMove({ type: 'chargeAnswer', option: ok ? 0 : 1 })} />
      ) : current ? (
        <QuizPanel
          key={current.id}
          question={current}
          kicker={`${LEVEL_NAMES[current.level]}: +${CHARGE_GAIN[current.level]} Tatendrang`}
          disabled={false}
          onAnswer={(option) => onMove({ type: 'chargeAnswer', option })}
          onType={current.typed ? (text) => onMove({ type: 'chargeTyped', text }) : undefined}
        />
      ) : (
        <>
          {last && (
            <p className="degg-charge-result" role="status">
              {last.right ? (
                `${last.question.drawing ? 'Gut gezeichnet!' : 'Richtig!'} +${CHARGE_GAIN[last.level]} Tatendrang.`
              ) : last.question.drawing ? (
                'Nicht schlimm. Die Zeichenaufgabe kommt später wieder.'
              ) : (
                <>
                  Noch nicht. Zu „{math(last.question.question)}“ passt: <b>{math(last.question.options[last.question.correct] ?? '')}</b>. Die Aufgabe kommt später wieder.
                </>
              )}
              {last.question.info && <span> {math(last.question.info)}</span>}
            </p>
          )}
          {left > 0 ? (
            <div className="degg-charge-choice">
              {charge.levels.map((level) => (
                <button key={level} type="button" className="bub-game-button bub-game-primary" onClick={() => onMove({ type: 'charge', level })}>
                  {LEVEL_NAMES[level]} (+{CHARGE_GAIN[level]})
                </button>
              ))}
            </div>
          ) : (
            <p>In dieser Runde ist genug geladen.</p>
          )}
        </>
      )}
    </Panel>
  );
}
