import { Rng, type CardId, type SeatId } from '@brett-und-blatt/engine';
import { ChatText, ScoreSheet, PlayingCard, SEAT_RING_POKER_CROWDED_MIN_WIDTH, SEAT_RING_POKER_MIN_WIDTH, SEAT_RING_WIDE_MAX_SEATS, SeatRing, seatRingFits, seatRingPosition, useElementSize, type BoardProps, type DeckStyle, type GameUi, type SoundName } from '@brett-und-blatt/ui';
import { handStrength } from '../bots';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { bestFive, describeValue } from '../eval';
import { currentPots, isLegal, raiseBounds, totalPot, type ChipTheme, type PokerMove, type PokerView } from '../rules';
import { ChipStack } from './chips';
import { QuietTableBoard } from './quiet';
import { HAND_RANKINGS } from './rankings';
import './styles.css';
import { unitImage } from './bilder';
import { pokerBreakdown } from '../breakdown';
import { stageOn } from './buehne/flag';
import type { GuestSpot } from './buehne/Stage';
import { FIGURES } from '@brett-und-blatt/ui';

const Stage = lazy(() => import('./buehne/Stage'));

/** Stammtisch-Figur hinter einem Platznamen. */
const figureByName = (name: string | undefined) => Object.entries(FIGURES).find(([, f]) => f.name === name)?.[0] ?? null;

const SEAT_COLORS = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#db2777', '#65a30d', '#ea580c', '#4f46e5'];

/** Einheit der Einsätze: gemaltes Bild (#306), sonst das Emoji; `name` für Vorlesetexte. */
function themeUnit(theme: ChipTheme): { icon: ReactNode; name: string } {
  const [file, emoji, name] =
    theme === 'beans' ? (['bohnen', '🫘', 'Bohnen'] as const) : theme === 'matches' ? (['streichhoelzer', '🔥', 'Hölzer'] as const) : (['chips', '🪙', 'Chips'] as const);
  const src = unitImage(file);
  return { icon: src ? <img className="poker-unit-img" src={src} alt={name} draggable={false} /> : emoji, name };
}

function streetLabel(street: PokerView['street']): string {
  switch (street) {
    case 'preflop':
      return 'Pre-Flop';
    case 'flop':
      return 'Flop';
    case 'turn':
      return 'Turn';
    case 'river':
      return 'River';
    case 'complete':
      return 'Beendet';
  }
}

function structureLabel(structure: PokerView['structure']): string {
  if (structure === 'pl') return 'Pot Limit';
  if (structure === 'fl') return 'Fixed Limit';
  return 'No Limit';
}

/** Berechnet die Position (in %) eines Platzes auf dem ovalen Tisch, gedreht sodass `hero` unten (6 Uhr) sitzt. */
function seatCoordinates(seatIndex: number, totalSeats: number, hero: number): { left: string; top: string } {
  const rel = (seatIndex - hero + totalSeats) % totalSeats;
  // Winkel: 0 = unten (Math.PI / 2), im Uhrzeigersinn um den Tisch.
  const angle = Math.PI / 2 + (rel / totalSeats) * Math.PI * 2;
  const rx = 42;
  const ry = 40;
  const x = 50 + Math.cos(angle) * rx;
  const y = 50 + Math.sin(angle) * ry;
  return { left: `${x.toFixed(1)}%`, top: `${y.toFixed(1)}%` };
}


/** Ruhiger Tisch des Märchenstammtischs (#1069, Abschnitt 6a), wenn ein Mensch allein mit Figuren spielt; sonst der gewöhnliche Tisch. */
function Board(props: BoardProps<PokerView, PokerMove>) {
  const table = props.chatter?.table;
  const [stage] = useState(stageOn);
  if (stage) return <ClassicBoard {...props} stage />;
  return table ? <QuietTableBoard {...props} quiet={table} /> : <ClassicBoard {...props} />;
}

