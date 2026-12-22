import { WHEEL_LEARN_MIN, learningReport } from '../rules';
/**
 * Oberfläche von Wissensrad. Sie zeigt nur die Sicht und meldet Züge über `onMove`;
 * ob ein Zug erlaubt ist, entscheidet das Regelwerk.
 *
 * Aufbau: links bzw. oben das Rad (passt sich über `FitBox` der Fläche an), rechts bzw. unten
 * die Spalte mit Würfel, Frage oder Auflösung und den Spielerrädern. Im Hochformat schrumpft das
 * Rad, damit die Fragekarte ohne Scrollen sichtbar bleibt.
 */
import type { SeatId } from '@brett-und-blatt/engine';
import { type BoardProps, Die3D, FitBox, type GameUi, math, useInspect, useInspectProps, useRollCounter } from '@brett-und-blatt/ui';
import { answerPartKind, answerSpeechParts, isMathFigure, LearnFigure, LearnPicker, optionOfPart, questionSpeechParts, SpeakButton, AnswerInput, useSpokenParts } from '@brett-und-blatt/ui';
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { BOARD, HUB } from '../board';
import { categoryName, describeMove, fieldLabel } from '../describe';
import { CATEGORIES } from '../questions';
import { medalImage, paintImage, PAINT_TURN } from './bilder';
import { isFinalist, type KnowledgeWheelMove, type KnowledgeWheelState, type LastAnswer } from '../rules';
import './styles.css';
import { mathToPlain, toolDrawsImage } from '@brett-und-blatt/engine';

const isFileName = (s: string) => /\.(?:webp|png|jpe?g|gif|svg)$/i.test(s);

/** Eigene Farben der Kategorien (Taverne: Petrol, Weinrot, Moos, Ocker, Pflaume, Schiefer). */
export const CATEGORY_COLORS = ['#2f7f86', '#a23b45', '#5f8a3a', '#c99a2e', '#7d4f8c', '#5b6a7a'];
const SEAT_COLORS = ['#e4572e', '#2e86ab', '#f2c14e', '#3bb273', '#d1495b', '#8e7dbe'];
const SEAT_NAMES = ['Rot', 'Blau', 'Gelb', 'Grün', 'Rosa', 'Lila'];
const LETTERS = ['A', 'B', 'C', 'D'];

const sameMove = (a: KnowledgeWheelMove | null, b: KnowledgeWheelMove) => a !== null && JSON.stringify(a) === JSON.stringify(b);

/** Weg eines Tortenstücks im Kreis um (cx, cy) mit Radius r. */
function sectorPath(i: number, cx = 0, cy = 0, r = 1): string {
  const a0 = -Math.PI / 2 + (i * Math.PI) / 3;
  const a1 = a0 + Math.PI / 3;
  return `M${cx} ${cy} L${cx + Math.cos(a0) * r} ${cy + Math.sin(a0) * r} A${r} ${r} 0 0 1 ${cx + Math.cos(a1) * r} ${cy + Math.sin(a1) * r} Z`;
}

/** Spielerrad: Ring in der Farbe des Platzes, darin die gesammelten Stücke. */
function WedgeWheel({ wedges, seat, size = 30, label, labels }: { wedges: number[]; seat: SeatId; size?: number; label?: string; labels?: readonly string[] }) {
  const stone = paintImage('stein');
  return (
    <svg viewBox="-1.2 -1.2 2.4 2.4" width={size} height={size} className="wr-wedges" role="img" aria-label={label ?? `${wedges.length} Stücke: ${wedges.map((w) => categoryName(w, labels)).join(', ') || 'noch keins'}`}>
      <circle r="1.15" fill={SEAT_COLORS[seat]} />
      {stone && <image className="wr-art" href={stone} x="-1" y="-1" width="2" height="2" transform={`rotate(${PAINT_TURN})`} />}
      {CATEGORIES.map((c, i) => (
        <path key={c.id} d={sectorPath(i, 0, 0, 0.9)} className={wedges.includes(i) ? undefined : 'wr-wedge-empty'} style={{ fill: wedges.includes(i) ? CATEGORY_COLORS[i] : 'var(--wr-empty)', stroke: 'var(--wr-empty-line)' }} strokeWidth="0.05" />
      ))}
    </svg>
  );
}

