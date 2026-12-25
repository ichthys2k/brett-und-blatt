import { Rng, type Actor, type GameEvent, type MoveResult } from '@brett-und-blatt/engine';
import { buildAllWildDeck } from './decks/allWild';
import { buildAttackDeck } from './decks/attack';
import { buildClassicDeck } from './decks/classic';
import { buildFlipDeck } from './decks/flip';
import { buildJuniorDeck } from './decks/junior';
import { buildNoMercyDeck } from './decks/noMercy';
import { buildSpinDeck } from './decks/spin';
import {
  DARK_COLORS,
  LIGHT_COLORS,
  SPIN_FIELDS,
  type CardFace,
  type SpinField,
  type UnoCard,
  type UnoColor,
  type UnoMove,
  type UnoOptions,
  type UnoState,
} from './types';

/** Standard-Optionen für Eins! */
export const defaultOptions: UnoOptions = {
  variant: 'classic',
  stacking: 'same',
  sevenZero: 'off',
  jumpIn: 'on',
  doublePlay: 'on',
  drawRule: 'one',
  callUno: 'on',
  mercyLimit: 0,
  mathLabels: 'off',
};

/** Aufgaben-Pool (Klasse 5/6: Kopfrechnen, Potenzen, Brüche, Dezimalzahlen) für Zahlenkarten 0–9. */
export const UNO_MATH_POOL: Record<string, readonly string[]> = {
  '0': ['0 · 9', '7 − 7', '0 : 5', '12 − 3·4', '0/8', '5 − 5', '2³ − 8', '0 · 15'],
  '1': ['9 : 9', '4/4', '10⁰', '15 − 14', '7/7', '2³ − 7', '0,5 + 0,5', '18 : 18'],
  '2': ['14 : 7', '6/3', '1,5 + 0,5', '20 : 10', '11 − 9', '1/2 · 4', '18 : 9', '8/4'],
  '3': ['21 : 7', '9/3', '12 : 4', '2,5 + 0,5', '27 : 9', '15 − 12', '1/3 · 9', '24 : 8'],
  '4': ['2²', '28 : 7', '12/3', '3,2 + 0,8', '36 : 9', '20 : 5', '1/2 · 8', '16 : 4'],
  '5': ['35 : 7', '15/3', '2,5 · 2', '45 : 9', '20 : 4', '13 − 8', '1/2 · 10', '30 : 6'],
  '6': ['42 : 7', '2 · 3', '18 : 3', '54 : 9', '24 : 4', '4,5 + 1,5', '3/4 · 8', '12/2'],
  '7': ['49 : 7', '21 : 3', '63 : 9', '15 − 8', '3,5 · 2', '28 : 4', '14/2', '4,2 + 2,8'],
  '8': ['2³', '56 : 7', '72 : 9', '24 : 3', '32 : 4', '16/2', '6,4 + 1,6', '4 · 2'],
  '9': ['3²', '63 : 7', '81 : 9', '27 : 3', '36 : 4', '18/2', '4,5 · 2', '15 − 6'],
};

