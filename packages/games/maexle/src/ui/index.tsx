import type { SeatId } from '@brett-und-blatt/engine';
import { PaintedIcon, QuietStage, SeatRing, Die3D, useRollCounter, type BoardProps, type GameUi, type QuietTable } from '@brett-und-blatt/ui';
import { announceStrength } from '../bots';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MAEXLE, RANKING, isDouble, isIn, lastAnnouncement, valueOf, type MaexleMove, type MaexleState, type Reveal } from '../rules';
import './styles.css';

const SEAT_COLORS = ['#d6336c', '#1c7ed6', '#2f9e44', '#f08c00', '#7048e8', '#0c8599', '#e8590c', '#5c940d', '#ae3ec9', '#495057'];

/** Wie ein Wert gesprochen wird: „Mäxle“, „Pasch 3“ oder „42“. */
function valueLabel(value: number): string {
  if (value === MAEXLE) return 'Mäxle';
  if (isDouble(value)) return `Pasch ${value % 10}`;
  return String(value);
}

function Die({ value, crit }: { value: number; crit: boolean }) {
  return <Die3D value={value} crit={crit} className="mx-die" label={`Würfel ${value}`} />;
}

function Dice({ dice }: { dice: [number, number] }) {
  // Der höhere Würfel steht vorn, so liest man den Wert direkt ab.
  const [a, b] = [Math.max(...dice), Math.min(...dice)];
  return (
    <span className="mx-dice">
      <Die value={a} crit={a === 2 && b === 1} />
      <Die value={b} crit={a === 2 && b === 1} />
    </span>
  );
}

