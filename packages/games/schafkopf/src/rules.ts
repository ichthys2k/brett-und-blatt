import {
  canClaimRest,
  claimOrder,
  cardEyePoints,
  cardId,
  cardRank,
  cardSuit,
  createSchafkopfContract,
  dealUnknown,
  knownVoids,
  getActivePlayers,
  handToSeat,
  legalCards,
  nextDealerIndex,
  seatToHand,
  trickPoints,
  trickWinner,
  Rng,
  type EffectiveSuit,
  type RngState,
  type Actor,
  type CardId,
  type MoveResult,
  type Options,
  type PlayedCard,
  type Rank,
  type Result,
  type SeatId,
  type Suit,
  type Trick,
  type TrickContract,
  SUITS,
  trickGameEvents,
  parseDeckStyle,
  type DeckStyle,
} from '@brett-und-blatt/engine';

export type SchafkopfPhase =
  | 'bidding'
  | 'declare'
  | 'doubling'
  | 'play'
  | 'roundOver'
  | 'passedOut';

export type SchafkopfGameType =
  | 'sauspiel'
  | 'wenz'
  | 'solo'
  | 'geier'
  | 'farbwenz'
  | 'bettel'
  | 'ramsch';

export interface SchafkopfContract {
  gameType: SchafkopfGameType;
  calledSuit?: Suit; // Für Sauspiel (C, S, D)
  trumpSuit?: Suit; // Für Farbsolo / Farbwenz
  tout?: boolean;
}

export type SchafkopfMove =
  | { type: 'pass' }
  | { type: 'wantToPlay'; contractType: SchafkopfGameType }
  | { type: 'declare'; contract: SchafkopfContract }
  | { type: 'double' } // Stoßen
  | { type: 'skipDoubling' }
  | { type: 'play'; card: CardId }
  /** Alle restlichen Stiche gehören sicher diesem Platz (#2394); die Karten werden von selbst ausgespielt. */
  | { type: 'claimRest' }
  | { type: 'nextGame' };

export interface SchafkopfSummary {
  dealerSeat: number;
  declarerSeat: number | null;
  partnerSeat: number | null;
  contract: SchafkopfContract;
  declarerEyes: number;
  opponentEyes: number;
  won: boolean;
  scorePerPlayer: Record<number, number>;
  /** Gezählte Laufende (mit oder ohne, ab ruleVersion 6; 0 = unter der Mindestzahl). */
  laufende?: number;
  /** Schneider bzw. Schwarz in der Wertung (ab ruleVersion 6). */
  schneider?: boolean;
  schwarz?: boolean;
  /** Wert je Gegenspieler vor dem Solo-Faktor. */
  gamePoints?: number;
}

export interface SchafkopfState {
  playerCount: number; // 4
  totalGames: number;
  gameNumber: number;
  dealerSeat: number;
  activeSeats: number[]; // [0, 1, 2, 3]
  deckStyle: DeckStyle;
  sheet: 'long' | 'short';
  allowExtras: boolean;
  /**
   * Regelstand der Partie (verborgene Option `regelstand`): ab 7 wird in der Stoß-Runde auch der Partner gefragt und die
   * Gegenpartei ist mit 30 Augen schneiderfrei. Fehlt in Partien, die vorher begonnen wurden.
   */
  ruleSet?: number;
  doublingEnabled: boolean;
  ifAllPass: 'redeal' | 'ramsch';

  phase: SchafkopfPhase;
  hands: Record<number, CardId[]>;
  initialHands: Record<number, CardId[]>;

  // Bidding
  biddingTurn: number; // 0..3 (Vorhand bis Geber)
  bids: { seat: number; contractType: SchafkopfGameType }[];

  // Spielansage
  declarerSeat: number | null;
  partnerSeat: number | null; // Geheimer Partner im Sauspiel
  partnerRevealed: boolean; // Wird true, wenn Rufsau fällt
  contract: SchafkopfContract | null;

  // Stoß / Verdopplung
  multiplier: number; // 1, 2 oder 4
  doublers: number[];
  /** Plätze, die über das Stoßen schon entschieden haben (fehlt in älteren Spielständen). */
  doublingDone?: number[];
  /** Zweite Runde: die Spielpartei darf zurückstoßen (Retour). */
  retour?: boolean;

  // Kartenspiel
  currentTrick: Trick;
  completedTricks: { winner: number; cards: PlayedCard[]; points: number }[];
  declarerEyes: number;
  opponentEyes: number;
  leaderSeat: number;
  calledSuitPlayed: boolean; // Wurde die Ruffarbe schon angespielt?

  // Gesamtwertung
  scores: Record<number, number>;
  history: SchafkopfSummary[];
  /** Zufallsstrom zum Geben der nächsten Spiele (aus dem Seed; in Sichten genullt). */
  dealRng: RngState;
}

export const SCHAFKOPF_RANKS_LONG: Rank[] = [7, 8, 9, 10, 11, 12, 13, 1];
export const SCHAFKOPF_RANKS_SHORT: Rank[] = [9, 10, 11, 12, 13, 1];

