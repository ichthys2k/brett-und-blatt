/** Bäume draußen in der Welt, die man fällen darf. Sie stehen, wo die Welt sie zeichnet; hier zählt nur, was sie geben. */
import { SPECIES, type SpeciesId } from '@brett-und-blatt/gelaende';

/** Stamm in Dezimetern der Welt. */
export interface WildTree {
  x: number;
  z: number;
  /** Steht dabei, wenn mehrere hier bauen: Nicht jedes Gerät zeichnet draußen dieselben Bäume. */
  species?: WildSpecies;
}

/** 0 = weder Buche noch Fichte, etwa Eiche oder Palme. Setzlinge gibt es davon keine. */
export type WildSpecies = SpeciesId | 0;

/** Wie ein ausgewachsener Baum im Wäldchen. */
export const WILD_WOOD: Readonly<Record<WildSpecies, { key: string; wood: number; work: number; saplings: number }>> = {
  0: { key: 'other', wood: 4, work: 40, saplings: 0 },
  1: { key: SPECIES[1].key, wood: SPECIES[1].wood, work: SPECIES[1].work, saplings: 2 },
  2: { key: SPECIES[2].key, wood: SPECIES[2].wood, work: SPECIES[2].work, saplings: 2 },
};

export const toWild = (x: number, z: number): WildTree => ({ x: Math.round(x * 10) + 0, z: Math.round(z * 10) + 0 });