function ClassicBoard({
  view,
  legalMoves,
  onMove,
  activeSeat,
  hint,
  viewer,
  seatNames,
  humanSeats,
  canJoinSeat,
  onJoinSeat,
  canLeaveSeat,
  onLeaveSeat,
  chatter,
  stage = false,
}: BoardProps<PokerView, PokerMove> & { stage?: boolean }) {
  const [spots, setSpots] = useState<Record<number, GuestSpot>>({});
  const [rootRef, rootSize] = useElementSize<HTMLDivElement>();
  const ring = seatRingFits(view.seats.length, rootSize.width, rootSize.height, {
    minSeats: 2,
    maxSeats: SEAT_RING_WIDE_MAX_SEATS,
    minWidth: view.seats.length > 6 ? SEAT_RING_POKER_CROWDED_MIN_WIDTH : SEAT_RING_POKER_MIN_WIDTH,
  });
  const isHotseatMulti = humanSeats !== undefined && humanSeats.length > 1;
  const heroSeat: SeatId = typeof viewer === 'number' ? viewer : (activeSeat ?? 0);
  const mySeatObj = typeof viewer === 'number' ? view.seats[viewer] : undefined;
  const isMyTurn = typeof viewer === 'number' && activeSeat === viewer && legalMoves.length > 0;

  const [peeking, setPeeking] = useState(false);
  const [showRankings, setShowRankings] = useState(false);
  const [showLastHand, setShowLastHand] = useState(false);
  /** Für welche Hand die nicht ausgeteilten Karten aufgedeckt wurden (#2358). */
  const [undealtFor, setUndealtFor] = useState<number | null>(null);

  const bounds = typeof viewer === 'number' ? raiseBounds(view, viewer) : { canRaise: false, minTo: 0, maxTo: 0, maxByStack: 0 };
  const [sliderValue, setSliderValue] = useState<number>(bounds.minTo);

  useEffect(() => {
    setSliderValue(bounds.minTo);
  }, [bounds.minTo, bounds.maxTo, view.handNumber, view.street, view.currentBet, activeSeat]);

  useEffect(() => {
    setPeeking(false);
  }, [activeSeat, view.handNumber]);

  const deckStyle: DeckStyle = view.deckStyle;
  const unit = themeUnit(view.theme);
  const potTotal = totalPot(view);
  const pots = currentPots(view);

  const showMyHoleCards = mySeatObj && mySeatObj.holeCards.length > 0 && (!isHotseatMulti || peeking || mySeatObj.revealed);
  const myBest =
    showMyHoleCards && mySeatObj && mySeatObj.holeCards.length >= 2
      ? bestFive([...mySeatObj.holeCards, ...view.board])
      : null;
  const highlightCards = new Set<CardId>(myBest?.cards ?? []);

  const toCall = mySeatObj ? Math.max(0, view.currentBet - mySeatObj.streetBet) : 0;

  // Tastaturkürzel (F = Passen, C = Schieben/Mitgehen, A = All-in, Enter = Setzen/Erhöhen).
  useEffect(() => {
    if (!isMyTurn || typeof viewer !== 'number') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key === 'f' && toCall > 0) {
        e.preventDefault();
        onMove({ type: 'fold' });
      } else if (key === 'c') {
        e.preventDefault();
        if (toCall === 0) onMove({ type: 'check' });
        else if (mySeatObj && mySeatObj.chips > toCall) onMove({ type: 'call' });
        else onMove({ type: 'allIn' });
      } else if (key === 'a') {
        const move: PokerMove = { type: 'allIn' };
        if (isLegal(view, viewer, move)) {
          e.preventDefault();
          onMove(move);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMyTurn, viewer, toCall, mySeatObj, view, onMove]);

  const canAddExtraSeat = view.seats.length < 10 && Boolean(canJoinSeat?.(view.seats.length)) && Boolean(onJoinSeat);

  const submitRaiseOrBet = (targetAmount: number) => {
    if (typeof viewer !== 'number') return;
    const clamped = Math.max(bounds.minTo, Math.min(bounds.maxTo, Math.round(targetAmount)));
    if (clamped >= bounds.maxByStack) {
      const allInMove: PokerMove = { type: 'allIn' };
      if (isLegal(view, viewer, allInMove)) onMove(allInMove);
      return;
    }
    const move: PokerMove = view.currentBet === 0 ? { type: 'bet', amount: clamped } : { type: 'raise', to: clamped };
    if (isLegal(view, viewer, move)) onMove(move);
  };

  /** Sprechblasen am Rand wachsen zur Tischmitte hin, damit sie nicht abgeschnitten werden. */
  const speechSide = (seat: number): 'start' | 'mid' | 'end' => {
    const x = ring ? seatRingPosition(seat, view.seats.length, heroSeat).x : Number.parseFloat(seatCoordinates(seat, view.seats.length, heroSeat).left);
    return x < 30 ? 'start' : x > 70 ? 'end' : 'mid';
  };

  const renderSeatNode = (s: (typeof view.seats)[number]): ReactNode => {
    const spot = stage ? spots[s.seat] : undefined;
    const nodeStyle = spot ? { left: `${spot.plate.x}%`, top: `${spot.plate.y}%` } : ring ? undefined : seatCoordinates(s.seat, view.seats.length, heroSeat);
    const nodeClass = stage ? `poker-seat-node poker-buehne-plate${spot?.above ? ' poker-buehne-plate-above' : ''}` : ring ? 'poker-seat-node poker-seat-node-ring' : 'poker-seat-node';
    const isTurn = activeSeat === s.seat && view.street !== 'complete';
    const name = seatNames[s.seat] ?? `Platz ${s.seat + 1}`;
    const joinable = Boolean(canJoinSeat?.(s.seat)) && Boolean(onJoinSeat);

    if (s.status === 'empty') {
      return (
        <div key={s.seat} className={nodeClass} style={nodeStyle}>
          <div className="poker-seat-box poker-seat-box-empty">
            <span className="text-[11px] text-slate-300">Freier Platz {s.seat + 1}</span>
            {joinable && (
              <div className="mt-1 flex gap-1">
                <button
                  type="button"
                  className="poker-join-btn bub-game-button"
                  onClick={() => onJoinSeat?.(s.seat, 'human')}
                >
                  + Hinsetzen
                </button>
                {humanSeats !== undefined && (
                  <button
                    type="button"
                    className="poker-join-btn bub-game-button"
                    style={{ background: 'rgba(59, 130, 246, 0.85)' }}
                    onClick={() => onJoinSeat?.(s.seat, 'bot')}
                  >
                    + Bot
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      );
    }

    const isDealer = view.button === s.seat;
    const isSb = view.smallBlindSeat === s.seat;
    const isBb = view.bigBlindSeat === s.seat;

    return (
      <div key={s.seat} className={nodeClass} style={nodeStyle}>
        {/* Märchenstammtisch (#1069): Sprechblase der Figur */}
        {!stage && chatter?.seats[s.seat] && (
          <div className={`poker-speech poker-speech-${speechSide(s.seat)}`} role="status">
            <ChatText text={chatter.seats[s.seat]!} />
          </div>
        )}
        {/* Einsatz-Blase vor dem Platz */}
        {s.streetBet > 0 && (
          <div className="poker-seat-bet" aria-label={`Einsatz ${s.streetBet}`}>
            <ChipStack amount={s.streetBet} />
            <span>{s.streetBet}</span>
          </div>
        )}

        {/* Karten am Platz (für andere Plätze verdeckt bzw. beim Showdown offen) */}
        {s.seat !== viewer && s.inHand && !s.folded && (!stage || s.revealed) && (
          <div className="poker-mini-cards">
            {s.revealed && s.holeCards.length === 2 ? (
              s.holeCards.map((c) => (
                <div key={c} className="poker-mini-card-showdown">
                  <PlayingCard card={c} deckStyle={deckStyle} />
                </div>
              ))
            ) : (
              <>
                <div className="poker-mini-card">
                  <PlayingCard card={null} deckStyle={deckStyle} />
                </div>
                <div className="poker-mini-card">
                  <PlayingCard card={null} deckStyle={deckStyle} />
                </div>
              </>
            )}
          </div>
        )}

        <div
          className={`poker-seat-box ${isTurn ? 'poker-seat-box-active' : ''} ${chatter?.speaking === s.seat ? 'poker-seat-box-speaking' : ''} ${
            s.folded && s.status === 'active' ? 'poker-seat-box-folded' : ''
          }`}
        >
          <div className="poker-seat-badges">
            {isDealer && <span className="poker-role-badge" title="Dealer">D</span>}
            {isSb && <span className="poker-role-badge poker-role-sb" title="Small Blind">SB</span>}
            {isBb && <span className="poker-role-badge poker-role-bb" title="Big Blind">BB</span>}
            <span className="truncate font-semibold">{name}</span>
          </div>
          <div className="poker-seat-stack text-[11px] text-amber-300 font-semibold">
            <ChipStack amount={s.chips} />
            <span>{s.chips}</span>
          </div>
          {s.status === 'waiting' && (
            <span className="mt-0.5 rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">
              ⏳ Ab nächster Hand
            </span>
          )}
          {s.status === 'eliminated' && (
            <div className="mt-0.5 flex flex-col items-center gap-0.5">
              <span className="text-[10px] text-rose-300">Ausgeschieden {s.place ? `(#${s.place})` : ''}</span>
              {joinable && (
                <button type="button" className="poker-join-btn bub-game-button" onClick={() => onJoinSeat?.(s.seat, 'human')}>
                  ↻ Neu einsteigen
                </button>
              )}
            </div>
          )}
          {s.status === 'active' && s.lastAction && (
            <span className="text-[10px] text-slate-300">{s.lastAction}</span>
          )}
        </div>
      </div>
    );
  };

  // Tischmitte: Pot und 5 Gemeinschaftskarten
  const centerContent = (
  <div className="poker-center">
    <div className="poker-pot-pill" aria-live="polite">
      <ChipStack amount={potTotal} size="lg" />
      <span>Pot: {potTotal} {unit.icon}</span>
    </div>
    {pots.length > 1 && (
      <div className="poker-sidepots">
        {pots.map((p, idx) => (
          <span key={idx} className="poker-sidepot-tag">
            {idx === 0 ? 'Hauptpot' : `Side ${idx}`}: {p.amount}
          </span>
        ))}
      </div>
    )}
    <div className="poker-board-row" aria-label="Gemeinschaftskarten">
      {[0, 1, 2, 3, 4].map((idx) => {
        const card = view.board[idx] ?? null;
        const isBest = card !== null && highlightCards.has(card);
        return (
          <div key={idx} className={`poker-board-slot ${isBest ? 'poker-board-slot-highlight' : ''}`}>
            {card ? <PlayingCard card={card} deckStyle={deckStyle} anim="deal" /> : null}
          </div>
        );
      })}
    </div>
    {/* Unter den Karten: Sprechblasen an den Plätzen zeigen nach oben und verdecken die Zeile so nicht. */}
    {chatter?.host && (
      <div className="poker-host-line" role="status">
        <span className="poker-host-name">{chatter.hostName ?? 'Rübezahl'}:</span> <ChatText text={chatter.host} />
      </div>
    )}
    {view.lastHand && !showLastHand && (
      <div className="text-[11px] text-amber-200/90">
        Letzte Hand #{view.lastHand.handNumber}:{' '}
        {view.lastHand.pots
          .map((p) => `${p.winners.map((w) => seatNames[w] ?? `P${w + 1}`).join('/')} (+${p.amount})`)
          .join(', ')}
      </div>
    )}
  </div>
  );

  return (
    <div className="poker-root" ref={rootRef}>
      {/* Kopfzeile mit Blind-Stufe, Handnummer, letzter Hand und Ranglisten-Knopf */}
      <div className="poker-topbar">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">
            Hand #{view.handNumber}/{view.maxHands}
          </span>
          <span className="text-muted">·</span>
          <span>
            {structureLabel(view.structure)} · Blinds {view.smallBlind}/{view.bigBlind}
            {view.ante > 0 ? ` (Ante ${view.ante})` : ''}
          </span>
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">
            {streetLabel(view.street)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {view.lastHand && (
            <button
              type="button"
              onClick={() => setShowLastHand(!showLastHand)}
              className="cursor-pointer rounded-lg border border-line bg-bg px-2 py-1 text-xs font-medium hover:border-accent"
            >
              📜 Hand #{view.lastHand.handNumber}
            </button>
          )}
          {canAddExtraSeat && (
            <button
              type="button"
              onClick={() => onJoinSeat?.(view.seats.length, 'human')}
              className="poker-join-btn bub-game-button"
              title="Weiteren Platz am Tisch einnehmen (spielt ab nächster Hand mit)"
            >
              + Platz ({view.seats.length + 1}/10)
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowRankings(!showRankings)}
            className="cursor-pointer rounded-lg border border-line bg-bg px-2 py-1 text-xs font-medium hover:border-accent"
          >
            🏆 Hände
          </button>
        </div>
      </div>

      {/* Rückblick auf die letzte Hand */}
      {showLastHand && view.lastHand && (
        <div className="rounded-xl border border-line bg-surface p-2.5 text-xs shadow-sm">
          <div className="flex items-center justify-between font-semibold">
            <span>
              Ergebnis Hand #{view.lastHand.handNumber} ({view.lastHand.showdown ? 'Showdown' : 'Alle anderen gepasst'}):
            </span>
            <button type="button" className="cursor-pointer text-muted hover:text-ink bub-game-button bub-game-icon" onClick={() => setShowLastHand(false)}>
              ✕
            </button>
          </div>
          <div className="mt-1">
            <ScoreSheet sections={pokerBreakdown(view.lastHand, (w) => seatNames[w] ?? `Platz ${w + 1}`, unit.name)} />
          </div>
          {(view.lastHand.undealt?.length ?? 0) > 0 &&
            (undealtFor === view.lastHand.handNumber ? (
              <div className="poker-undealt">
                <span className="text-muted">Das wäre noch gekommen:</span>
                {view.lastHand.undealt!.map((card) => (
                  <PlayingCard key={card} card={card} deckStyle={deckStyle} />
                ))}
              </div>
            ) : (
              <button type="button" className="bub-game-button mt-1.5" onClick={() => setUndealtFor(view.lastHand!.handNumber)}>
                Nicht ausgeteilte Karten zeigen
              </button>
            ))}
          {view.lastHand.shownHands.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-3 text-muted">
              {view.lastHand.shownHands.map((sh) => (
                <span key={sh.seat}>
                  <strong>{seatNames[sh.seat] ?? `Platz ${sh.seat + 1}`}:</strong> {sh.cards.join(' ')}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pokertisch: bei viel Platz mit dem gemeinsamen SeatRing, sonst das kleine Oval */}
      <div className="poker-arena">
        {stage ? (
          <div className="poker-buehne" role="region" aria-label="Pokertisch in der Schenke Zum Pfandkrug">
            <Suspense fallback={<p className="poker-buehne-load">Der Keller wird geöffnet …</p>}>
              <Stage
                guests={view.seats
                  .filter((s) => s.seat !== heroSeat && s.status !== 'empty')
                  .map((s) => ({
                    seat: s.seat,
                    figure: figureByName(seatNames[s.seat]),
                    line: chatter?.seats[s.seat] ?? null,
                    voice: chatter?.voice?.seat === s.seat ? chatter.voice : null,
                    cheering: view.street === 'complete' && Boolean(view.lastHand?.pots.some((p) => p.winners.includes(s.seat))),
                    cards: s.inHand && !s.folded && !s.revealed,
                    chips: s.chips,
                  }))}
                onSpots={setSpots}
              />
            </Suspense>
            {view.seats.filter((s) => s.seat !== heroSeat && s.status !== 'empty' && spots[s.seat]).map(renderSeatNode)}
            {view.seats.map((s) => {
              const text = chatter?.seats[s.seat];
              const spot = spots[s.seat];
              return text && spot ? (
                <div key={s.seat} className="poker-buehne-bubble" role="status" style={{ left: `${Math.min(82, Math.max(18, spot.head.x))}%`, top: `${Math.max(22, spot.head.y)}%` }}>
                  <strong>{seatNames[s.seat]}:</strong> <ChatText text={text} />
                </div>
              ) : null;
            })}
            <div className="poker-buehne-center">
              {centerContent}
              {chatter?.table?.dealPending && (
                <button type="button" className="bub-game-button bub-game-button-primary" onClick={chatter.table.deal}>
                  Nächste Hand geben
                </button>
              )}
            </div>
          </div>
        ) : ring ? (
          <div className="poker-ring" role="region" aria-label="Pokertisch">
            <SeatRing
              seats={view.seats.length}
              bottomSeat={heroSeat}
              scale="compact"
              renderSeat={(seat) => {
                const s = view.seats[seat];
                return s ? renderSeatNode(s) : null;
              }}
            >
              {centerContent}
            </SeatRing>
          </div>
        ) : (
          <div className="poker-table-felt" role="region" aria-label="Pokertisch">
            {centerContent}
            {view.seats.map(renderSeatNode)}
          </div>
        )}
      </div>

      {/* Unterer Bereich: Eigene Handkarten, Lernhilfe, Ein-/Ausstieg und Setz-Steuerung */}
      <div className="poker-controls">
        <div className="poker-hand-row">
          <div className="flex items-center gap-3">
            {mySeatObj && mySeatObj.inHand && (
              <div className="poker-my-cards" aria-label="Deine Handkarten">
                {[0, 1].map((idx) => {
                  const card = showMyHoleCards ? (mySeatObj.holeCards[idx] ?? null) : null;
                  const isBest = card !== null && highlightCards.has(card);
                  return (
                    <div key={idx} className={`poker-my-card ${isBest ? 'poker-board-slot-highlight rounded-md' : ''}`}>
                      <PlayingCard card={card} deckStyle={deckStyle} />
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col gap-1">
              {mySeatObj ? (
                <>
                  <div className="text-sm font-semibold">
                    {seatNames[mySeatObj.seat] ?? `Platz ${mySeatObj.seat + 1}`} ·{' '}
                    <span className="text-accent">
                      {mySeatObj.chips} {unit.name}
                    </span>
                  </div>
                  {mySeatObj.status === 'waiting' && (
                    <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      ⏳ Du bist vorgemerkt und spielst ab der nächsten Hand automatisch mit!
                    </div>
                  )}
                  {view.aid === 'name' && myBest && (
                    <div className="text-xs font-medium text-muted">
                      Aktuelle Hand: <strong className="text-ink">{describeValue(myBest.value)}</strong>
                    </div>
                  )}
                  {hint && isMyTurn && (
                    <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      💡 Tipp:{' '}
                      {hint.type === 'fold'
                        ? 'Passen'
                        : hint.type === 'check'
                          ? 'Schieben'
                          : hint.type === 'call'
                            ? `Mitgehen (${toCall})`
                            : hint.type === 'allIn'
                              ? 'All-in'
                              : hint.type === 'bet'
                                ? `Setzen auf ${hint.amount}`
                                : hint.type === 'raise'
                                  ? `Erhöhen auf ${hint.to}`
                                  : ''}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-xs text-muted">
                  Du schaust gerade zu. Klicke auf einen freien Platz am Tisch, um in der nächsten Hand mitzuspielen!
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isHotseatMulti && mySeatObj && mySeatObj.inHand && !mySeatObj.revealed && (
              <button
                type="button"
                className="cursor-pointer select-none rounded-xl border border-line bg-bg px-3 py-2 text-xs font-semibold shadow-sm active:bg-accent/15 bub-game-button"
                onPointerDown={() => setPeeking(true)}
                onPointerUp={() => setPeeking(false)}
                onPointerLeave={() => setPeeking(false)}
                onPointerCancel={() => setPeeking(false)}
                onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && setPeeking(true)}
                onKeyUp={() => setPeeking(false)}
              >
                👁️ {peeking ? 'Karten sichtbar' : 'Karten ansehen (halten)'}
              </button>
            )}

            {typeof viewer === 'number' && canLeaveSeat?.(viewer) && onLeaveSeat && (
              <button
                type="button"
                onClick={() => onLeaveSeat(viewer)}
                className="cursor-pointer rounded-xl border border-line bg-bg px-3 py-1.5 text-xs font-medium text-muted hover:border-danger hover:text-danger"
                title="Laufende Hand passen und den Platz am Tisch freigeben"
              >
                🚶 Aufstehen
              </button>
            )}
          </div>
        </div>

        {/* Aktionsleiste für den Spieler am Zug */}
        {isMyTurn && mySeatObj && (
          <div className="flex flex-col gap-2 border-t border-line pt-2">
            <div className="flex flex-wrap items-center gap-2">
              {toCall > 0 && (
                <button
                  type="button"
                  onClick={() => onMove({ type: 'fold' })}
                  className="cursor-pointer rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-500/25 dark:text-rose-300"
                >
                  Passen (Fold)
                </button>
              )}

              {toCall === 0 ? (
                <button
                  type="button"
                  onClick={() => onMove({ type: 'check' })}
                  className="cursor-pointer rounded-xl border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-sm font-semibold text-sky-800 hover:bg-sky-500/25 dark:text-sky-200"
                >
                  Schieben (Check)
                </button>
              ) : mySeatObj.chips > toCall ? (
                <button
                  type="button"
                  onClick={() => onMove({ type: 'call' })}
                  className="cursor-pointer rounded-xl border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-sm font-semibold text-sky-800 hover:bg-sky-500/25 dark:text-sky-200"
                >
                  Mitgehen (+{toCall} {unit.icon})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onMove({ type: 'allIn' })}
                  className="cursor-pointer rounded-xl bg-amber-500 px-3.5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
                >
                  All-in mitgehen ({mySeatObj.chips} {unit.icon})
                </button>
              )}

              {bounds.canRaise && (
                <>
                  {bounds.minTo < bounds.maxByStack && (
                    <button
                      type="button"
                      onClick={() => submitRaiseOrBet(sliderValue)}
                      className="cursor-pointer rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-500"
                    >
                      {view.currentBet === 0 ? `Setzen: ${sliderValue}` : `Erhöhen auf ${sliderValue}`} {unit.icon}
                    </button>
                  )}

                  {bounds.maxTo >= bounds.maxByStack && (
                    <button
                      type="button"
                      onClick={() => onMove({ type: 'allIn' })}
                      className="cursor-pointer rounded-xl bg-amber-500 px-3.5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
                    >
                      All-in ({bounds.maxByStack} {unit.icon})
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Schieberegler und Schnellwahl-Knöpfe für freie Einsatzgrößen */}
            {bounds.canRaise && view.structure !== 'fl' && bounds.minTo < bounds.maxTo && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Einsatz verringern"
                    onClick={() => setSliderValue((v) => Math.max(bounds.minTo, v - view.bigBlind))}
                    className="cursor-pointer rounded-lg border border-line bg-bg px-2.5 py-1 text-sm font-bold"
                  >
                    −
                  </button>
                  <label htmlFor="poker-bet-slider" className="sr-only">
                    Einsatzhöhe wählen
                  </label>
                  <input
                    id="poker-bet-slider"
                    type="range"
                    className="poker-slider"
                    min={bounds.minTo}
                    max={bounds.maxTo}
                    step={Math.max(1, view.smallBlind)}
                    value={sliderValue}
                    aria-valuetext={`${sliderValue} ${unit.name}`}
                    onChange={(e) => setSliderValue(Number(e.target.value))}
                  />
                  <button
                    type="button"
                    aria-label="Einsatz erhöhen"
                    onClick={() => setSliderValue((v) => Math.min(bounds.maxTo, v + view.bigBlind))}
                    className="cursor-pointer rounded-lg border border-line bg-bg px-2.5 py-1 text-sm font-bold"
                  >
                    +
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: 'Min', val: bounds.minTo },
                    { label: '½ Pot', val: view.currentBet + toCall + Math.round((potTotal + toCall) * 0.5) },
                    { label: '¾ Pot', val: view.currentBet + toCall + Math.round((potTotal + toCall) * 0.75) },
                    { label: 'Pot', val: view.currentBet + toCall + (potTotal + toCall) },
                    { label: 'Max', val: bounds.maxTo },
                  ].map((preset) => {
                    const clamped = Math.max(bounds.minTo, Math.min(bounds.maxTo, preset.val));
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setSliderValue(clamped)}
                        className={`cursor-pointer rounded-lg border px-2 py-0.5 text-xs font-medium ${
                          sliderValue === clamped ? 'border-accent bg-accent/15 text-accent font-semibold' : 'border-line bg-bg text-muted hover:text-ink'
                        }`}
                      >
                        {preset.label} ({clamped})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal: Rangfolge der Pokerhände */}
      {showRankings && (
        <div
          className="fixed inset-0 z-40 grid place-items-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setShowRankings(false)}
        >
          <div
            className="bub-game-panel max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-surface p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Rangfolge der Pokerhände"
          >
            <div className="flex items-center justify-between border-b border-line pb-2">
              <h2 className="text-base font-bold">🏆 Rangfolge der Hände (hoch → niedrig)</h2>
              <button type="button" className="cursor-pointer px-2 text-lg text-muted hover:text-ink bub-game-button bub-game-icon" onClick={() => setShowRankings(false)}>
                ✕
              </button>
            </div>
            <ol className="mt-3 space-y-2 text-xs">
              {HAND_RANKINGS.map((h, i) => (
                <li key={h.name} className="flex items- baseline justify-between gap-3 rounded-lg bg-bg p-2">
                  <span className="font-bold text-ink">
                    {i + 1}. {h.name}
                  </span>
                  <span className="text-right text-muted">{h.desc}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; className?: string }) {
  const color = SEAT_COLORS[seat % SEAT_COLORS.length] ?? '#2563eb';
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-bold text-white ${className}`}
      style={{ backgroundColor: color, width: '1.35rem', height: '1.35rem', fontSize: '0.7rem' }}
      aria-hidden="true"
    >
      {seat + 1}
    </span>
  );
}

export const gameUi: GameUi<PokerView, PokerMove> = {
  /** Tastatur-Kürzel dieses Spiels (Anleitungsfenster, #1887). */
  keys: [{ keys: 'F', label: 'Passen' }, { keys: 'C', label: 'Schieben oder Mitgehen' }, { keys: 'A', label: 'All-in' }, { keys: 'Leertaste oder Enter', label: 'Nächste Hand geben' }],
  seatsOnBoard: true,
  ownStage: stageOn,
  quietTable: true,
  // Marotten der Figuren (#1069, F3): fester Zufall je Hand und Straße, damit die Stärke beim Neuzeichnen gleich bleibt.
  figureStrength: (view, seat) => handStrength(view, seat, Rng.fromSeed(`staerke-${view.handNumber}-${view.street}-${seat}`)),
  Board,
  SeatSymbol,
  sounds: {
    deal: 'fs-mischen',
    blindLevelUp: 'schach',
    street: (event) =>
      event.street === 'flop' || event.street === 'runout'
        ? ['drachen-karte-ziehen', 'karte-ziehen']
        : 'drachen-karte-ziehen',
    check: 'poker-check',
    fold: 'poker-fold',
    call: 'poker-chips-call',
    bet: 'poker-chips-bet',
    raise: 'poker-chips-bet',
    allIn: () => ['poker-all-in', 'fs-auszahlung'],
    // Gewinnt ein Mensch an diesem Gerät die Hand, folgt ein kleiner Applaus.
    handEnd: (event, { local }) => {
      const won = Array.isArray(event.winners) && event.winners.some((seat) => typeof seat === 'number' && local.includes(seat));
      const base: SoundName[] = event.showdown ? ['aufdecken', 'stapel-fertig', 'poker-pot'] : ['poker-pot', 'paar'];
      return won ? [...base, 'nh-applaus'] : base;
    },
    eliminated: 'leben-weg',
    joined: 'stein-heraus',
    left: 'karte-legen',
  },
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatDetail: (view, seat) => {
    const s = view.seats[seat];
    if (!s) return null;
    if (s.status === 'empty') return 'Frei';
    if (s.status === 'waiting') return `${s.chips} · ab nächster Hand`;
    if (s.status === 'eliminated') return s.place ? `Platz #${s.place}` : 'Ausgeschieden';
    const role = view.button === seat ? ' · D' : view.smallBlindSeat === seat ? ' · SB' : view.bigBlindSeat === seat ? ' · BB' : '';
    return `${s.chips}${role}`;
  },
};
