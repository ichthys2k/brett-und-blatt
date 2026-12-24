/* Die Landschaften mit Pflanzen, Orten und Tieren (#2256); neue kommen als eigene Datei dazu. */
import type { Biom } from '../biome';
import { ACHALM_BIOM } from './achalm';
import { ALBPASS } from './albpass';
import { BAMBUSBERGE } from './bambusberge';
import { BUCHENWALD } from './buchenwald';
import { REGENWALD } from './regenwald';
import { SAVANNE } from './savanne';
import { SONNENSTEINE } from './sonnensteine';
import { STREUOBSTWIESE } from './streuobstwiese';
import { WUESTE } from './wueste';

export { GLEIT_ZONE } from './achalm';
export const BIOME: readonly Biom[] = [BUCHENWALD, SONNENSTEINE, STREUOBSTWIESE, ACHALM_BIOM];
/** Fernes Land hinter der alten Weltgrenze (#2257): Seine Pflanzen entstehen erst in der Nähe (`fernKacheln.ts`). */
export const FERNE_BIOME: readonly Biom[] = [ALBPASS, SAVANNE, BAMBUSBERGE, REGENWALD, WUESTE];
export const ALLE_BIOME: readonly Biom[] = [...BIOME, ...FERNE_BIOME];