export function createSchafkopfDeck(sheet: 'long' | 'short' = 'long'): CardId[] {
  const ranks = sheet === 'short' ? SCHAFKOPF_RANKS_SHORT : SCHAFKOPF_RANKS_LONG;
  const deck: CardId[] = [];
  for (const suit of SUITS) {
    for (const rank of ranks) {
      deck.push(cardId(suit, rank, 1));
    }
  }
  return deck;
}

export const CONTRACT_RANKS: Record<SchafkopfGameType, number> = {
  sauspiel: 1,
  ramsch: 1,
  bettel: 2,
  geier: 3,
  wenz: 3,
  farbwenz: 4,
  solo: 5,
};

// =============================================================================
// Setup & Lifecycle
// =============================================================================

export function setup(
  seats: number,
  options: Options = {},
  seed: string = 'schafkopf',
): SchafkopfState {
  const totalGames = Number(options.rounds || '12');
  const sheet = options.sheet === 'short' ? 'short' : 'long';
  const deckStyle = parseDeckStyle(options.deckStyle);
  const allowExtras = options.extras === 'all';
  const doublingEnabled = options.doubling !== 'false';
  const ifAllPass = options.ifAllPass === 'ramsch' ? 'ramsch' : 'redeal';

  const dealerSeat = 0;
  const activeSeats = [0, 1, 2, 3];

  const rng = Rng.fromSeed(seed);
  const deck = rng.shuffle(createSchafkopfDeck(sheet));
  const cardsPerPlayer = sheet === 'short' ? 6 : 8;

  const hands: Record<number, CardId[]> = {};
  const initialHands: Record<number, CardId[]> = {};
  for (let i = 0; i < 4; i++) {
    const h = deck.slice(i * cardsPerPlayer, (i + 1) * cardsPerPlayer);
    hands[i] = [...h];
    initialHands[i] = [...h];
  }

  const scores: Record<number, number> = {};
  for (let i = 0; i < 4; i++) scores[i] = 0;

  return {
    playerCount: 4,
    totalGames,
    gameNumber: 1,
    dealerSeat,
    activeSeats,
    deckStyle,
    sheet,
    allowExtras,
    ...(options.regelstand !== '6' ? { ruleSet: 7 } : {}),
    doublingEnabled,
    ifAllPass,

    phase: 'bidding',
    hands,
    initialHands,

    biddingTurn: 0,
    bids: [],

    declarerSeat: null,
    partnerSeat: null,
    partnerRevealed: false,
    contract: null,

    multiplier: 1,
    doublers: [],
    doublingDone: [],
    retour: false,

    currentTrick: [],
    completedTricks: [],
    declarerEyes: 0,
    opponentEyes: 0,
    leaderSeat: 1, // Vorhand (links vom Geber 0) spielt aus
    calledSuitPlayed: false,

    scores,
    history: [],
    dealRng: rng.state,
  };
}

export function currentPlayers(state: SchafkopfState): Actor[] {
  if (state.gameNumber > state.totalGames) {
    return [];
  }

  if (state.phase === 'roundOver' || state.phase === 'passedOut') {
    return [state.activeSeats[0]];
  }

  if (state.phase === 'bidding') {
    // Reihum ab Vorhand
    const seat = (state.dealerSeat + 1 + state.biddingTurn) % 4;
    return [seat];
  }

  if (state.phase === 'declare') {
    return state.declarerSeat !== null ? [state.declarerSeat] : [];
  }

  if (state.phase === 'doubling') {
    // Erst stößt die Gegenpartei, danach darf der Spieler zurückstoßen (Retour).
    if (state.retour) return state.declarerSeat !== null ? [state.declarerSeat] : [];
    const done = state.doublingDone ?? [];
    return doublingAsked(state).filter((s) => !done.includes(s));
  }

  if (state.phase === 'play') {
    if (state.currentTrick.length === 0) {
      return [state.leaderSeat];
    }
    const lastPlayer = state.currentTrick[state.currentTrick.length - 1].player;
    return [(lastPlayer + 1) % 4];
  }

  return [];
}

/**
 * Wer in der Stoß-Runde gefragt wird: alle außer dem Spieler. Stoßen darf nur die Gegenpartei; der verdeckte
 * Partner wird trotzdem gefragt und kann nur ablehnen, damit die Reihenfolge nichts über ihn verrät.
 */
function doublingAsked(state: SchafkopfState): number[] {
  // Vorher begonnene Partien (ohne `ruleSet`) fragen wie bisher nur die Gegenpartei, damit ihre Zugliste aufgeht.
  if (!state.ruleSet) return state.activeSeats.filter((s) => s !== state.declarerSeat && s !== state.partnerSeat);
  return state.activeSeats.filter((s) => s !== state.declarerSeat);
}

