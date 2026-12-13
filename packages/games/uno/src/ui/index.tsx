import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PaintedIcon, SeatRing, seatRingPosition, CardFan, dragTilt, useCallDeadline, useElementSize, usePointerDrag, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { cardsLeftAfter, getActiveFace, targetKind, targetSeats } from '../rules';
import { DARK_COLORS, LIGHT_COLORS, type UnoCard, type UnoColor, type UnoMove, type UnoState } from '../types';
import './styles.css';
import { describeMove } from '../describe';
import { UnoCardView } from './UnoCard';
import { LauncherDevice } from './Launcher';
import { WheelMini } from './Wheel';
import { withSpectacle } from './Spectacle';
import { unoCardDescription } from '../cardDescription';
import { applyManualOrder, moveBefore, sortHand, type HandSort } from '../handOrder';

interface FlyingCard {
  id: string;
  card?: UnoCard;
  isBack?: boolean;
  side: 'light' | 'dark';
  startX: number;
  startY: number;
  startWidth: number;
  startHeight: number;
  endX: number;
  endY: number;
  endWidth: number;
  endHeight: number;
  startRot: number;
  endRot: number;
  startScale: number;
  endScale: number;
  durationMs: number;
  delayMs?: number;
}

const SORT_KEY = 'brett-und-blatt:uno-sortierung';
const SORT_LABELS: Record<HandSort, string> = { color: 'Farbe', number: 'Zahl', manual: 'Eigene' };

function readSort(): HandSort {
  try {
    const raw = window.localStorage.getItem(SORT_KEY);
    return raw === 'number' || raw === 'manual' ? raw : 'color';
  } catch {
    return 'color';
  }
}

/** Handkarten: auf schmalen Bildschirmen 64 px, sonst 80 px breit (wie die Kartengröße „md“). */
const handCardWidth = (containerWidth: number) => (containerWidth >= 600 ? 80 : 64);
/** Wenig Höhe (Handy im Querformat, kleine Bildschirme, viele Spieler): kleinere Karten, Mitspieler in einer Zeile. */
const TIGHT_TABLE_HEIGHT = 480;
const CROWDED_TABLE_HEIGHT = 720;
const TIGHT_HAND_CARD_WIDTH = 48;
/** So viel jeder Handkarte bleibt mindestens sichtbar: die Ecke mit Zahl oder Symbol. */
const HAND_MIN_STEP = 26;
/** Mehr Rückseiten zeichnet der Fächer am Mitspieler nicht; die Zahl daneben nennt den Rest. */
const OPPONENT_FAN_MAX = 20;
/** Handkarten in der Hand-Ansicht (#100): Es gibt nur die Hand, also dürfen sie groß sein. */
const HAND_VIEW_CARD_WIDTH = 96;

function cardTilt(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return (Math.abs(hash) % 9) - 4; // -4° bis +4°
}

/** Kleiner verdeckter Fächer am Mitspieler: zeigt auf einen Blick, wie viele Karten er hält. */
function OpponentHand({ count, side }: { count: number; side: 'light' | 'dark' }) {
  if (count === 0) return null;
  const shown = Math.min(count, OPPONENT_FAN_MAX);
  return (
    <div className="uno-mini-hand" aria-hidden="true">
      <CardFan
        count={shown}
        label=""
        cardWidth={14}
        arc={shown > 1 ? Math.min(40, shown * 5) : 0}
        renderCard={() => <div className={`uno-mini-back ${side === 'dark' ? 'uno-mini-back-dark' : ''}`} />}
      />
    </div>
  );
}

