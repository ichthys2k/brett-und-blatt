import { isBand, parseScaleValue, TIMELINE_SET_SIZE } from '../rules';
import { BAND_STAGES, bandMaxPoints, type BandCard, correctGaps, gapLabel } from '../band';
import { mathToPlain, roundLearningReport } from '@brett-und-blatt/engine';
import { type BoardProps, type GameUi, math, RoundFrame, SpeakButton, useSpokenParts, QuestionMedia } from '@brett-und-blatt/ui';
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

function Solution({ question, mine, speakingPart = null }: { question: TimelineQuestion; mine: number[] | null; speakingPart?: number | null }) {
  return (
    <>
    {question.scale === 'number' && <NumberLine question={question} />}
    <ol className="tl-list">
      {question.order!.map((item, place) => (
        <li key={item} className="tl-row bub-speaking-target" data-speaking={speakingPart === place + 1 || undefined} data-state={mine === null ? undefined : mine[place] === item ? 'right' : 'wrong'}>
          <QuestionMedia image={question.images?.[item]} alt={question.items[item]} wrapClassName="tl-figure" compact />
          <span className="tl-name">{math(question.items[item])}</span>
          {question.years![item] && <span className="tl-year">{question.years![item]}</span>}
          {mine !== null && <span aria-label={mine[place] === item ? 'richtig' : 'falsch'}>{mine[place] === item ? '✓' : '✗'}</span>}
        </li>
      ))}
    </ol>
    </>
  );
}

/** Neue Karte und Hinweisleiter des Zeitbands (#1360): offene Stufen mit Text, die übrigen noch verschlossen. */
function BandCardBox({ question, stage, open, speaking = false }: { question: TimelineQuestion; stage: number; open: boolean; speaking?: boolean }) {
  const hints = question.hints ?? [];
  return (
    <div className="tl-card">
      <p className="tl-card-name bub-speaking-target" data-speaking={speaking || undefined}>
        {math(question.items[0])}
      </p>
      <QuestionMedia image={question.images?.[0]} alt={question.items[0]} compact />
      {!open && question.years?.[0] && <p className="tl-card-year">{question.years[0]}</p>}
      <ol className="tl-ladder" aria-label="Hinweise">
        {hints.map((hint, i) => (
          <li key={i} className="tl-ladder-step" data-open={hint !== null || undefined}>
            {hint ?? `Stufe ${i + 2} öffnet bald`}
          </li>
        ))}
      </ol>
      {open && (
        <p className="tl-hint">
          Stufe {Math.min(stage, BAND_STAGES - 1) + 1} von {BAND_STAGES}: {question.flat ? `richtig bringt bis zu ${bandMaxPoints(0)} Punkte, egal wann` : `jetzt festlegen bringt bis zu ${bandMaxPoints(stage)} Punkte`}
        </p>
      )}
    </div>
  );
}

/**
 * Das gemeinsame Band: Karten nach Jahr, dazwischen die Lücken. In der Antwortzeit sind die Lücken Knöpfe (`onPick`); nach der
 * Auflösung zeigen sie, wie viele dort gelegt haben, welche richtig war und wo die eigene Kerbe saß.
 */
