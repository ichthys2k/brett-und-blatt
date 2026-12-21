import { symbolIcon, type DeckCommand, type DeckSpec } from '@brett-und-blatt/hud/light';
import { FLAG_UNBUILT } from '@brett-und-blatt/strategie/light';
import { BUILDINGS, QUEUE_MAX, UNITS, UPGRADE_DEFS } from '../data';
import { UPGRADES, type BuildingKind, type UnitKind } from '../types';
import { BUILDING_ICONS, UNIT_ICONS, UPGRADE_ICONS, buildingOf, costOf } from './kinds';
import { ABILITY, ABILITY_OF, buildBlock, readyFor, trainBlock, trainerFor, upgradeBlock } from './orders';
import type { LandSession } from './session';

/*
 * Inhalt der neun Knöpfe je nach Auswahl. Gleiches bleibt am gleichen Platz: Stopp auf A, Halten auf S, Heim auf Y.
 */

export const BUILD_ORDER: readonly BuildingKind[] = ['muehle', 'huette', 'werkstatt', 'brunnen', 'burg'];
export const QUICK_UNITS: readonly UnitKind[] = ['bauer', 'laeufer', 'bube', 'springer'];

const FORMATION_NAMES = { haufen: 'Haufen', reihe: 'Reihe', kreis: 'Kreis' } as const;
type Cell = DeckCommand | null;
const cell = (id: string, label: string, icon: string, extra: Partial<DeckCommand> = {}): DeckCommand => ({ id, label, icon: symbolIcon(icon), ...extra });
const noDot = (text: string): string => text.replace(/\.$/, '');
/** Preis am Knopf: blauer Punkt Farbe, brauner Punkt Holz. */
const priceOf = (s: LandSession, d: { color: number; wood: number }): Partial<DeckCommand> => {
  const have = s.stock();
  return { price: [...(d.color ? [{ value: d.color, color: '#2f8fd8', short: d.color > have.color }] : []), ...(d.wood ? [{ value: d.wood, color: '#9a6231', short: d.wood > have.wood }] : [])] };
};
const block = (reason: string | null): Partial<DeckCommand> => (reason ? { disabled: true, reason } : {});

function trainCell(s: LandSession, k: UnitKind, among: ReturnType<LandSession['ownBuildings']>): DeckCommand {
  const def = UNITS[k];
  const at = trainerFor(s, k, among);
  const why = at ? trainBlock(s, k, s.queueOf(at.id).jobs.length) : k === 'bauer' || k === 'laeufer' ? 'Das Haus fehlt' : 'Braucht eine fertige Werkstatt';
  return { id: `train:${k}`, label: def.name, icon: UNIT_ICONS[k], hint: noDot(def.text), cost: { ...costOf(def), [def.supply === 1 ? 'Platz' : 'Plätze']: def.supply }, ...priceOf(s, def), ...block(why) };
}

export type DeckPage = 'leer' | 'figuren' | 'bauern' | 'bauen' | 'gebaeude' | 'baustelle' | 'fremd';

