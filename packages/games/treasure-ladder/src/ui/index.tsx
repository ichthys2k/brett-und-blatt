import { LADDER_LEARN_MIN } from '../questions';
import { learningReport } from '../rules';
import { groupLearningReport, laneIndexOf, type LadderGroupView } from '../group';
import { isGroup, type LadderView } from '../module';
import type { CSSProperties } from 'react';
import { answerPartKind, answerSpeechParts, askConfirm, type BoardProps, type GameUi, math, optionOfPart, QuestionMedia, questionSpeechParts, SpeakButton, useSpokenParts } from '@brett-und-blatt/ui';
import { AnswerPad, LearnPicker } from '@brett-und-blatt/ui';
import {
  LIFELINE_NAMES,
  LIFELINE_ORDER,
  PRIZES,
  STAGES,
  fallbackPrize,
  formatTaler,
  prizeBefore,
  safeStages,
  startLifelines,
  type LadderMove,
  type LadderState,
  type Lifeline,
} from '../rules';
import { OPTION_LETTERS } from '../describe';
import { lifelineImage, paintImage } from './bilder';
import { GroupBoard, laneName } from './group';
import { AudienceBars, LIFELINE_ICONS, Ladder } from './parts';
import './styles.css';
import { mathToPlain, toolDrawsImage } from '@brett-und-blatt/engine';

function TreasureSymbol({ className }: { className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      🪜
    </span>
  );
}

