/** Einstieg ins Skat (#2384): fünf Stellungen mit Kreuz als Trumpf, mit den Regeln des Spiels aufgebaut. */
import { cardEyePoints, cardId, cardSuit, type CardId, type Lesson, type LessonSet, type PlayedCard, type Suit } from '@brett-und-blatt/engine';
import { createSkatDeck, setup, type SkatMove, type SkatState } from './rules';

const card = (suit: Suit, rank: number): CardId => cardId(suit, rank, 1);
const isTrump = (c: CardId) => cardSuit(c) === 'C' || c === card('S', 11) || c === card('H', 11) || c === card('D', 11);

/** Füllt die übrigen Hände und den Skat mit den Karten, die noch nirgends liegen. */
function deal(mine: readonly CardId[], trick: readonly PlayedCard[], activeSeats: number[], skat?: readonly CardId[]): SkatState {
  const used = new Set<CardId>([...mine, ...trick.map((p) => p.card), ...(skat ?? [])]);
  const rest = createSkatDeck().filter((c) => !used.has(c));
  const hands: Record<number, CardId[]> = { 0: [...mine] };
  for (const seat of [1, 2]) hands[seat] = rest.splice(0, trick.some((p) => p.player === seat) ? 9 : 10);
  return { ...setup(3, {}, 'einstieg'), dealerSeat: activeSeats[2]!, activeSeats, hands, skat: skat ? [...skat] : rest.splice(0, 2) };
}

/** Stich mit Kreuz als Trumpf; `trick` sind die Karten, die schon liegen. */
function playing(mine: readonly CardId[], trick: readonly PlayedCard[], activeSeats: number[], declarer: number): SkatState {
  return {
    ...deal(mine, trick, activeSeats),
    phase: 'play',
    biddingStage: 'done',
    declarerSeat: declarer,
    highestBid: 18,
    currentBidValue: 18,
    declaration: { gameType: 'C', hand: false },
    currentTrick: [...trick],
    leaderSeat: trick[0]?.player ?? 0,
  };
}

const STRONG = [card('C', 11), card('S', 11), card('C', 1), card('C', 10), card('C', 13), card('C', 9), card('S', 1), card('S', 8), card('H', 1), card('D', 7)];
const TWELVE = [card('C', 11), card('S', 11), card('C', 1), card('C', 10), card('C', 13), card('C', 9), card('C', 7), card('S', 1), card('S', 8), card('S', 7), card('H', 10), card('D', 10)];
const FOLLOW = [card('H', 1), card('H', 7), card('S', 8), card('S', 9), card('S', 12), card('D', 7), card('D', 8), card('D', 9), card('C', 8), card('C', 12)];
const RUFF = [card('C', 11), card('C', 7), card('C', 9), card('S', 1), card('S', 8), card('S', 7), card('H', 1), card('H', 8), card('H', 9), card('C', 13)];
const SMEAR = [card('D', 1), card('D', 7), card('S', 7), card('S', 8), card('S', 9), card('S', 12), card('D', 8), card('D', 9), card('D', 12), card('S', 13)];

const BURIED = [card('H', 10), card('D', 10)];

export const lessons: readonly Lesson<SkatState, SkatMove>[] = [
  {
    id: 'reizen',
    title: 'Reizen',
    text: 'Vor dem Spiel bietet man um die Ansage. Mit Kreuz- und Pik-Buben („mit 2, Spiel 3“) ist dein Kreuzspiel 3 × 12 = 36 wert. Beginne mit dem kleinsten Gebot, 18.',
    position: () => ({ ...deal(STRONG, [], [2, 0, 1]), biddingSpeaker: 0, biddingListener: 2 }),
    solution: { type: 'bid', value: 18 },
    success: 'Geboten. Du kannst jetzt bis 36 mitgehen. Wer am höchsten reizt, spielt allein gegen die beiden anderen.',
    retry: 'Beginne beim kleinsten Wert: 18.',
  },
  {
    id: 'druecken',
    title: 'Skat drücken',
    text: 'Leg zwei Karten ab; ihre Augen zählen für dich. Drücke die beiden Zehnen ohne Ass.',
    position: () => ({
      ...deal(TWELVE, [], [0, 1, 2], BURIED),
      phase: 'discard',
      biddingStage: 'done',
      declarerSeat: 0,
      highestBid: 18,
      currentBidValue: 18,
      dealtSkat: [...BURIED],
    }),
    solution: { type: 'discard', cards: [BURIED[0]!, BURIED[1]!] },
    accepts: (move) => move.type === 'discard' && BURIED.every((c) => move.cards.includes(c)),
    success: '20 Augen sind sicher – und in Herz und Karo kannst du jetzt mit Trumpf stechen.',
    retry: 'Such die Zehnen, deren Ass du nicht hast: Herz und Karo.',
  },
  {
    id: 'bedienen',
    title: 'Farbe bedienen',
    text: 'Anna spielt allein und hat den Herz-König ausgespielt. Du musst die Farbe bedienen, wenn du kannst. Hol dir den Stich mit der höchsten Herz-Karte.',
    position: () => playing(FOLLOW, [{ player: 1, card: card('H', 13) }], [1, 0, 2], 1),
    solution: { type: 'play', card: card('H', 1) },
    success: 'Das Ass sticht den König: 15 Augen liegen schon auf eurer Seite.',
    retry: 'Nur Herz ist erlaubt – nimm die Karte, die den König schlägt.',
  },
  {
    id: 'trumpfen',
    title: 'Mit Trumpf stechen',
    text: 'Du spielst allein, Kreuz ist Trumpf. Anna legt das Karo-Ass. Du hast kein Karo, also darfst du stechen – mit Kreuz oder einem Buben.',
    position: () => playing(RUFF, [{ player: 1, card: card('D', 1) }], [1, 0, 2], 0),
    solution: { type: 'play', card: card('C', 7) },
    accepts: (move) => move.type === 'play' && isTrump(move.card),
    success: 'Gestochen. Eine kleine Trumpfkarte genügt oft, um 11 Augen zu holen.',
    retry: 'Eine andere Farbe gewinnt den Stich nicht. Nimm einen Trumpf.',
  },
  {
    id: 'schmieren',
    title: 'Schmieren',
    text: 'Anna spielt allein, Ben ist dein Partner. Er hat Annas Herz-König mit dem Ass genommen. Du hast kein Herz – gib Ben eine Karte mit vielen Augen mit.',
    position: () => playing(SMEAR, [{ player: 1, card: card('H', 13) }, { player: 2, card: card('H', 1) }], [1, 2, 0], 1),
    solution: { type: 'play', card: card('D', 1) },
    accepts: (move) => move.type === 'play' && cardEyePoints(move.card) >= 10,
    success: 'Geschmiert: Die 11 Augen zählen für dich und Ben. Ab 60 Augen hat Anna verloren.',
    retry: 'Der Stich gehört schon deinem Partner. Leg eine Karte mit vielen Augen dazu.',
  },
];

export const lessonSets: readonly LessonSet<SkatState, SkatMove>[] = [
  { id: 'einstieg', title: 'Einstieg', hint: '5 kurze Lektionen am Tisch', seats: 3, names: ['Du', 'Anna', 'Ben'], lessons },
];
