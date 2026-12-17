# Gipfelhüpfer – Spielplan (`W6`, `#1618`)

Stand: 16.12.2026 (umgesetzt in `packages/worlds/gipfelhuepfer/`, vorläufig `draft: true` bis zur Plattform-Einbindung in `W9 #1621`). Direkt aufrufbar unter `#/welt/gipfelhuepfer` bzw. `#/welt/gipfelhuepfer/<code>`.

---

## 1. Idee & Spielablauf

**Gipfelhüpfer** ist das erste vollständige Echtzeit-Pilotspiel der Brezelbach-Welten (`#1611`): ein freundliches **2.5D- und 3D-Jump'n'Run** für 1 bis 8 Spielende. Alle laufen und springen über schwebende Brezelbacher Inseln, bewegte Plattformen und rote Sprungfedern bis zum goldenen Gipfelbogen.

- **Vier kuratierte Kurse (`src/courses.ts`):**
  1. **Wiesenpfad** *(leicht, Standard `2.5D-Seite`)* – Sonniger Einstieg über Grasstufen, eine erste Sprungfeder, einen Checkpoint und fünf Sterne.
  2. **Brückenschlucht** *(mittel, Standard `2.5D-Seite`)* – Steinklippen, Quer- und Höhenaufzug, zwei Sprungfedern, zwei Checkpoints und sechs Sterne.
  3. **Wolkenstiege** *(mittel, Standard `3D-Verfolger`)* – Himmelsinseln im Schnee- und Holz-Stil mit **Rätseltor-Abkürzung** und **Koop-Schalter-Brücke**.
  4. **Brezelgipfel** *(anspruchsvoll, Standard `3D-Verfolger`)* – 3D-Spirale rund um den Berg hinauf zur leuchtenden Fachwerk-Gipfelhütte (`voxelHouse`) mit sieben Sternen.
- **Kinderregeln:** Es gibt keinen Schaden, kein Leben-Verlieren und keinen Tod. Wer über die Kante rutscht (`y < fallY`), springt mit einem leisen Ton sanft zum letzten Checkpoint zurück.
- **Solo mit Bestzeit-Geist (`src/ghost.ts`):** Die bisher schnellste Zeit je Kurs wird mit Posen-Stützstellen (10 Hz) im Browser (`localStorage`) gesichert und beim nächsten Lauf als durchscheinender hellblauer Geist (`AvatarRig3D` mit `opacity: 0.42`, `tintColor: '#8bd4ff'`) mitgelaufen.
- **Online-Wettlauf & Koop (`src/net.ts`):** Bis zu 8 Spielende starten gemeinsam im Online-Raum über `WorldNet` (`MeshHostTransport` via `RtcMesh` + 10-Hz-WebSocket-Rückfall). Blaue Bodenschalter fahren zeitgesteuert feste Brücken für alle hoch; ein Zähler listet alle Zielankünfte nach Zeit und Sternen.
- **Optionale Rätseltore (`src/riddles.ts`):** Auf Kursen mit Rätseltor (abschaltbar über den HUD-Knopf „Rätseltore“) öffnet eine richtig beantwortete Frage direkt die Abkürzung; wer möchte, kann das Rätsel ohne Strafe wegklicken und den normalen Weg nehmen. Stoff kommt bevorzugt aus dem Lernen-Hub (`learnItemsOf` → `deriveItems(..., 'choice')`), sonst aus 16 eingebauten kindgerechten Kopfrechen- und Wissensfragen (`<MathText />`).

---

## 2. Steuerung & Plattformen

| Plattform | Bewegen | Kamera drehen | Springen & Aktion | Kamerawechsel |
|---|---|---|---|---|
| **Desktop** | `A`/`D` oder `←`/`→` (`3D`: zusätzlich `W`/`S`/`↑`/`↓`) | Rechte Maustaste ziehen, `Q`/`E` | `Leertaste` (variable Sprunghöhe), `E` / Linksklick = Rätseltor oder Winken | `1` / `2` / `3` oder `V` (`side25d`, `third`, `vrDiorama`) |
| **Handy / Tablet** | Linker Touch-Stick (`WorldTouchControls`) | Rechter Touch-Stick (nur in `3D-Verfolger`) | Bis zu 3 große Knöpfe ≥ 56 × 56 px: **Sprung**, **Aktion**, **Kamera** | Knopf **Kamera** oder HUD |
| **Gamepad** | Linker Stick / Steuerkreuz | Rechter Stick | `A` = Springen, `X` = Aktion, `B` = Kamera | `B` / HUD |
| **Meta Quest 3 (VR)** | Linker Stick / physisch bewegen | 30°-Snap-Turn | `A` / Trigger = Springen & Aktion | Automatisch `vrDiorama` (Miniaturberg auf Tischhöhe, kein Motion Sickness) |

---

## 3. Technik, Assets & Leistungsbudget (`PERF_BUDGET`)

- **0 KB externe Level-Assets im Startstand:** Alle Podeste, Bäume, Blumen, Felsen, Zäune, Wolken und die Gipfelhütte stammen aus den W5-Voxel-Generatoren (`packages/welt3d/src/voxel/generators.ts`). Jede Blockgruppe wird über `buildVoxelBoxes(..., { mode: 'merged' })` zusammengebaut – ohne überlappende Deckplatten (kein Z-Fighting). Ein optionales Feld `glbUrl` auf `GipfelCourseSpec` erlaubt später das Einklinken gebackener Blender-GLBs über `LevelLoader`.
- **Schaltbare Brücken-Collider:** `WorldPhysics` schaltet Brücken-Collider über `disabledColliderIds` (`setColliderEnabled`) live um, ohne die Rapier-WASM-Welt neu zu initialisieren.
- **Laufzeitbudget (`PERF_BUDGET`):** Genau 3 Lichter (`≤ 4`), ≤ 35 Draw Calls (`≤ 100`), ≤ 15 000 Dreiecke (`≤ 150 000`), streng lazy über `#/welt/gipfelhuepfer` (`apps/web/src/lib/worlds.ts` + `console/welten/ConsoleWorld.tsx`) geladen, ohne `three`/`rapier` ins Hauptbundle zu ziehen.
- **Klänge:** Nur vorhandene Effekte aus `packages/ui/src/audio/catalog.json` (`stein-heraus`, `muehle`, `leben-weg`, `paar`, `stapel-fertig`, `kein-paar`, `sieg`).

---

## 4. Umsetzungsstand & Prüfungen

- `packages/worlds/gipfelhuepfer/src/{meta,courses,ghost,riddles,net,world,index}.ts`: reine Simulation (`worldContractChecks`, 0 `three`/React/Rapier/DOM).
- `packages/worlds/gipfelhuepfer/src/ui/{WorldStage.tsx,index.tsx,gipfelhuepfer.css}`: Lazy-3D-Bühne, Rätseltor-Dialog, Geist, `WorldNet`, `window.__worldContext`.
- `apps/web/src/{lib/worlds.ts,lib/router.ts,console/welten/ConsoleWorld.tsx,console/screens.tsx,console/consoleTabs.ts}`: generische Route `#/welt/<worldId>[/<code>]`.
- Prüfungen: `packages/worlds/gipfelhuepfer/test/gipfelhuepfer.test.ts`, `apps/web/test/welten-route.test.ts`, `tests/welten-repo.test.ts`, `tests/konsole-routen.test.ts`, `node scripts/welt-rauchtest.mjs gipfelhuepfer`.
