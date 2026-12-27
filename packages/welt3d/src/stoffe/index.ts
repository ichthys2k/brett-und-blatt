/*
 * Kleine Shader-Bausteine für eigene Stoffe (`onBeforeCompile` oder `ShaderMaterial`): bewegte Wellen, Spiegelung des
 * Himmels nach Blickwinkel, Schaum am Ufer, Effekte auf den Figuren. Ohne zusätzliche Zeichenaufrufe, Zielbilder oder Nachbearbeitung.
 */
export { GLSL_HIMMEL, HIMMEL_SPIEGEL, NACHT_LICHT, eigenerHimmel, himmelLicht, type HimmelUniforms } from './himmel';
export { GLSL_WASSER, uferNetz, wasserStoff, type WasserOptionen } from './wasser';
export { GLSL_WELLEN } from './wellen';
export { ringNetz } from './ringe';
export { GLSL_SCHAUM } from './schaum';
export { figurEffekte, ruesteFigur, ruesteSaum, type FigurEffekte, type FigurZiel } from './figur';
export { GLSL_SCHNEE } from './schnee';
export { fleckBild, fleckTeile, mitSchattenKarte, schattenKarte, type SchattenKarte, type Standfleck } from './fleck';
