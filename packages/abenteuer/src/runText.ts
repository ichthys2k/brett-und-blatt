/** Zugtexte des Laufs. */
import { cardDef } from './cards';
import { EVENTS } from './events';
import { HEROES } from './heroes';
import { keepsakeDef, snackDef } from './items';
import { NODE_NAMES } from './map';
import { nodeById, type RunMove, type RunView } from './run';
import { describeMove as describeEncounterMove } from './text';

/** Kurzer deutscher Text zu einem erlaubten Zug, nur aus der Sicht. */
export function describeRunMove(view: RunView, seat: number, move: RunMove): string {
  const { phase } = view;
  const card = (id: string | undefined) => cardDef(id!).name;
  const deck = (index: number) => card(view.players[seat]!.deck[index]);
  switch (move.type) {
    case 'play':
    case 'snack':
    case 'ready':
      if (phase.kind !== 'encounter') throw new Error('Gerade keine Begegnung.');
      return describeEncounterMove(phase.encounter, seat, move);
    case 'hero':
      return `${HEROES[move.hero].name} wählen`;
    case 'vote': {
      const node = nodeById(view.map, move.node);
      return `Weg wählen: ${NODE_NAMES[node.type]} (Feld ${node.col + 1})`;
    }
    case 'take-card':
      return `${card(phase.kind === 'reward' ? phase.cards[seat]![move.index] : undefined)} nehmen`;
    case 'take-keepsake':
      return `${keepsakeDef(phase.kind === 'treasure' ? phase.keepsakes[seat]![move.index]! : '').name} nehmen`;
    case 'skip':
      return 'Nichts nehmen';
    case 'rest':
      return 'Ausruhen';
    case 'upgrade':
      return `${deck(move.index)} verbessern`;
    case 'buy-card':
      return `${card(phase.kind === 'merchant' ? phase.shops[seat]!.cards[move.index]!.id : undefined)} kaufen`;
    case 'buy-keepsake':
      return `${keepsakeDef(phase.kind === 'merchant' ? phase.shops[seat]!.keepsake!.id : '').name} kaufen`;
    case 'buy-snack':
      return `${snackDef(phase.kind === 'merchant' ? phase.shops[seat]!.snacks[move.index]!.id : '').name} kaufen`;
    case 'remove-card':
      return `${deck(move.index)} ablegen`;
    case 'leave':
      return 'Weitergehen';
    case 'choose':
      return EVENTS[phase.kind === 'event' ? phase.event : '']!.options.find((o) => o.id === move.option)!.label;
  }
}