/** Rufbare Säue (C, S, D): keine eigene Sau und mindestens eine Farbkarte (kein Ober/Unter) der Farbe. */
export function callableSuits(hand: CardId[]): Suit[] {
  const result: Suit[] = [];
  for (const s of ['C', 'S', 'D'] as Suit[]) {
    const hasSau = hand.includes(cardId(s, 1));
    const hasColourCard = hand.some((c) => cardSuit(c) === s && cardRank(c) !== 1 && cardRank(c) !== 11 && cardRank(c) !== 12);
    if (!hasSau && hasColourCard) result.push(s);
  }
  return result;
}

export function legalMoves(state: SchafkopfState, actor: Actor): SchafkopfMove[] {
  if (actor === 'system' || state.gameNumber > state.totalGames) return [];
  const player = Number(actor);

  if (state.phase === 'roundOver' || state.phase === 'passedOut') {
    return [{ type: 'nextGame' }];
  }

  if (state.phase === 'bidding') {
    const currentSeat = (state.dealerSeat + 1 + state.biddingTurn) % 4;
    if (player !== currentSeat) return [];

    const moves: SchafkopfMove[] = [{ type: 'pass' }];
    if (callableSuits(state.hands[player] || []).length > 0) moves.push({ type: 'wantToPlay', contractType: 'sauspiel' });
    moves.push({ type: 'wantToPlay', contractType: 'wenz' });
    moves.push({ type: 'wantToPlay', contractType: 'solo' });
    if (state.allowExtras) {
      moves.push({ type: 'wantToPlay', contractType: 'geier' });
      moves.push({ type: 'wantToPlay', contractType: 'farbwenz' });
      moves.push({ type: 'wantToPlay', contractType: 'bettel' });
    }
    return moves;
  }

  if (state.phase === 'declare' && player === state.declarerSeat) {
    const moves: SchafkopfMove[] = [];
    const highestBid = state.bids.reduce(
      (max, b) => (CONTRACT_RANKS[b.contractType] > CONTRACT_RANKS[max] ? b.contractType : max),
      'sauspiel' as SchafkopfGameType,
    );

    const hand = state.hands[player] || [];

    if (highestBid === 'sauspiel') {
      // Rufbare Säue ermitteln: C, S, D (nicht H).
      // Regel: Spieler muss mindestens eine Karte dieser Farbe haben, darf die Sau aber nicht selbst haben!
      for (const s of callableSuits(hand)) {
        moves.push({ type: 'declare', contract: { gameType: 'sauspiel', calledSuit: s } });
      }
      // Falls keine Sau gerufen werden kann, Solo erlauben
      if (moves.length === 0) {
        for (const s of SUITS) {
          moves.push({ type: 'declare', contract: { gameType: 'solo', trumpSuit: s } });
        }
      }
    } else if (highestBid === 'wenz' || highestBid === 'geier') {
      moves.push({ type: 'declare', contract: { gameType: highestBid } });
      moves.push({ type: 'declare', contract: { gameType: highestBid, tout: true } });
    } else if (highestBid === 'bettel') {
      moves.push({ type: 'declare', contract: { gameType: 'bettel' } });
    } else if (highestBid === 'farbwenz') {
      for (const s of SUITS) {
        moves.push({ type: 'declare', contract: { gameType: 'farbwenz', trumpSuit: s } });
        moves.push({ type: 'declare', contract: { gameType: 'farbwenz', trumpSuit: s, tout: true } });
      }
    } else {
      // Solo
      for (const s of SUITS) {
        moves.push({ type: 'declare', contract: { gameType: 'solo', trumpSuit: s } });
        moves.push({ type: 'declare', contract: { gameType: 'solo', trumpSuit: s, tout: true } });
      }
    }
    return moves;
  }

  if (state.phase === 'doubling') {
    if (!currentPlayers(state).includes(player)) return [];
    if (!state.retour && player === state.partnerSeat) return [{ type: 'skipDoubling' }];
    return [{ type: 'double' }, { type: 'skipDoubling' }];
  }

  if (state.phase === 'play') {
    const current = currentPlayers(state);
    if (!current.includes(player)) return [];

    const hand = state.hands[player] || [];
    const contract = getContract(state);

    // Spezialfilter für Rufsau:
    // 1. Wenn die Ruffarbe angespielt wird, muss der Partner die Rufsau zugeben
    //    (Ausnahme Davonlaufen: >= 4 Karten der Farbe beim 1. Anspiel der Farbe).
    // 2. Schmierverbot: Die Rufsau darf nicht abgeworfen werden, solange die Ruffarbe noch nicht angespielt wurde.
    const isPartner = player === state.partnerSeat;
    const calledSau = state.contract?.calledSuit ? cardId(state.contract.calledSuit, 1) : null;

    const customFilter = (c: CardId, myHand: CardId[], trick: Trick): boolean => {
      if (!isPartner || !calledSau || state.contract?.gameType !== 'sauspiel') return true;

      // Schmierverbot:
      if (!state.calledSuitPlayed && c === calledSau && trick.length > 0) {
        const leadSuit = contract.effectiveSuit(trick[0].card);
        if (leadSuit !== state.contract.calledSuit) {
          // Die Rufsau darf nicht in eine andere Farbe geschmiert werden!
          return false;
        }
      }

      // Eigenes Anspiel der Ruffarbe: Solange sie noch nicht gespielt wurde, muss die Rufsau selbst fallen –
      // außer beim Davonlaufen (genug Karten der Farbe), dann darf eine kleine Karte der Farbe voraus. Erst ab Regelstand 7.
      if (state.ruleSet && trick.length === 0 && !state.calledSuitPlayed && c !== calledSau && myHand.includes(calledSau) && contract.effectiveSuit(c) === state.contract.calledSuit) {
        const cardsOfCalledSuit = myHand.filter((card) => contract.effectiveSuit(card) === state.contract?.calledSuit);
        return cardsOfCalledSuit.length >= (state.sheet === 'short' ? 3 : 4);
      }

      // Rufsau-Pflicht bei Anspiel der Ruffarbe:
      if (trick.length > 0) {
        const leadSuit = contract.effectiveSuit(trick[0].card);
        if (leadSuit === state.contract.calledSuit && myHand.includes(calledSau)) {
          // Prüfe Davonlaufen:
          const cardsOfCalledSuit = myHand.filter((card) => contract.effectiveSuit(card) === state.contract?.calledSuit);
          const minRun = state.sheet === 'short' ? 3 : 4;
          if (!state.calledSuitPlayed && cardsOfCalledSuit.length >= minRun) {
            // Davonlaufen erlaubt: beliebige Karte der Farbe
            return true;
          }
          // Sonst MUSS die Rufsau fallen!
          return c === calledSau;
        }
      }

      return true;
    };

    const validCards = legalCards(hand, state.currentTrick, contract, customFilter);
    const moves: SchafkopfMove[] = validCards.map((card) => ({ type: 'play', card }));
    // Zuletzt, damit Zeitablauf und „erster Zug“ eine Karte spielen.
    if (mayClaimRest(state, player)) moves.push({ type: 'claimRest' });
    return moves;
  }

  return [];
}

