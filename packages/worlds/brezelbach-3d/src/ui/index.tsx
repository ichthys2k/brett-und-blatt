import { Brezel3dWorldView } from './WorldStage';

export {
  Brezel3dStage,
  Brezel3dWorldView,
  type Brezel3dHudSnapshot,
  type Brezel3dStageProps,
  type Brezel3dWorldViewProps,
} from './WorldStage';

/** Einheitlicher UI-Einstiegspunkt für den Lazy-Weltlader in `apps/web/src/lib/worlds.ts`. */
export const worldUi = Brezel3dWorldView;
