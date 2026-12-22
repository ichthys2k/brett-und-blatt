/** Die Karten als Daten; die Regeltexte entstehen daraus in `text.ts`. */
import { BEAVER, FOX, HARE } from './heroCards';
import type { CardDef, Effect, HeroId } from './types';

type BearCard = Omit<CardDef, 'hero'>;

const BEAR: BearCard[] = [
  // Startkarten
  { id: 'paw-nudge', name: 'Tatzenstups', type: 'deed', cost: 1, target: 'opponent', effects: [{ kind: 'soothe', amount: 6, to: 'target' }] },
  { id: 'thick-fur', name: 'Dickes Fell', type: 'stance', cost: 1, target: 'none', effects: [{ kind: 'calm', amount: 5, to: 'self' }] },
  {
    id: 'deep-hum', name: 'Tiefes Summen', type: 'deed', cost: 2, target: 'opponent',
    effects: [{ kind: 'soothe', amount: 8, to: 'target' }, { kind: 'status', status: 'touched', amount: 2, to: 'target' }],
  },
  { id: 'broad-back', name: 'Breiter Rücken', type: 'stance', cost: 1, target: 'player', effects: [{ kind: 'calm', amount: 6, to: 'target' }] },

  // Belohnungen
  { id: 'bear-hug', name: 'Bärenumarmung', type: 'deed', cost: 2, target: 'opponent', effects: [{ kind: 'soothe', amount: 14, to: 'target' }] },
  { id: 'paw-dance', name: 'Tapsentanz', type: 'deed', cost: 1, target: 'opponent', effects: [{ kind: 'soothe', amount: 4, times: 2, to: 'target' }] },
  { id: 'somersault', name: 'Purzelbaum', type: 'deed', cost: 1, target: 'none', effects: [{ kind: 'soothe', amount: 5, to: 'foes' }] },
  { id: 'belly-tickle', name: 'Bauchkitzeln', type: 'deed', cost: 1, target: 'opponent', effects: [{ kind: 'status', status: 'giggle', amount: 4, to: 'target' }] },
  {
    id: 'big-helping', name: 'Großer Nachschlag', type: 'deed', cost: 1, honey: 'all', target: 'opponent',
    effects: [{ kind: 'soothe', amount: 6, perHoney: 5, to: 'target' }],
  },
  {
    id: 'sway-step', name: 'Wiegeschritt', type: 'stance', cost: 1, target: 'opponent',
    effects: [{ kind: 'calm', amount: 5, to: 'self' }, { kind: 'status', status: 'distracted', amount: 1, to: 'target' }],
  },
  { id: 'cosy-nap', name: 'Nickerchen', type: 'stance', cost: 2, target: 'none', effects: [{ kind: 'calm', amount: 12, to: 'self' }, { kind: 'honey', amount: 1 }] },
  { id: 'round-dance', name: 'Ringelreihen', type: 'stance', cost: 2, target: 'none', effects: [{ kind: 'calm', amount: 7, to: 'party' }] },
  { id: 'honey-bread', name: 'Honigbrot reichen', type: 'stance', cost: 1, honey: 1, target: 'player', exhaust: true, effects: [{ kind: 'courage', amount: 6, to: 'target' }] },
  {
    id: 'cheer-up', name: 'Mutmach-Brummen', type: 'stance', cost: 1, target: 'player', exhaust: true,
    effects: [{ kind: 'energy', amount: 1, to: 'target' }, { kind: 'draw', count: 2, to: 'target' }],
  },
  { id: 'honey-jar', name: 'Honigtopf', type: 'stance', cost: 0, target: 'none', exhaust: true, effects: [{ kind: 'honey', amount: 2 }] },
  { id: 'story-time', name: 'Geschichtenstunde', type: 'stance', cost: 1, target: 'none', effects: [{ kind: 'draw', count: 2, to: 'self' }] },
  { id: 'warm-up', name: 'Warmtanzen', type: 'habit', cost: 1, target: 'none', effects: [{ kind: 'status', status: 'momentum', amount: 2, to: 'self' }] },
  { id: 'snug-den', name: 'Gemütliche Höhle', type: 'habit', cost: 1, target: 'none', effects: [], habit: { on: 'roundEnd', effects: [{ kind: 'calm', amount: 3, to: 'self' }] } },
  { id: 'bee-friends', name: 'Bienenfreunde', type: 'habit', cost: 1, target: 'none', effects: [], habit: { on: 'roundStart', effects: [{ kind: 'honey', amount: 1 }] } },

  { id: 'ear-wiggle', name: 'Ohrenwackeln', type: 'deed', cost: 0, target: 'opponent', effects: [{ kind: 'soothe', amount: 3, to: 'target' }] },
  { id: 'paw-clap', name: 'Tatzenklatschen', type: 'deed', cost: 1, target: 'opponent', effects: [{ kind: 'soothe', amount: 9, to: 'target' }] },
  { id: 'berry-share', name: 'Beeren teilen', type: 'deed', cost: 1, target: 'opponent', effects: [{ kind: 'soothe', amount: 6, to: 'target' }, { kind: 'calm', amount: 4, to: 'self' }] },
  { id: 'bear-joke', name: 'Bärenwitz', type: 'deed', cost: 1, target: 'opponent', effects: [{ kind: 'soothe', amount: 5, to: 'target' }, { kind: 'status', status: 'giggle', amount: 2, to: 'target' }] },
  { id: 'friendly-growl', name: 'Freundliches Brummen', type: 'deed', cost: 1, target: 'none', effects: [{ kind: 'soothe', amount: 3, to: 'foes' }, { kind: 'draw', count: 1, to: 'self' }] },
  { id: 'honey-scent', name: 'Honigduft', type: 'deed', cost: 1, target: 'opponent', effects: [{ kind: 'soothe', amount: 6, to: 'target' }, { kind: 'honey', amount: 1 }] },
  { id: 'lullaby', name: 'Wiegenlied', type: 'deed', cost: 1, target: 'opponent', effects: [{ kind: 'soothe', amount: 4, to: 'target' }, { kind: 'status', status: 'distracted', amount: 2, to: 'target' }] },
  { id: 'bear-dance', name: 'Bärentanz', type: 'deed', cost: 2, target: 'opponent', rarity: 'rare', effects: [{ kind: 'soothe', amount: 6, times: 3, to: 'target' }] },
  { id: 'campfire-song', name: 'Lagerfeuerlied', type: 'deed', cost: 2, target: 'none', rarity: 'rare', effects: [{ kind: 'soothe', amount: 10, to: 'foes' }] },
  { id: 'honey-drizzle', name: 'Honigregen', type: 'deed', cost: 1, honey: 'all', target: 'none', rarity: 'rare', effects: [{ kind: 'soothe', amount: 4, perHoney: 3, to: 'foes' }] },
  { id: 'tickle-chain', name: 'Kitzelkette', type: 'deed', cost: 2, target: 'none', rarity: 'rare', effects: [{ kind: 'status', status: 'giggle', amount: 4, to: 'foes' }] },
  { id: 'heart-story', name: 'Herzensgeschichte', type: 'deed', cost: 1, target: 'none', exhaust: true, effects: [{ kind: 'status', status: 'touched', amount: 2, to: 'foes' }, { kind: 'draw', count: 1, to: 'self' }] },
  { id: 'roll-over', name: 'Auf den Rücken rollen', type: 'stance', cost: 1, target: 'none', effects: [{ kind: 'calm', amount: 5, to: 'self' }, { kind: 'draw', count: 1, to: 'self' }] },
  { id: 'fur-wall', name: 'Fellwand', type: 'stance', cost: 2, target: 'none', effects: [{ kind: 'calm', amount: 14, to: 'self' }] },
  { id: 'shared-blanket', name: 'Gemeinsame Decke', type: 'stance', cost: 1, target: 'none', effects: [{ kind: 'calm', amount: 4, to: 'party' }] },
  { id: 'deep-breath', name: 'Tief durchatmen', type: 'stance', cost: 0, target: 'none', exhaust: true, effects: [{ kind: 'energy', amount: 1, to: 'self' }, { kind: 'draw', count: 1, to: 'self' }], upgrade: { effects: [{ kind: 'energy', amount: 2, to: 'self' }, { kind: 'draw', count: 1, to: 'self' }] } },
  { id: 'stretch', name: 'Ausgiebig strecken', type: 'stance', cost: 1, target: 'none', exhaust: true, effects: [{ kind: 'calm', amount: 6, to: 'self' }, { kind: 'status', status: 'momentum', amount: 1, to: 'self' }] },
  { id: 'team-cheer', name: 'Anfeuern', type: 'stance', cost: 2, target: 'none', exhaust: true, rarity: 'rare', effects: [{ kind: 'status', status: 'momentum', amount: 2, to: 'party' }], upgrade: { cost: 1 } },
  { id: 'picnic', name: 'Picknickpause', type: 'stance', cost: 1, honey: 2, target: 'none', exhaust: true, rarity: 'rare', effects: [{ kind: 'courage', amount: 5, to: 'party' }] },
  { id: 'humming-round', name: 'Brummelrunde', type: 'habit', cost: 2, target: 'none', rarity: 'rare', effects: [], habit: { on: 'roundEnd', effects: [{ kind: 'soothe', amount: 3, to: 'foes' }] } },
  { id: 'bookworm', name: 'Leseratte', type: 'habit', cost: 1, target: 'none', effects: [], habit: { on: 'roundStart', effects: [{ kind: 'draw', count: 1, to: 'self' }] } },
  { id: 'early-bird', name: 'Frühaufsteher', type: 'habit', cost: 3, target: 'none', rarity: 'rare', effects: [], habit: { on: 'roundStart', effects: [{ kind: 'energy', amount: 1, to: 'self' }] }, upgrade: { cost: 2 } },
];