function BandList({ band, pick, onPick, reveal }: { band: BandCard[]; pick: number | null; onPick?: (gap: number) => void; reveal?: { card: string; year: string; value: number; counts: number[]; mine: number | null } }) {
  const right = reveal ? correctGaps(band, reveal.value) : [];
  const gap = (i: number) => {
    const isRight = right.includes(i);
    const label = gapLabel(band, i);
    if (onPick) {
      return (
        <li key={`g${i}`} className="tl-gap-row">
          <button type="button" className="tl-gap bub-game-button" aria-pressed={pick === i} aria-label={`Einordnen ${label}`} onClick={() => onPick(i)}>
            {pick === i ? '▶ Hier eingeordnet' : 'Hier einordnen'}
          </button>
        </li>
      );
    }
    const count = reveal?.counts[i] ?? 0;
    return (
      <li key={`g${i}`} className="tl-gap-row" data-right={isRight || undefined} data-mine={reveal?.mine === i || undefined} aria-label={`${label}: ${count} gelegt${isRight ? ', richtig' : ''}`}>
        {isRight && right[0] === i && reveal ? (
          <span className="tl-gap-card">
            <span className="tl-name">{math(reveal.card)}</span>
            <span className="tl-year">{reveal.year}</span>
          </span>
        ) : (
          <span className="tl-gap-line" />
        )}
        {reveal && (
          <span className="tl-gap-count">
            {reveal.mine === i ? '★ ' : ''}
            {count > 0 ? `${count}×` : ''}
          </span>
        )}
      </li>
    );
  };
  return (
    <ol className="tl-band" aria-label="Zeitband">
      {band.flatMap((card, i) => [
        gap(i),
        <li key={`c${i}`} className="tl-row tl-band-card">
          <QuestionMedia image={card.image} alt={card.name} wrapClassName="tl-figure" compact />
          <span className="tl-name">{math(card.name)}</span>
          <span className="tl-year">{card.year}</span>
        </li>,
      ])}
      {gap(band.length)}
    </ol>
  );
}

function bandReveal(question: TimelineQuestion, answers: (number[] | null)[], me: number | null) {
  const n = question.band!.length;
  const counts = new Array(n + 1).fill(0) as number[];
  for (const a of answers) if (a && a[0] !== undefined && a[0] <= n) counts[a[0]]!++;
  return { card: question.items[0]!, year: question.years?.[0] ?? '', value: question.value ?? 0, counts, mine: me === null ? null : (answers[me]?.[0] ?? null) };
}

function BandBoard({ view, legalMoves, onMove, viewer, seatNames, invite }: BoardProps<TimelineState, TimelineMove>) {
  const me = typeof viewer === 'number' ? viewer : null;
  const question = view.questions[view.round]!;
  const band = question.band!;
  const stage = view.stage ?? 0;
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => setPick(null), [view.round]);
  const canAnswer = view.phase === 'answer' && me !== null && !view.answered[me] && legalMoves.length > 0;
  const answering = view.phase === 'answer';
  // Vorlesen (#1508): nur der Name der Karte (nie das Jahr). Die Hinweise sind erzeugte Sätze ohne Aufnahme und blieben still.
  const speech = useSpokenParts([question.items[0]!], `b:${view.round}`);
  return (
    <RoundFrame
      view={view}
      seatNames={seatNames}
      viewer={viewer}
      title="⏳ Zeitband"
      invite={invite}
      canNext={view.phase === 'reveal' && legalMoves.some((m) => m.type === 'next')}
      onNext={() => onMove({ type: 'next' })}
      wall={
        <>
          <BandCardBox question={question} stage={stage} open={answering} />
          <BandList band={band} pick={null} reveal={answering ? undefined : bandReveal(question, view.answers, null)} />
        </>
      }
    >
      <BandCardBox question={question} stage={stage} open={answering} speaking={speech.part === 0} />
      <SpeakButton speak={speech.speak} label="Karte vorlesen" />
      {canAnswer && (
        <>
          <div className="tl-answer">
            <BandList band={band} pick={pick} onPick={setPick} />
            <button type="button" className="tl-send bub-game-button bub-game-primary" disabled={pick === null} onClick={() => pick !== null && onMove({ type: 'answer', answer: [pick] })}>
              Festlegen
            </button>
          </div>
        </>
      )}
      {answering && !canAnswer && (
        <>
          <p className="tl-hint">Warte auf die anderen …</p>
          <BandList band={band} pick={null} reveal={undefined} />
        </>
      )}
      {!answering && (
        <>
          <BandList band={band} pick={null} reveal={bandReveal(question, view.answers, me)} />
          {me !== null && <p className="tl-hint">+{view.gained[me] ?? 0} {(view.gained[me] ?? 0) === 1 ? 'Punkt' : 'Punkte'}{view.answerStages?.[me] != null ? ` (gelegt auf Stufe ${view.answerStages[me]! + 1})` : ''}</p>}
        </>
      )}
    </RoundFrame>
  );
}