/** Liefert für eine Zahlenkarte (0–9) deterministisch anhand der Karten-ID einen Rechenterm. */
export function mathCardLabel(type: string, cardId: string): string | null {
  const pool = UNO_MATH_POOL[type];
  if (!pool || pool.length === 0) return null;
  let hash = 0;
  for (let i = 0; i < cardId.length; i++) {
    hash = (hash * 31 + cardId.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length]!;
}

/** Holt die sichtbare Kartenseite (Vorderseite oder Rückseite bei Flip Dark). */
export function getActiveFace(card: UnoCard, side: 'light' | 'dark'): CardFace {
  if (side === 'dark' && card.back) {
    return card.back;
  }
  return card.front;
}

/** Ermittelt die nächste aktive Spielerposition unter Berücksichtigung von Richtung und Ausgeschiedenen. */
export function getNextPlayer(current: number, direction: 1 | -1, total: number, eliminated: boolean[], steps = 1): number {
  let pos = current;
  let remainingSteps = steps;
  while (remainingSteps > 0) {
    pos = (pos + direction + total) % total;
    if (!eliminated[pos]) {
      remainingSteps--;
    }
    // Sicherheitsabbruch bei vollständiger Eliminierung
    if (pos === current && eliminated.filter((e) => !e).length <= 1) {
      return pos;
    }
  }
  return pos;
}

/** Prüft, ob zwei Karten identisch sind (für Jump-In). */
export function isIdenticalCard(a: UnoCard, b: UnoCard, side: 'light' | 'dark'): boolean {
  const fa = getActiveFace(a, side);
  const fb = getActiveFace(b, side);
  return fa.color === fb.color && fa.type === fb.type;
}

/** Prüft, ob eine Karte auf die aktuelle Ablage gelegt werden darf. */
export function canPlayCard(card: UnoCard, topCard: UnoCard, activeColor: UnoColor, side: 'light' | 'dark'): boolean {
  const face = getActiveFace(card, side);
  const topFace = getActiveFace(topCard, side);

  // Joker darf immer gespielt werden
  if (face.color === 'wild') return true;

  // Passende Farbe zur aktiven Wunschfarbe
  if (face.color === activeColor) return true;

  // Gleicher Wert / Typ wie die oberste Karte
  if (face.type === topFace.type) return true;

  return false;
}

/** Prüft, ob eine Karte auf einen bestehenden Strafkarten-Stapel gestapelt werden darf. */
export function canStackCard(card: UnoCard, topCard: UnoCard, side: 'light' | 'dark', mode: 'same' | 'progressive'): boolean {
  const face = getActiveFace(card, side);
  const topFace = getActiveFace(topCard, side);

  if (mode === 'same') {
    return face.type === topFace.type;
  }

  // Progressive: gleiche oder höhere Ziehstrafe
  const rank: Record<string, number> = {
    draw1: 1,
    draw2: 2,
    hit2: 2,
    draw4: 4,
    wildDraw4: 4,
    wildReverseDraw4: 4,
    flipDraw5: 5,
    wildDraw6: 6,
    wildDraw10: 10,
  };

  const topRank = rank[topFace.type] ?? 0;
  const cardRank = rank[face.type] ?? 0;
  return cardRank > 0 && cardRank >= topRank;
}

/** Mischt den Ablagestapel (bis auf die oberste Karte) neu in den Nachziehstapel. */
function recycleDiscards(state: UnoState, rng: Rng): void {
  if (state.discard.length <= 1) return;
  const top = state.discard[state.discard.length - 1];
  const rest = state.discard.slice(0, -1);
  state.discard = [top];
  state.stock.push(...rng.shuffle(rest));
}

/** Zieht eine Karte vom Nachziehstapel. */
function drawCard(state: UnoState, rng?: Rng): UnoCard | undefined {
  if (state.stock.length === 0 && rng) {
    recycleDiscards(state, rng);
  }
  return state.stock.pop();
}

/** Initialisiert eine Partie Eins! */
export function setup(seats: number, rng: Rng, optionsPartial: Partial<UnoOptions> = {}): UnoState {
  const variant = optionsPartial.variant ?? defaultOptions.variant;
  const options: UnoOptions = {
    ...defaultOptions,
    ...optionsPartial,
    variant,
    // No-Mercy Standards
    mercyLimit: variant === 'no-mercy' ? (optionsPartial.mercyLimit ?? 25) : (optionsPartial.mercyLimit ?? 0),
    stacking: variant === 'no-mercy' ? (optionsPartial.stacking ?? 'progressive') : (optionsPartial.stacking ?? defaultOptions.stacking),
    sevenZero: variant === 'no-mercy' ? (optionsPartial.sevenZero ?? 'on') : (optionsPartial.sevenZero ?? defaultOptions.sevenZero),
    // Keine Gnade: Wer nicht legen kann, zieht, bis eine Karte passt.
    drawRule: variant === 'no-mercy' ? (optionsPartial.drawRule ?? 'untilMatch') : (optionsPartial.drawRule ?? defaultOptions.drawRule),
  };

  let deck: UnoCard[];
  switch (variant) {
    case 'no-mercy':
      deck = buildNoMercyDeck();
      break;
    case 'flip':
      deck = buildFlipDeck();
      break;
    case 'all-wild':
      deck = buildAllWildDeck();
      break;
    case 'attack':
      deck = buildAttackDeck();
      break;
    case 'spin':
      deck = buildSpinDeck();
      break;
    case 'junior':
      deck = buildJuniorDeck();
      break;
    case 'classic':
    default:
      deck = buildClassicDeck();
      break;
  }

  deck = rng.shuffle(deck);

  // 7 Karten an jeden Spieler austeilen
  const hands: UnoCard[][] = Array.from({ length: seats }, () => []);
  for (let i = 0; i < 7; i++) {
    for (let s = 0; s < seats; s++) {
      const c = deck.pop();
      if (c) hands[s].push(c);
    }
  }

  // Erste offene Karte für den Ablagestapel aufdecken (keine +4, +6, +10 oder Roulette als Startkarte)
  let startCard = deck.pop()!;
  while (['wildDraw4', 'wildDraw6', 'wildDraw10', 'draw4', 'wildReverseDraw4', 'roulette', 'discardAll', 'hit2', 'wildAllHit', 'wildHitFire'].includes(startCard.front.type)) {
    deck.unshift(startCard);
    startCard = deck.pop()!;
  }

  const activeColor = startCard.front.color === 'wild' ? 'red' : startCard.front.color;

  return {
    options,
    hands,
    stock: deck,
    discard: [startCard],
    activeColor,
    activeSide: 'light',
    direction: 1,
    turn: 0,
    pendingDraw: 0,
    hasDrawn: false,
    unoProtection: Array.from({ length: seats }, () => false),
    eliminated: Array.from({ length: seats }, () => false),
    rouletteVictim: null,
    spinPending: null,
    spinChoice: null,
    doubleSpin: false,
    extraPlay: false,
    rng: rng.state,
    winner: null,
  };
}

/** Liefert die aktiven Spieler (wer ist am Zug oder darf zwischenwerfen). */
export function currentPlayers(state: UnoState): number[] {
  if (state.winner !== null) return [];
  if (state.rouletteVictim != null) return [state.rouletteVictim];
  if (state.spinChoice) return [state.spinChoice.player];
  if (state.spinPending != null) return [state.spinPending];

  const players = [state.turn];

  // Bei Jump-In dürfen auch andere Spieler mit exakt gleicher Karte aktiv werden
  if (state.options.jumpIn === 'on' && state.pendingDraw === 0 && state.discard.length > 0) {
    const top = state.discard[state.discard.length - 1];
    for (let s = 0; s < state.hands.length; s++) {
      if (s === state.turn || state.eliminated[s]) continue;
      if (state.hands[s].some((c) => isIdenticalCard(c, top, state.activeSide) && !isTargetedWild(getActiveFace(c, state.activeSide)))) {
        players.push(s);
      }
    }
  }

  return players;
}

/**
 * Welche Karten verlangen einen Zielspieler? 7 bei der 7-0-Regel und der Joker-Handtausch tauschen die Hand,
 * der gezielte Joker Zieh 2 lässt den gewählten Spieler zwei Karten ziehen.
 */
export function targetKind(face: CardFace, options: UnoOptions): 'swap' | 'draw2' | null {
  if (face.type === 'wildSwap' || face.type === 'tradeHands') return 'swap';
  if (face.type === '7' && options.sevenZero === 'on') return 'swap';
  if (face.type === 'wildTargetDraw2') return 'draw2';
  return null;
}

/** Plätze, die als Ziel einer Zielkarte in Frage kommen: alle anderen, die noch im Spiel sind. */
export function targetSeats(state: UnoState, actor: number | null): number[] {
  return state.hands.map((_, idx) => idx).filter((idx) => idx !== actor && !state.eliminated[idx]);
}

/** Gezielte Joker brauchen ein Ziel, das beim Zwischenwerfen niemand angibt; sie dürfen nicht hineingeworfen werden. */
function isTargetedWild(face: CardFace): boolean {
  return face.type === 'wildSwap' || face.type === 'wildTargetDraw2';
}

/** So lange zeigt die Oberfläche die Spannungs-Animation des Werfers; Bots warten danach (#1038). */
export const LAUNCHER_ANIMATION_MS = 2300;
/** Dauer der Glücksrad-Animation (#1039). */
export const SPIN_ANIMATION_MS = 4400;

/**
 * Bei „Ziehen bis passend“ zieht nur, wer nicht legen kann (wie bei Keine Gnade). Sonst zöge man freiwillig
 * und bekäme jedes Mal mehrere Karten – Partien würden endlos (#1040). Beim Werfer gilt das nicht.
 */
function mustPlayBeforeDraw(state: UnoState): boolean {
  return state.options.drawRule === 'untilMatch' && state.options.variant !== 'attack';
}

/** Wahrscheinlichkeit, dass der Kartenwerfer bei einem Druck überhaupt Karten auswirft (#1038). */
export const LAUNCHER_FIRE_CHANCE = 0.3;
/** Höchstens so viele Karten auf einen Druck. */
export const LAUNCHER_MAX = 12;

/**
 * Ein Druck auf den Kartenwerfer: meist nichts, sonst 1–12 Karten (abgeschnitten geometrisch, im Mittel etwa 3).
 * Die echte Verteilung ist nicht veröffentlicht; Beobachtungen: oft leer, selten über 7.
 */
export function launcherShot(rng: Rng): number {
  if (rng.next() >= LAUNCHER_FIRE_CHANCE) return 0;
  let count = 1;
  while (count < LAUNCHER_MAX && rng.next() < 2 / 3) count++;
  return count;
}

/**
 * Farben, die der Dreher wählen darf: bei „Farbe abwerfen“ nur Farben, die er auf der Hand hat
 * (sonst alle), bei „Joker-Farbe ziehen“ alle vier.
 */
export function spinColorChoices(state: UnoState, actor: number): UnoColor[] {
  const all = [...LIGHT_COLORS] as UnoColor[];
  if (state.spinChoice?.field !== 'colorDiscard') return all;
  const held = new Set(state.hands[actor]?.map((c) => getActiveFace(c, state.activeSide).color));
  const own = all.filter((c) => held.has(c));
  return own.length > 0 ? own : all;
}

/**
 * Wie viele Karten nach dem Legen noch auf der Hand bleiben (für den „Eins!“-Ruf). „Alle einer Farbe
 * abwerfen“ nimmt alle übrigen Karten seiner Farbe mit; ein Doppelzug legt eine Karte mehr.
 */
export function cardsLeftAfter(state: UnoState, actor: number, cardId: string, alsoCardId?: string): number {
  const hand = state.hands[actor] ?? [];
  const card = hand.find((c) => c.id === cardId);
  if (!card) return hand.length;
  const face = getActiveFace(card, state.activeSide);
  if (face.type === 'discardAll') {
    return hand.filter((c) => c.id !== cardId && getActiveFace(c, state.activeSide).color !== face.color).length;
  }
  return hand.length - (alsoCardId ? 2 : 1);
}

/** Die zweite Karte eines Doppelzugs: Option an und exakt dieselbe Karte (Farbe und Wert) wie die erste. */
function alsoIsLegal(state: UnoState, hand: UnoCard[], card: UnoCard, alsoCardId: string | undefined): boolean {
  if (alsoCardId === undefined) return true;
  if (state.options.doublePlay !== 'on' || alsoCardId === card.id) return false;
  // Zweimal dieselbe Hand tauschen hieße zurücktauschen – Tauschkarten gibt es daher nur einzeln.
  if (targetKind(getActiveFace(card, state.activeSide), state.options) === 'swap') return false;
  // Spin-Karten nur einzeln: jede verlangt ihren eigenen Dreh.
  if (getActiveFace(card, state.activeSide).spin) return false;
  // „Alle einer Farbe abwerfen“ nimmt die zweite gleiche Karte ohnehin mit.
  if (getActiveFace(card, state.activeSide).type === 'discardAll') return false;
  const also = hand.find((c) => c.id === alsoCardId);
  return !!also && isIdenticalCard(also, card, state.activeSide);
}

/** Prüft, ob ein Zug unter den aktuellen Spielregeln erlaubt ist. */
export function isLegal(state: UnoState, actor: Actor, move: UnoMove): boolean {
  if (typeof actor !== 'number' || state.winner !== null || state.eliminated[actor]) return false;

  const topCard = state.discard[state.discard.length - 1];
  const hand = state.hands[actor];
  if (!hand) return false;
  const side = state.activeSide;
  const isTurn = actor === state.turn;

  // Glücksrad: erst drehen, dann ggf. wählen – vorher geht nichts anderes.
  if (state.spinChoice) {
    if (actor !== state.spinChoice.player) return false;
    if (state.spinChoice.field === 'swapHands') return move.type === 'spinTarget' && targetSeats(state, actor).includes(move.target);
    return move.type === 'spinColor' && spinColorChoices(state, actor).includes(move.color);
  }
  if (state.spinPending != null) return move.type === 'spin' && actor === state.spinPending;
  if (move.type === 'spin' || move.type === 'spinColor' || move.type === 'spinTarget') return false;
  if (move.type === 'endTurn') return isTurn && !!state.extraPlay;
  if (state.extraPlay && isTurn && (move.type === 'draw' || move.type === 'pass')) return false;

  // Farbroulette: Bis der Getroffene seine Farbe gewählt hat, geht nichts anderes.
  if (state.rouletteVictim != null) {
    if (move.type !== 'rouletteColor' || actor !== state.rouletteVictim) return false;
    return (LIGHT_COLORS as readonly UnoColor[]).includes(move.color);
  }
  if (move.type === 'rouletteColor') return false;

  if (move.type === 'draw') {
    if (!isTurn) return false;
    if (state.pendingDraw > 0) return true;
    if (state.hasDrawn) return false;
    // Ziehen bis passend: Gezogen wird nur, wer nicht legen kann.
    if (mustPlayBeforeDraw(state) && topCard && hand.some((c) => canPlayCard(c, topCard, state.activeColor, side))) return false;
    return true;
  }

  if (move.type === 'pass') {
    if (!isTurn) return false;
    return state.hasDrawn && state.pendingDraw === 0;
  }

  if (move.type === 'catchUno') {
    if (state.options.callUno !== 'on') return false;
    const target = move.target;
    return (
      typeof target === 'number' &&
      target >= 0 &&
      target < state.hands.length &&
      !state.eliminated[target] &&
      state.hands[target].length === 1 &&
      !state.unoProtection[target]
    );
  }

  if (move.type === 'callUno') {
    if (state.options.callUno !== 'on') return false;
    if (state.eliminated[actor]) return false;
    const hand = state.hands[actor];
    if (!hand) return false;
    return hand.length === 1 && !state.unoProtection[actor];
  }

  if (move.type === 'jumpIn') {
    if (state.options.jumpIn !== 'on' || state.pendingDraw > 0 || !topCard) return false;
    const card = hand.find((c) => c.id === move.cardId);
    if (!card) return false;
    if (!isIdenticalCard(card, topCard, side)) return false;
    if (isTargetedWild(getActiveFace(card, side))) return false;
    return alsoIsLegal(state, hand, card, move.alsoCardId);
  }

  if (move.type === 'play') {
    if (!isTurn) return false;
    const card = hand.find((c) => c.id === move.cardId);
    if (!card) return false;
    if (!alsoIsLegal(state, hand, card, move.alsoCardId)) return false;
    const face = getActiveFace(card, side);

    if (state.pendingDraw > 0) {
      if (state.options.stacking === 'off') return false;
      if (!canStackCard(card, topCard, side, state.options.stacking)) return false;
    } else {
      if (!canPlayCard(card, topCard, state.activeColor, side)) return false;
    }

    if (face.type === 'roulette') {
      // Beim Farbroulette wählt der Getroffene die Farbe, nicht wer die Karte legt.
      if (move.chosenColor !== undefined) return false;
    } else if (face.color === 'wild') {
      const validColors: readonly UnoColor[] = side === 'dark' ? DARK_COLORS : LIGHT_COLORS;
      if (!move.chosenColor || !validColors.includes(move.chosenColor)) return false;
    }

    if (targetKind(face, state.options)) {
      const otherSeats = targetSeats(state, actor);
      if (otherSeats.length > 0) {
        const target = move.targetPlayer;
        if (typeof target !== 'number' || !otherSeats.includes(target)) return false;
      }
    } else if (move.targetPlayer !== undefined) {
      return false;
    }

    return true;
  }

  return false;
}

/**
 * Ermittelt alle legalen Züge für einen bestimmten Spieler. Mit der Option `doublePlay` kommt zu jedem
 * Legen einer Karte, von der noch eine identische auf der Hand liegt, der Doppelzug dazu.
 */
export function legalMoves(state: UnoState, actor: number): UnoMove[] {
  const singles = singleMoves(state, actor);
  if (state.options.doublePlay !== 'on') return singles;
  const hand = state.hands[actor] ?? [];
  const doubles: UnoMove[] = [];
  for (const move of singles) {
    if (move.type !== 'play' && move.type !== 'jumpIn') continue;
    const card = hand.find((c) => c.id === move.cardId);
    const also = card && hand.find((c) => c.id !== card.id && isIdenticalCard(c, card, state.activeSide));
    if (!also || !alsoIsLegal(state, hand, card, also.id)) continue;
    const { callUno: _single, ...rest } = move;
    doubles.push({ ...rest, alsoCardId: also.id, ...(hand.length === 3 ? { callUno: true } : {}) });
  }
  return [...singles, ...doubles];
}

function singleMoves(state: UnoState, actor: number): UnoMove[] {
  if (state.winner !== null || state.eliminated[actor]) return [];

  const moves: UnoMove[] = [];
  const topCard = state.discard[state.discard.length - 1];
  const hand = state.hands[actor];
  const side = state.activeSide;
  const isTurn = actor === state.turn;

  if (state.rouletteVictim != null) {
    return actor === state.rouletteVictim ? LIGHT_COLORS.map((color) => ({ type: 'rouletteColor' as const, color })) : [];
  }
  if (state.spinChoice) {
    if (actor !== state.spinChoice.player) return [];
    if (state.spinChoice.field === 'swapHands') return targetSeats(state, actor).map((target) => ({ type: 'spinTarget' as const, target }));
    return spinColorChoices(state, actor).map((color) => ({ type: 'spinColor' as const, color }));
  }
  if (state.spinPending != null) return actor === state.spinPending ? [{ type: 'spin' }] : [];

  const pushPlay = (base: { cardId: string; chosenColor?: UnoColor; targetPlayer?: number }) => {
    if (cardsLeftAfter(state, actor, base.cardId) === 1) {
      moves.push({ type: 'play', ...base, callUno: true });
    } else {
      moves.push({ type: 'play', ...base });
    }
  };

  // 1. Jump-In außerhalb der Reihe
  if (!isTurn) {
    if (state.options.jumpIn === 'on' && state.pendingDraw === 0 && topCard) {
      for (const card of hand) {
        if (isIdenticalCard(card, topCard, side) && !isTargetedWild(getActiveFace(card, side))) {
          if (cardsLeftAfter(state, actor, card.id) === 1) {
            moves.push({ type: 'jumpIn', cardId: card.id, callUno: true });
          } else {
            moves.push({ type: 'jumpIn', cardId: card.id });
          }
        }
      }
    }
    return moves;
  }

  // 2. Anprangern eines Gegners mit 1 Karte, der nicht "Eins!" gerufen hat
  if (state.options.callUno === 'on') {
    for (let s = 0; s < state.hands.length; s++) {
      if (!state.eliminated[s] && state.hands[s].length === 1 && !state.unoProtection[s]) {
        moves.push({ type: 'catchUno', target: s });
      }
    }
  }

  // 3. Wenn Strafkarten im Stapel ausstehen (pendingDraw > 0)
  if (state.pendingDraw > 0) {
    if (state.options.stacking !== 'off') {
      for (const card of hand) {
        if (canStackCard(card, topCard, side, state.options.stacking)) {
          const face = getActiveFace(card, side);

          if (face.color === 'wild') {
            const colors = side === 'dark' ? DARK_COLORS : LIGHT_COLORS;
            for (const col of colors) {
              pushPlay({ cardId: card.id, chosenColor: col });
            }
          } else {
            pushPlay({ cardId: card.id });
          }
        }
      }
    }

    // Wenn man nicht stapeln kann (oder will), muss man die Strafkarten ziehen
    moves.push({ type: 'draw' });
    return moves;
  }

  // 4. Regulärer Zug: Karten anlegen
  for (const card of hand) {
    if (canPlayCard(card, topCard, state.activeColor, side)) {
      const face = getActiveFace(card, side);

      // Zielkarten (7er-Handtausch, Joker-Handtausch, gezielter Joker Zieh 2): je möglichem Ziel ein Zug
      const targets: (number | undefined)[] = targetKind(face, state.options) ? targetSeats(state, actor) : [undefined];
      if (targets.length === 0) targets.push(undefined);
      const colors: (UnoColor | undefined)[] =
        face.color === 'wild' && face.type !== 'roulette' ? [...(side === 'dark' ? DARK_COLORS : LIGHT_COLORS)] : [undefined];
      for (const col of colors) {
        for (const target of targets) {
          pushPlay({
            cardId: card.id,
            ...(col !== undefined ? { chosenColor: col } : {}),
            ...(target !== undefined ? { targetPlayer: target } : {}),
          });
        }
      }
    }
  }

  // 5. Nachziehen oder Passen (bei „Doppel-Dreh“ nach der ersten Karte: Zug beenden)
  if (state.extraPlay) {
    moves.push({ type: 'endTurn' });
  } else if (!state.hasDrawn) {
    if (!(mustPlayBeforeDraw(state) && moves.some((m) => m.type === 'play'))) moves.push({ type: 'draw' });
  } else {
    // Nach dem Ziehen darf gepasst werden
    moves.push({ type: 'pass' });
  }

  return moves;
}

/** Wendet einen Zug auf den Zustand an und erzeugt Ereignisse. */
export function applyMove(
  state: UnoState,
  actor: number,
  move: UnoMove,
): MoveResult<UnoState> {
  if (!isLegal(state, actor, move)) {
    throw new Error('Dieser Zug ist nicht erlaubt.');
  }
  if ((move.type === 'play' || move.type === 'jumpIn') && move.alsoCardId !== undefined) {
    // Doppelzug: erst die erste Karte, dann die zweite mit derselben Wirkung noch einmal.
    // Die zweite zählt von dem Platz an weiter, den die erste zuletzt übersprungen hat.
    const { alsoCardId, callUno, ...first } = move;
    const r1 = applyCard(state, actor, first, undefined, true);
    if (r1.state.winner !== null) return r1;
    const alive = r1.state.eliminated.filter((e) => !e).length;
    const from =
      move.type === 'jumpIn' || alive <= 2
        ? actor
        : getNextPlayer(r1.state.turn, (r1.state.direction * -1) as 1 | -1, r1.state.hands.length, r1.state.eliminated, 1);
    const r2 = applyCard(r1.state, actor, { ...first, cardId: alsoCardId, ...(callUno ? { callUno } : {}) }, from);
    return { state: r2.state, events: [...r1.events, ...r2.events] };
  }
  return applyCard(state, actor, move, undefined);
}

/** Wendet einen bereits geprüften Zug an; `fromSeat` ist der Platz, von dem aus der nächste Zug gezählt wird. */
function applyCard(
  state: UnoState,
  actor: number,
  move: UnoMove,
  fromSeat: number | undefined,
  /** Erste Karte eines Doppelzugs: zählt im Doppel-Dreh schon als zwei Karten, keine weitere. */
  partOfDouble = false,
): MoveResult<UnoState> {
  const next = JSON.parse(JSON.stringify(state)) as UnoState;
  const rng = new Rng(next.rng);
  const events: GameEvent[] = [];
  const side = next.activeSide;
  const total = next.hands.length;

  const finish = () => {
    next.rng = rng.state;
    return { state: next, events };
  };

  // Mercy-Regel: Wer das Limit erreicht, scheidet aus; seine Karten kommen gemischt unter den Nachziehstapel.
  const checkMercy = (target: number) => {
    if (next.eliminated[target]) return;
    if (next.options.mercyLimit > 0 && next.hands[target].length >= next.options.mercyLimit) {
      next.eliminated[target] = true;
      events.push({ type: 'eliminated', player: target, reason: 'mercy' });
      next.stock.unshift(...rng.shuffle(next.hands[target]));
      next.hands[target] = [];
      next.unoProtection[target] = false;
      // Gewinner prüfen, falls nur noch einer übrig ist
      const remaining = next.eliminated.map((el, i) => (el ? null : i)).filter((p) => p !== null);
      if (remaining.length === 1) {
        next.winner = remaining[0]!;
      }
    }
  };

  // Helfer: Strafkarten an einen Spieler austeilen
  const giveCards = (target: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const card = drawCard(next, rng);
      if (card) next.hands[target].push(card);
    }
    checkMercy(target);
  };

  /** Zieht für `target`, bis eine Karte `stop` erfüllt, der Stapel leer ist oder er ausscheidet. Gibt die Zahl zurück. */
  const drawUntil = (target: number, stop: (card: UnoCard) => boolean): number => {
    let count = 0;
    for (;;) {
      const card = drawCard(next, rng);
      if (!card) break;
      next.hands[target].push(card);
      count++;
      checkMercy(target);
      if (next.eliminated[target] || stop(card)) break;
    }
    return count;
  };

  /**
   * Werfer (#1038): `target` drückt `presses`-mal auf den Kartenwerfer und nimmt, was herauskommt.
   * Mit `untilHit` drückt er weiter, bis wenigstens eine Karte kommt (Joker Dauerfeuer).
   */
  const press = (target: number, presses: number, untilHit = false): number => {
    let count = 0;
    let done = 0;
    while (done < presses || (untilHit && count === 0 && done < 40)) {
      done++;
      const shot = launcherShot(rng);
      for (let i = 0; i < shot; i++) {
        const card = drawCard(next, rng);
        if (card) {
          next.hands[target].push(card);
          count++;
        }
      }
    }
    events.push({ type: 'launcher', player: target, presses: done, count });
    if (count > 0) events.push({ type: 'drewPenalty', player: target, count });
    else events.push({ type: 'launcherDud', player: target });
    checkMercy(target);
    return count;
  };
  const isAttack = next.options.variant === 'attack';

  // Glücksrad (#1039): drehen, dann ggf. wählen; danach ist der Nächste dran.
  const endSpin = () => {
    next.spinChoice = null;
    next.hasDrawn = false;
    if (next.winner === null) next.turn = getNextPlayer(actor, next.direction, total, next.eliminated);
    return finish();
  };
  if (move.type === 'spin') {
    const field: SpinField = SPIN_FIELDS[rng.int(SPIN_FIELDS.length)]!;
    // Im Feld „Farbe ziehen“ entscheidet der Farbabschnitt, auf dem das Rad steht.
    const color = field === 'colorDraw' ? LIGHT_COLORS[rng.int(LIGHT_COLORS.length)]! : undefined;
    next.spinPending = null;
    events.push({ type: 'spinResult', player: actor, field, ...(color ? { color } : {}) });
    next.lastAction = { player: actor, kind: 'spin', text: `Glücksrad: ${field}` };
    if (color) {
      const count = drawUntil(actor, (card) => getActiveFace(card, side).color === color);
      events.push({ type: 'drewPenalty', player: actor, count });
      return endSpin();
    }
    if (field === 'doubleSpin') {
      next.doubleSpin = true;
      return endSpin();
    }
    if (field === 'swapHands' && targetSeats(next, actor).length === 0) return endSpin();
    // Joker-Farbe ziehen, Farbe abwerfen, Handtausch: Der Dreher wählt noch (spinColor/spinTarget).
    next.spinChoice = { player: actor, field };
    return finish();
  }
  if (move.type === 'spinColor') {
    const field = next.spinChoice?.field;
    if (field === 'colorDiscard') {
      const same = next.hands[actor].filter((c) => getActiveFace(c, side).color === move.color);
      next.hands[actor] = next.hands[actor].filter((c) => getActiveFace(c, side).color !== move.color);
      // Abgeworfenes kommt unter den Ablagestapel; die oberste Karte bleibt.
      next.discard.unshift(...same);
      events.push({ type: 'discardAll', player: actor, count: same.length, color: move.color });
      next.lastAction = { player: actor, text: `${same.length} Karten abgeworfen` };
      if (next.hands[actor].length === 0) {
        next.winner = actor;
        events.push({ type: 'win', winner: actor });
      } else if (next.hands[actor].length !== 1) {
        next.unoProtection[actor] = false;
      }
    } else {
      const count = drawUntil(actor, (card) => getActiveFace(card, side).color === move.color);
      events.push({ type: 'drewPenalty', player: actor, count });
      next.lastAction = { player: actor, text: `${count} Karten bis ${move.color} gezogen` };
    }
    return endSpin();
  }
  if (move.type === 'spinTarget') {
    const temp = next.hands[actor];
    next.hands[actor] = next.hands[move.target];
    next.hands[move.target] = temp;
    events.push({ type: 'swapHands', player1: actor, player2: move.target });
    next.lastAction = { player: actor, text: 'Hände getauscht', target: move.target };
    return endSpin();
  }
  if (move.type === 'endTurn') {
    next.extraPlay = false;
    next.hasDrawn = false;
    next.turn = getNextPlayer(actor, next.direction, total, next.eliminated);
    next.lastAction = { player: actor, text: 'Zug beendet' };
    return finish();
  }

  // Farbroulette: Der Getroffene hat seine Farbe gewählt und zieht, bis sie kommt; dann ist der Nächste dran.
  if (move.type === 'rouletteColor') {
    const victim = actor;
    next.rouletteVictim = null;
    next.activeColor = move.color;
    const drawnCount = drawUntil(victim, (card) => getActiveFace(card, side).color === move.color);
    events.push({ type: 'roulette', victim, drawnCount, color: move.color });
    events.push({ type: 'drewPenalty', player: victim, count: drawnCount });
    next.lastAction = { player: victim, text: `Farbroulette: ${drawnCount} Karten bis ${move.color}` };
    next.hasDrawn = false;
    next.turn = getNextPlayer(victim, next.direction, total, next.eliminated);
    return finish();
  }

  // 0. Eigenen „Eins!“-Ruf nachträglich abgeben (auch außer der Reihe).
  if (move.type === 'callUno') {
    if (next.hands[actor].length === 1 && !next.unoProtection[actor]) {
      next.unoProtection[actor] = true;
      events.push({ type: 'calledUno', player: actor });
      next.lastAction = { player: actor, text: 'Eins! gerufen' };
    }
    return finish();
  }

  // 1. Anprangern (catchUno)
  if (move.type === 'catchUno') {
    const target = move.target;
    if (next.hands[target].length === 1 && !next.unoProtection[target]) {
      if (isAttack) press(target, 2);
      else giveCards(target, 2);
      next.unoProtection[target] = true; // Jetzt geschützt
      events.push({ type: 'caughtUno', actor, target });
      next.lastAction = {
        player: actor,
        text: `Ertappt! +2 Strafkarten an Spieler ${target + 1}`,
        target,
      };
    }
    return finish();
  }

  // 2. Nachziehen (draw)
  if (move.type === 'draw' && isAttack) {
    // Werfer: einmal drücken (bei ausstehender Strafe entsprechend oft); danach ist der Zug immer zu Ende.
    const presses = Math.max(1, next.pendingDraw);
    const count = press(actor, presses);
    next.pendingDraw = 0;
    next.hasDrawn = false;
    next.lastAction = {
      player: actor,
      kind: 'launcher',
      text: count === 0 ? `${presses} × gedrückt – nichts!` : `${presses} × gedrückt – ${count} Karten`,
    };
    next.turn = getNextPlayer(actor, next.direction, total, next.eliminated);
    return finish();
  }
  if (move.type === 'draw') {
    // Falls ein Strafstapel aktiv ist (z. B. +2, +4)
    if (next.pendingDraw > 0) {
      const count = next.pendingDraw;
      giveCards(actor, count);
      events.push({ type: 'drewPenalty', player: actor, count });
      next.lastAction = {
        player: actor,
        text: `+${count} Strafkarten gezogen`,
      };
      next.pendingDraw = 0;
      next.hasDrawn = false;
      next.turn = getNextPlayer(actor, next.direction, total, next.eliminated);
      return finish();
    }

    // Ziehen bis passend (Keine Gnade): so lange ziehen, bis eine Karte gelegt werden kann.
    if (next.options.drawRule === 'untilMatch') {
      const top = next.discard[next.discard.length - 1];
      const fits = (c: UnoCard) => !!top && canPlayCard(c, top, next.activeColor, side);
      const drawnCount = drawUntil(actor, fits);
      const last = next.hands[actor][next.hands[actor].length - 1];
      for (let i = 0; i < drawnCount; i++) events.push({ type: 'drewCard', player: actor });
      next.lastAction = { player: actor, text: drawnCount === 1 ? 'Karte gezogen' : `${drawnCount} Karten gezogen` };
      if (next.winner !== null) return finish();
      if (!next.eliminated[actor] && drawnCount > 0 && last && fits(last)) {
        next.hasDrawn = true;
      } else {
        next.hasDrawn = false;
        next.turn = getNextPlayer(actor, next.direction, total, next.eliminated);
      }
      return finish();
    }

    // Reguläres Ziehen
    const card = drawCard(next, rng);
    if (card) {
      next.hands[actor].push(card);
      events.push({ type: 'drewCard', player: actor });
      next.lastAction = {
        player: actor,
        text: 'Karte gezogen',
      };
    }

    if (next.options.drawRule === 'one') {
      next.hasDrawn = true;
      // Prüfen, ob die gezogene Karte gelegt werden kann
      const top = next.discard[next.discard.length - 1];
      if (!card || !canPlayCard(card, top, next.activeColor, side)) {
        // Nicht legbar -> Zug geht automatisch weiter
        next.hasDrawn = false;
        next.turn = getNextPlayer(actor, next.direction, total, next.eliminated);
      }
    } else {
      // upToThree (nicht wählbar): wie eine Karte, gelegt werden darf nur eine passende
      const top = next.discard[next.discard.length - 1];
      if (card && canPlayCard(card, top, next.activeColor, side)) {
        next.hasDrawn = true;
      } else {
        next.turn = getNextPlayer(actor, next.direction, total, next.eliminated);
      }
    }

    return finish();
  }

  // 3. Passen (pass)
  if (move.type === 'pass') {
    next.hasDrawn = false;
    next.turn = getNextPlayer(actor, next.direction, total, next.eliminated);
    next.lastAction = {
      player: actor,
      text: 'Gepasst',
    };
    return finish();
  }

  // 4. Karte spielen (play oder jumpIn)
  if (move.type === 'play' || move.type === 'jumpIn') {
    const cardIndex = next.hands[actor].findIndex((c) => c.id === move.cardId);
    if (cardIndex === -1) return finish();

    const [card] = next.hands[actor].splice(cardIndex, 1);
    next.discard.push(card);
    const face = getActiveFace(card, side);
    // Glücksrad: War das schon die zweite Karte im „Doppel-Dreh“? Eine Spin-Karte beendet den Doppel-Dreh.
    const wasExtra = !!next.extraPlay && move.type === 'play';
    next.extraPlay = false;
    const isSpinCard = next.options.variant === 'spin' && !!face.spin;
    if (isSpinCard) next.doubleSpin = false;

    events.push({
      type: 'cardPlayed',
      player: actor,
      card,
      jumpIn: move.type === 'jumpIn',
    });

    // Alle einer Farbe abwerfen: die übrigen Karten dieser Farbe wandern unter die gelegte Karte.
    if (face.type === 'discardAll') {
      const same = next.hands[actor].filter((c) => getActiveFace(c, side).color === face.color);
      if (same.length > 0) {
        next.hands[actor] = next.hands[actor].filter((c) => getActiveFace(c, side).color !== face.color);
        next.discard.splice(next.discard.length - 1, 0, ...same);
        events.push({ type: 'discardAll', player: actor, count: same.length, color: face.color });
      }
    }

    next.lastAction = {
      player: actor,
      text: move.type === 'jumpIn' ? 'Jump-In gelegt' : 'Karte gelegt',
      card,
      ...(move.type === 'play' && move.targetPlayer !== undefined ? { target: move.targetPlayer } : {}),
    };

    // "Eins!"-Schutz verwalten
    if (next.hands[actor].length === 1) {
      next.unoProtection[actor] = !!move.callUno;
      if (move.callUno) {
        events.push({ type: 'calledUno', player: actor });
      }
    } else {
      next.unoProtection[actor] = false;
    }

    // Siegbedingung: Hand leer
    if (next.hands[actor].length === 0) {
      next.winner = actor;
      events.push({ type: 'win', winner: actor });
      return finish();
    }

    // Aktive Farbe aktualisieren
    if (face.color === 'wild') {
      next.activeColor = move.chosenColor ?? (side === 'dark' ? 'orange' : 'red');
    } else {
      next.activeColor = face.color;
    }

    next.hasDrawn = false;

    // Sonderkarten auswerten
    let stepCount = 1;
    // Platz, von dem aus der nächste Zug gezählt wird (bei Strafkarten: der Gezogene selbst, er wird übersprungen).
    let turnFrom = fromSeat ?? actor;

    switch (face.type) {
      case 'skip':
        stepCount = 2;
        events.push({ type: 'skip', player: getNextPlayer(actor, next.direction, total, next.eliminated, 1) });
        break;

      case 'skipAll':
        // Niemand anders kommt dran; Spieler bleibt am Zug
        stepCount = 0;
        events.push({ type: 'skipAll', player: actor });
        break;

      case 'reverse':
        if (total === 2 || (next.options.twoLeft === 'skip' && next.eliminated.filter((e) => !e).length === 2)) {
          // Zu zweit (auch wenn nur noch zwei im Spiel sind) wirkt Richtungswechsel wie Aussetzen
          stepCount = 2;
        } else {
          next.direction = (next.direction * -1) as 1 | -1;
          stepCount = 1;
        }
        events.push({ type: 'reverse', direction: next.direction });
        break;

      case 'draw1':
        if (next.options.stacking !== 'off') {
          next.pendingDraw += 1;
        } else {
          const victim = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
          giveCards(victim, 1);
          turnFrom = victim;
          stepCount = 1;
        }
        break;

      case 'draw2':
        if (next.options.stacking !== 'off') {
          next.pendingDraw += 2;
        } else {
          const victim = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
          giveCards(victim, 2);
          turnFrom = victim;
          stepCount = 1;
        }
        break;

      case 'draw4':
      case 'wildDraw4':
        if (next.options.stacking !== 'off') {
          next.pendingDraw += 4;
        } else {
          const victim = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
          giveCards(victim, 4);
          turnFrom = victim;
          stepCount = 1;
        }
        break;

      case 'wildReverseDraw4': {
        // Richtungswechsel, dann bekommt der Nächste (in der neuen Richtung) 4 Strafkarten.
        if (total > 2) next.direction = (next.direction * -1) as 1 | -1;
        events.push({ type: 'reverse', direction: next.direction });
        if (next.options.stacking !== 'off') {
          next.pendingDraw += 4;
        } else {
          const victim = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
          giveCards(victim, 4);
          turnFrom = victim;
          stepCount = 1;
        }
        break;
      }

      case 'flipDraw5':
        if (next.options.stacking !== 'off') {
          next.pendingDraw += 5;
        } else {
          const victim = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
          giveCards(victim, 5);
          turnFrom = victim;
          stepCount = 1;
        }
        break;

      case 'wildDraw6':
        if (next.options.stacking !== 'off') {
          next.pendingDraw += 6;
        } else {
          const victim = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
          giveCards(victim, 6);
          turnFrom = victim;
          stepCount = 1;
        }
        break;

      case 'wildDraw10':
        if (next.options.stacking !== 'off') {
          next.pendingDraw += 10;
        } else {
          const victim = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
          giveCards(victim, 10);
          turnFrom = victim;
          stepCount = 1;
        }
        break;

      case 'flip':
        // Wenden: Helle Seite <-> Dunkle Seite
        next.activeSide = next.activeSide === 'light' ? 'dark' : 'light';
        // Aktive Wunschfarbe auf das Pendant der anderen Seite spiegeln
        if (next.activeSide === 'dark') {
          const map: Record<string, UnoColor> = { red: 'orange', yellow: 'teal', green: 'purple', blue: 'pink' };
          next.activeColor = map[next.activeColor] ?? 'orange';
        } else {
          const map: Record<string, UnoColor> = { orange: 'red', teal: 'yellow', purple: 'green', pink: 'blue' };
          next.activeColor = map[next.activeColor] ?? 'red';
        }
        events.push({ type: 'flip', side: next.activeSide });
        break;

      case 'roulette': {
        // Farbroulette (Keine Gnade): Der Nächste wählt gleich die Farbe (Zug `rouletteColor`) und zieht dann.
        const victim = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
        next.rouletteVictim = victim;
        events.push({ type: 'rouletteStart', victim });
        stepCount = 0;
        break;
      }

      case 'wildDrawColor': {
        // Nächster Spieler muss so lange ziehen, bis er die gewählte Farbe zieht
        const victim = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
        let drawn: UnoCard | undefined;
        let drawnCount = 0;
        do {
          drawn = drawCard(next, rng);
          if (drawn) {
            next.hands[victim].push(drawn);
            drawnCount++;
          }
        } while (drawn && getActiveFace(drawn, side).color !== next.activeColor && drawnCount < 15);
        events.push({ type: 'roulette', victim, drawnCount });
        turnFrom = victim;
        stepCount = 1;
        break;
      }

      case 'hit2':
        // Drück 2 Mal: der Nächste drückt zweimal (gestapelt: wer nicht weiterlegt, drückt alle auf einmal)
        if (next.options.stacking !== 'off') {
          next.pendingDraw += 2;
        } else {
          const victim = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
          press(victim, 2);
          next.lastAction = { ...next.lastAction!, kind: 'launcher' };
          turnFrom = victim;
          stepCount = 1;
        }
        break;

      case 'wildAllHit':
        // Joker Alle drücken: alle anderen drücken je einmal, danach geht es normal weiter.
        for (let i = 1; i < total; i++) {
          const seat = (actor + i) % total;
          if (!next.eliminated[seat]) press(seat, 1);
        }
        next.lastAction = { ...next.lastAction!, kind: 'launcher' };
        break;

      case 'wildHitFire': {
        // Joker Dauerfeuer: der Nächste drückt, bis wirklich Karten kommen, und setzt aus.
        const victim = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
        press(victim, 1, true);
        next.lastAction = { ...next.lastAction!, kind: 'launcher' };
        turnFrom = victim;
        stepCount = 1;
        break;
      }

      case 'wildTargetDraw2':
        // Der gewählte Spieler zieht 2 Karten; danach geht es normal weiter (kein Aussetzen, nicht stapelbar).
        if (move.type === 'play' && move.targetPlayer !== undefined && !next.eliminated[move.targetPlayer]) {
          giveCards(move.targetPlayer, 2);
          events.push({ type: 'drewPenalty', player: move.targetPlayer, count: 2 });
          if (next.winner !== null) return finish();
        }
        break;

      case 'wildSwap':
      case 'tradeHands':
      case '7':
        if (
          move.type === 'play' &&
          (face.type !== '7' || next.options.sevenZero === 'on') &&
          move.targetPlayer !== undefined &&
          !next.eliminated[move.targetPlayer]
        ) {
          const target = move.targetPlayer;
          const temp = next.hands[actor];
          next.hands[actor] = next.hands[target];
          next.hands[target] = temp;
          events.push({ type: 'swapHands', player1: actor, player2: target });
        }
        break;

      case '0':
        if (next.options.sevenZero === 'on') {
          // Alle Hände rotieren um 1 in Spielrichtung
          const oldHands = [...next.hands];
          for (let i = 0; i < total; i++) {
            if (!next.eliminated[i]) {
              const src = getNextPlayer(i, (next.direction * -1) as 1 | -1, total, next.eliminated, 1);
              next.hands[i] = oldHands[src];
            }
          }
          events.push({ type: 'rotateHands', direction: next.direction });
        }
        break;

      default:
        break;
    }

    if (isSpinCard && next.winner === null) {
      // Spin-Karte: Wer sie gelegt hat, dreht jetzt am Rad (Zug `spin`).
      next.spinPending = actor;
      next.turn = actor;
      return finish();
    }
    if (
      next.doubleSpin &&
      !wasExtra &&
      move.type === 'play' &&
      fromSeat === undefined &&
      !partOfDouble &&
      stepCount === 1 &&
      turnFrom === actor &&
      next.pendingDraw === 0 &&
      next.rouletteVictim == null &&
      next.hands[actor].length > 0
    ) {
      // Doppel-Dreh: noch eine zweite Karte legen oder den Zug beenden (Zug `endTurn`).
      next.extraPlay = true;
      next.hasDrawn = false;
      return finish();
    }

    if (move.type === 'jumpIn') {
      // Beim Jump-In geht das Spiel ab dem Einwerfer weiter!
      next.turn = getNextPlayer(actor, next.direction, total, next.eliminated, 1);
    } else if (stepCount > 0) {
      next.turn = getNextPlayer(turnFrom, next.direction, total, next.eliminated, stepCount);
    }

    return finish();
  }

  return finish();
}

