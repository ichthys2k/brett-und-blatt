import { SammelWorldView } from './WorldStage';

export { SammelStage, SammelWorldView, type SammelHudSnapshot, type SammelStageProps, type SammelWorldViewProps } from './WorldStage';

/** Einheitlicher UI-Einstiegspunkt für den Lazy-Weltlader in `apps/web/src/lib/worlds.ts`. */
export const worldUi = SammelWorldView;