export const UnoBoard: React.FC<BoardProps<UnoState, UnoMove>> = ({
  view: state,
  legalMoves: moves,
  onMove,
  events,
  activeSeat,
  viewer,
  seatNames,
  table,
  handOnly,
}) => {
  const [selectedWildCard, setSelectedWildCard] = useState<UnoCard | null>(null);
  /** Karte, für die noch ein Zielspieler fehlt (7er- oder Joker-Handtausch, gezielter Joker Zieh 2), ggf. mit Wunschfarbe. */
  const [targetPick, setTargetPick] = useState<{ card: UnoCard; chosenColor?: UnoColor } | null>(null);
  // Doppelzug: Frage „eine oder beide?“ und die gewählte zweite Karte für Farb- und Tauschwahl.
  const [doubleOffer, setDoubleOffer] = useState<{ card: UnoCard; also: string } | null>(null);
  const [pendingAlso, setPendingAlso] = useState<string | null>(null);
  const [callUnoToggled, setCallUnoToggled] = useState<boolean>(false);
  const [flyingCards, setFlyingCards] = useState<FlyingCard[]>([]);
  const [discardLanding, setDiscardLanding] = useState<boolean>(false);

  const tableRef = useRef<HTMLDivElement | null>(null);
  const [measureTable, { height: tableHeight }] = useElementSize<HTMLDivElement>();
  const bindTable = useCallback(
    (node: HTMLDivElement | null) => {
      tableRef.current = node;
      return measureTable(node);
    },
    [measureTable],
  );
  const tight = !table && tableHeight > 0 && tableHeight < (state.hands.length > 5 ? CROWDED_TABLE_HEIGHT : TIGHT_TABLE_HEIGHT);
  // Viele Mitspieler (oder 4 bei wenig Höhe) brauchen sonst mehrere Reihen, darum dort als Ring.
  const miniRing = !table && !handOnly && (state.hands.length >= 5 || (tight && state.hands.length >= 4));
  // Tischmitte schrumpft, wenn der Ring klein ist, damit sie nicht über die Mitspieler ragt (#377).
  const [ringRef, ringSize] = useElementSize<HTMLDivElement>();
  const ringScale = ringSize.width > 0 && ringSize.height > 0 ? Math.max(0.4, Math.min(1, (ringSize.width * 0.84 - 132) / 200, (ringSize.height * 0.82 - 60) / 170)) : 1;
  const discardRef = useRef<HTMLDivElement | null>(null);
  const deckRef = useRef<HTMLDivElement | null>(null);
  const handRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());
  const seatRefs = useRef<Map<number, HTMLElement>>(new Map());
  const lastCardRectsRef = useRef<Map<string, { x: number; y: number; width: number; height: number }>>(new Map());
  const justDroppedCardIdRef = useRef<string | null>(null);
  const lastProcessedEventsRef = useRef<unknown[] | null>(null);
  const animTimeoutsRef = useRef<number[]>([]);

  const actor = typeof viewer === 'number' ? viewer : null;
  const isActor = activeSeat !== null && activeSeat === actor;
  const side = state.activeSide;
  const isDark = side === 'dark';
  const isAttack = state.options.variant === 'attack';
  const isSpin = state.options.variant === 'spin';

  // Karten auf der Hand des Spielers
  const dealtHand: UnoCard[] = actor !== null ? state.hands[actor] ?? [] : [];

  // Sortierung der eigenen Hand: nur Anzeige, der Spielstand bleibt unberührt.
  const [handSort, setHandSort] = useState<HandSort>(readSort);
  const [manualOrder, setManualOrder] = useState<string[]>([]);
  const myHand: UnoCard[] = useMemo(
    () => (handSort === 'manual' ? applyManualOrder(dealtHand, manualOrder) : sortHand(dealtHand, handSort, state.activeSide)),
    [dealtHand, handSort, manualOrder, state.activeSide],
  );
  const chooseSort = (mode: HandSort) => {
    // Beim Wechsel zu „Eigene“ bleibt die Hand zunächst, wie sie gerade aussieht.
    if (mode === 'manual' && handSort !== 'manual') setManualOrder(myHand.map((card) => card.id));
    setHandSort(mode);
    try {
      window.localStorage.setItem(SORT_KEY, mode);
    } catch {
      /* ohne Speicher gilt die Wahl nur für diese Sitzung */
    }
  };

  // Kann der Spieler eine bestimmte Karte legen?
  const playableCardIds = useMemo(() => {
    return new Set(
      moves
        .filter((m) => m.type === 'play' || m.type === 'jumpIn')
        .map((m) => (m as { cardId: string }).cardId),
    );
  }, [moves]);

  // Spielbare Karten nennen den Zug (#335); Wunschfarbe und Ziel folgen im Dialog.
  const describeCard = (cardId: string) => {
    const move = moves.find((m) => (m.type === 'play' || m.type === 'jumpIn') && m.cardId === cardId);
    return move?.type === 'jumpIn' ? describeMove(state, { type: 'jumpIn', cardId }) : describeMove(state, { type: 'play', cardId });
  };

  // Wer die vorletzte Karte gelegt hat, muss binnen 3 Sekunden „Eins!“ rufen – sonst 2 Strafkarten.
  const dueSeats = useMemo(
    () =>
      state.options.callUno === 'on' && state.winner === null
        ? state.hands.flatMap((hand, seat) =>
            hand.length === 1 && !state.eliminated[seat] && !state.unoProtection[seat] ? [seat] : [],
          )
        : [],
    [state.options.callUno, state.winner, state.hands, state.eliminated, state.unoProtection],
  );
  useCallDeadline(dueSeats, (seat) => {
    if (viewer === seat || (activeSeat !== null && activeSeat === viewer)) {
      onMove({ type: 'catchUno', target: seat });
    }
  });

  // Kann der Spieler ziehen?
  const canDraw = moves.some((m) => m.type === 'draw');
  // Gezogen wird direkt am Stapel (#1050); muss man ziehen, leuchtet er auf.
  const mustDraw = canDraw && isActor && (state.pendingDraw > 0 || !moves.some((m) => m.type === 'play'));
  const drawLabel = isAttack
    ? state.pendingDraw > 0
      ? `${state.pendingDraw} × auf den Werfer drücken`
      : 'Auf den Werfer drücken'
    : state.pendingDraw > 0
      ? `${state.pendingDraw} Strafkarten ziehen`
      : 'Karte ziehen';
  const canSpin = moves.some((m) => m.type === 'spin');
  const canEndTurn = moves.some((m) => m.type === 'endTurn');
  const spinChoice = state.spinChoice && state.spinChoice.player === actor && moves.some((m) => m.type === 'spinColor' || m.type === 'spinTarget') ? state.spinChoice : null;
  // Kann der Spieler passen?
  const canPass = moves.some((m) => m.type === 'pass');

  const canCallUno = useMemo(
    () =>
      state.options.callUno === 'on' &&
      actor !== null &&
      myHand.length === 1 &&
      !(state.eliminated[actor]) &&
      !state.unoProtection[actor],
    [state.options.callUno, actor, myHand.length, state.eliminated, state.unoProtection],
  );

  // Oberste Karte auf dem Ablagestapel & natürlicher Drehwinkel
  const topDiscard = state.discard[state.discard.length - 1];
  const topTilt = topDiscard ? cardTilt(topDiscard.id) : 0;

  // Cleanup aller Animationstimer beim Unmount
  useEffect(() => {
    return () => {
      for (const t of animTimeoutsRef.current) {
        window.clearTimeout(t);
      }
    };
  }, []);

  // Positionen der aktuellen Handkarten kontinuierlich festhalten
  useEffect(() => {
    if (!tableRef.current) return;
    const tableRect = tableRef.current.getBoundingClientRect();
    for (const [id, el] of cardRefs.current.entries()) {
      const r = el.getBoundingClientRect();
      lastCardRectsRef.current.set(id, {
        x: r.left - tableRect.left,
        y: r.top - tableRect.top,
        width: r.width,
        height: r.height,
      });
    }
  });

  // Klick auf eine Handkarte
  const handleCardClick = useCallback((card: UnoCard, decided = false, also: string | null = null) => {
    if (!isActor && state.options.jumpIn !== 'on') return;
    if (!playableCardIds.has(card.id)) return;

    // Gibt es einen Doppelzug mit einer identischen zweiten Karte, erst fragen.
    if (!decided) {
      const twin = moves.find((m) => (m.type === 'play' || m.type === 'jumpIn') && m.cardId === card.id && m.alsoCardId);
      if (twin && (twin.type === 'play' || twin.type === 'jumpIn') && twin.alsoCardId) {
        setDoubleOffer({ card, also: twin.alsoCardId });
        return;
      }
    }
    setPendingAlso(also);
    const alsoPart = also ? { alsoCardId: also } : {};

    const face = getActiveFace(card, side);

    // Farbwahl bei Joker erforderlich (nicht beim Farbroulette: dort wählt der Getroffene)
    if (face.color === 'wild' && face.type !== 'roulette') {
      setSelectedWildCard(card);
      return;
    }

    // 7er-Handtausch bei Option sevenZero
    if (targetKind(face, state.options)) {
      const otherSeats = targetSeats(state, actor);
      if (otherSeats.length === 1) {
        const willHaveOne = actor !== null && cardsLeftAfter(state, actor, card.id, also ?? undefined) === 1;
        onMove({
          type: 'play',
          cardId: card.id,
          targetPlayer: otherSeats[0],
          ...alsoPart,
          ...(willHaveOne ? { callUno: callUnoToggled } : {}),
        });
        setCallUnoToggled(false);
      } else if (otherSeats.length > 1) {
        setTargetPick({ card });
      }
      return;
    }

    // Reguläres Legen oder Jump-In
    const moveType = isActor ? 'play' : 'jumpIn';
    const willHaveOne = actor !== null && cardsLeftAfter(state, actor, card.id, also ?? undefined) === 1;
    onMove({
      type: moveType,
      cardId: card.id,
      ...alsoPart,
      ...(willHaveOne ? { callUno: callUnoToggled } : {}),
    });
    setCallUnoToggled(false);
  }, [isActor, state.options, playableCardIds, moves, side, actor, state.hands, state.eliminated, myHand.length, onMove, callUnoToggled]);

  // Pointer Drag & Drop Hook für Handkarten
  const { dragState, bindDrag } = usePointerDrag<UnoCard>({
    threshold: 8,
    targetAttribute: 'data-drop-target',
    disabled: handSort !== 'manual' && !isActor && state.options.jumpIn !== 'on',
    onDrop: (card, targetId) => {
      // Eigene Reihenfolge: Karte vor die Karte ziehen, auf der sie losgelassen wird (oder ans Ende).
      if (handSort === 'manual' && targetId?.startsWith('hand:')) {
        const before = targetId.slice(5);
        setManualOrder(moveBefore(myHand.map((c) => c.id), card.id, before === card.id ? null : before));
        return true;
      }
      if (targetId === 'discard' && !playableCardIds.has(card.id)) return false;
      if (targetId === 'discard') {
        justDroppedCardIdRef.current = card.id;
        handleCardClick(card);
        return true;
      }
      return false;
    },
    onClick: (card) => {
      handleCardClick(card);
    },
  });

  // Ereignisse (Legen, Ziehen) animieren
  useEffect(() => {
    if (!events || events.length === 0 || events === lastProcessedEventsRef.current) return;
    lastProcessedEventsRef.current = events;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // In der Hand-Ansicht gibt es weder Ablage noch Stapel, zu denen etwas fliegen könnte.
    if (prefersReducedMotion || handOnly) return;

    const tableRect = tableRef.current?.getBoundingClientRect();
    if (!tableRect) return;

    // Ablage und Stapel messen wir an der Karte selbst, nicht an ihrem Rahmen: Der trägt unter der Karte noch die Farbmarke
    // bzw. die Zahl der Karten, und die Flugkarte landete sonst zu hoch und zu groß. Größe ohne Drehung, Mitte aus dem Bild.
    const cardRectOf = (el: Element | null | undefined) => {
      if (!(el instanceof HTMLElement)) return undefined;
      const r = el.getBoundingClientRect();
      const width = el.offsetWidth || r.width;
      const height = el.offsetHeight || r.height;
      return { left: r.left + r.width / 2 - width / 2, top: r.top + r.height / 2 - height / 2, width, height };
    };
    const discardRect = cardRectOf(discardRef.current?.firstElementChild?.firstElementChild);
    const deckRect = cardRectOf(deckRef.current?.firstElementChild);
    const handRect = handRef.current?.getBoundingClientRect();

    const newFlying: FlyingCard[] = [];

    for (const e of events) {
      if (e.type === 'cardPlayed') {
        const ev = e as unknown as { type: 'cardPlayed'; player: number; card: UnoCard; jumpIn?: boolean };

        // Wurde die Karte bereits per Drag abgelegt? Dann keine Doppel-Fluganimation
        if (justDroppedCardIdRef.current === ev.card.id) {
          justDroppedCardIdRef.current = null;
          setDiscardLanding(true);
          const t = window.setTimeout(() => setDiscardLanding(false), 240);
          animTimeoutsRef.current.push(t);
          continue;
        }

        const isMe = ev.player === actor;
        let startRect: { x: number; y: number; width: number; height: number } | null = null;

        if (isMe) {
          const known = lastCardRectsRef.current.get(ev.card.id);
          if (known) {
            startRect = known;
          } else if (handRect) {
            startRect = {
              x: handRect.left - tableRect.left + handRect.width / 2 - 32,
              y: handRect.top - tableRect.top,
              width: 64,
              height: 96,
            };
          }
        } else {
          const seatEl = seatRefs.current.get(ev.player);
          if (seatEl) {
            const sr = seatEl.getBoundingClientRect();
            startRect = {
              x: sr.left - tableRect.left + sr.width / 2 - 32,
              y: sr.top - tableRect.top + sr.height / 2 - 48,
              width: 64,
              height: 96,
            };
          }
        }

        if (!startRect) {
          startRect = {
            x: tableRect.width / 2 - 32,
            y: isMe ? tableRect.height - 110 : 20,
            width: 64,
            height: 96,
          };
        }

        const endX = discardRect ? discardRect.left - tableRect.left : tableRect.width / 2 - 44;
        const endY = discardRect ? discardRect.top - tableRect.top : tableRect.height / 2 - 60;
        const endW = discardRect ? discardRect.width : 88;
        const endH = discardRect ? discardRect.height : 136;

        const animId = `play-${ev.card.id}-${Date.now()}`;
        newFlying.push({
          id: animId,
          card: ev.card,
          side,
          startX: startRect.x,
          startY: startRect.y,
          startWidth: startRect.width,
          startHeight: startRect.height,
          endX,
          endY,
          endWidth: endW,
          endHeight: endH,
          startRot: 0,
          endRot: cardTilt(ev.card.id),
          startScale: 1,
          endScale: endW / (startRect.width || endW),
          durationMs: 280,
        });

        const t = window.setTimeout(() => {
          setFlyingCards((prev) => prev.filter((f) => f.id !== animId));
          setDiscardLanding(true);
          const t2 = window.setTimeout(() => setDiscardLanding(false), 240);
          animTimeoutsRef.current.push(t2);
        }, 280);
        animTimeoutsRef.current.push(t);
      } else if (e.type === 'drewCard' || e.type === 'drewPenalty') {
        const isPenalty = e.type === 'drewPenalty';
        const player = (e as unknown as { player: number }).player;
        const count = isPenalty ? (e as unknown as { count: number }).count : 1;
        const isMe = player === actor;

        const startX = deckRect ? deckRect.left - tableRect.left : tableRect.width / 2 - 100;
        const startY = deckRect ? deckRect.top - tableRect.top : tableRect.height / 2 - 60;
        const startW = deckRect ? deckRect.width : 88;
        const startH = deckRect ? deckRect.height : 136;

        let endX = tableRect.width / 2 - 32;
        let endY = isMe ? tableRect.height - 100 : 20;
        let endW = 64;
        let endH = 96;

        if (isMe && handRect) {
          endX = handRect.left - tableRect.left + handRect.width / 2 - 32;
          endY = handRect.top - tableRect.top + 10;
        } else if (!isMe) {
          const seatEl = seatRefs.current.get(player);
          if (seatEl) {
            const sr = seatEl.getBoundingClientRect();
            endX = sr.left - tableRect.left + sr.width / 2 - 32;
            endY = sr.top - tableRect.top;
          }
        }

        for (let i = 0; i < count; i++) {
          const delayMs = i * 65;
          const animId = `draw-${player}-${Date.now()}-${i}`;
          newFlying.push({
            id: animId,
            isBack: true,
            side,
            startX,
            startY,
            startWidth: startW,
            startHeight: startH,
            endX,
            endY,
            endWidth: endW,
            endHeight: endH,
            startRot: 0,
            endRot: i % 2 === 0 ? -2 : 2,
            startScale: 1,
            endScale: endW / startW,
            durationMs: 260,
            delayMs,
          });

          const t = window.setTimeout(() => {
            setFlyingCards((prev) => prev.filter((f) => f.id !== animId));
          }, delayMs + 260);
          animTimeoutsRef.current.push(t);
        }
      }
    }

    if (newFlying.length > 0) {
      setFlyingCards((prev) => [...prev, ...newFlying]);
    }
  }, [events, actor, side]);

  // Farbwahl bestätigen
  const handleColorSelect = (chosenColor: UnoColor) => {
    if (!selectedWildCard) return;
    // Gezielte Joker brauchen danach noch ein Ziel (bei nur einem Gegner steht es fest).
    if (isActor && targetKind(getActiveFace(selectedWildCard, side), state.options)) {
      const otherSeats = targetSeats(state, actor);
      if (otherSeats.length > 1) {
        setTargetPick({ card: selectedWildCard, chosenColor });
        setSelectedWildCard(null);
        return;
      }
      if (otherSeats.length === 1) {
        handleTargetSelect(otherSeats[0], { card: selectedWildCard, chosenColor });
        setSelectedWildCard(null);
        return;
      }
    }
    const willHaveOne = actor !== null && cardsLeftAfter(state, actor, selectedWildCard.id, pendingAlso ?? undefined) === 1;
    onMove({
      type: isActor ? 'play' : 'jumpIn',
      cardId: selectedWildCard.id,
      ...(pendingAlso ? { alsoCardId: pendingAlso } : {}),
      chosenColor,
      ...(willHaveOne ? { callUno: callUnoToggled } : {}),
    });
    setSelectedWildCard(null);
    setPendingAlso(null);
    setCallUnoToggled(false);
  };

  // Zielspieler bestätigen (7er- oder Joker-Handtausch, gezielter Joker Zieh 2)
  function handleTargetSelect(targetPlayer: number, pick = targetPick) {
    if (!pick) return;
    const willHaveOne = actor !== null && cardsLeftAfter(state, actor, pick.card.id, pendingAlso ?? undefined) === 1;
    onMove({
      type: 'play',
      cardId: pick.card.id,
      ...(pendingAlso ? { alsoCardId: pendingAlso } : {}),
      ...(pick.chosenColor ? { chosenColor: pick.chosenColor } : {}),
      targetPlayer,
      ...(willHaveOne ? { callUno: callUnoToggled } : {}),
    });
    setTargetPick(null);
    setPendingAlso(null);
    setCallUnoToggled(false);
  };


  const availableColors = isDark ? DARK_COLORS : LIGHT_COLORS;
  const targetTitle =
    targetPick && targetKind(getActiveFace(targetPick.card, side), state.options) === 'draw2'
      ? 'Wer zieht 2 Karten?'
      : 'Mit wem Handkarten tauschen?';

  const colorLabels: Record<UnoColor, string> = {
    red: 'Rot',
    yellow: 'Gelb',
    green: 'Grün',
    blue: 'Blau',
    orange: 'Orange',
    teal: 'Petrol',
    purple: 'Lila',
    pink: 'Rosa',
    wild: 'Bunt',
  };

  const colorHex: Record<UnoColor, string> = {
    red: '#dc2626',
    yellow: '#eab308',
    green: '#16a34a',
    blue: '#2563eb',
    orange: '#ea580c',
    teal: '#0d9488',
    purple: '#9333ea',
    pink: '#db2777',
    wild: '#18181b',
  };

  const opponents = (
    <>
      {/* 1. Obere Leiste: Mitspieler & Richtungsanzeige */}
      <div className={`w-full flex items-center gap-2 bg-black/10 rounded-xl flex-wrap justify-around ${tight ? 'flex-none p-1' : 'p-2'}`}>
        {state.hands.map((hand: UnoCard[], idx: number) => {
          if (idx === actor) return null; // Eigene Hand ist unten
          const isTurn = state.turn === idx;
          const isEliminated = state.eliminated[idx];
          const hasUno = hand.length === 1;

          return (
            <div
              key={idx}
              ref={(el) => {
                if (el) seatRefs.current.set(idx, el);
                else seatRefs.current.delete(idx);
              }}
              className={`flex min-w-0 items-center gap-2 rounded-lg border transition-all ${tight ? 'px-2 py-0.5' : 'px-3 py-1.5'} ${
                isTurn ? 'border-yellow-400 bg-yellow-400/20 font-bold' : 'border-white/10 bg-black/20'
              } ${isEliminated ? 'opacity-40 line-through' : ''}`}
            >
              <OpponentHand count={hand.length} side={side} />
              <div className="flex flex-col text-left">
                <span className="text-xs sm:text-sm opacity-90">
                  {seatNames[idx] ?? `Spieler ${idx + 1}`}
                </span>
                <span className="text-xs opacity-70">{hand.length} Karten</span>
              </div>

              {/* Eins!-Warnung / Anprangern */}
              {hasUno && (
                <div className="flex items-center gap-1">
                  <span className="px-1.5 py-0.5 text-xs font-black rounded bg-red-600 text-white animate-bounce">
                    Eins!
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

    </>
  );

  const center = (
    <>
      {/* 2. Tischmitte: Ablagestapel, Nachziehstapel und Richtungsring */}
      <div className="uno-center-area my-auto">
        {/* Richtungsring */}
        <div className={`uno-direction-ring ${state.direction === -1 ? 'reverse' : ''}`} />

        {/* Nachziehstapel – beim Werfer das Gerät, auf das man drückt (#1038) */}
        {isAttack ? (
          <div ref={deckRef} className="flex flex-col items-center gap-1">
            <button
              type="button"
              className={`uno-launcher-press ${mustDraw ? 'uno-must-draw' : ''}`}
              disabled={!canDraw || !isActor}
              onClick={() => onMove({ type: 'draw' })}
              aria-label={drawLabel}
            >
              <LauncherDevice size={tight ? 'sm' : 'md'} state={canDraw && isActor ? 'ready' : 'idle'} />
            </button>
            <span className="text-xs font-semibold text-zinc-400">
              {canDraw && isActor ? (state.pendingDraw > 0 ? `${state.pendingDraw} × drücken!` : mustDraw ? 'Drücken!' : 'Drücken?') : `Werfer (${state.stock.length})`}
            </span>
          </div>
        ) : (
        <div ref={deckRef} className="flex flex-col items-center gap-1">
          <UnoCardView
            isBack
            side={side}
            size={tight ? 'md' : 'lg'}
            highlight={canDraw && isActor}
            disabled={!canDraw || !isActor}
            onClick={() => onMove({ type: 'draw' })}
            label={canDraw && isActor ? drawLabel : `Nachziehstapel, ${state.stock.length} Karten`}
            className={`hover:scale-105 transition-transform cursor-pointer ${mustDraw ? 'uno-must-draw' : ''}`}
          />
          <span className={mustDraw ? 'uno-must-draw-text' : 'text-xs font-semibold text-zinc-400'}>
            {mustDraw
              ? state.pendingDraw > 0
                ? `+${state.pendingDraw} ziehen!`
                : 'Ziehen!'
              : canDraw && isActor
                ? `Ziehen (${state.stock.length})`
                : `${state.stock.length} Stapel`}
          </span>
        </div>
        )}

        {/* Ablagestapel mit Drop-Zone */}
        <div
          ref={discardRef}
          data-drop-target="discard"
          className={`uno-discard-zone flex flex-col items-center gap-1 ${
            dragState.isDragging && dragState.targetId === 'discard' ? 'drag-over' : ''
          } ${discardLanding ? 'uno-card-landing' : ''}`}
        >
          <div style={{ transform: `rotate(${topTilt}deg)` }} className="transition-transform duration-200">
            <UnoCardView
              card={topDiscard}
              side={side}
              size={tight ? 'md' : 'lg'}
              mathMode={state.options.mathLabels === 'on'}
              disabled
              className="shadow-2xl"
            />
          </div>
          <div
            className="uno-color-badge"
            style={{ backgroundColor: colorHex[state.activeColor] ?? '#18181b' }}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-white shadow-sm" />
            <span>{colorLabels[state.activeColor] ?? 'Wunschfarbe'}</span>
          </div>
        </div>

        {/* Glücksrad (#1039): kleines Rad, auf dem gedreht wird, wenn eine Spin-Karte liegt */}
        {isSpin && (
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              className="uno-wheel-press"
              disabled={!canSpin}
              onClick={() => onMove({ type: 'spin' })}
              aria-label={canSpin ? 'Am Glücksrad drehen' : 'Glücksrad'}
            >
              <WheelMini spinning={canSpin} />
              <span className="text-xs">
                {canSpin
                  ? 'Drehen!'
                  : state.spinPending != null
                    ? `${seatNames[state.spinPending] ?? `Spieler ${state.spinPending + 1}`} dreht …`
                    : 'Glücksrad'}
              </span>
            </button>
          </div>
        )}
        {isSpin && state.doubleSpin && <div className="uno-double-spin">2× Doppel-Dreh: zwei Karten je Zug</div>}

        {/* Ausstehende Strafkartenanzeige */}
        {state.pendingDraw > 0 && (
          <div className="absolute -bottom-8 px-4 py-1 rounded-full bg-red-600 text-white font-black text-sm tracking-wide shadow-lg animate-pulse">
            {isAttack ? `⚠️ ${state.pendingDraw} × Werfer ausstehend!` : `⚠️ +${state.pendingDraw} Strafkarten ausstehend!`}
          </div>
        )}
      </div>

    </>
  );

  const own = (
    <>
      {/* 3. Unterer Bereich: Eigene Hand und Aktionen */}
      <div ref={handRef} className="uno-own w-full">
        <div className="uno-own-grid w-full flex flex-col items-center gap-2">
        {/* Aktionsleiste (Ziehen / Passen / "EINS!"-Button) */}
        <div className="uno-actions flex items-center justify-between w-full px-4 max-w-lg min-h-10">
          {canEndTurn && isActor ? (
            <button
              type="button"
              onClick={() => onMove({ type: 'endTurn' })}
              className="px-4 py-1.5 rounded-lg bg-zinc-700 text-white hover:bg-zinc-600 text-sm font-bold shadow active:scale-95 cursor-pointer bub-game-button"
            >
              Zug beenden (keine 2. Karte)
            </button>
          ) : canPass && isActor ? (
            <button
              type="button"
              onClick={() => onMove({ type: 'pass' })}
              className="px-4 py-1.5 rounded-lg bg-zinc-700 text-white hover:bg-zinc-600 text-sm font-bold shadow active:scale-95 cursor-pointer bub-game-button"
            >
              Passen
            </button>
          ) : (
            <div />
          )}

          {/* Großer EINS!-Button bei 2 Handkarten */}
          {myHand.length === 2 && isActor && (
            <button
              type="button"
              onClick={() => setCallUnoToggled((v) => !v)}
              className={`uno-call-btn px-5 py-2 rounded-full font-black text-sm tracking-wider shadow-xl transition-all cursor-pointer ${
                callUnoToggled
                  ? 'bg-yellow-400 text-zinc-950 ring-4 ring-yellow-200'
                  : 'bg-red-600 text-white hover:bg-red-500'
              } bub-game-button bub-game-primary`}
            >
              {callUnoToggled ? '✓ EINS! aktiviert' : '🚨 EINS! rufen'}
            </button>
          )}

          {canCallUno && (
            <button
              type="button"
              onClick={() => onMove({ type: 'callUno' })}
              className="uno-call-btn px-5 py-2 rounded-full font-black text-sm tracking-wider shadow-xl transition-all cursor-pointer bg-yellow-400 text-zinc-950 ring-4 ring-yellow-200 bub-game-button bub-game-primary"
            >
              📣 EINS! rufen
            </button>
          )}
        </div>

        {myHand.length > 1 && (
          <div className="uno-sort" role="group" aria-label="Handkarten sortieren">
            <span className="uno-sort-label">Sortieren:</span>
            {(['color', 'number', 'manual'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className="uno-sort-btn bub-game-button"
                aria-pressed={handSort === mode}
                onClick={() => chooseSort(mode)}
              >
                {SORT_LABELS[mode]}
              </button>
            ))}
            {handSort === 'manual' && <span className="uno-sort-hint">Karten ziehen und vor eine andere legen</span>}
          </div>
        )}

        {/* Handkarten-Fächer mit Pointer Drag & Drop – bricht um, damit jede Karte sichtbar bleibt */}
        <div className="uno-hand-container">
          <CardFan
            count={myHand.length}
            label="Deine Handkarten"
            cardWidth={handOnly ? HAND_VIEW_CARD_WIDTH : tight ? TIGHT_HAND_CARD_WIDTH : handCardWidth}
            cardAspect={1.5}
            minStep={HAND_MIN_STEP}
            maxRows={4}
            rowOverlap={0.55}
            keyOf={(index) => myHand[index]!.id}
            renderCard={(index) => {
              const card = myHand[index]!;
              const isPlayable = playableCardIds.has(card.id);
              const isCardDragged = dragState.isDragging && dragState.item?.id === card.id;
              const isCardSnapping = dragState.snapping && dragState.item?.id === card.id;

              const dragStyle: React.CSSProperties = isCardDragged
                ? {
                    transform: `translate3d(${dragState.delta.x}px, ${dragState.delta.y}px, 0) scale(1.1) rotate(${3 + dragTilt(dragState.velocity)}deg)`,
                    zIndex: 60,
                    touchAction: 'none',
                  }
                : isCardSnapping
                  ? {
                      transform: 'translate3d(0, 0, 0)',
                      zIndex: 60,
                    }
                  : {};

              const dragProps =
                handSort === 'manual' || (isPlayable && (isActor || state.options.jumpIn === 'on')) ? bindDrag(card) : undefined;

              return (
                <div
                  ref={(el) => {
                    if (el) cardRefs.current.set(card.id, el);
                    else cardRefs.current.delete(card.id);
                  }}
                  data-drop-target={handSort === 'manual' ? `hand:${card.id}` : undefined}
                  className={`uno-hand-card-wrapper ${isCardDragged ? 'uno-card-dragging bub-dragging' : ''} ${
                    isCardSnapping ? 'uno-card-snapping' : ''
                  }`}
                  // Erst die Eigenschaften zum Ziehen, dann der Stil: Sonst überschreibt `touch-action` aus
                  // bindDrag die Verschiebung, und die gezogene Karte folgt dem Zeiger nicht (#421).
                  onPointerDown={dragProps?.onPointerDown}
                  style={{ ...dragProps?.style, ...dragStyle }}
                >
                  <UnoCardView
                    card={card}
                    side={side}
                    size="md"
                    description={unoCardDescription(card, state)}
                    label={isPlayable ? `${describeCard(card.id)} – ${unoCardDescription(card, state)}` : undefined}
                    mathMode={state.options.mathLabels === 'on'}
                    highlight={isPlayable}
                    disabled={!isPlayable}
                    onClick={() => !dragState.isDragging && handleCardClick(card)}
                  />
                </div>
              );
            }}
          />
        </div>
        </div>
      </div>

    </>
  );

  return (
    <div ref={bindTable} className={`uno-table ${isDark ? 'bg-zinc-950 text-white' : 'text-zinc-900'}`} data-tight={tight || undefined} data-around={table ? '' : undefined} data-ring={miniRing ? '' : undefined} data-hand={handOnly ? '' : undefined}>
      {/* 0. Animation Layer für fliegende Karten */}
      <div className="uno-flying-layer">
        {flyingCards.map((fc) => (
          <div
            key={fc.id}
            className="uno-flying-card"
            style={
              {
                '--fly-start-x': `${fc.startX}px`,
                '--fly-start-y': `${fc.startY}px`,
                '--fly-end-x': `${fc.endX}px`,
                '--fly-end-y': `${fc.endY}px`,
                '--fly-rot-start': `${fc.startRot}deg`,
                '--fly-rot-end': `${fc.endRot}deg`,
                '--fly-scale-start': fc.startScale,
                '--fly-scale-end': fc.endScale,
                animationDelay: fc.delayMs ? `${fc.delayMs}ms` : undefined,
                animationDuration: `${fc.durationMs}ms`,
                width: fc.startWidth,
                height: fc.startHeight,
              } as React.CSSProperties
            }
          >
            <UnoCardView
              card={fc.card}
              isBack={fc.isBack}
              side={fc.side}
              size={fc.isBack ? 'lg' : 'lg'}
              mathMode={state.options.mathLabels === 'on'}
              disabled
            />
          </div>
        ))}
      </div>

      {handOnly ? (
        // Hand-Ansicht (#100): kleine Zusammenfassung des Tisches, darunter die eigene Hand mit den Knöpfen.
        <>
          <div className="uno-summary" aria-label="Tisch">
            <div style={{ transform: `rotate(${topTilt}deg)` }} className="uno-summary-card">
              <UnoCardView card={topDiscard} side={side} size="sm" mathMode={state.options.mathLabels === 'on'} disabled />
            </div>
            <div className="uno-summary-info">
              <span className="uno-color-badge" style={{ backgroundColor: colorHex[state.activeColor] ?? '#18181b' }}>
                <span className="w-2.5 h-2.5 rounded-full bg-white shadow-sm" />
                <span>{colorLabels[state.activeColor] ?? 'Wunschfarbe'}</span>
              </span>
              {state.pendingDraw > 0 && <span className="uno-summary-warn">⚠️ +{state.pendingDraw} Strafkarten ausstehend</span>}
              <span className="uno-summary-seats">
                {state.hands.map((hand, seat) =>
                  seat === actor ? null : (
                    <span key={seat} className="uno-summary-seat" data-turn={state.turn === seat ? '' : undefined} data-out={state.eliminated[seat] ? '' : undefined}>
                      {seatNames[seat] ?? `Spieler ${seat + 1}`}: {hand.length}
                      {hand.length === 1 ? ' · Eins!' : ''}
                    </span>
                  ),
                )}
                <span className="uno-summary-seat">Stapel: {state.stock.length}</span>
              </span>
            </div>
          </div>
          {own}
        </>
      ) : table ? (
        <SeatRing
          seats={state.hands.length}
          bottomSeat={actor ?? 0}
          status={table.status}
          bottom={own}
          renderSeat={(seat) => (
            <div
              ref={(el) => {
                if (el) seatRefs.current.set(seat, el);
                else seatRefs.current.delete(seat);
              }}
              className={`flex w-full flex-col items-center gap-1 ${state.eliminated[seat] ? 'opacity-40' : ''}`}
            >
              {seat !== actor && <OpponentHand count={state.hands[seat]?.length ?? 0} side={side} />}
              {table.seatChip(seat)}
              {state.hands[seat]?.length === 1 && <span className="px-1.5 py-0.5 text-xs font-black rounded bg-red-600 text-white">Eins!</span>}
            </div>
          )}
        >
          {center}
        </SeatRing>
      ) : miniRing ? (
        // Viele Mitspieler am kleinen Bildschirm (#377): Sie sitzen rund um die Tischmitte, nichts rollt.
        <>
          <div ref={ringRef} className="uno-ring" data-seats={state.hands.length}>
            {state.hands.map((hand: UnoCard[], idx: number) => {
              if (idx === actor) return null;
              const { x, y } = seatRingPosition(idx, state.hands.length, actor ?? 0);
              return (
                <div
                  key={idx}
                  ref={(el) => {
                    if (el) seatRefs.current.set(idx, el);
                    else seatRefs.current.delete(idx);
                  }}
                  className="uno-ring-seat"
                  data-turn={state.turn === idx ? '' : undefined}
                  data-out={state.eliminated[idx] ? '' : undefined}
                  style={{ left: `clamp(2.1rem, ${x.toFixed(1)}%, calc(100% - 2.1rem))`, top: `${y.toFixed(1)}%` }}
                >
                  <span className="uno-ring-name">{seatNames[idx] ?? `Spieler ${idx + 1}`}</span>
                  <span className="uno-ring-count">
                    <span className={`uno-ring-back ${side === 'dark' ? 'uno-mini-back-dark' : ''}`} aria-hidden="true" /> {hand.length}
                    <span className="sr-only"> Karten</span>
                  </span>
                  {hand.length === 1 && <span className="uno-ring-uno">Eins!</span>}
                </div>
              );
            })}
            <div className="uno-ring-center" style={{ transform: `scale(${ringScale.toFixed(2)})` }}>{center}</div>
          </div>
          {own}
        </>
      ) : (
        <>
          {opponents}
          {center}
          {own}
        </>
      )}

      {/* 3b. Doppelzug: eine oder beide identischen Karten legen */}
      {doubleOffer && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label="Eine oder zwei Karten legen?">
          <div className="bg-zinc-900 border border-white/20 p-6 rounded-2xl shadow-2xl flex flex-col items-center gap-4 max-w-xs w-full text-center">
            <h3 className="text-lg font-extrabold text-white">Du hast diese Karte doppelt</h3>
            <p className="text-sm text-zinc-300">Beide auf einmal legen? Die Wirkung zählt dann doppelt.</p>
            <div className="flex gap-3 w-full">
              <button
                type="button"
                onClick={() => {
                  const { card } = doubleOffer;
                  setDoubleOffer(null);
                  handleCardClick(card, true, null);
                }}
                className="flex-1 py-3 rounded-xl font-black bg-zinc-700 text-white hover:bg-zinc-600 cursor-pointer"
              >
                Eine Karte
              </button>
              <button
                type="button"
                onClick={() => {
                  const { card, also } = doubleOffer;
                  setDoubleOffer(null);
                  handleCardClick(card, true, also);
                }}
                className="flex-1 py-3 rounded-xl font-black bg-yellow-400 text-zinc-950 hover:bg-yellow-300 cursor-pointer"
              >
                Beide Karten
              </button>
            </div>
            <button type="button" onClick={() => setDoubleOffer(null)} className="text-xs text-zinc-400 hover:text-white cursor-pointer">
              Abbrechen
            </button>
          </div>
        </div>
      )}

      {/* 4. Farbwahl-Modal bei Jokern */}
      {selectedWildCard && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label="Wunschfarbe wählen">
          <div className="bg-zinc-900 border border-white/20 p-6 rounded-2xl shadow-2xl flex flex-col items-center gap-4 max-w-xs w-full text-center">
            <h3 className="text-lg font-extrabold text-white">Wähle eine Wunschfarbe</h3>
            <div className="grid grid-cols-2 gap-3 w-full">
              {availableColors.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => handleColorSelect(color)}
                  className="py-3 rounded-xl font-black text-white shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer border border-white/30"
                  style={{ backgroundColor: colorHex[color] }}
                >
                  {colorLabels[color]}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setSelectedWildCard(null)}
              className="text-xs text-zinc-400 hover:text-white mt-1 cursor-pointer"
            >
              Abbrechen
            </button>
          </div>
        </div>
      )}

      {/* 7. Glücksrad: nach dem Dreh Farbe oder Mitspieler wählen */}
      {spinChoice && spinChoice.field !== 'swapHands' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label="Glücksrad: Farbe wählen">
          <div className="bg-zinc-900 border border-white/20 p-6 rounded-2xl shadow-2xl flex flex-col items-center gap-4 max-w-xs w-full text-center">
            <h3 className="text-lg font-extrabold text-white">
              {spinChoice.field === 'colorDiscard' ? (
                '▤ Welche Farbe abwerfen?'
              ) : (
                <>
                  <PaintedIcon name="eins-stern" /> Bis zu welcher Farbe ziehen?
                </>
              )}
            </h3>
            <div className="grid grid-cols-2 gap-3 w-full">
              {moves
                .filter((m): m is Extract<UnoMove, { type: 'spinColor' }> => m.type === 'spinColor')
                .map((m) => (
                  <button
                    key={m.color}
                    type="button"
                    onClick={() => onMove(m)}
                    className="py-3 rounded-xl font-black text-white shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer border border-white/30"
                    style={{ backgroundColor: colorHex[m.color] }}
                  >
                    {colorLabels[m.color]}
                    {spinChoice.field === 'colorDiscard' ? ` (${myHand.filter((c) => getActiveFace(c, side).color === m.color).length})` : ''}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
      {spinChoice && spinChoice.field === 'swapHands' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label="Glücksrad: Mit wem Handkarten tauschen?">
          <div className="bg-zinc-900 border border-white/20 p-6 rounded-2xl shadow-2xl flex flex-col items-center gap-4 max-w-xs w-full text-center">
            <h3 className="text-lg font-extrabold text-white">⇆ Mit wem Handkarten tauschen?</h3>
            <div className="flex flex-col gap-2 w-full">
              {moves
                .filter((m): m is Extract<UnoMove, { type: 'spinTarget' }> => m.type === 'spinTarget')
                .map((m) => (
                  <button
                    key={m.target}
                    type="button"
                    onClick={() => onMove(m)}
                    className="py-2.5 px-4 rounded-xl font-bold text-white bg-zinc-800 hover:bg-zinc-700 active:scale-95 transition-all flex items-center justify-between border border-white/20 cursor-pointer"
                  >
                    <span>{seatNames[m.target] ?? `Spieler ${m.target + 1}`}</span>
                    <span className="text-xs text-zinc-400 font-normal">{state.hands[m.target]?.length ?? 0} Karten</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. Farbroulette (Keine Gnade): Der Getroffene wählt die Farbe, bis zu der er zieht. */}
      {state.rouletteVictim != null && state.rouletteVictim === actor && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label="Farbroulette: Farbe wählen">
          <div className="bg-zinc-900 border border-white/20 p-6 rounded-2xl shadow-2xl flex flex-col items-center gap-4 max-w-xs w-full text-center">
            <h3 className="text-lg font-extrabold text-white">🎯 Farbroulette!</h3>
            <p className="text-sm text-zinc-300">Wähle eine Farbe – du ziehst, bis sie kommt.</p>
            <div className="grid grid-cols-2 gap-3 w-full">
              {LIGHT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => onMove({ type: 'rouletteColor', color })}
                  className="py-3 rounded-xl font-black text-white shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer border border-white/30"
                  style={{ backgroundColor: colorHex[color] }}
                >
                  {colorLabels[color]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. Zielwahl: Handtausch (7, Joker) oder gezielter Joker Zieh 2 */}
      {targetPick && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label={targetTitle}>
          <div className="bg-zinc-900 border border-white/20 p-6 rounded-2xl shadow-2xl flex flex-col items-center gap-4 max-w-xs w-full text-center">
            <h3 className="text-lg font-extrabold text-white">{targetTitle}</h3>
            <div className="flex flex-col gap-2 w-full">
              {state.hands
                .map((hand, idx) => ({ hand, idx }))
                .filter(({ idx }) => idx !== actor && !state.eliminated[idx])
                .map(({ hand, idx }) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleTargetSelect(idx)}
                    className="py-2.5 px-4 rounded-xl font-bold text-white bg-zinc-800 hover:bg-zinc-700 active:scale-95 transition-all flex items-center justify-between border border-white/20 cursor-pointer"
                  >
                    <span>{seatNames[idx] ?? `Spieler ${idx + 1}`}</span>
                    <span className="text-xs text-zinc-400 font-normal">{hand.length} Karten</span>
                  </button>
                ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setTargetPick(null);
                setPendingAlso(null);
              }}
              className="text-xs text-zinc-400 hover:text-white mt-1 cursor-pointer"
            >
              Abbrechen
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const gameUi: GameUi<UnoState, UnoMove> = {
  handView: true,
  Board: withSpectacle(UnoBoard),
  seatsAround: true,
  // Im Flip-Modus eigene Musik je Kartenseite (#51); beim Wenden blendet die Musik über.
  musicVariant: (view) => (view.options.variant === 'flip' ? view.activeSide : null),
  SeatSymbol: ({ className }) => <span className={className}>🃏</span>,
  seatLabel: (seat) => `Spieler ${Number(seat) + 1}`,
  seatDetail: (view, seat) => {
    const s = Number(seat);
    const count = view.hands[s]?.length ?? 0;
    return `${count} ${count === 1 ? 'Karte (Eins!)' : 'Karten'}`;
  },
  sounds: {
    cardPlayed: 'karte-legen',
    launcher: 'wuerfelbecher-schuetteln',
    launcherDud: 'wasser',
    spinResult: 'wuerfeln',
    drewCard: 'karte-ziehen',
    drewPenalty: 'strafe-ziehen',
    calledUno: 'ruf-eins',
    caughtUno: 'zweifeln',
    skip: 'aussetzen',
    reverse: 'richtungswechsel',
    flip: 'drachen-karte-ziehen',
  },
};
