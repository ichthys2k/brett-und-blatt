import type { CardId, SeatId } from '@brett-und-blatt/engine';
import { ChatText, PlayingCard, QuietExtras, useLatestBubble, type BoardProps, type QuietTable } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type WheelEvent } from 'react';
import { bestFive, describeValue } from '../eval';
import { isLegal, raiseBounds, totalPot, type PokerMove, type PokerView } from '../rules';
import { HAND_RANKINGS } from './rankings';
import { ChipStack } from './chips';
import { DealtCard, Talon, flyPotTo } from './deal';

type Props = BoardProps<PokerView, PokerMove> & { quiet: QuietTable };

const CHATTER_CHOICES = [
  ['chatty', 'viel'],
  ['sometimes', 'manchmal'],
  ['quiet', 'still'],
] as const;

/**
 * Ruhiger Tisch des Märchenstammtischs (#1069, Abschnitt 6a, Skizze von Cornelius am 1.12.2026 abgenommen):
 * Blick vom eigenen Platz auf höchstens vier Figuren im Halbkreis, in der Mitte nur Pot und Karten, unten die eigenen
 * Karten und drei große Knöpfe. Zwischen den Händen „Tippen zum Geben“.
 */
export function QuietTableBoard({ view, legalMoves, onMove, activeSeat, viewer, seatNames, hint, chatter, quiet: table }: Props) {
  const hero: SeatId = typeof viewer === 'number' ? viewer : 0;
  const me = view.seats[hero];
  const isMyTurn = typeof viewer === 'number' && activeSeat === viewer && legalMoves.length > 0;
  const bounds = typeof viewer === 'number' ? raiseBounds(view, viewer) : { canRaise: false, minTo: 0, maxTo: 0, maxByStack: 0 };
  const toCall = me ? Math.max(0, view.currentBet - me.streetBet) : 0;
  const pot = totalPot(view);
  // Es steht immer nur die jüngste Sprechblase da, damit sich Nachbarn nicht überdecken.
  const bubbleSeat = useLatestBubble(chatter?.seats);
  const [raising, setRaising] = useState(false);
  const [amount, setAmount] = useState(bounds.minTo);
  const [panel, setPanel] = useState<'menu' | 'hands' | null>(null);
  // Karten, die schon beim ersten Zeichnen da sind (Wiedereinstieg), fliegen nicht ein.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const rootRef = useRef<HTMLDivElement>(null);
  const potStack = useRef<{ html: string; rect: DOMRect } | null>(null);
  const seenHand = useRef<number | undefined>(view.lastHand?.handNumber);

  useEffect(() => {
    setRaising(false);
    setAmount(bounds.minTo);
  }, [bounds.minTo, view.handNumber, view.street, activeSeat]);

  const clampAmount = (n: number) => Math.max(bounds.minTo, Math.min(bounds.maxTo, Math.round(n)));
  const step = Math.max(1, view.bigBlind);
  const submitRaise = (to: number) => {
    if (typeof viewer !== 'number') return;
    const target = clampAmount(to);
    const move: PokerMove = target >= bounds.maxByStack ? { type: 'allIn' } : view.currentBet === 0 ? { type: 'bet', amount: target } : { type: 'raise', to: target };
    if (isLegal(view, viewer, move)) onMove(move);
  };
  const callMove: PokerMove = toCall === 0 ? { type: 'check' } : me && me.chips > toCall ? { type: 'call' } : { type: 'allIn' };
  const callLabel = toCall === 0 ? 'Schieben' : me && me.chips > toCall ? `Mitgehen ${toCall}` : `All-in ${me?.chips ?? 0}`;
  const raiseLabel = view.currentBet === 0 ? 'Setzen' : 'Erhöhen';
  // Fixed Limit kennt nur einen Betrag: Erhöhen setzt ihn sofort.
  const sliderNeeded = bounds.canRaise && view.structure !== 'fl' && bounds.minTo < bounds.maxTo;

  // Tasten wie am gewöhnlichen Tisch: F Passen, C Mitgehen/Schieben, A All-in; Leertaste gibt die nächste Hand.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (table.dealPending && (key === ' ' || key === 'enter')) {
        e.preventDefault();
        table.deal();
        return;
      }
      if (!isMyTurn || typeof viewer !== 'number') return;
      if (key === 'f' && toCall > 0) onMove({ type: 'fold' });
      else if (key === 'c') onMove(callMove);
      else if (key === 'a' && isLegal(view, viewer, { type: 'allIn' })) onMove({ type: 'allIn' });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMyTurn, viewer, toCall, callMove, view, onMove, table]);

  const best = me && me.holeCards.length >= 2 ? bestFive([...me.holeCards, ...view.board]) : null;
  const bestCards = new Set<CardId>(best?.cards ?? []);
  // Gegenüber sitzen die anderen Plätze in Spielrichtung von links nach rechts.
  const others = view.seats
    .map((_, i) => view.seats[(hero + 1 + i) % view.seats.length]!)
    .filter((s) => s.seat !== hero && s.status !== 'empty');
  const seatCount = others.length + 1;
  const turnName = activeSeat !== null && activeSeat !== undefined && activeSeat !== hero && view.street !== 'complete' ? (table.figures[activeSeat as SeatId]?.name ?? seatNames[activeSeat as SeatId]) : null;
  const last = view.lastHand;
  const winnersText = last
    ? last.pots.map((p) => `${p.winners.map((w) => (w === hero ? 'Du' : (table.figures[w]?.name ?? seatNames[w] ?? `Platz ${w + 1}`))).join(' und ')} ${p.winners.length === 1 && p.winners[0] === hero ? 'gewinnst' : p.winners.length > 1 ? 'teilen' : 'gewinnt'} ${p.amount}`).join(' · ')
    : '';

  // Pot-Stapel merken und nach dem Ende einer Hand zum (ersten) Gewinner schicken.
  useEffect(() => {
    const el = rootRef.current?.querySelector('.poker-quiet-pot .poker-chipstack');
    if (el) potStack.current = { html: el.outerHTML, rect: el.getBoundingClientRect() };
    const hand = view.lastHand?.handNumber;
    if (hand !== undefined && hand !== seenHand.current) {
      seenHand.current = hand;
      const w = view.lastHand?.pots[0]?.winners[0];
      if (potStack.current && w !== undefined) flyPotTo(potStack.current, rootRef.current?.querySelector(w === hero ? '.poker-quiet-mine' : `[data-seat="${w}"] .poker-quiet-portrait`));
    }
  });

  return (
    <div ref={rootRef} className="poker-quiet" role="region" aria-label="Märchenstammtisch" data-room={table.room?.image ? table.room.id : undefined} style={table.room?.image ? { ['--poker-quiet-room' as string]: `url("${table.room.image}")` } : undefined}>
      <div className="poker-quiet-top">
        <span>
          Hand <b>{view.handNumber}</b>/{view.maxHands} · Blinds <b>{view.smallBlind}/{view.bigBlind}</b>
          {view.ante > 0 ? ` · Ante ${view.ante}` : ''}
        </span>
        <span className="poker-quiet-grow" />
        <button type="button" className="poker-quiet-icon bub-game-button bub-game-icon" aria-label="Rangfolge der Hände" aria-expanded={panel === 'hands'} onClick={() => setPanel(panel === 'hands' ? null : 'hands')}>
          ?
        </button>
        <button type="button" className="poker-quiet-icon bub-game-button bub-game-icon" aria-label="Einstellungen am Tisch" aria-expanded={panel === 'menu'} onClick={() => setPanel(panel === 'menu' ? null : 'menu')}>
          ⋯
        </button>
      </div>

      <div className={`poker-quiet-host ${chatter?.speaking === 'host' ? 'poker-quiet-host-speaking' : ''}`} role="status" aria-live="polite">
        {chatter?.host ? (
          <>
            <span className="poker-quiet-host-name">{chatter.hostName ?? 'Rübezahl'}:</span> <ChatText text={chatter.host} />
          </>
        ) : null}
      </div>

      <div className="poker-quiet-table">
        <div className="poker-quiet-arc" style={{ ['--poker-quiet-count' as string]: String(Math.max(others.length, 1)) }}>
          {others.map((s, i) => {
            const figure = table.figures[s.seat];
            const name = figure?.name ?? seatNames[s.seat] ?? `Platz ${s.seat + 1}`;
            const turn = activeSeat === s.seat && view.street !== 'complete';
            const out = s.status === 'eliminated';
            const folded = s.folded && s.status === 'active';
            const edge = others.length > 1 && i === 0 ? 'start' : others.length > 1 && i === others.length - 1 ? 'end' : 'mid';
            const marks = [view.button === s.seat ? 'D' : null, view.smallBlindSeat === s.seat ? 'SB' : null, view.bigBlindSeat === s.seat ? 'BB' : null].filter(Boolean);
            return (
              <div key={s.seat} data-seat={s.seat} className={`poker-quiet-figure ${chatter?.speaking === s.seat ? 'poker-quiet-speaking' : ''} ${turn ? 'poker-quiet-turn' : ''} ${folded ? 'poker-quiet-folded' : ''} ${out ? 'poker-quiet-out' : ''} poker-quiet-pos-${edge}`}>
                {bubbleSeat === s.seat && chatter?.seats[s.seat] && (
                  <div className={`poker-quiet-bubble poker-quiet-bubble-${edge}`} role="status">
                    <ChatText text={chatter.seats[s.seat]!} />
                  </div>
                )}
                <div className="poker-quiet-portrait">
                  {figure?.portrait ? <img src={figure.portrait} alt="" draggable={false} /> : <span aria-hidden="true">🙂</span>}
                  {marks.length > 0 && <span className="poker-quiet-marks">{marks.join(' · ')}</span>}
                  {s.inHand && !s.folded && (
                    <span className="poker-quiet-cards">
                      {s.revealed && s.holeCards.length === 2
                        ? s.holeCards.map((c, k) => (
                            <span key={`${view.handNumber}-${k}`} className="poker-quiet-card-small">
                              <DealtCard card={c} deckStyle={view.deckStyle} fly={ready} delay={(k * seatCount + i + 1) * 110} seed={s.seat * 2 + k} />
                            </span>
                          ))
                        : [0, 1].map((k) => (
                            <span key={`${view.handNumber}-${k}`} className="poker-quiet-card-small">
                              <DealtCard card={null} deckStyle={view.deckStyle} fly={ready} delay={(k * seatCount + i + 1) * 110} seed={s.seat * 2 + k} />
                            </span>
                          ))}
                    </span>
                  )}
                </div>
                <div className="poker-quiet-tag">
                  <span className="poker-quiet-name">{name}</span>
                  <span className="poker-quiet-chips">{out ? (s.place ? `raus (#${s.place})` : 'raus') : folded ? 'passt' : s.chips}</span>
                </div>
                {s.streetBet > 0 && (
                  <span className="poker-quiet-bet">
                    <ChipStack amount={s.streetBet} /> {s.streetBet}
                  </span>
                )}
                {!out && !folded && s.chips > 0 && <ChipStack amount={s.chips} />}
              </div>
            );
          })}
        </div>

        <div className="poker-quiet-felt">
          <Talon />
          <div className="poker-quiet-pot" aria-live="polite">
            <ChipStack amount={pot} size="lg" /> Pot {pot}
          </div>
          <div className="poker-quiet-board" aria-label="Gemeinschaftskarten">
            {[0, 1, 2, 3, 4].map((k) => {
              const card = view.board[k] ?? null;
              return (
                <span key={k} className={`poker-quiet-board-slot ${card && bestCards.has(card) ? 'poker-quiet-best' : ''}`}>
                  {card ? <DealtCard key={`${view.handNumber}-${card}`} card={card} deckStyle={view.deckStyle} fly={ready} delay={view.board.length === 3 ? k * 130 : 0} seed={20 + k} /> : null}
                </span>
              );
            })}
          </div>
          {me && me.streetBet > 0 && (
            <span className="poker-quiet-bet poker-quiet-mybet">
              <ChipStack amount={me.streetBet} /> {me.streetBet}
            </span>
          )}
        </div>
      </div>

      <div className="poker-quiet-rail">
        <div className="poker-quiet-mine" data-seat={hero}>
          {me && me.inHand && (
            <div className="poker-quiet-mycards" aria-label="Deine Handkarten">
              {[0, 1].map((k) => {
                const card = me.holeCards[k] ?? null;
                return (
                  <span key={k} className={`poker-quiet-mycard ${card && bestCards.has(card) ? 'poker-quiet-best' : ''}`}>
                    <DealtCard key={`${view.handNumber}-${k}`} card={card} deckStyle={view.deckStyle} fly={ready} delay={k * seatCount * 110} seed={k} />
                  </span>
                );
              })}
            </div>
          )}
          <div className="poker-quiet-me">
            {me && me.chips > 0 && <ChipStack amount={me.chips} />}
            <span>
              {seatNames[hero] ?? 'Du'} · {me?.chips ?? 0} Chips
              {me && view.button === hero ? ' · D' : ''}
              {me && view.smallBlindSeat === hero ? ' · SB' : ''}
              {me && view.bigBlindSeat === hero ? ' · BB' : ''}
            </span>
            {view.aid === 'name' && best && <b>{describeValue(best.value)}</b>}
            {hint && isMyTurn && <span className="poker-quiet-hint">💡 {hint.type === 'fold' ? 'Passen' : hint.type === 'check' ? 'Schieben' : hint.type === 'call' ? 'Mitgehen' : hint.type === 'allIn' ? 'All-in' : hint.type === 'bet' ? `Setzen ${hint.amount}` : hint.type === 'raise' ? `Erhöhen auf ${hint.to}` : ''}</span>}
          </div>
        </div>

        <div className="poker-quiet-actions">
          {isMyTurn && me ? (
            raising && sliderNeeded ? (
              <>
                <div className="poker-quiet-slider">
                  {[
                    { label: '½ Pot', val: view.currentBet + toCall + Math.round((pot + toCall) * 0.5) },
                    { label: 'Pot', val: view.currentBet + toCall + (pot + toCall) },
                    { label: 'All-in', val: bounds.maxTo },
                  ].map((p) => (
                    <button key={p.label} type="button" className="poker-quiet-chip bub-game-button" onClick={() => setAmount(clampAmount(p.val))}>
                      {p.label}
                    </button>
                  ))}
                  <button type="button" className="poker-quiet-chip bub-game-button" aria-label="Weniger" onClick={() => setAmount((v) => clampAmount(v - step))}>
                    −
                  </button>
                  <input
                    type="range"
                    className="poker-quiet-range"
                    min={bounds.minTo}
                    max={bounds.maxTo}
                    step={Math.max(1, view.smallBlind)}
                    value={amount}
                    aria-label="Betrag"
                    aria-valuetext={`${amount} Chips`}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    onWheel={(e: WheelEvent<HTMLInputElement>) => setAmount((v) => clampAmount(v + (e.deltaY < 0 ? step : -step)))}
                  />
                  <button type="button" className="poker-quiet-chip bub-game-button" aria-label="Mehr" onClick={() => setAmount((v) => clampAmount(v + step))}>
                    +
                  </button>
                  <span className="poker-quiet-amount">{amount}</span>
                </div>
                <button type="button" className="poker-quiet-btn poker-quiet-fold bub-game-button" onClick={() => setRaising(false)}>
                  Zurück
                </button>
                <button type="button" className="poker-quiet-btn poker-quiet-raise bub-game-button bub-game-primary" data-bub-autofocus="quiet-raise" onClick={() => submitRaise(amount)}>
                  {amount >= bounds.maxByStack ? 'All-in' : `${raiseLabel} ${view.currentBet === 0 ? '' : 'auf '}${amount}`}
                </button>
              </>
            ) : (
              <>
                {toCall > 0 && (
                  <button type="button" className="poker-quiet-btn poker-quiet-fold bub-game-button bub-game-danger" onClick={() => onMove({ type: 'fold' })}>
                    Passen
                  </button>
                )}
                <button type="button" className="poker-quiet-btn poker-quiet-call bub-game-button" data-bub-autofocus="quiet-call" onClick={() => onMove(callMove)}>
                  {callLabel}
                </button>
                {bounds.canRaise && bounds.minTo < bounds.maxByStack && (
                  <button type="button" className="poker-quiet-btn poker-quiet-raise bub-game-button bub-game-primary" onClick={() => (sliderNeeded ? setRaising(true) : submitRaise(bounds.minTo))}>
                    {sliderNeeded ? `${raiseLabel} …` : `${raiseLabel} ${bounds.minTo}`}
                  </button>
                )}
              </>
            )
          ) : (
            <span className="poker-quiet-wait">{turnName && !table.dealPending ? `${turnName} überlegt …` : ' '}</span>
          )}
        </div>
      </div>

      {table.dealPending && (
        <button type="button" className="poker-quiet-deal" data-bub-autofocus="quiet-deal" onClick={() => table.deal()}>
          {winnersText && <span className="poker-quiet-deal-result">Hand {last?.handNumber}: {winnersText}</span>}
          <span className="poker-quiet-deal-cta">Tippen zum Geben</span>
        </button>
      )}

      {panel && (
        <div className="poker-quiet-panel bub-game-panel" role="dialog" aria-label={panel === 'menu' ? 'Einstellungen am Tisch' : 'Rangfolge der Hände'}>
          <div className="poker-quiet-panel-head">
            <b>{panel === 'menu' ? 'Einstellungen am Tisch' : 'Rangfolge der Hände'}</b>
            <button type="button" className="poker-quiet-icon bub-game-button bub-game-icon" aria-label="Schließen" onClick={() => setPanel(null)}>
              ✕
            </button>
          </div>
          {panel === 'hands' ? (
            <ol className="poker-quiet-ranks">
              {HAND_RANKINGS.map((h) => (
                <li key={h.name}>
                  <b>{h.name}</b> <span>{h.desc}</span>
                </li>
              ))}
            </ol>
          ) : (
            <>
              <div className="poker-quiet-row">
                <span>Figuren reden</span>
                <span className="poker-quiet-seg">
                  {CHATTER_CHOICES.map(([value, label]) => (
                    <button key={value} type="button" className="bub-game-button" aria-pressed={table.settings.chatter === value} onClick={() => table.setSettings({ chatter: value })}>
                      {label}
                    </button>
                  ))}
                </span>
              </div>
              <div className="poker-quiet-row">
                <span>Stimmen</span>
                <span className="poker-quiet-seg">
                  {([true, false] as const).map((on) => (
                    <button key={String(on)} type="button" className="bub-game-button" aria-pressed={table.settings.voices === on} onClick={() => table.setSettings({ voices: on })}>
                      {on ? 'an' : 'aus'}
                    </button>
                  ))}
                </span>
              </div>
              <QuietExtras table={table} rowClass="poker-quiet-row" segClass="poker-quiet-seg" noteClass="poker-quiet-note" />
              <div className="poker-quiet-row">
                <span>Automatisch weiter</span>
                <span className="poker-quiet-seg">
                  {([true, false] as const).map((on) => (
                    <button key={String(on)} type="button" className="bub-game-button" aria-pressed={table.settings.autoDeal === on} onClick={() => table.setSettings({ autoDeal: on })}>
                      {on ? 'an' : 'aus'}
                    </button>
                  ))}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
