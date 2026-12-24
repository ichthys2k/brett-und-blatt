/** Einstieg in den Weg zum Drachenei (#2384): vier Begegnungen mit fester Hand, gebaut mit dem Regelkern. */
import { createEncounter, createRun, type EncounterState, type OpponentId } from '@brett-und-blatt/abenteuer';
import type { Lesson, LessonSet } from '@brett-und-blatt/engine';
import type { DragonEggMove, DragonEggState } from './rules';

const PLAYERS = [{ hero: 'bear' as const }];

/** Eine Begegnung des Bären; `foes` nennt Gegenüber und wie viel Grummel noch da ist. */
function fight(hand: readonly string[], foes: readonly (readonly [OpponentId, number])[], energy = 3): DragonEggState {
  const run = createRun({ players: PLAYERS }, 'einstieg');
  const { state } = createEncounter({ players: PLAYERS, opponents: foes.map(([id]) => id) }, 'einstieg');
  const encounter: EncounterState = {
    ...state,
    players: [{ ...state.players[0]!, energy, hand: hand.map((card, i) => ({ uid: 100 + i, card })) }],
    foes: state.foes.map((foe, i) => ({ ...foe, grummel: foes[i]![1] })),
  };
  return { ...run, phase: { kind: 'encounter', fight: 'early', encounter } };
}

export const lessons: readonly Lesson<DragonEggState, DragonEggMove>[] = [
  {
    id: 'grummel',
    title: 'Grummel wegnehmen',
    text: 'Niemand wird verletzt: Dein Gegenüber ist nur mürrisch. Ist sein Grummel auf 0, hast du die Begegnung geschafft. Karten kosten Tatendrang. Spiel den Tatzenstups.',
    position: () => fight(['paw-nudge', 'thick-fur'], [['mushroom', 20]]),
    solution: { type: 'play', uid: 100, target: 0 },
    success: 'Sechs Grummel weniger – und ein Tatendrang ist verbraucht.',
    retry: 'Der Tatzenstups nimmt Grummel weg.',
  },
  {
    id: 'gelassenheit',
    title: 'Gelassen bleiben',
    text: 'Über dem Gegenüber steht, was es als Nächstes tut. Grummelt es dich an, kostet das Mut. Gelassenheit fängt das ab. Spiel das Dicke Fell.',
    position: () => fight(['paw-nudge', 'thick-fur'], [['mushroom', 20]]),
    solution: { type: 'play', uid: 101 },
    success: 'Fünf Gelassenheit: So viel Grummeln prallt bis zu deiner nächsten Runde an dir ab.',
    retry: 'Gesucht ist die Karte, die dich schützt.',
  },
  {
    id: 'ziel',
    title: 'Ein Ziel wählen',
    text: 'Zwei Gegenüber sind mürrisch. Wer keinen Grummel mehr hat, macht nicht mehr mit. Nimm den Tatzenstups und wähl das Gegenüber, das du damit ganz aufheitern kannst.',
    position: () => fight(['paw-nudge', 'thick-fur'], [['mushroom', 20], ['snail', 5]]),
    solution: { type: 'play', uid: 100, target: 1 },
    success: 'Eines ist gut gelaunt – jetzt bleibt nur noch eines.',
    retry: 'Welches Gegenüber hat höchstens 6 Grummel übrig?',
  },
  {
    id: 'fertig',
    title: 'Runde beenden',
    text: 'Du musst nicht alles ausgeben: Beim Bären wird ungenutzter Tatendrang zu Honig für große Karten. Spar deinen letzten und tippe auf „Runde beenden“.',
    position: () => fight(['paw-nudge'], [['mushroom', 20]], 1),
    solution: { type: 'ready' },
    success: 'Das Gegenüber war dran, du hast neue Karten – und 1 Honig im Vorrat.',
    retry: 'Diesmal wird gespart: Tippe auf „Runde beenden“.',
  },
];

export const lessonSets: readonly LessonSet<DragonEggState, DragonEggMove>[] = [{ id: 'einstieg', title: 'Einstieg', hint: '4 kurze Lektionen mit Karten', seats: 1, names: ['Du'], lessons }];
