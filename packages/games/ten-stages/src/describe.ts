/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import { cardName, COLOR_NAMES } from './cards';
import { requirementLabel, stageLabel, type Meld } from './melds';
import type { TenStagesMove, TenStagesView } from './rules';

export function meldLabel(meld: Meld): string {
  const base = requirementLabel({ kind: meld.kind, size: meld.cards.length });
  switch (meld.kind) {
    case 'set':
      return `${base} ${meld.value}`;
    case 'run':
      return `Folge ${meld.low}–${meld.high}`;
    case 'colorRun':
      return `${COLOR_NAMES[meld.color!]} Folge ${meld.low}–${meld.high}`;
    case 'color':
      return `${meld.cards.length} × ${COLOR_NAMES[meld.color!]}`;
    case 'even':
      return `${meld.cards.length} gerade`;
    case 'odd':
      return `${meld.cards.length} ungerade`;
  }
}

export function describeMove(view: TenStagesView, move: TenStagesMove): string {
  switch (move.type) {
    case 'ready':
      return 'Weiter zur nächsten Hand';
    case 'choose':
      return `Stufe ${move.stage + 1} wählen: ${stageLabel(view.ladder[move.stage] ?? [])}`;
    case 'draw':
      return move.from === 'deck' ? 'Vom Stapel ziehen' : move.from === 'discard' ? `Ablage nehmen${view.discardTop !== null ? ` (${cardName(view.discardTop)})` : ''}` : 'Karte vom Merkplatz nehmen';
    case 'lay':
      return `Stufe auslegen: ${move.groups.map((g) => g.map(cardName).join(', ')).join(' | ')}`;
    case 'hit': {
      const meld = view.melds.find((m) => m.id === move.meld);
      const where = meld ? `${meldLabel(meld)} von Platz ${meld.owner + 1}, Auslage ${meld.id + 1}` : `Auslage ${move.meld + 1}`;
      const end = move.end === 'low' ? ' unten' : move.end === 'high' ? ' oben' : '';
      return `${cardName(move.card)} an ${where}${end} anlegen`;
    }
    case 'discard':
      return move.target !== undefined ? `Aussetzen abwerfen – Platz ${move.target + 1} setzt aus` : `${cardName(move.card)} abwerfen`;
    case 'save':
      return `${cardName(move.card)} auf den Merkplatz legen`;
  }
}