export function getContract(state: SchafkopfState): TrickContract {
  const c = state.contract || { gameType: 'sauspiel' as const };
  return createSchafkopfContract(c.gameType, c.trumpSuit ?? 'H');
}

/** Nur aus dem Wissen dieses Platzes (#2394). Bei Ramsch und Bettel will niemand „alle Stiche“. */
function mayClaimRest(state: SchafkopfState, player: number): boolean {
  const gameType = state.contract?.gameType;
  if (state.phase !== 'play' || !gameType || gameType === 'ramsch' || gameType === 'bettel') return false;
  if (state.currentTrick.length > 0 || state.leaderSeat !== player) return false;
  const gone = state.completedTricks.flatMap((t) => t.cards.map((c) => c.card));
  return canClaimRest(state.hands[player] ?? [], gone, createSchafkopfDeck(state.sheet), getContract(state));
}

/** Spielt das Spiel zu Ende: der Beanspruchende Trümpfe zuerst, die anderen ihre erste erlaubte Karte. */
function playOutClaim(state: SchafkopfState, claimer: number): SchafkopfState {
  let next = state;
  while (next.phase === 'play') {
    const actor = Number(currentPlayers(next)[0]);
    const cards = legalMoves(next, actor).flatMap((m) => (m.type === 'play' ? [m.card] : []));
    const card = actor === claimer ? claimOrder(cards, getContract(next))[0]! : cards[0]!;
    next = handlePlayCard(next, card, actor);
  }
  return next;
}

export function applyMove(state: SchafkopfState, actor: Actor, move: SchafkopfMove): MoveResult<SchafkopfState> {
  const player = Number(actor);
  const nextState = applySchafkopfMove(state, move, player);
  return { state: nextState, events: trickGameEvents(state, nextState, player, publicMove(move)) };
}