/** Füllt verborgene Informationen (fremde Hände und Nachziehstapel) für Bot-Simulationen auf. */
export function sampleHidden(view: UnoState, seat: number | 'spectator', rng: Rng): UnoState {
  const next = JSON.parse(JSON.stringify(view)) as UnoState;
  const targetSeat = typeof seat === 'number' ? seat : -1;

  // Bekannte Karten sammeln: Eigene Hand und Ablagestapel
  const knownCardIds = new Set<string>();
  if (targetSeat >= 0 && next.hands[targetSeat]) {
    for (const c of next.hands[targetSeat]) knownCardIds.add(c.id);
  }
  for (const c of next.discard) knownCardIds.add(c.id);

  // Vollständiges Deck der gewählten Variante erzeugen
  let fullDeck: UnoCard[];
  switch (next.options.variant) {
    case 'no-mercy':
      fullDeck = buildNoMercyDeck();
      break;
    case 'flip':
      fullDeck = buildFlipDeck();
      break;
    case 'all-wild':
      fullDeck = buildAllWildDeck();
      break;
    case 'attack':
      fullDeck = buildAttackDeck();
      break;
    case 'spin':
      fullDeck = buildSpinDeck();
      break;
    case 'junior':
      fullDeck = buildJuniorDeck();
      break;
    case 'classic':
    default:
      fullDeck = buildClassicDeck();
      break;
  }

  // Unbekannte Karten mischen
  const pool = rng.shuffle(fullDeck.filter((c) => !knownCardIds.has(c.id)));

  // Auf fremde Hände verteilen
  // Jede Karte passend zu dem, was man von ihr sieht (bei Flip die sichtbare Seite).
  const looks = (c: UnoCard, s: number, i: number) => JSON.stringify([maskCard(c, next.activeSide, s, i).front, maskCard(c, next.activeSide, s, i).back]);
  for (let s = 0; s < next.hands.length; s++) {
    if (s === targetSeat || next.winner !== null) continue;
    const seen = next.hands[s];
    next.hands[s] = [];
    for (let i = 0; i < seen.length; i++) {
      const wanted = JSON.stringify([seen[i]!.front, seen[i]!.back]);
      let at = -1;
      for (let k = pool.length - 1; k >= 0; k--) {
        if (looks(pool[k]!, s, i) === wanted) {
          at = k;
          break;
        }
      }
      const [c] = pool.splice(at >= 0 ? at : pool.length - 1, 1);
      if (c) next.hands[s].push(c);
    }
  }

  // Restlicher Pool wird zum Nachziehstapel
  next.stock = pool;
  next.rng = rng.state;
  return next;
}

