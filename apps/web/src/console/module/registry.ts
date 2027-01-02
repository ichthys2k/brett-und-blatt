import { FALT_MODULES } from './faltModules';
import { KOERPER_MODULES } from './koerperModules';
import { PROZENT_MODULES } from './prozentModules';
import { STELLENWERT_MODULES } from './stellenwertModules';
import type { Chapter, LearnModule } from './types';
import { ZAHLENSTRAHL_MODULES } from './zahlenstrahlModules';

export const CHAPTERS: readonly Chapter[] = ['Körper', 'Dezimalzahlen', 'Prozente'];

export const LEARN_MODULES: readonly LearnModule[] = [...FALT_MODULES, ...KOERPER_MODULES, ...STELLENWERT_MODULES, ...ZAHLENSTRAHL_MODULES, ...PROZENT_MODULES];

export const MODULE_IDS: ReadonlySet<string> = new Set(LEARN_MODULES.map((m) => m.id));

export const moduleById = (id: string) => LEARN_MODULES.find((m) => m.id === id);