/** Kennung der verbesserten Fassung: Grundkennung plus `+`. */
export const UPGRADE_MARK = '+';

function improve(effect: Effect): Effect {
  switch (effect.kind) {
    case 'soothe':
      return { ...effect, amount: effect.amount + (effect.times ? 2 : 3), ...(effect.perHoney ? { perHoney: effect.perHoney + 1 } : {}) };
    case 'calm':
    case 'courage':
      return { ...effect, amount: effect.amount + 3 };
    case 'draw':
      return { ...effect, count: effect.count + 1 };
    default:
      return { ...effect, amount: effect.amount + 1 };
  }
}

/** Die verbesserte Fassung einer Karte. */
function upgraded(card: CardDef): CardDef {
  const next: CardDef = card.upgrade
    ? { ...card, ...card.upgrade }
    : { ...card, effects: card.effects.map(improve), ...(card.habit ? { habit: { on: card.habit.on, effects: card.habit.effects.map(improve) } } : {}) };
  return { ...next, id: `${card.id}${UPGRADE_MARK}`, name: `${card.name}${UPGRADE_MARK}` };
}

/** Alle Grundkarten; verbesserte Fassungen liefert `cardDef`. */
const DECKS: Record<HeroId, BearCard[]> = { bear: BEAR, fox: FOX, hare: HARE, beaver: BEAVER };
export const CARDS: Record<string, CardDef> = Object.fromEntries(
  (Object.keys(DECKS) as HeroId[]).flatMap((hero) => DECKS[hero].map((card) => [card.id, { ...card, hero }])),
);
const UPGRADED: Record<string, CardDef> = Object.fromEntries(Object.values(CARDS).map((card) => [`${card.id}${UPGRADE_MARK}`, upgraded(card)]));

export const isUpgraded = (id: string): boolean => id.endsWith(UPGRADE_MARK);

export function cardDef(id: string): CardDef {
  const card = CARDS[id] ?? UPGRADED[id];
  if (!card) throw new Error(`Unbekannte Karte: ${id}`);
  return card;
}