export function deckFor(s: LandSession): DeckSpec & { page: DeckPage } {
  const t = s.targeting;
  const lead = s.leadKind();
  const make = (page: DeckPage, label: string, icon: DeckCommand['icon'], grid: Cell[]): DeckSpec & { page: DeckPage } => ({ page, modes: [{ id: page, label, icon, grid }] });

  if (lead && s.buildPage) {
    const cells: Cell[] = BUILD_ORDER.map((b) => {
      const def = BUILDINGS[b];
      return { id: `build:${b}`, label: def.name, icon: BUILDING_ICONS[b], hint: noDot(def.text), cost: costOf(def), ...priceOf(s, def), pressed: t?.mode === 'build' && t.building === b, ...block(buildBlock(s, b)) };
    });
    return make('bauen', 'Bauen', symbolIcon('bauen'), [...cells, null, null, null, cell('back', 'Zurück', 'zurueck')]);
  }

  if (lead) {
    const kinds = s.selectedKinds();
    const stop = cell('stop', 'Stopp', 'anhalten', { hint: 'Alles liegen lassen und stehen bleiben' });
    const hold = cell('hold', 'Halten', 'schild', { hint: 'Stehen bleiben und nur in Reichweite Wasser werfen' });
    const home = cell('home', 'Heim zum Trocknen', 'trocken', { hint: 'Am Haus trocknen alle schnell' });
    const go = cell('go', 'Gehen', 'gehen', { hint: 'Dann das Ziel anklicken', pressed: t?.mode === 'go' });
    const formation = cell('formation', `Aufstellung: ${FORMATION_NAMES[s.formation]}`, 'formation', { hint: 'Wechselt zwischen Haufen, Reihe und Kreis' });
    const next = kinds.length > 1 ? cell('sub', 'Nächste Art', 'ebenen', { hint: 'Zeigt die Befehle der nächsten Figurenart (Tab)' }) : null;
    if (lead === 'bauer') {
      return make('bauern', 'Bauern', UNIT_ICONS.bauer, [
        cell('buildPage', 'Bauen', 'bauen', { hint: 'Gebäude aussuchen' }),
        cell('gather:farbblume', 'Farbe sammeln', 'farbe', { hint: 'Zur nächsten Farbblume' }),
        cell('gather:baum', 'Holz sammeln', 'holz', { hint: 'Zum nächsten Baum' }),
        stop,
        hold,
        go,
        home,
        formation,
        next,
      ]);
    }
    const ability = ABILITY_OF[lead];
    let special: Cell = null;
    if (ability) {
      const def = ABILITY[ability];
      const waiting = s.selectedUnits().map((v) => s.note(v.id).cooldown).filter((cd) => cd > 0);
      const ready = readyFor(s, ability).length > 0;
      special = cell('ability', def.name, ability === 'sprung' ? 'sprung' : 'farbe', {
        hint: `${def.hint}. Reichweite ${def.range} m`,
        pressed: t?.mode === 'ability',
        ...block(ready ? null : `Noch ${Math.ceil(Math.min(...waiting, def.cooldown))} s Pause`),
      });
    }
    return make('figuren', UNITS[lead].plural, UNIT_ICONS[lead], [
      cell('advance', 'Vorrücken', 'pinsel', { hint: 'Hinlaufen, unterwegs färben und Wasser werfen', pressed: t?.mode === 'advance' }),
      go,
      special,
      stop,
      hold,
      cell('patrol', 'Streife', 'rochade', { hint: 'Zwischen hier und dem Ziel hin und her laufen', pressed: t?.mode === 'patrol' }),
      home,
      formation,
      next,
    ]);
  }

  const buildings = s.selectedBuildings();
  const b = buildings[0];
  if (b) {
    const kind = buildingOf(b.kind)!;
    const def = BUILDINGS[kind];
    const cancel = cell('cancel', b.flags & FLAG_UNBUILT ? 'Bau abbrechen' : 'Letzten Auftrag streichen', 'kreuz', { hint: 'Die Vorräte kommen zurück' });
    if (b.flags & FLAG_UNBUILT) return make('baustelle', `${def.name} im Bau`, BUILDING_ICONS[kind], [null, null, null, null, null, null, null, null, cancel]);
    const trains = def.trains.map((k) => trainCell(s, k, buildings));
    const upgrades: Cell[] =
      kind === 'burg'
        ? UPGRADES.map((k, i) => {
            const u = UPGRADE_DEFS[k];
            return { id: `upgrade:${k}`, label: u.name, icon: UPGRADE_ICONS[k], hint: noDot(u.text), cost: costOf(u), ...priceOf(s, u), pressed: s.frame?.up.includes(i) ?? false, ...block(upgradeBlock(s, k, i) ?? (s.queueOf(b.id).jobs.length >= QUEUE_MAX ? 'Die Reihe ist voll' : null)) };
          })
        : [null, null, null];
    const jobs = buildings.some((x) => s.queueOf(x.id).jobs.length > 0);
    return make('gebaeude', def.name, BUILDING_ICONS[kind], [
      trains[0] ?? null,
      trains[1] ?? null,
      null,
      ...upgrades,
      trains.length > 0 ? cell('rally', 'Sammelpunkt', 'sammelpunkt', { hint: 'Hierhin laufen neue Figuren', pressed: t?.mode === 'rally' }) : null,
      null,
      trains.length > 0 ? { ...cancel, ...block(jobs ? null : 'Die Reihe ist leer') } : null,
    ]);
  }

  // Ohne Auswahl: das Wichtigste geht trotzdem, ganz ohne Suchen.
  const idle = s.idleWorkers().length;
  return make(s.live.selected.size > 0 ? 'fremd' : 'leer', 'Schnell-Bau', symbolIcon('haus'), [
    ...QUICK_UNITS.slice(0, 3).map((k) => trainCell(s, k, [])),
    trainCell(s, 'springer', []),
    cell('all', 'Alle Figuren wählen', 'gruppe', { hint: 'Alle außer den Bauern' }),
    cell('idle', idle > 0 ? `Nächster freier Bauer (${idle})` : 'Nächster Bauer', 'bauer', { hint: idle > 0 ? 'Punkt-Taste' : 'Alle Bauern haben zu tun' }),
    cell('homeView', 'Zum Haus schauen', 'haus'),
    cell('map', 'Große Karte', 'karte'),
    cell('phrases', 'Zurufe ans Team', 'sprechblase'),
  ]);
}