/** Wie eine fremde Handkarte für die anderen aussieht (bei Flip bleibt die sichtbare Seite). */
function maskCard(c: UnoCard, side: UnoState['activeSide'], seat: number, index: number): UnoCard {
  return {
    id: `verdeckt-${seat}-${index}`,
    front: side === 'dark' ? { color: 'wild', type: 'wild' } : (c.back ?? { color: 'wild', type: 'wild' }),
    back: side === 'light' ? (c.back ?? { color: 'wild', type: 'wild' }) : { color: 'wild', type: 'wild' },
  } as UnoCard;
}

/** Sicht eines Spielers: verbirgt verdeckte Handkarten der Mitspieler. */
export function playerView(state: UnoState, seat: number | 'spectator'): UnoState {
  const isOver = state.winner !== null;
  const side = state.activeSide;

  return {
    ...state,
    rng: [0, 0, 0, 0],
    hands: state.hands.map((hand, idx) => {
      if (idx === seat || isOver) {
        return hand;
      }
      // Für Mitspieler: Karteninfo verbergen, aber bei Flip die Rückseite sichtbar lassen.
      // Auch die Kennung wird ersetzt: Sie wird vor dem Mischen fortlaufend vergeben und
      // verriete sonst, welche Karte es ist.
      return hand.map((c, i) => maskCard(c, side, idx, i));
    }),
    stock: Array.from({ length: state.stock.length }, (_, i) => ({
      id: `stock_${i}`,
      front: { color: 'wild', type: 'wild' },
    })),
  };
}

/** Ermittelt das Spielergebnis. */
export function result(state: UnoState): { kind: 'win'; winners: [number] } | null {
  if (state.winner !== null) {
    return { kind: 'win', winners: [state.winner] };
  }
  return null;
}
