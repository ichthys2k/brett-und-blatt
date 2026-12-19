# Welten-Ausbau: Klötzchenland in Richtung Minecraft und Hytale

Stand: 18.12.2026 · baut auf [`welten-engine.md`](welten-engine.md) (#1611, Abschnitt 6.2 Voxel-Sonderweg), [`kloetzchenland.md`](kloetzchenland.md) (#1620), [`hud-inventar.md`](hud-inventar.md) (#1802) und [`quests.md`](quests.md) (#1648, Q5 #1657) auf · Abstimmung mit dem Vorhaben „Dorf-Lobby als Portalwelt“ (#1835, D0 #1836, D1 #1837)

Dieses Dokument ist ein **Umsetzungsplan**, kein Auftrag. Jede Etappe wird erst ein Issue mit `status: Idee` und nur nach Cornelius' Freigabe (`status: Ready`) gebaut. **Bestand** heißt: liegt heute im Repo (mit Pfad, am Code geprüft). **(neu)** heißt: entsteht in der genannten Etappe. Wo eine Aussage nicht am Code belegt werden konnte, steht „zu prüfen“.

---

## 1. Bestand (am Code geprüft, 18.12.2026)

| Bereich | Dateien | Was heute gilt |
|---|---|---|
| Chunks | `packages/welt3d/src/voxel/chunks.ts`, `packages/welt3d/src/light/types.ts` | `CHUNK_SIZE = 16`, je Chunk ein `Uint8Array(4096)` (`ChunkData.blocks`), Index `chunkIndex(lx, ly, lz)`. Kleine Welt `DEFAULT_VOXEL_WORLD_BOUNDS` 3 × 2 × 3 Chunks, große Welt `STREAMING_VOXEL_WORLD_BOUNDS` ±32 Chunks waagerecht. **Höhe in beiden Fällen nur `cy` 0..1, also 32 Blöcke** (`VOXEL_MAX_Y = 32`). Grundgestein bei `y = 0` unzerstörbar (`setBlock`). |
| Blöcke | `VOXEL_BLOCK_DEFS` in `chunks.ts` | **39 Einträge, Kennungen 0–38** (0 Luft, 1–37 Blöcke, 38 Leiterblock). `VoxelBlockDef` kennt `solid`, `liquid`, `opaque`, `placeable`, `surface` (Eis, Pilz, Band), `climbable`. Keine Form, kein Zustand, kein Licht. Richtung nur über **eigene Kennungen** (vier Förderbänder 34–37, `facingBlock` in `kreislauf.ts`). Gültig ist eine Kennung, wenn sie `< VOXEL_BLOCK_DEFS.length` ist (`isValidVoxelBlockId`). |
| Atlas | `packages/welt3d/src/voxel/atlas.ts`, `block-atlas.json`, `block-atlas.webp` | 37 Kacheln zu 128 px in einem Raster **4 × 10 = 40 Plätze; nur 3 frei**. Jede neue Kachel braucht ein größeres Raster (neue Zeile) und neue Bilder (Stilbibel, Ablauf `.agent/workflows/grafik-erzeugen.md`). |
| Mesher | `greedyMesher.ts`, `mesher.worker.ts`, `ChunkMesh.tsx` | Greedy Meshing je Chunk im Worker mit Sync-Rückfall, Vertex-AO (`AO_CURVE`), feste Seitenhelligkeit je Richtung (`FACES[].shade`). Zusammengefasst werden Flächen mit gleichem Schlüssel `tile:tint:ao0ao1ao2ao3`. Zwei Puffer je Chunk (opak, Wasser+Glas), also höchstens 2 Zeichenaufrufe. Nachbarn nur als Blockscheiben (`ChunkNeighborSlices`). Nur ganze Würfel. |
| Shader | `ChunkMesh.tsx` (`VOXEL_VERTEX_SHADER`, `VOXEL_OPAQUE_FRAGMENT_SHADER`, `VOXEL_WATER_FRAGMENT_SHADER`) | Attribute `aTileUv`, `aTileRect`, `aColor` (AO × Seitenhelligkeit × Tönung); fest eingebaute Sonnenrichtung; Uniform `uDaylight` (Tag/Nacht, #1689). Kein Licht je Voxel. Die Laterne (17) leuchtet nicht. |
| Physik | `voxelPhysics.ts`, `voxelMotion.ts` | AABB-Sweep gegen ganze Blöcke (`collides`, `aabbCollidesVoxel`: `def.solid`), DDA-Raycast `raycastVoxel`, Wasser über `def.liquid` (`isBodyInWater`), Leiter, Kante, Oberflächen. Keine Teilhüllen (Halbstufe, Zaun). |
| Wasser | `generateVoxelChunk` in `chunks.ts` | Wasser nur als Fläche bis `VOXEL_WATER_LEVEL = 7` beim Erzeugen; gesetztes oder entferntes Wasser fließt nicht. Wasser ist nicht schürfbar (`HARDNESS` Unendlich). |
| Generator | `chunks.ts` (`terrainColumnHeight`, `voxelFbm2D`, `voxelNoise3D`, `treeCrownAt`, Dorf: `VOXEL_HOUSE_SITES`, `VOXEL_LANTERN_SITES`, `VOXEL_SIGN_SITES`, `VOXEL_VILLAGE_PROPS`, `VOXEL_TABLE_SITES`, Spielplatz `VOXEL_PLAYGROUND`), `generators.ts` (Bäume, Blumen als Baupläne) | Ein Geländetyp mit Hügeln, Seen, Schnee ab `VOXEL_SNOW_LEVEL = 13`, Sand am Ufer, 3D-Rausch-Höhlen, Bäume, Dorf in der Mitte. Keine Biome. |
| Kreislauf | `packages/worlds/kloetzchenland/src/kreislauf.ts`, `hud.ts`, `inventar.ts` | Schürfen mit Härte (`HARDNESS`, `SWING_POWER`, Risse in 10 Stufen), Fundstücke (`BLOCK_ITEM`, `dropsOf`), Zählbeutel (19 Arten, `KLOETZCHEN_ITEMS`), 10 Rezepte (`KLOETZCHEN_RECIPES`), Setzen aus dem Beutel. Beutel im Pass-Block `inventar` (`@brett-und-blatt/hud/store`), nicht im Weltzustand, nicht abgeglichen. **Kein Werkzeug** (Q5.1 sagt das ausdrücklich). |
| HUD | `packages/hud` (`light/containers.ts`: Behälter `form: 'grid' \| 'pouch'`, `authority: 'local' \| 'host'`; `light/intents.ts`: `applyIntent`; `ContainerWindow.tsx`, `InventoryGrid.tsx`, `Hotbar.tsx`, `RadialMenu.tsx`, `TouchCluster.tsx`) | Leitplanken in `hud-inventar.md` 1: höchstens 9 Leistenplätze, 3 Daumenknöpfe, **„Nichts geht verloren“, keine Haltbarkeit, die Dinge zerstört, „keine Truhen“** (gemeint: Beutekisten mit Zufall). |
| Vorlagen | `packages/welt3d/src/voxel/vorlagen.ts` (`Vorlage`, `Bau`, `VORLAGE_MAX_BLOECKE = 500`), `packages/worlds/kloetzchenland/src/vorlagen/*` | Stempel aus festen Bauwerken, drehbar in Vierteln. Online setzt `WorldStage.tsx` (`stempelStepRef`) **einen Block je 40-ms-Takt** als einzelnes `delta`-Ereignis (ohne Netz 60 je Takt). |
| Tiere | `src/tiere.ts`, `src/ui/WorldAnimals.tsx` | 0–2 Tiere je Chunk aus Seed und Chunk-Koordinate, Gehen/Ruhen nach Hash, höchstens `MAX_ANIMALS = 2` gleichzeitig, nicht im Netz (jedes Gerät rechnet selbst). Schalter `?tiere=1`. |
| Tageszeit | `src/tageszeit.ts` | Tag 6 min, `skyAt(phase)` (Helligkeit nie unter 0,28), `DaySync` vom Host, Schalter `?tag=1`. |
| Netz-Ereignisse | `src/net.ts` (`KloetzchenNetEvent`, `isValidKloetzchenEvent`, `KLOETZCHEN_DELTA_BATCH = 250`) | `delta`, `deltas` (nur Server/Host), `setRights`, `reset`, `emote`, `tag`. Delta-Format `[cx, cy, cz, idx, block]` (`VoxelDeltaTuple`, genau 5 Zahlen). |
| Speicher lokal | `src/storage.ts` | `brett-und-blatt:welt:kloetzchenland:v1`, Dokument `{v:1, rev, seed, allowGuestsBuild, deltas}`, höchstens `MAX_KLOETZCHEN_DELTAS = 2048` und `MAX_KLOETZCHEN_CHARS = 24 000`; bei Überlauf werden **die ältesten Änderungen still verworfen** (`appendDeltaToDoc`, `serializeKloetzchenDoc`). |
| Server | `packages/online/src/room.ts` | Welt-Räume bis 64. In Welt-Räumen laufen alle Ereignisse über den Server (`forceFallback` bei `room.world`, `WorldStage.tsx`). `WORLD_EVENTS_PER_SECOND = 10` je Verbindung (Überschuss wird still verworfen). `worldEventAllowed` prüft Bau-Ereignisse; **`block < 64`**, `cy` 0..`WORLD_DELTA_MAX_CY = 3`, `|cx|,|cz| ≤ 64`, Länge genau 5. `noteWorldState`: höchstens `WORLD_STATE_MAX_DELTAS = 2048` Änderungen (älteste fallen still weg), gespeichert höchstens alle 5 s im Raum-Schnappschuss (`worldState`); `sendWorldState` schickt Nachzüglern Stapel zu `WORLD_STATE_BATCH = 250` (Nachricht höchstens 8 000 Zeichen, `MAX_EVENT_MESSAGE_BYTES` in `packages/welt3d/src/net/protocol.ts`). Rückschalter `WELT_STAND=0` (`apps/server/src/index.ts`). |
| Schalter | `packages/online/src/features.ts` | `welten-speichern` (eigene Welten serverseitig, Produktion aus), `speedrun-liste`. |
| Leistung | `apps/xr/src/perf.ts` | `PERF_BUDGET`: 72 Bilder/s, 150 000 Dreiecke, 100 Zeichenaufrufe, 4 Lichter je Auge; geprüft von `scripts/welt-rauchtest.mjs`. |

### 1.1 Grenzen, die den Ausbau stören (Befund)

1. **Server lässt nur Block-Kennungen unter 64 zu** (`worldEventAllowed`). Ab der 64. Kennung würden Bau-Ereignisse im Welt-Raum stumm verworfen. Die `Uint8Array`-Grenze (256) ist also nicht die erste Wand, sondern 64. Heute belegt: 39.
2. **Delta-Format ist auf genau 5 Zahlen festgelegt** (Client `isValidVoxelDelta`, Server `worldEventAllowed`, Speicher `parseVoxelDeltas`). Für Zustandsbits (Tür offen, Treppe gedreht, Wasserstufe) fehlt ein Platz.
3. **Vorlagen online vermutlich lückenhaft (zu prüfen):** Der Stempel schickt im Raum 25 Einzel-Ereignisse je Sekunde (1 je 40 ms), der Server lässt je Verbindung nur 10 je Sekunde durch und verwirft den Rest still. Dann fehlen bei Mitspielern und im Server-Weltstand Teile der Vorlage. Bauwerkzeuge (E) verschärfen das.
4. **2048 Änderungen mit stillem Verwerfen** widersprechen der HUD-Leitplanke „Nichts geht verloren“: Wer viel baut, sieht frühe Bauten zum erzeugten Gelände zurückspringen (lokal, im Raum und bei Nachzüglern). Mit Bauwerkzeugen (Füllen 10 × 10 × 10 = 1000 Änderungen) ist die Grenze in Minuten erreicht.
5. **Ein Host-Schnappschuss über 8 000 Zeichen** (ab etwa 350 Änderungen) erreicht Nachzügler nicht (bekannt laut `CHRONIK.md` zu #1672); in Welt-Räumen löst das der Server-Weg, in gewöhnlichen Räumen nicht.
6. **Höhe 32 Blöcke** (Client `VOXEL_MAX_CY = 1`), der Server erlaubt schon `cy` bis 3 (64 Blöcke). Für Berge, Schnee-Biome und Höhlen unter Tage ist das eng.
7. **Atlas fast voll** (3 freie Plätze).
8. **Gemischte Versionen:** Ein Gerät mit altem Stand (zwischengespeicherte PWA) verwirft Deltas mit unbekannten Kennungen (`isValidVoxelBlockId`), seine Welt weicht ab. Bisher ohne Versionsangabe im Ereignis.

---

## 2. Leitplanken für alle Etappen

- **Gewaltfrei.** Keine Monster, kein Kampf, kein Schaden, kein Tod; Gefahr höchstens als „heimlaufen“ (Kinderregel aus `welten-engine.md` 6.1). Tiere werden nie verletzt, geschlachtet oder gefangen; sie werden gefüttert, gestreichelt, begleitet.
- **Nichts geht verloren, kein Druck.** Keine Haltbarkeit, die Dinge zerstört (sichtbare Abnutzung ohne Verlust und mit kostenloser Reparatur ist erlaubt, siehe 3.D); kein Verfall, keine Countdowns; Drucktext-Liste aus `questContractChecks` gilt auch für Welt-Texte (`hud-inventar.md` 1, Leitplanke 2 und 4).
- **Keine Kaufmechanik, keine Beutekisten.** Behälter heißen **„Kiste“** oder „Schrank“, nicht „Truhe“, damit sie nicht mit der verbotenen Zufallstruhe (`hud-inventar.md` Leitplanke 3) verwechselt werden. Inhalt nur, was Spieler hineinlegen oder was fest vorgegeben ist.
- **Keine Ranglisten unter Kindern** (Questsystem Leitplanke 5). Ausnahme bleibt nur die Klassen-Bestenliste hinter `speedrun-liste`.
- **Datenschutz.** Alles, was eine Welt über den Raum hinaus serverseitig speichert, liegt hinter `welten-speichern` (`featureOn`/`useFeature`); in Produktion aus, einschalten nur auf Cornelius' Wort. Kein Freitext von Kindern in der Welt (Schilder nur aus Vorlagen, siehe C).
- **Block-Kennungen nur anhängen.** Nie eine Kennung umnummerieren oder entfernen; veraltete Blöcke bleiben als Eintrag (ggf. `placeable: false`). Gespeicherte Welten (lokal 2048 Deltas, Raum-Schnappschuss) müssen nach jeder Etappe unverändert laden; Test dafür je Etappe (siehe 3.N).
- **Leistung Handy und Quest.** `PERF_BUDGET` gilt weiter (72 Bilder/s, 150 000 Dreiecke, 100 Zeichenaufrufe, höchstens 4 Lichter). Neue Effekte ohne zusätzliche Three-Lichter; Licht als Vertex-Farbe. Jede Etappe misst mit `node scripts/welt-rauchtest.mjs kloetzchenland` und, wo die VR-Ansicht betroffen ist, mit `node scripts/welt-vr-messung.mjs kloetzchenland`.
- **Schalter zuerst.** Jede sichtbare Neuerung kommt hinter einen URL-/`localStorage`-Schalter wie `?tiere=1` und wird erst nach Geräteprüfung durch Cornelius Standard.
- **Ohne Emoji, mit Steuerkreuz und A bedienbar,** Zeilen in `controllerGrades.json` bleiben gültig.

---

## 3. Etappen

Kürzel `WA-…` (Welten-Ausbau), Issue-Titel in der Form „Welten: …“.

### 3.N Fundament: Blockformat, Netz-Stapel, Grenzen (Vorstufe für C, B, E, I)

**Titel:** „Welten: Blockformat und Bau-Stapel für den Ausbau“

**Ziel.** Die in 1.1 genannten Wände beseitigen, bevor Etappen sie treffen: Platz für 256 Kennungen und Zustandsbits im Netz, Stapel-Ereignisse vom Client, ehrliche Meldung statt stillem Verwerfen.

**Änderungen.**
- `packages/online/src/room.ts`, `worldEventAllowed`: Kennung `block < 256` (statt 64); optionales 6. Element `meta` (Ganzzahl 0..255) zulassen; neue Ereignisart **`bau`** vom Client mit bis zu 64 Deltas (`{type:'bau', deltas, by}`), gleiche Rechteprüfung wie `delta`. Die Rate zählt **Blöcke** statt Nachrichten: neues Budget `WORLD_BLOCKS_PER_SECOND` (Vorschlag 120 je Verbindung, Spitze 500 für eine Vorlage), `WORLD_EVENTS_PER_SECOND` bleibt für alles andere. `noteWorldState` nimmt `bau` wie mehrere `delta`.
- `packages/welt3d/src/voxel/chunks.ts`: `VoxelDeltaTuple` wird `readonly [cx, cy, cz, idx, block, meta?]`; `isValidVoxelDelta` und `parseVoxelDeltas` lesen 5 **oder** 6 Elemente; `ChunkData` bekommt optional `meta?: Uint8Array` (siehe C, entsteht erst beim ersten Zustandsblock im Chunk, sonst kein Speicher).
- `packages/worlds/kloetzchenland/src/net.ts`: Ereignis `bau` in `KloetzchenNetEvent`, `isValidKloetzchenEvent`, `applyKloetzchenEvent`; Ereignisfeld `v` (Blockformat-Version, Zahl) – ein Empfänger mit kleinerer Version zeigt „Bitte neu laden, die Welt ist neuer“ statt still abzuweichen.
- `WorldStage.tsx`, `stempelStepRef`: online Stapel zu 64 Blöcken (`bau`) im erlaubten Tempo statt Einzel-Deltas.
- `storage.ts` und `room.ts`: Beim Erreichen von 90 % der 2048 Änderungen ein Hinweis (`role="status"`, ohne Drucksprache: „Diese Welt ist fast voll. Ältere Änderungen werden zusammengefasst.“) – das eigentliche Anheben macht I1.
- `protocol.ts` nur, wenn sich Felder der Server-Nachricht ändern (hier nicht nötig: `payload` bleibt Zeichenkette); sonst `node scripts/protokoll-schema.mjs`.

**Datenformat und Abwärtskompatibilität.** 5er-Tupel bleiben gültig und bedeuten `meta = 0`. Alte gespeicherte Welten laden unverändert. Neue Clients schicken das 6. Element nur, wenn `meta ≠ 0`.

**Server/Netz.** Server zuerst ausrollen (er versteht dann beides), danach Clients. Die Rate-Grenze in Blöcken verhindert Missbrauch durch große Stapel.

**Tests.** `packages/online/test/` (neue Fälle in der vorhandenen Welt-Prüfung, zu prüfen welche Datei `worldEventAllowed` heute testet; z. B. `welt-plausibilitaet.test.ts`), `packages/welt3d/test/welt3d-voxel-engine.test.ts` (5er und 6er-Tupel), `packages/worlds/kloetzchenland/test/weltstand.test.ts` (Stapel `bau`, Nachzügler), `vorlagen.test.ts` (Vorlage online vollständig), `welt-last-64.test.ts` (Last mit Stapeln).

**Leistung.** Nur Netz; ein Stapel zu 64 Deltas ≈ 1,5 KB, passt in 8 000 Zeichen.

**Kinderregeln.** Keine sichtbare Änderung außer dem Hinweis.

**Abhängigkeiten.** Keine. **Aufwand:** M. **Modell:** Sonnet (Netzprüfung mit Opus gegenlesen lassen).

---

### 3.A Licht: Blocklicht und Himmelslicht je Voxel

**Titel:** „Welten: Licht im Klötzchenland (Laternen, Höhlen, Nacht)“

**Ziel.** Laternen und neue Leuchtblöcke erhellen ihre Umgebung, Höhlen sind dunkel, unter Dächern ist es schattig, und die Nacht wird stimmungsvoll, ohne dass Kinder im Dunkeln nichts mehr sehen.

**Datenmodell.**
- Je Chunk ein abgeleitetes `light: Uint8Array(4096)` (neu, `ChunkData` optional, nicht gespeichert, nicht im Netz): oberes Halbbyte Himmelslicht 0..15, unteres Blocklicht 0..15. Speicher: 4 KB je Chunk; bei `STREAM_RADIUS = 3` (7 × 7 × 2 = 98 Chunks) etwa 400 KB.
- `VoxelBlockDef` bekommt `emits?: number` (0..15) und `lightPass?: number` (Dämpfung; Glas, Laub, Wasser durchlässig).
- Neue Blöcke (Kennungen angehängt ab 39): **Leuchtstein** (15), **Kerze** (10, siehe Formen in C, bis dahin ganzer Block „Kerzenblock“), **Glühpilz** (8). Laterne (17) bekommt `emits: 14`. Neue Atlas-Kacheln nötig (Atlas um eine Zeile vergrößern; Bilder nach Stilbibel, Flash, eine Variante je Motiv).

**Rechnung (neu, `packages/welt3d/src/voxel/light.ts`, rein, ohne three).**
- Himmelslicht: je Spalte von oben 15 bis zum ersten undurchlässigen Block (Welt ist nur 2 Chunks hoch, deshalb billig), danach Breitensuche (Flood-Fill) seitlich und nach unten mit −1 je Schritt.
- Blocklicht: Breitensuche von jeder Lichtquelle, −1 je Schritt, Dämpfung nach `lightPass`.
- Beim Setzen/Entfernen nur neu rechnen, was betroffen ist: Entfernen-Suche (Licht-Rücknahme) und Hinzufügen-Suche wie in bekannten Voxel-Engines; Reichweite höchstens 15, also höchstens Nachbarchunks.
- Rechnet im Mesher-Worker (`mesher.worker.ts`) mit 3 × 3 × 3 Nachbarblöcken; dafür braucht der Worker statt sechs Scheiben die Nachbarchunks (Erweiterung von `ChunkNeighborSlices` um Lichtscheiben oder ganze Nachbarn). Sync-Rückfall wie heute.

**Mesher und Shader.**
- `greedyMesher.ts`: je Ecke zusätzlich Himmels- und Blocklicht (Mittel der vier anliegenden Zellen, wie AO). Der Zusammenfassungsschlüssel bekommt die vier Lichtwerte; das verringert das Verschmelzen. **Budget:** Dreiecke je Chunk dürfen gegenüber heute höchstens um 50 % wachsen; sonst Lichtwerte im Schlüssel auf 8 Stufen runden.
- Neues Attribut `aLight` (vec2: Himmel, Block, je 0..1) in `GreedySubMeshBuffers` und `VOXEL_VERTEX_SHADER`. Fragment: `licht = max(himmel * uDaylight, block * uBlockTint)`; `uDaylight` bleibt (Tag/Nacht), Untergrenze für Lesbarkeit: **nie dunkler als 0,22** (Kinderregel, einstellbar, auch unter Tage), damit niemand im Schwarzen steht.
- Nacht-Wirkung: `skyAt` (`tageszeit.ts`) liefert schon `daylight`; Laternen werden nachts sichtbar warm (`uBlockTint` gelblich). Keine neuen Three-Lichter.
- Wasser-/Glas-Material bekommt dasselbe Attribut.

**Abwärtskompatibilität.** Nichts gespeichert; alte Welten bekommen Licht beim Laden. Neue Kennungen ab 39 setzen 3.N voraus (Server `< 256`, sonst würden sie ab 64 stören; bis 63 ginge es auch ohne).

**Server/Netz.** Keine Änderung; Licht ist auf jedem Gerät gleich abgeleitet (deterministisch aus Blöcken).

**Tests.** Neu `packages/welt3d/test/welt3d-voxel-licht.test.ts`: Spalte unter freiem Himmel 15, Höhle 0 → Untergrenze, Laterne fällt um 1 je Block, Entfernen einer Laterne nimmt Licht zurück, Chunkgrenze ohne Naht, Ergebnis unabhängig von der Reihenfolge der Änderungen. Erweiterung `welt3d-voxel-engine.test.ts` (Mesher liefert `aLight`, Quad-Zuwachs ≤ 50 % auf der Startwelt). Rauchtest mit `?tag=1&licht=1`: Nachtbild, `PERF_BUDGET`.

**Leistung.** Lichtrechnung eines Chunks im Worker < 4 ms auf dem Handy (Messung im Test mit Zeitgrenze auf dem Entwicklungsrechner, zu prüfen auf Gerät); Neuaufbau nach Setzen höchstens 3 Chunks.

**Kinderregeln.** Mindesthelligkeit; Schalter „Nacht heller“ in den Welt-Einstellungen.

**Abhängigkeiten.** 3.N empfohlen (für Kennungen ab 64 Pflicht). **Aufwand:** L. **Modell:** Opus für Lichtausbreitung und Mesher, Sonnet für Blöcke und Shader-Anbindung.

**Stand (18.12.2026, #1842, Kern umgesetzt, hinter Schalter `?licht=1`, Review ausstehend):** Lichtrechnung `packages/welt3d/src/voxel/light.ts` (Himmelslicht als Spalten plus Ausbreitung, Blocklicht ab `emits`, Dämpfung `lightPass`; gerechnet je Chunk aus 3 × 3 × 3 Chunks, dadurch genau, ohne Naht und unabhängig von der Reihenfolge). Statt `ChunkData.light` gibt es ein abgeleitetes Feld je Chunk mit einem Block Rand (`ChunkLightField`, 18³ Bytes), das nur im Worker lebt; gespeichert und verschickt wird nichts. `mesher.worker.ts` und der Sync-Rückfall bauen über `buildLitChunkMeshData`; Attribut `aLight` im Mesher und in beiden Shadern (`ChunkMesh.tsx`, `uBlockTint`, `uMinLight` = 0,22). Laterne `emits: 14`, Laub und Wasser `lightPass: 1`, neu **Leuchtstein** (40, Licht 15) und **Glühpilz** (41, Licht 8) mit Rezepten (Erz + Glas, Sprungpilz + Erz). Nach dem Setzen: betroffene Chunks sofort, Nachbarn in Lichtreichweite (`lightCandidateChunks`) nur, wenn sich ihr Lichtfingerabdruck ändert. Schalter „Nacht heller“ (Untergrenze 0,4) in den Welt-Einstellungen. Messung Entwicklungsrechner: Lichtrechnung ≈ 2 ms je Chunk, Dreiecke der Startwelt +16,7 % (16 Stufen, Runden auf 8 Stufen nicht nötig; `ChunkMeshOptions.lightLevels` liegt bereit). **Offen:** eigene Atlas-Kacheln für Leuchtstein und Glühpilz (heute getönter Marmor und getönter Pilz), Kerzenblock (wartet auf Formen in C), Geräteprüfung (Handy < 4 ms, Quest), VR-Messung `welt-vr-messung.mjs`, Licht in Höhlen über Erzeugung (Glühpilze unter Tage), Leuchtblöcke an Werkzeuggruppen.

---

### 3.C Blockformen: Halbstufen, Treppen, Zäune, Türen, Falltüren, Kisten

**Titel:** „Welten: Blockformen und Kisten im Klötzchenland“

**Ziel.** Häuser werden wohnlich: Halbstufen und Treppen für Dächer und Wege, Zäune für Weiden, Türen und Falltüren zum Öffnen, Kisten zum Aufbewahren. Kinder bauen erkennbare Häuser statt Klotzhaufen.

**Zustandsbits – wo speichern?**
- Variante 1 (heute schon benutzt): je Ausrichtung eine eigene Kennung (wie die vier Förderbänder). Treppe in 4 Richtungen × oben/unten = 8 Kennungen, Tür 4 Richtungen × offen/zu × oben/unten = 16 – das frisst das 256er-Budget schnell.
- **Variante 2 (Empfehlung):** paralleles `meta: Uint8Array(4096)` je Chunk (aus 3.N), nur angelegt, wenn der Chunk einen Formblock enthält. Bits: 0–1 Richtung (N/O/S/W), 2 oben/unten, 3 offen/zu, 4–7 frei (Wasserstufe in B). Delta mit 6. Element `meta`. Eine Kennung je Form und Material.
- Materialien: nur wenige (Planken, Pflaster, Dunkelholz, Backstein) – je Form × Material eine Kennung; Vorschlag 4 Materialien × (Halbstufe, Treppe) + Zaun Holz + Zauntor + Tür Holz + Falltür Holz + Kiste = 13 neue Kennungen.

**Form-Beschreibung (neu).** `VoxelBlockDef.shape?: 'cube' | 'slab' | 'stairs' | 'fence' | 'door' | 'trapdoor' | 'pane'` (Standard `cube`) und eine reine Funktion `shapeBoxes(shape, meta): Box[]` (neu, `packages/welt3d/src/voxel/shapes.ts`) mit Teilquadern in Blockeinheiten (Zaun verbindet sich mit Nachbarn, das rechnet die Funktion aus den Nachbarblöcken).

**Mesher.** Formblöcke laufen **nicht** durch das Greedy-Verfahren: ein zweiter Durchgang erzeugt kleine Quader je Formblock aus `shapeBoxes` (Seitenflächen gegen volle Nachbarn weggelassen) im **selben** opaken Puffer (kein zusätzlicher Zeichenaufruf). Formblöcke gelten in `isOpaqueAt` als nicht-opak (Nachbarflächen bleiben sichtbar), Halbstufe unten zählt für AO halb (vereinfachend: nicht-opak). Budget: höchstens 64 Formblöcke je Chunk ohne Zusammenfassung messen; Dreiecke je Zaun ≤ 60.

**Physik.** `voxelMotion.ts` `collides` und `voxelPhysics.ts` `aabbCollidesVoxel` fragen bei `shape ≠ cube` die Teilquader ab (statt `def.solid`). Halbstufen und Treppen sind ohne Springen ersteigbar: der vorhandene Stufen-/Kantenweg prüft eine Stufe bis 0,5 Block (zu prüfen, ob `voxelLedgeContact` dafür reicht oder ein Autostep wie bei Rapier nötig ist). Offene Tür = keine Hülle in Laufrichtung; `raycastVoxel` trifft die Teilquader, damit man Türen gezielt antippt. Zaun 1,5 Block hoch (nicht überspringbar, für Weiden in G).

**Bedienung.** Setzen richtet nach Blickrichtung aus (wie `facingBlock`), Halbstufe oben/unten nach Trefferhöhe auf der Fläche. Neue HUD-Aktion **„Benutzen“** (Tür, Falltür, Kiste) – Tastatur `E` ist schon Drehen des Blicks (`Q`/`E`), daher Vorschlag `F` bleibt Abbauen, Benutzen über Rechtsklick auf benutzbare Blöcke bzw. eigene Taste (zu entscheiden, Belegung in `hud.ts` `bindings`); Controller über `A` bei Blick auf benutzbaren Block (Ereignisband-Knopf wie „Tischspiel“).

**Kisten (Anschluss an `packages/hud`).**
- Behälter `form: 'grid'`, 9 Plätze (ein Fenster ohne Blättern), `authority: 'host'` im Raum, `'local'` allein. Öffnen mit `ContainerWindow`, Umlagern zwischen Beutel und Kiste über `applyIntent` (Zugvorschläge, `hud-inventar.md` 2.5).
- Inhalt liegt **nicht** in den Block-Deltas, sondern in einer neuen Liste `kisten: Record<"x,y,z", Slot[]>` im Dokument (`storage.ts` Version 2, siehe unten) und im Raum (`worldState.kisten`, neu). Netz-Ereignis `kiste` (`{type:'kiste', pos, intent, by}`), Server prüft Form und Größe (höchstens 9 Plätze, je Platz ≤ 99), Host wendet an.
- Abbauen einer vollen Kiste ist nicht möglich („Erst ausräumen“) – nichts geht verloren.
- Datenschutz: Kisteninhalt ist Spielstand, kein Personenbezug; über den Raum hinaus nur mit I2.

**Datenformat.** `KloetzchenDocument` wird `v: 2` mit optionalen `kisten`; `parseKloetzchenDoc` liest v1 weiter (ohne Kisten). Deltas mit `meta`. Alte Clients (ohne 3.N) verwerfen 6er-Tupel → Versionsfeld aus 3.N.

**Schilder (Ergänzung).** Der Wegweiser (18) ist da; beschriftbare Schilder nur mit **Textbausteinen aus einer festen Liste** („Mein Haus“, „Bitte klopfen“, „Garten“ …), nie Freitext (Schulregel). Optional in dieser Etappe, sonst eigene kleine Etappe.

**Tests.** Neu `packages/welt3d/test/welt3d-voxel-formen.test.ts` (Teilquader, Zaunverbindung, Mesher ohne Naht, Raycast auf Tür, Hülle offen/zu), Erweiterung `welt3d-voxel-motion.test.ts` (Treppe ohne Sprung hoch, Zaun hält auf), `packages/worlds/kloetzchenland/test/kisten.test.ts` (neu: Umlagern, volle Kiste nicht abbaubar, Host-Autorität, v1-Dokument lädt), `hud.test.ts` (`hudContractChecks` mit Aktion „Benutzen“), Rauchtest: Haus mit Tür bauen, öffnen, durchgehen (Handy-Touch).

**Leistung.** Ein Dorfhaus mit Treppendach ≤ 2 000 Dreiecke zusätzlich; Rauchtest mit 10 Häusern im Sichtfeld.

**Kinderregeln.** Türen klemmen niemanden ein (beim Schließen auf einer Figur bleibt sie offen); keine Schlösser gegen andere Kinder im öffentlichen Raum (Bau-Rechte genügen).

**Abhängigkeiten.** 3.N (Pflicht: `meta`, Kennungen). Atlas-Erweiterung. **Aufwand:** L (Formen M, Kisten M). **Modell:** Opus für Mesher/Physik-Hüllen, Sonnet für Kisten und HUD.

**Stand (18.12.2026, #1843, Formen und Kisten umgesetzt, Schilder offen, hinter Schalter `?formen=1`, Review ausstehend):** Zustand je Chunk als `ChunkData.meta` (`packages/welt3d/src/light/types.ts`), nur angelegt beim ersten Zustand ≠ 0 (`writeVoxelCell`); `VoxelWorldGrid.setBlock(…, meta)`, `getMeta`, `blockQuery()` (Abfrage mit `meta`), `applyDelta`/`ensureChunk` lesen das 6. Delta-Element aus #1840; Speicher und Netz (`storage.ts`, `net.ts`) trugen es schon, das Dokument bleibt `v: 1` (keine Kisten), alte 5er-Deltas laden unverändert. `VoxelBlockDef.shape` (`cube`, `slab`, `stairs`, `fence`, `gate`, `door`, `trapdoor`; `gate` für das Zauntor zusätzlich zum Plan, `pane` nicht gebaut). Neue Kennungen 42–53: Halbstufe und Treppe aus Planken, Pflaster, Dunkelholz und Backstein, Zaun, Zauntor, Tür, Falltür – mit den Kacheln ihres Materials (Tür, Falltür, Zaun: getönte Planken), keine neuen Bilder. Teilquader in `packages/welt3d/src/voxel/shapes.ts` (`shapeBoxes` zum Zeichnen und Antippen, `shapeCollisionBoxes` für die Hülle, `placementMeta`, `rayHitsShape`, `voxelAabbCollides`). Mesher (`greedyMesher.ts`): Formblöcke aus dem Greedy-Verfahren heraus, zweiter Durchgang `shapePass` in denselben opaken Puffer (kein zusätzlicher Zeichenaufruf), Seiten gegen undurchsichtige Nachbarn entfallen, Licht aus der eigenen Zelle (Formblöcke sind nicht undurchsichtig, Licht geht durch, keiner leuchtet); Zaun mit einer Latte je Verbindung, höchstens 44 Dreiecke (Kreuzung). Physik (`voxelMotion.ts`, `voxelPhysics.ts`): Hüllen aus Teilquadern, bündiges Anstoßen an Quaderflächen, Stufe bis 0,5 ohne Sprung (`VOXEL_STEP_HEIGHT`, Halbstufe und Treppe hinauf, ganzer Block bleibt Wand), keine Kante greifen an Formblöcken, offene Tür/Tor/Falltür ohne Hülle, wer in einer Hülle steckt, kommt heraus; `raycastVoxel` trifft Teilquader und meldet `point`. **Abweichung:** Hülle von Zaun und geschlossenem Tor 1,75 statt 1,5 Blöcke (`FENCE_COLLISION_HEIGHT`), weil die Figur 1,6 m hoch springt; gezeichnet bleibt der Zaun 1 Block hoch. Klötzchenland (`packages/worlds/kloetzchenland/src/formen.ts`): `planPlacement` (Richtung aus dem Blick, oben/unten aus Trefferfläche und -höhe, Tür zwei Zellen), `planUse` (beide Türhälften; schließt nicht, wenn eine Figur – eigene oder fremde – in der neuen Hülle stünde: „Da steht jemand – die Tür bleibt offen.“), `planBreakExtras` (zweite Türhälfte geht mit, ein Fund). HUD-Aktion „Benutzen“ (`hud.ts`, `prompt`, `O`, Controller Select) mit Knopf im Ereignisband beim Blick auf Tür, Tor oder Falltür (Reichweite 4); Rechtsklick auf so einen Block benutzt ihn statt davor zu bauen; Controller A benutzt beim Blick auf ihn, sonst springt A wie bisher (`ui/WorldStage.tsx`). Mehrere Zellen gehen als Stapel `bau`, eine als `delta` mit `v`; Blockformat-Version `KLOETZCHEN_BLOCK_FORMAT` = 2 (`net.ts`), damit ältere Stände „Bitte neu laden“ zeigen statt Formblöcke still zu verwerfen. Rezepte: Halbstufe 3 → 6, Treppe 3 → 4 (Dunkelholz aus Holz), Zaun 2 Planken + 2 Zweige → 4, Zauntor 2 Planken + 1 Zweig → 1, Tür 4 Planken → 2, Falltür 3 Planken → 2; Härte und Werkzeuggruppen nach Material. Tests: `packages/welt3d/test/welt3d-voxel-formen.test.ts`, `welt3d-voxel-motion.test.ts` (Treppe ohne Sprung, Zaun hält auf auch mit Springen, Tür offen/zu, herauskommen), `packages/worlds/kloetzchenland/test/formen.test.ts`. **Kisten (umgesetzt am 18.12.2026):** Block **Kiste** (Kennung 54 `BLOCK_KISTE`, `VoxelBlockDef.container`, `isContainerBlock`; vorhandene Kachel „dunkelholz“ getönt, keine neuen Bilder), Fundstück `kiste`, Rezept 8 Planken → Kiste, im Bastelbuch und Baukasten nur mit `?formen=1`. Behälter `kistenblock` je Kisten-Position in `hud.ts` (`KISTENBLOCK_ID`, 9 Plätze, höchstens 99 je Platz, `authority: 'host'` im Raum, `'local'` allein, `transfer` Beutel ⇄ Kiste); die **gemeinsame Kiste des Raums (H4 #1807, `kiste.ts`) bleibt als eigener, ortloser Behälter bestehen** und wurde nicht neu gebaut: `createKisteNet` bekam nur die Optionen `containerId` und `pos` (Ereignisse `kiste-zug` und `kiste` tragen dann `pos`), `isValidSharedState` den Parameter `required` (ein Stand mit nur einem geteilten Behälter). Im Raum verwaltet `src/kistenNet.ts` je Ort ein solches `KisteNet` (Raumleitung entscheidet, Gäste sehen die Vorhersage, nichts geht verloren; die Bühne nimmt als Raumleitung nur Umschläge für Orte an, an denen wirklich eine Kiste steht, höchstens 256 Kisten). Allein läuft das Umlagern über `applyKistenLocal` (`src/kisten.ts`, `applyIntent` mit Behälter `authority: 'local'`). Öffnen über „Benutzen“ (Rechtsklick, `O`, Controller A, Knopf im Ereignisband „Kiste: öffnen“) mit `ContainerWindow` aus Beutel und Kiste (`ui/WorldStage.tsx`, ohne Spielkreislauf/Beutel nur ein Hinweis). **Abbauen einer Kiste mit Inhalt wird verweigert** („Erst ausräumen – in der Kiste liegt noch etwas.“), schon beim Schlagen, nichts geht verloren. Inhalt als Liste `kisten` im Dokument (`storage.ts`: `v: 2` nur, solange mindestens eine Kiste gefüllt ist, sonst weiter `v: 1`; v1 lädt unverändert; höchstens 128 gefüllte Kisten; Schlüssel „x,y,z“; leere Kisten fallen heraus; die Speichergrenze von 24 000 Zeichen gilt für die Blöcke, die Kisten kommen oben drauf) und im Schnappschuss `kisten` für Nachzügler (`net.ts`). Server (`packages/online/src/room.ts`): `worldEventAllowed` prüft `kiste`/`kiste-zug` mit `pos` (Absender, Ort im Weltraum, Stand nur von der Raumleitung, nur der Behälter `kistenblock`, ≤ 9 Plätze, je Platz 1..99), der Raum hält den letzten Stand je Ort (`worldState.kisten`, höchstens 256, Reset löscht, überlebt Schlafenlegen, wird einem Neuen bei abwesender Raumleitung im Namen der Raumleitung nachgeliefert). Tests: `packages/worlds/kloetzchenland/test/kisten.test.ts` (Umlagern, volle Kiste nicht abbaubar, Host-Autorität, v1-Dokument lädt, Schnappschuss), `packages/online/test/welt-kisten.test.ts`, `hud.test.ts` (`hudContractChecks`). **Offen bei den Kisten:** Schilder (Textbausteine); ein Wettlauf, bei dem jemand eine Kiste abbaut, während eine andere Person gerade etwas hineinlegt, kann den Inhalt verwaisen lassen (er bleibt in Dokument und Raumstand unter dem Ort stehen und erscheint, wenn dort wieder eine Kiste steht; Aufräumen fehlt); eigene Kachel für die Kiste; Wegbrechen einer Kiste per Bauvorlage („Stempel“) prüft den Inhalt nicht; Rauchtest im Browser (Kiste setzen, öffnen, Umlagern per Handy-Touch) und Geräteprüfung. **Offen:** Schilder (eigener Auftrag); eigene Atlas-Kacheln für Tür, Falltür, Zaun und Zauntor (heute getönte Planken; der Atlas hat nur 3 freie Plätze, siehe 1.1 Punkt 7); Kerzenblock aus 3.A; Doppel-Halbstufe (zwei Halbstufen werden heute nicht zu einem Block); Rauchtest mit 10 Häusern und Geräteprüfung; Bauvorlagen kennen noch keinen Zustand (`Bau` ohne `meta`).

---

### 3.D Werkzeuge und Fortschritt

**Titel:** „Welten: Werkzeuge und Werkbank im Klötzchenland“

**Stand (18.12.2026, #1841, Kern umgesetzt, Review ausstehend):** Werkzeuge, Faktor, Auto-Werkzeug (`?werkzeug=0` schaltet ab), Werkbank (`BLOCK_WERKBANK` = 39, angehängt), Rezepte mit `station: 'werkbank'`, sichtbare Abnutzung (vier Stufen, nur Anzeige) mit kostenloser Reparatur an der Werkbank, „Du brauchst: …“ im Beutel und Klötzchen-Werkzeug in der Hand sind gebaut (`packages/worlds/kloetzchenland/src/werkzeug.ts`, `kreislauf.ts`, `hud.ts`, `ui/WorldStage.tsx`; `heldBlock.ts` in `welt3d`). Quest-Namensmuster `mined:<block>`/`crafted:<rezept>` über Präfix-Vergleich in `goalMatches`, erste Quest „Die erste Spitzhacke“. **Offen:** eigene Kachel für die Werkbank (heute Tisch-Oberseite plus Dunkelholz), Rezepte für Blöcke aus A und C (Leuchtstein, Halbstufe, Kisten) und das zweite Ziel („Bastle eine Spitzhacke“ in `goalOf`), Quest „Finde Erz unter Tage“ (wartet auf Höhlen/Erz unter Tage), fester Werkzeugplatz statt Auto-Wahl, Abnutzung nur je Gerät gespeichert (nicht im Pass-Block), Rauchtest mit Browser.


**Ziel.** Ein kleiner, klarer Fortschritt: mit der Hand geht alles, mit Holz-, Stein- und Erz-Werkzeug schneller; neue Rezepte schalten Blöcke aus A und C frei. Kinder erleben „ich habe mir etwas erarbeitet“, ohne dass etwas kaputtgeht.

**Werkzeuge.**
- Drei Arten: **Spitzhacke** (Stein, Pflaster, Erz, Backstein), **Axt** (Holz, Planken, Fachwerk), **Schaufel** (Erde, Gras, Sand, Schnee); je drei Stufen Holz, Stein, Erz. Faktor auf `SWING_POWER`: Hand 1, Holz 1,5, Stein 2, Erz 3 – nur für die passende Blockgruppe.
- **Abnutzung mit verlustfreier Reparatur (Entscheidung Cornelius, 18.12.2026).** Werkzeuge nutzen sich ab (sichtbare Stufen, nie Zerbrechen, nie Verlust); an der Werkbank werden sie ohne Kosten oder gegen einfache Funde repariert. Das lockert die HUD-Leitplanke 2 („keine Haltbarkeit, die Dinge zerstört“) nur dort, wo nichts zerstört wird; die Leitplanke in `hud-inventar.md` wird bei der Umsetzung entsprechend präzisiert. Keine Drucksprache („gleich kaputt“), nur „braucht Pflege“.
- `hardnessOf` bleibt; neu `toolGroupOf(blockId)` und `miningPower(tool, blockId)` in `kreislauf.ts`; `stepMining` nimmt das gehaltene Werkzeug.
- Werkzeuge sind **Gegenstände** im Beutel (`ItemDef` mit `tags: ['werkzeug']`, `maxStack: 1`), keine Blöcke; das HUD kennt das (`hud-inventar.md` 2.2, zu prüfen, ob `maxStack: 1` im Zählbeutel sauber geht – sonst Werkzeuge als eigener Behälter `werkzeuge` mit 3 Plätzen). Leisten-Platz: Werkzeug wird automatisch passend gewählt („Auto-Werkzeug“, Kinderfreundlich, Schalter), alternativ ein fester Platz.
- Hand-Darstellung: `heldBlock.ts`/`AvatarRig3D.tsx` zeigen heute einen Block; für Werkzeuge ein einfaches Klötzchen-Modell (3–4 Quader, kein GLB nötig).

**Rezepte und Werkbank.**
- `KLOETZCHEN_RECIPES` (in `hud.ts`) wächst um Werkzeuge (z. B. Holz-Spitzhacke: 3 Planken + 2 Zweige), Blöcke aus A (Leuchtstein: Erz + Glas), C (Halbstufe: 3 Planken → 6), Kisten (8 Planken).
- **Werkbank:** Der Tischblock (`BLOCK_TABLE`, 16) ist heute Spieltisch des Dorfes. Neue Kennung **Werkbank** (angehängt) – Rezepte mit Markierung `station: 'werkbank'` gehen nur in deren Nähe (3 Blöcke), einfache überall. `RecipeDef` bekommt dafür ein optionales Feld (zu prüfen in `packages/hud/src/light/recipes.ts`, sonst Erweiterung dort mit Test in `hudContractChecks`).
- Erz-Stufe braucht Erz, das unter Tage liegt – verbindet sich mit Licht (A) und Höhlen (F).

**Fortschritt sichtbar, ohne Druck.** Ein „Bastelbuch“-Reiter im Beutel zeigt alle Rezepte; nicht freigeschaltete sind sichtbar mit „Du brauchst: …“ (kein Verstecken, keine Seltenheit). Ziele (`goalOf`) bekommen eine zweite Stufe: „Bastle eine Spitzhacke“.

**Quests (Anschluss Q5).** Ereignisse über `onGameEvent`: neu `crafted:<rezept>` und `mined:<block>` als Namensmuster (Q5.1 nennt das als nötige Erweiterung, weil `GoalMatch.worldEvent` nur den Namen vergleicht). Entweder in `packages/quests/src/progress.ts` (`goalMatches`) ein Präfix-Vergleich `name` oder `name:*`, oder ein Detailfeld; Entscheidung im Quest-Thread („Lern- und Welt-Quests bauen“). Neue eingebaute Quests in `apps/web/src/lib/questCatalog.ts`: „Bastle deine erste Spitzhacke“, „Finde Erz unter Tage“ (Belohnung: drei Figurenteile zur Wahl, feste Auswahl).

**Datenformat.** Werkzeuge im Pass-Block `inventar` (wie der Beutel); neue Item-Schlüssel anhängen, `parseKreislauf`/Inventarbuch ignoriert unbekannte nicht (zu prüfen).

**Netz.** Werkzeuge sind lokal; das Schürftempo prüft niemand fremdes. Plausibilität: Server prüft nur Bau-Rechte, nicht Tempo – Schummeln betrifft nur das eigene Spiel, keine Rangliste, daher bewusst ohne Prüfung.

**Tests.** `packages/worlds/kloetzchenland/test/kreislauf.test.ts` (Faktoren, falsches Werkzeug = Hand, Werkbank-Nähe), `hud.test.ts`, `inventar.test.ts` (Werkzeug im Pass), `tests/quest-katalog.test.ts`/`tests/quest-store.test.ts` (neue Quests, Namensmuster), Rauchtest: Spitzhacke basteln und Stein schneller schürfen.

**Leistung.** Vernachlässigbar.

**Kinderregeln.** Werkzeuge sind Gartengeräte, keine Waffen; Schlag auf Figuren oder Tiere bewirkt nichts.

**Abhängigkeiten.** Keine harte; schöner nach A und C (mehr Rezepte). **Aufwand:** M. **Modell:** Sonnet (Rezeptdaten Haiku).

---

### 3.E Bauwerkzeuge (Hytale-Stil)

**Titel:** „Welten: Bauwerkzeuge mit Auswahl, Kopieren und Rückgängig“

**Ziel.** Größer und schneller bauen wie im Hytale-Baumodus: Bereich wählen, füllen, kopieren, einfügen, drehen, spiegeln, rückgängig machen. Kinder bauen gemeinsam Burgen, ohne 500-mal zu klicken.

**Werkzeuge (neu, `packages/welt3d/src/voxel/bauwerkzeuge.ts`, rein).**
- **Auswahlrahmen:** zwei Ecken (Ecke 1 setzen, Ecke 2 setzen), angezeigt als Drahtrahmen (ein Zeichenaufruf). Größe höchstens **16 × 16 × 16 = 4 096 Blöcke** (Vorschlag), in Kinderräumen Standard 8 × 8 × 8.
- **Füllen / Leeren / Hülle / Ersetzen** (nur Blöcke einer Art durch andere).
- **Kopieren / Einfügen** in eine Zwischenablage (lokal, eine Vorlage im Format `Vorlage` aus `vorlagen.ts`, damit sich Stempel und Kopie dasselbe Format teilen); **Drehen** in Vierteln (vorhanden für Vorlagen) und **Spiegeln** (neu); Formblöcke (C) drehen ihr `meta` mit.
- **Rückgängig / Wiederholen:** je Spieler ein Verlauf der eigenen Bau-Schritte (höchstens 20 Schritte, je Schritt die alten Blöcke). Rückgängig setzt nur Blöcke zurück, die seither niemand anderes geändert hat (sonst „Jemand hat hier weitergebaut“).
- Eigene Bauwerke als **lokale Vorlagen** speichern (höchstens 20, lokal unter neuem Schlüssel `brett-und-blatt:welt:kloetzchenland:vorlagen`; Teilen über den Server erst mit I2).

**Bau-Rechte.** Vorhanden: `allowGuestsBuild` (`setRights`). Neu drei Stufen in `KloetzchenNetSnapshot` und Raum: **nur schauen**, **bauen** (Einzelblöcke), **großbauen** (Bauwerkzeuge); Raumleitung stellt um, in Welt-Räumen mit Fremden Standard „bauen“. Optional **Bauzonen** (Grundstücke, Anschluss Dorf D5), nicht in dieser Etappe.

**Bedienung.**
- Desktop: Modus „Bauen“ bekommt Unterwerkzeuge (Leiste oder Radialmenü), Maus zieht keinen Rahmen (Ziehen ist kein Grundweg, `hud-inventar.md` Leitplanke 6) – Ecken antippen.
- Handy: Werkzeugwahl im `RadialMenu`, Ecken über den Daumenknopf „Setzen“, Bestätigen im `KnsSheet` mit Vorschau („Füllt 240 Blöcke mit Planken“). Höchstens drei Daumenknöpfe bleiben.
- Controller: Steuerkreuz links öffnet heute „Vorlage drehen“; Bauwerkzeuge über `Y` (Beutel) → Reiter „Werkzeuge“ oder Radialmenü; `A` setzt Ecke; `B` bricht ab.
- VR: Ecken mit dem Strahl (`@brett-und-blatt/hud/xr` Zielrahmen), sonst gleich.

**Netz und Obergrenzen gegen Missbrauch.**
- Eine Operation wird **beim Absender in Deltas zerlegt** und als Stapel `bau` (aus 3.N) geschickt – kein neues „Füll“-Ereignis, das jeder Empfänger selbst ausrechnen müsste (bleibt eindeutig, Server prüft nur Deltas).
- Grenzen: höchstens 4 096 Blöcke je Operation, Rate aus 3.N (120 Blöcke/s, Spitze 500), damit eine Füllung von 4 096 Blöcken etwa 30 s braucht und als Bau-Animation sichtbar wird; parallel höchstens eine laufende Operation je Spieler.
- **Schutz vor Zerstörung:** Leeren und Ersetzen fremder Bauwerke nur mit Stufe „großbauen“; Raumleitung hat „Zurücksetzen“ (vorhanden) und neu „Rückgängig für Spieler X“ (letzte Operation eines Mitglieds zurücknehmen, über die vom Raum gemerkten alten Blöcke – Server muss dafür den Vorher-Stand mitschicken; Aufwand zu prüfen).
- Die **2048-Grenze** reicht nicht: E setzt I1 voraus oder begrenzt bis dahin auf 512 Blöcke je Operation.

**Tests.** Neu `packages/welt3d/test/welt3d-voxel-bauwerkzeuge.test.ts` (Füllen, Hülle, Ersetzen, Drehen und Spiegeln mit `meta`, Rückgängig nur eigener unberührter Blöcke, Obergrenze), `packages/worlds/kloetzchenland/test/weltstand.test.ts` (große Operation kommt vollständig bei Nachzüglern an), `packages/online/test/` (Rate in Blöcken), `hud.test.ts` (Aktionen, Daumenknöpfe ≤ 3), Konsolen-Probe `node scripts/konsole-gesamtprobe.mjs` (Bedienung mit Controller), Rauchtest Handy: Rahmen setzen und füllen.

**Leistung.** Neu vermaschen höchstens 3 Chunks je Bild (wie `STREAM_CHUNKS_PER_FRAME`), Bau-Stapel über mehrere Bilder verteilt.

**Kinderregeln.** Vorschau vor dem Ausführen, „Rückgängig“ immer sichtbar, keine Zerstörung fremder Bauten ohne Recht.

**Abhängigkeiten.** 3.N (Pflicht), I1 (für große Operationen), C (für `meta`-Drehung, optional). **Aufwand:** L. **Modell:** Sonnet; Rückgängig-Logik und Netzgrenzen mit Opus prüfen.

**Stand (18.12.2026, #1845, Kern umgesetzt, hinter Schalter `?bauen=1` bzw. `brett-und-blatt:bauwerkzeuge` = `1`, Review ausstehend):** Reine Rechnung in `packages/welt3d/src/voxel/bauwerkzeuge.ts` (Export über `@brett-und-blatt/welt3d/light`): Rahmen `auswahlAus` (zwei Ecken, zu große Rahmen rücken an Ecke 1 heran), `planeFuellen`, `planeHuelle`, `planeLeeren`, `planeErsetzen`, `kopiere` (Vorlage im Format von `vorlagen.ts`, ohne Luft, mit Zustand), `planeEinfuegen`, `rahmenUm`, `umkehrZellen`, `wendeBauZellenAn`/`bauZelleSetzen` (Zelle nur setzen, wenn sie noch `erwartet` aussieht und nicht geschützt ist) und `BauVerlauf` (20 eigene Schritte, Rückgängig/Wiederholen). Grenzen `BAU_MAX_BLOECKE` = 4 096, `AUSWAHL_KANTE` = 16, `AUSWAHL_KANTE_RAUM` = 8, `BAU_VERLAUF_MAX` = 20. **Vorlagen tragen jetzt Zustand:** `VorlagenBlock` hat ein optionales 5. Element `meta`, `drehe` dreht Treppen, Türen, Zauntore, Falltüren und Förderbänder mit (`dreheZustand`), neu `spiegele`/`spiegeleZustand`, `vorlageInWelt` liefert `meta` (damit ist „Bauvorlagen kennen noch keinen Zustand“ aus 3.C erledigt). Klötzchenland (`packages/worlds/kloetzchenland/src/bauwerkzeuge.ts`): Schalter `bauwerkzeugeEnabled`, Sitzung `BauSitzung` (Ecken, Werkzeug, Kopie mit Drehung, Vorschau `vorhaben` mit Text wie „Füllt 240 Blöcke mit Planken.“), Schutz `bauSchutz` (Spieltisch, Türen und Kisten mit Inhalt fasst kein Werkzeug und keine Vorlage an – damit ist auch „Wegbrechen einer Kiste per Bauvorlage“ aus 3.C erledigt), `canFillWith` (Türen und Kisten setzt man einzeln). **Bau-Rechte in drei Stufen:** `buildLevelOf`, `nextBuildLevel`, `rightsOfLevel`, `hasKloetzchenToolPermission`; neues optionales Feld `guestTools` in `setRights`, Schnappschuss und Dokument (`net.ts`, `storage.ts`), fehlt = „bauen“ (Standard für Gäste); ein älterer Stand, der `setRights` ohne Feld schickt, setzt die Werkzeuge zurück. Die Raumleitung schaltet im Raum „Gäste: nur schauen → bauen erlaubt → Bauwerkzeuge erlaubt“ (ohne Schalter weiter nur zwei Stufen); allein und als Raumleitung immer alle Werkzeuge, nie im Dorf. **Bedienung:** dritter HUD-Modus **„Großbauen“** (`hud.ts`, Modusknopf und `C`/`K`, Steuerkreuz hoch: Laufen → Bauen → Großbauen, nur mit Schalter und Recht) statt Unterwerkzeugen im Modus „Bauen“; „Setzen“ (Rechtsklick, `R`, LT, Daumenknopf, VR B) setzt die Ecken bzw. beim Einfügen das Ziel, ohne Block im Blick die freie Zelle vor der Figur; „Ausführen“ zeigt erst die Vorschau (Rahmen gelb, ein Zeichenaufruf in `VoxelSceneContent`), zweites „Ausführen“ baut. Aktionen `werkzeug` (Rad aus acht Werkzeugen über `RadialMenu`: Füllen, Hülle, Leeren, Ersetzen, Kopieren, Einfügen, Kopie drehen, Kopie spiegeln), `ausfuehren`, `rueckgaengig`, `wiederholen`, `aufheben`; Tastatur N, L, U, H, Rücktaste; Controller Steuerkreuz runter/rechts/links, Select, B (Setzen bleibt auf LT; `benutzen` und `tisch` am Controller jetzt nur in Laufen und Bauen); Knöpfe im Ereignisband (Zeile „bauwerkzeug“ mit Werkzeug und Ausführen bzw. „Ja, ausführen“/„Abbrechen“, Zeile „bauverlauf“ mit Rückgängig/Wiederholen, weil eine Zeile nur zwei Knöpfe trägt); die Tastenleiste ist im Großbauen ausgeblendet (die Knöpfe nennen ihre Tasten). **Netz und Obergrenzen:** jede Operation wird beim Absender in Zellen zerlegt und über die Warteschlange der Vorlagen (`ui/WorldStage.tsx`, `stempelQueueRef`, Zellen jetzt `BauZelle` mit `meta` und `erwartet`) online als Stapel `bau` zu 64 alle 550 ms gesetzt (unter 120 Blöcken je Sekunde, Server `WORLD_BLOCKS_PER_SECOND`), allein 60 je Takt; höchstens ein Vorgang je Spieler gleichzeitig; Rahmen allein 16³ (4 096 Blöcke), in jedem Raum 8³ (512). Die Bühne meldet jeden fertigen Vorgang (`onBauDone`) mit den wirklich geänderten Zellen; daraus entsteht der Verlauf (auch Vorlagen lassen sich so zurücknehmen). Kostenfrei wie die Vorlagen: kein Verbrauch aus dem Beutel, keine Funde beim Leeren; im Modus „Laufen“ gibt es keine Werkzeuge. Server unverändert (`worldEventAllowed` prüft `bau` wie bisher mit dem Recht „bauen“, Rate in Blöcken aus 3.N). Tests: `packages/welt3d/test/welt3d-voxel-bauwerkzeuge.test.ts`, `packages/worlds/kloetzchenland/test/bauwerkzeuge.test.ts` (Auswahl, Füllen/Hülle/Leeren/Ersetzen, Schutz, Kopieren/Einfügen/Drehen/Spiegeln mit Zustand, Rückgängig nur eigener unberührter Blöcke, Obergrenzen, 512 Blöcke als Stapel vollständig beim Nachzügler, Rechte-Stufen und `setRights`, `hudContractChecks` mit dem neuen Modus), `vorlagen.test.ts`; Rauchtest `node scripts/welt-rauchtest.mjs kloetzchenland` (auch mit `WELT_QUERY='?bauen=1'`) grün; im Browser (Desktop) Rahmen setzen, füllen, rückgängig, wiederholen und das Werkzeugrad geprüft. **Abweichungen:** Einen „Kinderraum“ kennt der Code nicht – jeder Raum gilt als Kinderraum (8³), allein 16³. Der Server prüft das Recht „großbauen“ nicht (er kann einen Werkzeug-Stapel nicht von einer Vorlage unterscheiden); begrenzt sind Gäste mit „bauen“ dort weiter durch die Rate von 120 Blöcken je Sekunde und 64 je Stapel, das Recht prüfen die Clients. Ohne anwesende Raumleitung erfährt ein Nachzügler `guestTools` nicht (Server merkt sich nur `allowGuestsBuild`) und bekommt den sicheren Standard „bauen“. Ersetzen tauscht die Blockart der ersten Ecke. Drehen und Spiegeln wirken auf die Kopie, nicht auf einen Rahmen an Ort und Stelle. **Offen:** eigene Bauwerke als lokale Vorlagen speichern (20, `brett-und-blatt:welt:kloetzchenland:vorlagen`); „Rückgängig für Spieler X“ durch die Raumleitung; Bauzonen; Geräteprüfung am Handy (Touch: Ecken über den Daumenknopf „Setzen“, Werkzeugrad und Ausführen im Ereignisband), mit Controller (`node scripts/konsole-gesamtprobe.mjs`, Controller-Probe) und in VR (Ecken mit dem Strahl; die Zielrechnung folgt heute dem Blick der Kamera); Modusknopf kürzt „Großbauen“ in der schmalen Aufstellung zu „Groß…“; Freigabe durch Cornelius, danach Standard ohne Schalter.

---

### 3.B Wasserfluss

**Titel:** „Welten: Fließendes Wasser im Klötzchenland“

**Ziel.** Wasser fließt aus Quellen bergab und breitet sich aus, Kinder bauen Brunnen, Kanäle und Wasserfälle. Es bleibt deterministisch und netzsparend.

**Modell (Empfehlung: Gleichgewicht statt Zeitschritt).**
- Nur **Quellen** sind echte Blöcke (bestehendes `BLOCK_WATER` = Quelle; Seen aus dem Generator sind Quellen). Fließwasser ist **abgeleitet** wie Licht: eine reine Funktion `flowLevels(chunkUmgebung)` (neu, `packages/welt3d/src/voxel/wasser.ts`) berechnet aus Quellen und festen Blöcken das Gleichgewicht: nach unten unbegrenzt, seitlich höchstens 7 Stufen, bevorzugt zur nächsten Kante (Minecraft-Regel). Ergebnis hängt nur vom Blockstand ab, nicht von Zeit oder Ladereihenfolge → jedes Gerät sieht dasselbe, **ohne Netzverkehr und ohne Deltas** (sonst sprengt Fließwasser die 2048-Grenze).
- Das sichtbare „Fließen“ ist nur Darstellung: neu berechnete Stufen wachsen über 0,5–2 s auf (Shader oder Zwischenstufen), Ereignis-frei.
- Alternative (abgelehnt, zur Entscheidung genannt): echter Zellularautomat mit Server-Autorität und Ticks – teuer im Netz, schwer zu prüfen, Nachzügler-Problem.
- Budget: Neuberechnung höchstens im Umkreis von 8 Blöcken um eine Änderung; je Bild höchstens 2 000 Zellen (über Bilder verteilt). Unbegrenztes Abwärtsfließen durch Höhlen begrenzt die Welthöhe (32) von selbst.

**Speicherung der Stufe.** Abgeleitet in einem Halbbyte des `light`-Feldes oder eigenem `fluid: Uint8Array` je Chunk (nicht gespeichert). Keine neuen Kennungen, solange Quellen `BLOCK_WATER` bleiben; „Wasser-Eimer“ zum Setzen einer Quelle ist ein Gegenstand (D).

**Mesher und Physik.** Wasser-Puffer zeichnet Fließwasser mit abgesenkter Oberfläche (Höhe = Stufe/8) und Fließrichtung für den Schimmer (`VOXEL_WATER_FRAGMENT_SHADER`, `uTime` vorhanden). `isBodyInWater` prüft `liquid` oder Stufe > 0 (Abfrage über eine neue Funktion `fluidAt`). Strömung schiebt leicht (wie `surface.conveyor`, 1 m/s), nie unter Wasser drückend. Auftrieb und Schwimmen vorhanden.

**Netz.** Nur Quellen-Deltas (vorhandenes Format). Server unverändert.

**Abwärtskompatibilität.** Alte Welten: Seen sind Quellen und bleiben wie sie sind (Gleichgewicht = Fläche); abgebaute Uferblöcke lassen Wasser jetzt nachlaufen – sichtbare Verhaltensänderung, daher hinter Schalter `?wasser=1`.

**Tests.** Neu `packages/welt3d/test/welt3d-voxel-wasser.test.ts`: Quelle auf Ebene → 7 Stufen, Kante → Wasserfall, Ergebnis unabhängig von Reihenfolge und Chunk-Ladefolge, Entfernen der Quelle lässt Fließwasser verschwinden, Budget je Bild. Erweiterung `welt3d-wasser-gleiten.test.ts`/`welt3d-voxel-motion.test.ts` (Schwimmen in Fließwasser). Rauchtest: Kanal graben.

**Leistung.** Wasser-Puffer bleibt ein Zeichenaufruf je Chunk; Fließflächen nicht zusammenfassbar → Messung im Rauchtest (See + Wasserfall im Bild).

**Kinderregeln.** Niemand ertrinkt (vorhanden: auftauchen mit Leertaste); kein Überfluten fremder Bauten ohne Bau-Recht (Quellen setzen ist Bauen).

**Abhängigkeiten.** A (gleiche Ableitungs- und Worker-Struktur, empfohlen), D (Eimer, optional). **Aufwand:** L. **Modell:** Opus.

**Stand (18.12.2026, #1848, Kern umgesetzt, hinter Schalter `?wasser=1`, Review ausstehend):** Gleichgewicht ohne Netzverkehr wie empfohlen (Entscheidung Cornelius). `flowLevels` in `packages/welt3d/src/voxel/wasser.ts` rechnet aus dem 3 × 3 × 3-Bereich des Lichts (`collectLightRegion`) den kleinsten Fixpunkt: Quellen Stufe 8, Luft unter Wasser fällt (Stufe 8, Kennzeichen „fällt“), aufliegendes Wasser gibt seitlich Stufe − 1 weiter (7 Stufen), nur in Richtungen mit der kürzesten Strecke zu einer Kante innerhalb von 4 Blöcken, sonst in alle. **Festlegung Formblöcke:** Wasser fließt nur in Luft; Zaun, Zauntor, Tür und Falltür (offen wie zu), Halbstufe, Treppe, Glas, Laub und Leiter halten es auf – kein Wasser in Blöcken, Türen und Zäune sind sichere Dämme. Statt eines Halbbytes im Lichtfeld ein eigenes Wasserfeld je Chunk (18³ mit Rand), das der Worker nur für Chunks mit Fließwasser zurückgibt (Physik, Wachsen). Neuberechnung: der geänderte Chunk sofort, die Chunks im Umkreis von 8 Blöcken (darunter bis zum Boden) über `FluidUpdateQueue` mit höchstens 2000 Zellen je Bild, danach weiter Nachbarn, solange sich ihr Wasser ändert (Fingerabdruck). Mesher: eigene Flächen je Fließzelle im Wasser-Puffer, Höhe Stufe/8, Ecken gemittelt (keine Spalten, Hänge), Schimmer läuft mit der Strömung, fallendes Wasser nach unten; neu gewachsene Ecken steigen nach einer Verzögerung je Abstand zur Quelle auf (0,5–2 s, nur nach Änderungen, nicht beim Laden). Physik: Fließwasser zählt als Wasser, wenn Füße oder Hüfte unter seiner Oberfläche liegen (Abweichung: nicht schon bei Stufe > 0, sonst würde man in knöcheltiefem Wasser schwimmen); Strömung 1 m/s waagerecht, in Quellen und fallendem Wasser keine. Kinderregel: Fließwasser zerstört und ersetzt nichts; Quellen setzen und Ufer abbauen bleibt Bauen mit Bau-Recht. Messung Entwicklungsrechner: Wasserrechnung 1,4–2,1 ms je Chunk (höchstens 5,6 ms), Startwelt unverändert, Belastung mit 24 Hügelquellen 14 220 statt 11 702 Dreiecke bei 25 Zeichenaufrufen; Rauchtest mit `?wasser=1` grün (45 Zeichenaufrufe, 29 892 Dreiecke wie ohne). **Offen:** Wasser-Eimer (#1841 hat Werkzeuge nur zum Abbauen; ein Eimer bräuchte Gegenstand, Schöpfen und Setzen – nicht ohne größeren Aufwand), Grenze bei Kaskaden über mehr als einen Chunk waagerecht (endet am Bereichsrand, auf allen Geräten gleich), keine neuen Quellen aus zwei Quellen (kein unendliches Wasser), Geräteprüfung (Handy, Quest) und VR-Messung, Rauchtest-Schritt „Kanal graben“.

---

### 3.G Lebewesen: Zähmen, Folgen, Reiten, freundliche Bewohner

**Titel:** „Welten: Tiere zähmen und Dorfbewohner mit Aufträgen“

**Ziel.** Tiere werden Freunde: füttern, streicheln, sie folgen einem und man kann auf manchen reiten. Freundliche Bewohner im Dorf tauschen und geben kleine Aufträge, die im Quest-Buch erscheinen.

**Tiere.**
- Bestand: `animalsOfChunk`, `stepAnimal`, `AnimalWorld` (höchstens 2 Tiere, lokal). Für Zähmen müssen Tiere **im Raum gleich** sein: Kennung ist schon deterministisch (`id` aus Seed und Chunk). Neu ein kleiner gemeinsamer Zustand je **gezähmtem** Tier (`{id, owner, follow: boolean, name?: Vorlage}`), nicht für wilde Tiere.
- Netz: Ereignis `tier` (`{type:'tier', id, action: 'fuettern'|'folgen'|'bleiben'|'reiten'|'absteigen', by}`), Host-Autorität; Server prüft nur Form und Rate. Die Lage eines folgenden Tieres rechnet der Besitzer und schickt sie mit seiner Pose (neues Feld im Posenpaket, zu prüfen in `packages/welt3d/src/net/protocol.ts`, Detailstufe wie Fernfiguren).
- Füttern mit passenden Funden (Laub, Pilz – Items aus `hud.ts`), nach 3 Mal zahm (feste Zahl, kein Zufall). Gezähmte Tiere: höchstens 3 je Spieler, bleiben auf Wunsch an einem Ort („bleib hier“), in der eigenen Welt gespeichert (Dokument v2, `tiere`).
- Weiden mit Zäunen (C): Tiere bleiben im eingezäunten Bereich.
- **Tag/Nacht:** nachts schlafen Tiere an ihrem Platz (`stepAnimal` prüft `skyAt(phase).night`), Hahn kräht am Morgen (Klang, H).
- Grenze `MAX_ANIMALS` steigt nur mit Messung: je Tier etwa 30 Zeichenaufrufe (laut `kloetzchenland.md`) → Instancing oder Klötzchen-Detailstufe nötig, bevor mehr als 4 gleichzeitig sichtbar sein dürfen (Budget 100).

**Reiten (Hytale-Stil).** Pferd fehlt unter `ANIMAL_KINDS`; Reiten auf Kuh/Ziege ist kindlich-lustig, ein Pony als neues Passtier nötig (Figur in `figur3d` nach Bauplan, zu prüfen). Reittier übernimmt die Steuerung: `stepVoxelMotion` mit eigener Bewegungskonfiguration (schneller, höherer Sprung, kein Hecht), Figur sitzt (Clip vorhanden? zu prüfen in `figur3d`). Posen-Flag „reitet“ im Posenpaket; Plausibilitätsgrenzen (`movementLimitsFor`) für Reittempo erweitern (`apps/web/test/serverzeit.test.ts` prüft die Untergrenze).

**Bewohner (NPCs).**
- Feste Figuren aus `figur3d` an festen Orten des Dorfes (Bäckerin am Stand, Förster im Wald), Daten in einer Tabelle (neu `src/bewohner.ts`), Verhalten einfach: stehen, winken, nachts ins Haus.
- **Tausch, keine Währung:** feste Tauschangebote „3 Holz gegen 1 Leuchtstein“ (Liste, kein Preisfeld in echter Währung, kein Zufall, kein Zeitangebot – HUD-Leitplanke 3).
- **Aufträge → Questsystem Q5:** ein Bewohner bietet eine Quest an („Bring mir 5 Sand“); die Quest ist eine eingebaute `QuestDef` mit `worldEvent`-Ziel (Muster aus D), der Bewohner zeigt sie nur an und meldet „angenommen“ über `onGameEvent` (z. B. `npc:baeckerin`). Belohnung im Quest-Buch nach `quests.md` (drei Figurenteile zur Wahl oder Funde im Beutel; Funde als neue Belohnungsart bräuchten eine Entscheidung in Q2 – zu prüfen).
- Sprechblasen nur mit festen Texten; vorgelesen über die vorhandene Vorleser-Infrastruktur (zu prüfen, welche).

**Tests.** `packages/worlds/kloetzchenland/test/tiere.test.ts` (Zähmen nach 3 Fütterungen, deterministisch auf zwei Geräten, Schlafen nachts, Zaun hält), neu `bewohner.test.ts` (Tausch ohne Zufall, Quest-Ereignis), `welt3d-net.test.ts` (Tier-Ereignis, Reit-Flag), `tests/quest-katalog.test.ts`, Rauchtest `?tiere=1`: füttern, folgen lassen, Zeichenaufrufe.

**Kinderregeln.** Tiere werden nie verletzt; kein Einsperren fremder Tiere; Namen für Tiere nur aus einer Namensliste.

**Abhängigkeiten.** C (Zäune), D (Ereignis-Muster), Q5 (#1657) und Quest-Thread; Reiten zusätzlich neues Passtier. **Aufwand:** L (Zähmen/Folgen M, Reiten M, Bewohner M). **Modell:** Sonnet; Netz für folgende Tiere mit Opus.

**Stand (18.12.2026, #1846, Zähmen und Bewohner umgesetzt, Reiten offen, hinter Schalter `?zaehmen=1` bzw. `brett-und-blatt:zaehmen` = `1` – schaltet die Tiere mit ein, nie im Dorf Brezelbach –, Review ausstehend):** **Zähmen** als reine Regel in `packages/worlds/kloetzchenland/src/zaehmen.ts`: Stand `TameState` (`fed` = angefangene Fütterungen, höchstens 32; `tamed` je Tier-Kennung aus `animalsOfChunk` mit `kind`, `owner`, `follow`, `name` als Index in die feste Liste `ANIMAL_NAMES` mit 16 Namen, `at`), `applyTierAction` (Füttern, Folgen, Bleiben, Name, zusätzlich **Freilassen**, damit die Grenze nicht festsitzt), `animalKindOfId` (Art aus Seed und Kennung, erfundene Kennungen gibt es nicht), feste Zahl `TAME_FEEDINGS` = 3 (füttert jemand anderes, beginnt die Zählung für ihn neu), `MAX_TAMED_PER_PLAYER` = 3, `MAX_TAMED_ROOM` = 48, Futter je Art (`foodOf`: Gras, Laub, Erde, Sand, Zweig – nur vorhandene Funde; mit Spielkreislauf kostet Füttern einen Fund, ohne Beutel nichts). Fremde gezähmte Tiere kann man nur streicheln. **Netz:** Ereignisse `tier` (Wunsch, Gast → Raumleitung gerichtet), `tiere` (neuer Stand, nur von der Raumleitung, an alle) und `tierlage` (Lage der eigenen folgenden Tiere, etwa 1 Hz, höchstens 3) in `net.ts`; **Folgen** rechnet jedes Gerät selbst zur Lage des Besitzers (eigene Figur bzw. Fernfigur), `tierlage` gleicht nur ab (`TamedHerd.correct`) – kein neues Feld im Posenpaket (`protocol.ts` bleibt unverändert). Server (`packages/online/src/room.ts`, `worldEventAllowed`, drei Zeilen): `tier`/`tierlage` nur mit richtigem Absender, `tiere` nur von der Raumleitung; den Stand hält der Server nicht, Nachzügler bekommen ihn mit dem Schnappschuss (`KloetzchenNetSnapshot.tiere`). **Speicher:** optionales Feld `tiere` im Dokument (`storage.ts`, Version bleibt 1; ältere Dokumente laden unverändert, Ungültiges fällt still heraus, alle Block-Funktionen tragen das Feld mit). **Verhalten** (`tiere.ts`): `stepAnimal(…, { night, follow, homeRadius })` – nachts (`skyAt(phase).night`, nur mit `?tag=1`) schlafen wilde und bleibende Tiere an ihrem Platz (Clip `schlafen`), folgende laufen mit (`FOLLOW_SPEED` 3,6, bleiben `FOLLOW_NEAR` = 2 Blöcke hinter dem Besitzer, ab `FOLLOW_TELEPORT` = 18 springen sie zu ihm), bleibende laufen höchstens `TAMED_STAY_RADIUS` = 4 um ihren Platz. **Weiden:** `surfaceFromGrid` (jetzt in `tiere.ts`) sperrt Spalten mit Zaun, geschlossenem Tor oder geschlossener Tür; ein offenes Tor ist ein Durchgang. **Zeichenaufrufe gemessen** (Passtiere aus `figur3d` ohne Umriss): 16 (Ente, Taube) bis 24 (Schwein, Eichhörnchen) je Tier, eine Person ohne Tier 22. Deshalb bleibt `MAX_ANIMALS` = 2 (wilde) und neu `MAX_VISIBLE_ANIMALS` = 4 für wilde und gezähmte zusammen (`planVisibleAnimals`: gezähmte zuerst, höchstens 96 Aufrufe); mehr erst mit Instancing. **Bedienung:** Steht ein Tier vor der Figur (`animalInFront`, 2,6 Blöcke, `src/leben.ts`), zeigt das Ereignisband eine Zeile mit Knöpfen (wild: Füttern, Streicheln; eigenes: Bleib hier/Folg mir, Anderer Name, Streicheln, Freilassen; fremdes: Streicheln), Meldungen ohne Drucksprache (`tierResultText`). **Bewohner** in `src/bewohner.ts` (Tabelle `BEWOHNER`): **Bäckerin Gans** vor dem Marktstand (4,5 | 9,5) und **Baumeister Biber** am Waldrand (24,5 | −2,5) – **Abweichung:** statt eines „Försters“ die Namen aus Brezelbach (`packages/brezelbach/src/residents.ts`), weil das Quest-Buch nur bekannte Auftraggeber zulässt; der Biber sammelt Holz für seine Brücke. Figuren aus `figur3d` (Person ohne Tier und Umriss, `ui/WorldBewohner.tsx`, nur bis 28 Blöcke Abstand), Verhalten `bewohnerVerhalten`: stehen, in 6 Blöcken Nähe hinschauen und winken (Clip `winken` über dem Stehen), nachts im Haus (nicht gezeichnet, nicht ansprechbar). Sprechblasen nur feste Texte (`lines`, reihum über „Reden“, als Zeile im Ereignisband). Feste Tauschangebote nur Funde gegen Funde (`tausche`, kein Preisfeld, kein Zufall, keine Zeitangebote): Gans 4 Sand → 2 Glas, 2 Erde + 1 Pflaster → 2 Backstein; Biber 4 Laub → 2 Zweige, 1 Holz → 4 Planken. **Aufträge** als eingebaute Quests in `apps/web/src/lib/questCatalog.ts`: „Sand für die Backstube“ (`welt:kloetzchenland:baeckerin`, Ziel `npc:gans:sand`) und „Holz für die Brücke“ (`welt:kloetzchenland:biber`, Ziel `npc:biber:holz`); „Reden“ meldet `npc:<id>`, „5 … abgeben“ nimmt die Funde und meldet `npc:<id>:<auftrag>` über `onGameEvent`. Tauschen und Abgeben brauchen den Beutel (`?kreislauf=1`). Tests: `packages/worlds/kloetzchenland/test/tiere.test.ts` (Schlafen, Folgen, Bleiben, Zaun hält, Sichtbarkeit und Budget, Zähmen nach 3 Fütterungen, deterministisch, fremde Tiere, Grenze 3, Namen, Drucktexte, Herde, Dokument, Netz-Ereignisse, Schnappschuss, Server-Prüfung), neu `test/bewohner.test.ts`, `tests/quest-katalog.test.ts` (27 Quests, Ereignisnamen passen zu den Bewohnern). **Offen:** **Reiten** nicht gebaut – kein Pony unter den Passtieren, und `figur3d` hat keinen Clip `reiten`/`sitzen` (nur die Anker in `player-figure-mount.ts`), die Passtiere sind etwa 0,8 Blöcke hoch; braucht Entscheidung 9 und einen neuen Clip bzw. ein Passtier. **Belohnung der Bewohner-Quests fehlt:** von den schlichten Figurenteilen sind bloß `haare:stoppel` und `haare:seitlich` unvergeben (die Katalogprüfung verlangt drei verschiedene, sonst nie vergebene je Quest) – Entscheidung zu Punkt 10. Vorlesen der Sprechblasen (Vorleser) nicht angeschlossen; Hahn kräht am Morgen (Klang, 3.H) offen; der Raumstand der Tiere liegt nur bei der Raumleitung (ohne Raumleitung im Welt-Raum kein Zähmen über das Netz, der Server hält ihn nicht); lehnt die Raumleitung eine Fütterung ab, die der Gast vorhergesagt hat (sehr selten, gleichzeitiges Füttern), ist der eine Fund weg; Rauchtest im Browser mit Füttern und Geräteprüfung.

---

### 3.F Biome und Strukturen

**Titel:** „Welten: Landschaften und Fundorte im Klötzchenland“

**Ziel.** Die große Welt wird abwechslungsreich: Wald, Wüste, Schneeland, Sumpf, dazu Ruinen, Brunnen und Höhlenfunde zum Entdecken. Alles bleibt pro Seed gleich.

**Generator (`chunks.ts`, ggf. Auslagerung in neues `packages/welt3d/src/voxel/biome.ts`).**
- `biomeAt(wx, wz, seedHash)` aus zwei niederfrequenten Rauschfeldern (Wärme, Feuchte) → `wiese` (heute), `wald` (dichter Bäume, `generators.ts`-Stil `tanne`/`laube`), `wueste` (Sand, Lehm, wenige Kakteen als neuer Block), `schnee` (Schnee, Eis auf Seen, Tannen), `sumpf` (Moos, flache Tümpel, Glühpilze aus A). Ränder mit Mischzone, damit keine harten Kanten.
- `terrainColumnHeight` bekommt Biom-Faktoren (Wüste flach, Schnee hügelig). **Startlichtung und Dorf bleiben Wiese** (Biom erst ab Abstand > 48 Blöcke vom Ursprung), damit die vorhandene kleine Welt und Dorf-Sites (`VOXEL_HOUSE_SITES` usw.) unverändert sind.
- **Abwärtskompatibilität:** Gespeicherte Welten bestehen aus Seed + Deltas. Ändert sich der Generator, ändert sich das Gelände unter alten Deltas. Deshalb **Generator-Version** im Dokument (`gen: 1|2`, neu) und im Raum (`worldState.gen`); alte Welten erzeugen mit `gen: 1` weiter (Code bleibt), neue mit `gen: 2`. Gleiche Regel wie „Spielplatz nur in neu erzeugten Weltteilen“.
- Höhe: Schnee-Berge brauchen mehr als 32 Blöcke. Option `VOXEL_MAX_CY = 2` (48 Blöcke, Server erlaubt bis `cy` 3) – kostet 50 % mehr Chunks; nur mit Messung (`welt3d-voxel-streaming.test.ts`, Rauchtest).

**Strukturen.** Deterministisch je Region (z. B. 4 × 4 Chunks) aus Seed: **Ruine** (Pflaster, Moos), **Brunnen** (`propBlockAt('well')` vorhanden), **Höhlenfund** (Kiste aus C mit **festem** Inhalt je Ort, für jeden Spieler gleich, einmal je Spieler entnehmbar – Merkliste lokal; kein Zufall, keine Seltenheit), **Aussichtsturm** mit Leiter. Bausteine als `Vorlage` (gleiches Format wie Stempel), damit Strukturen und Vorlagen-Katalog sich teilen. Platzierung prüft Gelände (wie `houseFloorY`).

**Abstimmung mit der Dorf-Lobby (#1835).**
- **Überschneidung:** Das Dorf-Konzept baut eine **eigene Welt** `packages/worlds/dorf` mit **handgebauter Karte als Voxel-Vorlage** (Marktplatz, Mauer, Tore, Ländereien), nutzt Tageszeit, Emotes, Welt-Räume bis 64 und ersetzt `DORF_TISCHE` (heute 3 Spiele in `src/dorfTische.ts`) durch eine Zuordnung nach Rubrik. Strukturen-Vorlagen, Licht (Fackeln nachts an der Mauer), Formblöcke (Mauerzinnen, Treppen, Türen), Tiere auf den Weiden und Bewohner (Marktrufer) sind dieselben Bausteine.
- **Vorschlag Zuständigkeit:** `packages/welt3d/src/voxel/*` (Engine: Formen, Licht, Wasser, Biome, Vorlagen-Format, Strukturplatzierung) gehört **diesem Plan**; die Dorf-Karte, Tische, Portale, Instanzen und Marktplatz-Leben gehören **#1835**. Das Dorf nutzt Engine-Bausteine nur über `@brett-und-blatt/welt3d/light` und legt keine eigenen Blöcke an der Engine vorbei an; neue Blöcke für das Dorf (Fackel, Banner, Zinne) werden **hier** angehängt (eine Kennungsliste). Die Klötzchenland-Dorfmitte (`VOXEL_HOUSE_SITES`, `VOXEL_TABLE_SITES`) bleibt, bis #1835 entscheidet, ob Klötzchenland eine Portal-Rückkehr ins Dorf bekommt.
- **Reihenfolge:** D0/D1 laufen jetzt und brauchen nichts von hier. D2 (Tische) betrifft `DORF_TISCHE` – Änderung nur dort. Für D4/D5 (Marktstände, Grundstücke) sind C (Kisten, Formen), E (Bau-Rechte, Bauzonen) und I (Grundstück speichern) Voraussetzungen; das gehört in die Issues beider Vorhaben als gegenseitiger Verweis.

**Tests.** `packages/welt3d/test/welt3d-voxel-generators.test.ts` (Biom deterministisch, Startbereich unverändert mit `gen: 1` und `gen: 2`, keine harten Kanten), neu `welt3d-voxel-strukturen.test.ts` (Struktur je Region gleich, Höhlenfund fest), `packages/worlds/kloetzchenland/test/kloetzchenland.test.ts` (v1-Welt erzeugt Gelände wie vorher – Schnappschuss eines Chunks als Prüfsumme), Rauchtest `?gross=1` mit Weg durch alle Biome.

**Leistung.** Chunk-Erzeugung im Streaming darf nicht langsamer als 1,5 × heute werden (Messung in `welt3d-voxel-streaming.test.ts`).

**Kinderregeln.** Keine dunklen Gruselorte (Ruinen freundlich, Höhlen mit Mindestlicht aus A).

**Abhängigkeiten.** A (Glühpilze, Höhlenlicht), C (Kisten für Funde), Absprache mit #1835. **Aufwand:** L. **Modell:** Sonnet für Biome und Strukturen, Opus für Generator-Versionierung.

**Stand (18.12.2026, #1847, Biome, Strukturen und Generator-Version umgesetzt, neue Welten hinter Schalter `?landschaften=1` bzw. `brett-und-blatt:landschaften` = `1`, Review ausstehend):** **Biome** in der neuen reinen Datei `packages/welt3d/src/voxel/biome.ts`: `climateAt` (Wärme und Feuchte aus zwei niederfrequenten Rauschfeldern, Maßstab etwa 150 Blöcke, auf einem 16er-Gitter gerechnet und gleitend verbunden), `biomeMixAt` (Anteile von `wiese`, `wald`, `wueste`, `schnee`, `sumpf`, Summe 1, weiche Schwellen statt Linien), `biomeAt` (vorherrschendes Biom), `surfaceBiome` (in Mischzonen streut die Oberfläche nach den Anteilen, Sand, Moos und Schnee fransen ineinander), `terrainColumnHeightGen2` (Wüste flach mit Dünen, Schneeland hügelig bis 26, Sumpf um den Wasserspiegel mit Tümpeln, Wald etwas höher; Grundhöhe aus dem neuen `terrainBaseHeight` in `chunks.ts`, das `terrainColumnHeight` unverändert weiter nutzt). Bis `BIOME_START_RADIUS` = 48 Blöcke vom Ursprung ist alles Wiese wie in Version 1, auf weiteren 40 Blöcken wächst das Biom heraus. **Generator** (`chunks.ts`): `generateVoxelChunk(…, { gen: 2 })` und `VoxelWorldGrid(…, { gen })` (`grid.gen`), Version 1 läuft im alten Code unverändert. Version 2: Sand über Lehm in der Wüste, Schnee und zugefrorene Seen (Eis) im Schneeland, Moos, Tümpel und vereinzelte Glühpilze im Sumpf, Tannen im Schneeland und gemischt im Wald (Wald 86 % der Baumplätze statt 44 %), Kakteen in der Wüste. Neu angehängt: **Kaktus** (Kennung 55 `BLOCK_KAKTUS`, vorhandene Kachel „moos“ grün getönt, keine neuen Bilder; Fundstück `kaktus`, Härte 0,4, ohne Werkzeug, setzbar). **Strukturen** in der neuen reinen Datei `packages/welt3d/src/voxel/strukturen.ts`: je Region aus 4 × 4 Chunks höchstens eine, fest aus Seed und Region (`strukturInRegion`, zwischengespeichert), Art nach Biom (`ARTEN_JE_BIOM`), Vierteldrehung aus dem Hash, nie im Startbereich, nie über den Regionsrand; die Platzierung prüft das Gelände (Neigung höchstens 3 im Grundriss, trockener Boden über dem Wasserspiegel, Platz nach oben und unten) und füllt bzw. räumt den Grundriss wie `houseFloorY`. Bauwerke als `Vorlage` im Stempel-Format (`strukturVorlagen`, Kategorie „Fundorte“): **Alte Mauern** (Ruine 9 × 9 aus Pflaster und Moos mit Laterne und Bänken), **Alter Brunnen** (`propBlockAt('well')` auf einem Platz mit zwei Laternen), **Höhlenfund** (Eingang mit Laterne, Leiter 6 Blöcke hinab in eine helle Kammer mit Leuchtstein, Glühpilzen und einer Kiste) und **Aussichtsturm** (5 × 5, Leiter innen bis zur Plattform mit Zaun und Laternen). Bäume, Kakteen und Glühpilze weichen den Bauwerken aus (`strukturBedeckt`). In der Welt ±512 gemessen: rund 110–120 Bauwerke je Seed, alle vier Arten. **Höhlenfund** (`packages/worlds/kloetzchenland/src/landschaften.ts`): fester Inhalt je Biom (`FUND_INHALT`, z. B. Wiese 4 Glas und 2 Leuchtstein, Wüste 3 Kakteen und 4 Glas; kein Zufall, keine Seltenheit), beim ersten Öffnen der Kiste kommt er in den eigenen Beutel („Du findest: …“), danach ist es eine gewöhnliche leere Kiste; jeder Spieler einmal, die Merkliste liegt nur auf dem Gerät (`brett-und-blatt:welt:kloetzchenland:funde`, höchstens 512 Orte); Anschluss in `ui/WorldStage.tsx` (`kistenAccess.open`). **Generator-Version im Dokument und im Raum:** optionales Feld `gen: 2` im Dokument (`storage.ts`, `genOfDoc`, `genField`; fehlt = 1, alte Welten bleiben zeichengleich), im Schnappschuss (`KloetzchenNetSnapshot.gen`) und im Ereignis `reset` (`resetEventOf`, dann mit `v: 3`); `KLOETZCHEN_BLOCK_FORMAT` = 3 (Kaktus und `gen`), damit ältere Stände „Bitte neu laden“ zeigen statt still abzuweichen. Server (`packages/online/src/room.ts`, drei Stellen): der Raum merkt sich `gen` aus dem letzten `reset` (`worldState.gen`, überlebt Schlafenlegen) und schickt es Nachzüglern ohne anwesende Raumleitung mit; die Chunk-Abbilder aus #1844 bleiben unverändert gültig (sie speichern nur Änderungen). Eine frische Welt (lokal ohne Stand, im Raum, nach „Zurücksetzen“) wird nur mit Schalter Version 2; eine Welt behält ihre Version sonst immer, auch beim Zurücksetzen; nie auf einer festen Karte (Dorf). **Leistung:** Chunk-Erzeugung Version 2 gegenüber Version 1 im Median 1,40–1,46 × (7 × 7 Chunk-Türme fern vom Start, `welt3d-voxel-streaming.test.ts`, streng mit `WELT_MESSUNG=1`), erreicht durch Spalten- und Baum-Zwischenspeicher je Chunk-Turm, Klima auf dem 16er-Gitter und ein Vorab-Ausschluss beim 3D-Rauschen für Höhlen und Erz (gleiche Ergebnisse); ohne diese Maßnahmen waren es 2,0 ×. **Höhe:** `VOXEL_MAX_CY` bleibt 1 (32 Blöcke) – Version 2 begrenzt das Gelände auf 26, Tannen passen darüber; 48 Blöcke kosten 50 % mehr Chunks im Streaming (7 × 7 × 3 statt 7 × 7 × 2) und ändern Grenzen in Netz, Speicher und kleiner Welt, das trägt die Messung (schon jetzt 1,4 × beim Erzeugen) nicht. Tests: `packages/welt3d/test/welt3d-voxel-generators.test.ts` (Biome fest je Seed, alle fünf Biome, Anteile ergeben 1, Startbereich mit Version 1 und 2 gleich, Sprünge höchstens 3 Blöcke, Mischzonen, Boden je Biom, Kakteen nur in der Wüste), neu `welt3d-voxel-strukturen.test.ts` (Vorlagen-Format, fest je Region, alle Arten, nie im Startbereich, Geländeprüfung, Kiste, Leuchtstein und Leitern in der Welt der Version 2, nicht in Version 1), `packages/worlds/kloetzchenland/test/kloetzchenland.test.ts` (Prüfsumme der Chunks einer Welt der Version 1 wie vor #1847, altes Dokument zeichengleich, `gen` durch Speichern, Zurücksetzen und Schnappschuss, Schalter, Höhlenfund fest und nur in Version 2, Merkliste, Kaktus), `packages/online/test/welt-chunks.test.ts` (Raum hält `gen`), `bewegung.test.ts` (Kaktus hinten an der Bauliste); Rauchtest `node scripts/welt-rauchtest.mjs kloetzchenland` grün ohne und mit `WELT_QUERY='?landschaften=1'` (Desktop 45 Zeichenaufrufe, etwa 30 000 Dreiecke, mit Schalter +2 % durch Biomränder am Rand der Sicht). **Abweichungen:** Der Schalter heißt `?landschaften=1` statt `?gross=1`, weil die große Welt (`gross`) schon Standard ist; Kerzen und eigene Atlas-Kacheln gibt es nicht (Kaktus getöntes Moos); die Höhlen bekommen kein zusätzliches Mindestlicht aus der Erzeugung, die Kammer des Höhlenfunds hat Leuchtstein und Glühpilze (mit `?licht=1` sichtbar). **Offen:** **Generator-Version im Raum ohne Zurücksetzen:** der Server kennt `gen` erst, wenn die Raumleitung einmal zurücksetzt; bis dahin bekommt ein Nachzügler bei abwesender Raumleitung kein `gen` und erzeugt mit seinem eigenen Schalter (mit anwesender Raumleitung kommt `gen` mit dem Schnappschuss) – Vorschlag: die Raumleitung schickt beim Öffnen eines Welt-Raums ein `reset` bzw. ein eigenes kleines Ereignis `welt` mit Seed und Version; eigene Kachel für den Kaktus (Bedarf: eine Kachel „kaktus“, Seiten und Oberseite; der Atlas hat 3 freie Plätze); Höhe 48 (siehe oben, eigene Messung mit Rauchtest auf Handy und Quest); Bauwerke im Stempel-Katalog (`VORLAGEN`) anbieten (Höhlenfund nur oberirdisch sinnvoll); Wege zwischen Fundorten, Wegweiser; Quest „Finde Erz unter Tage“ an Höhlenfunde knüpfen; Geräteprüfung (Handy, Quest) mit Weg durch alle Biome, Freigabe durch Cornelius, danach Standard für neue Welten.

---

### 3.H Umwelt: Wetter, Partikel, Klänge, Jahreszeiten

**Titel:** „Welten: Wetter und Klänge im Klötzchenland“

**Ziel.** Regen, Schnee und Vogelgezwitscher machen die Welt lebendig. Alles bleibt ruhig, abschaltbar und leicht für Handy und Quest.

**Wetter.**
- Wetter folgt wie die Tageszeit der Raumleitung: deterministisch aus Seed und Tageszähler (`wetterAt(seed, tag)` neu in `src/wetter.ts`, rein), Host schickt nur Versatz wie `DaySync`; solo aus der Uhr. Zustände: klar, bewölkt, Regen, Schnee (Schnee nur im Schnee-Biom aus F, sonst Regen).
- Darstellung: eine Partikelwolke **um die Kamera** (ein `Points`- oder Instanced-Zeichenaufruf, höchstens 1 500 Teilchen Handy, 3 000 Desktop, 800 Quest), Teilchen enden an der Oberfläche über eine Höhenkarte je Spalte (keine Kollision je Teilchen). Nebel/Licht über die vorhandenen Uniforms (`uDaylight`, Nebelfarbe).
- Kein Gewitter, kein Blitz (Kinder, Lichtempfindlichkeit); `prefers-reduced-motion` reduziert Teilchen auf Andeutung.
- Folgen für die Welt (optional, später): Regen füllt nichts, Schnee bleibt nicht liegen – keine Weltänderung durch Wetter (keine Deltas).

**Partikel.** Kleine Effekte beim Abbauen (Brösel in Blockfarbe, 8 Teilchen), beim Setzen, Wasser-Spritzer, Laub fällt aus Bäumen. Ein gemeinsamer Teilchenpuffer (ein Zeichenaufruf).

**Räumliche Klänge (nur Bedarfsliste, nichts erzeugen).** Der Klangkatalog liegt im **privaten** Repo `brett-und-blatt-klaenge`; neue Klänge nur nach Auswahl durch Cornelius. Bedarf (Katalognamen-Vorschlag mit Bindestrichen):
- Schritte auf Gras, Stein, Holz, Sand, Schnee (`schritt-gras` …), Abbauen je Materialgruppe (`abbauen-stein`, `abbauen-holz`, `abbauen-erde`), Setzen (`block-setzen`), Basteln fertig (`basteln-fertig`), Tür auf/zu, Kiste auf/zu.
- Wasser: Bach, Wasserfall, Platschen.
- Umgebung je Biom/Zeit: Vögel am Tag, Grillen nachts, Wind im Schnee, Frösche im Sumpf, Regen leise.
- Tiere: Hahn, Schaf, Kuh, Ente, Ziege (Tierklänge liegen teils schon unter `tiere/` im Klang-Repo – zu prüfen).
- Technik: Abspielen über `SoundPlayer`; räumlich über Web Audio `PannerNode` (neu, zu prüfen, ob `apps/web/src/lib/sound.ts` das hergibt), höchstens 8 gleichzeitige Quellen, Umgebungsklang als Schleife mit Überblendung.

**Jahreszeiten (optional).** Aus dem Kalender (Winter: Schnee auf Gras als Tönung, keine Blockänderung; Herbst: Laubfarbe), Schalter aus, nie Saisonmusik in Playlists (Musikregel).

**Tests.** Neu `packages/worlds/kloetzchenland/test/wetter.test.ts` (deterministisch, Host-Versatz, kein Schnee außerhalb Schnee-Biom), `tageszeitNetz.test.ts` erweitern, Rauchtest `?wetter=1` mit `PERF_BUDGET` und `node scripts/welt-vr-messung.mjs kloetzchenland`.

**Leistung.** Höchstens +2 Zeichenaufrufe (Wetter, Teilchen), +3 000 Dreiecke.

**Kinderregeln.** Alles abschaltbar (Welt-Einstellungen), keine Schreckmomente, keine lauten Geräusche.

**Abhängigkeiten.** F (Biome für Schnee), G (Tierlaute), A (Nacht/Lichtstimmung) – jeweils weich. Klänge erst nach Cornelius' Auswahl. **Aufwand:** M. **Modell:** Sonnet (Bedarfsliste Haiku).

---

### 3.I Persistenz über den Raum hinaus

**Titel:** „Welten: Größere Welten speichern (Raum-Speicher und Welt-Plätze)“

Zweigeteilt, weil I1 keine neue Datenart braucht, I2 aber den Schalter `welten-speichern`.

#### I1 – Raum-Speicher in Chunk-Form, Grenze anheben

**Ziel.** Eine gemeinsam gebaute Welt verliert keine frühen Bauten mehr, solange der Raum besteht. Die 2048-Grenze fällt für Welt-Räume weg.

- Statt einer Liste aus 2048 Deltas im Raum-Schnappschuss speichert der Raum **je geändertem Chunk** ein kompaktes Abbild der Änderungen (`chunk:<cx>,<cy>,<cz>` im Durable-Object-Speicher, Inhalt: Lauflängen über 4096 Zellen mit „unverändert“ als Lücke, dazu `meta`), getrennt vom Raum-Schnappschuss. Neu in `packages/online/src/room.ts` (Logik ohne Anbieterbindung, Speicher über `deps`) und `apps/server/src/index.ts` (Durable Object). Größenordnung: ein voll umgebauter Chunk ≈ 8 KB, Obergrenze je Raum z. B. 512 geänderte Chunks (≈ 4 MB, zu prüfen gegen die Grenzen des Durable-Object-Speichers; Werte über 128 KiB je Schlüssel vermeiden).
- Nachzügler bekommen Chunks **nach Nähe** und bei Bedarf (`ensureChunk` fragt beim Server an, Ereignis `chunk?`/`chunk`), nicht alles auf einmal: Stapel ≤ 8 000 Zeichen.
- Lokal (`storage.ts`): `MAX_KLOETZCHEN_CHARS = 24 000` reicht nicht; lokale Welt nach IndexedDB (neu, ein Eintrag je Chunk) oder Zusammenfassen älterer Deltas zu Chunk-Abbildern; Entscheidung siehe Fragen. Bis dahin: Hinweis aus 3.N statt stillem Verlust.
- Ablauf: Räume vergessen ihren Stand, wenn sie ablaufen (heutiges Verhalten der Räume, zu prüfen welche Frist) – I1 ändert daran nichts, deshalb kein neuer Schalter. **Zu prüfen mit Cornelius:** ob ein länger liegender Raumstand schon „serverseitig speichern“ im Sinne von `welten-speichern` ist.

**Stand (18.12.2026, #1844, I1 umgesetzt, Review ausstehend):** Neue reine Datei `packages/online/src/worldChunks.ts`: Chunk-Abbild als Lauflängen `[anzahl, wert, …]` über 4096 Zellen (`wert = -1` unverändert, sonst `block | meta << 8`; Luft bleibt eine echte Änderung), `WorldChunkStore` (je Chunk eine Zuordnung Zelle → Wert, `apply`, `clear`, `load`, `takeWrites`, `reply`, `nearestDeltas`), Grenze `WORLD_CHUNKS_MAX` = 512 geänderte Chunks; eine Änderung in einem 513. Chunk wird weiter an die Anwesenden verteilt, aber nicht gehalten, und der Bauende bekommt einmal ruhig `welt-voll` (Stufe `voll`, bei 90 % einmal `fast-voll`). Ein bunt umgebauter Chunk ist als JSON höchstens ≈ 32 KB (unter 128 KiB je Schlüssel); gemessen: ein einfarbig gebauter Chunk unter 150 Zeichen. `room.ts` hält den Weltstand nur noch so (`worldChunks` statt `worldDeltas`, Änderungen in eigenen Methoden `answerWorldChunks`, `restoreWorldState`, `restoreWorldChunks`, `takeWorldChunkWrites`). Ohne eigenen Speicher stehen die Abbilder im Schnappschuss (`worldState.chunks`); mit `RoomDeps.worldChunksApart` schreibt der Adapter sie getrennt: `apps/server/src/index.ts` legt sie vor dem Raum-Schnappschuss unter `chunk:<cx>,<cy>,<cz>` ab (je Aufruf höchstens 128 Schlüssel) und liest sie beim Aufwachen zurück (sie gehen einer alten Delta-Liste vor). **Migration:** ein alter Schnappschuss mit `worldState.deltas` lädt, wird beim ersten Laden zu Abbildern (auch über 512 Chunks hinaus, nichts entfällt) und beim nächsten Speichern ohne `deltas` geschrieben; Kisten (`worldState.kisten`) bleiben. **Nachzügler:** Anfrage `chunk?` (höchstens 32 Chunks, 8 je Sekunde, Spitze 16) beantwortet der Raum selbst, auch wenn die Raumleitung da ist, mit `chunk` (Liste von Stücken `{c, r, a?}`, ein großer Chunk wird in Stücke geteilt, je Nachricht unter 8 000 Zeichen), die nächsten zur letzten Lage des Fragenden zuerst; Antworten und Hinweise tragen die eigene Kennung als Absender (wie das Zurücksetzen aus #1764) und laufen am Transport vorbei; `chunk` und `welt-voll` von Clients verwirft der Server. Fehlt die Raumleitung, schickt der Raum wie bisher Startwert, Rechte, Kisten und für ältere Clients die nächsten 2048 Änderungen als alte Stapel `deltas`. Rückschalter `WELT_STAND=0`: nichts wird gehalten, `chunk?` bleibt unbeantwortet (Verhalten wie vor #1672). Client: `packages/worlds/kloetzchenland/src/chunkNet.ts` (`ChunkFetcher` merkt sich Angefragtes, bündelt alle 200 ms, lässt eigene neuere Änderungen gegen verspätete Antworten stehen; `parseServerChunkMessage`), in `ui/WorldStage.tsx` nur im Welt-Raum: geladene Chunks und jeder neu gestreamte Chunk werden angefragt, nach Neustart der Welt und nach einem Schnappschuss neu. Ein Schnappschuss der Raumleitung, der nicht in eine Nachricht passt, geht ohne Blöcke hinaus (`blocksOmitted`, Startwert, Rechte, Kisten kommen an; früher kam nichts an), der Empfänger behält seine Blöcke. **Lokal** (`storage.ts`): das Dokument hält im Speicher alle Änderungen (keine 2048-Grenze mehr, `appendDeltasToDoc` für Stapel in einem Durchgang); gespeichert werden die jüngsten als Liste (höchstens 2048 und 24 000 Zeichen), ältere zusammengefasst als Chunk-Abbilder (`chunks`, dann `v: 3`; v1/v2 laden unverändert). Der 90-%-Hinweis aus #1840 zählt jetzt geänderte Chunks (90 % von 512) und lautet „Diese Welt ist fast voll. Baue am besten dort weiter, wo du schon gebaut hast.“; passt die Welt nicht mehr in den Speicher des Geräts, erscheint einmal „Diese Welt passt nicht mehr ganz in den Speicher dieses Geräts.“ (`saveStoredKloetzchenDoc` meldet `false`). Tests: `packages/online/test/welt-chunks.test.ts` (Abbild hin und zurück, 6er-Tupel, Teilen, Grenze und Hinweis, Nachzügler nach Nähe, Migration, eigener Speicher, Neustart), `room.test.ts`, `welt-plausibilitaet.test.ts`, `packages/worlds/kloetzchenland/test/weltstand.test.ts` (über 2048 hinaus nichts verloren, Zusammenfassen, Schnappschuss ohne Blöcke, Anfragen); `node apps/server/scripts/smoke.mjs` prüft einen Welt-Raum mit Chunk-Anfrage; von Hand gegen Wrangler: 2 689 Änderungen überstehen einen Neustart des Servers. **Offen:** lokale Welt in IndexedDB (ein Eintrag je Chunk) statt localStorage – heute begrenzt nur der Speicher des Browsers, ein Gerät ohne Platz zeigt den Hinweis; das Zusammenfassen läuft bei jedem Speichern (bei sehr großen Welten spürbar, zu messen); ältere Clients (zwischengespeicherte PWA) sehen ohne Raumleitung nur die nächsten 2048 Änderungen; ein Gerät mit `v: 3`-Welt, das auf einen alten Stand zurückfällt, liest nur die jüngsten Änderungen; Rauchtest im Browser und Geräteprüfung; Frage an Cornelius zur Raumfrist (oben).

#### I2 – Eigene Welt-Plätze (hinter `welten-speichern`)

**Ziel.** Kinder, Familien und Klassen haben Welt-Plätze, die geräteübergreifend bleiben und in die man später zurückkehrt.

- Plätze je Pass (z. B. 3) bzw. je Klasse (Klassenwelt, Grundstücke aus Dorf D5); gespeichert wie I1 (Chunk-Abbilder) unter einer Welt-Kennung, Zugang nur mit Pass bzw. Klassenmitgliedschaft (vorhandene Klassen-Mechanik in `ClassRoom`, `apps/server/src/index.ts`).
- Server prüft `featureOn('welten-speichern')`, Oberfläche `useFeature('welten-speichern')` (vorhanden in `ConsoleWorld.tsx` als `canSaveToServer`). Ohne Schalter bleibt alles lokal.
- Datenschutz: gespeichert werden Blöcke, Kisteninhalt, gezähmte Tiere, Generator-Version – **keine** Namen, keine Chat-Texte, kein Verlauf, wer was gebaut hat (außer flüchtig für „Rückgängig“). Löschen jederzeit („Welt löschen“), Klasse auflösen löscht Klassenwelten. Datenschutztext in `LegalTexts.tsx` und Eintrag in `docs/betreiber.md` (wie bei `speedrun-liste`).
- Teilen von Vorlagen (E) zwischen Geräten ebenfalls hier.

**Tests.** `packages/online/test/` neu `welt-chunks.test.ts` (Chunk-Abbild hin und zurück, Grenze, Nachzügler nach Nähe, 6er-Tupel), `weltstand.test.ts` (keine frühen Bauten verloren über 2048 hinaus), Schalter-Test wie `speedrun.test.ts` (aus = nichts gespeichert), `apps/web/test/welten-route.test.ts`; live gegen Wrangler mit `node apps/server/scripts/smoke.mjs` und `scripts/welt-last-64.mjs`.

**Leistung.** Speichern höchstens alle 5 s (wie `WORLD_STATE_SAVE_MS`), nur geänderte Chunks.

**Kinderregeln.** Keine öffentliche Galerie fremder Welten ohne Freigabe; Klassenwelt nur für Mitglieder.

**Abhängigkeiten.** 3.N (Format). I2 zusätzlich Cornelius' Wort zum Schalter. **Aufwand:** I1 M–L, I2 L. **Modell:** Opus (Server-Speicher, Format, Datenschutz), Umsetzung der Oberfläche Sonnet.

---

## 4. Empfohlene Reihenfolge

1. **N – Fundament** (Format, Server-Grenze 64 → 256, Stapel `bau`, Vorlagen-Rate). Klein, unsichtbar, aber jede spätere Etappe stößt sonst an eine stumme Wand; behebt nebenbei die vermutlich lückenhaften Vorlagen im Raum.
2. **D – Werkzeuge** und **A – Licht** parallel. D ist klein und sofort spürbar („meine erste Spitzhacke“), verzahnt Quests; A ist der größte sichtbare Sprung (Laternen nachts, Höhlen) und schafft die Ableitungs-Struktur (Worker, Nachbarchunks), die B wiederverwendet.
3. **C – Blockformen und Kisten.** Hoher Wert für Kinder (richtige Häuser, Türen, Aufbewahren), braucht N; Grundlage für Weiden (G), Funde (F), Marktstände des Dorfes (D4).
4. **I1 – Raum-Speicher in Chunk-Form.** Muss vor E stehen, weil Bauwerkzeuge die 2048-Grenze in Minuten sprengen.
5. **E – Bauwerkzeuge.** Großer Spaß für Gruppen, aber Missbrauchsrisiko; erst mit Rechten, Rate und I1.
6. **G – Lebewesen.** Sehr sichtbar und kindgerecht; braucht Zäune (C), Ereignis-Muster (D), Quest-Anschluss.
7. **F – Biome und Strukturen.** Lohnt erst, wenn Licht, Kisten und Tiere die neuen Landschaften füllen; Generator-Versionierung ist ein Risiko, daher nicht zu früh. Abstimmung mit #1835.
8. **B – Wasserfluss.** Technisch das riskanteste (Determinismus, Leistung), Nutzen schön, aber nicht nötig für den Kern.
9. **H – Umwelt.** Politur; Klänge hängen an Cornelius' Auswahl im Klang-Repo und können jederzeit dazwischen.
10. **I2 – Welt-Plätze.** Sobald Cornelius über `welten-speichern` entscheidet; technisch nach I1 jederzeit.

Begründung kurz: Abhängigkeiten zuerst (N, I1 vor E), dann das, was Kinder am meisten sieht und fühlt (D, A, C, G), Risiko zuletzt (F-Versionierung, B), Datenschutzfragen entkoppelt (I2).

## 5. Übersicht

| Etappe | Titel | Aufwand | Modell | Abhängig von |
|---|---|---|---|---|
| N | Welten: Blockformat und Bau-Stapel für den Ausbau | M | Sonnet (Netz mit Opus gegenlesen) | – |
| A | Welten: Licht im Klötzchenland | L | Opus (Licht, Mesher), Sonnet (Blöcke) | N (ab Kennung 64 Pflicht) |
| D | Welten: Werkzeuge und Werkbank | M | Sonnet (Daten Haiku) | – (schöner nach A, C); Quest-Muster |
| C | Welten: Blockformen und Kisten | L | Opus (Mesher, Physik), Sonnet (Kisten) | N |
| I1 | Welten: Raum-Speicher in Chunk-Form | M–L | Opus | N |
| E | Welten: Bauwerkzeuge | L | Sonnet, Opus prüft | N, I1, (C) |
| G | Welten: Tiere zähmen und Dorfbewohner | L | Sonnet, Opus fürs Netz | C, D, Q5 #1657 |
| F | Welten: Landschaften und Fundorte | L | Sonnet, Opus (Versionierung) | A, C, Absprache #1835 |
| B | Welten: Fließendes Wasser | L | Opus | A (empfohlen), D (Eimer) |
| H | Welten: Wetter und Klänge | M | Sonnet (Bedarfsliste Haiku) | F, G, A weich; Klangauswahl |
| I2 | Welten: Eigene Welt-Plätze | L | Opus, Oberfläche Sonnet | I1, Schalter `welten-speichern` |

**Kennungs-Budget (Vorschlag):** heute 0–38. A +3 (39–41), C +13 (42–54), D +1 Werkbank (55), F +3 (Kaktus, Fackel/Banner für das Dorf, Zinne) – damit bleibt alles unter 64 bis einschließlich F; N hebt die Server-Grenze trotzdem vorher auf 256 an. Atlas braucht ab A neue Zeilen.

## 6. Offene Entscheidungen für Cornelius

1. **Haltbarkeit von Werkzeugen:** *entschieden (18.12.)*: Abnutzung mit verlustfreier Reparatur.
2. **Wasser:** *entschieden (18.12.)*: berechnetes Gleichgewicht ohne Netzverkehr.
3. **Helligkeit:** Wie dunkel darf es nachts und in Höhlen werden (Vorschlag Untergrenze 0,22, Schalter „Nacht heller“)?
4. **Behälter-Name:** *entschieden (18.12.)*: „Kiste“ statt „Truhe“ (umgesetzt in 3.C, #1843).
5. **Bau-Rechte:** drei Stufen (schauen, bauen, großbauen) und Standard „bauen“ in Räumen mit Fremden; Auswahlgröße für Kinderräume 8 × 8 × 8, sonst 16 × 16 × 16? *Vorläufig nach Empfehlung umgesetzt (#1845, hinter `?bauen=1`): drei Stufen, Gäste standardmäßig „bauen“, jeder Raum 8³, allein 16³ – Bestätigung durch Cornelius steht aus.*
6. **Raum-Speicher (I1):** Ist ein länger liegender Raumstand in Chunk-Form noch „flüchtige Online-Runde“ oder fällt er schon unter `welten-speichern`?
7. **Lokaler Speicher:** Lokale Welten nach IndexedDB umziehen (größer, kein Verlust) oder bei 2048 Änderungen bleiben und ältere zusammenfassen?
8. **Welthöhe:** auf 48 Blöcke anheben (Berge, tiefere Höhlen, ≈ 50 % mehr Chunks) oder bei 32 bleiben?
9. **Reiten:** neues Passtier Pony (Figur nach Bauplan) oder Reiten auf vorhandenen Tieren?
10. **Tausch bei Bewohnern:** fester Tausch Funde gegen Funde in der Welt – und dürfen Funde (Blöcke im Beutel) eine Quest-Belohnung sein (heute nur vorhandene Währungen laut `quests.md`)?
11. **Zuständigkeit mit der Dorf-Lobby:** Engine-Bausteine (Formen, Licht, Blöcke, Vorlagen-Format) hier, Dorf-Karte, Tische, Portale, Instanzen bei #1835 – einverstanden? Soll Klötzchenland eine Rückkehr ins Dorf (Portal) bekommen?
12. **Schilder:** beschriftbare Schilder nur mit Textbausteinen aus fester Liste – reicht das, oder ganz ohne Schrift?
