import { useEffect, useRef, useState } from 'react';
import type { SeatId } from '@brett-und-blatt/engine';
import { arrangeLabel, HandSortBar, RoundSummary, ScoreSheet, useHandOrder, useMovedFocus, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { COLOR_SYMBOLS, cardName, colorOf, compareByColor, compareByValue, isJoker, isSkip, valueOf } from '../cards';
import { describeMove, meldLabel } from '../describe';
import { checkStage, hitEnds, requirementLabel, stageLabel, type HitEnd, type Meld } from '../melds';
import { currentStage, type TenStagesMove, type TenStagesView } from '../rules';
import './styles.css';
import { tenStagesBreakdown } from '../breakdown';

// ── Karte ────────────────────────────────────────────────────────────────────

function CardFace({ id, small }: { id: number; small?: boolean }) {
  if (isJoker(id)) {
    return (
      <span className={`zst-card zst-joker${small ? ' zst-card-small' : ''}`} aria-hidden="true">
        <span className="zst-card-corner">J</span>
        <span className="zst-card-main">🪜</span>
      </span>
    );
  }
  if (isSkip(id)) {
    return (
      <span className={`zst-card zst-skip${small ? ' zst-card-small' : ''}`} aria-hidden="true">
        <span className="zst-card-corner">⏸</span>
        <span className="zst-card-main">⏸</span>
      </span>
    );
  }
  const color = colorOf(id);
  return (
    <span className={`zst-card zst-c${color}${small ? ' zst-card-small' : ''}`} aria-hidden="true">
      <span className="zst-card-corner">
        {valueOf(id)}
        <span className="zst-card-sym">{COLOR_SYMBOLS[color]}</span>
      </span>
      <span className="zst-card-main">{valueOf(id)}</span>
    </span>
  );
}

function CardBack({ small }: { small?: boolean }) {
  return <span className={`zst-card zst-back${small ? ' zst-card-small' : ''}`} aria-hidden="true" />;
}

function name(names: string[], seat: SeatId): string {
  return names[seat] ?? `Platz ${seat + 1}`;
}

/** Sortierungen der Hand; die erste gilt ohne eigene Wahl. */
const SORT_MODES = ['number', 'color'] as const;
const sortCards = (cards: readonly number[], mode: (typeof SORT_MODES)[number]) => [...cards].sort(mode === 'number' ? compareByValue : compareByColor);

// ── Spielfeld ────────────────────────────────────────────────────────────────

export function TenStagesBoard({ view, legalMoves, onMove, viewer, activeSeat, seatNames, hint, display, handOnly }: BoardProps<TenStagesView, TenStagesMove>) {
  const lastMe = useRef<SeatId>(0);
  if (typeof viewer === 'number') lastMe.current = viewer;
  const me = display ? view.turn : lastMe.current;
  const mine = view.players[me]!;
  const hand = mine.hand ?? [];
  const myTurn = activeSeat === me && legalMoves.length > 0 && view.phase === 'play';

  const [selected, setSelected] = useState<number | null>(null);
  const handOrder = useHandOrder<number, (typeof SORT_MODES)[number]>({
    storageKey: 'brett-und-blatt:ten-stages-sortierung',
    hand,
    seat: typeof viewer === 'number' ? viewer : null,
    modes: SORT_MODES,
    sortBy: sortCards,
    round: view.hand,
  });
  const handRef = useRef<HTMLDivElement>(null);
  useMovedFocus(handOrder.moved, handRef);
  const [groups, setGroups] = useState<number[][]>([]);
  const [activeGroup, setActiveGroup] = useState(0);
  const [skipFor, setSkipFor] = useState<number | null>(null);

  const stage = currentStage(view, mine);
  const reqs = stage !== null ? view.ladder[stage]! : [];

  // Neue Hand oder neuer Zug: Auswahl und Bauplatz aufräumen.
  useEffect(() => {
    setSelected(null);
    setSkipFor(null);
  }, [view.turn, view.step, view.hand]);
  useEffect(() => {
    setGroups(reqs.map(() => []));
    setActiveGroup(0);
  }, [view.hand, stage, mine.laid]);

  const inGroups = new Set(groups.flat());
  // Karten, die nicht mehr in der Hand sind, fallen aus dem Bauplatz.
  const cleanGroups = groups.map((g) => g.filter((id) => hand.includes(id)));
  const looseHand = handOrder.hand.filter((id) => !inGroups.has(id));

  const can = (pred: (m: TenStagesMove) => boolean) => legalMoves.some(pred);
  const drawMove = (from: 'deck' | 'discard' | 'saved') => can((m) => m.type === 'draw' && m.from === from);
  const playStep = myTurn && view.step === 'play';
  const layReady = playStep && !mine.laid && reqs.length > 0 && cleanGroups.length === reqs.length && checkStage(reqs, cleanGroups) !== null;
  const suggestedLay = legalMoves.find((m): m is Extract<TenStagesMove, { type: 'lay' }> => m.type === 'lay');

  // Was mit der gewählten Karte geht.
  const hitTargets: { meld: Meld; ends: (HitEnd | null)[] }[] =
    selected !== null && playStep && mine.laid ? view.melds.map((meld) => ({ meld, ends: hitEnds(meld, selected) })).filter((t) => t.ends.length > 0) : [];
  const skipTargets = selected !== null && isSkip(selected) ? legalMoves.flatMap((m) => (m.type === 'discard' && m.target !== undefined ? [m.target] : [])) : [];
  const canSave = selected !== null && playStep && can((m) => m.type === 'save') && !isSkip(selected);

  function tapHandCard(id: number) {
    if (handOrder.arranging) return handOrder.tap(id);
    if (!playStep) return;
    if (!mine.laid && selected === id && reqs.length) {
      // Zweiter Tipp: in die aktive Gruppe legen.
      putIntoGroup(activeGroup, id);
      return;
    }
    setSelected(selected === id ? null : id);
    setSkipFor(null);
  }

  function putIntoGroup(index: number, id: number | null = selected) {
    if (id === null) return;
    setGroups((gs) => gs.map((g, i) => (i === index ? [...g.filter((c) => c !== id), id] : g.filter((c) => c !== id))));
    setSelected(null);
  }

  function takeOut(id: number) {
    setGroups((gs) => gs.map((g) => g.filter((c) => c !== id)));
  }

  function suggest() {
    if (suggestedLay) setGroups(suggestedLay.groups.map((g) => [...g]));
  }

  function discard() {
    if (selected === null) return;
    if (isSkip(selected) && skipTargets.length > 0) {
      setSkipFor(selected);
      return;
    }
    onMove({ type: 'discard', card: selected });
  }

  function hit(meld: Meld, end: HitEnd | null) {
    if (selected === null) return;
    onMove(end ? { type: 'hit', meld: meld.id, card: selected, end } : { type: 'hit', meld: meld.id, card: selected });
    setSelected(null);
  }

  const hintCard = hint && 'card' in hint ? hint.card : null;
  const hintKey = (m: TenStagesMove | null) => (m ? JSON.stringify(m) : '');

  // Statuszeile
  let status = '';
  if (view.phase === 'play') {
    if (!myTurn) status = `${name(seatNames, view.turn)} ist dran …`;
    else if (view.step === 'choose') status = 'Wähle die Stufe für diese Hand.';
    else if (view.step === 'draw') status = 'Ziehe vom Stapel oder nimm die Ablagekarte.';
    else if (skipFor !== null) status = 'Wen soll das Aussetzen treffen?';
    else if (!mine.laid) status = selected !== null ? 'Tippe die Karte noch einmal oder auf eine Gruppe, um sie einzusortieren – oder wirf sie ab.' : 'Sortiere deine Stufe in die Gruppen oder wirf eine Karte ab.';
    else if (selected === null) status = 'Wähle eine Karte zum Anlegen oder Abwerfen.';
    else status = hitTargets.length ? 'Lege die Karte an eine leuchtende Auslage an oder wirf sie ab.' : 'Diese Karte passt an keine Auslage – wirf sie ab oder wähle eine andere.';
  } else if (view.phase === 'gameEnd') status = 'Die Partie ist zu Ende.';

  const others = view.players.map((_, s) => s).filter((s) => s !== me);
  const ordered = [...others.filter((s) => s > me), ...others.filter((s) => s < me)];
  const meldsByOwner = view.players.map((_, s) => view.melds.filter((m) => m.owner === s));

  const seatBadge = (s: SeatId) => {
    const p = view.players[s]!;
    const st = currentStage(view, p);
    return (
      <div key={s} className={`zst-seat${view.turn === s && view.phase === 'play' ? ' zst-seat-active' : ''}`}>
        <div className="zst-seat-name">
          {name(seatNames, s)}
          {p.skip && <span title="setzt aus"> ⏸</span>}
          {p.hasSaved && <span title="Karte auf dem Merkplatz"> 📌</span>}
        </div>
        <Ladder total={view.ladder.length} cleared={p.cleared} current={st} />
        <div className="zst-seat-detail">
          {s === me ? `${p.handCount} Karten` : `🂠 ${p.handCount}`} · {p.score} P.{p.laid ? ' · ✓ ausgelegt' : ''}
        </div>
      </div>
    );
  };

  return (
    <div className="zst-table" data-hand={handOnly ? '' : undefined}>
      {!handOnly && <div className="zst-others">{ordered.map(seatBadge)}</div>}

      {!handOnly && (
        <div className="zst-melds" aria-label="Auslagen">
          {view.melds.length === 0 && <p className="zst-empty">Noch keine Auslagen.</p>}
          {meldsByOwner.map((list, owner) =>
            list.length === 0 ? null : (
              <div key={owner} className="zst-meld-owner">
                <span className="zst-meld-owner-name">{owner === me ? 'Du' : name(seatNames, owner)}</span>
                <div className="zst-meld-list">
                  {list.map((meld) => {
                    const target = hitTargets.find((t) => t.meld.id === meld.id);
                    const hinted = hint?.type === 'hit' && hint.meld === meld.id;
                    return (
                      <div key={meld.id} className={`zst-meld${target ? ' zst-meld-target' : ''}${hinted ? ' zst-hint' : ''}`}>
                        {target && target.ends.includes('low') && target.ends.length > 1 && (
                          <button type="button" className="zst-end bub-game-button" aria-label={`${cardName(selected!)} unten an ${meldLabel(meld)} anlegen`} onClick={() => hit(meld, 'low')}>
                            ◀
                          </button>
                        )}
                        <button
                          type="button"
                          className="zst-meld-cards"
                          disabled={!target}
                          aria-label={target ? `${cardName(selected!)} an ${meldLabel(meld)} anlegen` : meldLabel(meld)}
                          onClick={target ? () => hit(meld, target.ends.length > 1 ? 'high' : target.ends[0]!) : undefined}
                        >
                          {meld.cards.map((id, i) => (
                            <CardFace key={`${id}-${i}`} id={id} small />
                          ))}
                        </button>
                        {target && target.ends.length > 1 && (
                          <button type="button" className="zst-end bub-game-button" aria-label={`${cardName(selected!)} oben an ${meldLabel(meld)} anlegen`} onClick={() => hit(meld, 'high')}>
                            ▶
                          </button>
                        )}
                        <span className="zst-meld-label">{meldLabel(meld)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ),
          )}
        </div>
      )}

      <div className="zst-center">
        <button
          type="button"
          className={`zst-pile${drawMove('deck') && myTurn ? ' zst-tap' : ''}${hint?.type === 'draw' && hint.from === 'deck' ? ' zst-hint' : ''}`}
          disabled={!(myTurn && drawMove('deck'))}
          aria-label={`Nachziehstapel, ${view.deckCount} Karten${myTurn && drawMove('deck') ? ': ziehen' : ''}`}
          onClick={() => onMove({ type: 'draw', from: 'deck' })}
        >
          <CardBack />
          <span className="zst-pile-label">Stapel {view.deckCount}</span>
        </button>
        <button
          type="button"
          className={`zst-pile${drawMove('discard') && myTurn ? ' zst-tap' : ''}${hint?.type === 'draw' && hint.from === 'discard' ? ' zst-hint' : ''}`}
          disabled={!(myTurn && drawMove('discard'))}
          aria-label={view.discardTop !== null ? `Ablage: ${cardName(view.discardTop)}${myTurn && drawMove('discard') ? ' – nehmen' : ''}` : 'Ablage leer'}
          onClick={() => onMove({ type: 'draw', from: 'discard' })}
        >
          {view.discardTop !== null ? <CardFace id={view.discardTop} /> : <span className="zst-card zst-slot" />}
          <span className="zst-pile-label">Ablage</span>
        </button>
        {mine.saved !== null && (
          <button
            type="button"
            className={`zst-pile${drawMove('saved') && myTurn ? ' zst-tap' : ''}`}
            disabled={!(myTurn && drawMove('saved'))}
            aria-label={`Merkplatz: ${cardName(mine.saved)}${myTurn && drawMove('saved') ? ' – zurückholen' : ''}`}
            onClick={() => onMove({ type: 'draw', from: 'saved' })}
          >
            <CardFace id={mine.saved} />
            <span className="zst-pile-label">📌 Merkplatz</span>
          </button>
        )}
      </div>

      <div className="zst-status" aria-live="polite">
        {status}
      </div>

      {view.phase === 'play' && myTurn && view.step === 'choose' && (
        <div className="zst-choose">
          {legalMoves.map((m) =>
            m.type === 'choose' ? (
              <button key={m.stage} type="button" className={`zst-choice bub-game-button${hintKey(hint) === hintKey(m) ? ' zst-hint' : ''}`} onClick={() => onMove(m)}>
                <strong>Stufe {m.stage + 1}</strong> {stageLabel(view.ladder[m.stage]!)}
              </button>
            ) : null,
          )}
        </div>
      )}

      {!display && view.phase !== 'gameEnd' && (
        <div className={`zst-mine${view.turn === me && view.phase === 'play' ? ' zst-seat-active' : ''}`}>
          <div className="zst-mine-head">
            <span className="zst-seat-name">
              {name(seatNames, me)}
              {mine.skip && ' ⏸'}
            </span>
            <Ladder total={view.ladder.length} cleared={mine.cleared} current={stage} />
            <span className="zst-stage-text">
              {stage === null ? (view.options.order === 'choose' ? 'Stufe noch nicht gewählt' : 'Alle Stufen geschafft') : `Stufe ${stage + 1}: ${stageLabel(reqs)}`}
              {mine.laid && ' ✓'}
            </span>
          </div>

          {!mine.laid && reqs.length > 0 && view.phase === 'play' && (
            <div className="zst-build" aria-label="Bauplatz für die Stufe">
              {reqs.map((req, i) => {
                const g = cleanGroups[i] ?? [];
                const done = checkStage([req], [g]) !== null;
                return (
                  <div key={i} className={`zst-group${i === activeGroup ? ' zst-group-active' : ''}${done ? ' zst-group-done' : ''}`}>
                    <button
                      type="button"
                      className="zst-group-head bub-game-button"
                      disabled={!playStep}
                      aria-label={selected !== null ? `${cardName(selected)} in ${requirementLabel(req)} legen` : `${requirementLabel(req)} als Ziel wählen`}
                      onClick={() => (selected !== null ? putIntoGroup(i) : setActiveGroup(i))}
                    >
                      {requirementLabel(req)} {done ? '✓' : `${g.length}/${req.size}`}
                    </button>
                    <div className="zst-group-cards">
                      {g.map((id) => (
                        <button key={id} type="button" className="zst-hand-card" disabled={!playStep} aria-label={`${cardName(id)} zurück auf die Hand`} onClick={() => takeOut(id)}>
                          <CardFace id={id} small />
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
              {playStep && (
                <div className="zst-build-actions">
                  {suggestedLay && (
                    <button type="button" className="bub-game-button zst-button" onClick={suggest}>
                      💡 Vorschlag
                    </button>
                  )}
                  <button type="button" className="bub-game-button zst-button" disabled={inGroups.size === 0} onClick={() => setGroups(reqs.map(() => []))}>
                    Leeren
                  </button>
                  <button
                    type="button"
                    className={`bub-game-button bub-game-button-primary zst-button${hint?.type === 'lay' ? ' zst-hint' : ''}`}
                    disabled={!layReady}
                    onClick={() => onMove({ type: 'lay', groups: cleanGroups })}
                  >
                    Auslegen
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="zst-hand-bar">
            <span className="zst-hand-title">Deine Hand</span>
            <HandSortBar
              sort={handOrder.sort}
              modes={handOrder.modes}
              draggable={false}
              onChoose={handOrder.choose}
              arrange={{ active: handOrder.arranging, picked: handOrder.picked !== null, onToggle: handOrder.toggleArranging }}
            />
          </div>
          <div ref={handRef} className="zst-hand" aria-label="Deine Handkarten">
            {looseHand.map((id) => (
              <button
                key={id}
                type="button"
                data-hand-id={id}
                className={`zst-hand-card${(handOrder.arranging ? handOrder.picked === String(id) : selected === id) ? ' zst-selected' : ''}${hintCard === id ? ' zst-hint' : ''}`}
                disabled={!playStep && !handOrder.arranging}
                aria-pressed={handOrder.arranging ? handOrder.picked === String(id) : selected === id}
                aria-label={arrangeLabel(handOrder, id, cardName(id)) ?? cardName(id)}
                onClick={() => tapHandCard(id)}
              >
                <CardFace id={id} />
              </button>
            ))}
          </div>

          {playStep && selected !== null && !handOrder.arranging && (
            <div className="zst-actions">
              {skipFor !== null ? (
                <>
                  {skipTargets.map((target) => (
                    <button key={target} type="button" className="bub-game-button bub-game-button-danger zst-button" onClick={() => onMove({ type: 'discard', card: skipFor, target })}>
                      ⏸ {name(seatNames, target)}
                    </button>
                  ))}
                  <button type="button" className="bub-game-button zst-button" onClick={() => setSkipFor(null)}>
                    Zurück
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className={`bub-game-button bub-game-button-primary zst-button${hint?.type === 'discard' && hint.card === selected ? ' zst-hint' : ''}`} onClick={discard}>
                    {cardName(selected)} abwerfen
                  </button>
                  {!mine.laid && reqs.length > 0 && (
                    <button type="button" className="bub-game-button zst-button" onClick={() => putIntoGroup(activeGroup)}>
                      In {requirementLabel(reqs[activeGroup]!)}
                    </button>
                  )}
                  {canSave && (
                    <button type="button" className="bub-game-button zst-button" onClick={() => onMove({ type: 'save', card: selected })}>
                      📌 Merken
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {(view.phase === 'handEnd' || view.phase === 'gameEnd') && view.lastHand && (
        <RoundSummary
          title={view.phase === 'gameEnd' ? 'Partie zu Ende' : `Hand ${view.lastHand.hand} beendet`}
          subtitle={view.lastHand.out !== null ? `${name(seatNames, view.lastHand.out)} ist alle Karten los.` : 'Der Stapel ist leer – niemand ist rausgekommen.'}
          sortDirection="asc"
          roundDetail={view.lastHand.rest ? <ScoreSheet sections={tenStagesBreakdown(view.lastHand, (seat) => name(seatNames, seat))} /> : null}
          players={view.players.map((p, seat) => {
            const change = view.lastHand!.points[seat]!;
            const st = view.lastHand!.stage[seat];
            return {
              seat,
              name: name(seatNames, seat),
              badge: view.lastHand!.out === seat ? '🪜' : undefined,
              previousScore: p.score - change,
              roundChange: change,
              currentScore: p.score,
              detail: `${view.lastHand!.advanced[seat] ? `Stufe ${st !== null ? st + 1 : '?'} geschafft` : 'Stufe nicht geschafft'} · ${p.cleared.length}/${view.ladder.length} Stufen`,
              isMe: seat === me,
            };
          })}
          actions={
            view.phase === 'gameEnd' ? undefined : legalMoves.some((m) => m.type === 'ready') ? (
              <button type="button" className="bub-round-summary-btn" onClick={() => onMove({ type: 'ready' })}>
                Nächste Hand
              </button>
            ) : (
              <p className="bub-round-summary-note">Warte auf die anderen …</p>
            )
          }
        />
      )}

      {view.phase === 'play' && legalMoves.length > 0 && <span className="zst-sr">{legalMoves.length === 1 ? describeMove(view, legalMoves[0]!) : ''}</span>}
    </div>
  );
}

/** Kleine Leiter: geschaffte Stufen gefüllt, die laufende umrandet. */
function Ladder({ total, cleared, current }: { total: number; cleared: number[]; current: number | null }) {
  return (
    <span className="zst-ladder" role="img" aria-label={`${cleared.length} von ${total} Stufen geschafft${current !== null ? `, spielt Stufe ${current + 1}` : ''}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`zst-rung${cleared.includes(i) ? ' zst-rung-done' : ''}${current === i ? ' zst-rung-now' : ''}`} />
      ))}
    </span>
  );
}

export const gameUi: GameUi<TenStagesView, TenStagesMove> = {
  Board: TenStagesBoard,
  handView: true,
  SeatSymbol: ({ className }) => <span className={className}>🪜</span>,
  seatLabel: (seat) => `Platz ${Number(seat) + 1}`,
  seatDetail: (view, seat) => {
    const p = view.players[seat];
    if (!p) return null;
    return `Stufe ${Math.min(p.cleared.length + 1, view.ladder.length)}/${view.ladder.length} · ${p.handCount} Karten${p.laid ? ' · ✓' : ''}`;
  },
  seatScore: (view, seat) => view.players[seat]?.score ?? 0,
  sounds: {
    drew: 'karte-ziehen',
    discarded: 'karte-legen',
    saved: 'karte-legen',
    hit: 'karte-legen',
    laid: 'paar',
    skipped: 'ansage',
    handEnd: 'ansage',
    handStarted: 'karten-austeilen',
    reshuffled: 'mischen',
  },
};

