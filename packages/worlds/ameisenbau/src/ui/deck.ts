import { symbolIcon, type DeckCommand, type DeckSpec, type HudIcon } from '@brett-und-blatt/hud/light';
import { FLAG_UNBUILT } from '@brett-und-blatt/strategie/light';
import { QUEUE_MAX, ROOMS, ROOM_KINDS, UNITS, kindOf, roomOf, type RoomKind, type UnitKind } from '../rules';
import { hatchBlock, roomBlock } from './actions';
import type { AntSession } from './session';

/* Inhalt der Knopfleiste je nach Auswahl; höchstens neun Plätze. */

export const UNIT_ICONS: Readonly<Record<UnitKind, HudIcon>> = { arbeiterin: symbolIcon('bauer'), waechterin: symbolIcon('schild') };
export const ROOM_ICONS: Readonly<Record<RoomKind, HudIcon>> = { kinderstube: symbolIcon('herz'), vorratskammer: symbolIcon('keks'), pilzgarten: symbolIcon('blatt'), wachstube: symbolIcon('schild') };

type Cell = DeckCommand | null;
const cell = (id: string, label: string, icon: string, extra: Partial<DeckCommand> = {}): DeckCommand => ({ id, label, icon: symbolIcon(icon), ...extra });
const noDot = (t: string): string => t.replace(/\.$/, '');
const priceOf = (s: AntSession, cost: number): Partial<DeckCommand> => ({ cost: { Krümel: cost }, price: [{ value: cost, color: '#b9772e', short: cost > (s.frame?.v[0] ?? 0) }] });
const block = (why: string | null): Partial<DeckCommand> => (why ? { disabled: true, reason: why } : {});

export type DeckPage = 'leer' | 'arbeiterinnen' | 'waechterinnen' | 'platz' | 'erde' | 'baustelle';

export function deckFor(s: AntSession): DeckSpec & { page: DeckPage } {
  const make = (page: DeckPage, label: string, icon: HudIcon, grid: Cell[]): DeckSpec & { page: DeckPage } => ({ page, modes: [{ id: page, label, icon, grid }] });
  const go = cell('go', 'Gehen', 'gehen', { hint: 'Dann das Ziel anklicken', pressed: s.targeting?.mode === 'go' });
  const stop = cell('stop', 'Stopp', 'anhalten', { hint: 'Stehen bleiben' });
  const home = cell('home', 'Heim', 'haus', { hint: 'Zurück in den Bau, dort trocknen alle schnell' });
  if (s.unitIds('waechterin').length > 0) {
    return make('waechterinnen', 'Wächterinnen', UNIT_ICONS.waechterin, [cell('adv', 'Vorrücken', 'nass', { hint: 'Hinlaufen und unterwegs Tautropfen spritzen', pressed: s.targeting?.mode === 'adv' }), go, home, stop]);
  }
  if (s.unitIds('arbeiterin').length > 0) {
    return make('arbeiterinnen', 'Arbeiterinnen', UNIT_ICONS.arbeiterin, [cell('gather', 'Sammeln', 'sammeln', { hint: 'Zur besten Futterstelle, die ihr kennt' }), go, home, stop]);
  }
  const v = s.picked();
  const k = v ? kindOf(v.kind) : null;
  if (k === 'platz') {
    return make('platz', 'Kammer einrichten', symbolIcon('bauen'), ROOM_KINDS.map((r) => ({ id: `build:${r}`, label: ROOMS[r].name, icon: ROOM_ICONS[r], hint: noDot(ROOMS[r].text), ...priceOf(s, ROOMS[r].cost), ...block(roomBlock(s, r)) })));
  }
  if (v && k === 'erde' && Math.sign(v.x) === (s.team === 1 ? -1 : 1)) {
    return make('erde', 'Erde', symbolIcon('bauen'), [cell('dig', 'Graben', 'bauen', { hint: 'Die zwei nächsten Arbeiterinnen kommen', ...block(v.extra === 1 ? null : 'Dahin führt noch kein Gang') })]);
  }
  if (v && roomOf(v.kind) && v.team === s.team && v.flags & FLAG_UNBUILT) {
    return make('baustelle', `${ROOMS[roomOf(v.kind)!].name} entsteht`, ROOM_ICONS[roomOf(v.kind)!], [cell('help', 'Mithelfen', 'bauen', { hint: 'Die zwei nächsten Arbeiterinnen kommen' }), cell('cancel', 'Abbrechen', 'kreuz', { hint: 'Die Krümel kommen zurück' })]);
  }
  const eggs = Math.max(0, (s.frame?.q.length ?? 0) - 1);
  const egg = (u: UnitKind): DeckCommand => ({ id: `train:${u}`, label: UNITS[u].name, icon: UNIT_ICONS[u], hint: noDot(UNITS[u].text), ...priceOf(s, UNITS[u].cost), ...block(hatchBlock(s, u)) });
  return make('leer', 'Schlüpfen lassen', symbolIcon('herz'), [
    egg('arbeiterin'),
    egg('waechterin'),
    cell('spot', 'Nächster Bauplatz', 'bauen', { hint: 'Freier Raum oder Erde zum Graben' }),
    cell('workers', 'Alle Arbeiterinnen wählen', 'gruppe'),
    cell('homeView', 'Zur Königin schauen', 'haus'),
    { ...cell('cancel', `Letztes Ei zurücknehmen (${eggs} von ${QUEUE_MAX})`, 'kreuz', { hint: 'Die Krümel kommen zurück' }), ...block(eggs > 0 ? null : 'Gerade liegt kein Ei bereit') },
  ]);
}
