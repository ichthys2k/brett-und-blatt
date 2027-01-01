/** Was beim Graben geschieht, als Meldungen für Klang, Anzeige und Quests. Nie, wie lange jemand braucht. */
import type { StationKind } from '@brett-und-blatt/werkort';
import type { WareId } from '@brett-und-blatt/fabrik';
import type { Upgrade } from './tools';
import { WILD_WOOD, type WildSpecies } from './wild';
import { SPECIES, materialOf, type MaterialId, type SpeciesId, type Stage } from '@brett-und-blatt/gelaende';

/** `bounds`: Rand oder außerhalb jedes Gebiets. `kept`: hier steht oder liegt etwas. `far`: zu weit weg. `empty`: nichts davon
 * im Beutel. `tree`: Ein Baum steht im Weg. `taken`: Hier wächst schon etwas. `hard`: zu hart für bloße
 * Hände. `station`: Hier steht Werkbank oder Ofen. `job`: Hier steht, was man für jemanden gebaut hat.
 * `rail`: Hier liegt ein Gleis oder der fertige Boden dafür.
 * Am gemeinsamen Berg: `floor`: Sohle oder Rand erreicht. `shared`: Hier wird nur gegraben. `offline`: keine Verbindung. */
export type Refusal = 'bounds' | 'kept' | 'far' | 'empty' | 'tree' | 'taken' | 'hard' | 'station' | 'job' | 'rail' | 'floor' | 'cleared' | 'shared' | 'offline' | 'plot';
/** Warum vor der Figur nichts stehen kann. */
export type BuildRefusal = 'steep' | 'blocked';

export type Deed =
  /** `wares`: So viele ganze Waren kamen durch diesen Stich im Beutel zusammen. */
  | { kind: 'dug'; i: number; j: number; material: MaterialId; units: number; wares: number }
  | { kind: 'dumped'; i: number; j: number; material: MaterialId; units: number; wares: number }
  /** Ein Schlag, der den Baum noch nicht fällt. */
  | { kind: 'chopped'; i: number; j: number }
  | { kind: 'felled'; i: number; j: number; species: SpeciesId; stage: Stage; wood: number; saplings: number }
  /** Dasselbe draußen in der Welt; `x`, `z` in Metern. */
  | { kind: 'wildChopped'; x: number; z: number }
  | { kind: 'wildFelled'; x: number; z: number; species: WildSpecies; wood: number; saplings: number }
  /** Neben sich abgelegt oder vom Boden aufgehoben; `left` liegt noch da, weil es nicht in den Beutel passt. */
  | { kind: 'dropped'; ware: WareId; wares: number }
  /** Weggeworfen, wo Abgelegtes nicht liegen bleibt. */
  | { kind: 'discarded'; ware: WareId; wares: number }
  | { kind: 'picked'; ware: WareId; wares: number; left: number }
  /** Hier liegt schon zu viel. */
  | { kind: 'heapsFull' }
  | { kind: 'planted'; i: number; j: number; species: SpeciesId }
  | { kind: 'crafted'; upgrade: Upgrade }
  | { kind: 'built'; station: StationKind }
  | { kind: 'cleared'; station: StationKind }
  | { kind: 'noRoom'; reason: BuildRefusal }
  /** Der Ofen ist gefüllt. */
  | { kind: 'stoked'; iron: number }
  | { kind: 'smelted'; iron: number }
  /** Waren für einen Auftrag gebracht. */
  | { kind: 'brought'; job: string; wares: number }
  /** Ein Auftrag ist abgeschlossen. */
  | { kind: 'helped'; job: string; title: string }
  /** Es rutscht deutlich nach; höchstens alle zwei Sekunden, solange es anhält. */
  | { kind: 'slid'; units: number }
  /** Beides einmal je Drücken, nicht je Stich. */
  | { kind: 'bagFull' }
  | { kind: 'refused'; reason: Refusal };

/** Name und Anzahl für `worldEvent` der Quests. Gezählt werden nur ganze Waren. */
export interface QuestDeed {
  name: string;
  count: number;
}

/** Je Tat nur der genaue Name wie `dug:clay`, `felled:spruce`, `crafted:stone-axe`, `built:oven` oder `smelted:iron`: ein Quest-Ziel `dug`
 * passt schon auf `dug:clay` (`goalMatches`), der kurze Name daneben zählte doppelt. */
export function questDeeds(deeds: readonly Deed[]): QuestDeed[] {
  const counts = new Map<string, number>();
  const add = (kind: string, detail: string, count: number) => {
    const name = `${kind}:${detail}`;
    if (count > 0) counts.set(name, (counts.get(name) ?? 0) + count);
  };
  for (const deed of deeds) {
    if (deed.kind === 'dug' || deed.kind === 'dumped') add(deed.kind, materialOf(deed.material).key, deed.wares);
    else if (deed.kind === 'felled' || deed.kind === 'planted') add(deed.kind, SPECIES[deed.species].key, 1);
    else if (deed.kind === 'wildFelled') add('felled', WILD_WOOD[deed.species].key, 1);
    else if (deed.kind === 'crafted') add(deed.kind, deed.upgrade.id, 1);
    else if (deed.kind === 'built') add(deed.kind, deed.station, 1);
    else if (deed.kind === 'smelted') add(deed.kind, 'iron', deed.iron);
    else if (deed.kind === 'helped') add(deed.kind, deed.job, 1);
  }
  return [...counts].map(([name, count]) => ({ name, count }));
}
