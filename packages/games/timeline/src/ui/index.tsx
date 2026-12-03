import { parseScaleValue, TIMELINE_SET_SIZE } from '../rules';
import { mathToPlain, roundLearningReport } from '@brett-und-blatt/engine';
import { type BoardProps, type GameUi, math, RoundFrame } from '@brett-und-blatt/ui';
import { LearnPicker } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import type { TimelineMove, TimelineQuestion, TimelineState } from '../rules';
import './styles.css';

/** Zahlenstrahl nach der Auflösung (#1130): Skala vom kleinsten zum größten Wert, je Eintrag eine Marke mit Nummer. */
function NumberLine({ question }: { question: TimelineQuestion }) {
  const points = question.order!.map((item, place) => ({ place, name: mathToPlain(question.items[item]!), value: parseScaleValue(question.years![item] ?? '') }));
  const values = points.map((p) => p.value).filter((v): v is number => v !== null);
  if (values.length < 2) return null;
  let min = Math.min(...values);
  let max = Math.max(...values);
  // Null zeigen, wenn sie in der Nähe liegt (negative Zahlen, Brüche zwischen 0 und 1).
  if (min > 0 && min < (max - min) * 2) min = 0;
  if (max < 0 && -max < (max - min) * 2) max = 0;
  const span = max - min || 1;
  const at = (v: number) => `${4 + ((v - min) / span) * 92}%`;
  const ticks = [...new Set([min, max, ...(min < 0 && max > 0 ? [0] : [])])];
  return (
    <div className="tl-scale" role="img" aria-label={`Zahlenstrahl: ${points.map((p) => `${p.name} bei ${question.years![question.order![p.place]!]}`).join(', ')}`}>
      <div className="tl-scale-axis" />
      {ticks.map((t) => (
        <span key={`t${t}`} className="tl-scale-tick" style={{ left: at(t) }}>
          {String(Math.round(t * 1000) / 1000).replace('.', ',').replace('-', '−')}
        </span>
      ))}
      {points.map((p) =>
        p.value === null ? null : (
          <span key={p.place} className="tl-scale-mark" data-row={p.place % 2} style={{ left: at(p.value) }} title={p.name}>
            {p.place + 1}
          </span>
        ),
      )}
    </div>
  );
}

function Solution({ question, mine }: { question: TimelineQuestion; mine: number[] | null }) {
  return (
    <>
    {question.scale === 'number' && <NumberLine question={question} />}
    <ol className="tl-list">
      {question.order!.map((item, place) => (
        <li key={item} className="tl-row" data-state={mine === null ? undefined : mine[place] === item ? 'right' : 'wrong'}>
          <span className="tl-name">{math(question.items[item])}</span>
          {question.years![item] && <span className="tl-year">{question.years![item]}</span>}
          {mine !== null && <span aria-label={mine[place] === item ? 'richtig' : 'falsch'}>{mine[place] === item ? '✓' : '✗'}</span>}
        </li>
      ))}
    </ol>
    </>
  );
}

function Board({ view, legalMoves, onMove, viewer, seatNames, invite }: BoardProps<TimelineState, TimelineMove>) {
  const me = typeof viewer === 'number' ? viewer : null;
  const question = view.questions[view.round]!;
  const [order, setOrder] = useState<number[]>(() => question.items.map((_, i) => i));
  useEffect(() => setOrder(question.items.map((_, i) => i)), [view.round, question.id]);
  const canAnswer = view.phase === 'answer' && me !== null && !view.answered[me] && legalMoves.length > 0;
  const swap = (place: number, to: number) => {
    const next = [...order];
    [next[place], next[to]] = [next[to]!, next[place]!];
    setOrder(next);
  };
  return (
    <RoundFrame
      view={view}
      seatNames={seatNames}
      viewer={viewer}
      title="⏳ Zeitstrahl"
      invite={invite}
      canNext={view.phase === 'reveal' && legalMoves.some((m) => m.type === 'next')}
      onNext={() => onMove({ type: 'next' })}
      wall={
        <>
          <p className="tl-title">{math(question.title)}</p>
          {view.phase === 'answer' ? (
            <ul className="tl-list">
              {question.items.map((item) => (
                <li key={item} className="tl-row">
                  {math(item)}
                </li>
              ))}
            </ul>
          ) : (
            <Solution question={question} mine={null} />
          )}
        </>
      }
    >
      <p className="tl-title">{math(question.title)}</p>
      {canAnswer && (
        <>
          <p className="tl-hint">{question.scale === 'number' ? 'Die kleinste Zahl nach oben' : 'Das Früheste nach oben'}</p>
          <ol className="tl-list">
            {order.map((item, place) => (
              <li key={item} className="tl-row">
                <span className="tl-name">{math(question.items[item])}</span>
                <button type="button" className="tl-arrow" aria-label={`${mathToPlain(question.items[item]!)} nach oben`} disabled={place === 0} onClick={() => swap(place, place - 1)}>
                  ▲
                </button>
                <button type="button" className="tl-arrow" aria-label={`${mathToPlain(question.items[item]!)} nach unten`} disabled={place === order.length - 1} onClick={() => swap(place, place + 1)}>
                  ▼
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="tl-send bub-game-button bub-game-primary" onClick={() => onMove({ type: 'answer', answer: order })}>
            Abgeben
          </button>
        </>
      )}
      {view.phase === 'answer' && !canAnswer && <p className="tl-hint">Warte auf die anderen …</p>}
      {view.phase !== 'answer' && (
        <>
          <Solution question={question} mine={me === null ? null : (view.answers[me] ?? null)} />
          {me !== null && <p className="tl-hint">+{view.gained[me] ?? 0} Punkte</p>}
        </>
      )}
    </RoundFrame>
  );
}

export const gameUi: GameUi<TimelineState, TimelineMove> = {
  // Eigener Lernstoff (#793): Stapel wählen in Einrichtung und Lobby, Antworten an den Karteikasten.
  SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind="event" min={TIMELINE_SET_SIZE} />,
  learning: { report: roundLearningReport },
  Board,
  SeatSymbol: ({ className = '' }) => <span className={className}>⏳</span>,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatScore: (view, seat) => view.scores[seat] ?? 0,
  seatDetail: (view, seat) => (view.phase === 'answer' && view.answered[seat] ? 'fertig' : null),
  sounds: { answered: 'quiz-seite', revealed: 'quiz-aufloesung' },
};
