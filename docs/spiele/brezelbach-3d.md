# Brezelbach 3D (Welten W7, `#1619`)

Ruhiges 3D-Aufbauspiel als eigenes Workspace-Paket [`packages/worlds/brezelbach-3d`](../../packages/worlds/brezelbach-3d/) unter der lazy geladenen Weltroute `#/welt/brezelbach-3d` (Online-Raum `#/welt/brezelbach-3d/<code>`), aktuell mit `draft: true` im Steckbrief bis zum öffentlichen Freischalten in W9 (`#1621`).

## Spielidee & Aufbau
- **Insel & Raster:** Begehbare 32×32 m-Insel (`16×16` Baufelder à `2,0 m`) mit z-fighting-freiem `voxelPlatform`-Terrain und Strand-/Felsenrand in einem Draw Call (`buildIslandTerrainBoxes`).
- **19 Bau- & Deko-Elemente (`catalog.ts`):**
  - **Häuser:** Giebelhaus, Bäckerladen, Taverne, Wachturm (`tisch3d`-GLBs via `@brett-und-blatt/tisch3d/catalog` & `/figures`, `preferLod1`) sowie prozedurales W5-Fachwerkhaus (`voxelHouse`).
  - **Markt & Dorf:** Marktstand, Dorfbrunnen, Vorratskisten.
  - **Natur:** Dorfeiche, Tannenbaum (`voxelTree`), Beerenbusch, Blumenbeet (`voxelFlower`, begehbar).
  - **Deko & Wege:** Dorflaterne, Holzbank, Eichenfass, Holzzaun (`voxelFence`), Goldene Brezel sowie Pflasterweg und Holzsteg (begehbar ohne Rapier-Neustart).
- **Modi & Brezelbach-Brücke:**
  - **Kreativmodus:** Alle 19 Bauwerke frei platzierbar.
  - **Baukasse:** Bauwerke kosten Sterne; eine **rein lesende** Brücke zu `packages/brezelbach` (`loadBrezelbach().buildings`) markiert bereits im 2D-Dorf gebaute Gebäude als kostenlose Brezelbach-Freischaltungen, ohne den 2D-Spielstand zu verändern. Neue Sterne lassen sich jederzeit über kurze Dorfaufgaben (Lernen-Hub + eingebaute Aufgaben) verdienen.

## Steuerung & Ansichten
- **Drei Kameramodi:** `topdown` (**Bauansicht**, Standard auf Desktop/Handy, Zoom `+`/`-` und Klick-Vorschau), `third` (**Spaziergang** mit eigener `AvatarRig3D` + Passtier durch die selbst gebauten Straßen) und `vrDiorama` (**VR-Diorama** mit automatischem XR-Schutz und `Tisch drehen`).
- **HUD (seit H4 #1807, `src/hud.ts`):** Die frühere Palette ist eine **Befehlskarte** aus `@brett-und-blatt/hud` (`CommandCard`): eine Seite je Kategorie aus `catalog.ts` (Häuser, Markt, Natur, Deko, Wege) und eine Werkzeug-Seite (Gebäude drehen, versetzen, abreißen, Ausrichtung drehen, Ansicht wechseln); die 19 Bauwerke sind `ActionDef`s (`bau-<id>`), keine Gegenstände. Die Zahl der Bauwerke und die Sterne der Baukasse zeigen die Statusleisten, Meldungen, die gewählte Bauweise mit Ausrichtung und der Raumstatus das Ereignisband; die Aufgabenkarte für Sterne bleibt ein eigenes Fenster. `test/hud.test.ts` führt `hudContractChecks` aus.
- **Desktop:** `WASD`/Pfeile laufen, `Leertaste` springen, Linksklick auf Inselfeld baut/bearbeitet, Ziffern `1`–`9` wählen Plätze der aktuellen Kartenseite, Mausrad blättert durch alle Bauwerke und Werkzeuge, `Q` dreht die Ausrichtung um 90° (nur in der Bauansicht; im Spaziergang dreht `Q` die Figur), `E` baut/agiert vor der Figur, `V` wechselt die Ansicht (die Ziffern wechseln keine Kamera mehr).
- **Controller:** LB/RB wählen das vorige bzw. nächste Bauwerk oder Werkzeug über alle Seiten (die Seite blättert mit), RT baut, LT/B dreht in der Bauansicht bzw. wechselt sonst die Ansicht; B verlässt die Welt nicht mehr (`useHudPad`).
- **Handy / Tablet:** Befehlskarte oben rechts (hoch) bzw. unten in der Mitte (quer, dort ohne Blick-Stick: Umsehen durch Wischen), linker Touch-Stick bewegt, drei Daumenknöpfe (`Sprung`, `Hecht`, `Drehen`/`Kamera`) aus der Aufstellung des HUD, null Überbreite (`390×844`).

## Speichern & Online-Mehrspieler
- **Lokal (`village.ts`):** Kompaktes JSON (`<= MAX_WORLD_CHARS = 12 000`) unter `brett-und-blatt:welt:brezelbach-3d:v1` im `localStorage` inkl. fehlertoleranter Migration und Größenbegrenzung (`MAX_PLACED_ITEMS = 120`).
- **Online (2–8 Spieler, `net.ts`):** `MeshHostTransport` über WebRTC (`pose` + `ereignis`) mit automatischem 10-Hz-WebSocket-Fallback. Die Raumleitung kann live über `Gäste: bauen erlaubt` / `nur schauen` (`MeshHostTransport.setAllowBuild`) bestimmen, ob Mitspieler mitbauen dürfen; Nachzügler erhalten beim Beitritt den kompletten Dorfsnapshot.

## Prüfungen
- **Vertrags-, Bau-, Persistenz- und Baurechte-Tests:** `corepack pnpm exec vitest run packages/worlds/brezelbach-3d/test/ packages/welt3d/test/welt3d-net.test.ts`
- **Chromium-Rauchtest (Desktop + Handy-Touch + Bauen + Reload-Persistenz + `PERF_BUDGET`):**
  `corepack pnpm --filter @brett-und-blatt/web build && node scripts/welt-rauchtest.mjs brezelbach-3d`

## Bauland wächst mit dem Stadtrecht (#1703, E6)

Im eigenen Dorf (ohne Raumcode) ist nur ein mittiges Quadrat der Insel bebaubar: Stadtstufe 0 bis 4 öffnet 8, 10, 12, 14 und 16 Felder (`buildAreaForStage`, `insideBuildArea` in `catalog.ts`; geprüft in `canPlaceBuilding` über den Parameter `area`). Schon gebaute Teile außerhalb bleiben stehen. In Räumen (Klassen, Gäste) ist weiterhin die ganze Insel offen. Die Stufe kommt aus `stageNow` über die Prop `brezelbachStage`. Noch offen: Backzeit aus Welt-Runden, Klassen-Dorf.

## Klassen-Dorf (#1749, E6)

In einem Klassenraum schalten die gemeinsamen Dorf-Werte der Klasse Gebäude frei. Die Web-App liest die Klassenkarten (`ClassView`, `apps/web/src/lib/classVillage.ts`), summiert nur Stempel und Einwohner über alle Karten der Klasse, deren Raum offen ist, und gibt nur diese beiden Summen weiter (keine Werte einzelner Kinder, kein neuer Server-Speicher, kein neuer Schalter). Punktzahl = Stempel + 5 × Einwohner (`classVillageScore`); Schwellen je Gebäude in `CLASS_UNLOCK_SCORE`. Freigeschaltete Gebäude sind im Raum für alle kostenlos baubar (`computeClassUnlocks`, vereinigt mit den eigenen Freischaltungen).
