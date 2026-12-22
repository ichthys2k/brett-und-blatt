/**
 * Tischbeschreibung (Tisch-Baukasten S7, #1024): Das Ausgangswort auf dem Schild, ein Textfeld für jedes gefundene
 * Wort; „Runde beenden“ als Knopf.
 */
import { entryTable, signImageLines, type TableSpec } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { WordSaladMove, WordSaladState } from './rules';

export function table(view: WordSaladState, moves: readonly WordSaladMove[], seat: number | null): TableSpec {
  const word = view.currentDisplay ?? view.currentStem;
  return entryTable<WordSaladMove>({
    moves,
    answerType: 'submit',
    field: 'word',
    placeholder: '',
    entry: moves.some((m) => m.type === 'submit') ? { mode: 'text', prompt: `Wörter aus „${word}“` } : null,
    sign: [`Wörter aus „${word}“`, ...signImageLines(view.currentImage)],
    image: view.currentImage,
    label: (m) => describeMove(view as never, m),
    seats: view.seats ?? 1,
    me: seat,
  });
}