function applySchafkopfMove(state: SchafkopfState, move: SchafkopfMove, player: number): SchafkopfState {
  if (move.type === 'nextGame') {
    return advanceToNextGame(state);
  }

  if (state.phase === 'bidding') {
    const nextBids = move.type === 'wantToPlay' ? [...state.bids, { seat: player, contractType: move.contractType }] : state.bids;
    const nextTurn = state.biddingTurn + 1;

    if (nextTurn < 4) {
      return {
        ...state,
        biddingTurn: nextTurn,
        bids: nextBids,
      };
    }

    // Reizen beendet!
    if (nextBids.length === 0) {
      // Niemand will spielen
      if (state.ifAllPass === 'ramsch') {
        return {
          ...state,
          phase: 'play',
          contract: { gameType: 'ramsch' },
          declarerSeat: null,
          partnerSeat: null,
          leaderSeat: (state.dealerSeat + 1) % 4,
        };
      }
      return {
        ...state,
        phase: 'passedOut',
      };
    }

    // Höchstes Gebot ermitteln
    let bestBid = nextBids[0];
    for (let i = 1; i < nextBids.length; i++) {
      const b = nextBids[i];
      if (CONTRACT_RANKS[b.contractType] > CONTRACT_RANKS[bestBid.contractType]) {
        bestBid = b;
      }
    }

    return {
      ...state,
      biddingTurn: nextTurn,
      bids: nextBids,
      declarerSeat: bestBid.seat,
      phase: 'declare',
    };
  }

  if (move.type === 'declare' && state.phase === 'declare' && player === state.declarerSeat) {
    let partnerSeat: number | null = null;
    if (move.contract.gameType === 'sauspiel' && move.contract.calledSuit) {
      const calledSau = cardId(move.contract.calledSuit, 1);
      for (let s = 0; s < 4; s++) {
        if ((state.hands[s] || []).includes(calledSau)) {
          partnerSeat = s;
          break;
        }
      }
    }

    return {
      ...state,
      contract: move.contract,
      partnerSeat,
      phase: state.doublingEnabled ? 'doubling' : 'play',
      leaderSeat: (state.dealerSeat + 1) % 4,
    };
  }

  if (state.phase === 'doubling') {
    if (!currentPlayers(state).includes(player)) return state;
    if (state.retour) {
      // Retour: nur der Spieler, einmal
      return {
        ...state,
        multiplier: move.type === 'double' ? state.multiplier * 2 : state.multiplier,
        doublers: move.type === 'double' ? [...state.doublers, player] : state.doublers,
        phase: 'play',
      };
    }
    if (move.type === 'double' && player !== state.partnerSeat) {
      // Gestoßen: die Spielpartei darf zurückstoßen
      return {
        ...state,
        multiplier: state.multiplier * 2,
        doublers: [...state.doublers, player],
        doublingDone: [...(state.doublingDone ?? []), player],
        retour: true,
      };
    }
    const done = [...(state.doublingDone ?? []), player];
    if (doublingAsked(state).every((s) => done.includes(s))) {
      return { ...state, doublingDone: done, phase: 'play' };
    }
    return { ...state, doublingDone: done };
  }

  if (move.type === 'claimRest') {
    return mayClaimRest(state, player) ? playOutClaim(state, player) : state;
  }

  if (move.type === 'play' && state.phase === 'play') {
    return handlePlayCard(state, move.card, player);
  }

  return state;
}

function handlePlayCard(state: SchafkopfState, card: CardId, player: number): SchafkopfState {
  const hand = state.hands[player] || [];
  const nextHand = hand.filter((c) => c !== card);
  const nextTrick: Trick = [...state.currentTrick, { player, card }];
  const nextHands = { ...state.hands, [player]: nextHand };

  const contract = getContract(state);
  let calledSuitPlayed = state.calledSuitPlayed;
  let partnerRevealed = state.partnerRevealed;

  if (state.contract?.gameType === 'sauspiel' && state.contract.calledSuit) {
    const calledSau = cardId(state.contract.calledSuit, 1);
    if (card === calledSau) {
      partnerRevealed = true;
    }
    if (nextTrick.length === 1 && contract.effectiveSuit(card) === state.contract.calledSuit) {
      calledSuitPlayed = true;
    }
  }

  if (nextTrick.length < 4) {
    return {
      ...state,
      hands: nextHands,
      currentTrick: nextTrick,
      calledSuitPlayed,
      partnerRevealed,
    };
  }

  // Stich vollständig
  const winnerSlot = trickWinner(nextTrick, contract);
  const winnerSeat = winnerSlot.player;
  const points = trickPoints(nextTrick);

  const isDeclarerParty =
    state.contract?.gameType === 'ramsch'
      ? false
      : winnerSeat === state.declarerSeat || winnerSeat === state.partnerSeat;

  const nextDeclarerEyes = state.declarerEyes + (isDeclarerParty ? points : 0);
  const nextOpponentEyes = state.opponentEyes + (!isDeclarerParty ? points : 0);

  const nextCompleted = [
    ...state.completedTricks,
    { winner: winnerSeat, cards: nextTrick, points },
  ];

  const totalTricksNeeded = state.sheet === 'short' ? 6 : 8;
  // Bettel ist mit dem ersten Stich des Spielers verloren, Tout mit dem ersten Stich der Gegner –
  // dann wird nicht weitergespielt.
  const decided =
    (state.contract?.gameType === 'bettel' && winnerSeat === state.declarerSeat) ||
    (state.contract?.tout === true && winnerSeat !== state.declarerSeat);

  if (nextCompleted.length === totalTricksNeeded || decided) {
    return finishGame({
      ...state,
      hands: nextHands,
      currentTrick: [],
      completedTricks: nextCompleted,
      declarerEyes: nextDeclarerEyes,
      opponentEyes: nextOpponentEyes,
      calledSuitPlayed,
      partnerRevealed: true,
    });
  }

  return {
    ...state,
    hands: nextHands,
    currentTrick: [],
    completedTricks: nextCompleted,
    declarerEyes: nextDeclarerEyes,
    opponentEyes: nextOpponentEyes,
    leaderSeat: winnerSeat,
    calledSuitPlayed,
    partnerRevealed,
  };
}

