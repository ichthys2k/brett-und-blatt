/**
 * Die Oberfläche von Mutscheltag. Sie zeigt nur die Sicht (`view`) an und meldet Züge über `onMove` – ob ein Zug
 * erlaubt ist, entscheidet allein das Regelwerk.
 */
import { useEffect, useState } from 'react';
import { RECHARGE_MIN_ITEMS, type SeatId } from '@brett-und-blatt/engine';
import { ChargeDialog, Die3D, LearnPicker, useRollCounter, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { extraThrowHelps, LUISLE_TARGETS, VARIANT_NAMES, type MutschelMove, type MutschelView } from '../rules';
import './styles.css';

const SEAT_COLORS = ['#d6336c', '#1c7ed6', '#2f9e44', '#f08c00', '#7048e8', '#0c8599'];
const nameOf = (names: string[], seat: SeatId) => names[seat] ?? `Platz ${seat + 1}`;

/** Striche als Strichliste: je fünf ein Bündel mit Querstrich. */
function Tally({ count }: { count: number }) {
  const bundles = Math.floor(count / 5);
  const rest = count % 5;
  return (
    <span className="mtt-tally" role="img" aria-label={`${count} ${count === 1 ? 'Strich' : 'Striche'}`}>
      {Array.from({ length: bundles }, (_, i) => (
        <span key={i} className="mtt-bundle" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <b />
        </span>
      ))}
      <span className="mtt-bundle" aria-hidden="true">
        {Array.from({ length: rest }, (_, i) => (
          <i key={i} />
        ))}
      </span>
      {count === 0 ? <span className="mtt-none">noch keiner</span> : null}
    </span>
  );
}

function CupShape() {
  return (
    <svg viewBox="0 0 120 100" className="mtt-cup-art" aria-hidden="true">
      <path d="M26 14 H94 L104 90 H16 Z" className="mtt-cup-body" />
      <path d="M22 86 H98" className="mtt-cup-band" />
    </svg>
  );
}

/** Beim Wächter: Becher mit zwei verdeckten Würfeln; wer dran ist, hält den Becher gedrückt und schaut heimlich. */
function Cup({ hidden, canPeek }: { hidden: [number, number] | null; canPeek: boolean }) {
  const [peeking, setPeeking] = useState(false);
  useEffect(() => setPeeking(false), [hidden, canPeek]);
  const open = peeking && canPeek && hidden !== null;
  const hold = (on: boolean) => canPeek && setPeeking(on);
  return (
    <div className="mtt-cup-area">
      <div className="mtt-peek" aria-live="polite">
        {open && hidden ? hidden.map((v, i) => <Die3D key={i} value={v} still className="mtt-die3d" label={`Verdeckter Würfel ${v}`} />) : null}
      </div>
      {canPeek ? (
        <button
          type="button"
          className={`mtt-cup ${open ? 'mtt-cup-open' : ''}`}
          aria-label="Becher gedrückt halten, um heimlich zu schauen"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            hold(true);
          }}
          onPointerUp={() => hold(false)}
          onPointerCancel={() => hold(false)}
          onLostPointerCapture={() => hold(false)}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              hold(true);
            }
          }}
          onKeyUp={() => hold(false)}
          onBlur={() => hold(false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <CupShape />
        </button>
      ) : (
        <div className="mtt-cup" aria-hidden="true">
          <CupShape />
        </div>
      )}
      <p className="mtt-cup-caption">{canPeek ? (open ? 'Loslassen zum Verdecken' : 'Gedrückt halten zum Schauen') : 'Zwei Würfel liegen unter dem Becher'}</p>
    </div>
  );
}

function statusText(view: MutschelView, names: string[]): string {
  if (view.over) return 'Das Spiel ist aus.';
  const who = nameOf(names, view.turn);
  switch (view.variant) {
    case 'luisle':
      return `${who}: Ziel ${LUISLE_TARGETS[view.progress[view.turn] ?? 0]} (Schritt ${(view.progress[view.turn] ?? 0) + 1} von ${LUISLE_TARGETS.length}). Eine passende Teilsumme der Würfel trifft.`;
    case 'watchman':
      return view.phase === 'blow' ? `${who} lässt den dritten Würfel vom Becher blasen.` : `${who} würfelt unter den Becher.`;
    case 'duck':
      return `${who} sucht 1, 2 und 3 zugleich – Wurf ${view.throws + 1} von ${view.tries}.`;
    case 'pasch':
      return view.chain ? `${who} würfelt – wer 21 erreicht, bekommt den Strich.` : `${who} – Wurf ${view.throws + 1} von 3, bisher ${view.turnSum} Punkte.`;
    case 'house':
      return view.threeThrows && view.throws >= 1 ? `${who}: Kleine Würfel liegen lassen, den Rest nochmal werfen (Wurf ${view.throws + 1} von 3).` : `${who} würfelt die Hausnummer.`;
  }
}

function rollLabel(view: MutschelView): string {
  if (view.variant === 'watchman') return 'Würfeln';
  if (view.variant === 'house' && view.throws >= 1) return 'Nochmal werfen';
  return 'Würfeln';
}

