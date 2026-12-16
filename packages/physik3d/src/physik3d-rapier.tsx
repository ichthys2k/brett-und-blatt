/**
 * Haupteinstieg mit Rapier (`@react-three/rapier`, `#1455`). Dieser Einstieg darf in der Web-App
 * nur dynamisch über `React.lazy` oder `import()` geladen werden, damit das 2D-Start-Bundle frei
 * von Rapier/WASM bleibt; für den schnellen Start gibt es `@brett-und-blatt/physik3d/light`.
 */
export { PhysicsTable as default, PhysicsTable, PHYSICS_STEP, type PhysicsTableProps } from './PhysicsTable';
export { StaticColliders } from './StaticColliders';
export { KnockedBodies, type KnockedBodiesProps } from './KnockedBodies';
export * from './WorldPhysics';
export * from './light';
