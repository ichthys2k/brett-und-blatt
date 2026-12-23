/** Schach (#2384): ein Einstieg in fünf Stellungen und eine Handvoll Aufgaben „Matt in 1“, je als FEN. */
import type { Lesson, LessonSet } from '@brett-und-blatt/engine';
import { setupFromFen, turnSeat, type BoardMove, type ChessMove, type ChessState, type Promotion } from './rules';

/** `e2e4`, `c7c8q` → Zug. */
export function lanMove(lan: string): BoardMove {
  const move: BoardMove = { type: 'move', from: lan.slice(0, 2), to: lan.slice(2, 4) };
  return lan[4] ? { ...move, promotion: lan[4] as Promotion } : move;
}

const lanOf = (move: ChessMove) => (move.type === 'move' ? `${move.from}${move.to}${move.promotion ?? ''}` : '');

interface Puzzle {
  id: string;
  title: string;
  fen: string;
  /** Alle richtigen Züge; der erste wird gezeigt. */
  moves: readonly [string, ...string[]];
  text: string;
  success: string;
  retry?: string;
}

const lesson = ({ moves, fen, ...rest }: Puzzle): Lesson<ChessState, ChessMove> => ({
  ...rest,
  position: () => setupFromFen(fen),
  seat: turnSeat(fen),
  solution: lanMove(moves[0]),
  accepts: (move) => moves.includes(lanOf(move)),
});

export const BASICS: readonly Puzzle[] = [
  { id: 'bauer', title: 'Der Bauer schlägt schräg', fen: '4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1', moves: ['e4d5'], text: 'Bauern ziehen geradeaus, schlagen aber ein Feld schräg nach vorn. Schlag den Springer.', success: 'Richtig. Geradeaus hätte der Bauer nicht schlagen können.', retry: 'Der Springer steht schräg vor deinem Bauern.' },
  { id: 'gabel', title: 'Die Springergabel', fen: 'q3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', moves: ['d5c7'], text: 'Ein Springer kann zwei Figuren zugleich angreifen. Gib dem König Schach und greif dabei die Dame an.', success: 'Gabel! Der König muss weg, danach schlägst du die Dame.', retry: 'Such ein Feld, von dem der Springer König und Dame erreicht.' },
  { id: 'rochade', title: 'Die Rochade', fen: '4k3/8/8/8/8/8/5PPP/4K2R w K - 0 1', moves: ['e1g1'], text: 'Haben König und Turm noch nicht gezogen und ist der Weg frei, darf der König zwei Felder zum Turm rücken; der Turm springt auf die andere Seite. Rochiere.', success: 'Der König steht sicher, der Turm ist im Spiel.', retry: 'Zieh den König zwei Felder nach rechts.' },
  { id: 'umwandlung', title: 'Umwandlung', fen: '7k/4P3/8/8/8/8/8/4K3 w - - 0 1', moves: ['e7e8q'], text: 'Erreicht ein Bauer die letzte Reihe, wird er zur Dame, zum Turm, Läufer oder Springer. Hol dir eine Dame.', success: 'Aus dem Bauern ist eine Dame geworden – mit Schach.', retry: 'Zieh den Bauern nach e8 und wähle die Dame.' },
  { id: 'schach', title: 'Schach abwehren', fen: '4r1k1/8/8/8/8/8/3B1P1P/4K3 w - - 0 1', moves: ['d2e3'], text: 'Dein König steht im Schach. Man kann ausweichen, die Figur schlagen oder eine eigene dazwischenstellen. Stell den Läufer dazwischen.', success: 'Der Läufer blockt den Turm.', retry: 'Gesucht ist der Läuferzug zwischen Turm und König.' },
];

const mate = (id: number, fen: string, moves: readonly [string, ...string[]], success: string): Puzzle => ({
  id: `matt-${id}`,
  title: `Matt in 1 – Aufgabe ${id}`,
  fen,
  moves,
  text: `${turnSeat(fen) === 0 ? 'Weiß' : 'Schwarz'} ist am Zug und setzt in einem Zug matt.`,
  success,
  retry: 'Das ist noch kein Matt: Der König darf danach weder ausweichen noch den Angreifer schlagen oder blocken.',
});

export const MATES: readonly Puzzle[] = [
  mate(1, '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['a1a8'], 'Grundreihenmatt: Die eigenen Bauern sperren den König ein.'),
  mate(2, '5k2/8/5K2/8/8/8/8/7R w - - 0 1', ['h1h8'], 'Der eigene König nimmt die Fluchtfelder, der Turm gibt das Matt.'),
  mate(3, '7k/1R6/R7/8/8/8/8/6K1 w - - 0 1', ['a6a8'], 'Zwei Türme: Einer hält die Reihe, der andere gibt Schach.'),
  mate(4, '7k/8/6K1/8/8/8/8/1Q6 w - - 0 1', ['b1b8'], 'Dame und König arbeiten zusammen.'),
  mate(5, '6k1/8/6K1/8/8/8/8/4Q3 w - - 0 1', ['e1e8'], 'Matt auf der Grundreihe.'),
  mate(6, '3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', ['d8d1'], 'Auch Schwarz kann die schwache Grundreihe nutzen.'),
  mate(7, 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', ['d8h4'], 'Das Narrenmatt – das kürzeste Matt überhaupt.'),
  mate(8, 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', ['h5f7'], 'Das Schäfermatt: Die Dame auf f7, vom Läufer gedeckt.'),
  mate(9, '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', ['g5f7'], 'Ersticktes Matt: Der König ist von eigenen Figuren eingebaut.'),
  mate(10, '7k/7p/5N2/8/8/8/8/6RK w - - 0 1', ['g1g8'], 'Springer und Turm: Der Springer deckt den Turm.'),
  mate(11, '6k1/5p1p/5PpQ/8/8/8/8/6K1 w - - 0 1', ['h6g7'], 'Der Bauer deckt die Dame direkt vor dem König.'),
  mate(12, 'k7/2P5/1K6/8/8/8/8/8 w - - 0 1', ['c7c8q', 'c7c8r'], 'Umwandlung mit Matt – Dame oder Turm, beides gewinnt.'),
];

export const basics = BASICS.map(lesson);
export const mates = MATES.map(lesson);

export const lessonSets: readonly LessonSet<ChessState, ChessMove>[] = [
  { id: 'einstieg', title: 'Einstieg', hint: '5 kurze Lektionen am Brett', seats: 2, lessons: basics },
  { id: 'matt', title: 'Matt in 1', hint: `${mates.length} Aufgaben`, seats: 2, lessons: mates },
];
