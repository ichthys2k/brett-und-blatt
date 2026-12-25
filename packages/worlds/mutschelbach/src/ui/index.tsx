import { MutschelbachWorldView } from './WorldStage';

export { Gelaende, type GelaendeProps } from './Gelaende';
export { MutschelbachWorldView, type MarktGeschichte, type MuehleGeschichte, type OrtGeschichte, type MutschelbachWorldViewProps } from './WorldStage';

/** Einheitlicher UI-Einstiegspunkt für den Lazy-Weltlader in `apps/web/src/lib/worlds.ts`. */
export const worldUi = MutschelbachWorldView;
