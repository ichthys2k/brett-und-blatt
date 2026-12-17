# Klötzchenland (Welten W8, `#1620`)

Kindgerechte Mini-Voxel-Welt im Minecraft-/Roblox-Stil als eigenes Workspace-Paket [`packages/worlds/kloetzchenland`](../../packages/worlds/kloetzchenland/) unter `#/welt/kloetzchenland` (Online-Raum `#/welt/kloetzchenland/<code>`), aktuell mit `draft: true` im Steckbrief bis zum öffentlichen Freischalten in W9 (`#1621`).

## Technik & Architektur (`packages/welt3d/src/voxel/`)
- **16×16×16-Chunks & Terrain-Generator (`chunks.ts`):** `18` Chunks (`3×2×3` = `48×32×48` Blöcke) aus flachen `Uint8Array(4096)`-Puffern; deterministisches Seed-Terrain mit Startlichtung in `(8, 8)`, Hügeln, Seen (`VOXEL_WATER_LEVEL = 7`), 3D-Noise-Höhlen und Bäumen sauber über Chunk-Grenzen hinweg. Grundgestein bei `y = 0` bleibt unzerstörbar.
- **Greedy Meshing & Vertex-AO (`greedyMesher.ts`, `mesher.worker.ts`, `ChunkMesh.tsx`):** Verschmilzt gleichartige coplanare Blockflächen mit identischen Vertex-AO-Kanten pro Chunk im Web Worker (automatischer Sync-Fallback ohne Worker), nutzt genau 1 opaken + max. 1 Wasser-Draw-Call je Chunk über den W5-Block-Atlas (`block-atlas.webp`, `NearestFilter`).
- **Voxel-AABB-Physik & DDA-Raycast (`voxelPhysics.ts`):** Schneller, deterministischer Achsen-Sweep ohne Rapier-TriMesh inkl. Coyote-Time, Jump-Buffer, Schwimmen/Auftrieb im Wasser sowie 3D-DDA-Raycast (`raycastVoxel`) zum Zielen und Anlegen neuer Blöcke.
- **Hand-Block (`heldBlock.ts` + `AvatarRig3D.tsx`):** Der aktuell gewählte Baustein aus der Bauliste hängt sichtbar am rechten Hand-Knochen (`foreArmR`) der `figur3d` und bewegt sich bei `'werfen'`/`'zeigen'` mit.

## Steuerung, Kameras & Bauliste
- **Drei Kameramodi:** Ego-Perspektive (`first`, Standard mit Fadenkreuz), 3rd-Person (`third` mit Figur, Passtier und Hand-Block) sowie `vrDiorama` (Tisch drehen + optionaler **VR-Ego-Komfortschalter** mit 30°-Snap-Turn und Komfort-Vignette über `comfortVignetteRef`).
- **Desktop:** `WASD`/Pfeile laufen, `Leertaste` springen / im Wasser auftauchen, `Shift` sprinten, `1–9` Blocktyp wählen, Linksklick/`F`/`Abbauen` Block entfernen, Rechtsklick/`R`/`B`/`Setzen` Block platzieren, `Q`/`E` oder Ziehen mit rechter Maustaste drehen den Blick.
- **Handy / Tablet (`390×844`):** Unten volle 9er-Bauliste mit Setzen/Abbauen-Knöpfen, auf dem Spielfeld linker Touch-Stick + max. 3 große Aktionsknöpfe (`Sprung`, `Setzen`, `Abbauen`), null Überbreite.

## Speichern & Online-Mehrspieler (2–8 Spieler)
- **Lokal (`storage.ts`):** Speichert Seed, Baurechte und kompakte Block-Deltas `[cx, cy, cz, idx, blockType]` (`<= 24 000` Zeichen) unter `brett-und-blatt:welt:kloetzchenland:v1`.
- **Online (`net.ts` + `MeshHostTransport`):** Live-Synchronisation der Block-Deltas und Avatare für 2–8 Spieler. Die Raumleitung steuert live `Gäste: bauen erlaubt` / `nur schauen` gegen Griefing; Nachzügler erhalten sofort den kompletten Weltzustand.

