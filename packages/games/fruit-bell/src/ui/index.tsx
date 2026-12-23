/**
 * Die Oberfläche der Obstglocke. Sie zeigt nur die Sicht (`view`) an und meldet Züge über
 * `onMove` – ob ein Läuten richtig war, entscheidet allein das Regelwerk.
 *
 * Allein oder online: eine große Glocke in der Mitte (auch Leertaste, Enter, A-Taste).
 * Mehrere Menschen an einem Gerät (`humanSeats`): jeder bekommt am Rand seine eigene Glocke,
 * die obere Hälfte ist um 180° gedreht (gegenüber am Tablet).
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { GameEvent, SeatId } from '@brett-und-blatt/engine';
import type { BoardProps, GameUi } from '@brett-und-blatt/ui';
import { FRUITS, cardText, face, fruitSums, signRange, viewTops, type FruitBellMove, type FruitBellView } from '../rules';
import { bellImage, fruitImage, signImage } from './bilder';
import './styles.css';

/** Plätze der Früchte im 3×3-Raster wie auf einem Würfel. */
const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
};

type Flash = { kind: 'ok' | 'bad'; fruit: number | null; seat: SeatId } | null;

function FruitCard({ card, flash, label }: { card: number | null; flash: Flash; label: string }) {
  if (card === null) return <div className="og-card og-card-empty" role="img" aria-label={`${label}: keine Karte`} />;
  const { fruit, count } = face(card);
  const lit = flash?.kind === 'ok' && flash.fruit === fruit;
  const art = fruitImage(FRUITS[fruit]!.id);
  return (
    <div key={card} className={`og-card og-pop og-fruit-${FRUITS[fruit]!.id}${lit ? ' og-lit' : ''}`} role="img" aria-label={`${label}: ${cardText(card)}`}>
      {PIPS[count]!.map(([x, y], i) => (
        <span key={i} className="og-pip" style={{ gridColumn: x + 1, gridRow: y + 1 }} aria-hidden="true">
          {art && <img className="og-pip-art" src={art} alt="" draggable={false} />}
          <span className="og-pip-emoji">{FRUITS[fruit]!.emoji}</span>
        </span>
      ))}
    </div>
  );
}

function BellIcon() {
  const art = bellImage();
  return (
    <>
      {art && <img className="og-bell-art" src={art} alt="" draggable={false} />}
      <svg viewBox="0 0 100 100" aria-hidden="true" className="og-bell-svg">
        <rect x="18" y="86" width="64" height="8" rx="4" className="og-bell-base" />
        <path d="M50 14c-17 0-26 14-26 32v18l-8 14h68l-8-14V46c0-18-9-32-26-32z" className="og-bell-body" />
        <circle cx="50" cy="12" r="5" className="og-bell-knob" />
        <circle cx="50" cy="84" r="6" className="og-bell-clapper" />
        <path d="M36 30c3-6 8-9 14-9" className="og-bell-shine" />
      </svg>
    </>
  );
}

type Zone = { seat: SeatId; onMove: (move: FruitBellMove) => unknown };

function name(names: string[], seat: SeatId): string {
  return names[seat] ?? `Platz ${seat + 1}`;
}

function countOf(view: FruitBellView, seat: SeatId): number {
  const p = view.players[seat]!;
  return p.down + p.up;
}