/** Mindestzahl Laufender je Spielart: Wenz und Geier ab 2, sonst ab 3. */
export function minLaufende(gameType: SchafkopfGameType): number {
  return gameType === 'wenz' || gameType === 'geier' ? 2 : 3;
}

/**
 * Laufende: die lückenlos höchsten Trümpfe, die eine Partei zu Spielbeginn hielt („mit“), bzw. die
 * ihr fehlten („ohne“) – gezählt wird ab der Mindestzahl, sonst 0. Die spielende Partei ist der
 * Spieler mit seinem Partner (Sauspiel) bzw. der Solist.
 */
export function countLaufende(state: SchafkopfState): number {
  const gameType = state.contract?.gameType;
  if (!gameType || gameType === 'ramsch' || gameType === 'bettel') return 0;
  const contract = getContract(state);
  const trumps = createSchafkopfDeck(state.sheet)
    .filter((c) => contract.isTrump(c))
    .sort((a, b) => contract.cardPower(b) - contract.cardPower(a));
  const party = new Set<CardId>();
  for (const seat of [state.declarerSeat, state.partnerSeat]) {
    if (seat !== null) for (const c of state.initialHands[seat] ?? []) party.add(c);
  }
  if (trumps.length === 0) return 0;
  const withTop = party.has(trumps[0]!);
  let n = 0;
  while (n < trumps.length && party.has(trumps[n]!) === withTop) n++;
  return n >= minLaufende(gameType) ? n : 0;
}

function finishGame(state: SchafkopfState): SchafkopfState {
  const isRamsch = state.contract?.gameType === 'ramsch';
  const declarer = state.declarerSeat ?? 0;
  const partner = state.partnerSeat;
  const isSauspiel = state.contract?.gameType === 'sauspiel';

  let won = false;
  let laufende = 0;
  let schneider = false;
  let schwarz = false;
  let gamePoints = 0;
  const scoreDiffs: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };

  if (isRamsch) {
    // Wer die meisten Augen hat, verliert und zahlt an die 3 anderen
    const playerEyes: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
    for (const t of state.completedTricks) {
      playerEyes[t.winner] += t.points;
    }
    const maxEyes = Math.max(...Object.values(playerEyes));
    const first = state.completedTricks[0]?.winner;
    const marcher = first !== undefined && state.completedTricks.every((t) => t.winner === first) ? first : undefined;
    if (marcher !== undefined) {
      // Durchmarsch: alle Stiche an einen Platz, er gewinnt
      for (let s = 0; s < 4; s++) scoreDiffs[s] = s === marcher ? 30 : -10;
    } else {
      // Die meisten Augen verlieren und teilen sich die 30 Punkte (Gleichstand: alle mit dem Höchstwert)
      const losers = [0, 1, 2, 3].filter((s) => playerEyes[s] === maxEyes);
      for (let s = 0; s < 4; s++) {
        if (losers.length === 4) scoreDiffs[s] = 0;
        else scoreDiffs[s] = losers.includes(s) ? -30 / losers.length : 30 / (4 - losers.length);
      }
    }
  } else {
    // Bettel: kein einziger Stich; Tout: alle Stiche (zählt doppelt); sonst 61 Augen.
    const declarerTricks = state.completedTricks.filter((t) => t.winner === declarer).length;
    const bettel = state.contract?.gameType === 'bettel';
    const tout = state.contract?.tout === true;
    if (bettel) won = declarerTricks === 0;
    else if (tout) won = declarerTricks === state.completedTricks.length;
    else won = state.declarerEyes >= 61;
    const baseVal = isSauspiel ? 10 : 50;

    // Zuschläge je 10: jeder Laufende (ab 3, Wenz und Geier ab 2), Schneider (Verlierer ≤ 30 Augen),
    // Schwarz (Verlierer ohne Stich, zusätzlich zum Schneider). Bettel kennt keine Zuschläge,
    // beim Tout zählen nur die Laufenden (und das Ganze doppelt).
    laufende = bettel ? 0 : countLaufende(state);
    const partyTricks = state.completedTricks.filter((t) => t.winner === declarer || (partner !== null && t.winner === partner)).length;
    schneider = !bettel && !tout && (won ? (state.ruleSet ? state.opponentEyes < 30 : state.opponentEyes <= 30) : state.declarerEyes <= 30);
    schwarz = !bettel && !tout && (won ? partyTricks === state.completedTricks.length : partyTricks === 0);
    const bonus = 10 * (laufende + Number(schneider) + Number(schwarz));
    gamePoints = (baseVal + bonus) * (tout ? 2 : 1) * state.multiplier;

    if (isSauspiel) {
      for (let s = 0; s < 4; s++) {
        if (s === declarer || s === partner) {
          scoreDiffs[s] = won ? gamePoints : -gamePoints;
        } else {
          scoreDiffs[s] = won ? -gamePoints : gamePoints;
        }
      }
    } else {
      // Solo: Solist gegen 3
      for (let s = 0; s < 4; s++) {
        if (s === declarer) {
          scoreDiffs[s] = won ? 3 * gamePoints : -3 * gamePoints;
        } else {
          scoreDiffs[s] = won ? -gamePoints : gamePoints;
        }
      }
    }
  }

  const nextScores = { ...state.scores };
  for (let s = 0; s < 4; s++) {
    nextScores[s] += scoreDiffs[s];
  }

  const summary: SchafkopfSummary = {
    dealerSeat: state.dealerSeat,
    declarerSeat: state.declarerSeat,
    partnerSeat: state.partnerSeat,
    contract: state.contract || { gameType: 'sauspiel' },
    declarerEyes: state.declarerEyes,
    opponentEyes: state.opponentEyes,
    won,
    scorePerPlayer: scoreDiffs,
    ...(isRamsch ? {} : { laufende, schneider, schwarz, gamePoints }),
  };

  return {
    ...state,
    phase: 'roundOver',
    scores: nextScores,
    history: [...state.history, summary],
  };
}