## Lebendige Welt (#1689, alles hinter Schaltern)
- **Tiere (`src/tiere.ts`, `src/ui/WorldAnimals.tsx`):** Friedliche Passtiere (Hase, Schaf, Kuh, Schwein, Ente, Hahn, Taube, Eichhörnchen, Ziege, Fuchs) aus `figur3d` (`who: 'pet'`). Die Logik ist rein und deterministisch: je Chunk entstehen 0 bis 2 Tiere allein aus Welt-Seed und Chunk-Koordinate (`animalsOfChunk`), Gehen und Ruhen wechseln nach einem Hash aus Kennung und Schrittzähler (`stepAnimal`), nie nach Zufall. Tiere bleiben an Land (kein Wasser, keine Stufe über einem Block, höchstens 9 Blöcke vom Entstehungsort). `AnimalWorld` belebt die Chunks im Umkreis von 2 um den Spieler und hält höchstens 2 Tiere (je Tier etwa 30 Zeichenaufrufe, das Budget liegt bei 100) (Zeichenaufrufe, Handy). **Schalter:** aus, an mit `?tiere=1` oder `localStorage` `brett-und-blatt:tiere` = `1`.
- **Tag und Nacht (`src/tageszeit.ts`):** Ein Tag dauert 6 Minuten und hängt nur von der gemeinsamen UTC-Uhr ab (`dayPhase`), damit alle im Raum denselben Himmel sehen, ohne dass dafür Nachrichten nötig sind (`skyAt` liefert Himmel-/Nebelfarbe, Licht und Blockhelligkeit; Nacht bleibt lesbar, nie unter 0,28). In der Bühne ändert sich nur Farbe und Intensität der drei vorhandenen Lichter, der Himmel/Nebel und das neue Shader-Uniform `uDaylight` der Blockmaterialien (`packages/welt3d/src/voxel/ChunkMesh.tsx`, Vorgabe 1); es kommt kein Licht hinzu. Ein Wort („Morgen“, „Tag“, „Abend“, „Nacht“) steht oben links. **Schalter:** aus, an mit `?tag=1` oder `brett-und-blatt:tag` = `1`.
- **Emotes (`src/emotes.ts`, `net.ts`, Knopf „Emotes“ oben rechts, nur in Räumen):** Feste Auswahl (Winken, Jubeln, Danke, Hilfe, Los bauen), nie Freitext. Sie gehen als WorldNet-Ereignis `{ type: 'emote', id, by }` an alle; Namen setzt der Empfänger aus dem Raum ein. Eigene Abkühlzeit 1,5 s, Anzeige 3,5 s als Hinweiszeile (`role="status"`), die eigene Figur spielt die zugehörige Aktion. Serverseitig begrenzt `worldEventAllowed` (`packages/online/src/room.ts`): Absender muss stimmen, Kennung nur 1 bis 12 Kleinbuchstaben; dazu gilt die vorhandene Grenze von 10 Ereignissen je Sekunde.
- **Prüfungen:** `corepack pnpm exec vitest run packages/worlds/kloetzchenland/test/tiere.test.ts packages/worlds/kloetzchenland/test/tageszeit.test.ts packages/worlds/kloetzchenland/test/emotes.test.ts`; Rauchtest mit `?tiere=1&tag=1`.

## Prüfungen
- **Voxel-Engine- & Vertrags-Tests:** `corepack pnpm exec vitest run packages/welt3d/test/welt3d-voxel-engine.test.ts packages/worlds/kloetzchenland/test/`
- **Chromium-Rauchtest (Desktop + Bauen + Reload-Persistenz + `PERF_BUDGET` + Handy-Touch):**
  `corepack pnpm --filter @brett-und-blatt/web build && node scripts/welt-rauchtest.mjs kloetzchenland`
