/** Was beim Graben geschieht, als Meldungen für Klang, Anzeige und Quests. Nie, wie lange jemand braucht. */
import { materialOf, type MaterialId } from '@brett-und-blatt/gelaende';

/** `bounds`: Rand oder außerhalb jedes Gebiets. `kept`: hier steht oder liegt etwas. `far`: zu weit weg. `empty`: nichts davon im Beutel. */
export type Refusal = 'bounds' | 'kept' | 'far' | 'empty';

export type Deed =
  /** `wares`: So viele ganze Waren kamen durch diesen Stich im Beutel zusammen. */
  | { kind: 'dug'; i: number; j: number; material: MaterialId; units: number; wares: number }
  | { kind: 'dumped'; i: number; j: number; material: MaterialId; units: number; wares: number }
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

/** `dug` und `dumped` zählen jeden Stoff, `dug:clay` nur diesen. */
export function questDeeds(deeds: readonly Deed[]): QuestDeed[] {
  const counts = new Map<string, number>();
  for (const deed of deeds) {
    if ((deed.kind !== 'dug' && deed.kind !== 'dumped') || deed.wares === 0) continue;
    for (const name of [deed.kind, `${deed.kind}:${materialOf(deed.material).key}`]) counts.set(name, (counts.get(name) ?? 0) + deed.wares);
  }
  return [...counts].map(([name, count]) => ({ name, count }));
}
