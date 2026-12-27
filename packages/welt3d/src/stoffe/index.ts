/*
 * Kleine Shader-Bausteine für eigene Stoffe (`onBeforeCompile` oder `ShaderMaterial`): bewegte Wellen, Spiegelung des
 * Himmels nach Blickwinkel, Schaum am Ufer. Ohne zusätzliche Zeichenaufrufe, Zielbilder oder Nachbearbeitung.
 */
export { GLSL_HIMMEL, HIMMEL_SPIEGEL, NACHT_LICHT, eigenerHimmel, himmelLicht, type HimmelUniforms } from './himmel';
export { GLSL_WASSER, uferNetz, wasserStoff, type WasserOptionen } from './wasser';
export { GLSL_WELLEN } from './wellen';
export { GLSL_SCHAUM } from './schaum';
