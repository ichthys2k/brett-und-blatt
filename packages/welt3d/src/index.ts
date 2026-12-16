/*
 * Haupteinstieg `@brett-und-blatt/welt3d` (#1611, W0 #1612).
 * Nur über `React.lazy` oder `import()` laden, sobald W1–W4 hier `WorldCanvas`,
 * `WorldCameraRig`, `AvatarRig3D`, `LevelLoader`, `BoxBuilder` und `WorldNet` ergänzen.
 * Für Tests, Worker und Server steht `@brett-und-blatt/welt3d/light` bereit.
 */

export * from './light';
export { canUseWebGL, figure3dQuality, type Figure3dQuality } from '@brett-und-blatt/figur3d/light';

export const WELT3D_VERSION = 1;
