# Gipfelhüpfer – Spielplan (`W6`, `#1618`)

Stand: 18.12.2026 (Neubau auf dem Bewegungskern, Vorhaben #1758) (umgesetzt in `packages/worlds/gipfelhuepfer/`, vorläufig `draft: true` bis zur Plattform-Einbindung in `W9 #1621`). Direkt aufrufbar unter `#/welt/gipfelhuepfer` bzw. `#/welt/gipfelhuepfer/<code>`.

---

## 1. Idee & Spielablauf

**Gipfelhüpfer** ist das erste vollständige Echtzeit-Pilotspiel der Brezelbach-Welten (`#1611`): ein freundliches **2.5D- und 3D-Jump'n'Run** für 1 bis 8 Spielende. Alle laufen und springen über schwebende Brezelbacher Inseln, bewegte Plattformen und rote Sprungfedern bis zum goldenen Gipfelbogen.

- **Sieben kuratierte Kurse (`src/courses.ts`, `src/meisterpfad.ts`, `src/huepfhain.ts`, `src/kenneypfad.ts`):**
  1. **Wiesenpfad** *(leicht, Standard `2.5D-Seite`)* – Sonniger Einstieg über Grasstufen, eine erste Sprungfeder, einen Checkpoint und fünf Sterne.
  2. **Brückenschlucht** *(mittel, Standard `2.5D-Seite`)* – Steinklippen, Quer- und Höhenaufzug, zwei Sprungfedern, zwei Checkpoints und sechs Sterne.
  3. **Wolkenstiege** *(mittel, Standard `3D-Verfolger`)* – Himmelsinseln im Schnee- und Holz-Stil mit **Rätseltor-Abkürzung** und **Koop-Schalter-Brücke**.
  4. **Brezelgipfel** *(anspruchsvoll, Standard `3D-Verfolger`)* – 3D-Spirale rund um den Berg hinauf zur leuchtenden Fachwerk-Gipfelhütte (`voxelHouse`) mit sieben Sternen.
  5. **Meisterpfad** *(schwer, 2.5D-Seite, rund 200 m, `src/meisterpfad.ts`)* – Lehrstrecke aller Mechaniken des Bewegungskerns in 11 Stationen mit Checkpoints: Eis, Förderbänder vor und zurück, Trampolin, Windlücke (Rückenwind) und Aufwindfeld, Wandsprung-Schacht, Rutsche, Wandlauf, Kanten zum Hochziehen, Leiterturm, Hechtlücke, Zeitplattformen und Drehbalken. Die Plattformen und Balken laufen nach Serverzeit (`timeLight`, `platformClockRef`, `ServerClock`), sind also für alle Spielenden gleich. Die älteren Kurse tragen sanft eine Eisstufe (Wiesenpfad) bzw. ein Förderband (Brückenschlucht).
  6. **Hüpfhain** *(mittel, 2.5D-Seite, rund 135 m, `src/huepfhain.ts`)* – Seitenansicht-Level mit Gegnern zum Draufspringen (Spielfigur federt ab, der Gegner wird platt und kehrt nach 15 s zurück): Moosbrummer laufen hin und her, Flatterkäfer schweben (auch als Trittstein, mit Sternen darüber), Igelbürsten sind stachelig und nicht betretbar (Seitentreffer und Stachel stoßen nur sanft weg, kein Schaden). Dazu Lücken, Stufen, fahrende Plattformen, eine Feder und ein Drehbalken, 4 Checkpoints, 10 Sterne. Eigene Figuren und Optik, kein Nachbau eines bestimmten Spiels. Gegner-Logik als Rapier-freie Funktion der Zeit in `packages/physik3d/src/stompLight.ts` (`@brett-und-blatt/physik3d/stomp`: `enemyPoseAt`, `judgeEnemyContact`, `firstEnemyContact`); Abfedern über `WorldPhysicsSimulation.bounce` bzw. `WorldPhysics`-Eigenschaft `bounceRef`; Figuren `EnemyMesh` in `src/ui/WorldStage.tsx`. Besiegt-Stand ist nur lokal (online sieht jede Person ihre eigenen besiegten Gegner). Tests `test/huepfhain.test.ts`.
  7. **Bunter Pfad** *(leicht, 2.5D-Seite, rund 96 m, `src/kenneypfad.ts`, #1851)* – Etappe A des Kenney-Umbaus: die ganze Strecke besteht aus Teilen des Kenney Platformer Kit (CC0, Kenney-Baukasten `packages/kenney3d`) – Grasblöcke, Treppe, Holzsteg, eine Kiste zum Drüberhüpfen, zwei Trittsteine, Bäume, Zäune, Hecken und eine Fahne; 3 Checkpoints, 7 Sterne, eine Feder zu einem hohen Stern. Die Platzierungen stehen im Feld `kenney` des Kurses; tragende Teile (`solid`) werden über die Manifest-Boxen zu unsichtbaren Kollisionsblöcken (`kenneySolidBlocks` in `src/kenney.ts`, `GipfelStaticBlock.hidden`), gezeichnet wird mit `KenneyParts` (je Modell ein `InstancedMesh`). Lücken höchstens 2,2 m, Stufen höchstens 1 m; Tests `test/kenneypfad.test.ts` (ein gehender Fahrer erreicht in Rapier alle Fahnen und das Ziel).
- **Kinderregeln:** Es gibt keinen Schaden, kein Leben-Verlieren und keinen Tod. Wer über die Kante rutscht (`y < fallY`), springt mit einem leisen Ton sanft zum letzten Checkpoint zurück.
- **Solo-Speedrun mit Bestzeit-Geist (`src/lauf.ts`):** Die Zeit zählt in festen 60-Hz-Schritten (`runLight`: `stepRun`, `RunRecorder`, `GhostRecorder`); Checkpoints müssen in der Reihenfolge der Kursdaten (`courseCheckpointOrder`, `checkpointMaxSkip`) erreicht werden, das Ziel zählt erst nach allen. Die Bestzeit samt Wiederholung und Geist liegt unter `brett-und-blatt:lauf:gipfel-<kurs>-precise` (`StoredRun`); der alte Geist (`bub.gipfelhuepfer.ghost.<kurs>`) wird beim Start verworfen. Der Geist läuft als durchscheinender hellblauer Avatar mit, die HUD-Zeile zeigt Zeit und Abstand. Online zählt keine Bestzeit (Balken und Plattformen hängen an der Serverzeit). Die Server-Bestenliste der Klassen ist noch nicht angebunden: dafür fehlen Einträge für die Gipfel-Kurse in `SPEEDRUN_LEVELS` (`packages/online/src/speedrun.ts`).
- **Bewegungsprofil `precise`:** Springen mit Hecht (Aktion), Sprint, Leitern (`climbAxis`), Wandrutschen und -springen, Kanten greifen. Der **Bodenkreis** (`GroundMarker`) zeigt den Landepunkt; er ist in der Seitenansicht standardmäßig an und im Kopf schaltbar.
- **Anrempeln online:** Wie auf der Spielwiese stolpern Spielende bei Berührung und beim Drehbalken kurz (`applyPush`, `WorldPushGuard`, `onPush`, `onCorrection`, Teleport-Flag); es gibt keinen Schaden.
- **Online-Wettlauf & Koop (`src/net.ts`):** Bis zu 8 Spielende starten gemeinsam im Online-Raum über `WorldNet` (`MeshHostTransport` via `RtcMesh` + 10-Hz-WebSocket-Rückfall). Blaue Bodenschalter fahren zeitgesteuert feste Brücken für alle hoch; ein Zähler listet alle Zielankünfte nach Zeit und Sternen.
- **Optionale Rätseltore (`src/riddles.ts`):** Auf Kursen mit Rätseltor (abschaltbar über den HUD-Knopf „Rätseltore“) öffnet eine richtig beantwortete Frage direkt die Abkürzung; wer möchte, kann das Rätsel ohne Strafe wegklicken und den normalen Weg nehmen. Stoff kommt bevorzugt aus dem Lernen-Hub (`learnItemsOf` → `deriveItems(..., 'choice')`), sonst aus 16 eingebauten kindgerechten Kopfrechen- und Wissensfragen (`<MathText />`).

---

## 2. Steuerung & Plattformen

| Plattform | Bewegen | Kamera drehen | Springen & Aktion | Kamerawechsel |
|---|---|---|---|---|
| **Desktop** | `A`/`D` oder `←`/`→` (`3D`: zusätzlich `W`/`S`/`↑`/`↓`) | Rechte Maustaste ziehen, `Q`/`E` | `Leertaste` (variable Sprunghöhe), `Shift` = Sprint, `X`/`C` = Hecht (in der Luft), `W`/`↑` an der Leiter = klettern, `E` / Linksklick = Rätseltor oder Winken | `1` / `2` / `3` oder `V` (`side25d`, `third`, `vrDiorama`) |
| **Handy / Tablet** | Linker Touch-Stick (`WorldTouchControls`) | Rechter Touch-Stick (nur in `3D-Verfolger`) | Große Knöpfe ≥ 56 × 56 px: **Sprung**, **Hecht**, **Aktion** (Rätseltor) | Kopfzeile oder HUD |
| **Gamepad** | Linker Stick / Steuerkreuz | Rechter Stick | `A` = Springen, `X` = Hecht, `RT` = Rätseltor, `Y` = Reaktionen, `L3` = Sprint (HUD H2 #1805), Stick vor = Leiter | HUD |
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
- Neu: `src/meisterpfad.ts` (Kursdaten), `src/mechanics.ts` (Drehbalken-Stoß), `src/lauf.ts` (Speedrun-Anbindung); `src/ghost.ts` bleibt für die reine Simulation.
- Prüfungen: `packages/worlds/gipfelhuepfer/test/gipfelhuepfer.test.ts`, `test/meisterpfad.test.ts` (Kursdaten, echte Rapier-Läufe je Station, Checkpoint-Reihenfolge, Wiederholung), `apps/web/test/welten-route.test.ts`, `tests/welten-repo.test.ts`, `tests/konsole-routen.test.ts`, `node scripts/welt-rauchtest.mjs gipfelhuepfer`.
