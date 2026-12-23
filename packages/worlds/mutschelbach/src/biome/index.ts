/* Die Landschaften mit Pflanzen, Orten und Tieren (#2256); neue kommen als eigene Datei dazu. */
import type { Biom } from '../biome';
import { ACHALM_BIOM } from './achalm';
import { BUCHENWALD } from './buchenwald';
import { SONNENSTEINE } from './sonnensteine';
import { STREUOBSTWIESE } from './streuobstwiese';

export { GLEIT_ZONE } from './achalm';
export const BIOME: readonly Biom[] = [BUCHENWALD, SONNENSTEINE, STREUOBSTWIESE, ACHALM_BIOM];
