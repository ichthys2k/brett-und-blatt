# 2026-12-20 – Wegfindung für Figuren (#2110, A3 aus #2107)

- `packages/welt3d/src/nav/navgrid.ts`: Begehbarkeitsraster (`NavGrid`) aus Voxeln (`buildVoxelNavGrid`, `refreshVoxelNavCells`) oder flach (`createFlatNavGrid`), A*-Suche `findPath` mit Aufstieg 1 / Abstieg 2 Stufen, ohne Ecken zu schneiden, Teilweg bei unerreichbarem Ziel.
- `packages/welt3d/src/nav/agent.ts`: Figurenverhalten `stepNavAgent` (Folgen, Wandern, Hingehen, Ausweichen), Zufall von außen, Berechnung nur bei der Raumleitung. Export über `@brett-und-blatt/welt3d/light`.
- Pilot `packages/worlds/brezelbach-3d/src/gaeste.ts`: Dorfgäste auf der Insel (Raster aus den Gebäuden, Wandern, erster Gast folgt dem Spieler). Noch nicht in `WorldStage` und Netz eingehängt (Darstellung und Posen-Versand folgen).
- Tests: `packages/welt3d/test/welt3d-wegfindung.test.ts`, `packages/worlds/brezelbach-3d/test/gaeste.test.ts`.
