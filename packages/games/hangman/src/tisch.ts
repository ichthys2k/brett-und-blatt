/**
 * Tischbeschreibung (Tisch-Baukasten S6, #969): das Wort mit Lücken und die Fehlversuche auf der Kreidetafel, darunter die
 * Buchstaben als Plättchen; geraten werden sie durch Antippen, benutzte sind grau.
 */
import { signImageLines, type TableAction, type TableObject, type TableSpec, type Zone, tableQuestion } from '@brett-und-blatt/engine';
import { imageOf, type HangmanMove, type HangmanState } from './rules';

const COLS = 9;

export function table(view: HangmanState, moves: readonly HangmanMove[], seat: number | null): TableSpec {
  const board = view.boards[seat !== null && view.mode !== 'coop' ? Math.min(seat, view.boards.length - 1) : 0] ?? view.boards[0]!;
  const letters = [...new Set([...moves.map((m) => m.letter), ...board.guessedLetters, ...board.wrongLetters])].sort();
  const cell = 0.055;
  const rows = Math.ceil(letters.length / COLS);
  const zones: Zone[] = [
    { kind: 'sign', id: 'wort', lines: [[...board.maskedWord].join(' '), ...signImageLines(imageOf(view, board)), `Fehler: ${board.mistakes} von ${view.maxMistakes}${board.wrongLetters.length ? ` (${board.wrongLetters.join(' ')})` : ''}`], at: [0, -0.3] },
    { kind: 'grid', id: 'buchstaben', shared: { zone: 'hand' }, cols: COLS, rows: Math.max(1, rows), cell, plate: [COLS * cell + 0.03, Math.max(1, rows) * cell + 0.03], color: '#3f2a18', finish: {} },
  ];
  const used = new Set([...board.guessedLetters, ...board.wrongLetters]);
  const objects: TableObject[] = letters.map((l, i) => ({ kind: 'tile', id: `buchstabe-${l}`, spot: { zone: 'buchstaben', at: i }, label: l, background: used.has(l) ? '#8a8580' : '#f3dfae', color: used.has(l) ? '#d9d4cc' : '#1d1510' }));
  const actions: TableAction[] = [];
  if (seat !== null) moves.forEach((m, i) => actions.push({ kind: 'tap', path: [{ zone: 'buchstaben', at: letters.indexOf(m.letter) }], move: i }));
  return { zones, objects, actions, ...tableQuestion('', { image: imageOf(view, board) }), hint: view.ownList ? 'Eigene Wörter' : view.category };
}
