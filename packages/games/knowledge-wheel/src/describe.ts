/** Zugtexte (#335): kurze deutsche Beschreibung eines Zugs, nur aus der Sicht. */
import { BOARD, fieldName } from './board';
import { CATEGORIES } from './questions';
import type { KnowledgeWheelMove, KnowledgeWheelState } from './rules';

export function categoryName(category: number | null): string {
  return category === null ? '' : (CATEGORIES[category]?.name ?? `Kategorie ${category + 1}`);
}

export function fieldLabel(id: number): string {
  const field = BOARD[id]!;
  if (field.kind === 'again') return `${fieldName(id)} (nochmal würfeln)`;
  if (field.kind === 'hub') return fieldName(id);
  return `${fieldName(id)} (${categoryName(field.category)})`;
}

export function describeMove(view: KnowledgeWheelState, move: KnowledgeWheelMove): string {
  switch (move.type) {
    case 'roll':
      return 'Würfeln';
    case 'move':
      return `Nach ${fieldLabel(move.to)}`;
    case 'pick':
      return `Kategorie ${categoryName(move.category)}`;
    case 'vote':
      return `Schlussfrage aus ${categoryName(move.category)}`;
    case 'answer': {
      if (move.option < 0) return 'Keine Antwort';
      const text = view.question?.options[move.option];
      return `${String.fromCharCode(65 + move.option)}: ${text ?? `Antwort ${move.option + 1}`}`;
    }
  }
}
