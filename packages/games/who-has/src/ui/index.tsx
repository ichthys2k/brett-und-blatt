import { type BoardProps, type GameUi, LearnPicker, math, RoundWall, SpeakButton, useSpokenParts, QuestionMedia } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { elapsedSeconds, formatTime, learningReport, WHO_HAS_LEARN_MIN, type WhoHasMove, type WhoHasView } from '../rules';
import './styles.css';

/** Endet der Stoff selbst mit „?“, kommt kein zweites dazu. */
const bare = (text: string) => text.replace(/\s*\?+$/, '');

const recordKey = (view: WhoHasView) => `bub-who-has-record:${view.name}:${view.total}`;

function readRecord(view: WhoHasView): number | null {
  try {
    const value = Number(localStorage.getItem(recordKey(view)));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** Kettenfortschritt: je Karte ein Glied, die gelegten sind gefüllt. */
function Progress({ view }: { view: WhoHasView }) {
  const laid = view.chain.length;
  return (
    <div className="wh-progress" role="img" aria-label={`${laid} von ${view.total} Karten gelegt`}>
      {Array.from({ length: view.total }, (_, i) => (
        <span key={i} className="wh-link" data-state={i < laid ? 'done' : i === laid && view.over === null ? 'now' : 'open'} />
      ))}
    </div>
  );
}

function Clock({ view }: { view: WhoHasView }) {
  return (
    <div className="wh-clock" aria-live="off">
      <strong>{formatTime(elapsedSeconds(view))}</strong>
      {view.wrongTaps > 0 && (
        <span className="wh-penalty">
          {view.wrongTaps}× falsch (+{view.wrongTaps * view.penalty} s)
        </span>
      )}
    </div>
  );
}

function Finish({ view }: { view: WhoHasView }) {
  const time = elapsedSeconds(view);
  const [record, setRecord] = useState<{ best: number | null; fresh: boolean } | null>(null);
  const saved = useRef(false);
  useEffect(() => {
    if (view.over !== 'done' || saved.current) return;
    saved.current = true;
    const before = readRecord(view);
    const fresh = before === null || time < before;
    if (fresh) {
      try {
        localStorage.setItem(recordKey(view), String(time));
      } catch {
        // Ohne Speicher gibt es keinen Rekord.
      }
    }
    setRecord({ best: fresh ? time : before, fresh: fresh && before !== null });
  }, [view, time]);
  if (view.over === 'timeout') return <p className="wh-end">Die Kette ist nicht fertig geworden. Versucht es noch einmal!</p>;
  return (
    <div className="wh-end" role="status">
      <p className="wh-end-title">🎉 Geschafft in {formatTime(time)} Minuten!</p>
      {record?.fresh && <p>Neuer Klassenrekord!</p>}
      {record && !record.fresh && record.best !== null && <p>Euer Rekord: {formatTime(record.best)}</p>}
      <p className="wh-end-sub">
        {view.wrongTaps === 0 ? 'Ohne einen falschen Tipp.' : `${view.wrongTaps} falsche Tipps (+${view.wrongTaps * view.penalty} Strafsekunden).`}
      </p>
    </div>
  );
}

function Board({ view, legalMoves, onMove, viewer, seatNames, invite }: BoardProps<WhoHasView, WhoHasMove>) {
  const me = typeof viewer === 'number' ? viewer : null;
  const [showWall, setShowWall] = useState(false);
  const claims = legalMoves.filter((m): m is Extract<WhoHasMove, { type: 'claim' }> => m.type === 'claim');
  const last = view.chain[view.chain.length - 1];
  const name = (seat: number) => seatNames[seat] ?? `Platz ${seat + 1}`;
  const question = view.current === null ? null : view.current;
  // Vorlesen (#1508): die offene Frage der Kette (öffentlich); die eigenen Handkarten bleiben still.
  const speech = useSpokenParts(question === null ? null : [question], `q:${view.chain.length}:${question ?? ''}`);
  const wallQuestion = (
    <>
      <p className="wh-wall-question">{question === null ? 'Geschafft!' : <>Wer hat {math(bare(question))}?</>}</p>
      {question !== null && <QuestionMedia image={view.currentImage} alt={question} />}
      <Clock view={view} />
      <Progress view={view} />
      {view.over && <Finish view={view} />}
    </>
  );
  return (
    <div className="wh-board" data-over={view.over ?? undefined}>
      <div className="wh-bar">
        <span>
          {view.name} · Karte {Math.min(view.chain.length + 1, view.total)} von {view.total}
        </span>
        <Clock view={view} />
        <button type="button" className="wh-tafel" onClick={() => setShowWall(true)}>
          📺 Tafel
        </button>
      </div>
      <Progress view={view} />
      <section className="wh-question" aria-live="polite">
        {question === null ? (
          <Finish view={view} />
        ) : (
          <>
            <p className="wh-ask-label">{view.chain.length === 0 ? 'Los geht’s! Wer hat …' : 'Wer hat …'}</p>
            <p className="wh-ask bub-speaking-target" data-speaking={speech.part === 0 || undefined}>
              {math(bare(question))}?
            </p>
            <QuestionMedia image={view.currentImage} alt={question} compact />
            <SpeakButton speak={speech.speak} label="Frage vorlesen" />
            {last && (
              <p className="wh-last">
                {name(last.seat)} hatte {math(last.answer)}.
              </p>
            )}
          </>
        )}
      </section>
      {view.over === null && me !== null && view.hand.length > 0 && (
        <section className="wh-hand" aria-label="Deine Karten">
          {view.hand.map((card) => {
            const move = claims.find((m) => m.card === card.id);
            return (
              <button key={card.id} type="button" className="wh-card" disabled={!move} onClick={() => move && onMove(move)}>
                <span className="wh-have">Ich habe</span>
                <span className="wh-answer">{math(card.answer)}</span>
                <span className="wh-rule" />
                <span className="wh-next">{card.ask ? <>Wer hat {math(bare(card.ask))}?</> : 'Das ist die letzte Karte!'}</span>
                {/* Die Karte ist selbst ein Knopf: Das Bild vergrößert man an der großen Frage. */}
                {card.askImage && <QuestionMedia image={card.askImage} alt={card.ask} compact enlarge={false} sound={false} />}
              </button>
            );
          })}
        </section>
      )}
      {view.over === null && me !== null && view.hand.length === 0 && <p className="wh-wait">Du hast keine Karte mehr. Hör zu und hilf den anderen!</p>}
      {view.over === null && me === null && <p className="wh-wait">Die Kinder suchen ihre Karten …</p>}
      {view.over === null && (
        <p className="wh-left">
          {view.left.filter((n) => n > 0).length} von {view.seats} Plätzen haben noch Karten ({view.total - view.chain.length} offen).
        </p>
      )}
      {showWall && (
        <RoundWall title="🔗 Wer hat …?" link={invite?.link} onClose={() => setShowWall(false)}>
          {wallQuestion}
        </RoundWall>
      )}
    </div>
  );
}

export const gameUi: GameUi<WhoHasView, WhoHasMove> = {
  // Eigener Lernstoff: Stapel wählen in Einrichtung und Lobby, Antworten an den Karteikasten.
  SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind="pair" min={WHO_HAS_LEARN_MIN} images="files" />,
  learning: { report: learningReport },
  Board,
  SeatSymbol: ({ className = '' }) => <span className={className}>🔗</span>,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatScore: (view, seat) => view.right[seat] ?? 0,
  seatDetail: (view, seat) => ((view.left[seat] ?? 0) > 0 ? `${view.left[seat]} Karten` : 'fertig'),
  sounds: { claimed: 'quiz-richtig', wrongTap: 'quiz-falsch', finished: 'sieg', timeout: 'niederlage' },
};