function advanceToNextGame(state: SchafkopfState): SchafkopfState {
  const nextGameNum = state.gameNumber + 1;
  const nextDealer = nextDealerIndex(state.dealerSeat, 4);

  const rng = new Rng(state.dealRng);
  const deck = rng.shuffle(createSchafkopfDeck(state.sheet));

  const cardsPerPlayer = state.sheet === 'short' ? 6 : 8;
  const hands: Record<number, CardId[]> = {};
  const initialHands: Record<number, CardId[]> = {};
  for (let i = 0; i < 4; i++) {
    const h = deck.slice(i * cardsPerPlayer, (i + 1) * cardsPerPlayer);
    hands[i] = [...h];
    initialHands[i] = [...h];
  }

  return {
    ...state,
    dealRng: rng.state,
    gameNumber: nextGameNum,
    dealerSeat: nextDealer,
    phase: 'bidding',
    hands,
    initialHands,
    biddingTurn: 0,
    bids: [],
    declarerSeat: null,
    partnerSeat: null,
    partnerRevealed: false,
    contract: null,
    multiplier: 1,
    doublers: [],
    doublingDone: [],
    retour: false,
    currentTrick: [],
    completedTricks: [],
    declarerEyes: 0,
    opponentEyes: 0,
    leaderSeat: (nextDealer + 1) % 4,
    calledSuitPlayed: false,
  };
}

// =============================================================================
// PlayerView & SampleHidden
// =============================================================================

export function playerView(state: SchafkopfState, seat: SeatId | 'spectator'): SchafkopfState {
  const player = typeof seat === 'number' ? seat : -1;

  const maskedHands: Record<number, CardId[]> = {};
  for (let s = 0; s < 4; s++) {
    if (s === player) {
      maskedHands[s] = state.hands[s] || [];
    } else {
      const count = (state.hands[s] || []).length;
      maskedHands[s] = Array.from({ length: count }, () => 'back');
    }
  }

  // Den Partner kennt nur der Partner selbst, bis die Rufsau fällt!
  // Auch der Rufer kennt ihn nicht!
  const partnerVisible = state.partnerRevealed || player === state.partnerSeat || state.phase === 'roundOver';

  // Die Ausgangsblätter der anderen bleiben bis zum Rundenende verdeckt.
  const initialHands: Record<number, CardId[]> = {};
  for (let s = 0; s < 4; s++) {
    initialHands[s] = s === player || state.phase === 'roundOver' ? [...(state.initialHands[s] || [])] : [];
  }

  // Die Augen der Parteien würden zeigen, wem ein Stich gutgeschrieben wird: im Sauspiel erst, wenn der Partner bekannt ist.
  const eyesOpen = partnerVisible || state.contract?.gameType !== 'sauspiel';

  return {
    ...state,
    hands: maskedHands,
    initialHands,
    partnerSeat: partnerVisible ? state.partnerSeat : null,
    declarerEyes: eyesOpen ? state.declarerEyes : 0,
    opponentEyes: eyesOpen ? state.opponentEyes : 0,
    dealRng: [0, 0, 0, 0],
  };
}

