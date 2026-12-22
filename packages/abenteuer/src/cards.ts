/** Die Karten als Daten; die Regeltexte entstehen daraus in `text.ts`. */
import type { CardDef } from './types';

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
];

export const CARDS: Record<string, CardDef> = Object.fromEntries(BEAR.map((card) => [card.id, { ...card, hero: 'bear' }]));

export function cardDef(id: string): CardDef {
  const card = CARDS[id];
  if (!card) throw new Error(`Unbekannte Karte: ${id}`);
  return card;
}
