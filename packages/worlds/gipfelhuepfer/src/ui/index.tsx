import { GipfelWorldView } from './WorldStage';

export { GipfelStage, GipfelWorldView, type GipfelHudSnapshot, type GipfelRunResult, type GipfelStageProps, type GipfelWorldViewProps } from './WorldStage';

/** Einheitlicher UI-Einstiegspunkt für den Lazy-Weltlader in `apps/web/src/lib/worlds.ts`. */
export const worldUi = GipfelWorldView;
