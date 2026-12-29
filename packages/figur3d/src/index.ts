/*
 * Klötzchen-Spielfigur in 3D (#1587). Schwer (three.js): nur über `React.lazy` laden. Leichtes ohne three.js liegt
 * unter `@brett-und-blatt/figur3d/light`.
 */

export { figurEffekte, ruesteFigur, ruesteSaum, type FigurEffekte, type FigurZiel } from './effekte';
export { buildFigure3d, type Figure3d, type Figure3dMix, type Figure3dOptions } from './build';
export { FigureStage, type FigureStageProps } from './FigureStage';
export { PartyWorld, PARTY_COLUMNS, type PartyBackdrop, type PartyWorldFigure, type PartyWorldProps } from './PartyWorld';
export { GeberStage, geberBild, type GeberStageProps } from './GeberStage';
export { buildGeberFigure, type GeberFigur } from './stil/geber';
export * from './geber';
export { patternPixels, PATTERN_SIZE } from './patterns';
export { buildKenneyFigure, kenneyClipFor, KENNEY_FIGURE_HEIGHT, loadKenneyFigure, type KenneyClip } from './kenney';
export {
  FIGURE_STYLE_KEY,
  FIGURE_STYLES,
  KENNEY_FIGURE_IDS,
  DEFAULT_USER_STYLE,
  DRAWN_STYLES,
  DRAWN_STYLE_IDS,
  USER_STYLES,
  isDrawnStyle,
  type DrawnStyleId,
  canUseWebGL,
  figure3dQuality,
  figureStyle,
  initFigureStyle,
  kenneyFigureFor,
  parseFigureStyle,
  resolveFigureStyle,
  saveFigureStyle,
  setFigureStyle,
  type Figure3dQuality,
  type FigureStyle,
  type KenneyFigureId,
} from './light';

export { FigureStage as default } from './FigureStage';
