/** Einstieg ins Go (#2384): vier Stellungen auf 9 × 9, mit den Regeln des Spiels aufgebaut. */
import type { Lesson, LessonSet } from '@brett-und-blatt/engine';
import { BLACK, geometry, groupAt, positionHash, WHITE } from './board';
import { setup, type GoMove, type GoState } from './rules';

const at = (row: number, col: number) => row * 9 + col;
const place = (row: number, col: number): GoMove => ({ type: 'place', point: at(row, col) });

/** Stellung aus Zeilen von oben: `x` Schwarz, `o` Weiß, `.` frei. Schwarz ist am Zug. */
function position(rows: readonly string[]): GoState {
  const state = setup(2, { size: '9' });
  const board = rows.join('').replaceAll(' ', '').split('').map((c) => (c === 'x' ? BLACK : c === 'o' ? WHITE : 0));
  return { ...state, board, history: [positionHash(board)] };
}

const CAPTURE = ['.........', '.........', '.........', '....x....', '...xo....', '....x....', '.........', '.........', '.........'];
const SAVE = ['.........', '.........', '.........', '....o....', '...ox....', '....o....', '.........', '.........', '.........'];
const EYES = ['.........', '.........', '.........', '.........', '.........', '.........', 'ooooooo..', 'oxxxxxo..', 'ox...xo..'];
const COUNT = ['....xo...', '....xo...', '....xo...', '....xo...', '....xo...', '....xo...', '....xo...', '....xo...', '....xo...'];

export const lessons: readonly Lesson<GoState, GoMove>[] = [
  {
    id: 'schlagen',
    title: 'Freiheiten und Schlagen',
    text: 'Freie Nachbarpunkte sind die Freiheiten eines Steins. Der weiße Stein hat nur noch eine. Nimm sie ihm – dann ist er geschlagen. (Du spielst Schwarz.)',
    position: () => position(CAPTURE),
    solution: place(4, 5),
    success: 'Geschlagen: Ohne Freiheiten kommt ein Stein vom Brett.',
    retry: 'Such den letzten freien Punkt direkt neben dem weißen Stein.',
  },
  {
    id: 'retten',
    title: 'Stein retten',
    text: 'Jetzt steht dein Stein im Atari: Er hat nur noch eine Freiheit. Verlängere ihn, damit er wieder mehr Freiheiten hat.',
    position: () => position(SAVE),
    solution: place(4, 5),
    accepts: (move, state) => {
      if (move.type !== 'place') return false;
      const board = state.board.slice();
      board[move.point] = BLACK;
      const group = groupAt(board, geometry(9), at(4, 4));
      return group.stones.includes(move.point) && group.liberties.length >= 2;
    },
    success: 'Gerettet: Die beiden Steine sind eine Gruppe und teilen sich drei Freiheiten.',
    retry: 'Der neue Stein muss an deinen Stein anschließen.',
  },
  {
    id: 'augen',
    title: 'Zwei Augen',
    text: 'Deine Gruppe ist eingeschlossen und hat innen drei Punkte in einer Reihe. Mit zwei getrennten „Augen“ kann sie nie geschlagen werden. Wo setzt du?',
    position: () => position(EYES),
    solution: place(8, 3),
    success: 'Zwei Augen: Weiß dürfte in keines setzen, ohne sich selbst zu schlagen. Die Gruppe lebt.',
    retry: 'Teile den Innenraum so, dass zwei einzelne freie Punkte bleiben.',
  },
  {
    id: 'zaehlen',
    title: 'Passen und zählen',
    text: 'Alle Grenzen sind zu – hier gewinnt kein Zug mehr etwas. Gezählt wird die Fläche: eigene Steine plus umschlossene freie Punkte. Beende deinen Zug mit „Passen“.',
    position: () => position(COUNT),
    solution: { type: 'pass' },
    success: 'Passen beide nacheinander, beginnt die Auszählung. Hier hätte Schwarz 45 Punkte, Weiß 36 plus 7,5 Komi = 43,5.',
    retry: 'Ein Stein ins eigene oder fremde Gebiet bringt nichts. Nutze „Passen“.',
  },
];

export const lessonSets: readonly LessonSet<GoState, GoMove>[] = [{ id: 'einstieg', title: 'Einstieg', hint: '4 kurze Lektionen am Brett', seats: 2, lessons }];
