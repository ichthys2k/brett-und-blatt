/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import { CASTLE, NODES, VILLAGE } from './board';
import type { WoodMove, WoodState } from './rules';

/** Name eines Feldes für Menschen: Dorf, Schlosstor, Baumfeld oder Nummer. */
export function fieldName(field: number): string {
  if (field === VILLAGE) return 'Dorf';
  if (field === CASTLE) return 'Schlosstor';
  const tree = NODES[field]?.tree;
  return tree === null || tree === undefined ? `Feld ${field}` : `Baum ${tree + 1}`;
}

export function describeMove(_view: WoodState, move: WoodMove): string {
  switch (move.type) {
    case 'roll':
      return 'Würfeln';
    case 'skip':
      return 'Kein Zug möglich – weiter';
    case 'step':
      return `Mit der ${move.die} zu ${fieldName(move.to)}`;
    case 'magic':
      return move.kind === 'castle'
        ? 'Zauber: zum Schlosstor'
        : move.kind === 'shuffle'
          ? 'Zauber: Wunschkarte wegzaubern'
          : `Zauber: zu Baum ${move.tree + 1}`;
    case 'guess':
      return `Baum ${move.tree + 1} melden`;
    case 'wait':
      return 'Nicht melden, am Tor warten';
  }
}
