import { KloetzchenWorldView } from './WorldStage';

export {
  KloetzchenStage,
  KloetzchenWorldView,
  type KloetzchenHudSnapshot,
  type KloetzchenStageProps,
  type KloetzchenWorldViewProps,
} from './WorldStage';

/** Einheitlicher UI-Einstiegspunkt für den Lazy-Weltlader in `apps/web/src/lib/worlds.ts`. */
export const worldUi = KloetzchenWorldView;