function Bell({ view, zone, names, big, shake, autoFocus }: { view: FruitBellView; zone: Zone | null; names: string[]; big: boolean; shake: boolean; autoFocus: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const locked = zone !== null && view.locked[zone.seat];
  const out = zone !== null && view.outOrder.includes(zone.seat);
  const disabled = zone === null || view.phase !== 'play' || locked || out;
  useEffect(() => {
    if (autoFocus && !disabled) ref.current?.focus({ preventScroll: true });
  }, [autoFocus, disabled]);
  const label = zone === null ? 'Glocke' : big ? 'Glocke läuten' : `Glocke läuten (${name(names, zone.seat)})`;
  return (
    <button
      ref={ref}
      type="button"
      className={`og-bell${bellImage() ? ' og-bell-painted' : ''}${big ? ' og-bell-big' : ''}${shake ? ' og-shake' : ''}${locked ? ' og-bell-locked' : ''}`}
      disabled={disabled}
      aria-label={label}
      onPointerDown={(e) => {
        // Sofort beim Drücken läuten – ein Klick käme erst beim Loslassen.
        if (e.button !== 0 || disabled || !zone) return;
        e.preventDefault();
        zone.onMove({ type: 'ring', seen: view.epoch });
      }}
      onClick={(e) => {
        // Tastatur (Leertaste, Enter), Controller (A) und Bildschirmleser lösen nur `click` aus, ohne Zeiger.
        if (e.detail === 0 && !disabled && zone) zone.onMove({ type: 'ring', seen: view.epoch });
      }}
    >
      <BellIcon />
      {!big && zone && <span className="og-bell-name">{name(names, zone.seat)}</span>}
      {locked && <span className="og-bell-note">Aussetzen bis zur nächsten Karte</span>}
    </button>
  );
}

function ruleText(view: FruitBellView): string {
  if (view.options.rule === 'pair') return 'Läute bei zwei gleichen Karten!';
  return `Läute bei genau ${view.target} einer Sorte!`;
}

function statusText(view: FruitBellView, names: string[]): string {
  if (view.phase !== 'play') return '';
  // Die Meldung zum letzten Läuten gilt, bis die nächste Karte kommt.
  const last = view.last && view.last.epoch === view.epoch ? view.last : null;
  if (last && last.ok) {
    const fruit = last.fruit === null ? '' : ` (${FRUITS[last.fruit]!.name})`;
    return `🔔 ${name(names, last.seat)} war am schnellsten${fruit} und bekommt ${last.cards} ${last.cards === 1 ? 'Karte' : 'Karten'}!`;
  }
  if (last && !last.ok) {
    const pay = view.options.penalty === 'lock' ? 'setzt aus' : last.cards > 0 ? `zahlt ${last.cards} ${last.cards === 1 ? 'Karte' : 'Karten'}` : 'hat nichts mehr zu zahlen';
    return `✗ ${name(names, last.seat)} hat falsch geläutet und ${pay}.`;
  }
  if (view.lastChange === 'start') return 'Gleich geht’s los …';
  return ruleText(view);
}

export function FruitBellBoard({ view, onMove, viewer, seatNames, humanSeats, events }: BoardProps<FruitBellView, FruitBellMove>) {
  const zones: Zone[] =
    humanSeats && humanSeats.length > 1
      ? humanSeats.map((h) => ({ seat: h.seat, onMove: h.onMove }))
      : typeof viewer === 'number'
        ? [{ seat: viewer, onMove }]
        : [];
  const split = zones.length > 1;
  const single = zones.length === 1 ? zones[0]! : null;

  // Treffer und Fehlalarm kurz hervorheben.
  const [flash, setFlash] = useState<Flash>(null);
  const lastEvents = useRef<GameEvent[] | null>(null);
  useEffect(() => {
    if (!events?.length || events === lastEvents.current) return;
    lastEvents.current = events;
    const e = events.find((x) => x.type === 'rang' || x.type === 'falseAlarm') as { type: string; seat: SeatId; fruit?: number | null } | undefined;
    if (!e) return;
    setFlash({ kind: e.type === 'rang' ? 'ok' : 'bad', fruit: e.fruit ?? null, seat: e.seat });
    const timer = window.setTimeout(() => setFlash(null), e.type === 'rang' ? 1_100 : 650);
    return () => window.clearTimeout(timer);
  }, [events]);

  // Allein am Gerät: Leertaste läutet überall, außer in Eingabefeldern und auf anderen Knöpfen.
  useEffect(() => {
    if (!single || view.phase !== 'play' || view.countdown) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, select, button, [contenteditable="true"]') || t.isContentEditable)) return;
      e.preventDefault();
      single.onMove({ type: 'ring', seen: view.epoch });
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [single, view.phase, view.epoch, view.countdown]);

  const tops = viewTops(view);
  const sums = fruitSums(tops);
  const topCount = split ? Math.floor(zones.length / 2) : 0;
  const shakeSeat = flash?.kind === 'bad' ? flash.seat : null;

  return (
    <div className="og-table" data-zones={zones.length} data-seats={view.players.length}>
      {split && (
        <div className="og-zones og-zones-top">
          {zones.slice(0, topCount).map((z) => (
            <div key={z.seat} className="og-zone og-rotated">
              <Bell view={view} zone={z} names={seatNames} big={false} shake={shakeSeat === z.seat} autoFocus={false} />
            </div>
          ))}
        </div>
      )}

      <div className="og-head">
        {view.options.rule === 'sign' ? (
          <div className="og-sign" style={{ '--og-schild': signImage() ? `url(${signImage()})` : 'none' } as CSSProperties} aria-label={`Marktschild: Zielzahl ${view.target}`} title={`Zielzahl zwischen ${signRange(view.players.length).join(' und ')}`}>
            <span>Ziel</span>
            <b key={view.target} className="og-pop">
              {view.target}
            </b>
          </div>
        ) : (
          <div className="og-sign og-sign-plain" style={{ '--og-schild': signImage() ? `url(${signImage()})` : 'none' } as CSSProperties}>{view.options.rule === 'pair' ? '👯 Paar' : '5'}</div>
        )}
        <div className="og-status" aria-live="polite">
          {statusText(view, seatNames)}
        </div>
        {view.potCount > 0 && <div className="og-pot">Mitte: {view.potCount} 🂠</div>}
      </div>

      <div className="og-seats">
        {view.players.map((p, seat) => {
          const out = view.outOrder.includes(seat);
          return (
            <div
              key={seat}
              className={`og-seat${out ? ' og-out' : ''}${view.locked[seat] ? ' og-seat-locked' : ''}${flash?.seat === seat ? ` og-seat-${flash.kind}` : ''}`}
            >
              <div className="og-seat-head">
                <b>{name(seatNames, seat)}</b>
                <span title="Karten verdeckt / offen">
                  🂠 {p.down}
                  {p.up > 1 ? ` · ${p.up}` : ''}
                </span>
              </div>
              <FruitCard card={p.top} flash={flash} label={name(seatNames, seat)} />
              {out && <span className="og-seat-note">raus</span>}
              {!out && view.locked[seat] && view.phase === 'play' && <span className="og-seat-note">🔒</span>}
            </div>
          );
        })}
      </div>

      {!split && (
        <div className="og-center">
          <Bell view={view} zone={single} names={seatNames} big shake={shakeSeat !== null && shakeSeat === single?.seat} autoFocus={single !== null} />
          {flash?.kind === 'bad' && (
            <div className="og-tally" aria-hidden="true">
              {FRUITS.map((f, i) => (
                <span key={f.id}>
                  {f.emoji} {sums[i]}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {split && (
        <div className="og-zones">
          {zones.slice(topCount).map((z) => (
            <div key={z.seat} className="og-zone">
              <Bell view={view} zone={z} names={seatNames} big={false} shake={shakeSeat === z.seat} autoFocus={false} />
            </div>
          ))}
        </div>
      )}

      {zones.length === 0 && <div className="og-note">Du schaust zu.</div>}

      {view.phase === 'gameEnd' && (
        <div className="og-result bub-game-panel">
          <b>Markt geschlossen!</b>
          <table>
            <thead>
              <tr>
                <th />
                <th>Karten</th>
                <th>🔔</th>
                <th>✗</th>
              </tr>
            </thead>
            <tbody>
              {view.players.map((_, seat) => (
                <tr key={seat}>
                  <td>{name(seatNames, seat)}</td>
                  <td>{countOf(view, seat)}</td>
                  <td>{view.hits[seat]}</td>
                  <td>{view.mistakes[seat]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export const gameUi: GameUi<FruitBellView, FruitBellMove> = {
  startCountdown: (view) => view.countdown ?? null,
  /** Tastatur-Kürzel dieses Spiels (Anleitungsfenster, #1887). */
  keys: [{ keys: 'Leertaste', label: 'Glocke läuten (allein am Gerät)' }],
  Board: FruitBellBoard,
  SeatSymbol: ({ className }) => <span className={className}>🔔</span>,
  seatLabel: (seat) => `Platz ${Number(seat) + 1}`,
  seatDetail: (view, seat) => {
    const n = countOf(view, seat);
    return view.outOrder.includes(seat) ? 'raus' : `${n} ${n === 1 ? 'Karte' : 'Karten'}`;
  },
  seatScore: (view, seat) => countOf(view, seat),
  sounds: {
    rang: 'ansage-glocke',
    falseAlarm: 'kein-paar',
    flipped: 'karte-umdrehen',
    restock: 'mischen',
  },
};
