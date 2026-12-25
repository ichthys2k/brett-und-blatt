import type { ArenaState } from './types';

/** Gewonnene Fahnen: geschmolzene Schneemänner der anderen. */
export const flagsOf = (s: ArenaState, team: 1 | 2): number => s.snowmen.filter((f) => f.team !== team && f.dry <= 0).length;
/** Schneekraft: Rest der eigenen Schneemänner und der Teamfahne. */
export const snowOf = (s: ArenaState, team: 1 | 2): number => Math.round([...s.snowmen, ...s.banners].reduce((a, f) => a + (f.team === team ? f.dry : 0), 0));
