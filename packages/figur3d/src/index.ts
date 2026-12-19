/*
 * Klötzchen-Spielfigur in 3D (#1587). Schwer (three.js): nur über `React.lazy` laden. Leichtes ohne three.js liegt
 * unter `@brett-und-blatt/figur3d/light`.
 */

export { buildFigure3d, type Figure3d, type Figure3dMix, type Figure3dOptions } from './build';
export { FigureStage, type FigureStageProps } from './FigureStage';
export { PartyWorld, PARTY_COLUMNS, type PartyBackdrop, type PartyWorldFigure, type PartyWorldProps } from './PartyWorld';
export { patternPixels, PATTERN_SIZE } from './patterns';
export { canUseWebGL, figure3dQuality, type Figure3dQuality } from './light';

export { FigureStage as default } from './FigureStage';
