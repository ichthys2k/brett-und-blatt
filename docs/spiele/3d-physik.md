# Echte 3D-Spielfelder mit Figuren und Physik

Plan und Stand für das Vorhaben [#1461](https://github.com/ichthys2k/brett-und-blatt/issues/1461). Aufbauend auf dem Tisch-Baukasten ([#963](https://github.com/ichthys2k/brett-und-blatt/issues/963), `docs/spiele/spiele-3d-und-vr.md`), der VR-Taverne ([#906](https://github.com/ichthys2k/brett-und-blatt/issues/906), `docs/vr.md`), dem 3D-Schachbrett ([#710](https://github.com/ichthys2k/brett-und-blatt/issues/710)) und den 3D-Würfeln ([#811](https://github.com/ichthys2k/brett-und-blatt/issues/811)).

## Ziel

Spielfelder und Spielfiguren werden schrittweise **echt dreidimensional**: richtige 3D-Figuren, Physik mit Schwerkraft und Kollisionen – gleich am Handy (Querformat), am Desktop und in VR. Die 2D-Spielfelder bleiben; 3D ist eine zusätzliche Art, dieselben Spiele zu spielen. Modelle sollen zum Teil lokal am Desktop erzeugt werden.

## Grundsätze

1. **2D bleibt das Original:** 3D zeigt denselben Spielzustand (`TableSpec` aus `tisch.ts`).
2. **Der Server entscheidet, die Physik zeigt nur:** Physik schickt nie einen Zug. Figuren rasten auf erlaubten Zielen ein; Würfel rollen echt und landen auf dem festgelegten Wert.
3. **Eine Physik für alle Geräte:** gemeinsames Paket `packages/physik3d` (`@brett-und-blatt/physik3d`), genutzt von `apps/web` und `apps/xr`.
4. **Grundkörper bleiben Rückfall:** Fehlt ein Modell oder lädt es noch, stehen die bekannten Grundkörper auf dem Tisch.
5. **Erst beim Einschalten laden & feste Budgets:** Rapier-WASM und Modelle werden erst im 3D-Modus geladen (das 2D-Start-Bundle bleibt unverändert). Budgets: Figur LOD0 ≤ 3 000 Dreiecke / ≤ 150 KB, ganzes Brett ≤ 2 MB; Handy ≥ 60 Bilder/s, Quest 3 ≥ 72 Bilder/s.
6. **Bewegung reduzieren achten:** Bei `prefers-reduced-motion: reduce` oder abgeschalteter Einstellung bleibt die Physik aus.

## Entscheidungen (7.12.2026)

- Bestehende Engine bleibt: three.js + React Three Fiber + Rapier (`@dimforge/rapier3d-compat`, `@react-three/rapier`).
- Einstieg über P1 (Physik-Paket) und P2 (Würfel mit Physik), parallel P3 (lokale Pipeline Bild → 3D am Desktop).
- Lizenz selbst erzeugter 3D-Modelle: **CC BY-SA 4.0** mit Herkunftseintrag; Fremdmodelle bleiben **CC0 1.0**.
- Pilotspiel für echte 3D-Figuren: **Nicht ärgern!** (Kegel).

## Schritte und Stand

| Schritt | Thema | Issue | Stand |
| --- | --- | --- | --- |
| **P1** | Gemeinsames Physik-Paket `packages/physik3d` für Web, Handy und VR | [#1455](https://github.com/ichthys2k/brett-und-blatt/issues/1455) | **umgesetzt** (7.12.2026) |
| **P2** | Würfel mit echter Physik und festem Ergebnis (Würfelblock, Mäxle, Nicht ärgern!, Spielhelfer) | [#1456](https://github.com/ichthys2k/brett-und-blatt/issues/1456) | **umgesetzt** (8.12.2026) |
| **P3** | Lokale Pipeline Bild → 3D-Figur am Desktop (Probe: Kegel) | [#1457](https://github.com/ichthys2k/brett-und-blatt/issues/1457) | **umgesetzt** (8.12.2026) |
| **P4** | Figurenkatalog (`TableObject.model`) und Greifen mit Physik (Pilot Nicht ärgern!) | [#1458](https://github.com/ichthys2k/brett-und-blatt/issues/1458) | **umgesetzt** (8.12.2026) |
| **P5** | Figurensätze für weitere Spiele (Sammel-Issue) | [#1459](https://github.com/ichthys2k/brett-und-blatt/issues/1459) | **in Arbeit** (P5a #1467 Mühle & Dame umgesetzt; #1468–#1470 offen) |
| **P6** | Feinschliff (Schachuhr, Reversi-Wenden, Vier-in-einer-Reihe-Fallen, Go-Deckel) und stabiler 3D-Rauchtest (#1393) | [#1460](https://github.com/ichthys2k/brett-und-blatt/issues/1460) | **umgesetzt** (8.12.2026) |

## P1: Paket `packages/physik3d` (umgesetzt am 7.12.2026)

- **Leichter Einstieg (`@brett-und-blatt/physik3d/light`, `/knock`, `/colliders`):** ohne Rapier/WASM; enthält `knockStore`/`KnockStore`, die Umwerfen- und Ruhe-Rechnung (`knock.ts`), `Knockable` sowie die reine Kollisionsgeometrie `tableColliders(spec, table)` (Tischplatte, unsichtbarer 16-teiliger Tischrand gegen Herunterrollen, Fangboden, Zonen `grid`, `points`, `rack`, `supply` als `bowl`/`lid`).
- **Rapier-Einstieg (`@brett-und-blatt/physik3d`):** nur dynamisch per `React.lazy` geladen; enthält `PhysicsTable`, `StaticColliders`, `KnockedBodies` (mit Aufprallklang-Callback, Zurückgleiten beim Aufräumen und Auto-Aufräumen nach `REST_MS = 3 000 ms`) und `PHYSICS_STEP = 1/72`.
- **VR-App (`apps/xr`):** `knock.ts`, `scene/Knockable.tsx` und `scene/PhysicsWorld.tsx` nutzen `packages/physik3d`; `worldColliders`, Nebentisch-Spielsachen und Hände bleiben in `apps/xr`.
- **Web-3D (`apps/web/src/components/table3d/Table3D.tsx`):** `TableView` läuft in `LazyPhysicsTable`; `useIntentHub` puffert Eingaben kurz während der WASM-Initialisierung; eine Error-Boundary fällt bei WebGL-/WASM-Fehlern auf die Darstellung ohne Physik zurück. Unten rechts stehen neben `⟲` der Knopf `👊` (Tisch anstoßen) und, sobald Figuren umgeworfen sind, `🧹` (sofort aufräumen).
- **Einstellung & PWA:** Schalter „Physik im 3D-Modus“ in **Optionen → Figuren** (`packages/ui/src/pieces/board3d.ts`: `PHYSICS_3D_KEY`, `usePhysics3DActive`). Bei `prefers-reduced-motion: reduce` oder abgeschalteter Einstellung bleibt Rapier komplett ungeladen. In `apps/web/vite.config.ts` sind die Rapier-Chunks aus dem Workbox-Precache ausgeschlossen und werden bei Bedarf über `runtimeCaching` gespeichert.

## P2: Würfel mit echter Physik und festem Ergebnis (umgesetzt am 8.12.2026)

- **Vorausrechnen & Umfärben (`packages/physik3d/src/dice.ts`, Rapier-freie Mathe in `diceLight.ts`):** `simulateDiceThrow` baut je Wurf eine kurzlebige, unsichtbare Rapier-Welt (`DICE_SIM_STEP = 1/72`, deterministischer Seed-RNG, `world.free()` danach) mit Tischboden, Arena-Wänden bzw. Becher-Hohlkörper (Mäxle) und gehaltenen Würfeln (`still: true`) als festen Hindernissen. Nach dem Ruhezustand bestimmt `remapDieQuaternion` die exakte Symmetriedrehung, die das visuelle Würfelmodell auf den von Engine/Server festgelegten Sollwert abbildet – die visuelle Geometrie bleibt entlang der gesamten Flugbahn deckungsgleich mit dem Kollisionskörper.
- **Tisch-Baukasten (`packages/tisch3d/src/dice.tsx`, `TableView.tsx`):** W6-Würfel tragen jetzt auf allen sechs Seiten Augen (gegenüberliegend Summe 7). `DiceZoneGroup` simuliert alle nicht gehaltenen Würfel einer Zone gemeinsam über `TableHost.simulateDice`, merkt sich die Endlagen gehaltener Würfel und hebt bei Mäxle (`peek`) den Becher (`PeekCup`) nur auf dem eigenen Gerät animiert an, während die Würfel im Becher-Collider darunter landen. Bei `ludo` erkennt `diceFloorY` die Brett-Platte (`BOARD_TOP`).
- **Web-3D, VR & Spielhelfer:** `apps/web/src/components/table3d/Table3D.tsx` und `apps/web/src/console/helpers/DiceStage.tsx` laden `@brett-und-blatt/physik3d/dice` erst dynamisch bei aktiver Physik und ohne `prefers-reduced-motion`; `apps/xr/src/scene/BaukastenTable.tsx` nutzt dieselbe Funktion in VR. `packages/dice3d/src/DiceTable.tsx` spielt die vorausberechneten Bahnen für alle Würfelformen (W2–W20, Prozentwürfel, Kugel) ab und fällt ohne Physik nahtlos auf `motion.ts` zurück.
- **Messwerte & Tests (`packages/physik3d/test/dice.test.ts`):** 1 000 W6-Zufallswürfe (200 × 5 Würfel) landen zu 100 % auf dem Sollwert bei durchschnittlich **1,37 ms/Wurf** (max. 16,68 ms, Desktop; Ziel < 30 ms). Alle Polyeder-Formen aus `dice3d/src/shapes.ts`, gehaltene Würfel und der Mäxle-Becher-Collider sind getestet.

## P3 & P4: Lokale 3D-Pipeline, Figurenkatalog & Physik-Greifen (umgesetzt am 8.12.2026)

- **Pipeline (P3, #1457):** Lokale Erzeugung auf `cornelius-desktop` (FLUX.2 klein 4B Base + `bub-stil` → BiRefNet MIT → TRELLIS.2 MIT → Blender headless `scripts/3d/aufbereiten.py` → `scripts/3d/uebernehmen.mjs` mit `@gltf-transform/core`, `meshopt` und WebP ≤ 150 KB). Doku in `docs/grafik/lokal-erzeugen-3d.md`; Probe-Kegel `ludo/kegel.glb` (47,4 KB, 2 600 Dreiecke LOD0 / 700 LOD1, CC BY-SA 4.0) nach Auswahl durch Cornelius übernommen (`tests/3d-figuren.test.ts`).
- **Figurenkatalog (P4, #1458):** `PieceLook.model?: string` (`packages/engine/src/table/types.ts`), Katalog `packages/tisch3d/src/figures/catalog.ts` und Lazy-GLB-Loader `FigureModel.tsx` (mit `MeshoptDecoder`, Spielerfarben-Einfärbung und nahtlosem Rückfall auf Grundkörper beim Laden, bei Fehler oder im Satz „Klassisch“). Umschaltbar je Spiel und Gerät über `useTable3DFigureSet` (`packages/ui/src/pieces/board3d.ts`) und den 3D-Werkzeugknopf `♟`/`▲` in `apps/web/src/components/table3d/Table3D.tsx`. Pilotspiel `packages/games/ludo/src/tisch.ts` setzt `model: 'ludo.kegel'` und liefert Start- und Zielfeld für direktes Greifen und Ziehen.
- **Physik-Greifen im Browser (P4, #1458):** `useWebGrab` in `Table3D.tsx` führt gegriffene Figuren über die gedämpfte Feder `stepSpringGrab` (`packages/physik3d/src/knock.ts`), stößt bei aktiver Physik nahe stehende Figuren über `knockStore.knockNearby` in der Rapier-Welt an, rastet beim Loslassen nur auf erlaubten Zielen ein und lässt die Figur sonst sanft zurückgleiten (`RETURN_MS = 220`). Antippen und Steuerkreuz bleiben unverändert nutzbar. Tests in `packages/tisch3d/test/figures.test.ts` und `packages/physik3d/test/grab.test.ts`.

## P6: Körperlicher Feinschliff & stabiler 3D-Rauchtest (umgesetzt am 8.12.2026)

- **Vier in einer Reihe (`packages/tisch3d/src/polish.tsx`, `TableView.tsx`):** Neu eingeworfene Scheiben fallen mit Schwerkraft (`stepDiscDrop`) und klapperndem Rückprall in die Spalte (inkl. Aufprallklang `stein-fallen` über `TableHost.onImpact`). Am Partieende erscheint seitlich am Gestell der Auslöse-Hebel (`RackLever`), mit dem alle Scheiben optisch nach unten aus dem Gestell purzeln (reine Darstellung).
- **Reversi (`TableView.tsx`):** `Flip` wendet Steine plastisch mit Ease-In-Out, Hüpfer und leichtem Nachwippen.
- **Go (`packages/tisch3d/src/polish.tsx`):** `CaptureLid` lässt neu gefangene Steine im Bogen aus Richtung Brettmitte in den Deckel fliegen.
- **Schach (`packages/schach3d/src/Chess3D.tsx`):** `ChessClock3D` stellt eine klassische Holz-Schachuhr mit zwei laufenden Zifferblättern und wippenden Metall-Druckknöpfen neben das 3D-Schachbrett (interaktive Zierde).
- **Stabiler 3D-Rauchtest (#1393):** `TableView` meldet per `onReady` an `Table3D`, das `data-ready="1"` auf `.bub-3d-table` setzt. `scripts/rauchtest.mjs` wartet auf `data-ready="1"` (statt Tasten während des Rapier-WASM-Lazy-Loads ins Leere zu drücken), pollt bei Echtzeit-Spielen (`fruit-bell`, `speed`) engmaschig (400 ms statt 3 000 ms) und probiert wechselnde Pfeilrichtungen für mehrstufige Züge. Test in `packages/tisch3d/test/polish.test.ts`.
