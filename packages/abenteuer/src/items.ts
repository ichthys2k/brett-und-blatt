/** Vorräte (höchstens drei je Person) und Andenken als Daten. */
import type { KeepsakeDef, SnackDef } from './types';

export const SNACK_SLOTS = 3;

const SNACK_LIST: SnackDef[] = [
  { id: 'apple-slice', name: 'Apfelschnitz', target: 'player', effects: [{ kind: 'courage', amount: 10, to: 'target' }] },
  { id: 'nut-bag', name: 'Nusstüte', target: 'none', effects: [{ kind: 'draw', count: 3, to: 'self' }] },
  { id: 'berry-juice', name: 'Beerensaft', target: 'none', effects: [{ kind: 'energy', amount: 2, to: 'self' }] },
  { id: 'camomile-tea', name: 'Kamillentee', target: 'none', effects: [{ kind: 'calm', amount: 10, to: 'party' }] },
  { id: 'giggle-cookie', name: 'Lachkeks', target: 'opponent', effects: [{ kind: 'soothe', amount: 15, to: 'target' }] },
  { id: 'fizz-powder', name: 'Brausepulver', target: 'none', effects: [{ kind: 'status', status: 'giggle', amount: 4, to: 'foes' }] },
];

const KEEPSAKE_LIST: KeepsakeDef[] = [
  { id: 'lucky-chestnut', name: 'Glückskastanie', text: 'Nach jeder gewonnenen Begegnung +3 Mut.', healAfterWin: 3 },
  { id: 'wool-socks', name: 'Wollsocken', text: 'Jede Begegnung beginnt mit 8 Gelassenheit.', start: [{ kind: 'calm', amount: 8, to: 'self' }] },
  { id: 'honey-spoon', name: 'Honiglöffel', text: 'Jede Begegnung beginnt mit 2 Honig.', hero: 'bear', start: [{ kind: 'honey', amount: 2 }] },
  { id: 'glass-marble', name: 'Glasmurmel', text: 'In der ersten Runde ziehst du 2 Karten mehr.', start: [{ kind: 'draw', count: 2, to: 'self' }] },
  { id: 'soft-feather', name: 'Kitzelfeder', text: 'Jede Begegnung beginnt mit Kichern 2 bei allen Gegenübern.', start: [{ kind: 'status', status: 'giggle', amount: 2, to: 'foes' }] },
  { id: 'daisy-chain', name: 'Gänseblümchenkranz', text: 'Jede Begegnung beginnt mit Schwung 1.', start: [{ kind: 'status', status: 'momentum', amount: 1, to: 'self' }] },
  { id: 'little-bell', name: 'Glöckchen', text: 'In jeder dritten Runde +1 Tatendrang.', round: { every: 3, effects: [{ kind: 'energy', amount: 1, to: 'self' }] } },
  { id: 'big-jar', name: 'Großer Honigtopf', text: 'Der Honigvorrat fasst 2 mehr; jede Begegnung beginnt mit 1 Honig.', hero: 'bear', reserveBonus: 2, start: [{ kind: 'honey', amount: 1 }] },
  { id: 'riddle-book', name: 'Rätselbuch', text: 'Jede Begegnung beginnt mit 2 Schläue.', hero: 'fox', start: [{ kind: 'honey', amount: 2 }] },
  { id: 'log-cart', name: 'Holzkarren', text: 'Der Holzvorrat fasst 2 mehr; jede Begegnung beginnt mit 1 Holz.', hero: 'beaver', reserveBonus: 2, start: [{ kind: 'honey', amount: 1 }] },
  { id: 'cosy-pillow', name: 'Kuschelkissen', text: 'Ausruhen am Lagerfeuer bringt 8 Mut mehr.', restBonus: 8 },
  { id: 'shiny-button', name: 'Blanker Knopf', text: 'Nach jeder gewonnenen Begegnung +10 Knappen.', coinsAfterWin: 10 },
  { id: 'market-basket', name: 'Marktkorb', text: 'Beim Händler ist alles ein Viertel billiger.', discount: 25 },
];

export const SNACKS: Record<string, SnackDef> = Object.fromEntries(SNACK_LIST.map((s) => [s.id, s]));
export const KEEPSAKES: Record<string, KeepsakeDef> = Object.fromEntries(KEEPSAKE_LIST.map((k) => [k.id, k]));

export function snackDef(id: string): SnackDef {
  const snack = SNACKS[id];
  if (!snack) throw new Error(`Unbekannter Vorrat: ${id}`);
  return snack;
}

export function keepsakeDef(id: string): KeepsakeDef {
  const keepsake = KEEPSAKES[id];
  if (!keepsake) throw new Error(`Unbekanntes Andenken: ${id}`);
  return keepsake;
}
