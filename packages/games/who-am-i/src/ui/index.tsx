import { LearnPicker, math, QuestionMedia } from '@brett-und-blatt/ui';
import { WHO_LEARN_MIN, learningReport } from '../rules';
/**
 * Oberfläche von „Wer bin ich?“: Begriffe der anderen (der eigene bleibt verdeckt), Fragen,
 * Raten und im freien Modus die Ja-Nein-Vielleicht-Knöpfe der Mitspieler.
 */
import type { SeatId } from '@brett-und-blatt/engine';
import { RoundClock, WordInput, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { questionOf, termOf } from '../catalog';
import { MAX_ASKS_PER_TURN, MAYBE, NO, YES, packOf, type Answer, type HistoryEntry, type WhoMove, type WhoState } from '../rules';
import './styles.css';
import { mathToPlain } from '@brett-und-blatt/engine';

const COLORS = ['#7c3aed', '#db2777', '#2563eb', '#16a34a', '#d97706', '#0891b2', '#dc2626', '#4d7c0f', '#9333ea', '#ea580c'];

function SeatSymbol({ seat, className }: { seat: SeatId; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill={COLORS[seat % COLORS.length]} />
      <text x="12" y="16.5" textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff">
        ?
      </text>
    </svg>
  );
}

const ANSWER_LABEL: Record<Answer, string> = { 0: '✅ Ja', 1: '❌ Nein', 2: '🤷 Vielleicht' };

function questionText(view: WhoState, id: string | null): string {
  if (id === null) return 'laut gefragt';
  return questionOf(packOf(view), id)?.text ?? id;
}

function History({ view, entries, title }: { view: WhoState; entries: HistoryEntry[]; title: string }) {
  const pack = packOf(view);
  return (
    <section className="wbi-history">
      <h3>{title}</h3>
      {entries.length === 0 ? (
        <p className="wbi-muted">Noch keine Fragen.</p>
      ) : (
        <ol>
          {entries.map((entry, i) => (
            <li key={i}>
              {entry.kind === 'ask' && (
                <>
                  <span>{math(questionText(view, entry.question))}</span>
                  <strong className={`wbi-answer is-${entry.answer}`}>{ANSWER_LABEL[entry.answer]}</strong>
                </>
              )}
              {entry.kind === 'guess' && (
                <span>
                  {entry.correct ? '🎉 Richtig geraten: ' : '🙈 Falsch geraten'}
                  {entry.term && `${entry.correct ? '' : ': '}${termOf(pack, entry.term)?.emoji ?? ''} ${mathToPlain(termOf(pack, entry.term)?.name ?? '')}`}
                </span>
              )}
              {entry.kind === 'pass' && <span className="wbi-muted">Zug beendet</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Players({ view, viewer, names }: { view: WhoState; viewer: SeatId | 'spectator'; names: string[] }) {
  const pack = packOf(view);
  return (
    <ul className="wbi-players">
      {names.map((name, seat) => {
        const term = termOf(pack, view.terms[seat] ?? null);
        const isTurn = view.phase !== 'done' && view.turn === seat;
        return (
          <li key={seat} className={`wbi-player ${isTurn ? 'is-turn' : ''} ${view.solved[seat] ? 'is-solved' : ''}`}>
            <span className="wbi-forehead" aria-label={term ? mathToPlain(term.name) : 'Verdeckt'}>
              <span className="wbi-emoji" aria-hidden="true">
                {term ? term.emoji : '❓'}
              </span>
              {term?.image && <QuestionMedia image={term.image} alt={term.name} compact />}
              <span className="wbi-term">{term ? math(term.name) : seat === viewer ? 'Das bist du!' : 'verdeckt'}</span>
            </span>
            <span className="wbi-name">
              <SeatSymbol seat={seat} className="wbi-seat-icon" />
              {name}
            </span>
            <span className="wbi-meta">
              {view.solved[seat] ? `✓ ${view.scores[seat]} Pkt.` : `${view.maxTurns - view.turnsTaken[seat]!} Züge`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// Die Fragenliste steht auch, wenn jemand anderes dran ist (dann gesperrt): So sieht das
// Spielfeld unabhängig vom Startspieler gleich aus, und man kann die nächste Frage vorbereiten.
function AskPanel({ view, seat, legal, onMove, turnName }: { view: WhoState; seat: SeatId; legal: WhoMove[]; onMove: (move: WhoMove) => void; turnName: string }) {
  const active = view.turn === seat && legal.length > 0;
  const pack = packOf(view);
  const open = new Set(legal.flatMap((m) => (m.type === 'ask' ? [m.question] : [])));
  const taken = new Set(view.terms.filter((t, s): t is string => t !== null && s !== seat));
  const wrong = new Set(view.history[seat]!.flatMap((h) => (h.kind === 'guess' && h.term && !h.correct ? [h.term] : [])));
  return (
    <div className="wbi-panel">
      <p className="wbi-call">
        {active ? <>Du bist dran{view.asksThisTurn > 0 ? ` – noch ${MAX_ASKS_PER_TURN - view.asksThisTurn} Frage${MAX_ASKS_PER_TURN - view.asksThisTurn === 1 ? '' : 'n'} in diesem Zug` : ''}. Frag nach dir selbst oder rate!</> : `${turnName} ist dran – die Fragen kannst du dir schon ansehen.`}
      </p>
      {view.mode === 'free' && (
        <button type="button" className="wbi-button wbi-primary bub-game-button bub-game-primary" disabled={!active} onClick={() => onMove({ type: 'askAloud' })}>
          🗣️ Ich stelle meine Frage laut
        </button>
      )}
      {pack.questions.length > 0 && <details className="wbi-questions" open={view.mode === 'catalog'}>
        <summary>{view.mode === 'catalog' ? 'Frage wählen' : 'Oder eine Frage aus dem Katalog'}</summary>
        <div className="wbi-question-list">
          {pack.questions.map((q) => (
            <button key={q.id} type="button" className="wbi-question" disabled={!open.has(q.id)} onClick={() => onMove({ type: 'ask', question: q.id })}>
              {math(q.text)}
            </button>
          ))}
        </div>
      </details>}
      {view.mode === 'free' ? (
        <WordInput disabled={!active} label="Raten: Wer bin ich?" placeholder="Ich bin …" submitLabel="Raten" onSubmit={(text) => onMove({ type: 'guessText', text })} />
      ) : (
        <details className="wbi-guess">
          <summary>Raten</summary>
          <div className="wbi-guess-grid">
            {pack.terms.map((term) => (
              <button
                key={term.id}
                type="button"
                className={`wbi-guess-term ${taken.has(term.id) ? 'is-taken' : ''} ${wrong.has(term.id) ? 'is-wrong' : ''}`}
                disabled={!active || taken.has(term.id) || wrong.has(term.id)}
                title={taken.has(term.id) ? 'Diesen Begriff hat schon jemand anderes' : undefined}
                onClick={() => onMove({ type: 'guess', term: term.id })}
              >
                <span aria-hidden="true">{term.emoji}</span> {math(term.name)}
                {/* Die Kachel ist selbst ein Knopf: hier ohne Großansicht. */}
                {term.image && <QuestionMedia image={term.image} alt={term.name} compact enlarge={false} sound={false} />}
              </button>
            ))}
          </div>
        </details>
      )}
      <button type="button" className="wbi-button bub-game-button" disabled={!active} onClick={() => onMove({ type: 'pass' })}>
        {view.asksThisTurn > 0 ? 'Zug beenden' : 'Aussetzen'}
      </button>
    </div>
  );
}

function AnswerPanel({ view, names, legal, onMove }: { view: WhoState; names: string[]; legal: WhoMove[]; onMove: (move: WhoMove) => void }) {
  const pending = view.pending!;
  const term = termOf(packOf(view), view.terms[view.turn] ?? null);
  const waiting = pending.vote.voters.filter((s) => pending.vote.ballots[s] === null).length;
  return (
    <div className="wbi-panel">
      <p className="wbi-call">
        {pending.question === null ? `${names[view.turn]} stellt die Frage laut – hört gut zu!` : `${names[view.turn]} fragt: „${mathToPlain(questionText(view, pending.question))}“`}
      </p>
      {term && (
        <p className="wbi-muted">
          {names[view.turn]} ist: {term.emoji} <strong>{math(term.name)}</strong>
        </p>
      )}
      {term?.image && <QuestionMedia image={term.image} alt={term.name} compact />}
      {legal.length > 0 ? (
        <div className="wbi-answers">
          {([YES, NO, MAYBE] as Answer[]).map((value) => (
            <button key={value} type="button" className="wbi-button bub-game-button" onClick={() => onMove({ type: 'answer', value })}>
              {ANSWER_LABEL[value]}
            </button>
          ))}
        </div>
      ) : (
        <p className="wbi-muted">Warte auf {waiting} Antwort{waiting === 1 ? '' : 'en'} …</p>
      )}
    </div>
  );
}

/** Zeitrunde: Uhr, der Begriff groß für die Helfenden, Knöpfe und am Ende der Rückblick. */
function TimeBoard({ view, viewer, names, legalMoves, onMove, systemDueAt }: { view: WhoState; viewer: SeatId | 'spectator'; names: string[]; legalMoves: WhoMove[]; onMove: (move: WhoMove) => void; systemDueAt: number | null | undefined }) {
  const pack = packOf(view);
  const time = view.time!;
  const term = termOf(pack, view.terms[view.turn] ?? null);
  const guessing = viewer === view.turn;
  const can = (type: WhoMove['type']) => legalMoves.some((m) => m.type === type);
  // Zwischen den Runden der letzte Rater, am Ende alle.
  const shown = view.phase === 'run' ? [] : [...new Set(time.log.map((e) => e.seat))].slice(view.phase === 'done' ? 0 : -1);
  return (
    <div className="wbi-root">
      {view.phase !== 'done' && (
        <p className="wbi-call">
          Runde {time.round + 1} von {view.seats}: <strong>{names[view.turn]}</strong> rät.
        </p>
      )}
      {view.phase === 'run' && <RoundClock dueAt={systemDueAt} seconds={time.seconds} />}
      {view.phase === 'ready' && (
        <div className="wbi-panel">
          {can('start') ? (
            <button type="button" className="wbi-button wbi-primary bub-game-button bub-game-primary" onClick={() => onMove({ type: 'start' })}>
              ▶️ Los! ({time.seconds} Sekunden)
            </button>
          ) : (
            <p className="wbi-muted">Gleich geht es los …</p>
          )}
          <p className="wbi-muted">{names[view.turn]} darf nicht auf den Begriff schauen.</p>
        </div>
      )}
      {view.phase === 'run' && (
        <div className="wbi-panel">
          {term && !guessing ? (
            <p className="wbi-forehead">
              <span className="wbi-emoji" aria-hidden="true">
                {term.emoji}
              </span>
              {term.image && <QuestionMedia image={term.image} alt={term.name} compact />}
              <span className="wbi-term">{math(term.name)}</span>
            </p>
          ) : (
            <p className="wbi-call">{guessing ? 'Hör zu und rate!' : 'Begriff verdeckt'}</p>
          )}
          {guessing && <WordInput label="Raten" placeholder="Ich bin …" submitLabel="Raten" onSubmit={(text) => onMove({ type: 'guessText', text })} />}
          <div className="wbi-answers">
            {can('correct') && (
              <button type="button" className="wbi-button wbi-primary bub-game-button bub-game-primary" onClick={() => onMove({ type: 'correct' })}>
                ✅ Richtig!
              </button>
            )}
            {can('skip') && (
              <button type="button" className="wbi-button bub-game-button" onClick={() => onMove({ type: 'skip' })}>
                ⏭️ Weiter
              </button>
            )}
          </div>
        </div>
      )}
      <ul className="wbi-players">
        {names.map((name, seat) => (
          <li key={seat} className={`wbi-player ${view.phase !== 'done' && view.turn === seat ? 'is-turn' : ''}`}>
            <span className="wbi-name">
              <SeatSymbol seat={seat} className="wbi-seat-icon" />
              {name}
            </span>
            <span className="wbi-meta">{view.scores[seat]} erraten</span>
          </li>
        ))}
      </ul>
      <div className="wbi-histories">
        {shown.map((seat) => (
          <section key={seat} className="wbi-history">
            <h3>Rückblick: {names[seat]}</h3>
            <ol>
              {time.log
                .filter((e) => e.seat === seat)
                .map((e, i) => (
                  <li key={i}>
                    <span>{math(termOf(pack, e.term)?.name ?? '')}</span>
                    <strong>{e.ok ? '✅' : '⏭️'}</strong>
                  </li>
                ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}

function Board({ view, viewer, legalMoves, onMove, seatNames, systemDueAt }: BoardProps<WhoState, WhoMove>) {
  const names = seatNames.length === view.seats ? seatNames : Array.from({ length: view.seats }, (_, i) => `Platz ${i + 1}`);
  if (view.time) return <TimeBoard view={view} viewer={viewer} names={names} legalMoves={legalMoves} onMove={onMove} systemDueAt={systemDueAt} />;
  const myTurn = view.phase === 'ask' && viewer === view.turn && legalMoves.length > 0;
  return (
    <div className="wbi-root">
      <Players view={view} viewer={viewer} names={names} />
      {view.phase === 'ask' && typeof viewer === 'number' && <AskPanel view={view} seat={viewer} legal={myTurn ? legalMoves : []} onMove={onMove} turnName={names[view.turn]!} />}
      {view.phase === 'answer' && view.pending && <AnswerPanel view={view} names={names} legal={legalMoves} onMove={onMove} />}
      {view.phase === 'ask' && typeof viewer !== 'number' && <p className="wbi-call">{names[view.turn]} ist dran.</p>}
      {view.phase === 'done' && <p className="wbi-call">Alle Begriffe sind aufgedeckt.</p>}
      <div className="wbi-histories">
        {typeof viewer === 'number' && <History view={view} entries={view.history[viewer] ?? []} title="Deine Fragen" />}
        {view.phase !== 'done' && view.turn !== viewer && <History view={view} entries={view.history[view.turn] ?? []} title={`Fragen von ${names[view.turn]}`} />}
      </div>
    </div>
  );
}

export const gameUi: GameUi<WhoState, WhoMove> = {
  // Eigener Lernstoff (#795): Begriffe mit Hinweisen oder Steckbriefe; der erratene Begriff geht an den Karteikasten.
  SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind={['term', 'profile']} min={WHO_LEARN_MIN} images="files" />,
  learning: { report: learningReport },
  Board,
  SeatSymbol,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatDetail: (view, seat) => (view.time ? `${view.scores[seat]} erraten` : view.solved[seat] ? 'erraten' : `${view.maxTurns - view.turnsTaken[seat]!} Züge`),
  seatScore: (view, seat) => view.scores[seat] ?? 0,
  sounds: {
    answered: 'karte-umdrehen',
    voted: 'bingo-stempel',
    solved: 'quiz-richtig',
    wrongGuess: 'quiz-falsch',
    nextTurn: 'zug-hinweis',
  },
};

