/*
 * Vollbild und Maus-Fang für alle 3D-Welten (Cornelius 22.12.2026: eine Bedienung aus einem Guss). Eigener Einstieg ohne three und
 * R3F (`@brett-und-blatt/welt3d/immersion`), damit Menüseiten das Paket nicht in ihr Haupt-Bündel ziehen.
 */
export { MausFang, FANG_TIMEOUT_MS, FANG_WIEDERHOLUNG_MS, type FangZustand } from './mausFang';
export {
  immersionMenuItems,
  useVollbildMaus,
  vollbildMausEnabled,
  vollbildStandard,
  mausfangStandard,
  type ImmersionMenuItem,
  type VollbildMaus,
  type VollbildMausOptions,
} from './vollbildMaus';
export { mouseInverted, setMouseInverted, subscribeMouseInverted } from './mouseInvert';
