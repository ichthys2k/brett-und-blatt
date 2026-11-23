/**
 * Oberfläche von Wissensrad (W1: schlicht, Feinschliff in W2). Sie zeigt nur die Sicht und meldet
 * Züge über `onMove`; ob ein Zug erlaubt ist, entscheidet das Regelwerk.
 */
import type { SeatId } from '@brett-und-blatt/engine';
import { Die3D, useRollCounter, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import type { KeyboardEvent } from 'react';
import { BOARD, HUB } from '../board';
import { categoryName, describeMove, fieldLabel } from '../describe';
import { CATEGORIES } from '../questions';
import { isFinalist, type KnowledgeWheelMove, type KnowledgeWheelState } from '../rules';
import './styles.css';

/** Eigene Farben der Kategorien (Taverne: Petrol, Weinrot, Moos, Ocker, Pflaume, Schiefer). */
export const CATEGORY_COLORS = ['#2f7f86', '#a23b45', '#5f8a3a', '#c99a2e', '#7d4f8c', '#5b6a7a'];
const SEAT_COLORS = ['#e4572e', '#2e86ab', '#f2c14e', '#3bb273', '#d1495b', '#8e7dbe'];
const SEAT_NAMES = ['Rot', 'Blau', 'Gelb', 'Grün', 'Rosa', 'Lila'];
const LETTERS = ['A', 'B', 'C', 'D'];

/** Kleines Rad mit den gesammelten Stücken eines Platzes. */
function WedgeWheel({ wedges, size = 28, color }: { wedges: number[]; size?: number; color?: string }) {
  const sector = (i: number) => {
    const a0 = -Math.PI / 2 + (i * Math.PI) / 3;
    const a1 = a0 + Math.PI / 3;
    return `M0 0 L${Math.cos(a0)} ${Math.sin(a0)} A1 1 0 0 1 ${Math.cos(a1)} ${Math.sin(a1)} Z`;
  };
  return (
    <svg viewBox="-1.1 -1.1 2.2 2.2" width={size} height={size} className="wr-wedges" aria-label={`${wedges.length} Stücke`}>
      <circle r="1.05" fill={color ?? 'var(--color-surface-2)'} />
      {CATEGORIES.map((c, i) => (
        <path key={c.id} d={sector(i)} fill={wedges.includes(i) ? CATEGORY_COLORS[i] : 'var(--color-surface)'} stroke="var(--color-line)" strokeWidth="0.05" />
      ))}
    </svg>
  );
}

function Wheel({ view, targets, onMove }: { view: KnowledgeWheelState; targets: Set<number>; onMove: (move: KnowledgeWheelMove) => void }) {
  const lines = BOARD.flatMap((f) => f.neighbors.filter((n) => n > f.id).map((n) => [f, BOARD[n]!] as const));
  const activate = (id: number) => targets.has(id) && onMove({ type: 'move', to: id });
  const onKey = (event: KeyboardEvent, id: number) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      activate(id);
    }
  };
  return (
    <svg viewBox="-1.18 -1.18 2.36 2.36" className="wr-wheel" role="group" aria-label="Spielbrett">
      <circle r="1.1" className="wr-rim" />
      {lines.map(([a, b]) => (
        <line key={`${a.id}-${b.id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="wr-path" />
      ))}
      {BOARD.map((field) => {
        const r = field.kind === 'hub' ? 0.16 : field.kind === 'corner' ? 0.11 : 0.068;
        const fill = field.category === null ? (field.kind === 'hub' ? 'var(--color-surface-2)' : 'var(--color-surface)') : CATEGORY_COLORS[field.category];
        const playable = targets.has(field.id);
        const icon = field.kind === 'again' ? '🎲' : field.kind === 'hub' ? '✦' : field.category !== null && field.kind === 'corner' ? CATEGORIES[field.category]!.icon : null;
        return (
          <g
            key={field.id}
            className={`wr-field wr-${field.kind}${playable ? ' wr-target' : ''}`}
            {...(playable
              ? { role: 'button', tabIndex: 0, 'aria-label': describeMove(view, { type: 'move', to: field.id }), onClick: () => activate(field.id), onKeyDown: (e: KeyboardEvent) => onKey(e, field.id) }
              : {})}
          >
            <circle cx={field.x} cy={field.y} r={r} fill={fill} />
            {icon && (
              <text x={field.x} y={field.y} fontSize={field.kind === 'hub' ? 0.14 : field.kind === 'corner' ? 0.12 : 0.07} textAnchor="middle" dominantBaseline="central" aria-hidden="true">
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
        const angle = (index / Math.max(1, here.length)) * 2 * Math.PI;
        const spread = here.length > 1 ? 0.045 : 0;
        return (
          <circle
            key={seat}
            cx={field.x + Math.cos(angle) * spread}
            cy={field.y + Math.sin(angle) * spread}
            r={0.04}
            fill={SEAT_COLORS[seat]}
            className={`wr-token${seat === view.turn ? ' wr-token-turn' : ''}`}
            aria-hidden="true"
          />
        );
      })}
    </svg>
  );
}

function Board({ view, legalMoves, onMove, events, seatNames, hint }: BoardProps<KnowledgeWheelState, KnowledgeWheelMove>) {
  const rollKey = useRollCounter(events);
  const targets = new Set(legalMoves.flatMap((m) => (m.type === 'move' ? [m.to] : [])));
  const can = (type: KnowledgeWheelMove['type']) => legalMoves.some((m) => m.type === type);
  const name = (seat: SeatId) => seatNames[seat] ?? `Platz ${seat + 1}`;
  const question = view.question;
  const last = view.last;
  const hinted = (move: KnowledgeWheelMove) => hint !== null && JSON.stringify(hint) === JSON.stringify(move);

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
      status = `Schlussfrage für ${name(view.turn)}! Die anderen wählen die Kategorie.`;
      break;
    case 'question':
      status = question?.finale ? `Schlussfrage für ${name(view.turn)}!` : `Frage an ${name(view.turn)}.`;
      break;
    default:
      status = view.endReason === 'limit' ? 'Das Rundenlimit ist erreicht.' : `${name(view.winners?.[0] ?? 0)} hat das Rad vollendet!`;
  }

  return (
    <div className="wr-layout">
      <div className="wr-board">
        <Wheel view={view} targets={targets} onMove={onMove} />
        <div className="wr-die">
          <Die3D value={view.die} rollKey={rollKey} inviting={can('roll')} label={view.die ? `Würfel: ${view.die}` : undefined} />
        </div>
      </div>

      <div className="wr-side">
        <p className="wr-status" aria-live="polite">
          {status} <span className="wr-round">Runde {view.round} von {view.roundLimit}</span>
        </p>

        {can('roll') && (
          <button type="button" className={`bub-game-button bub-game-primary${hinted({ type: 'roll' }) ? ' wr-hint' : ''}`} onClick={() => onMove({ type: 'roll' })}>
            🎲 Würfeln
          </button>
        )}

        {(can('pick') || can('vote')) && (
          <div className="wr-categories" role="group" aria-label={can('vote') ? 'Kategorie der Schlussfrage' : 'Kategorie wählen'}>
            {CATEGORIES.map((c, i) => {
              const move: KnowledgeWheelMove = can('vote') ? { type: 'vote', category: i } : { type: 'pick', category: i };
              return (
                <button key={c.id} type="button" className={`bub-game-button wr-cat-button${hinted(move) ? ' wr-hint' : ''}`} style={{ borderColor: CATEGORY_COLORS[i] }} onClick={() => onMove(move)}>
                  <span aria-hidden="true">{c.icon}</span> {c.name}
                </button>
              );
            })}
          </div>
        )}
        {view.phase === 'vote' && !can('vote') && <p className="wr-wait">Warten auf die Abstimmung …</p>}

        {question && (
          <section className="wr-card bub-game-panel" style={{ borderColor: CATEGORY_COLORS[question.category] }} aria-label="Frage">
            <header className="wr-card-head" style={{ background: CATEGORY_COLORS[question.category] }}>
              <span>
                {CATEGORIES[question.category]!.icon} {categoryName(question.category)}
              </span>
              <span aria-label={`Schwierigkeit ${question.difficulty} von 3`}>{'★'.repeat(question.difficulty)}</span>
            </header>
            <p className="wr-question">{question.text}</p>
            <div className="wr-answers">
              {question.options.map((option, i) => {
                const move: KnowledgeWheelMove = { type: 'answer', option: i };
                return (
                  <button key={option} type="button" className={`bub-game-button wr-answer${hinted(move) ? ' wr-hint' : ''}`} disabled={!can('answer')} onClick={() => onMove(move)}>
                    <b>{LETTERS[i]}</b> {option}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {!question && last && (
          <section className={`wr-card wr-result bub-game-panel ${last.right ? 'wr-right' : 'wr-wrong'}`} aria-label="Auflösung">
            <p className="wr-verdict">
              {last.right ? '✅ Richtig!' : last.chosen < 0 ? '⏰ Keine Antwort.' : '❌ Leider falsch.'} {name(last.seat)}
              {last.wedge !== null && ` gewinnt das Stück ${categoryName(last.wedge)}!`}
            </p>
            <p className="wr-question wr-small">{last.question.text}</p>
            <p>
              <b>{last.question.options[last.correct]}</b>
            </p>
            <p className="wr-info">
              {last.info}
              {last.source && (
                <>
                  {' '}
                  <a href={last.source} target="_blank" rel="noreferrer">
                    Mehr dazu
                  </a>
                </>
              )}
            </p>
          </section>
        )}

        <ul className="wr-seats" aria-label="Stücke der Spieler">
          {view.positions.map((pos, seat) => (
            <li key={seat} className={seat === view.turn ? 'wr-seat-turn' : ''}>
              <span className="wr-dot" style={{ background: SEAT_COLORS[seat] }} aria-hidden="true" />
              <span className="wr-seat-name">{name(seat)}</span>
              <WedgeWheel wedges={view.wedges[seat] ?? []} />
              <span className="wr-seat-where">{isFinalist(view, seat) ? 'zur Nabe!' : pos === HUB ? 'Nabe' : fieldLabel(pos)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; className?: string }) {
  return (
    <span className={`wr-dot ${className}`} style={{ background: SEAT_COLORS[seat] }} aria-hidden="true" />
  );
}

export const gameUi: GameUi<KnowledgeWheelState, KnowledgeWheelMove> = {
  Board,
  SeatSymbol,
  seatLabel: (seat) => SEAT_NAMES[seat] ?? `Platz ${seat + 1}`,
  seatDetail: (view, seat) => `${view.wedges[seat]?.length ?? 0}/${view.wedgesToWin} Stücke`,
  seatScore: (view, seat) => view.wedges[seat]?.length ?? 0,
  sounds: {
    rolled: 'wuerfeln',
    moved: 'stein-ziehen',
    answered: (e) => (e.correct ? 'quiz-richtig' : 'quiz-falsch'),
    wedge: 'punkte-sammeln',
    won: 'sieg',
  },
};
