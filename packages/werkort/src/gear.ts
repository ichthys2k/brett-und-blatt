/** Was die Figur neben dem Beutel hat: ihre Werkzeuge und Setzlinge. Beides belegt keinen Platz im Beutel. */
import { isSpecies, type SpeciesId } from '@brett-und-blatt/gelaende';
import { amountOf, change, tally, type Tally } from './bag';

/** 0 bloße Hände, 1 Stein, 2 Eisen. Feste Nummern, sie stehen in Spielständen. */
export type Tier = 0 | 1 | 2;
export type ToolId = 'hoe' | 'axe';

export interface Gear {
  readonly tools: Readonly<Record<ToolId, Tier>>;
  /** Nummer der Baumart → Setzlinge. */
  readonly saplings: Tally;
}

export const EMPTY_GEAR: Gear = { tools: { hoe: 0, axe: 0 }, saplings: [] };

export const setTool = (gear: Gear, tool: ToolId, tier: Tier): Gear => ({ ...gear, tools: { ...gear.tools, [tool]: tier } });
export const saplingsOf = (gear: Gear, species: SpeciesId): number => amountOf(gear.saplings, species);
export const changeSaplings = (gear: Gear, species: SpeciesId, by: number): Gear => ({ ...gear, saplings: change(gear.saplings, species, by) });

const isTier = (v: unknown): v is Tier => v === 0 || v === 1 || v === 2;

export function validGear(v: unknown): v is Gear {
  if (typeof v !== 'object' || v === null) return false;
  const { tools, saplings } = v as Partial<Gear>;
  return typeof tools === 'object' && tools !== null && isTier(tools.hoe) && isTier(tools.axe) && tally(saplings) && saplings.every(([id]) => isSpecies(id));
}
