import { LADDER_LEARN_MIN } from '../questions';
import { learningReport } from '../rules';
import { useState, type CSSProperties } from 'react';
import { askConfirm, useInspect, useInspectProps, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { LearnPicker, TypedAnswer } from '@brett-und-blatt/ui';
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
import './styles.css';

const LIFELINE_ICONS: Record<Lifeline, string> = {
  fifty: '½',
  audience: '👥',
  advisor: '🦉',
  swap: '🔄',
};

function TreasureSymbol({ className }: { className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      🪜
    </span>
  );
}

/** Die Leiter: Stufe 15 oben, Sicherheitsstufen hervorgehoben, die aktuelle Stufe leuchtet. */
function Ladder({ view }: { view: LadderState }) {
  const safe = safeStages(view.variant);
  const tower = paintImage('turm');
  const lock = paintImage('sicherheit');
  return (
    <ol className="sl-ladder" aria-label="Leiter der Goldtaler" reversed style={{ '--sl-turm': tower ? `url(${tower})` : 'none' } as CSSProperties}>
      {PRIZES.map((prize, index) => {
        const stage = index + 1;
        const reached = stage < view.stage || (stage === view.stage && view.phase !== 'question' && view.outcome !== 'lost' && view.outcome !== 'quit');
        const state = stage === view.stage && view.phase === 'question' ? 'current' : reached ? 'done' : undefined;
        return (
          <li
            key={stage}
            className="sl-rung"
            data-state={state}
            data-safe={safe.includes(stage) || undefined}
            aria-current={state === 'current' ? 'step' : undefined}
            style={{ '--sl-i': stage } as CSSProperties}
          >
            <span className="sl-rung-stage">
              {lock && safe.includes(stage) && <img className="sl-art sl-rung-lock" src={lock} alt="" draggable={false} />}
              {stage}
            </span>
            <span className="sl-rung-prize">{formatTaler(prize)}</span>
          </li>
        );
      }).reverse()}
    </ol>
  );
}

function AudienceBars({ votes, removed }: { votes: number[]; removed: number[] }) {
  return (
    <div className="sl-audience bub-game-panel" role="img" aria-label={`Publikum: ${votes.map((v, i) => `${OPTION_LETTERS[i]} ${v} Prozent`).join(', ')}`}>
      {votes.map((pct, index) => (
        <div key={index} className="sl-audience-col" data-removed={removed.includes(index) || undefined}>
          <span className="sl-audience-pct">{pct} %</span>
          <span className="sl-audience-bar" style={{ height: `${Math.max(2, pct)}%` }} />
          <span className="sl-audience-letter">{OPTION_LETTERS[index]}</span>
        </div>
      ))}
    </div>
  );
}

/** Bild zu einer Frage mit Großansicht über `CardInspect` (Klick, Hover, Rechtsklick, langes Drücken, „i“). */
function QuestionImage({ file, alt, title }: { file: string; alt: string; title: string }) {
  const src = `${import.meta.env?.BASE_URL ?? '/'}kompendium/bilder/${file}`;
  const [aspect, setAspect] = useState(4 / 3);
  const inspectApi = useInspect();
  const content = () => ({
    title,
    image: { src, aspect },
    lines: [alt],
  });
  const inspect = useInspectProps(content, {
    tabIndex: 0,
    role: 'button',
    'aria-label': `Bild vergrößern: ${alt}`,
    onClick: (e) => inspectApi.open(content(), e.currentTarget),
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        inspectApi.open(content(), e.currentTarget);
      }
    },
  });
  return (
    <div className="sl-q-image-wrap" {...inspect}>
      <img
        src={src}
        alt={alt}
        className="sl-q-image"
        loading="lazy"
        draggable={false}
        onLoad={(e) => {
          const { naturalWidth, naturalHeight } = e.currentTarget;
          if (naturalWidth > 0 && naturalHeight > 0) setAspect(naturalWidth / naturalHeight);
        }}
      />
    </div>
  );
}

function Board({ view, legalMoves, onMove }: BoardProps<LadderState, LadderMove>) {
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
          <p className="sl-prompt">{q.prompt}</p>
          {q.image && <QuestionImage file={q.image} alt={q.prompt} title={q.category} />}
          {q.emojis && <p className="sl-emojis" aria-label={`Emojis: ${q.emojis}`}>{q.emojis}</p>}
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
          <TypedAnswer disabled={!canMove({ type: 'typed', text: '?' })} onSubmit={(text) => onMove({ type: 'typed', text })} />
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
                className="sl-option"
                data-state={state}
                data-removed={removed || undefined}
                disabled={removed || !canMove(move)}
                aria-label={`${OPTION_LETTERS[index]}: ${removed ? 'entfernt' : text}`}
                onClick={() => onMove(move)}
              >
                <span className="sl-option-letter">{OPTION_LETTERS[index]}</span>
                <span className="sl-option-text">{removed ? '' : text}</span>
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
                  {OPTION_LETTERS[view.advice.option]}: {q.options[view.advice.option]}
                </strong>
              </p>
            )}
          </div>
        )}

        {revealed && (
          <div className="sl-reveal bub-game-panel" data-correct={view.chosen === q.correct || undefined}>
            <h3 className="sl-reveal-title">
              {view.chosen === null
                ? `Richtig gewesen wäre ${OPTION_LETTERS[q.correct]}.`
                : view.chosen === q.correct
                  ? 'Richtig! ✅'
                  : `Leider falsch ❌ – richtig ist ${OPTION_LETTERS[q.correct]}.`}
            </h3>
            {view.typedText && <p className="sl-info">Deine Antwort: „{view.typedText}“</p>}
            {q.info && <p className="sl-info">{q.info}</p>}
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
      <Ladder view={view} />
    </div>
    </div>
  );
}

/** Ab dieser Stufe (die 16.000-Taler-Frage) wechselt die Musik zu „The Last Tick“. */
export const HIGH_MUSIC_STAGE = 10;

export const gameUi: GameUi<LadderState, LadderMove> = {
  musicVariant: (view) => (view.stage >= HIGH_MUSIC_STAGE ? 'high' : null),
  // Eigener Lernstoff (#793): Stapel wählen in Einrichtung und Lobby, Antworten an den Karteikasten.
  SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind="choice" min={LADDER_LEARN_MIN} />,
  learning: { report: learningReport },
  Board,
  SeatSymbol: TreasureSymbol,
  seatLabel: () => 'Schatzsuche',
  seatDetail: (view) =>
    view.phase === 'over' ? `${formatTaler(view.winnings)} Taler` : `Stufe ${view.stage} · sicher ${formatTaler(prizeBefore(view.stage))}`,
  sounds: {
    answered: (e) => (e.correct ? 'quiz-richtig' : 'quiz-falsch'),
    nextQuestion: 'quiz-seite',
    lifeline: 'quiz-aufloesung',
    over: (e) => (e.outcome === 'won' ? 'sieg' : null),
  },
};