function Wheel({ view, targets, hint, onMove }: { view: KnowledgeWheelState; targets: Set<number>; hint: KnowledgeWheelMove | null; onMove: (move: KnowledgeWheelMove) => void }) {
  const lines = BOARD.flatMap((f) => f.neighbors.filter((n) => n > f.id).map((n) => [f, BOARD[n]!] as const));
  const activate = (id: number) => targets.has(id) && onMove({ type: 'move', to: id });
  const onKey = (event: KeyboardEvent, id: number) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      activate(id);
    }
  };
  // Nach dem Würfeln springt der Fokus auf das erste Ziel – mit dem Controller geht es dann sofort weiter.
  const svgRef = useRef<SVGSVGElement>(null);
  const targetKey = [...targets].join(',');
  useEffect(() => {
    if (!targetKey) return;
    const active = document.activeElement;
    if (active && svgRef.current && !svgRef.current.contains(active) && active !== document.body && !active.closest('.wr-root')) return;
    svgRef.current?.querySelector<SVGGElement>('.wr-target')?.focus({ preventScroll: true });
  }, [targetKey]);

  const clip = useId();
  const disc = paintImage('rad');
  const hubArt = paintImage('nabe');
  const stone = paintImage('stein');
  return (
    <svg ref={svgRef} viewBox="-1.2 -1.2 2.4 2.4" className="wr-wheel" role="group" aria-label="Spielbrett">
      {disc && (
        <>
          <clipPath id={clip}>
            <circle r="1.165" />
          </clipPath>
          <g className="wr-art" clipPath={`url(#${clip})`}>
            <image href={disc} x="-1.2" y="-1.2" width="2.4" height="2.4" transform={`rotate(${PAINT_TURN})`} />
          </g>
        </>
      )}
      <circle r="1.13" className="wr-rim" />
      <circle r="1.0" className="wr-ring-line" />
      {lines.map(([a, b]) => (
        <line key={`${a.id}-${b.id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="wr-path" />
      ))}
      {BOARD.map((field) => {
        const r = field.kind === 'hub' ? 0.17 : field.kind === 'corner' ? 0.12 : 0.072;
        const fill = field.category === null ? (field.kind === 'hub' ? 'var(--wr-hub)' : 'var(--wr-again)') : CATEGORY_COLORS[field.category];
        const playable = targets.has(field.id);
        const icon = field.kind === 'again' ? '🎲' : field.kind === 'hub' ? '✦' : field.category !== null ? CATEGORIES[field.category]!.icon : null;
        const iconSize = field.kind === 'hub' ? 0.16 : field.kind === 'corner' ? 0.13 : 0.075;
        const move: KnowledgeWheelMove = { type: 'move', to: field.id };
        const art = field.kind === 'hub' ? hubArt : field.category !== null ? medalImage(CATEGORIES[field.category]!.id) : undefined;
        const artSize = field.kind === 'hub' ? 0.5 : r * 2.5;
        return (
          <g
            key={field.id}
            className={`wr-field wr-${field.kind}${playable ? ' wr-target' : ''}${sameMove(hint, move) ? ' wr-hint' : ''}`}
            {...(playable
              ? { role: 'button', tabIndex: 0, 'aria-label': describeMove(view, move), onClick: () => activate(field.id), onKeyDown: (e: KeyboardEvent) => onKey(e, field.id) }
              : {})}
          >
            {playable && <circle cx={field.x} cy={field.y} r={r + 0.035} className="wr-target-ring" />}
            {art && <image className="wr-art" href={art} x={field.x - artSize / 2} y={field.y - artSize / 2} width={artSize} height={artSize} />}
            <circle cx={field.x} cy={field.y} r={r} style={{ fill }} className="wr-dot-field" />
            {field.kind === 'hub' &&
              CATEGORIES.map((c, i) => <path key={c.id} d={sectorPath(i, 0, 0, r * 0.78)} fill={CATEGORY_COLORS[i]} opacity="0.85" className="wr-hub-segment" />)}
            {icon && (
              <text x={field.x} y={field.y} fontSize={iconSize} textAnchor="middle" dominantBaseline="central" className={field.kind === 'ring' || field.kind === 'spoke' ? 'wr-icon-small' : ''} aria-hidden="true">
                {icon}
              </text>
            )}
          </g>
        );
      })}
      {view.positions.map((pos, seat) => {
        const field = BOARD[pos]!;
        const here = view.positions.map((p, s) => [p, s] as const).filter(([p]) => p === pos);
        const index = here.findIndex(([, s]) => s === seat);
        const angle = -Math.PI / 2 + (index / Math.max(1, here.length)) * 2 * Math.PI;
        const spread = here.length > 1 ? 0.06 : 0;
        const x = field.x + Math.cos(angle) * spread;
        const y = field.y + Math.sin(angle) * spread;
        return (
          <g key={seat} className={`wr-token${seat === view.turn ? ' wr-token-turn' : ''}`} style={{ transform: `translate(${x}px, ${y}px)` } as CSSProperties} aria-hidden="true">
            <circle r={0.068} fill={SEAT_COLORS[seat]} className="wr-token-rim" />
            {stone && <image className="wr-art" href={stone} x="-0.058" y="-0.058" width="0.116" height="0.116" transform={`rotate(${PAINT_TURN})`} />}
            {CATEGORIES.map((c, i) => (
              <path key={c.id} d={sectorPath(i, 0, 0, 0.05)} className={view.wedges[seat]?.includes(i) ? undefined : 'wr-wedge-empty'} style={{ fill: view.wedges[seat]?.includes(i) ? CATEGORY_COLORS[i] : 'var(--wr-empty)' }} />
            ))}
          </g>
        );
      })}
    </svg>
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
    <div className="wr-q-image-wrap" {...inspect}>
      <img
        src={src}
        alt={alt}
        className="wr-q-image"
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

/** Die Fragekarte – während der Frage mit Antwortknöpfen, danach als Auflösung. */
function QuestionCard({
  view,
  canAnswer,
  hint,
  onMove,
  name,
}: {
  view: KnowledgeWheelState;
  canAnswer: boolean;
  hint: KnowledgeWheelMove | null;
  onMove: (move: KnowledgeWheelMove) => void;
  name: (seat: SeatId) => string;
}) {
  const question = view.question;
  const last: LastAnswer | null = question ? null : view.last;
  const shown = question ?? last?.question;
  const firstAnswer = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (question && canAnswer) firstAnswer.current?.focus({ preventScroll: true });
  }, [question?.id, canAnswer]);
  // Vorlesen (#1508): die Frage mit Antworten (bei getippten Antworten nur die Frage), danach die Auflösung.
  const speechParts = !shown ? null : last ? answerSpeechParts(last.right, last.question.options[last.correct] ?? '', last.info) : questionSpeechParts(shown.text, view.typed ? [] : shown.options);
  const speech = useSpokenParts(speechParts, `${last ? 'a' : 'q'}:${shown?.id}:${view.round}`);
  const speakingOption = question ? optionOfPart(speech.part) : null;
  const revealKind = last ? answerPartKind(speech.part, last.right, Boolean(last.info)) : null;
  if (!shown) return null;
  const color = CATEGORY_COLORS[shown.category];

  return (
    <section
      className={`wr-card bub-game-panel${last ? (last.right ? ' wr-right' : ' wr-wrong') : ''}${shown.finale ? ' wr-finale' : ''}`}
      style={{ '--wr-cat': color } as CSSProperties}
      aria-label={last ? 'Auflösung' : 'Frage'}
    >
      <header className="wr-card-head">
        <span>
          <span aria-hidden="true">{CATEGORIES[shown.category]!.icon}</span> {shown.finale ? `Schlussfrage · ${categoryName(shown.category, view.ownCategories)}` : categoryName(shown.category, view.ownCategories)}
        </span>
        <span aria-label={`Schwierigkeit ${shown.difficulty} von 3`}>{'★'.repeat(shown.difficulty)}</span>
      </header>
      {last && (
        <p className="wr-verdict" aria-live="polite">
          {last.right ? '✅ Richtig' : last.chosen < 0 && !last.typed ? '⏰ Keine Antwort' : '❌ Leider falsch'} – {name(last.seat)}
          {last.wedge !== null && (
            <span className="wr-won-wedge">
              {' '}
              gewinnt das Stück <span aria-hidden="true">{CATEGORIES[last.wedge]!.icon}</span> {categoryName(last.wedge, view.ownCategories)}!
            </span>
          )}
        </p>
      )}
      <p className="wr-question bub-speaking-target" data-speaking={(question && speech.part === 0) || undefined}>{math(shown.text)}</p>
      {speechParts && <SpeakButton speak={speech.speak} label={last ? 'Auflösung vorlesen' : 'Frage vorlesen'} />}
      {shown.image && !(question && view.typed && toolDrawsImage(question.tool)) &&
        (isMathFigure(shown.image) ? (
          <LearnFigure code={shown.image} className="wr-figure" />
        ) : isFileName(shown.image) ? (
          <QuestionImage file={shown.image} alt={mathToPlain(shown.text)} title={categoryName(shown.category, view.ownCategories)} />
        ) : (
          <p className="wr-q-emojis" aria-label={`Emojis: ${shown.image}`}>
            {shown.image}
          </p>
        ))}
      {question && view.typed ? (
        <AnswerInput key={question.text} disabled={!canAnswer} onSubmit={(text) => onMove({ type: 'typed', text })} signs={question.signs} numeric={question.numeric} tool={question.tool} form={question.form} hint={question.hint} giveUp />
      ) : question ? (
        <div className="wr-answers">
          {question.options.map((option, i) => {
            const move: KnowledgeWheelMove = { type: 'answer', option: i };
            return (
              <button
                key={option}
                ref={i === 0 ? firstAnswer : undefined}
                type="button"
                className={`bub-game-button bub-speaking-target wr-answer${sameMove(hint, move) ? ' wr-hint' : ''}`}
                data-speaking={speakingOption === i || undefined}
                disabled={!canAnswer}
                onClick={() => onMove(move)}
              >
                <b className="wr-letter">{LETTERS[i]}</b>
                <span>{math(option)}</span>
              </button>
            );
          })}
        </div>
      ) : (
        last && (
          <ul className="wr-solution">
            <li className="wr-answer-correct bub-speaking-target" data-speaking={revealKind === 'correct' || undefined}>
              <span className="wr-mark" aria-hidden="true">✓</span> {math(last.question.options[last.correct])}
            </li>
            {last.typed && last.chosen < 0 && !last.right && (
              <li className="wr-answer-chosen">
                <span className="wr-mark" aria-hidden="true">✗</span> <span className="wr-sr">Getippt: </span>„{last.typed}“
              </li>
            )}
            {last.chosen >= 0 && last.chosen !== last.correct && (
              <li className="wr-answer-chosen">
                <span className="wr-mark" aria-hidden="true">✗</span> <span className="wr-sr">Gewählt: </span>
                {math(last.question.options[last.chosen])}
              </li>
            )}
          </ul>
        )
      )}
      {last && (
        <p className="wr-info bub-speaking-target" data-speaking={revealKind === 'info' || undefined}>
          {math(last.info)}
          {last.source && (
            <>
              {' '}
              <a href={last.source} target="_blank" rel="noreferrer">
                Mehr dazu
              </a>
            </>
          )}
        </p>
      )}
    </section>
  );
}

function Board({ view, legalMoves, onMove, events, seatNames, hint }: BoardProps<KnowledgeWheelState, KnowledgeWheelMove>) {
  const rollKey = useRollCounter(events);
  const targets = new Set(legalMoves.flatMap((m) => (m.type === 'move' ? [m.to] : [])));
  const can = (type: KnowledgeWheelMove['type']) => legalMoves.some((m) => m.type === type);
  const name = (seat: SeatId) => seatNames[seat] ?? `Platz ${seat + 1}`;
  const last = view.last;
  const rollButton = useRef<HTMLButtonElement>(null);
  const canRoll = can('roll');
  useEffect(() => {
    if (canRoll) rollButton.current?.focus({ preventScroll: true });
  }, [canRoll, view.round, last?.question.id]);

  let status: string;
  switch (view.phase) {
    case 'roll':
      status = `${name(view.turn)} würfelt${last?.seat === view.turn && last.right ? ' noch einmal' : ''}.`;
      break;
    case 'move':
      status = `${name(view.turn)} hat eine ${view.die} – Zielfeld wählen.`;
      break;
    case 'pick':
      status = `${name(view.turn)} ist in der Nabe und wählt eine Kategorie.`;
      break;
    case 'vote':
      status = can('vote') ? `Schlussfrage für ${name(view.turn)}! Wähle die Kategorie.` : `Schlussfrage für ${name(view.turn)}! Die anderen wählen die Kategorie.`;
      break;
    case 'question':
      status = view.question?.finale ? `Schlussfrage für ${name(view.turn)}!` : `Frage an ${name(view.turn)}.`;
      break;
    default:
      status = view.endReason === 'limit' ? 'Das Rundenlimit ist erreicht.' : `${name(view.winners?.[0] ?? 0)} hat das Rad vollendet!`;
  }

  const categoryMoves = can('vote') || can('pick');

  return (
    <div className="wr-root">
      <div className={`wr-layout${view.question ? ' wr-asking' : ''}`}>
        <div className="wr-board">
          <FitBox ratio={1}>
            <Wheel view={view} targets={targets} hint={hint} onMove={onMove} />
          </FitBox>
        </div>

        <div className="wr-side">
          <div className="wr-top">
            <button
              ref={rollButton}
              type="button"
              className={`wr-die${canRoll ? ' wr-die-ready' : ''}${sameMove(hint, { type: 'roll' }) ? ' wr-hint' : ''}`}
              disabled={!canRoll}
              onClick={() => onMove({ type: 'roll' })}
              aria-label={canRoll ? 'Würfeln' : view.die ? `Würfel: ${view.die}` : 'Würfel'}
            >
              <Die3D value={view.die} rollKey={rollKey} inviting={canRoll} />
            </button>
            <p className="wr-status" aria-live="polite">
              {status}
              <span className="wr-round">
                Runde {view.round} von {view.roundLimit}
              </span>
            </p>
          </div>

          {categoryMoves && (
            <div className="wr-categories" role="group" aria-label={can('vote') ? 'Kategorie der Schlussfrage' : 'Kategorie wählen'}>
              {CATEGORIES.map((c, i) => {
                const move: KnowledgeWheelMove = can('vote') ? { type: 'vote', category: i } : { type: 'pick', category: i };
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`bub-game-button wr-cat-button${sameMove(hint, move) ? ' wr-hint' : ''}`}
                    style={{ '--wr-cat': CATEGORY_COLORS[i] } as CSSProperties}
                    onClick={() => onMove(move)}
                  >
                    <span aria-hidden="true">{c.icon}</span> {categoryName(i, view.ownCategories)}
                  </button>
                );
              })}
            </div>
          )}

          {!categoryMoves && <QuestionCard view={view} canAnswer={can('answer') || can('typed')} hint={hint} onMove={onMove} name={name} />}

          <ul className="wr-seats" aria-label="Stücke der Spieler">
            {view.positions.map((pos, seat) => (
              <li key={seat} className={seat === view.turn && view.phase !== 'done' ? 'wr-seat-turn' : ''}>
                <WedgeWheel wedges={view.wedges[seat] ?? []} seat={seat} labels={view.ownCategories} />
                <span className="wr-seat-name">{name(seat)}</span>
                <span className="wr-seat-where">
                  {view.wedges[seat]?.length ?? 0}/{view.wedgesToWin}
                  {isFinalist(view, seat) && view.phase !== 'done' ? ' · zur Nabe!' : pos === HUB ? ' · Nabe' : ''}
                </span>
              </li>
            ))}
          </ul>

          <details className="wr-legend">
            <summary>Kategorien</summary>
            <ul>
              {CATEGORIES.map((c, i) => (
                <li key={c.id}>
                  <span className="wr-swatch" style={{ background: CATEGORY_COLORS[i] }} aria-hidden="true" />
                  <span aria-hidden="true">{c.icon}</span> {categoryName(i, view.ownCategories)}
                </li>
              ))}
              <li>
                <span className="wr-swatch wr-swatch-again" aria-hidden="true" />
                <span aria-hidden="true">🎲</span> Nochmal würfeln
              </li>
            </ul>
          </details>
        </div>
      </div>
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; className?: string }) {
  return <span className={`wr-dot ${className}`} style={{ background: SEAT_COLORS[seat] }} aria-hidden="true" />;
}

export const gameUi: GameUi<KnowledgeWheelState, KnowledgeWheelMove> = {
  // Eigener Lernstoff (#793): Stapel wählen in Einrichtung und Lobby, Antworten an den Karteikasten.
  SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind="choice" min={WHEEL_LEARN_MIN} images="files" />,
  learning: { report: learningReport },
  Board,
  SeatSymbol,
  seatLabel: (seat) => SEAT_NAMES[seat] ?? `Platz ${seat + 1}`,
  seatDetail: (view, seat) => `${view.wedges[seat]?.length ?? 0}/${view.wedgesToWin} Stücke${view.positions[seat] !== undefined ? ` · ${fieldLabel(view.positions[seat]!, view.ownCategories)}` : ''}`,
  seatScore: (view, seat) => view.wedges[seat]?.length ?? 0,
  sounds: {
    rolled: 'wuerfeln',
    moved: 'stein-ziehen',
    answered: (e) => (e.correct ? 'quiz-richtig' : 'quiz-falsch'),
    wedge: 'punkte-sammeln',
    won: 'sieg',
  },
};
