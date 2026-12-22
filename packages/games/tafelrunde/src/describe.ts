import { AUGMENTS, COACHES, FIELD_COLS, FIGURES, ITEMS, XP_COST, XP_STEP } from './data';
import { sameSpot, type Spot, type TafelrundeMove } from './rules';
import type { TafelrundeView } from './view';

/** „Feld C1“ (Spalte A–G, Reihe 1 ist vorn) oder „Bank 3“. */
export const spotName = (spot: Spot): string => (spot.zone === 'bench' ? `Bank ${spot.index + 1}` : `Feld ${'ABCDEFG'[spot.index % FIELD_COLS]}${Math.floor(spot.index / FIELD_COLS) + 1}`);
const shells = (n: number): string => (n === 1 ? '1 Mutschel' : `${n} Mutscheln`);

/** Zugtext aus der Sicht des ziehenden Platzes (#335). */
export function describeMove(view: TafelrundeView, move: TafelrundeMove): string {
  const own = view.own;
  const unit = (spot: Spot): string => {
    const u = own?.units.find((o) => sameSpot(o.at, spot));
    return u ? `${FIGURES[u.figure].name}${u.stars > 1 ? ` mit ${u.stars} Sternen` : ''}` : 'Figur';
  };
  switch (move.type) {
    case 'coach':
      return `${COACHES[move.coach].name} als Spielleiter wählen`;
    case 'augment': {
      const id = own?.augmentOffers[move.slot];
      return id ? `Verstärkung ${AUGMENTS[id].name} wählen (Angebot ${move.slot + 1})` : `Angebot ${move.slot + 1} wählen`;
    }
    case 'take': {
      const offer = view.carousel?.offers[move.slot];
      return offer ? `${FIGURES[offer.figure].name} mit ${ITEMS[offer.item].name} aus dem Karussell nehmen (Platz ${move.slot + 1})` : `Karussellplatz ${move.slot + 1} nehmen`;
    }
    case 'buy': {
      const figure = own?.shop[move.slot];
      return figure ? `${FIGURES[figure].name} kaufen (Ladenplatz ${move.slot + 1}, ${shells(FIGURES[figure].cost)})` : `Ladenplatz ${move.slot + 1} kaufen`;
    }
    case 'sell': {
      const u = own?.units.find((o) => sameSpot(o.at, move.at));
      return `${unit(move.at)} von ${spotName(move.at)} verkaufen${u ? ` (bringt ${shells(u.sellFor)})` : ''}`;
    }
    case 'reroll':
      return own?.rerollCost === 0 ? 'Laden umsonst wechseln' : `Laden wechseln (${shells(own?.rerollCost ?? 0)})`;
    case 'freeze':
      return own?.frozen ? 'Laden wieder lösen' : 'Laden für die nächste Runde festhalten';
    case 'xp':
      return `${XP_STEP} Erfahrung kaufen (${shells(XP_COST)})`;
    case 'move':
      return own?.units.some((o) => sameSpot(o.at, move.to)) ? `${unit(move.from)} (${spotName(move.from)}) mit ${unit(move.to)} (${spotName(move.to)}) tauschen` : `${unit(move.from)} von ${spotName(move.from)} auf ${spotName(move.to)}`;
    case 'equip': {
      const item = own?.items[move.item];
      return `${item ? ITEMS[item].name : 'Ausrüstung'} für ${unit(move.at)} auf ${spotName(move.at)}`;
    }
    case 'answer': {
      const text = own?.question?.options[move.option];
      return text === undefined ? `Antwort ${move.option + 1}` : `Antwort ${'ABCD'[move.option]}: ${text}`;
    }
    case 'ready':
      return 'Fertig';
    case 'batch':
      return `Planung mit ${move.actions.length} ${move.actions.length === 1 ? 'Handlung' : 'Handlungen'}`;
    case 'next':
      return 'Weiter';
    case 'leave':
      return 'Aufgeben';
    case 'close':
      return 'Die Zeit ist um';
  }
}
