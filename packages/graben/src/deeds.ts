/** Was beim Graben geschieht, als Meldungen für Klang, Anzeige und Quests. Nie, wie lange jemand braucht. */
import type { Upgrade } from './tools';
import { SPECIES, materialOf, type MaterialId, type SpeciesId, type Stage } from '@brett-und-blatt/gelaende';

/** `bounds`: Rand oder außerhalb jedes Gebiets. `kept`: hier steht oder liegt etwas. `far`: zu weit weg. `empty`: nichts davon
 * im Beutel. `tree`: Ein Baum steht im Weg. `taken`: Hier wächst schon etwas. */
export type Refusal = 'bounds' | 'kept' | 'far' | 'empty' | 'tree' | 'taken';

export type Deed =
  /** `wares`: So viele ganze Waren kamen durch diesen Stich im Beutel zusammen. */
  | { kind: 'dug'; i: number; j: number; material: MaterialId; units: number; wares: number }
  | { kind: 'dumped'; i: number; j: number; material: MaterialId; units: number; wares: number }
  /** Ein Schlag, der den Baum noch nicht fällt. */
  | { kind: 'chopped'; i: number; j: number }
  | { kind: 'felled'; i: number; j: number; species: SpeciesId; stage: Stage; wood: number; saplings: number }
  | { kind: 'planted'; i: number; j: number; species: SpeciesId }
  | { kind: 'crafted'; upgrade: Upgrade }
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

/** `dug` und `dumped` zählen jeden Stoff, `dug:clay` nur diesen; ebenso `felled:spruce`, `planted:beech` und `crafted:stone-axe`. */
export function questDeeds(deeds: readonly Deed[]): QuestDeed[] {
  const counts = new Map<string, number>();
  const add = (kind: string, detail: string, count: number) => {
    if (count > 0) for (const name of [kind, `${kind}:${detail}`]) counts.set(name, (counts.get(name) ?? 0) + count);
  };
  for (const deed of deeds) {
    if (deed.kind === 'dug' || deed.kind === 'dumped') add(deed.kind, materialOf(deed.material).key, deed.wares);
    else if (deed.kind === 'felled' || deed.kind === 'planted') add(deed.kind, SPECIES[deed.species].key, 1);
    else if (deed.kind === 'crafted') add(deed.kind, deed.upgrade.id, 1);
  }
  return [...counts].map(([name, count]) => ({ name, count }));
}