function SoloBoard({ view, legalMoves, onMove }: BoardProps<LadderState, LadderMove>) {
  const canMove = (m: LadderMove) =>
    legalMoves.some((legal) => JSON.stringify(legal) === JSON.stringify(m));
  const q = view.question;
  const prizeNow = PRIZES[view.stage - 1]!;
  const secured = prizeBefore(view.stage);
  const fallback = fallbackPrize(view.variant, view.stage);
  const canQuit = legalMoves.some((m) => m.type === 'quit');
  const canNext = legalMoves.some((m) => m.type === 'next');

  const quit = async () => {
    if (!canQuit) return;
    const ok = await askConfirm({
      title: `Aussteigen und ${formatTaler(secured)} Taler mitnehmen?`,
      text: `Bei einer falschen Antwort blieben dir ${formatTaler(fallback)} Taler.`,
      action: 'Aussteigen',
    });
    if (ok) onMove({ type: 'quit' });
  };

  const over = view.phase === 'over';
  const coin = paintImage('taler');
  const hostess = paintImage('wirtin');
  const chest = view.outcome === 'won' ? paintImage('truhe') : view.winnings > 0 ? paintImage('taler') : paintImage('truhe-zu');
  const revealed = view.phase !== 'question';

  // Vorlesen (#1508): Frage mit Antworten (entfernte Antworten stumm; getippt nur die Frage), nach der Auflösung Urteil, Lösung, Erklärung.
  const right = view.chosen === q.correct;
  const speechParts = revealed
    ? answerSpeechParts(right, q.options[q.correct] ?? '', q.info || undefined)
    : questionSpeechParts(q.prompt, view.typed ? [] : q.options.map((text, i) => (view.removed.includes(i) ? '' : text)));
  const speech = useSpokenParts(speechParts, `${revealed ? 'a' : 'q'}:${q.id}`);
  const speakingOption = revealed ? null : optionOfPart(speech.part);
  const revealKind = revealed ? answerPartKind(speech.part, right, Boolean(q.info)) : null;

  return (
    <div className="sl-root">
    <div className="sl-layout">
      <div className="sl-main">
        <div className="sl-header">
          <span className="sl-pill">Stufe {view.stage} von {STAGES}</span>
          <span className="sl-pill sl-pill-gold">
            {coin && <img className="sl-art sl-coin" src={coin} alt="" draggable={false} />}
            Frage um {formatTaler(prizeNow)} Taler
          </span>
          <span className="sl-pill" title="So viel nimmst du mit, wenn du jetzt aussteigst">Sicher: {formatTaler(view.phase === 'question' ? secured : view.winnings)}</span>
        </div>

        {over && (
          <div className="sl-result bub-game-panel" role="status" data-outcome={view.outcome ?? undefined}>
            <div className="sl-result-icon" aria-hidden="true">
              {chest && <img className="sl-art sl-result-art" src={chest} alt="" draggable={false} />}
              <span className="sl-glyph">{view.outcome === 'won' ? '👑' : view.winnings > 0 ? '💰' : '🕳️'}</span>
            </div>
            <h2 className="sl-result-title">
              {view.outcome === 'won'
                ? 'Ganz oben! Eine Million Goldtaler!'
                : view.outcome === 'quit'
                  ? `Ausgestiegen mit ${formatTaler(view.winnings)} Talern`
                  : view.winnings > 0
                    ? `Gefallen – ${formatTaler(view.winnings)} Taler gesichert`
                    : 'Leider falsch – diesmal ohne Taler'}
            </h2>
          </div>
        )}

        <div className="sl-question bub-game-panel" aria-live="polite">
          {hostess && <img className="sl-art sl-hostess" src={hostess} alt="" draggable={false} />}
          <span className="sl-category">{q.category}</span>
          <p className="sl-prompt bub-speaking-target" data-speaking={(!revealed && speech.part === 0) || undefined}>{math(q.prompt)}</p>
          <SpeakButton speak={speech.speak} label={revealed ? 'Auflösung vorlesen' : 'Frage vorlesen'} />
          <QuestionMedia image={q.image} alt={q.prompt} title={q.category} wrapClassName="sl-q-image-wrap" imgClassName="sl-q-image" />
          {!(view.typed && !revealed && toolDrawsImage(q.tool)) && <QuestionMedia image={q.emojis} alt={q.prompt} title={q.category} figureClassName="sl-figure" emojiClassName="sl-emojis" />}
        </div>

        {view.phase === 'question' && (
          <div className="sl-actions">
            <div className="sl-lifelines" role="group" aria-label="Joker">
              {LIFELINE_ORDER.filter((l) => startLifelines(view.variant).includes(l)).map((lifeline) => {
                const move: LadderMove = { type: 'lifeline', lifeline };
                const available = canMove(move);
                const used = !view.lifelines.includes(lifeline);
                return (
                  <button
                    key={lifeline}
                    type="button"
                    className="sl-lifeline bub-game-button"
                    data-used={used || undefined}
                    disabled={!available}
                    aria-label={`Joker ${LIFELINE_NAMES[lifeline]}${used ? ' (verbraucht)' : ''}`}
                    title={LIFELINE_NAMES[lifeline]}
                    onClick={() => onMove(move)}
                  >
                    <span className="sl-lifeline-icon" aria-hidden="true">
                      {lifelineImage(lifeline) && <img className="sl-art sl-lifeline-art" src={lifelineImage(lifeline)} alt="" draggable={false} />}
                      <span className="sl-glyph">{LIFELINE_ICONS[lifeline]}</span>
                    </span>
                    <span className="sl-lifeline-name">{LIFELINE_NAMES[lifeline]}</span>
                  </button>
                );
              })}
            </div>
            <button type="button" className="sl-quit bub-game-button bub-game-danger" disabled={!canQuit} onClick={() => void quit()}>
              Aussteigen ({formatTaler(secured)})
            </button>
          </div>
        )}

        {view.typed && !revealed ? (
          <AnswerPad questionKey={`${q.id}:${view.stage}`} question={q.prompt} image={q.image} disabled={!canMove({ type: 'typed', text: '?' })} onSubmit={(text) => onMove({ type: 'typed', text })} signs={q.signs} numeric={q.numeric} words={q.words} tool={q.tool} form={q.form} hint={q.hint} />
        ) : (
        <div className="sl-options" role="group" aria-label="Antworten">
          {q.options.map((text, index) => {
            const removed = view.removed.includes(index);
            const move: LadderMove = { type: 'answer', option: index };
            let state: string | undefined;
            if (revealed && index === q.correct) state = 'correct';
            else if (revealed && view.chosen === index) state = 'wrong';
            else if (view.chosen === index) state = 'chosen';
            return (
              <button
                key={`${q.id}-${index}`}
                type="button"
                className="sl-option bub-speaking-target"
                data-speaking={speakingOption === index || (revealKind === 'correct' && index === q.correct) || undefined}
                data-state={state}
                data-removed={removed || undefined}
                disabled={removed || !canMove(move)}
                aria-label={`${OPTION_LETTERS[index]}: ${removed ? 'entfernt' : mathToPlain(text)}`}
                onClick={() => onMove(move)}
              >
                <span className="sl-option-letter">{OPTION_LETTERS[index]}</span>
                <span className="sl-option-text">{removed ? '' : math(text)}</span>
              </button>
            );
          })}
        </div>
        )}

        {(view.audience || view.advice) && (
          <div className="sl-help">
            {view.audience && <AudienceBars votes={view.audience} removed={view.removed} />}
            {view.advice && (
              <p className="sl-advice bub-game-panel">
                <span aria-hidden="true">🦉 </span>
                {view.advice.confidence >= 60 ? 'Ich bin mir ziemlich sicher' : 'Ich weiß es nicht genau'} ({view.advice.confidence} %):{' '}
                <strong>
                  {OPTION_LETTERS[view.advice.option]}: {math(q.options[view.advice.option])}
                </strong>
              </p>
            )}
          </div>
        )}

        {revealed && (
          <div className="sl-reveal bub-game-panel" data-correct={view.chosen === q.correct || undefined}>
            <h3 className="sl-reveal-title bub-speaking-target" data-speaking={revealKind === 'verdict' || undefined}>
              {view.chosen === null
                ? `Richtig gewesen wäre ${OPTION_LETTERS[q.correct]}.`
                : view.chosen === q.correct
                  ? 'Richtig! ✅'
                  : `Leider falsch ❌ – richtig ist ${OPTION_LETTERS[q.correct]}.`}
            </h3>
            {view.typedText && <p className="sl-info">Deine Antwort: „{view.typedText}“</p>}
            {q.info && <p className="sl-info bub-speaking-target" data-speaking={revealKind === 'info' || undefined}>{math(q.info)}</p>}
            <div className="sl-reveal-actions">
              {q.link ? (
                <a className="sl-link" href={q.link} target="_blank" rel="noopener noreferrer">
                  Nachlesen ↗
                </a>
              ) : (
                <span />
              )}
              {canNext && (
                <button type="button" className="sl-next bub-game-button bub-game-primary" onClick={() => onMove({ type: 'next' })}>
                  {view.outcome !== null ? 'Zur Auswertung' : `Nächste Frage um ${formatTaler(PRIZES[view.stage]!)} Taler`}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      <Ladder variant={view.variant} stage={view.stage} phase={view.phase} outcome={view.outcome} />
    </div>
    </div>
  );
}

/** Ab dieser Stufe (die 16.000-Taler-Frage) wechselt die Musik zu „The Last Tick“. */
export const HIGH_MUSIC_STAGE = 10;

/** Einzelspiel oder Spiel für viele: der Stand entscheidet (alte Spielstände haben kein Feld `mode`). */
function Board(props: BoardProps<LadderView, LadderMove>) {
  const { view } = props;
  return isGroup(view) ? <GroupBoard {...(props as BoardProps<LadderGroupView, LadderMove>)} view={view as LadderGroupView} /> : <SoloBoard {...(props as BoardProps<LadderState, LadderMove>)} view={view} />;
}

export const gameUi: GameUi<LadderView, LadderMove> = {
  musicVariant: (view) => (view.stage >= HIGH_MUSIC_STAGE ? 'high' : null),
  // Eigener Lernstoff (#793): Stapel wählen in Einrichtung und Lobby, Antworten an den Karteikasten.
  SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind="choice" min={LADDER_LEARN_MIN} images="files" />,
  learning: { report: (view, seat) => (isGroup(view) ? groupLearningReport(view, seat) : learningReport(view)) },
  Board,
  SeatSymbol: TreasureSymbol,
  seatLabel: () => 'Schatzsuche',
  seatDetail: (view, seat) => {
    if (!isGroup(view)) return view.phase === 'over' ? `${formatTaler(view.winnings)} Taler` : `Stufe ${view.stage} · sicher ${formatTaler(prizeBefore(view.stage))}`;
    const lane = view.lanes[laneIndexOf(view, seat)];
    if (!lane) return null;
    const name = view.mode === 'duel' ? `${laneName(view as LadderGroupView, lane, [])} · ` : '';
    if (lane.outcome !== null || view.phase === 'over') return `${name}${formatTaler(lane.winnings)} Taler`;
    return `${name}Stufe ${view.stage} · sicher ${formatTaler(prizeBefore(view.stage))}`;
  },
  sounds: {
    answered: (e) => (e.correct ? 'quiz-richtig' : 'quiz-falsch'),
    // Spiel für viele: Alle Leitern werden zugleich aufgelöst, es zählt, ob die meisten richtig lagen.
    reveal: (e) => (Number(e.right) >= Number(e.wrong) ? 'quiz-richtig' : 'quiz-falsch'),
    nextQuestion: 'quiz-seite',
    lifeline: 'quiz-aufloesung',
    // Sicherheitsstufe: warmer Glockenton; Aussteigen: Münzen (#1429).
    safe: 'schatz-sicherheitsstufe',
    quit: 'schatz-aussteigen',
    over: (e) => (e.outcome === 'won' ? 'sieg' : null),
  },
};
