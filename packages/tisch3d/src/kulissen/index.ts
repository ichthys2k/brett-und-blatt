/** Kulissen-System (#1498): austauschbare Umgebungen um den 3D-Tisch, zugeordnet je Tischart und Spiel. */
export * from './types';
export { tableFootprint, tableKindOf, squareFootprint } from './tischart';
export { BACKDROPS, BACKDROP_ASSIGNMENT, FALLBACK_BACKDROP, backdropFits, backdropFor, backdropsForKind, type BackdropAssignment, type BackdropChoice, type BackdropRequest, type GameBackdropEntry } from './registry';
export { scalePointLight, flickerIntensity, reducedMotion } from './bausteine/licht';
export { NightSkybox, NIGHT_SKY_FOG_COLOR, NIGHT_SKY_HORIZON, SKYBOX_BASE_RADIUS, skyboxRadiusForScale, type NightSkyboxProps } from './bausteine/NightSkybox';
export { EveningFireflies } from './bausteine/Gluehwuermchen';
export { TableBursts, boardPieces, detectBursts, type BoardPieces } from './bausteine/Funken';
export { MARKET_FREE_RADIUS, MARKET_SQUARE_BUILDINGS, Marktplatz, marketCamera, marketSpread, trayX, vrTablePosition, type MarketBuildingKind, type MarketBuildingPlacement } from './marktplatz/Marktplatz';
export { useBackdrop, type StagedBackdrop } from './useBackdrop';
export { BACKDROP_SAMPLE_GAMES } from './beispiele';
export { eigeneKulisse } from './diorama/eigene';
export { PLAN_HALB, STIMMUNGEN, WETTER_NAMEN, mitWetter, VORLAGEN, WERKZEUGE, entferne, griffe, lesen, mitStimmung, setze, skaliere, stimmungVon, vergroesserbar, verschiebe, type Griff, type GriffRef } from './diorama/bauen';
export { WETTER, type KulisseDoc, type Wetter } from './diorama/doc';
export { setzeBodenkachel, type Bodenkachel } from './bausteine/bodenkachel';
export { miniaturDoc, miniaturKulisse, type MiniaturVorgabe } from './schauplatz/Miniatur';
