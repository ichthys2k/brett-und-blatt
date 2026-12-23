/**
 * Einstieg in die Tafelrunde (#2384): fünf Planungsrunden mit fester Hand. Die Uhr läuft nicht, die Zahlen kommen aus
 * den Regeln (`data.ts`).
 */
import type { Lesson, LessonSet } from '@brett-und-blatt/engine';
import { BASE_INCOME, FIGURES, INTEREST_MAX, INTEREST_STEP, type FigureId } from './data';
import { applyMove, setup, type OwnedUnit, type PlayerState, type Spot, type TafelrundeMove, type TafelrundeState } from './rules';

const bench = (index: number): Spot => ({ zone: 'bench', index });
const field = (index: number): Spot => ({ zone: 'field', index });
const unit = (uid: number, figure: FigureId, at: Spot): OwnedUnit => ({ uid, figure, stars: 1, item: null, at });

/** Planung der ersten Runde; `hand` ersetzt Teile der eigenen Hand. */
function planning(hand: Partial<PlayerState>): TafelrundeState {
  let state = setup(2, { planTime: 'none' }, 'einstieg');
  for (const seat of [0, 1]) state = applyMove(state, seat, { type: 'coach', coach: 'herzeline' }).state;
  const units = hand.units ?? [];
  const own: PlayerState = { ...state.players[0]!, ...hand, nextUid: units.length + 1 };
  return { ...state, players: [own, state.players[1]!] };
}

/** Lauter Figuren der ersten Kostenstufe – so sieht der Laden am Anfang aus. */
const SHOP: (FigureId | null)[] = ['chess-baker', 'cards-orchard', 'dice-fisher', 'ducks-weaver', 'blocks-tanner'];

export const lessons: readonly Lesson<TafelrundeState, TafelrundeMove>[] = [
  {
    id: 'kaufen',
    title: 'Mutscheln und Laden',
    text: `Jede Runde bekommst du ${BASE_INCOME} Mutscheln Grundlohn. Eine Figur kostet 1 bis 5 – am Anfang nur 1. Kauf eine Figur aus dem Laden.`,
    position: () => planning({ gold: BASE_INCOME, shop: SHOP }),
    solution: { type: 'buy', slot: 0 },
    accepts: (move) => move.type === 'buy',
    success: 'Gekauft. Die Figur wartet auf der Bank, bis du sie aufs Feld stellst.',
    retry: 'Tippe auf eine der fünf Figuren im Laden.',
  },
  {
    id: 'sterne',
    title: 'Drei gleiche',
    text: `Zwei ${FIGURES['chess-baker'].name} sitzen schon auf deiner Bank. Kaufst du einen dritten, werden alle drei zu einem mit zwei Sternen.`,
    position: () => planning({ gold: BASE_INCOME, shop: SHOP, units: [unit(1, 'chess-baker', bench(0)), unit(2, 'chess-baker', bench(1))] }),
    solution: { type: 'buy', slot: 0 },
    success: 'Zwei Sterne: deutlich mehr Trockenheit und stärkere Würfe. Neun gleiche ergeben drei Sterne.',
    retry: 'Kauf die Figur, die du schon zweimal hast.',
  },
  {
    id: 'aufstellen',
    title: 'Aufs Feld',
    text: 'Nur Figuren auf dem Feld kämpfen, und zwar so viele, wie deine Stufe erlaubt (Stufe 1: eine). Stell die Figur von der Bank aufs Feld.',
    position: () => planning({ gold: 0, shop: [null, null, null, null, null], units: [unit(1, 'chess-baker', bench(0))] }),
    solution: { type: 'move', from: bench(0), to: field(3) },
    accepts: (move) => move.type === 'move' && move.to.zone === 'field',
    success: 'Aufgestellt. Vorn (nah am Gegner) stehen die Robusten, hinten die Werfer.',
    retry: 'Tippe die Figur auf der Bank an und dann ein Feld.',
  },
  {
    id: 'buendnis',
    title: 'Bündnisse',
    text: 'Zwei verschiedene Figuren derselben Spielart oder Zunft bilden ein Bündnis. Stell den zweiten Bäcker zum ersten aufs Feld.',
    position: () => planning({ level: 2, gold: 0, shop: [null, null, null, null, null], units: [unit(1, 'chess-baker', field(3)), unit(2, 'cards-baker', bench(0)), unit(3, 'dice-tanner', bench(1))] }),
    solution: { type: 'move', from: bench(0), to: field(4) },
    accepts: (move) => move.type === 'move' && move.from.zone === 'bench' && move.from.index === 0 && move.to.zone === 'field' && move.to.index !== 3,
    success: 'Das Bäcker-Bündnis wirkt. Oben am Brett siehst du, welche Bündnisse aktiv sind.',
    retry: 'Gesucht ist die Figur, die mit dem Bäcker auf dem Feld etwas gemeinsam hat.',
  },
  {
    id: 'zinsen',
    title: 'Sparen und Zinsen',
    text: `Für je ${INTEREST_STEP} gesparte Mutscheln gibt es nächste Runde 1 Zins, höchstens ${INTEREST_MAX}. Du hast 20 – gib sie nicht aus, sondern beende die Planung mit „Fertig“.`,
    position: () => planning({ gold: 20, shop: SHOP, level: 1, units: [unit(1, 'chess-baker', field(3))] }),
    solution: { type: 'ready' },
    accepts: (move) => move.type === 'ready',
    success: `Nächste Runde: ${BASE_INCOME} Grundlohn und 2 Zinsen. Siege und Niederlagen in Serie bringen noch etwas dazu.`,
    retry: 'Behalte dein Geld: Tippe auf „Fertig“.',
  },
];

export const lessonSets: readonly LessonSet<TafelrundeState, TafelrundeMove>[] = [{ id: 'einstieg', title: 'Einstieg', hint: '5 kurze Lektionen: Mutscheln, Sterne, Aufstellung', seats: 2, names: ['Du', 'Gegenüber'], lessons }];