function Board({ view, legalMoves, onMove, viewer, seatNames, events }: BoardProps<MutschelView, MutschelMove>) {
  const [learning, setLearning] = useState(false);
  const rollKey = useRollCounter(events, (e) => e.type === 'rolled' || e.type === 'blown');
  const myTurn = viewer !== 'spectator' && viewer === view.turn && !view.over;
  const canRoll = myTurn && legalMoves.some((m) => m.type === 'roll');
  const canBlow = myTurn && legalMoves.some((m) => m.type === 'blow');
  const canStop = myTurn && legalMoves.some((m) => m.type === 'stop');
  const canHold = myTurn && legalMoves.some((m) => m.type === 'toggleHold');
  const showHold = view.variant === 'house' && view.throws >= 1 && (view.threeThrows || !!view.extra) && view.diceBy === view.turn;
  const own = view.charge?.seats[view.turn];
  const canLearn = myTurn && extraThrowHelps(view) && !!own && (own.left > 0 || own.current !== null);
  const dice = view.dice;
  const owner = view.diceBy;
  const crit = dice !== null && new Set(dice).size === 1;

  return (
    <div className="mtt">
      <p className="mtt-head">
        <strong>{VARIANT_NAMES[view.variant]}</strong> · Runde {Math.min(view.round, view.rounds)} von {view.rounds}
      </p>
      <p className="mtt-status" aria-live="polite">
        {statusText(view, seatNames)}
      </p>

      <div className="mtt-dice-area">
        {view.phase === 'blow' ? (
          <Cup hidden={view.hidden} canPeek={myTurn && view.hidden !== null} />
        ) : (
          <div className="mtt-dice">
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                type="button"
                className="mtt-die"
                data-held={showHold && view.held[i] ? 'true' : undefined}
                disabled={!canHold || !showHold}
                onClick={() => onMove({ type: 'toggleHold', index: i })}
                aria-pressed={showHold ? view.held[i] : undefined}
                aria-label={dice ? `Würfel ${i + 1}: ${dice[i]}${showHold && view.held[i] ? ', liegen gelassen' : ''}` : `Würfel ${i + 1}`}
              >
                <Die3D value={dice ? dice[i]! : null} rollKey={rollKey} still={showHold && view.held[i]} held={showHold && view.held[i]} crit={crit} inviting={canRoll && !dice} delayMs={i * 45} className="mtt-die3d" />
              </button>
            ))}
          </div>
        )}
        {dice && owner !== null && view.phase === 'roll' ? <p className="mtt-owner">Zuletzt gewürfelt: {nameOf(seatNames, owner)}</p> : null}
        <div className="mtt-actions">
          {canRoll ? (
            <button type="button" className="bub-game-button bub-game-primary" onClick={() => onMove({ type: 'roll' })}>
              {rollLabel(view)}
            </button>
          ) : null}
          {canBlow ? (
            <button type="button" className="bub-game-button bub-game-primary" onClick={() => onMove({ type: 'blow' })}>
              Blasen
            </button>
          ) : null}
          {canStop ? (
            <button type="button" className="bub-game-button" onClick={() => onMove({ type: 'stop' })}>
              So lassen
            </button>
          ) : null}
          {canLearn ? (
            <button type="button" className="bub-game-button" onClick={() => setLearning(true)}>
              Aufgabe für einen Wurf
            </button>
          ) : null}
        </div>
      </div>

      {learning && myTurn && view.charge ? (
        <ChargeDialog charge={view.charge} seat={view.turn} onMove={onMove} gain={() => '+1 Wurf'} full={view.extra ? 'Den zusätzlichen Wurf hast du.' : 'In diesem Zug gibt es keine Aufgabe mehr.'} onClose={() => setLearning(false)} />
      ) : null}

      <ul className="mtt-seats">
        {view.strokes.map((strokes, seat) => (
          <li key={seat} className="mtt-seat" data-turn={seat === view.turn && !view.over ? 'true' : undefined}>
            <span className="mtt-dot" style={{ background: SEAT_COLORS[seat % SEAT_COLORS.length] }} />
            <span className="mtt-name">{nameOf(seatNames, seat)}</span>
            {view.variant === 'luisle' ? <span className="mtt-goal">Ziel {view.finished.includes(seat) ? 'fertig' : LUISLE_TARGETS[view.progress[seat] ?? 0]}</span> : null}
            {view.variant === 'pasch' && view.chain ? <span className="mtt-goal">{view.scores[seat] ?? 0} von 21</span> : null}
            <Tally count={strokes} />
          </li>
        ))}
      </ul>

      {view.last ? (
        <div className="mtt-last">
          <p className="mtt-last-title">Runde {view.last.round}</p>
          <ul>
            {view.last.results.map((r) => (
              <li key={r.seat} data-stroke={view.last!.stroked.includes(r.seat) ? 'true' : undefined}>
                {nameOf(seatNames, r.seat)}: {r.text}
                {view.last!.stroked.includes(r.seat) ? ' – Strich' : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; className?: string }) {
  return (
    <span className={`mtt-symbol ${className}`} style={{ background: SEAT_COLORS[seat % SEAT_COLORS.length] }}>
      {seat + 1}
    </span>
  );
}

export const gameUi: GameUi<MutschelView, MutschelMove> = {
  SetupExtra: ({ options, setOption }) =>
    options.aufgaben === 'an' ? <LearnPicker classRiddles="auto" options={options} setOption={setOption} optionId="stoff" kind="choice" min={RECHARGE_MIN_ITEMS} images="files" /> : null,
  learning: {
    report: (view, seat) => (view.charge?.results ?? []).filter((r) => r.seat === seat).map((r) => ({ row: r.row, sure: r.right, ...(r.trap ? { trap: r.trap } : {}) })),
  },
  handView: false,
  Board,
  SeatSymbol,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatDetail: (view, seat) => {
    const n = view.strokes[seat] ?? 0;
    return `${n} ${n === 1 ? 'Strich' : 'Striche'}`;
  },
  seatScore: (view, seat) => view.strokes[seat] ?? 0,
  sounds: {
    rolled: 'wuerfelbecher-schuetteln',
    blown: 'wuerfeln',
    held: 'wuerfel-halten',
    hit: 'stein-setzen',
    stroke: 'leben-weg',
  },
};
