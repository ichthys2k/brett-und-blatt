import {
  canClaimRest,
  claimOrder,
  winsAllTricks,
  cardEyePoints,
  cardId,
  cardRank,
  cardSuit,
  createDokoContract,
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

export type DokoPhase =
  | 'reservations'
  | 'chooseSolo'
  | 'play'
  | 'roundOver';

export type DokoContractType =
  | 'normal'
  | 'hochzeit'
  | 'damensolo'
  | 'bubensolo'
  | 'farbsolo'
  | 'fleischlos';

export interface DokoContract {
  type: DokoContractType;
  trumpSuit?: Suit; // Für Farbsolo
  soloist?: number;
  /** Pflichtsolo (das erste Solo eines Spielers in der Serie, nur mit Option „Pflichtsolo“). */
  mandatory?: boolean;
}

export type DokoAnnouncement = 're' | 'kontra' | 'no90' | 'no60' | 'no30' | 'schwarz';

export type DokoMove =
  | { type: 'healthy' }
  | { type: 'reservation' }
  | { type: 'chooseContract'; contract: DokoContract }
  | { type: 'announce'; call: DokoAnnouncement }
  | { type: 'play'; card: CardId }
  /** Alle restlichen Stiche gehören sicher diesem Platz (#2394); die Karten werden von selbst ausgespielt. */
  | { type: 'claimRest' }
  | { type: 'nextGame' };

export interface DokoSummary {
  dealerSeat: number;
  contract: DokoContract;
  reTeam: number[];
  reEyes: number;
  kontraEyes: number;
  won: boolean; // Hat Re gewonnen?
  points: number;
  scorePerPlayer: Record<number, number>;
  /** War es ein Pflichtsolo (zählt nicht als Spiel der Serie, der Geber bleibt)? */
  mandatory?: boolean;
  /** Wurde der Solist vorgeführt (musste spielen, weil die Serie sonst zu Ende ginge)? */
  forced?: boolean;
  /** Keine Partei hat ihr abgesagtes Ziel erreicht (TSR 7.1.3); `points` zählt dann aus Sicht von Re. */
  noWinner?: boolean;
  /** Ansagen und Absagen des Spiels (ab ruleVersion 5). */
  calls?: { team: 're' | 'kontra'; call: DokoAnnouncement }[];
  /** Sonderpunkte je Partei inklusive „Gegen die Alten“ (nur Normalspiel und Hochzeit mit Partner). */
  extra?: { re: number; kontra: number };
  /** Spielzettel (#2338): jeder einzelne Punkt mit Partei und Grund; fehlt in älteren Spielständen. */
  items?: DokoScoreItem[];
}

export interface DokoScoreItem {
  team: 're' | 'kontra';
  label: string;
  points: number;
}

export interface DokoState {
  playerCount: number; // 4 oder 5
  totalGames: number;
  gameNumber: number;
  dealerSeat: number;
  activeSeats: number[]; // 4 aktive Plätze
  deckStyle: DeckStyle;
  mandatorySolo: boolean;
  /** Plätze, die ihr Pflichtsolo in dieser Serie schon gespielt haben. */
  mandatoryDone?: number[];
  /** Vorführung: Dieser Platz muss im laufenden Spiel sein Pflichtsolo spielen. */
  forcedSeat?: number | null;

  phase: DokoPhase;
  hands: Record<number, CardId[]>;

  // Vorbehalte
  reservationTurn: number; // 0..3
  reservations: { seat: number; isSolo: boolean }[];
  contract: DokoContract;

  // Teams & Hochzeit
  reTeam: number[]; // Wer ist Re?
  revealedRe: number[]; // Wer ist öffentlich als Re bekannt?
  hochzeitSeat: number | null; // Sitzplatz des Hochzeiters
  hochzeitTrickCount: number;

  // Ansagen je Team
  /** `late`: Re/Kontra nur als Erwiderung rechtzeitig, danach keine Absagen dieser Partei (TSR 6.4.4). */
  announcements: { seat: number; team: 're' | 'kontra'; call: DokoAnnouncement; late?: boolean }[];

  // Stichspiel
  currentTrick: Trick;
  completedTricks: { winner: number; cards: PlayedCard[]; points: number }[];
  reEyes: number;
  kontraEyes: number;
  leaderSeat: number;

  // Sonderpunkte (werden am Spielende aus den Stichen berechnet)
  reExtraPoints: number;
  kontraExtraPoints: number;

  // Gesamtstände
  scores: Record<number, number>;
  history: DokoSummary[];
  /** Zufallsstrom zum Geben der nächsten Spiele (aus dem Seed; in Sichten genullt). */
  dealRng: RngState;
}

export const DOKO_RANKS: Rank[] = [9, 10, 11, 12, 13, 1];

export function createDokoDeck(): CardId[] {
  const deck: CardId[] = [];
  for (let copy = 1; copy <= 2; copy++) {
    for (const suit of SUITS) {
      for (const rank of DOKO_RANKS) {
        deck.push(cardId(suit, rank, copy));
      }
    }
  }
  return deck;
}

// =============================================================================
// Setup & Lifecycle
// =============================================================================

export function setup(
  seats: number,
  options: Options = {},
  seed: string = 'doppelkopf',
): DokoState {
  const tablePlayers = seats;
  const totalGames = Number(options.rounds || '12');
  const deckStyle = parseDeckStyle(options.deckStyle);
  const mandatorySolo = options.mandatorySolo === 'true';

  const dealerSeat = 0;
  const activeSeats = getActivePlayers(dealerSeat, tablePlayers, 4);

  const rng = Rng.fromSeed(seed);
  const deck = rng.shuffle(createDokoDeck());

  const hands: Record<number, CardId[]> = {};
  for (let i = 0; i < 4; i++) {
    const seat = activeSeats[i];
    hands[seat] = deck.slice(i * 12, (i + 1) * 12);
  }

  // Re-Team ermitteln (wer die Kreuz-Damen hält)
  const reTeam: number[] = [];
  for (const s of activeSeats) {
    const h = hands[s] || [];
    if (h.some((c) => cardSuit(c) === 'C' && cardRank(c) === 12)) {
      reTeam.push(s);
    }
  }

  const scores: Record<number, number> = {};
  for (let i = 0; i < tablePlayers; i++) scores[i] = 0;

  const state: DokoState = {
    playerCount: tablePlayers,
    totalGames,
    gameNumber: 1,
    dealerSeat,
    activeSeats,
    deckStyle,
    mandatorySolo,

    phase: 'reservations',
    hands,

    reservationTurn: 0,
    reservations: [],
    contract: { type: 'normal' },

    reTeam,
    revealedRe: [],
    hochzeitSeat: null,
    hochzeitTrickCount: 0,

    announcements: [],

    currentTrick: [],
    completedTricks: [],
    reEyes: 0,
    kontraEyes: 0,
    leaderSeat: activeSeats[0],

    reExtraPoints: 0,
    kontraExtraPoints: 0,

    scores,
    history: [],
    dealRng: rng.state,
  };
  return mandatorySolo ? applyVorfuehrung({ ...state, mandatoryDone: [], forcedSeat: null }) : state;
}

// =============================================================================
// Pflichtsolo (DDV-Turnierregel als Option)
// =============================================================================

/** Plätze, die ihr Pflichtsolo in dieser Serie noch spielen müssen. */
export function owingSolo(state: DokoState): number[] {
  if (!state.mandatorySolo) return [];
  const done = new Set(state.mandatoryDone ?? []);
  return Array.from({ length: state.playerCount }, (_, i) => i).filter((s) => !done.has(s));
}

/**
 * Vorführung: Bleiben nicht mehr Spiele übrig, als Spieler ein Pflichtsolo schulden, muss der
 * erste Schuldner am Tisch (ab Vorhand) sein Solo jetzt spielen. Die Vorbehaltsabfrage entfällt.
 */
function applyVorfuehrung(state: DokoState): DokoState {
  const owing = owingSolo(state);
  const remaining = state.totalGames - state.gameNumber + 1;
  if (owing.length === 0 || owing.length < remaining) return { ...state, forcedSeat: null };
  const forced = state.activeSeats.find((s) => owing.includes(s));
  if (forced === undefined) return { ...state, forcedSeat: null };
  return {
    ...state,
    forcedSeat: forced,
    phase: 'chooseSolo',
    reservationTurn: 4,
    reservations: [{ seat: forced, isSolo: true }],
  };
}

export function currentPlayers(state: DokoState): Actor[] {
  if (seriesOver(state)) {
    return [];
  }

  if (state.phase === 'roundOver') {
    return [state.activeSeats[0]];
  }

  if (state.phase === 'reservations') {
    const seat = state.activeSeats[state.reservationTurn];
    return [seat];
  }

  if (state.phase === 'chooseSolo') {
    return state.reservations.length > 0 ? [state.reservations[0].seat] : [];
  }

  if (state.phase === 'play') {
    // Der Spieler am Zug für 'play'
    const playSeat =
      state.currentTrick.length === 0
        ? state.leaderSeat
        : state.activeSeats[(seatToHand(state.currentTrick[state.currentTrick.length - 1].player, state.activeSeats) + 1) % 4];

    return [playSeat];
  }

  return [];
}

export function legalMoves(state: DokoState, actor: Actor): DokoMove[] {
  if (actor === 'system' || seriesOver(state)) return [];
  const player = Number(actor);

  if (state.phase === 'roundOver') {
    return [{ type: 'nextGame' }];
  }

  if (state.phase === 'reservations') {
    const currentSeat = state.activeSeats[state.reservationTurn];
    if (player !== currentSeat) return [];

    const moves: DokoMove[] = [{ type: 'healthy' }];
    moves.push({ type: 'reservation' });
    return moves;
  }

  if (state.phase === 'chooseSolo' && state.reservations[0]?.seat === player) {
    const moves: DokoMove[] = [];
    const hand = state.hands[player] || [];
    const hasBothQueens = hand.filter((c) => cardSuit(c) === 'C' && cardRank(c) === 12).length === 2;

    if (hasBothQueens && state.forcedSeat == null) {
      moves.push({ type: 'chooseContract', contract: { type: 'hochzeit', soloist: player } });
    }
    moves.push({ type: 'chooseContract', contract: { type: 'damensolo', soloist: player } });
    moves.push({ type: 'chooseContract', contract: { type: 'bubensolo', soloist: player } });
    moves.push({ type: 'chooseContract', contract: { type: 'fleischlos', soloist: player } });
    for (const s of SUITS) {
      moves.push({ type: 'chooseContract', contract: { type: 'farbsolo', trumpSuit: s, soloist: player } });
    }
    return moves;
  }

  if (state.phase === 'play') {
    const playSeat =
      state.currentTrick.length === 0
        ? state.leaderSeat
        : state.activeSeats[(seatToHand(state.currentTrick[state.currentTrick.length - 1].player, state.activeSeats) + 1) % 4];

    if (player !== playSeat) return [];

    const moves: DokoMove[] = [];
    const hand = state.hands[player] || [];
    const handCount = hand.length;

    // 1. Ansagen und Absagen (Fristen nach TSR 6, siehe `announcementOptions`)
    for (const call of announcementOptions(state, player)) moves.push({ type: 'announce', call });

    // 2. Karte spielen
    const contract = getContract(state);
    const validCards = legalCards(hand, state.currentTrick, contract);
    for (const card of validCards) {
      moves.push({ type: 'play', card });
    }

    // Zuletzt, damit Zeitablauf und „erster Zug“ eine Karte spielen.
    if (mayClaimRest(state, player)) moves.push({ type: 'claimRest' });
    return moves;
  }

  return [];
}

// =============================================================================
// Ansagen und Absagen (DDV-Turnierspielregeln, Abschnitt 6)
// =============================================================================

/** Mindestzahl Karten auf der Hand für eine An- bzw. Absage (TSR 6.2.2, 6.3.4). */
export const CALL_MIN_CARDS: Record<DokoAnnouncement, number> = { re: 11, kontra: 11, no90: 10, no60: 9, no30: 8, schwarz: 7 };

/** Die Absagen in ihrer Reihenfolge; jede schließt die vorigen ein. */
export const ABSAGEN: DokoAnnouncement[] = ['no90', 'no60', 'no30', 'schwarz'];

/**
 * Verschiebung der Fristen: Bei einer Hochzeit sind Ansagen erst nach dem Klärungsstich erlaubt;
 * ist das der 2. (3.) Stich, verringert sich die nötige Kartenzahl um 1 (2) (TSR 4.4.4, 6.4.2).
 * `null` heißt: noch keine Ansage möglich.
 */
export function announcementOffset(state: DokoState): number | null {
  if (state.contract.type !== 'hochzeit') return 0;
  if (state.reTeam.length >= 2) return Math.max(0, state.hochzeitTrickCount - 1);
  return state.hochzeitTrickCount >= 3 ? 2 : null;
}

/**
 * Erlaubte An- und Absagen eines Platzes. Fristen hängen nur an der eigenen Kartenzahl, die sich
 * allein durch eigene Züge ändert; deshalb genügt es, sie am eigenen Zug anzubieten (vor der
 * Karte, mehrere nacheinander möglich): Der späteste erlaubte Zeitpunkt liegt immer dort.
 * - Re/Kontra mit mindestens 11 Karten, als Erwiderung mit einer Karte weniger, als die letzte
 *   An- oder Absage der Gegenpartei brauchte (TSR 6.4.4).
 * - Absagen nur nach eigener rechtzeitiger Ansage, stufenweise (Überspringen = mehrere Absagen
 *   im selben Zug, solange die Frist der übersprungenen Stufe läuft, TSR 6.4.3).
 */
export function announcementOptions(state: DokoState, player: number): DokoAnnouncement[] {
  const offset = announcementOffset(state);
  if (offset === null) return [];
  const cards = (state.hands[player] || []).length + offset;
  const team: 're' | 'kontra' = state.reTeam.includes(player) ? 're' : 'kontra';
  const mine = state.announcements.filter((a) => a.team === team);
  const theirs = state.announcements.filter((a) => a.team !== team);
  if (mine.length === 0) {
    const replyMin = theirs.length > 0 ? Math.min(...theirs.map((a) => CALL_MIN_CARDS[a.call])) - 1 : Infinity;
    return cards >= CALL_MIN_CARDS[team] || cards >= replyMin ? [team] : [];
  }
  if (mine.some((a) => a.late)) return [];
  const next = ABSAGEN[mine.filter((a) => ABSAGEN.includes(a.call)).length];
  return next !== undefined && cards >= CALL_MIN_CARDS[next] ? [next] : [];
}

export function getContract(state: DokoState): TrickContract {
  const c = state.contract;
  const contractType = c.type === 'hochzeit' ? 'normal' : c.type;
  return createDokoContract(contractType, c.trumpSuit ?? 'D');
}

const isCharlie = (card: CardId) => cardSuit(card) === 'C' && cardRank(card) === 11;

/**
 * Nur aus dem Wissen dieses Platzes (#2394). Zusätzlich darf das Ergebnis nicht davon abhängen, was die
 * anderen abwerfen: keine An- oder Absage mehr möglich und kein Stich mit 40 Augen (Doppelkopf) mehr.
 */
function mayClaimRest(state: DokoState, player: number): boolean {
  if (state.phase !== 'play' || state.currentTrick.length > 0 || state.leaderSeat !== player) return false;
  const hand = state.hands[player] ?? [];
  // Die letzte Absage (schwarz, auch als Erwiderung) braucht mindestens sechs Karten.
  if (hand.length + (announcementOffset(state) ?? 2) > 5) return false;
  const gone = new Set(state.completedTricks.flatMap((t) => t.cards.map((c) => c.card)));
  const contract = getContract(state);
  if (!canClaimRest(hand, [...gone], createDokoDeck(), contract)) return false;
  const unseen = createDokoDeck().filter((c) => !gone.has(c) && !hand.includes(c));
  const richest = unseen.map(cardEyePoints).sort((a, b) => b - a);
  if (Math.max(...hand.map(cardEyePoints)) + (richest[0] ?? 0) + (richest[1] ?? 0) + (richest[2] ?? 0) >= 40) return false;
  // Karlchen: Der Kreuz-Bube muss sich für den letzten Stich aufheben lassen.
  return !hand.some(isCharlie) || isCharlie(claimSequence(hand, unseen, contract).at(-1)!);
}

/** Reihenfolge beim Zu-Ende-Spielen; der Kreuz-Bube kommt zuletzt, wenn die anderen Trümpfe zum Ziehen reichen. */
function claimSequence(hand: readonly CardId[], unseen: readonly CardId[], contract: TrickContract): CardId[] {
  const order = claimOrder(hand, contract);
  const charlie = order.find(isCharlie);
  if (!charlie) return order;
  const rest = order.filter((c) => c !== charlie);
  return winsAllTricks(rest, [...rest, ...unseen], contract) ? [...rest, charlie] : order;
}

/** Spielt das Spiel zu Ende: der Beanspruchende in sicherer Reihenfolge, die anderen ihre erste erlaubte Karte. */
function playOutClaim(state: DokoState, claimer: number): DokoState {
  const contract = getContract(state);
  const gone = new Set(state.completedTricks.flatMap((t) => t.cards.map((c) => c.card)));
  const hand = state.hands[claimer] ?? [];
  const sequence = claimSequence(hand, createDokoDeck().filter((c) => !gone.has(c) && !hand.includes(c)), contract);
  let next = state;
  while (next.phase === 'play') {
    const actor = Number(currentPlayers(next)[0]);
    const cards = next.hands[actor] ?? [];
    const card = actor === claimer ? sequence.find((c) => cards.includes(c))! : legalCards(cards, next.currentTrick, contract)[0]!;
    next = handlePlayCard(next, card, actor);
  }
  return next;
}

export function applyMove(state: DokoState, actor: Actor, move: DokoMove): MoveResult<DokoState> {
  const player = Number(actor);
  const nextState = applyDokoMove(state, move, player);
  return { state: nextState, events: trickGameEvents(state, nextState, player, move as { type: string; card?: CardId }) };
}

function applyDokoMove(state: DokoState, move: DokoMove, player: number): DokoState {
  if (move.type === 'nextGame') {
    return advanceToNextGame(state);
  }

  if (state.phase === 'reservations') {
    const nextReservations = move.type === 'reservation' ? [...state.reservations, { seat: player, isSolo: true }] : state.reservations;
    const nextTurn = state.reservationTurn + 1;

    if (nextTurn < 4) {
      return {
        ...state,
        reservationTurn: nextTurn,
        reservations: nextReservations,
      };
    }

    // Vorbehaltsabfrage beendet
    if (nextReservations.length === 0) {
      // Normalspiel!
      return {
        ...state,
        phase: 'play',
        contract: { type: 'normal' },
        leaderSeat: state.activeSeats[0],
      };
    }

    // Ein Spieler hat einen Vorbehalt angemeldet. Mit Pflichtsolo hat ein fälliges
    // Pflichtsolo Vorrang vor Lustsolo und Hochzeit; sonst entscheidet die Sitzfolge.
    const owing = owingSolo(state);
    const ordered = [...nextReservations].sort((a, b) => Number(owing.includes(b.seat)) - Number(owing.includes(a.seat)));
    return {
      ...state,
      reservationTurn: nextTurn,
      reservations: ordered,
      phase: 'chooseSolo',
    };
  }

  if (move.type === 'chooseContract' && state.phase === 'chooseSolo') {
    const isHochzeit = move.contract.type === 'hochzeit';
    // Solo vor Hochzeit (TSR 5): Wählt der Erste eine Hochzeit, dürfen die weiteren Vorbehalte
    // (die nur ein Solo sein können, denn nur einer hält beide Kreuz-Damen) noch ihr Solo spielen.
    if (isHochzeit && state.reservations.length > 1) {
      return { ...state, reservations: state.reservations.slice(1) };
    }
    const soloist = move.contract.soloist;
    const mandatory = !isHochzeit && soloist !== undefined && owingSolo(state).includes(soloist);
    const contract: DokoContract = mandatory ? { ...move.contract, mandatory: true } : move.contract;
    return {
      ...state,
      contract,
      phase: 'play',
      hochzeitSeat: isHochzeit ? player : null,
      reTeam: isHochzeit ? [player] : soloist !== undefined ? [soloist] : state.reTeam,
      revealedRe: isHochzeit ? [player] : soloist !== undefined ? [soloist] : state.revealedRe,
      // Beim Pflichtsolo kommt der Solist heraus, sonst die Vorhand.
      leaderSeat: mandatory ? soloist : state.activeSeats[0],
    };
  }

  if (move.type === 'announce' && state.phase === 'play') {
    const isRe = state.reTeam.includes(player);
    const myTeam: 're' | 'kontra' = isRe ? 're' : 'kontra';
    const cards = (state.hands[player] || []).length + (announcementOffset(state) ?? 0);
    const late = !ABSAGEN.includes(move.call) && cards < CALL_MIN_CARDS[move.call];
    return {
      ...state,
      announcements: [...state.announcements, { seat: player, team: myTeam, call: move.call, ...(late ? { late: true } : {}) }],
      revealedRe: isRe ? Array.from(new Set([...state.revealedRe, player])) : state.revealedRe,
    };
  }

  if (move.type === 'claimRest') {
    return mayClaimRest(state, player) ? playOutClaim(state, player) : state;
  }

  if (move.type === 'play' && state.phase === 'play') {
    return handlePlayCard(state, move.card, player);
  }

  return state;
}

function handlePlayCard(state: DokoState, card: CardId, player: number): DokoState {
  const hand = state.hands[player] || [];
  const nextHand = hand.filter((c) => c !== card);
  const nextTrick: Trick = [...state.currentTrick, { player, card }];
  const nextHands = { ...state.hands, [player]: nextHand };

  // Wenn Kreuz-Dame im Normalspiel gespielt wird, wird der Spieler öffentlich als Re bekannt
  let revealedRe =
    state.contract.type === 'normal' && cardSuit(card) === 'C' && cardRank(card) === 12
      ? Array.from(new Set([...state.revealedRe, player]))
      : state.revealedRe;

  if (nextTrick.length < 4) {
    return {
      ...state,
      hands: nextHands,
      currentTrick: nextTrick,
      revealedRe,
    };
  }

  // 4 Karten im Stich: Stich auswerten
  const contract = getContract(state);
  const winnerSlot = trickWinner(nextTrick, contract);
  const winnerSeat = winnerSlot.player;
  const points = trickPoints(nextTrick);

  // Hochzeit-Klärung: Wer in den ersten 3 Stichen einen Stich macht, wird Partner
  let reTeam = [...state.reTeam];
  let hochzeitTrickCount = state.hochzeitTrickCount;
  if (state.contract.type === 'hochzeit' && state.hochzeitSeat !== null && reTeam.length === 1) {
    hochzeitTrickCount++;
    // Nur in den ersten drei Stichen wird ein Partner gefunden, sonst spielt der Hochzeiter allein gegen drei.
    if (winnerSeat !== state.hochzeitSeat && hochzeitTrickCount <= 3) {
      reTeam.push(winnerSeat);
      revealedRe = Array.from(new Set([...revealedRe, state.hochzeitSeat, winnerSeat]));
    }
  }

  const isReWinner = reTeam.includes(winnerSeat);
  const nextReEyes = state.reEyes + (isReWinner ? points : 0);
  const nextKontraEyes = state.kontraEyes + (!isReWinner ? points : 0);

  const nextCompleted = [
    ...state.completedTricks,
    { winner: winnerSeat, cards: nextTrick, points },
  ];

  if (nextCompleted.length === 12) {
    return finishGame({
      ...state,
      hands: nextHands,
      currentTrick: [],
      completedTricks: nextCompleted,
      reEyes: nextReEyes,
      kontraEyes: nextKontraEyes,
      reTeam,
      revealedRe,
      hochzeitTrickCount,
    });
  }

  return {
    ...state,
    hands: nextHands,
    currentTrick: [],
    completedTricks: nextCompleted,
    reEyes: nextReEyes,
    kontraEyes: nextKontraEyes,
    leaderSeat: winnerSeat,
    reTeam,
    revealedRe,
    hochzeitTrickCount,
  };
}

type Party = 're' | 'kontra';

/**
 * Sonderpunkte (TSR 7.2.3) aus den Stichen mit den endgültigen Parteien: Fuchs (Karo-Ass der
 * Gegenpartei) gefangen, Doppelkopf (Stich ab 40 Augen), Karlchen (Kreuz-Bube macht den letzten Stich).
 * So zählen bei einer Hochzeit auch die Stiche vor dem Klärungsstich für die richtige Partei.
 */
export function specialPoints(tricks: DokoState['completedTricks'], reTeam: readonly number[], items?: DokoScoreItem[]): Record<Party, number> {
  const extra: Record<Party, number> = { re: 0, kontra: 0 };
  const count = (team: Party, label: string) => {
    extra[team]++;
    items?.push({ team, label, points: 1 });
  };
  const party = (seat: number): Party => (reTeam.includes(seat) ? 're' : 'kontra');
  tricks.forEach((t, i) => {
    const w = party(t.winner);
    for (const pc of t.cards) {
      if (cardSuit(pc.card) === 'D' && cardRank(pc.card) === 1 && party(pc.player) !== w) count(w, 'Fuchs gefangen');
    }
    if (t.points >= 40) count(w, 'Doppelkopf (Stich ab 40 Augen)');
    const winning = t.cards.find((pc) => pc.player === t.winner)?.card;
    if (i === 11 && winning !== undefined && cardSuit(winning) === 'C' && cardRank(winning) === 11) count(w, 'Karlchen');
  });
  return extra;
}

/** Stand der An- und Absagen einer Partei: angesagt? Stufe der Absage 0 (keine) bis 4 (schwarz). */
function callLevel(state: DokoState, team: Party): { announced: boolean; level: number } {
  const own = state.announcements.filter((a) => a.team === team);
  return { announced: own.length > 0, level: Math.max(0, ...own.map((a) => ABSAGEN.indexOf(a.call) + 1)) };
}

/** Augen, die eine Partei gegen eine Absage der Gegenpartei mindestens braucht (TSR 7.1.1): 90, 60, 30, ein Stich. */
const AGAINST_TO_WIN = [0, 90, 60, 30, 0];
/** Augen für den Zusatzpunkt „gegen Absage erreicht“ (TSR 7.2.2 e/f): 120, 90, 60, 30. */
const AGAINST_BONUS = [0, 120, 90, 60, 30];

/**
 * Wertung nach den DDV-Turnierspielregeln (Abschnitt 7). Liefert den Spielwert aus Sicht von Re
 * (positiv: Re bekommt Punkte), den Gewinner (oder `null`, wenn keine Partei ihr Ziel erreicht hat)
 * und die Sonderpunkte.
 */
export function scoreGame(state: DokoState): { winner: Party | null; value: number; extra: Record<Party, number> | null; items: DokoScoreItem[] } {
  const isSolo = state.contract.type !== 'normal' && state.contract.type !== 'hochzeit';
  // Stille Hochzeit und Hochzeit ohne Partner werden wie ein Solo abgerechnet (TSR 4.4.3, 7.2.4).
  const teamGame = !isSolo && state.reTeam.length === 2;
  const eyes: Record<Party, number> = { re: state.reEyes, kontra: state.kontraEyes };
  const tricks: Record<Party, number> = { re: 0, kontra: 0 };
  for (const t of state.completedTricks) tricks[state.reTeam.includes(t.winner) ? 're' : 'kontra']++;
  const calls: Record<Party, { announced: boolean; level: number }> = { re: callLevel(state, 're'), kontra: callLevel(state, 'kontra') };
  const other = (p: Party): Party => (p === 're' ? 'kontra' : 're');

  /** Hat die Partei ihr eigenes Absage-Ziel (151, 181, 211 Augen, alle Stiche) erreicht? */
  const fulfils = (p: Party, level: number) => (level === 4 ? tricks[other(p)] === 0 : eyes[p] >= [0, 151, 181, 211][level]!);
  const wins = (p: Party): boolean => {
    const own = calls[p].level;
    const opp = calls[other(p)].level;
    if (own > 0) return fulfils(p, own);
    if (opp > 0) return opp === 4 ? tricks[p] > 0 : eyes[p] >= AGAINST_TO_WIN[opp]!;
    const onlyKontra = calls.kontra.announced && !calls.re.announced;
    if (p === 're') return eyes.re >= (onlyKontra ? 120 : 121);
    return eyes.kontra >= (onlyKontra ? 121 : 120);
  };
  const winner: Party | null = wins('re') ? 're' : wins('kontra') ? 'kontra' : null;

  const items: DokoScoreItem[] = [];
  const add = (team: Party, label: string, points: number) => {
    if (points > 0) items.push({ team, label, points });
  };
  /** „unter 90/60/30 gespielt“, „schwarz gespielt“ für die Partei p gegen die andere. */
  const under = (p: Party) => {
    const o = other(p);
    for (const limit of [90, 60, 30]) if (eyes[o] < limit) add(p, `Gegner unter ${limit}`, 1);
    if (tricks[o] === 0) add(p, 'Schwarz gespielt', 1);
  };
  /** „120 gegen keine 90“ usw.: Zusatzpunkte gegen die Absagen der Gegenpartei. */
  const against = (p: Party) => {
    for (let j = 1; j <= calls[other(p)].level; j++) if (eyes[p] >= AGAINST_BONUS[j]!) add(p, `${AGAINST_BONUS[j]} gegen Absage erreicht`, 1);
  };
  for (const p of ['re', 'kontra'] as const) {
    if (winner === null) under(p);
    else if (winner === p) {
      add(p, 'Gewonnen', 1);
      under(p);
      if (calls.re.announced) add(p, 'Re angesagt', 2);
      if (calls.kontra.announced) add(p, 'Kontra angesagt', 2);
      add(p, 'Absagen von Re', calls.re.level);
      add(p, 'Absagen von Kontra', calls.kontra.level);
    }
    against(p);
  }

  let extra: Record<Party, number> | null = null;
  if (teamGame) {
    extra = specialPoints(state.completedTricks, state.reTeam, items);
    if (winner === 'kontra') {
      extra.kontra++;
      add('kontra', 'Gegen die Alten', 1);
    }
  }
  const value = items.reduce((sum, item) => sum + (item.team === 're' ? item.points : -item.points), 0);
  return { winner, value, extra, items };
}

function finishGame(state: DokoState): DokoState {
  const isSolo = state.contract.type !== 'normal' && state.contract.type !== 'hochzeit';
  // Ein einzelner Re-Spieler (stille Hochzeit, Hochzeit ohne Partner) spielt wie ein Solist: dreifach, nullsumme.
  const lone = !isSolo && state.reTeam.length === 1;
  const soloist = state.contract.soloist ?? (lone ? state.reTeam[0] : undefined);

  const { winner, value, extra, items } = scoreGame(state);
  const won = winner === 're';
  const scoreDiffs: Record<number, number> = {};
  for (const s of state.activeSeats) scoreDiffs[s] = 0;

  if ((isSolo || lone) && soloist !== undefined) {
    for (const s of state.activeSeats) scoreDiffs[s] = s === soloist ? 3 * value : -value;
  } else {
    for (const s of state.activeSeats) scoreDiffs[s] = state.reTeam.includes(s) ? value : -value;
  }

  const nextScores = { ...state.scores };
  for (const s of state.activeSeats) {
    nextScores[s] += scoreDiffs[s];
  }

  const summary: DokoSummary = {
    dealerSeat: state.dealerSeat,
    contract: state.contract,
    reTeam: state.reTeam,
    reEyes: state.reEyes,
    kontraEyes: state.kontraEyes,
    won,
    // Spielwert aus Sicht der Gewinner (bei „keine Partei gewinnt“ aus Sicht von Re).
    points: winner === 'kontra' ? -value : value,
    scorePerPlayer: scoreDiffs,
    calls: state.announcements.map((a) => ({ team: a.team, call: a.call })),
    ...(winner === null ? { noWinner: true } : {}),
    ...(extra ? { extra: { ...extra } } : {}),
    items,
    ...(state.contract.mandatory ? { mandatory: true } : {}),
    ...(state.forcedSeat != null ? { forced: true } : {}),
  };

  return {
    ...state,
    phase: 'roundOver',
    scores: nextScores,
    history: [...state.history, summary],
    reExtraPoints: extra?.re ?? 0,
    kontraExtraPoints: extra?.kontra ?? 0,
    ...(state.contract.mandatory && soloist !== undefined
      ? { mandatoryDone: [...(state.mandatoryDone ?? []), soloist] }
      : {}),
  };
}

function advanceToNextGame(state: DokoState): DokoState {
  // Ein Pflichtsolo zählt nicht als Spiel der Serie: Der Geber bleibt und gibt noch einmal.
  const repeat = state.contract.mandatory === true;
  const nextGameNum = repeat ? state.gameNumber : state.gameNumber + 1;
  const nextDealer = repeat ? state.dealerSeat : nextDealerIndex(state.dealerSeat, state.playerCount);
  const activeSeats = getActivePlayers(nextDealer, state.playerCount, 4);

  const rng = new Rng(state.dealRng);
  const deck = rng.shuffle(createDokoDeck());

  const hands: Record<number, CardId[]> = {};
  for (let i = 0; i < 4; i++) {
    const s = activeSeats[i];
    hands[s] = deck.slice(i * 12, (i + 1) * 12);
  }

  const reTeam: number[] = [];
  for (const s of activeSeats) {
    const h = hands[s] || [];
    if (h.some((c) => cardSuit(c) === 'C' && cardRank(c) === 12)) {
      reTeam.push(s);
    }
  }

  const next: DokoState = {
    ...state,
    dealRng: rng.state,
    gameNumber: nextGameNum,
    dealerSeat: nextDealer,
    activeSeats,
    phase: 'reservations',
    hands,
    reservationTurn: 0,
    reservations: [],
    contract: { type: 'normal' },
    reTeam,
    revealedRe: [],
    hochzeitSeat: null,
    hochzeitTrickCount: 0,
    announcements: [],
    currentTrick: [],
    completedTricks: [],
    reEyes: 0,
    kontraEyes: 0,
    leaderSeat: activeSeats[0],
    reExtraPoints: 0,
    kontraExtraPoints: 0,
    ...(state.mandatorySolo ? { forcedSeat: null } : {}),
  };
  return state.mandatorySolo && !seriesOver(next) ? applyVorfuehrung(next) : next;
}

/** Serie vorbei: alle Spiele gespielt und (mit Pflichtsolo) jedes Pflichtsolo erledigt. */
function seriesOver(state: DokoState): boolean {
  return state.gameNumber > state.totalGames && owingSolo(state).length === 0;
}

// =============================================================================
// PlayerView & SampleHidden
// =============================================================================

export function playerView(state: DokoState, seat: SeatId | 'spectator'): DokoState {
  const player = typeof seat === 'number' ? seat : -1;

  const maskedHands: Record<number, CardId[]> = {};
  for (const s of state.activeSeats) {
    if (s === player) {
      maskedHands[s] = state.hands[s] || [];
    } else {
      const count = (state.hands[s] || []).length;
      maskedHands[s] = Array.from({ length: count }, () => 'back');
    }
  }

  // Teaminformation verbergen:
  // Wer sieht das Re-Team?
  // Das eigene Team kennt man nur, wenn man selbst eine Kreuz-Dame hat (dann Re)
  // oder wenn das Spiel beendet ist. Fremde Re-Zugehörigkeiten werden nur gezeigt,
  // wenn sie in `revealedRe` sind!
  const isGameOver = state.phase === 'roundOver';
  const visibleReTeam = isGameOver
    ? state.reTeam
    : Array.from(new Set([...state.revealedRe, ...(state.reTeam.includes(player) ? [player] : [])]));

  // Die Augen der Parteien würden mit jedem Stich verraten, zu wem der Stichgewinner gehört:
  // Sie stehen erst in der Sicht, wenn die Parteien für alle feststehen.
  const eyesOpen = partiesPublic(state);

  return {
    ...state,
    hands: maskedHands,
    reTeam: visibleReTeam,
    reEyes: eyesOpen ? state.reEyes : 0,
    kontraEyes: eyesOpen ? state.kontraEyes : 0,
    dealRng: [0, 0, 0, 0],
  };
}

/**
 * Stehen die Parteien für alle am Tisch fest? Immer bei Solo und Hochzeit sowie nach dem Spiel; im Normalspiel
 * erst, wenn beide Re-Plätze (Kreuz-Dame gespielt oder „Re“ gesagt) oder alle vier Plätze offen sind.
 * Rechnet nur mit Öffentlichem und gilt deshalb für Spielstand und Sicht gleich.
 */
export function partiesPublic(state: Pick<DokoState, 'phase' | 'contract' | 'revealedRe' | 'announcements' | 'activeSeats'>): boolean {
  if (state.phase === 'roundOver' || state.contract.type !== 'normal') return true;
  const re = new Set<number>(state.revealedRe);
  const kontra = new Set<number>();
  for (const a of state.announcements) (a.team === 're' ? re : kontra).add(a.seat);
  return re.size >= 2 || kontra.size >= 3 || state.activeSeats.every((s) => re.has(s) || kontra.has(s));
}

export function sampleHidden(view: DokoState, seat: SeatId, rng: Rng): DokoState {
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

  const allCards = createDokoDeck();
  const unknown = allCards.filter((c) => !knownCards.has(c));
  const others = view.activeSeats.filter((s) => s !== seat);
  const needs = new Map<number, number>();
  for (const s of others) needs.set(s, (view.hands[s] || []).filter((c) => c === 'back').length);
  // Wer eine Farbe nicht bedient hat, besitzt von ihr keine Karte mehr.
  const contract = getContract(view);
  const voids = view.phase === 'play' ? knownVoids(view.completedTricks, view.currentTrick, contract) : new Map<number, Set<EffectiveSuit>>();
  const dealt = dealUnknown(unknown, needs, voids, contract, rng);

  const sampledHands: Record<number, CardId[]> = {};
  for (const s of view.activeSeats) {
    if (s === seat) {
      sampledHands[s] = [...(view.hands[s] || [])];
    } else {
      const fill = [...(dealt.get(s) ?? [])];
      sampledHands[s] = (view.hands[s] || []).map((c) => (c === 'back' ? fill.pop()! : c));
    }
  }

  // Im Normalspiel gehören die Kreuz-Damen zum Re-Team: Das Team der Stichprobe richtet sich nach den
  // gezogenen Karten (die Sicht kennt nur die offen gezeigten Re-Spieler).
  let reTeam = view.reTeam;
  if (view.contract.type === 'normal') {
    const played = [...view.completedTricks.flatMap((t) => t.cards), ...view.currentTrick];
    const holdsQueen = (s: number) =>
      sampledHands[s]!.some((c) => cardSuit(c) === 'C' && cardRank(c) === 12) || played.some((p) => p.player === s && cardSuit(p.card) === 'C' && cardRank(p.card) === 12);
    reTeam = view.activeSeats.filter(holdsQueen);
  } else if (view.contract.soloist !== undefined) {
    reTeam = Array.from(new Set([view.contract.soloist, ...view.reTeam]));
  }

  // Verborgene Augen der Parteien aus den Stichen nachrechnen (im Normalspiel stehen die Parteien von Anfang an fest).
  const eyes = partiesPublic(view)
    ? {}
    : {
        reEyes: view.completedTricks.reduce((sum, t) => sum + (reTeam.includes(t.winner) ? t.points : 0), 0),
        kontraEyes: view.completedTricks.reduce((sum, t) => sum + (reTeam.includes(t.winner) ? 0 : t.points), 0),
      };

  return {
    ...view,
    hands: sampledHands,
    reTeam,
    ...eyes,
  };
}

export function result(state: DokoState): Result | null {
  if (seriesOver(state)) {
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