function Board(props: BoardProps<TimelineState, TimelineMove>) {
  const question = props.view.questions[props.view.round];
  return question && isBand(question) ? <BandBoard {...props} /> : <OrderBoard {...props} />;
}

function OrderBoard({ view, legalMoves, onMove, viewer, seatNames, invite }: BoardProps<TimelineState, TimelineMove>) {
  const me = typeof viewer === 'number' ? viewer : null;
  const question = view.questions[view.round]!;
  // Die Reihenfolge gehört zu ihrer Frage: Überspringt die Leitung (#2346), wechselt sie ohne Auflösung dazwischen.
  const key = `${view.round}:${question.id}`;
  const [sorted, setSorted] = useState<{ key: string; order: number[] } | null>(null);
  const order = sorted?.key === key ? sorted.order : question.items.map((_, i) => i);
  const setOrder = (next: number[]) => setSorted({ key, order: next });
  const canAnswer = view.phase === 'answer' && me !== null && !view.answered[me] && legalMoves.length > 0;
  // Vorlesen (#1508): Titel und Einträge in der Reihenfolge auf dem Bildschirm; in der Auflösung die richtige Reihenfolge.
  const spokenItems = view.phase === 'answer' ? (canAnswer ? order : question.items.map((_, i) => i)) : question.order!;
  const speech = useSpokenParts([question.title, ...spokenItems.map((i) => question.items[i]!)], `o:${view.round}:${view.phase}`);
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
              {question.items.map((item, i) => (
                <li key={item} className="tl-row">
                  <QuestionMedia image={question.images?.[i]} alt={item} wrapClassName="tl-figure" compact />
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
      <p className="tl-title bub-speaking-target" data-speaking={speech.part === 0 || undefined}>
        {math(question.title)}
      </p>
      <SpeakButton speak={speech.speak} label="Vorlesen" />
      {canAnswer && (
        <>
          <p className="tl-hint">{question.scale === 'number' ? 'Die kleinste Zahl nach oben' : 'Das Früheste nach oben'}</p>
          <div className="tl-answer">
            <ol className="tl-list">
              {order.map((item, place) => (
                <li key={item} className="tl-row bub-speaking-target" data-speaking={speech.part === place + 1 || undefined}>
                  <QuestionMedia image={question.images?.[item]} alt={question.items[item]} wrapClassName="tl-figure" compact />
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
          </div>
        </>
      )}
      {view.phase === 'answer' && !canAnswer && <p className="tl-hint">Warte auf die anderen …</p>}
      {view.phase !== 'answer' && (
        <>
          <Solution question={question} mine={me === null ? null : (view.answers[me] ?? null)} speakingPart={speech.part} />
          {me !== null && <p className="tl-hint">+{view.gained[me] ?? 0} Punkte</p>}
        </>
      )}
    </RoundFrame>
  );
}

export const gameUi: GameUi<TimelineState, TimelineMove> = {
  // Eigener Lernstoff (#793): Stapel wählen in Einrichtung und Lobby, Antworten an den Karteikasten.
  SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind="event" min={TIMELINE_SET_SIZE} images="files" />,
  learning: { report: roundLearningReport },
  Board,
  SeatSymbol: ({ className = '' }) => <span className={className}>⏳</span>,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatScore: (view, seat) => view.scores[seat] ?? 0,
  seatDetail: (view, seat) => (view.phase === 'answer' && view.answered[seat] ? 'fertig' : null),
  sounds: { answered: 'quiz-seite', revealed: 'quiz-aufloesung' },
};
