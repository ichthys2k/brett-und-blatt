/** Einstieg am Narrenhof (#2384): Stellungen aus einem echten Lauf, die Hand gezielt zusammengestellt. */
import type { Lesson, LessonSet } from '@brett-und-blatt/engine';
import { detectHand } from './cards';
import { applyMove, setup } from './rules';
import type { Card, Color, HandType, SorterMove, SorterState } from './types';

/** `h13` = Herz-König; 11 Bube, 12 Dame, 13 König, 14 Ass. */
type CardName = `${Color}${number}`;

/** Ein Lauf in der ersten Audienz mit genau dieser Hand. */
function audience(hand: readonly CardName[]): SorterState {
  const { state } = applyMove(setup(1, { pool: 'base' }, 'einstieg'), 0, { type: 'start' });
  const run = state.runs[0]!;
  const all = [...run.deck];
  const chosen: Card[] = hand.map((name) => all.find((card) => card.color === name[0] && card.rank === Number(name.slice(1)))!);
  run.hand = chosen;
  run.pile = all.filter((card) => !chosen.includes(card));
  return state;
}

const played = (state: SorterState, move: SorterMove): HandType | null => (move.type === 'play' ? detectHand(move.cards.map((i) => state.runs[0]!.hand[i]!)).type : null);

const PAIR: readonly CardName[] = ['h13', 's13', 'd2', 'c5', 'h7', 's9', 'd11', 'c4'];
const FLUSH: readonly CardName[] = ['h2', 'h5', 'h8', 'h11', 'h13', 's3', 'd9', 'c12'];
const STRAIGHT: readonly CardName[] = ['s5', 'h6', 'd7', 'c8', 's9', 'h2', 'd13', 'c14'];
const SWAP: readonly CardName[] = ['s3', 's7', 's10', 's12', 'h4', 'd8', 'c2', 'h9'];

/** Jahrmarkt nach der ersten gewonnenen Audienz; das erste Angebot ist der Jongleur. */
function fair(): SorterState {
  const start = audience(['h14', 's14', 'd14', 'c13', 'h13', 's2', 'd5', 'c7']);
  start.runs[0]!.current!.target = 1;
  const { state } = applyMove(start, 0, { type: 'play', cards: [0, 1, 2, 3, 4] });
  state.runs[0]!.shop!.offers[0] = { type: 'mod', key: 'juggler', price: 5 };
  return state;
}

export const lessons: readonly Lesson<SorterState, SorterMove>[] = [
  {
    id: 'paar',
    title: 'Deine erste Vorführung',
    text: 'Wähle Karten und drücke „Vorführen“. Applaus = Witz × Lachen: Die Kombi bringt den Grundwert, jede gewertete Karte ihren Wert dazu. Führe ein Paar vor.',
    position: () => audience(PAIR),
    solution: { type: 'play', cards: [0, 1] },
    accepts: (move, state) => played(state, move) === 'pair',
    success: 'Ein Paar! Zwei Karten mit gleichem Wert.',
    retry: 'Gesucht ist ein Paar: zwei Karten mit gleichem Wert.',
  },
  {
    id: 'farbe',
    title: 'Farbe schlägt Paar',
    text: 'Stärkere Kombis bringen viel mehr. Fünf Karten in derselben Farbe sind eine „Farbe“. Führe eine vor.',
    position: () => audience(FLUSH),
    solution: { type: 'play', cards: [0, 1, 2, 3, 4] },
    accepts: (move, state) => played(state, move) === 'flush',
    success: 'Eine Farbe – die Kombi zählt viel mehr als ein Paar.',
    retry: 'Wähle fünf Karten derselben Farbe.',
  },
  {
    id: 'strasse',
    title: 'Die Straße',
    text: 'Fünf Werte direkt nacheinander sind eine Straße, die Farbe ist egal. Führe eine vor.',
    position: () => audience(STRAIGHT),
    solution: { type: 'play', cards: [0, 1, 2, 3, 4] },
    accepts: (move, state) => played(state, move) === 'straight',
    success: 'Eine Straße von der 5 bis zur 9.',
    retry: 'Gesucht sind fünf aufeinanderfolgende Werte.',
  },
  {
    id: 'tauschen',
    title: 'Tauschen',
    text: 'Dir fehlt nur eine Pik zur Farbe. Wähle Karten, die du nicht brauchst, und drücke „Tauschen“. Behalte alle vier Pik.',
    position: () => audience(SWAP),
    solution: { type: 'discard', cards: [4, 5, 6, 7] },
    accepts: (move, state) => move.type === 'discard' && move.cards.every((i) => state.runs[0]!.hand[i]!.color !== 's'),
    success: 'Getauscht. Tauschen kostet keine Vorführung, du kannst es aber nur ein paarmal je Audienz.',
    retry: 'Behalte die vier Pik und tausche andere Karten.',
  },
  {
    id: 'jahrmarkt',
    title: 'Der Jahrmarkt',
    text: 'Nach einer gewonnenen Audienz gibst du deine Mutscheln aus. Narren helfen dir dauerhaft. Tippe das erste Angebot an – den Jongleur – und kauf ihn: +2 Lachen je gewertete Karte.',
    position: fair,
    solution: { type: 'buy', index: 0 },
    success: 'Der Jongleur gehört jetzt zu deiner Narrentruppe und wirkt bei jeder Vorführung.',
    retry: 'Kauf den ersten Narren im Angebot.',
  },
];

export const lessonSets: readonly LessonSet<SorterState, SorterMove>[] = [{ id: 'einstieg', title: 'Einstieg', hint: '5 kurze Lektionen am Hof', seats: 1, lessons }];