export function sampleHidden(view: SchafkopfState, seat: SeatId, rng: Rng): SchafkopfState {
  const knownCards = new Set<CardId>();
  for (const c of view.hands[seat] || []) {
    if (c !== 'back') knownCards.add(c);
  }
  for (const t of view.completedTricks) {
    for (const pc of t.cards) knownCards.add(pc.card);
  }
  for (const pc of view.currentTrick) {
    knownCards.add(pc.card);
  }

  const allCards = createSchafkopfDeck(view.sheet);
  const unknown = allCards.filter((c) => !knownCards.has(c));
  const needs = new Map<number, number>();
  for (let s = 0; s < 4; s++) if (s !== seat) needs.set(s, (view.hands[s] || []).filter((c) => c === 'back').length);
  // Wer eine Farbe nicht bedient hat, besitzt von ihr keine Karte mehr.
  const contract = getContract(view);
  const voids = view.phase === 'play' && view.contract ? knownVoids(view.completedTricks, view.currentTrick, contract) : new Map<number, Set<EffectiveSuit>>();
  const dealt = dealUnknown(unknown, needs, voids, contract, rng);

  const sampledHands: Record<number, CardId[]> = {};
  for (let s = 0; s < 4; s++) {
    if (s === seat) {
      sampledHands[s] = [...(view.hands[s] || [])];
    } else {
      const fill = [...(dealt.get(s) ?? [])];
      sampledHands[s] = (view.hands[s] || []).map((c) => (c === 'back' ? fill.pop()! : c));
    }
  }

  placeCalledSau(view, seat, sampledHands, voids, contract, rng);

  // Verborgene Augen (Sauspiel mit unbekanntem Partner) aus den Stichen nachrechnen: Partner ist, wer die Rufsau hält.
  let eyes: Partial<Pick<SchafkopfState, 'declarerEyes' | 'opponentEyes'>> = {};
  const calledSuit = view.contract?.gameType === 'sauspiel' ? view.contract.calledSuit : undefined;
  if (calledSuit && view.phase === 'play' && !view.partnerRevealed && view.partnerSeat === null) {
    const partner = [0, 1, 2, 3].find((s) => sampledHands[s]!.includes(cardId(calledSuit, 1)));
    const own = (winner: number) => winner === view.declarerSeat || winner === partner;
    eyes = {
      declarerEyes: view.completedTricks.reduce((sum, t) => sum + (own(t.winner) ? t.points : 0), 0),
      opponentEyes: view.completedTricks.reduce((sum, t) => sum + (own(t.winner) ? 0 : t.points), 0),
    };
  }

  return {
    ...view,
    hands: sampledHands,
    ...eyes,
  };
}

/**
 * Die gerufene Sau liegt beim Partner, nie beim Spieler (SPL-4-5): Landet sie in der Stichprobe an einem
 * anderen Platz, wird sie mit einer unbekannten Karte des Partner-Kandidaten getauscht.
 */
function placeCalledSau(
  view: SchafkopfState,
  seat: number,
  hands: Record<number, CardId[]>,
  voids: Map<number, Set<EffectiveSuit>>,
  contract: ReturnType<typeof getContract>,
  rng: Rng,
): void {
  const suit = view.contract?.gameType === 'sauspiel' ? view.contract.calledSuit : undefined;
  if (!suit || view.declarerSeat === null) return;
  const sau = cardId(suit, 1);
  const holder = [0, 1, 2, 3].find((s) => hands[s]!.includes(sau));
  // Schon gespielt, oder die eigene Sau (dann ist alles bekannt)
  if (holder === undefined || holder === seat) return;
  const candidates = view.partnerSeat !== null ? [view.partnerSeat] : [0, 1, 2, 3].filter((s) => s !== view.declarerSeat && s !== seat);
  if (candidates.includes(holder)) return;
  const unknownIn = (s: number) => (view.hands[s] || []).map((c, i) => (c === 'back' ? i : -1)).filter((i) => i >= 0);
  const sauAt = hands[holder]!.indexOf(sau);
  if (!unknownIn(holder).includes(sauAt)) return;
  for (const target of rng.shuffle(candidates)) {
    if (voids.get(target)?.has(contract.effectiveSuit(sau))) continue;
    for (const i of rng.shuffle(unknownIn(target))) {
      const other = hands[target]![i]!;
      if (voids.get(holder)?.has(contract.effectiveSuit(other))) continue;
      hands[target]![i] = sau;
      hands[holder]![sauAt] = other;
      return;
    }
  }
}

export function result(state: SchafkopfState): Result | null {
  if (state.gameNumber > state.totalGames) {
    const playerScores = Object.entries(state.scores).map(([p, s]) => ({
      player: Number(p),
      score: s,
    }));
    playerScores.sort((a, b) => b.score - a.score);
    const topScore = playerScores[0].score;
    const winners = playerScores.filter((p) => p.score === topScore).map((p) => p.player);

    if (winners.length === 1) {
      return { kind: 'win', winners: [winners[0]] };
    }
    return { kind: 'draw' };
  }
  return null;
}

/** Der Zug für die Ereignisse: Die gerufene Sau bleibt geheim. */
function publicMove(move: SchafkopfMove): { type: string; card?: CardId; [key: string]: unknown } {
  if (move.type === 'declare') return { type: 'declare', contract: { gameType: move.contract.gameType, tout: move.contract.tout } };
  return move as { type: string; card?: CardId };
}