function CupShape({ rollKey }: { rollKey: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const last = useRef(rollKey);
  // Beim Würfeln klappert der Becher kurz hin und her.
  useLayoutEffect(() => {
    if (last.current === rollKey) return;
    last.current = rollKey;
    const el = ref.current;
    if (!el || typeof el.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const a = el.animate(
      [
        { transform: 'none' },
        { transform: 'translate(-9%, -6%) rotate(-12deg)' },
        { transform: 'translate(8%, -10%) rotate(11deg)' },
        { transform: 'translate(-7%, -5%) rotate(-9deg)' },
        { transform: 'translate(6%, -8%) rotate(8deg)' },
        { transform: 'translate(-3%, -2%) rotate(-4deg)' },
        { transform: 'translateY(2%) scaleY(0.96)' },
        { transform: 'none' },
      ],
      { duration: 800, easing: 'ease-in-out' },
    );
    return () => a.cancel();
  }, [rollKey]);
  return (
    <svg ref={ref} viewBox="0 0 120 110" className="mx-cup-shape" aria-hidden="true">
      <path d="M30 6 H90 L102 104 H18 Z" />
      <path d="M28 26 H92" className="mx-cup-band" />
      <path d="M22 86 H98" className="mx-cup-band" />
    </svg>
  );
}

const nameOf = (names: string[], seat: SeatId) => names[seat] ?? `Platz ${seat + 1}`;

function RevealText({ reveal, names }: { reveal: Reveal; names: string[] }) {
  const lives = reveal.amount === 1 ? 'ein Leben' : `${reveal.amount} Leben`;
  const loser = nameOf(names, reveal.loser);
  if (reveal.believedMaexle) return <>{loser} glaubt das Mäxle und verliert {lives}.</>;
  const announcer = nameOf(names, reveal.announcement.seat);
  return (
    <>
      {announcer} hatte {valueLabel(reveal.announcement.value)} angesagt – {reveal.truthful ? 'das stimmt' : <><PaintedIcon name="maexle-ertappt" /> gelogen</>}! {loser} verliert {lives}.
    </>
  );
}

/** Der Becher: gedrückt halten zum Schauen. Beim Loslassen sind die Würfel wieder verdeckt. */
function Cup({ dice, canPeek, holder, revealed, rollKey }: { dice: [number, number] | null; canPeek: boolean; holder: string | null; revealed: [number, number] | null; rollKey: number }) {
  const [peeking, setPeeking] = useState(false);
  useEffect(() => setPeeking(false), [dice, canPeek]);
  const open = revealed !== null || (peeking && canPeek && dice !== null);
  const shown = revealed ?? dice;
  const hold = (on: boolean) => canPeek && setPeeking(on);

  return (
    <div className="mx-cup-area">
      <div className="mx-dice-slot" aria-live="polite">
        {open && shown ? (
          <>
            <Dice dice={shown} />
            <span className="mx-value">{valueLabel(valueOf(shown))}</span>
          </>
        ) : null}
      </div>
      {canPeek ? (
        <button
          type="button"
          className={`mx-cup ${open ? 'mx-cup-open' : ''}`}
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
          <CupShape rollKey={rollKey} />
        </button>
      ) : (
        <div className={`mx-cup ${revealed ? 'mx-cup-lifted' : ''} ${dice === null && !revealed && holder === null ? 'mx-cup-empty' : ''}`} aria-hidden="true">
          <CupShape rollKey={rollKey} />
        </div>
      )}
      <p className="mx-cup-caption">{canPeek ? (open ? 'Loslassen zum Verdecken' : 'Gedrückt halten zum Schauen') : holder ? `Becher bei ${holder}` : ' '}</p>
    </div>
  );
}

/** Die Leiter aller Werte in Rangfolge; nur höhere Ansagen sind wählbar. */
function Ladder({ allowed, onPick, label, hinted }: { allowed: Set<number>; onPick: (value: number) => void; label: string; hinted: number | null }) {
  const groups = [
    { name: 'normal', values: RANKING.filter((v) => !isDouble(v) && v !== MAEXLE) },
    { name: 'pasch', values: RANKING.filter(isDouble) },
    { name: 'maexle', values: [MAEXLE] },
  ];
  return (
    <div className="mx-ladder" role="group" aria-label={label}>
      {groups.map((group) => (
        <div key={group.name} className={`mx-rung-group mx-${group.name}`}>
          {group.values.map((value) => (
            <button key={value} type="button" className={`mx-rung${hinted === value ? ' mx-hint' : ''}`} disabled={!allowed.has(value)} onClick={() => onPick(value)}>
              {value === MAEXLE ? 'Mäxle' : value}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Würfeln durch Schütteln (Bewegungssensor). Auf iPhones muss man das einmal erlauben. */
type MotionPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };
/** Schütteln nur auf Geräten mit Touchscreen – am Rechner gibt es keinen Sensor, den man schütteln will. */
const canShake = typeof window !== 'undefined' && typeof DeviceMotionEvent !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;
let motionAllowed = typeof DeviceMotionEvent !== 'undefined' && typeof (DeviceMotionEvent as unknown as MotionPermission).requestPermission !== 'function';

function useShake(active: boolean, onShake: () => void) {
  const callback = useRef(onShake);
  callback.current = onShake;
  const [allowed, setAllowed] = useState(motionAllowed);
  useEffect(() => {
    if (!active || !allowed || typeof window === 'undefined') return;
    let last: { x: number; y: number; z: number } | null = null;
    let fired = false;
    const onMotion = (event: DeviceMotionEvent) => {
      const a = event.accelerationIncludingGravity;
      if (!a || a.x === null || a.y === null || a.z === null) return;
      const now = { x: a.x, y: a.y, z: a.z };
      if (last && !fired) {
        const jolt = Math.abs(now.x - last.x) + Math.abs(now.y - last.y) + Math.abs(now.z - last.z);
        if (jolt > 28) {
          fired = true;
          callback.current();
        }
      }
      last = now;
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [active, allowed]);

  const ask = typeof DeviceMotionEvent !== 'undefined' ? (DeviceMotionEvent as unknown as MotionPermission).requestPermission : undefined;
  const request =
    !allowed && ask
      ? () => {
          ask()
            .then((answer) => {
              motionAllowed = answer === 'granted';
              setAllowed(motionAllowed);
            })
            .catch(() => undefined);
        }
      : null;
  return { allowed, request };
}

/** Ergebnis der letzten Runde als Satz (für „Tippen zum Weiterwürfeln“). */
function revealSentence(reveal: Reveal, names: string[], hero: SeatId | null): string {
  const lives = reveal.amount === 1 ? 'ein Leben' : `${reveal.amount} Leben`;
  const who = (seat: SeatId) => (seat === hero ? 'Du' : nameOf(names, seat));
  const loses = reveal.loser === hero ? 'verlierst' : 'verliert';
  if (reveal.believedMaexle) return `${who(reveal.loser)} ${reveal.loser === hero ? 'glaubst' : 'glaubt'} das Mäxle und ${loses} ${lives}.`;
  const said = `${who(reveal.announcement.seat)}: ${valueLabel(reveal.announcement.value)}`;
  const dice = reveal.dice ? ` – unter dem Becher ${valueLabel(valueOf(reveal.dice))}` : '';
  return `${said}${dice}, ${reveal.truthful ? 'das stimmt' : 'gelogen'}! ${who(reveal.loser)} ${loses} ${lives}.`;
}

/**
 * Ruhiger Tisch des Märchenstammtischs beim Mäxle (#1069, F4): die Figuren im Halbkreis, in der Mitte die Ansagen der
 * Runde und der Becher, unten Würfeln, Ansage, Glauben und Anzweifeln. Rahmen und Menü kommen aus `QuietStage`.
 */
function QuietMaexle({ view, legalMoves, onMove, viewer, seatNames, events, hint, activeSeat, chatter, quiet: table }: BoardProps<MaexleState, MaexleMove> & { quiet: QuietTable }) {
  const hero: SeatId | null = typeof viewer === 'number' ? viewer : null;
  const last = lastAnnouncement(view);
  const canRoll = legalMoves.some((m) => m.type === 'roll');
  const announceValues = new Set(legalMoves.flatMap((m) => (m.type === 'announce' ? [m.value] : [])));
  const blindValues = new Set(legalMoves.flatMap((m) => (m.type === 'passBlind' ? [m.value] : [])));
  const canRespond = legalMoves.some((m) => m.type === 'doubt');
  const [blindOpen, setBlindOpen] = useState(false);
  useEffect(() => setBlindOpen(false), [view.history.length, view.round]);
  const rollKey = useRollCounter(events);
  const knowsDice = hero !== null && hero === view.rolledBy && view.dice !== null;
  const holder = view.rolledBy !== null && view.phase !== 'roll' ? (view.turn === hero ? 'dir' : (table.figures[view.turn]?.name ?? nameOf(seatNames, view.turn))) : null;
  const revealedDice = view.history.length === 0 && view.phase === 'roll' ? (view.lastReveal?.dice ?? null) : null;
  const hearts = (seat: SeatId) => {
    const lost = view.penalties[seat] ?? 0;
    if (view.scoring === 'points') return `${lost} ${lost === 1 ? 'Strafpunkt' : 'Strafpunkte'}`;
    return isIn(view, seat) ? '❤️'.repeat(view.limit - lost) + '🤍'.repeat(lost) : 'raus';
  };
  const others = view.penalties
    .map((_, i) => ((hero ?? 0) + 1 + i) % view.penalties.length)
    .filter((seat) => seat !== hero)
    .map((seat) => ({ seat, status: hearts(seat), turn: activeSeat === seat && !table.dealPending, out: !isIn(view, seat) }));
  const turnName = activeSeat !== null && activeSeat !== undefined && activeSeat !== hero ? (table.figures[activeSeat as SeatId]?.name ?? nameOf(seatNames, activeSeat as SeatId)) : null;
  const hintKey = hint ? (hint.type === 'announce' || hint.type === 'passBlind' ? `${hint.type}:${hint.value}` : hint.type) : null;

  const center = (
    <div className="mx-quiet-center">
      {view.history.length > 0 ? (
        <ol className="mx-quiet-history" aria-label="Ansagen dieser Runde">
          {view.history.map((entry, i) => (
            <li key={i} className={i === view.history.length - 1 ? 'mx-quiet-current' : ''}>
              {entry.seat === hero ? 'Du' : (table.figures[entry.seat]?.name ?? nameOf(seatNames, entry.seat))}: <strong>{valueLabel(entry.value)}</strong>
              {entry.blind && <em> blind</em>}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mx-quiet-help">Neue Runde: freie Ansage.</p>
      )}
      <Cup dice={knowsDice ? view.dice : null} canPeek={knowsDice} holder={holder} revealed={revealedDice} rollKey={rollKey} />
    </div>
  );

  const actions = canRoll ? (
    <button type="button" className={`mx-quiet-btn mx-quiet-primary ${hintKey === 'roll' ? 'mx-hint' : ''} bub-game-button bub-game-primary`} data-bub-autofocus="quiet-roll" onClick={() => onMove({ type: 'roll' })}>
      🎲 Würfeln
    </button>
  ) : announceValues.size > 0 ? (
    <div className="mx-quiet-pick">
      <p className="mx-quiet-help">{last ? `Sag etwas Höheres an als ${valueLabel(last.value)}:` : 'Freie Ansage – was liegt unter dem Becher?'}</p>
      <Ladder allowed={announceValues} label="Ansage wählen" hinted={hint?.type === 'announce' ? hint.value : null} onPick={(value) => onMove({ type: 'announce', value })} />
    </div>
  ) : canRespond && last ? (
    <div className="mx-quiet-pick">
      <p className="mx-quiet-help">
        {table.figures[last.seat]?.name ?? nameOf(seatNames, last.seat)} sagt <strong>{valueLabel(last.value)}</strong>
        {last.blind ? ' (blind)' : ''}
      </p>
      <div className="mx-quiet-row">
        <button type="button" className={`mx-quiet-btn ${hintKey === 'believe' ? 'mx-hint' : ''} bub-game-button`} onClick={() => onMove({ type: 'believe' })}>
          <PaintedIcon name="maexle-glauben" /> {last.value === MAEXLE ? `Glauben (−1 ${view.scoring === 'lives' ? '❤️' : 'Punkt'})` : 'Glauben'}
        </button>
        <button type="button" className={`mx-quiet-btn mx-quiet-danger ${hintKey === 'doubt' ? 'mx-hint' : ''} bub-game-button bub-game-danger`} data-bub-autofocus="quiet-doubt" onClick={() => onMove({ type: 'doubt' })}>
          <PaintedIcon name="maexle-zweifel" /> Anzweifeln
        </button>
        {blindValues.size > 0 && (
          <button type="button" className={`mx-quiet-btn bub-game-button${hint?.type === 'passBlind' ? ' mx-hint' : ''}`} aria-expanded={blindOpen} onClick={() => setBlindOpen((open) => !open)}>
            🙈 Blind
          </button>
        )}
      </div>
      {blindOpen && <Ladder allowed={blindValues} label="Blind ansagen" hinted={hint?.type === 'passBlind' ? hint.value : null} onPick={(value) => onMove({ type: 'passBlind', value })} />}
    </div>
  ) : (
    <span className="mx-quiet-wait">{turnName && !table.dealPending ? `${turnName} ist dran …` : ' '}</span>
  );

  return (
    <QuietStage
      label="Märchenstammtisch: Mäxle"
      top={
        <>
          Runde <b>{view.round}</b> · {view.scoring === 'lives' ? `${view.limit} Leben` : `bis ${view.limit} Strafpunkte`}
        </>
      }
      seats={others}
      seatNames={seatNames}
      chatter={chatter}
      table={table}
      center={center}
      mine={<span className="mx-quiet-me">{hero !== null ? `${seatNames[hero] ?? 'Du'} · ${hearts(hero)}` : ''}</span>}
      actions={actions}
      dealResult={view.lastReveal ? revealSentence(view.lastReveal, seatNames, hero) : undefined}
      dealLabel="Tippen zum Weiterwürfeln"
      help={{
        title: 'Rangfolge der Würfe',
        content: (
          <p className="mx-quiet-rank">
            Niedrig nach hoch: 31, 32, 41, 42, 43, 51 … 65, dann die Pasche 11 bis 66, ganz oben das Mäxle (21). Höher als die
            vorige Ansage musst du immer sagen – ob es stimmt, ist deine Sache.
          </p>
        ),
      }}
    />
  );
}

function Board(props: BoardProps<MaexleState, MaexleMove>) {
  // Märchenstammtisch (#1069, F4): ein Mensch allein mit Figuren bekommt den ruhigen Tisch.
  if (props.chatter?.table) return <QuietMaexle {...props} quiet={props.chatter.table} />;
  return <ClassicBoard {...props} />;
}

function ClassicBoard({ view, legalMoves, onMove, viewer, seatNames, events, hint, table, handOnly, display }: BoardProps<MaexleState, MaexleMove>) {
  const last = lastAnnouncement(view);
  const canRoll = legalMoves.some((m) => m.type === 'roll');
  const announceValues = new Set(legalMoves.flatMap((m) => (m.type === 'announce' ? [m.value] : [])));
  const blindValues = new Set(legalMoves.flatMap((m) => (m.type === 'passBlind' ? [m.value] : [])));
  const canRespond = legalMoves.some((m) => m.type === 'doubt');
  const [blindOpen, setBlindOpen] = useState(false);
  useEffect(() => setBlindOpen(false), [view.history.length, view.round]);

  const shakeOn = canShake && view.shake && canRoll;
  const shake = useShake(shakeOn, () => onMove({ type: 'roll' }));
  const justRevealed = events.some((e) => e.type === 'revealed');
  const rollKey = useRollCounter(events);
  const knowsDice = viewer !== 'spectator' && viewer === view.rolledBy && view.dice !== null;
  const holder = view.rolledBy !== null && view.phase !== 'roll' ? nameOf(seatNames, view.turn) : null;
  // Nach dem Aufdecken liegen die Würfel offen, bis jemand neu würfelt.
  const revealedDice = view.history.length === 0 && view.phase === 'roll' ? (view.lastReveal?.dice ?? null) : null;
  const hintKey = hint ? (hint.type === 'announce' || hint.type === 'passBlind' ? `${hint.type}:${hint.value}` : hint.type) : null;

  const center = (
    <>
      {/* Hand-Ansicht (#100): Verlauf und Aufdecken zeigt der Tisch-Bildschirm; hier nur Becher und Knöpfe. */}
      {!handOnly && (
      <div className="mx-top">
        {view.lastReveal && (
          <p key={view.round} className={`mx-reveal ${justRevealed ? 'mx-reveal-new' : ''}`}>
            {view.lastReveal.dice && (
              <span className="mx-reveal-dice">
                <Dice dice={view.lastReveal.dice} />
              </span>
            )}
            <span>
              <RevealText reveal={view.lastReveal} names={seatNames} />
            </span>
          </p>
        )}
        {view.history.length > 0 ? (
          <ol className="mx-history" aria-label="Ansagen dieser Runde">
            {view.history.map((entry, i) => (
              <li key={i} className={i === view.history.length - 1 ? 'mx-current' : ''}>
                <span className="mx-dot" style={{ background: SEAT_COLORS[entry.seat % SEAT_COLORS.length] }} />
                {nameOf(seatNames, entry.seat)}: <strong>{valueLabel(entry.value)}</strong>
                {entry.blind && <em> blind</em>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mx-help">Neue Runde: freie Ansage.</p>
        )}
      </div>
      )}

      <Cup dice={knowsDice ? view.dice : null} canPeek={knowsDice} holder={holder} revealed={revealedDice} rollKey={rollKey} />

      <div className="mx-controls">
        {canRoll && (
          <div className="mx-actions">
            <button type="button" className={`mx-button mx-primary ${hintKey === 'roll' ? 'mx-hint' : ''} bub-game-button bub-game-primary`} onClick={() => onMove({ type: 'roll' })}>
              🎲 Würfeln
            </button>
            {shakeOn && shake.allowed && <p className="mx-help">… oder das Handy schütteln</p>}
            {shakeOn && shake.request && (
              <button type="button" className="mx-link" onClick={shake.request}>
                📳 Würfeln durch Schütteln erlauben
              </button>
            )}
          </div>
        )}

        {announceValues.size > 0 && (
          <>
            <p className="mx-help">{last ? `Sag etwas Höheres an als ${valueLabel(last.value)}:` : 'Freie Ansage – was liegt unter dem Becher?'}</p>
            <Ladder allowed={announceValues} label="Ansage wählen" hinted={hint?.type === 'announce' ? hint.value : null} onPick={(value) => onMove({ type: 'announce', value })} />
          </>
        )}

        {canRespond && last && (
          <>
            <p className="mx-said">
              {nameOf(seatNames, last.seat)} sagt <strong>{valueLabel(last.value)}</strong>
              {last.blind ? ' (blind)' : ''}
            </p>
            <div className="mx-actions mx-row">
              <button type="button" className={`mx-button ${hintKey === 'believe' ? 'mx-hint' : ''} bub-game-button`} onClick={() => onMove({ type: 'believe' })}>
                <PaintedIcon name="maexle-glauben" /> {last.value === MAEXLE ? `Glauben (−1 ${view.scoring === 'lives' ? '❤️' : 'Punkt'})` : 'Glauben und würfeln'}
              </button>
              <button type="button" className={`mx-button mx-danger ${hintKey === 'doubt' ? 'mx-hint' : ''} bub-game-button bub-game-danger`} onClick={() => onMove({ type: 'doubt' })}>
                <PaintedIcon name="maexle-zweifel" /> Anzweifeln
              </button>
              {blindValues.size > 0 && (
                <button type="button" className={`mx-button bub-game-button${hint?.type === 'passBlind' ? ' mx-hint' : ''}`} aria-expanded={blindOpen} onClick={() => setBlindOpen((open) => !open)}>
                  🙈 Blind weitergeben
                </button>
              )}
            </div>
            {blindOpen && <Ladder allowed={blindValues} label="Blind ansagen" hinted={hint?.type === 'passBlind' ? hint.value : null} onPick={(value) => onMove({ type: 'passBlind', value })} />}
          </>
        )}
      </div>
    </>
  );

  return (
    <div className="mx-table" data-around={table ? '' : undefined} data-hand={handOnly ? '' : undefined} data-display={display ? '' : undefined}>
      {table ? (
        <SeatRing
          seats={seatNames.length}
          bottomSeat={viewer === 'spectator' ? 0 : viewer}
          status={table.status}
          renderSeat={(seat) => table.seatChip(seat)}
        >
          {center}
        </SeatRing>
      ) : (
        <>{center}</>
      )}
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; className?: string }) {
  return (
    <span className={`mx-symbol ${className}`} style={{ background: SEAT_COLORS[seat % SEAT_COLORS.length] }}>
      {seat + 1}
    </span>
  );
}

export const gameUi: GameUi<MaexleState, MaexleMove> = {
  handView: true,
  quietTable: true,
  // Marotten (#1069, F4): Beim Ansagen verrät die Figur ab und zu, ob ihr Wurf reicht.
  figureStrength: (view, seat) => announceStrength(view, seat),
  Board,
  seatsAround: true,
  SeatSymbol,
  sounds: {
    rolled: 'wuerfelbecher-schuetteln',
    announced: (event) => (event.value === 21 ? ['ansage', 'ruf-maexle'] : 'ansage'),
    doubted: 'zweifeln',
    revealed: (event) => (event.dice ? ['aufdecken', 'leben-weg'] : 'leben-weg'),
  },
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatDetail: (view, seat) => {
    const lost = view.penalties[seat] ?? 0;
    if (view.scoring === 'points') return `${lost} ${lost === 1 ? 'Strafpunkt' : 'Strafpunkte'}`;
    if (!isIn(view, seat)) return 'ausgeschieden';
    return '❤️'.repeat(view.limit - lost) + '🤍'.repeat(lost);
  },
};
