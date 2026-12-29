# Echtzeit-2D/3D-Welten & neue Genres (Jump'n'Run, Aufbau, Ego, 3rd-Person)

Stand: 17.12.2026 · Vorhaben [#1611](https://github.com/ichthys2k/brett-und-blatt/issues/1611) · Unter-Issues W0–W9: [#1612](https://github.com/ichthys2k/brett-und-blatt/issues/1612)–[#1621](https://github.com/ichthys2k/brett-und-blatt/issues/1621) · Fortsetzung und Erweiterung von [#1587](https://github.com/ichthys2k/brett-und-blatt/issues/1587) (Spielfigur), [#1461](https://github.com/ichthys2k/brett-und-blatt/issues/1461) (3D-Physik), [#1498](https://github.com/ichthys2k/brett-und-blatt/issues/1498) (Kulissen) und [#906](https://github.com/ichthys2k/brett-und-blatt/issues/906) (VR-Taverne)

Dieses Dokument ist die verbindliche Architektur- und Übergabeplanung, damit **Gemini** und **Claude** das Vorhaben Schritt für Schritt ohne Reibung weiterführen können. Jede Etappe (`W0`–`W9`) ist ein eigenes GitHub-Unter-Issue und wird erst nach Freigabe (`status: Ready`) durch Cornelius umgesetzt.

### Stand 17.12.2026 (Kurzfassung)

- **Etappen `W0`–`W9` sind umgesetzt.** `W0`–`W8` am 16.12.2026, `W9` am 17.12.2026 (Pilotspiele aus `draft` genommen, Rubrik „Welten & Abenteuer“, Schalter `welten-speichern` in `packages/online/src/features.ts`). Details je Etappe in Abschnitt 9, Einträge in [`docs/CHRONIK.md`](../CHRONIK.md).
- **Nachträge am 17.12.2026:**
  - Klötzchenland: Spielkreislauf mit Schürfen und Basteln ([#1637](https://github.com/ichthys2k/brett-und-blatt/issues/1637)), vier neue Blöcke ([#1638](https://github.com/ichthys2k/brett-und-blatt/issues/1638)), Chunk-Streaming für große Welten ([#1639](https://github.com/ichthys2k/brett-und-blatt/issues/1639)), Vollbild und Mausfang ([#1677](https://github.com/ichthys2k/brett-und-blatt/issues/1677)), Glas und Erz (Commit `2b48092`, [#1686](https://github.com/ichthys2k/brett-und-blatt/pull/1686)).
  - Server-Räume für Welten vom Vorhaben [#1640](https://github.com/ichthys2k/brett-und-blatt/issues/1640): bis zu 64 Mitglieder ([#1669](https://github.com/ichthys2k/brett-und-blatt/issues/1669)), Posen nur an Nahe und nur über den Server ([#1670](https://github.com/ichthys2k/brett-und-blatt/issues/1670)), serverseitige Bauprüfung ([#1671](https://github.com/ichthys2k/brett-und-blatt/issues/1671)), Lasttest mit 64 Browsern ([#1673](https://github.com/ichthys2k/brett-und-blatt/issues/1673)).
  - Quests: Klötzchenland meldet eigene Aktionen als Welt-Ereignisse ([#1668](https://github.com/ichthys2k/brett-und-blatt/issues/1668), Questsystem Q5.1, siehe [`quests.md`](quests.md)).
- **Dorf Brezelbach (D0, 18.12.2026, [#1836](https://github.com/ichthys2k/brett-und-blatt/issues/1836)):** Feste Voxel-Welt `packages/worlds/dorf` als Lobby (Karte als Daten in `src/karte.ts`, gemalt von `src/gelaende.ts`; Rathaus, Taverne, Marktplatz mit Brunnen, Brettgasse mit den Dorftischen, Abenteuerplatz mit Portalbögen als Deko, Stadtmauer mit drei Toren, Felder, Wald, Fluss, Windmühle). Technik: feste Landschaften melden sich über `registerVoxelTerrain` (`packages/welt3d/src/voxel/terrain.ts`) für Seeds mit Präfix an, die Bühne von Klötzchenland läuft mit `KloetzchenVariant` (`src/variante.ts`) als Dorf weiter: kein Bauen (Schalter `?bauen=1` nur zum Prüfen), eigener Speicherschlüssel, Startpunkt, Ortsname in der Kopfzeile, `?start=x,z` für Rundgänge. Funktion der Portale, Quests, NSCs und Begegnungen folgen in D1–D3. **Schutzblase (#1837):** `KloetzchenVariant.schutzblase` (im Dorf an) lässt die Bühne Fremde im öffentlichen Dorf (`room.dorf`) näher als 2,5 Blöcke durchsichtig zeichnen (`AvatarRig3D` mit `fadeRef`), ihre Emotes dort nicht zeigen und Stolpern weder senden noch anwenden; Rechnung in `kloetzchenland/src/schutzblase.ts`, Gerätewert `brett-und-blatt:dorf:schutzblase` (Standard an), Knopf im `DorfPanel`.
  - **Kenney-Optik (K4, 20.12.2026, Refs [#1851](https://github.com/ichthys2k/brett-und-blatt/issues/1851)):** Das Dorf sieht aus wie aus Kenney-Teilen (CC0), die Logik bleibt Voxel. `packages/worlds/dorf/src/kenney.ts` leitet aus `karte.ts` eine Dekor-Schicht ab (Fachwerkhäuser aus Wandplatten mit Satteldach, Rathausturm, Stadtmauer mit Ecktürmen, Tortürmen und Zinnen-Sturz aus dem Castle Kit, Marktstände mit Auslagen, Brunnen, Laternen, Bänke, Brettgassen-Dach, Portalbögen, Brücke, Windmühle, 113 Bäume aus `dorfBaeume()`; rund 720 Teile, 45 Modelle) und eine Liste unsichtbarer Kästen (`VoxelHideBox`). Die Bühne (`KloetzchenVariant.decor`) zeichnet die Teile über `KenneyMerged` (je 32-m-Zelle ein zusammengefasstes Mesh mit Vertexfarben, Zellen hinter dem Nebel aus) und lässt verdeckte Voxel beim Vernetzen weg; Chunks, Kollision, Netz, Speicher und alle Dorfregeln (kein Bauen, Schutzblase, 12 Dorftische, Portale, Orte, Klassendorf, Tageszeit) bleiben unverändert. Boden, Wege, Treppen, Dorftische, Podest, Spiegel und Felder bleiben Voxel. Schalter: Weltmenü „Kenney-Optik“ (Gerätewert `brett-und-blatt:kenneydorf`) und `?kenneydorf=0`. Quest-Nachbau: 54–55 Aufrufe und rund 71 000 Dreiecke je Auge (vorher 65 und 29 000). Offen: Kollision der Bänke und der Brüstung (Voxel höher als die Modelle), geschlossene Kenney-Tür am Rathausturm über der offenen Voxeltür, Portalfarben fehlen, Bildrate auf der echten Quest ungeprüft.
  - **Kenney-Stil für Klötzchenland (K6, seit 29.12.2026 für alle abgeschaltet über `kenneyGelaende: false` in `variante.ts`; 20.12.2026, Refs [#1851](https://github.com/ichthys2k/brett-und-blatt/issues/1851)):** Zuschaltbar (Weltmenü „Kenney-Stil“, `?kenneyklotz=1`, Gerätewert `brett-und-blatt:kenneyklotz`, Standard aus), nur Optik über dem erzeugten Gelände: Bäume (Fantasy Town und Platformer Kit) statt der Voxelbäume (Kasten `HIDE_PLANT` verdeckt nur Holz und Laub beim Vernetzen) sowie spärliche Blumen, Büsche, Pilze, Felsen und Kiesel; angefasste Stellen werden wieder Klötzchen. Code `packages/worlds/kloetzchenland/src/kenneyStil.ts`, Tabelle `KLOTZ_MODELLE`. Offen: Dorfhäuser, Spielplatz-Parcours und Strukturen (Ruine, Brunnen, Turm) als Kenney-Bauten, Kakteen, Zäune, Wasser und Wege, Bildrate auf der echten Quest.
- **Offen:**
  - [#1672](https://github.com/ichthys2k/brett-und-blatt/issues/1672): Weltzustand auf dem Server speichern und Nachzüglern schicken (`status: Idee`).
  - Questsystem Q5 Welten-Quests ([#1657](https://github.com/ichthys2k/brett-und-blatt/issues/1657), `status: Idee`); nur Q5.1 ist umgesetzt.
  - [#1689](https://github.com/ichthys2k/brett-und-blatt/issues/1689): Klötzchenland lebendig machen (Tiere, Tag und Nacht, Emotes) (`status: In progress`).
  - [#1690](https://github.com/ichthys2k/brett-und-blatt/issues/1690): viertes Echtzeitspiel „Sammelfieber“ (Teamspiel) (`status: In progress`).
  - Geräteprüfung auf Meta Quest 3 und Handy durch Cornelius.

---

## 1. Überblick, Auftrag & Grundsatzentscheidungen

### Auftrag (Cornelius, 16.12.2026)

> „Ich habe bereits Spielfiguren und Spielfelder in 3D erstellt inkl. Kulissen und einfacher Physik. […] Ich möchte als langfristiges Ziel auch 2D- und 3D-Spiele ermöglichen, die das Konzept von Brett- und Blattspielen erweitern und auch andere Genres möglich machen (Aufbauspiele, Jump n run, 3D Ego Spiele und 3D Person wie Roblox oder Minecraft). […] Alles soll auf Handy, Web/Desktop und in VR funktionieren. Single- und Multiplayer.“

### Grundsatzentscheidungen (16.12.2026)

| Thema | Entscheidung | Begründung |
|---|---|---|
| **3D-Engine & Stack** | **Bestehender Stack bleibt:** `three.js` (`0.186.1`) + `@react-three/fiber` (`9.8.1`) + `@react-three/xr` (`6.6.31`) + `@dimforge/rapier3d-compat` (`0.19.2`). Kein Wechsel zu Godot, Babylon.js, PlayCanvas oder `google/xrblocks`. | Bewahrt `packages/figur3d`, `packages/tisch3d`, `packages/physik3d`, `apps/xr`, Spielerpass, Lobby, Raumcodes und die lokale GLB-Pipeline. `xrblocks` (Apache-2.0) arbeitet imperativ gegen R3F (`xb.Script` / `xb.init`) und zielt auf Raum-AR unter Android XR statt Handy-Touch- & Multi-Genre-Spiele. |
| **Rolle von Godot & AI Studio** | **Godot** bleibt nur Exportziel für `figur3d` (`#1587` Phase 7). **Google AI Studio + XR Blocks** dient extern als schneller Prototyping-Spielplatz für Spielideen; erfolgreiche Muster (`window.__worldContext`, klare High-Level-Bausteine) fließen direkt in `packages/welt3d` ein. | Vermeidet zwei getrennte Laufzeiten im Browser; nutzt aber bewährte Muster ohne Lock-in. |
| **Architektur neben Brettspielen** | Eigenes Paket **`packages/welt3d`** (lazy geladen; `./light` ohne `three`/Rapier) + Welten unter **`packages/worlds/<id>/`** mit neuer Schnittstelle `WorldModule` neben `packages/games/<id>/` (`GameModule`). | Alle 72 Brett-/Karten-/Quizspiele, `TableSpec`, `tests/repo.test.ts` und das schlanke PWA-Startbundle bleiben unberührt. |
| **2D-Spiele in diesem Rahmen** | 2D-Actionspiele (Jump'n'Run, Top-Down-Abenteuer) laufen als **„2.5D“ in `three.js`** (2D-Physik in X/Y bzw. X/Z mit orthogonaler/Seitenkamera). | Am Handy/Desktop gestochen scharf wie 2D, in VR automatisch als lebendiges Tisch-Diorama spielbar – ohne parallele 2D-Engine (Phaser/PixiJS). |
| **Pilot-Reihenfolge** | Erst gemeinsame Spielwiese **`#/spielwiese`** (`W3`), dann Pilot 1 **2.5D-/3D-Jump'n'Run („Gipfelhüpfer“, `W6`)**, danach Pilot 2 **3D-Aufbauspiel („Brezelbach 3D“, `W7`)** und Pilot 3 **Mini-Voxel-Welt („Klötzchenland“, `W8`)**. | Jump'n'Run härtet zuerst Eingabelatenz, Sprungphysik, Touch-Steuerung und VR-Komfort; Aufbau nutzt bestehende `tisch3d`-Modelle; Voxel baut auf Worker-Meshing und `WorldNet` auf. |
| **Multiplayer Stufe 1** | **Familie & Kleingruppe (2–8 Spieler)** über bestehendes WebRTC (`RtcMesh` in `packages/rtc`) mit Host-Autorität + Cloudflare Durable Object für Lobby, Welt-Speicher & 10-Hz-WebSocket-Fallback. Abstraktes `WorldNetTransport` hält Ausbau auf 30 Spieler offen. | Spart einen dedizierten Gameserver, nutzt vorhandene TURN-Absicherung (öffentliche Taverne) und Sprachchat. |
| **Einbindung in die App** | Gemeinsame Plattform (Pass, `figur3d`, Lobby, Raumcode); während Entwicklung hinter `draft: true` / `#/spielwiese`, ab `W9` als Rubrik **„Welten & Abenteuer“** in Konsole & VR-Taverne; serverseitige Weltspeicherung hinter `FREIGABEN`-Schalter (`#1359`). | Kinder und Familien wechseln nahtlos zwischen Brettspielen und 3D-Welten, Schul-Datenschutz bleibt gewahrt. |

---

## 2. Technischer Bestand (worauf wir direkt aufsetzen)

Viele scheinbar fehlende Engine-Teile liegen bereits getestet im Monorepo:

| Bereich | Bestehende Dateien & Symbole | Was sie schon heute leisten |
|---|---|---|
| **Spielfigur-Daten & Baupläne** | `packages/engine/src/player-figure.ts`, `player-figure-pets.ts`, `player-figure-blocks.ts` (`figureBlocks`, `FIGURE_BAUPLAENE`, `FIGURE_HEADS`), `player-figure-clips.ts` (`FIGURE_CLIPS`, `FIGURE_CATALOG`, `sampleFigureClip`, `mixFigurePoses`, `blendFigurePoses`), `player-figure-shop.ts` | Kompakte Text-Serialisierung (`MAX_TEXT = 320`), 6 Tier-Baupläne für alle 76 Passtiere + Mensch + 6 Fabelköpfe + Bots, 98-Clip-Katalog mit 3-Achsen-Keyframes (`rx`/`ry`/`forward`) und Schichten-Mischer (`ganz`/`oben`/`gesicht`). |
| **3D-Figuren-Renderer** | `packages/figur3d/src/build.ts` (`buildFigure3d`, `Figure3d.pose`), `FigureStage.tsx`, `light.ts` (`canUseWebGL`, `figure3dQuality`) | Baut reines `three.js`-Skelett (kein React-Rerender beim Animieren), `BoxGeometry` (`einfach` für Handy) vs. `RoundedBoxGeometry` (`schoen` für Desktop), 3-stufiges Toon-Material + holzbraunen Umriss `#3f2a18`, 16×16-Pixel-Gesichter. |
| **3D-Tisch, Kulissen & Modelle** | `packages/tisch3d/src/kulissen/` (`types.ts`, `registry.ts`, `bausteine/`), `figures/FigureModel.tsx` (`MeshoptDecoder`), `figures/PetPiece.tsx`, `figures/modelle/*`, `texturen/*` | Austauschbare Kulissen (`marktplatz`, `wirtsstube`, `schlicht`), Partikel-/Skybox-Bausteine, fertige meshopt-GLBs (`wirtsstube`, `schreibstube`, `hafen`, `hoehle`, `arena`) und kachelbare MaterialCraft-Texturen. |
| **3D-Physik (lazy)** | `packages/physik3d/src/physik3d-rapier.tsx`, `light.ts`, `PhysicsTable.tsx`, `colliders.ts`, `dice.ts` | Strikte Trennung `./light` (ohne WASM) vs. Hauptexport (`@dimforge/rapier3d-compat` + `@react-three/rapier`), `PHYSICS_STEP = 1 / 72`, Precache-Ausschluss & `runtimeCaching` in `apps/web/vite.config.ts`. |
| **Echtzeit-Fortbewegung & Touch** | `apps/xr/src/locomotion.ts` (`BODY_RADIUS`, `WALK_SPEED`, `SNAP_TURN`, `resolve`), `TouchSticks.tsx`, `virtual-input.ts`, `scene/Locomotion.tsx` (`ComfortShade`) | Plattformübergreifende Fortbewegung (WASD/Maus/Gamepad, Dual-Touch-Sticks bei `pointer: coarse`, WebXR Teleport + 30°-Snap-Turn + Vignette) ohne schwere Physik. |
| **WebRTC-Multiplayer & Sprache** | `packages/rtc/src/mesh.ts` (`RtcMesh`, `PeerWish`), `voice.ts` (`VoiceChat`), `apps/xr/src/presence.ts`, `apps/xr/src/toy-sync.ts` (`MessageBudget`, `remoteWins`, `followStep`) | Unzuverlässiger UDP-ähnlicher Kanal `pose` (id 0, `maxRetransmits: 0`), verlässlicher Kanal `ereignis` (id 1), TURN-Relay-Pflicht (`setRelayOnly`) in öffentlichen Räumen, räumliche Stimmen. |
| **Online-Plattform & Datenschutz** | `packages/online/src/protocol.ts`, `features.ts`, `apps/server/src/index.ts` | Raumcodes, Lobby, `MemberInfo.figure`, `xr`, `rtc`, `pose`-Fallback, `FREIGABEN`-Schalter, Betreiber-Schutz. |
| **Lokale 3D-Pipeline** | `scripts/3d/{erzeugen.mjs,aufbereiten.py,uebernehmen.mjs}`, `scripts/xr/licht-backen.mjs`, `docs/grafik/lokal-erzeugen-3d.md` | Desktop (RTX 5070): FLUX.2 Base + `bub-stil` → BiRefNet → TRELLIS.2 → Blender LOD0/LOD1 → meshopt-GLB ≤ 150 KB (`CC BY-SA 4.0`) + Original-Archiv in `../brett-und-blatt-grafik`. |
| **Leistungsbudgets** | `apps/xr/src/perf.ts` (`PERF_BUDGET`, `FrameMeter`, `budgetWarnings`) | Feste Richtwerte je Ansicht: 72 FPS (Quest 3) / 60 FPS (Handy), ≤ 150 000 Dreiecke, ≤ 100 Draw Calls, ≤ 4 Lichter. |

---

## 3. Zielarchitektur & Paketgrenzen im Monorepo

Zugbasierte Brettspiele (`GameModule` mit endlicher `legalMoves`-Liste) und kontinuierliche Echtzeit-Welten (60-Hz-Simulation aus Eingabevektoren) stellen grundverschiedene Anforderungen. Deshalb existiert die Echtzeit-Schicht **neben** statt **in** `GameModule`:

```
                 ┌──────────────────────────────────────────────────────┐
                 │         Gemeinsame Plattform (Bestand)               │
                 │  Spielerpass · figur3d · Lobby · Raumcode · Sprache  │
                 └──────────────────────────┬───────────────────────────┘
                                            │
            ┌───────────────────────────────┴───────────────────────────────┐
            ▼                                                               ▼
   Zugbasiert (72 Spiele)                                        Echtzeit-Welten (neu)
   • packages/games/<id>/ (`GameModule` + `tisch.ts`)            • packages/worlds/<id>/ (`WorldModule`)
   • packages/tisch3d + packages/physik3d (PhysicsTable)         • packages/welt3d (`./light` + R3F-Renderer)
   • Server-Regelautorität (WebSocket / DO)                      • packages/physik3d (`WorldPhysics`)
   • 2D bleibt Standard, 3D optional im Querformat               • Host-Authoritative (`RtcMesh`) + DO-Speicher
```

### Wichtige Paketgrenzen

1. **`packages/worlds/*` getrennt von `packages/games/*`:**
   `tests/repo.test.ts` globs über `../packages/games/*/src/meta.ts` und verlangt `gameContractChecks`, Wappen in `apps/web/src/wappen/` und `timePresets`. Ein eigenes Verzeichnis `packages/worlds/<id>/` mit eigenem Vertragstest `tests/welten-repo.test.ts` hält alle 72 Brettspiele komplett sauber.
2. **Strenge Lazy-Grenze via Subpath-Export:**
   - `@brett-und-blatt/welt3d/light` enthält nur reine TypeScript-Typen, Festzeitschritt-Schleife, Animations-Zustandsautomat, Eingabe-Normalisierung, Voxel-Daten/Generatoren und `worldContractChecks`. **Verbotene Importe in `./light`:** `three`, `@react-three/*`, `@dimforge/rapier3d-compat`, `react`, DOM-APIs (`window`/`document`). Damit läuft jede Weltlogik blitzschnell in Vitest und im Worker/Server.
   - `@brett-und-blatt/welt3d` (Hauptexport) bündelt die React-Three-Fiber-Komponenten (`WorldCanvas`, `WorldCameraRig`, `AvatarRig3D`, `LevelLoader`, `ChunkMesh`) und wird ausschließlich per `React.lazy` geladen.
3. **Bundle- & PWA-Schutz:**
   In `apps/web/vite.config.ts` werden `welt3d`- und `physik3d`-Chunks aus `workbox.globIgnores` herausgehalten und über `runtimeCaching` (`CacheFirst`) erst beim Öffnen einer Welt gecacht.
4. **Imperative 60-Hz-Regel:**
   Während React für Menüs, HUD, Dialoge (`KnsDialog`, `askConfirm`) und Szenenaufbau zuständig ist, laufen Bewegung, Physik, Kamera-Nachführung, Partikel und `Figure3d.pose(...)` **ausschließlich** in `useFrame` über veränderliche Refs/Stores – **null `setState`-Aufrufe pro Frame**.

---

## 4. Exakte TypeScript-Schnittstellen (Vertrag für Gemini & Claude)

Alle folgenden Typen werden in `W0` unter `packages/welt3d/src/light/types.ts` definiert und von allen Welten (`W3`, `W6`–`W8`) verwendet:

```ts
export type WorldCameraMode = 'third' | 'first' | 'side25d' | 'topdown' | 'vrDiorama';

export type WorldGenre = 'jump-and-run' | 'builder' | 'voxel' | 'adventure';

export interface WorldInfo {
  id: string;                 // muss exakt dem Ordnernamen unter packages/worlds/<id> entsprechen
  name: string;
  description: string;
  genre: WorldGenre;
  players: { min: number; max: number }; // z. B. { min: 1, max: 8 }
  cameras: readonly WorldCameraMode[];   // unterstützte Kameras; [0] ist Standard (Desktop/Handy)
  vrCamera: WorldCameraMode;             // Standard in VR (meist 'vrDiorama', bei Voxel optional 'first')
  howToPlay: readonly string[];          // Pflicht-Kurzanleitung
  draft?: boolean;                       // true während Entwicklung (nicht in öffentlicher Bibliothek)
  unlisted?: boolean;
  requiresServerSaveFeature?: boolean;   // verknüpft mit FREIGABEN-Schalter (#1359) in W9
}

/** Plattformunabhängiger Eingabezustand pro Simulationsschritt (60/72 Hz). */
export interface WorldInput {
  /** Normierter Bewegungsvektor [-1..1] in Kamera- bzw. Achsenrichtung (x = rechts, z = vor). */
  move: readonly [number, number];
  /** Kamerasteuerung / Blickänderung in Radiant pro Schritt (yaw, pitch). */
  lookDelta: readonly [number, number];
  /** Aktueller Blickwinkel des Spielers um Y (rad), wichtig für 1st/3rd-Person. */
  lookYaw: number;
  jumpHeld: boolean;
  jumpPressed: boolean;       // Flanke (nur im ersten Tick des Tastendrucks true)
  primaryPressed: boolean;    // Interagieren / Bauen / Schlagen
  secondaryPressed: boolean;  // Abbauen / Drehen / Alternativaktion
  sprintHeld: boolean;
  emote?: string | null;      // optionaler Clip-Wunsch auf Schicht 'oben' (z. B. 'winken')
}

export interface WorldPlayerState {
  id: string;
  seat: number;
  name: string;
  figure: string;             // serialisierte FigureSpec aus packages/engine
  pos: [number, number, number];
  vel: [number, number, number];
  yaw: number;
  grounded: boolean;
  clip: string;               // aktueller Haupt-Clip aus FIGURE_CATALOG
  overClip?: string | null;   // optionaler Clip auf Ebene 'oben'
  score: number;
  checkpoint: [number, number, number];
}

/** Deterministische reine Welt-Simulation ohne Grafik-/DOM-Zugriff. */
export interface WorldModule<State, Event, Snapshot> {
  info: WorldInfo;
  setup(seats: number, options: Record<string, string>, seed: string): State;
  step(state: State, inputs: ReadonlyMap<string, WorldInput>, dt: number): { state: State; events: Event[] };
  applyRemoteEvent?(state: State, event: Event): State;
  snapshot(state: State): Snapshot;
  restore(snapshot: Snapshot): State;
  contextOf(state: State, localPlayerId: string): WorldContext;
}

/**
 * Maschinenlesbarer Szenenbaum für automatisierte Agenten- & Playwright-Tests (`window.__worldContext`,
 * inspiriert von Google XR Blocks `xb.context`).
 */
export interface WorldContext {
  worldId: string;
  camera: WorldCameraMode;
  tick: number;
  player: {
    pos: readonly [number, number, number];
    vel: readonly [number, number, number];
    grounded: boolean;
    clip: string;
    score: number;
  } | null;
  nearbyObjects: readonly {
    id: string;
    kind: 'platform' | 'goal' | 'collectible' | 'building' | 'npc' | 'player' | 'trigger';
    pos: readonly [number, number, number];
    dist: number;
  }[];
  metrics?: { fps: number; drawCalls: number; triangles: number; lights: number };
}

/** Kompakter Box-/Voxel-Bauplan (analog zu FigureBlock in packages/engine/src/player-figure-blocks.ts). */
export interface VoxelBox {
  at: readonly [number, number, number];
  size: readonly [number, number, number];
  color: string;
  outline?: boolean;
  glow?: boolean;
}

export interface VoxelBlueprint {
  id: string;
  bounds: readonly [number, number, number];
  boxes: readonly VoxelBox[];
}
```

### Vertragstests (`worldContractChecks` in `@brett-und-blatt/welt3d/light`)

Analog zu `gameContractChecks` prüft `tests/welten-repo.test.ts` für jede nicht-`draft` (bzw. für alle unter `packages/worlds/*` per explizitem Test) Welt:
1. `info.id === Ordnername`, gültige `players.min <= max`, nicht-leeres `howToPlay`, mindestens eine gültige Kamera.
2. **Determinismus:** `setup` + 120 Schritte `step(state, fixedInputs, 1/60)` liefern bei gleichem Seed exakt identischen Zustand.
3. **Snapshot-Roundtrip:** `restore(snapshot(state))` stellt gültigen Zustand wieder her, ohne `NaN`/`Infinity`.
4. **Szenenkontext:** `contextOf` liefert gültiges JSON ohne Geheimnisse.
5. **CSS- & Emoji-Hygiene:** Eigene CSS-Klassen mit Welt-Präfix, `emoji-frei.test.ts`-Baseline bleibt bei `0`.

---

## 5. Plattformen, Steuerung, Kameras & VR-Komfort

### Eingabematrix (`WorldInputManager`)

| Plattform | Bewegen (`move`) | Blick (`lookDelta`) | Springen / Aktion | Besonderheiten |
|---|---|---|---|---|
| **Web / Desktop** | `WASD` oder Pfeiltasten | Rechte Maustaste ziehen oder optional PointerLock; `Q`/`E` drehen | `Leertaste` (Springen), Linksklick / `F` / `E` (Primär), Rechtsklick kurz / `R` (Sekundär), `X`/`C` (Aktion: Hecht, Loslassen) | Maus-Raycast fürs Bauen/Blocksetzen in `topdown` und `first`/`third`. |
| **Handy / Tablet** | Linker virtueller Touch-Stick (`TouchSticks` aus `apps/xr` verallgemeinert) | Rechter virtueller Touch-Stick oder Wischen auf freier Fläche (in 3rd/1st) | Max. **3 große Knöpfe** rechts unten (≥ 52 × 52 px, `touch-action: none`, daumennah) | In `side25d` optional nur linker Stick/Steuerkreuz + Sprungknopf; `topdown` unterstützt Ein-Finger-Tippen auf Baufläche + Zwei-Finger-Zoom. |
| **Gamepad / Steam Deck** | Linker Analogstick / Steuerkreuz | Rechter Analogstick | `A` = Springen/Bestätigen, `X` = Primär (und Aktion: Hecht, Loslassen, #1762), `B` = Sekundär/Zurück, `LB`/`RB` = Werkzeug/Kamera | Totzone `0.15`, kompatibel mit `apps/web/src/lib/controllerGrades.json`. |
| **VR (Meta Quest 3)** | Linker Stick (Gehen oder **Teleport-Bogen**) oder physisches Gehen | Rechter Stick (**30°-Snap-Turn** Standard, stufenlos optional + **Komfort-Vignette**) | `A`/Trigger = Primär/Springen, Hand-Strahl + Pinch oder Greifen | In `vrDiorama` (Standard für Jump'n'Run & Aufbau) ruht die Miniaturwelt auf Tischhöhe vor dem Spieler – der Nutzer steuert seine Figur wie ein ferngesteuertes Spielzeug. |

### VR-Motion-Sickness-Regeln (verbindlich)
1. **Jump'n'Run & Aufbauspiele starten in VR immer im Modus `vrDiorama`:** Der Spieler schaut als stabiler Beobachter auf den Miniatur-Parcours bzw. das Dorf vor sich – niemals fährt die VR-Kamera unkontrolliert mit einem springenden Charakter mit!
2. **Ego-/3rd-Person-Welten (`Klötzchenland`) in VR:** Bieten standardmäßig Teleport + 30°-Snap-Turn + Komfort-Vignette (`ComfortShade`). Stufenloses Gehen/Fliegen ist nur über bewusste Komfort-Einstellung aktivierbar.
3. **`prefers-reduced-motion: reduce`:** Deaktiviert Kamerawackeln, starke Partikelstürme, automatische Leerlauf-Zappeleien und blendet Posen hart über.

### `figur3d`-Animationsautomat (`stepFigureAnim` + `AvatarRig3D`)

Statt pro Spiel Clip-Logik neu zu schreiben, berechnet `stepFigureAnim(prev, vel, grounded, action, dtMs)` einen konsistenten Zustand:
- **Untere/ganze Schicht (`ganz`):**
  - `!grounded && vel[1] > 0.6` → `springen`
  - `!grounded && vel[1] <= 0.6` → `fallen`
  - Gerade gelandet → kurzer Impuls `landen` (180 ms)
  - Horizontales Tempo `< 0.15 m/s` → `stehen` (mit Leerlauf-Pool aus `FIGURE_IDLE`, zufälliges Intervall 6–14 s)
  - Tempo `0.15–2.6 m/s` → `gehen`, darüber → `laufen`
- **Obere Schicht (`oben` über `mixFigurePoses`):** Handlungen (`winken`, `schlagen`, `bauen`, `tragen`) überlagern Kopf/Arme, während die Beine weiterlaufen.
- **Nachlaufendes Passtier (`who: 'pet'`):** Läuft mit kleinem Feder-Abstand hinter der Figur her, spielt passend `stehen`/`gehen`/`laufen`/`springen` und orientiert sich über `yaw` in Laufrichtung (wie in `PetPiece.tsx`).

---

## 6. Physik-Architektur (`WorldPhysics` neben `PhysicsTable`)

In `packages/physik3d` bleibt `PhysicsTable` (für Brettspiele) unangetastet. Daneben entsteht `WorldPhysics` für Echtzeit-Welten:

### 6.1 Rapier `KinematicCharacterController` (Jump'n'Run, Abenteuer, Aufbau-Spaziergang)
- **Warum kinematisch statt dynamischer Kugel:** Dynamische RigidBodies bleiben an Kanten hängen, prallen unkontrolliert von Wänden ab und rutschen auf Rampen herunter. Rapiers `world.createCharacterController(0.01)` löst genau das nativ:
  - Automatisches Treppensteigen (`enableAutostep(maxHeight, minWidth, includeDynamic)`)
  - Begrenzte Steigfähigkeit (`setMaxSlopeClimbAngle`, Abrutschen auf zu steilen Klippen)
  - Sanftes Gleiten an Wänden und Hindernissen
  - Zuverlässige `computedGrounded()`-Erkennung
- **Jump'n'Run-Spielgefühl (`characterLight.ts`, ohne Rapier testbar):**
  - **Coyote Time (`120 ms`):** Absprung bleibt direkt nach Verlassen einer Kante noch möglich.
  - **Jump Buffering (`120 ms`):** Sprungtaste kurz vor dem Aufkommen gedrückt → springt im Moment der Landung sofort los.
  - **Variable Sprunghöhe:** Frühes Loslassen der Sprungtaste dämpft die Aufwärtsgeschwindigkeit (`vy *= 0.5`).
  - **Bewegte Plattformen:** Delta-Versatz der Plattform unter den Füßen wird vor dem Schritt addiert, sodass die Figur sauber mitfährt.
  - **Trigger-Sensoren:** Rapier-Sensoren (`Sensor = true`) für Sammelsterne, Checkpoints, Sprungfedern und Rücksprungzonen (Kinderregel: kein Schaden/Tod, stattdessen kurzes `heimlaufen`/Rücksetzen zum letzten Checkpoint).

### 6.1a Oberflächen und Windzonen (#1760, M1)
- **Materialtags am Collider** (`SurfaceProps` in `characterLight.ts`, an `WorldStaticColliderSpec.surface` bzw. `WorldPlatformSpec.surface`; erkannt wird der Boden-Kollider unter der Figur in `WorldPhysics.tsx`):
  - `friction`: Faktor auf Boden-Beschleunigen und -Bremsen (Eis `0,15`: Auslauf gemessen ≈ 1,3 m statt ≈ 0,24 m, `precise`).
  - `conveyor: [vx, vz]`: Bandtempo (m/s) wird zur Bewegung addiert, solange die Figur steht; Steuerung bleibt voll, das Tempo steckt nicht in `vel`; beim Absprung bleibt es als Schwung.
  - `bounce`: Absprunggeschwindigkeit beim Aufprall von oben (Landung aus der Luft, ab 1,5 m/s); Sprungtaste gedrückt × 1,3 (14 m/s ergibt ≈ 4,0 m, mit Taste ≈ 6,7 m).
  - `slide`: Rutsche = Hangabtrieb entlang der Bodennormale ab 12° Neigung (zusammen mit `friction`).
- **Windzonen** sind Sensoren der Art `wind` mit `wind: [ax, ay, az]` (m/s²); wirken nur im Volumen, lösen kein Ereignis aus. Am Boden hält die Bodenbremse (32 m/s²) dagegen (Richtwert dort 40), in der Luft genügen 5–15; `ay` über der Schwerkraft (24) trägt nach oben.
- **Levelformat** (Kopfkommentar `packages/welt3d/src/light/levelConventions.ts`): Objektname `surface_ice`, `surface_slide`, `surface_conveyor_<vx>_<vz>` (Blender: `.` Komma, `-` Minus), `surface_bounce[_<tempo>]` ist selbst ein Quader-Collider (mit userData `collider: 'mesh'` ein Dreiecksnetz). Alternativ oder zusätzlich userData `friction`, `conveyor` (`[vx, vz]`), `bounce`, `slide` an `col_box_*`/`col_mesh_*`/`surface_*` (userData gewinnt vor dem Namen). Windzone: `trigger_wind_<name>` mit userData `wind` = `[ax, ay, az]`. Unbekannte Arten und Windzonen ohne `wind` erscheinen in `meta.warnings`.
- **Prüfen:** `packages/physik3d/test/oberflaechen.test.ts` (Mathe über `replayInputs` mit `env`, Rapier-Läufe), `packages/welt3d/test/welt3d-oberflaechen.test.ts`; Abnahme im Bewegungslabor `#/bewegungslabor` (Abschnitt hinter der bewegten Plattform).

### 6.1b Wand-Mechaniken (#1761, M2)
- **Zustände** (reine Logik in `characterLight.ts`, `CharacterMotionState.wall`, Rapier-frei, fester 60-Hz-Schritt): `slide`, `run` oder `none` in `wall.mode`. Der Wandkontakt kommt als `CharacterEnvironment.wall` (`{ normal, run?, noJump? }`, Normale waagerecht, von der Wand weg) aus der Physik; `wallContactFromNormal` nimmt nur Flächen mit |ny| < 0,3 an.
- **Rutschen:** in der Luft, Wand berührt (oder höchstens 100 ms her), gegen die Wand gesteuert (> 0,3) und fallend: Fallgeschwindigkeit höchstens `wallSlideFactor` (0,35) × `maxFallSpeed` (9,8 m/s).
- **Wandsprung:** Sprungtaste (mit Puffer 120 ms) bei Wandkontakt oder Wand-Coyote (`wallCoyoteMs` 100): waagerecht `wallJumpSpeed` (6,5 m/s) entlang der Normale, `wallJumpUpSpeed` (8,8 m/s) nach oben; dann `wallJumpLockMs` (150 ms) Steuersperre (die Eingabe lenkt nicht, man wird abgestoßen). Bodensprung hat Vorrang; nach dem Sprung ist der Wand-Coyote leer. Ketten zwischen zwei Wänden im Abstand 2,5 m steigen gemessen etwa 1,5 m je Sprung.
- **Wandlauf:** nur an Wänden mit Tag `wallRun`, in der Luft, gegen die Wand gesteuert; Budget `wallRunBudgetMs` (1,2 s) je Luftphase (am Boden wieder voll), Steiggeschwindigkeit `wallRunUpSpeed` (4,5 m/s, nimmt mit dem Budget auf 0 ab), Kontakt-Assist `wallRunStickSpeed` (1,2 m/s leichter Druck gegen die Wand). Danach Rutschen. Gemessen im Labor: 73 Schritte (1,2 s), etwa 4,4 m Höhe und 3,6 m Strecke entlang der Wand.
- **Tags:** `noWallJump` schaltet Rutschen, Wandsprung und Wandlauf an dieser Wand ab; ohne Tag gelten Rutschen und Wandsprung überall. Collider tragen `wall: { run?, noJump? }` (`WorldStaticColliderSpec`).
- **Wandkontakt in Rapier** (`WorldPhysics.tsx`, nur in der Luft): zuerst die Kontaktnormalen der letzten Kapselbewegung, sonst vier kurze Shape-Casts (±x, ±z, 2,5 × `controllerOffset`).
- **Levelformat** (Kopfkommentar `levelConventions.ts`): Objektname `wall_run_<name>` (Wandlauf) und `wall_nojump_<name>` (kein Wandsprung) ist ein Quader-Collider (mit userData `collider: 'mesh'` ein Dreiecksnetz); `wall_<name>` ohne Zusatz ist eine gewöhnliche Wand. Statt des Namens userData `wallRun` oder `noWallJump` (true) an `col_box_*`/`col_mesh_*`/`surface_*`/`wall_*`; `noWallJump` gewinnt vor `wallRun`.
- **Prüfen:** `packages/physik3d/test/waende.test.ts` (Mathe mit festem Schritt, Rapier-Kette über 17 Sprünge, `noWallJump`), `packages/welt3d/test/welt3d-waende.test.ts`; Abnahme im Bewegungslabor `#/bewegungslabor` (Abschnitt hinter den Oberflächen). Avatar: Rutschen und Wandsprung nutzen vorerst die Luft-Animation.

### 6.1c Hecht, Kante und Leiter (#1762, M3)
- **Aktionsknopf** (`WorldInput.actionPressed`, Flanke; `CharacterMoveInput.actionPressed`): Tastatur `X` oder `C` (Shift, E, F, R und Leertaste behalten ihre Belegung), Gamepad `X` (Taste 2, teilt sich die Taste mit „Primär“, das die Bewegungskern-Welten nicht nutzen), Handy ein zusätzlicher Knopf `action` rechts (insgesamt höchstens 3, im Labor „Sprung“ und „Hecht“). Dazu `CharacterMoveInput.climbAxis` (Stick vor/zurück, unabhängig von der Kamera) für Leitern; im Labor aus `WorldInput.move[1]`.
- **Hecht/Dash** (`CharacterMotionState.dive`, `isDiving(state)` meldet `dive.active` – Basis für den Stoß in M4): Aktionsflanke am Boden oder in der Luft, wenn die Abklingzeit vorbei ist. Hechtphase `diveActiveMs` (250 ms = 15 Schritte) mit festem Tempo `diveSpeed` (10 m/s) in Eingaberichtung (ohne Eingabe: zuletzt gelaufene Richtung), Steuerung gesperrt; am Boden zusätzlich ein flacher Satz (`diveGroundUpSpeed` 4,2 m/s, ≈ 0,35 m hoch), in der Luft hebt er die Aufwärtsgeschwindigkeit mindestens auf `diveAirUpSpeed` (2 m/s). Danach `diveRecoverMs` (200 ms) Erholung mit 25 % Steuerwirkung. Abklingzeit `diveCooldownMs` 600 ms ab Beginn. Ein Wandsprung oder Anstoßen (Tempo unter 50 %) beendet die Hechtphase. Gemessen (`precise`): Boden-Hecht 3,5 m in 20 Schritten (unabhängig vom Anlauf); Sprung 3,15 m gehend / 4,9 m laufend, mit Hecht in der Luft ≈ 6,2 m bzw. ≈ 6,5 m.
- **Kante greifen** (`CharacterMotionState.ledge`, Zustand `hang` → `mantle`): Erkennung in `WorldPhysics.tsx` (`detectLedge`, nur in der Luft und bei Aufwärtsgeschwindigkeit ≤ 0,5 m/s, aus der Wandnormale drei Strahlen: waagerecht auf Hüfthöhe zur Wand, senkrecht von oben knapp hinter der Wandfläche auf die Oberseite – muss waagerecht sein –, senkrecht nach oben über der Oberseite = Platz zum Hochziehen); Ergebnis `CharacterEnvironment.ledge` (`{ normal, top, dist }`). Die Entscheidung ist reine Logik in `characterLight.ts` (`stepClimb`): die Oberkante muss `ledgeMinReach` (0,4 m, Hüfthöhe) bis `ledgeMaxReach` (1,3 m: Kopfhöhe 1,12 m plus Handreichweite) über den Füßen liegen, die Figur darf nicht von der Wand weg gesteuert werden, Greifsperre `ledgeRegrabMs` (400 ms) nach Loslassen und Hochziehen. Hängen: Fußpunkt `ledgeHangDrop` (1,2 m) unter der Oberkante, Kapselachse `radius + 0,06` vor der Wand, Einrasten mit höchstens 12 m/s, keine Schwerkraft. Hochziehen bei Sprungtaste (auch kurz davor gedrückt, Puffer 120 ms) oder nach `ledgeAutoSteps` (30 Schritte = 0,5 s) von selbst; **feste Dauer `ledgeMantleSteps` (24 Schritte = 0,4 s)**: erst senkrecht an der Wand hoch (60 %), dann auf die Kante (Landepunkt `radius + 0,2` hinter der Wandfläche, 3 cm über der Oberseite, `mantlePosition`). Loslassen mit Rückwärtssteuerung (frühestens nach 6 Schritten) oder Aktionsknopf. Bei Hängen und Hochziehen ist die Bodenhaftung des Controllers abgeschaltet.
- **Leiter/Ranke** (`CharacterMotionState.ladder`): Sensor der Art `ladder` (`WorldSensorSpec.normal` = Richtung von der Leiterwand weg, kann fehlen). In der Zone fasst die Figur an, wenn der Stick vor (≥ 0,5) gedrückt ist (in der Luft auch zurück); dann steigt sie mit `climbAxis × ladderSpeed` (3 m/s), ohne Schwerkraft, seitlich unbeweglich. Sprung löst ab (`ladderJumpUpSpeed` 6,5 m/s nach oben und `ladderJumpOutSpeed` 3,5 m/s von der Wand weg), die Aktionstaste lässt los (kein Hecht), Greifsperre `ladderRegrabMs` (300 ms). Verlässt man die Zone oben (Stick vor), hüpft die Figur mit 5 m/s nach oben und 2 m/s zur Wand hin auf die Kante; unten am Boden mit Stick zurück steigt sie ab. Die Zone sollte 0,3 bis 0,5 m über die Kante ragen.
- **Tags und Levelformat** (Kopfkommentar `levelConventions.ts`): `noLedge` am Collider (`WallTags.noLedge`, Name `wall_noledge_<name>` oder userData `noLedge`) unterbindet das Greifen an dieser Wand und ihrer Oberseite; Leiter-Zone `trigger_ladder_<name>` (Aliase `leiter`, `ranke`) mit optionaler userData `ladderOut` = `[nx, nz]` (sonst Gierung des Objekts). Zonen lösen kein Sensor-Ereignis aus.
- **Prüfen:** `packages/physik3d/test/hecht-kante-leiter.test.ts` (Mathe mit `replayInputs`/`stepOnFlatGround`, Rapier-Läufe für Kante, `noLedge` und Leiter), `packages/welt3d/test/welt3d-kante-leiter.test.ts` und `welt3d-input.test.ts` (Aktionsknopf), Abnahme im Bewegungslabor `#/bewegungslabor` (Abschnitt hinter den Wänden: Hecht-Lücke 6 m, Kantenblöcke 2,2 m und 2,6 m, Block ohne Kante, Leiterturm 4 m). Avatar: Hecht, Hängen und Leiter nutzen vorerst die Luft-Animation.

### 6.1c-2 Schwimmen, Tauchen, Gleiten, Fliegen (#1823)
- **Umgebung** (`CharacterEnvironment`, alles optional, ohne sie bleibt jede Rechnung und jeder Lauf unverändert): `water` (`{ surfaceY }`, Wasserzone), `glide` (Gleiter erlaubt), `fly` (Auftriebszone). Zustände `CharacterMotionState.swim` (`mode: none | swim | dive`, `airMs`, `cooldownMs`) und `glide` (`mode: none | glide | fly`); fehlen, solange nichts davon gilt. Hilfen `isInWater`, `isGliding`. Der Hecht heißt weiter `dive` (`DiveMotion`), das Tauchen `swim.mode === 'dive'`.
- **Wasser** (`stepWater`, nach Kante und Leiter): Ab 0,45 m Wassertiefe (Spiegel minus Fußhöhe) keine Schwerkraft. `swim`: die Füße schweben 1,0 m unter dem Spiegel (Feder), Stick bewegt (2,6 m/s, Sprint 3,6), Stick zurück (`climbAxis` < -0,3) sinkt, **Sprung hüpft heraus** (`waterJumpSpeed` 9 m/s, danach 350 ms Sperre, in der das Wasser nicht wieder fängt). `dive` (tiefer als 1,25 m, zurück zu `swim` erst über 1,05 m: Hysterese): Sprungtaste oder Stick vor steigt, Stick zurück sinkt (je 2,2 m/s), sonst trägt ein sanfter Auftrieb (0,5 m/s); Bewegung 2,2 m/s und gedämpft (Beschleunigung 12, Dämpfung 8 m/s²), stärkere Bremsung beim Eintauchen mit Tempo. Der **Luftvorrat** (`airMs`, 20 s) sinkt beim Tauchen und füllt sich darüber 4-fach schnell; er ist nur ein Wert (Anzeige/Quests), ohne Folgen für die Figur. Am Beckenrand greift die Figur wie sonst die Kante (Hochziehen); unter Wasser (`dive`) wird keine Kante gegriffen. Der Aktionsknopf (Hecht) tut im Wasser nichts.
- **Gleiten** (`env.glide`, Sensor `glide` oder `WorldPhysicsOptions.glider`): in der Luft, nicht im Aufstieg (`vy` ≤ 0), mit **gehaltener Sprungtaste** (kein neues Eingabefeld, damit das Aufzeichnungsformat der Läufe gleich bleibt): Sinken höchstens 2,2 m/s, Vorwärtstempo 6,5 m/s mit Stick, ohne Stick trägt die Figur mit 3,5 m/s in Blickrichtung weiter (Steuerung nach vorn, `glideAccel` 8 m/s²). Taste loslassen oder Landen beendet es; Wandkontakt (Wandrutschen/-sprung) geht vor.
- **Fliegen** (`env.fly`, Sensor `fly`): in der Luft keine Schwerkraft; Sprungtaste steigt (4 m/s), Stick zurück sinkt (3 m/s), sonst langsames Sinken (1,2 m/s); Tempo 5,5 m/s. Fliegen geht vor Gleiten; Wasser geht vor beidem.
- **Physik** (`WorldPhysics.tsx`): Sensorarten `water` (Spiegel = Oberkante des Quaders, höchster gewinnt), `glide`, `fly` gelten wie Wind und Leiter im nächsten Schritt, solange die Kapsel im Volumen steht, und lösen kein Ereignis aus; Rücksprung (Gefahr) und `teleport` setzen sie zurück.
- **Levelformat** (Kopfkommentar `levelConventions.ts`): `trigger_water_<name>` (Aliase `schwimmen`, `becken`; **nicht** `wasser`, das bleibt eine Gefahr-Zone), `trigger_glide_<name>` (`gleiten`, `gleiter`), `trigger_fly_<name>` (`flug`, `auftrieb`).
- **Prüfen:** `packages/physik3d/test/schwimmen-gleiten.test.ts` (Mathe mit `replayInputs` ohne Rapier, dazu ein Rapier-Becken), `packages/welt3d/test/welt3d-wasser-gleiten.test.ts`, Abnahme im Bewegungslabor `#/bewegungslabor` (letzter Abschnitt: Becken 14 m x 2,4 m tief, Gleiter-Lücke 8 m, Auftriebssäule mit 6 m hoher Plattform; Tests in `apps/web/test/bewegungslabor.test.ts`). Offen: Wasserdarstellung (nur ein durchscheinender Quader), Luftvorrat-Anzeige, Klänge (Platschen).

### 6.1c-3 Ducken, Kriechen, Rolle, Doppelsprung, Hangeln (#1831)
- **Zustände** (reine Logik in `characterLight.ts`, Rapier-frei, fester 60-Hz-Schritt; rein additiv): `CharacterMotionState.crouch` (`CrouchMotion { ducking, rollMs, rollDir, rollBufferMs }`) und `doubleJump` (`DoubleJumpMotion { used, ms }`) fehlen, solange nichts davon gilt; `LedgeMotion.shimmy` (m/s, vorzeichenbehaftet entlang der Kante) fehlt, solange die Figur nicht hangelt. Hilfen `isDucking`, `isRolling`, `isShimmying`. Neue optionale Eingabe `CharacterMoveInput.crouchHeld` (auch `ReplayInput`, `WorldInput`), neue optionale Umgebung `CharacterEnvironment.doubleJump` und `lowCeiling`. Ohne diese Felder bleibt jeder Lauf Schritt für Schritt gleich (`packages/physik3d/test/ducken-rolle-hangeln.test.ts`, Block „Identität“).
- **Ducken und Kriechen:** Duck-Taste gehalten am Boden: Tempo höchstens `crouchSpeed` (2 m/s, auch im Sprint); in Bewegung ist das **Kriechen** (Clip `kriechen`, im Stand `ducken`). **Die Kapsel wird niedriger** (`crouchHalfHeight` 0,12: 0,8 m statt 1,4 m, der Fußpunkt bleibt; `WorldPhysics.tsx`: `setDucked`, Collider-`setHalfHeight`). Aufstehen nur mit Platz: die Physik prüft nach jedem Schritt mit einer etwas schmaleren stehenden Kapsel (`hasRoomToStand`) und meldet `env.lowCeiling`; dann bleibt die Figur auch ohne gehaltene Taste geduckt und kriecht unter niedrigen Decken hindurch (Bewegungslabor: Decke 1,0 m über dem Boden). Eine Levelkonvention `trigger_crawl_*` gibt es bewusst nicht: niedrige Decken sind einfach Geometrie. In der Luft wird nicht geduckt.
- **Rolle:** `rollMs` 700 ms, Richtung fest (Eingaberichtung, sonst letzte Laufrichtung), Tempo fällt von `rollSpeed` 7 auf `rollEndSpeed` 3 m/s, die Steuerung lenkt nicht, die Kapsel ist niedrig (Rolle unter niedrigen Hindernissen). Auslöser: (1) Duck-Taste frisch gedrückt im **Sprint** ab `rollMinSpeed` 4,8 m/s (Gehen genügt nicht), (2) Duck-Taste **kurz vor oder bei der Landung** (in der Luft gehalten, Puffer `rollBufferMs` 200 ms) in Bewegung (Tempo ab 1 m/s oder Eingabe; im Stand nur Ducken). Danach Ducken (Taste noch gehalten) oder Stehen; die Rolle startet erst wieder nach Loslassen und neuem Druck. Sprung, Hecht, Wandsprung und Anstoßen (Tempo unter 1,5 m/s) beenden sie. Kante, Leiter und Wasser beenden Ducken und Rolle.
- **Doppelsprung:** nur als **Fähigkeit**, Standard aus: `CharacterEnvironment.doubleJump` bzw. `WorldPhysicsOptions.doubleJump`. In der Luft (nicht am Boden, nicht im Coyote-Fenster), frische Sprungflanke, einmal je Luftphase (am Boden wieder frei, ein neuer Griff an Kante oder Leiter gibt ihn ebenfalls frei): `doubleJumpSpeed` 8,2 m/s nach oben, früheres Loslassen kürzt wie beim Sprung. Bodensprung, Coyote und **Wandsprung gehen vor**; im Hecht, Wasser, Gleiten und Fliegen nicht. `doubleJump.ms` (`doubleJumpClipMs` 600) läuft für den Clip ab. `StepResult.doubleJumped` (zusätzlich `jumped`). Gipfelhüpfer und die Speedrun-Regeln bleiben unverändert, weil keine Welt die Fähigkeit einschaltet.
- **Hangeln:** am Kantenhang (`ledge.mode === 'hang'`) verschiebt der Stick entlang der Kante (Anteil > 0,3 auf der Tangente der Wandnormale) Haltepunkt und Landepunkt mit `ledgeShimmySpeed` 1,6 m/s; die Hängezeit zählt dabei nicht (kein Hochziehen von selbst nach 0,5 s), Sprung zieht hoch, Stick von der Wand weg oder Aktionsknopf lässt los wie bisher. Dafür prüft `WorldPhysics.tsx` die Kante jetzt auch beim Hängen (Wandrichtung aus dem Griff, die Wandprobe reicht bei 6 cm Abstand nicht): geht die Kante nicht weiter (Blockende), gibt es kein `env.ledge`, die Figur bleibt stehen und zieht sich nach 0,5 s hoch. Stößt sie seitlich an, folgt der Haltepunkt der Figur (`finishCharacterMotion`).
- **Eingaben:** Tastatur **Z** (physische Taste links unten, `KeyZ`; auf deutscher Tastatur mit Y beschriftet; V ist überall die Kamera, X/C die Aktion, Strg ginge nicht, weil Tasten mit gedrücktem Strg verworfen werden), Gamepad **B** (R3 gehört seit H2 dem Zeiger der Konsole), Handy-Knopf **„Ducken“** (`WorldTouchControls`, Aktions-Id `crouch`, gehalten; höchstens 3 Knöpfe bleibt). `WorldInput.crouchHeld`, `InputSourcesSnapshot.*.crouchHeld`, `GamepadReading.crouchHeld` (optional). Im Bewegungslabor zeigt die Messleiste die Belegung. **Verdrahtet** ist die Duck-Taste bisher nur im Bewegungslabor; in den Welten (Gipfelhüpfer, Brezelbach 3D, Sammelfieber, Klötzchenland, Rumpelpfad, Spielwiese) fehlt noch die eine Zeile `crouchHeld: sample.input.crouchHeld` an der Stelle, die `inputRef` baut (Gamepad-B ist dort teils schon „Sekundär“, in der Spielwiese sind die drei Touch-Knöpfe belegt, in Gipfelhüpfer hängt die Aufzeichnung der Zeitnahme daran). Die Clips folgen dann ohne weitere Arbeit aus dem Zustand.
- **Clips** (`motionClips.ts`, Clips selbst unverändert): `MotionClipState.crouch`, `.doubleJump`, `.ledge.shimmy` bestimmen `ducken` (geduckt), `kriechen` (geduckt und Tempo ≥ 0,15 m/s), `rollen`, `doppelsprung` (in der Luft, solange `doubleJump.ms` > 0), `hangeln` (Kantenhang mit `shimmy`). Die Eingabefelder `crouch`, `crawl`, `rollMs`, `doubleJumpMs`, `hangMove` bleiben als **Überschreiben** (ein gesetzter Wert, auch `false`, gewinnt). Änderung der Rangfolge: **Rolle vor Landen** (die Rolle beginnt unmittelbar nach der Landung). Bei „Bewegung reduzieren“ entfallen Rolle und Doppelsprung wie bisher, Ducken, Kriechen und Hangeln bleiben.
- **Bewegungslabor** (`#/bewegungslabor`, Bonus hinter dem Wasser-Abschnitt, nach dem Ziel, **nicht Teil der Zeitnahme**, Checkpoints `cp-ducken`, `cp-doppelsprung`, `cp-hangeln` zählen nicht zur Strecke, `LABOR_RUN_CHECKPOINTS` bleibt gleich): Kriech-Tunnel 7 m mit Decke 1,0 m über dem Boden, ein 3,3 m hoher Block auf einer Hälfte des Wegs (nur mit Doppelsprung: Sprung 1,76 m plus Kante greifen höchstens ≈ 3,1 m; der Weg führt auf der anderen Hälfte vorbei) und ein 2,4-m-Kantenblock über die ganze Breite zum Hangeln. Neuer Schalter **„Doppelsprung“** (Standard aus; Umschalten startet neu; **mit Doppelsprung gibt es keine Zeitnahme**, weil die Aufzeichnung ihn nicht kennt). **Die Duck-Taste gilt nicht während der Zeitnahme** (Phase `running`), denn das Aufzeichnungsformat `runLight.ts` (Flags 4 Bit) und die Server-Plausibilität (`packages/online/src/speedrun.ts`) bleiben unverändert und kennen `crouchHeld` nicht; so bleibt jeder gewertete Lauf allein aus den Eingaben wiederholbar. Die Messleiste zeigt Ducken, Kriechen, Rolle, Doppelsprung, „Kante: hangelt“.
- **Prüfen:** `packages/physik3d/test/ducken-rolle-hangeln.test.ts` (Mathe ohne Rapier für jeden Zustand, Identität, Rapier: Tunnel, Rolle, Doppelsprung, Hangeln bis zum Blockende), `packages/welt3d/test/welt3d-motion-clips.test.ts` (Zustand -> Clip, Überschreiben, echter Kern), `welt3d-input.test.ts` (Z, Touch, Gamepad), `apps/web/test/bewegungslabor.test.ts` (Abschnitt Daten, Tunnel, Doppelsprung-Block mit und ohne Fähigkeit, Hangeln und Hochziehen, Wiederholbarkeit). Optik und Gefühl (Rollentempo, Kapsel beim Aufstehen, Kamera beim Kriechen) nur im Browser zu beurteilen.

### 6.1d Schubsen und Stolpern zwischen Spielern (#1763, M4)
- **Kern** (`packages/physik3d/src/pushLight.ts`, Rapier-frei, Export `@brett-und-blatt/physik3d/push` und `/light`): `PushEvent {fromId, toId, dir:[x,z], strength, seq}`, `applyPush(state, push, config)` (das Opfer rechnet selbst), `detectPushHits(selfId, state, nahe, absender)` (der Absender erkennt den Treffer an den interpolierten Posen der Nahen), `separationOffset` (weiche Kollision), `DEFAULT_PUSH_CONFIG`. Zustand `CharacterMotionState.stagger` (`StaggerMotion {staggerMs, recoverMs}`, `isStaggered`, `isPushImmune`, `tickStagger` in `characterLight.ts`; das Feld fehlt, solange nicht gestoßen wurde).
- **Wirkung:** waagerechter Impuls in Stoßrichtung (Stärke auf höchstens 9 m/s gekappt), dann **Stolpern 0,6 s** (Beschleunigung nur `staggerControl` = 30 %, kein Sprint, Sprung und Hecht gesperrt) und **Erholung 0,4 s** (volle Steuerung, aber immun gegen weitere Stöße). Ein laufender Hecht des Opfers endet. An Kante und Leiter wirkt ein Stoß nicht (kein Herunterfallen). Kinderregel: kein Schaden, kein Tod, nur diese kurze Einschränkung.
- **Quellen:** aktiver Hecht (`isDiving`) trifft eine Figur bis 1,1 m Achsenabstand und 1,2 m Höhenunterschied (Stärke 7 m/s, Richtung Absender→Opfer); Kontakt beim Laufen/Rennen bis 0,7 m mit Annäherungstempo ≥ 3 m/s (Stärke 0,5 × Tempo, höchstens 3 m/s). Abklingzeit des Absenders 0,5 s. **Greifen** (Tragen, Festhalten) ist bewusst nicht Teil von M4.
- **Weiche Kollision:** `separationOffset` schiebt die eigene Figur um den halben Überlapp der Kapseln (2 × 0,28 m) weg, höchstens 2 m/s, ohne Rapier-Körper; `WorldPhysicsSimulation.step(input, dt, neighbors)` addiert den Versatz zur Bewegung (nicht zur Geschwindigkeit), auch der Rapier-Controller löst Wände weiterhin auf. Jede Figur tut es für sich, beide zusammen lösen die Überlappung in unter einer Sekunde.
- **Einbindung:** `WorldPhysicsOptions.selfId`, `WorldPhysicsProps.neighborsRef` (Posen der Nahen aus dem Weltstand), `incomingPushRef` (eingehende Stöße, im nächsten festen Schritt angewendet) und `onPush` (selbst ausgelöste Stöße, an die Opfer zu senden).
- **Netz:** Der Stoß ist ein gerichtetes Welt-Ereignis (`sendEventTo(Opfer, encodePushPayload(...))`, Inhalt `{t:'push', to, d:[x,z], s, q}`, `WorldPushPayload` in `net/protocol.ts`); der Absender steht nie im Inhalt, sondern kommt vom Transport (nicht fälschbar). Die Protokollversion bleibt, `docs/protokoll.schema.json` ist nicht betroffen (der Inhalt ist für den Server ein undurchsichtiges Ereignis). **Prüfung:** (1) Welt-Raum (`packages/online/src/room.ts`, `worldEventAllowed`): nur an ein Opfer gerichtet, nicht an sich selbst, Form, Richtung normiert, Stärke ≤ `WORLD_PUSH_MAX_STRENGTH`, höchstens ein Stoß je 300 ms und Absender (`WORLD_PUSH_MIN_INTERVAL_MS`), danach nur weiterleiten. (2) Opfer-Transport (`MeshHostTransport`, Optionen `pushGuard` und `localPositionProvider`; ohne beide werden Stöße verworfen): `WorldPushGuard` (`net/authority.ts`) prüft Form, Ziel, Nummer (`isNewerSeq`), Stärke (zu stark wird abgelehnt, nicht gekappt), Abstand Absender–Opfer ≤ 2,5 m waagerecht und 2,2 m senkrecht (Pose des Absenders aus dem Interpolationspuffer), Abstand zwischen zwei Stößen je Absender ≥ 0,4 s und je Opfer ≥ 0,9 s. Abgelehnte Stöße verbrauchen nichts.
- **Bewegungslabor:** Übungs-Dummy (rote Kapsel bei x = 3 auf dem Startboden, läuft im selben Bewegungskern, schiebt sich von der Figur weg und lässt sich per Hecht oder Rennkontakt schubsen) mit Anzeige „Dummy: steht / stolpert / erholt sich“; Knopf „Stoß auslösen“ schickt der eigenen Figur einen Stoß (6 m/s vorwärts), „Dummy zurück“ stellt ihn wieder auf. Die Messleiste zeigt „Stolpern“ bzw. „Erholung“.
- **Prüfen:** `packages/physik3d/test/schubsen.test.ts` (Impuls, Stolperdauer, Unverwundbarkeit, Wiederholbarkeit, Erkennung, Abklingzeit, Ent-Überlappung, Rapier-Lauf Hecht trifft Figur), `packages/welt3d/test/welt3d-net.test.ts` (Abschnitt 5: Drahtformat, Wächter, Weg über Raum und Transport), `packages/online/test/welt-stoss.test.ts`.

### 6.1e Netz für bis zu 64 Spieler: Serverzeit, Plausibilität, Detailstufe, Last (#1764, M5)
- **Hindernisse als Funktion der Serverzeit** (`packages/physik3d/src/timeLight.ts`, Export `@brett-und-blatt/physik3d/time` und `/light`, Rapier-frei): `phaseAt(serverTimeMs, periodMs, offsetMs)` (Phase 0 bis < 1), `rotatingBarAngle` (Drehbalken), `squareWave` (Takt, z. B. Band mit Richtungswechsel), `platformPositionAt(spec, serverTimeMs)` (`WorldPlatformSpec.phase`/`speed`/`pauseSec`, rechnet `sampleMovingPlatform` in Sekunden). Nichts davon wird je Bild übertragen. Förderbänder haben eine feste Bandgeschwindigkeit (`SurfaceProps.conveyor`) und hängen nicht von der Zeit ab. `WorldPhysicsSimulation.step(…, platformTimeSec)` bzw. `WorldPhysicsProps.platformClockRef` fahren die Plattformen nach der gemeinsamen Zeit statt nach der eigenen Zählung; ein Zeitsprung (erster Schritt, Uhr-Korrektur) über 1 m je Schritt nimmt die Figur nicht mit.
- **Uhr-Abgleich** (`packages/welt3d/src/net/serverClock.ts`, `ServerClock`): aus Ping/Pong (`{type:'ping'}` -> `{type:'pong', serverNow}`, Versatz = serverNow + RTT/2 - Empfangszeit) mit 16 Proben im Fenster; die schnellere Hälfte (kleinste Laufzeit, bei Gleichstand die neueren) liefert den Median, Proben über 2 s Laufzeit zählen nicht, Ausreißer über 80 ms werden verworfen, bis vier gleiche hintereinander eine echte Uhrverstellung belegen (dann beginnt die Schätzung neu); die Schätzung zieht je Probe 25 % nach (kein Ruckeln). `RoomConnection.onPong` reicht die Antworten durch; die Spielwiese pingt anfangs alle 0,6 s, danach alle 5 s. Gemessen im Test: zwei Geräte mit völlig verschiedener Eigenzeit und Laufzeit-Jitter (15–40 ms) berechnen dieselbe Plattformlage auf etwa 8 cm genau (Plattform 2 m/s), lokal gegen Wrangler streut der geschätzte Versatz über 64 Clients um etwa 4–8 ms.
- **Plausibilität eigener Posen** (`packages/online/src/worldPlausibility.ts`, in `welt3d/net/authority.ts` erneut ausgeführt): `WorldMotionTracker.check(pos, flags, nowMs)` prüft gegen die letzte gültige Lage Höchsttempo waagerecht (12 m/s: Hecht 10 + Band/Plattform), aufwärts (20 m/s: Sprungfeder 14,5, Trampolin bis ≈ 18) und abwärts (28 m/s), jeweils mit Jitter-Reserve ×1,5 und 1,5 m Spielraum; Lücken zählen höchstens 5 s. `movementLimitsFor(config, extras)` (physik3d) leitet die Grenzen aus der Bewegungskonfiguration ab, `apps/web/test/serverzeit.test.ts` stellt sicher, dass `DEFAULT_WORLD_MOVEMENT_LIMITS` nicht darunter liegt. **Sprünge** (Checkpoint, Neustart, Rücksprung nach Sturz) tragen das Pose-Flag `WORLD_POSE_FLAG_TELEPORT` (Bit 5, höchstens alle 2 s als Sprung; Wiederholungen des Flags prüft das Höchsttempo wie jede Pose); die Spielwiese setzt es 0,5 s lang, wenn die eigene Figur in einem Bild über 4 m springt. **Wirkung:** Der Raum (WebSocket-Weg, `Room.worldPoseplausible`, nur mit `worldChecks`) und jeder Empfänger (`MeshHostTransport`, zusätzlich zu `validateWorldPose`) verwerfen die Pose. Der Raum schickt dem Absender außerdem das Ereignis `{k:'c', p:[x,y,z]}` (nur der Server, Clients dürfen es nicht senden: `worldEventAllowed`), das `MeshHostTransport.onCorrection` meldet; die Spielwiese setzt die Figur über `WorldPhysicsProps.teleportRef` auf die letzte gültige Lage zurück. Keine Sperre, kein Strafsystem: die nächste glaubwürdige Pose gilt wieder. Über WebRTC laufende Posen sieht der Raum nicht; dort verwirft nur der Empfänger (ein Zurücksetzen von Fremden wäre fälschbar). **Checkpoint-Reihenfolge** nur als Datenstruktur: `createCheckpointProgress(order)`, `reachCheckpoint(progress, id, maxSkip)` (nächster, derselbe oder früherer erlaubt, Überspringen und Unbekanntes abgelehnt); die Rangliste folgt in M6.
- **Stöße in der Bühne** (offener Punkt aus 6.1d erledigt, `apps/web/src/console/spielwiese/PlaygroundStage.tsx`): Posen der Nahen (bis 8 m) gehen als `neighborsRef` in `WorldPhysics`, `selfId` ist die Mitglieds-Kennung, `MeshHostTransport` bekommt `pushGuard` und `localPositionProvider`, eingehende Stöße landen in `incomingPushRef`, eigene gehen über `onPush` als `sendEventTo(Opfer, encodePushPayload(…))`; neuer Touch-Knopf „Hecht“ (Tastatur X/C). Das Bewegungslabor bleibt bei Übungs-Dummy und lokaler Zeit (kein Raum).
- **Fernfiguren-Detailstufe** (`packages/welt3d/src/net/lod.ts`, reine Funktionen): `lodFor(distance, count)` und `lodAssign(figures)`: bis `LOD_FULL_DISTANCE` **25 m** volle Figur (Animation, Passtier), bis `LOD_HIDDEN_DISTANCE` 80 m (wie der Posenradius des Servers, `WORLD_INTEREST_RADIUS`) einfache Kapsel mit gemeinsamer Geometrie und sechs gemeinsamen Stoffen (ein Zeichenaufruf, keine Animation, `FarFigure`), darüber unsichtbar. Das Zeichenbudget `LOD_DRAW_BUDGET` (160 Aufrufe, volle Figur ≈ 12, einfache 1) deckelt die Zahl der vollen Figuren (`fullDetailBudget`: bei 64 sichtbaren 8, mindestens 4, bei bis zu 10 alle). Die Spielwiese verteilt die Stufen alle 0,5 s neu (`RemoteFigures`). Echtes Instancing der einfachen Figuren ist ein möglicher Ausbau (dann 1 Aufruf für alle).
- **Posen nur von Nahen** (#1670) gilt unverändert mit 64 Mitgliedern (`Room.relayWorldPose`, Radius 80, Ferne alle 2 s, ab 16 nahen Empfängern dünnt der Absender aus): im Lasttest keine Fehler, kein Zurücksetzen, 64 Spieler kommen hinein, der 65. nicht.
- **Lasttest:** `packages/online/test/welt-last-64.test.ts` (in der CI, Raum-Klasse im Speicher, 64 Spieler, 20-Hz-Posen im echten Format, Stöße, Pings) und `scripts/welt-last-64.mjs` (live: `corepack pnpm --filter @brett-und-blatt/server dev`, dann `node scripts/welt-last-64.mjs --seconds 20 --area 40`; Flags `--players`, `--hz`, `--area`, `--nachlauf`). **Messwerte** (nur WebSocket-Rückfall, also die Obergrenze; im Normalfall laufen die Posen der Nahen direkt über WebRTC): im Speicher, 10 s, alle auf 40 m x 40 m: **≈ 10 100 Nachrichten/s** hinaus (157 Posen je Spieler und s), **≈ 14 KiB/s** je Spieler hinunter, 0 Fehler, 0 Zurücksetzen; verteilt über 400 m x 400 m: ≈ 6 100 Nachr./s, ≈ 9,5 KiB/s je Spieler. Hoch sendet jeder Spieler etwa 21 Nachr./s und 1,6 KiB/s (20 Hz Pose, vom Raum auf 10 Hz begrenzt). **Live gegen Wrangler** auf dem Entwicklungsrechner (Generator und `workerd` teilen sich die CPU): keine Fehlermeldungen, kein Zurücksetzen, kein Verbindungsabbruch, Uhr-Streuung 3–8 ms; der Durchsatz schwankte zwischen etwa 73 und 150 Nachr./s je Spieler (3–10 KiB/s), und bei Dauerlast staut sich die Auslieferung (Stöße kommen mit Verzug, einige erst nach Ende der Messung): dort ist die Grenze der Maschine erreicht, nicht die des Raums; auf Cloudflare nicht gemessen.
- **Prüfen:** `apps/web/test/serverzeit.test.ts` (Phase, Uhr, zwei Geräte, Tempo-Grenzen), `packages/physik3d/test/serverzeit.test.ts` (Simulation nach gemeinsamer Zeit), `packages/online/test/welt-plausibilitaet.test.ts` (Tracker, Checkpoints, Raum verwirft und meldet zurück), `packages/welt3d/test/welt3d-net.test.ts` (Abschnitt „Plausibilität und Zurücksetzen“, „Fernfiguren-Detailstufe“), `welt-last-64.test.ts`.

### 6.1f Speedrun mit Zeitnahme, Geistern und Klassen-Bestenliste (#1765, M6)
- **Zeitnahme** (`packages/physik3d/src/runLight.ts`, Export `@brett-und-blatt/physik3d/run` und `/light`, Rapier-frei): `createRun`/`stepRun` zählen feste 60-Hz-Schritte (`runMs`: 50/3 ms je Schritt, nie die Wanduhr). Die Uhr startet bei der ersten Eingabe (Bewegung über 0,2, Sprung- oder Aktionsflanke) oder wenn die Figur den Startpunkt um mehr als `startRadius` (0,5 m) verlässt; die Schritte davor zählen als `lead` (Vorlauf). Checkpoints nur in Streckenreihenfolge (gleiche Regel wie `reachCheckpoint`, `maxSkip` 0; `apps/web/test/lauf.test.ts` vergleicht beide), Ziel stoppt erst, wenn alle erreicht sind (sonst `goalBlocked`). Rücksprung nach Sturz (`action: 'respawn'`) zählt mit, die Zeit läuft weiter; Neustart (Knopf, Taste R, Profilwechsel) setzt alles zurück. `WorldPhysicsProps.onStep` meldet nach jedem festen Schritt Eingabe, Zustand und Ereignisse.
- **Aufzeichnung** (`RunRecorder`, `encodeReplay`/`decodeReplay`, Format im Kopf der Datei): 'BR', Version 1, Profil, Strecken-Kennung, Schrittzahl, Vorlauf, dann Lauflängen mit je 3 Byte (Bewegung X/Z und Leiter je in 1/16-Stufen, vier Flags), Base64 URL-sicher. Die Eingabe wird **vor** der Physik gerundet (`quantizeRunInput`, idempotent), damit Aufnahme und Abspielen dieselben Werte rechnen. Größe gemessen (60 s = 3600 Schritte, `Hecht`/Sprünge alle 50 Schritte): Tastatur ≈ 1,3 KB, Stick mit starkem Dauerrauschen oder Kreisbewegung bis ≈ 15,7 KB (Worst Case, Grenze 32 000 Zeichen), eine 20-s-Probe im Labor unter 1,5 KB. Der Server liest das Format ein zweites Mal (`summarizeReplay`, nur Kopf und Lauflängen); `lauf.test.ts` stellt sicher, dass beide Leser übereinstimmen.
- **Wiederholbarkeit und Toleranz:** Rapier ist nur annähernd deterministisch (Gleitkomma und Kontaktreihenfolge können je Maschine abweichen). Im Test (gleiche Maschine, gleicher Prozess) ergibt das Abspielen dieselbe Schrittzahl und dieselbe Lage; zugesichert wird nur `RUN_REPLAY_TOLERANCE` (3 Schritte = 50 ms, 0,5 m). Während der Zeitnahme gibt es den Übungs-Dummy nicht (nicht sichtbar, Stoß-Knopf wirkungslos), weil sonst ein Lauf aus den Eingaben allein nicht wiederholbar wäre. Plattformen laufen nach der eigenen Schrittzählung der Simulation (kein Serverzeit-Takt im Labor).
- **Geist** (`GhostRecorder`, `encodeGhost`/`decodeGhost`, `ghostAt`, `ghostStepAtX`): alle 6 Schritte (10 Hz) ein Fußpunkt, als Zentimeter-Unterschiede (int16), ≈ 4,8 KB je Minute; die Anzeige interpoliert linear, Sprünge (Rücksetzen) werden nicht überblendet. Der beste eigene Lauf je Strecke und Profil liegt lokal unter `brett-und-blatt:lauf:<strecke>` (`{v, ms, at, replay, ghost, respawns}`, `parseStoredRun`), Strecken-Kennung `bewegungslabor-precise` bzw. `-soft` (`apps/web/src/console/bewegungslabor/lauf.ts`). Der Geist ist eine durchscheinende blaue Kapsel; die Messleiste zeigt Zeit, Bestzeit, Checkpoints, Rücksprünge und den Abstand zum Geist an der aktuellen Stelle (Zeit, zu der der Geist dieselbe x-Lage hatte; gilt für +X-Strecken, ist eine Näherung). Der Schlüssel ist nicht in `SCOPED_KEYS`: die Bestzeit bleibt auf dem Gerät.
- **Klassen-Bestenliste** (Entscheidung Cornelius 18.12.2026: nur innerhalb einer Klasse, mit dem Namen der Klassenkarte): Logik in `packages/online/src/speedrun.ts`, Server in `ClassRoom` (`apps/server/src/index.ts`, Aktionen `runStart`, `runSubmit`, `runBoard`). Schalter `speedrun-liste` in `features.ts` (`classFeatureBlocked` sperrt die drei Aktionen, in Produktion aus; `FREIGABEN` unverändert) **und** die vorhandene Klassen-Vorgabe `leaderboard` der Leitung (Standard aus); nur Mitglieder (`mayUseRuns`). Ablauf: `runStart` merkt die **Serverzeit** des Starts je Gerät, `runSubmit` prüft (`checkRunSubmission`): bekannte Strecke, ganze Millisekunden zwischen Mindestzeit (`minMs` 24 s, Strecke 294 m bei 12 m/s) und Höchstzeit, alle Checkpoints in Reihenfolge, Aufzeichnung gültig und zu Strecke und Profil passend, Länge ohne Vorlauf ± 3 Schritte gleich der Zeit, Serverzeit seit dem Start reicht für die behauptete Zeit (± 2 s), ein Start gilt für genau einen Lauf. Zeiten unter `fastMs` (30 s) sind **verdächtig**: angenommen, aber nur dem Kind selbst und der Leitung gezeigt („wird geprüft“). Gespeichert je Klasse, Strecke und Gerät nur die Bestzeit (Zeit, Zeitpunkt, Rücksprünge, Verdacht, Aufzeichnung), unter `run:<strecke>` im Speicher der Klasse; die Liste liefert die besten zehn mit öffentlicher Kennung, Name und Bild der Klassenkarte und den eigenen Platz, nie Geräte-Kennungen oder Aufzeichnungen. Wer die Klasse verlässt oder entfernt wird, verliert seine Zeiten; „Klasse auflösen“ löscht alles. Nachrechnen mit Rapier ist **nicht** umgesetzt (wäre nur ein Indiz).
- **Oberfläche** (`ConsoleLabor.tsx`): Messleiste mit Zeit, Bestzeit, Abstand zum Geist, Checkpoints; Knopf „Geist“ (an/aus), „Neu starten“; unter der Leiste, nur mit Schalter und Klasse, die „Klassenliste“ (Top 10, Auswahl bei mehreren Klassen). Die Zeit wird nur bei neuer Bestzeit (oder fehlendem Eintrag der Klasse) gemeldet.
- **Folgeaufgaben:** (1) Nachrechnen verdächtiger Zeiten (Server oder Prüfgerät) und Freigabe/Ablehnung durch die Leitung; (2) Datenschutztext für `speedrun-liste` (Aufzeichnung der Eingaben, Namen in der Klassenliste) in `LegalTexts.tsx` und Eintrag in `docs/betreiber.md`; (3) Strecken im Parcours der Spielwiese und in Gipfelhüpfer (die Strecken-Tabelle `SPEEDRUN_LEVELS` und `lauf.ts` je Level ergänzen); (4) Wochenaufgabe der Klasse (`ClassTask`) „schlage deine Zeit“ statt Rangfolge; (5) Leitplanke Questsystem 5 („Keine Ranglisten unter Kindern“, `quests.md`): die Klassen-Bestenliste ist eine ausdrückliche Ausnahme auf Cornelius' Entscheidung und bleibt nur für Klassen mit eingeschalteter Rangliste.
- **Prüfen:** `packages/physik3d/test/lauf.test.ts` (Zeitnahme, Format, Geist, Rapier-Wiederholung auf einer Teststrecke), `packages/online/test/speedrun.test.ts` (Plausibilität, Sichtbarkeit nur in der Klasse, Schalter), `apps/web/test/lauf.test.ts` (Strecke gegen Server-Tabelle, zwei Leser, Wiederholung im Parcours). Live gegen Wrangler geprüft (Start, zu frühe Meldung abgelehnt, Meldung nach 23 s angenommen, Fremder 403, Verlassen löscht die Zeit).

### 6.2 Voxel-Sonderweg (`W8` Klötzchenland)
- Tausende veränderliche Voxel-Blöcke erzeugen zu viele Rapier-TriMeshes beim Umbauen.
- Deshalb nutzt die Voxel-Engine in `packages/welt3d/src/voxel/voxelPhysics.ts` eine **direkte AABB-Sweep-Kollision** gegen das `Uint8Array`-Chunk-Raster + einen **DDA-Raycast** (`raycastVoxel`) zum Zielen auf Blockflächen. Vorteile: deterministisch, 0 WASM-Overhead beim Blocksetzen, keine Kanten-Hänger zwischen benachbarten Blöcken.

---

## 7. Multiplayer-Architektur (`WorldNet` für 2–8 Spieler + Ausblick 30 Spieler)

### 7.1 Trennung der Kanäle

| Aufgabenbereich | Kanal / Komponente | Frequenz & Eigenschaften |
|---|---|---|
| **Lobby, Raumcode, Pass, Figur, Sprachchat-Rechte, Moderation** | Bestehender WebSocket + **Cloudflare Durable Object** (`Room`) | Zuverlässig, beim Beitritt und bei Lobby-Änderungen. Übernimmt `MemberInfo.figure`, `reportMember`, `gather`, `voice` 1:1. |
| **Laufende Spieler-Posen (Position, Geschwindigkeit, Yaw, Clip)** | **`RtcMesh`-Kanal `pose`** (`ordered: false, maxRetransmits: 0`) | **15–20 Hz**, kompaktes Array (~45 Byte: `[seat, x, y, z, yaw, vx, vy, vz, clipIdx, flags, seq]`). |
| **Welt-Ereignisse (Block gesetzt, Haus gebaut, Schalter gedrückt, Stern gesammelt, Snapshot)** | **`RtcMesh`-Kanal `ereignis`** (`ordered: true`) | Ereignisbasiert; Host prüft Gültigkeit und bestätigt/broadcastet. Nachzügler erhalten beim `onOpen` den aktuellen Snapshot. |
| **Schul-/Firewall-Fallback ohne direktes WebRTC** | **WebSocket über Durable Object** (`worldPose`/`worldEvent` in `protocol.ts`) | Auf **max. 10 Hz** gedrosselt, greift automatisch nach Timeout, wenn zwischen zwei Peers keine DataChannel-Verbindung entsteht. |
| **Öffentliche Räume (Fremde)** | **`RtcMesh.setRelayOnly(true)`** (Cloudflare TURN) | Schützt IP-Adressen aller Spieler (besonders Kinder), genau wie in der öffentlichen VR-Taverne (`#916`). |

### 7.2 Host-Autorität & Konfliktlösung
- **Host = Raumleitung** (über `RoomMessage`). Fällt der Host aus oder verlässt den Raum, übernimmt automatisch und deterministisch das verbleibende verbundene Mitglied mit der **kleinsten `memberId`** (analog zu `remoteWins` in `apps/xr/src/toy-sync.ts`).
- **Client-Side Prediction + Remote-Interpolation:** Der eigene Spieler bewegt sich lokal sofort mit 60/72 Hz ohne Eingabeverzögerung. Mitspieler werden über einen **80–100 ms Interpolationspuffer** weich überblendet (mit kurzer Extrapolationsgrenze von max. 150 ms bei Paketverlust).
- **Schutz vor Störenfrieden:** `MessageBudget` (max. 30 Nachrichten/Sekunde je Absender), Plausibilitätsprüfungen beim Empfänger/Host (max. Geschwindigkeit, gültige Weltkoordinaten, Baurechte-Schalter für Raumleitung in Aufbau-/Voxel-Welten).
- **Protokoll-Erweiterung (`W4`):** Neue optionale Felder in `packages/online/src/protocol.ts` brechen Version 2 nicht. Nach jeder Änderung an `protocol.ts` **zwingend `node scripts/protokoll-schema.mjs` ausführen**, sonst schlägt `tests/protokoll-schema.test.ts` fehl.
- **Erweiterbarkeit auf 30 Spieler (spätere Ausbaustufe):** Alle Welten sprechen ausschließlich gegen das Interface `WorldNetTransport`. Stufe 1 nutzt `MeshHostTransport` (2–8 Spieler via `RtcMesh`); für große Klassenwelten (15–30 Schüler) lässt sich später ein `RelayServerTransport` (z. B. Durable Object im Klassen-10-Hz-Modus für ruhige Schatzsuchen oder externer Echtzeit-Prozess) dahinterklemmen, ohne eine Zeile Spielcode zu ändern.

---

## 8. Asset-, Voxel- & Level-Pipeline (5 Quellen, token-sparsam, lokal RTX 5070)

Durch den einheitlichen Brezelbach-Klötzchen- & Märchen-Stil (warme Farben, 3-stufiges Toon-Licht, optionaler holzbrauner Umriss `#3f2a18`) fügen sich Assets aus **fünf Quellen** nahtlos zusammen:

| Quelle | Wofür ideal | Token-/Aufwand-Profil | Wo / Werkzeug |
|---|---|---|---|
| **1. `packages/figur3d`** | Alle Spieler, NPCs, Händler, Wächter, Haustiere, Bosse | **0 KB Download**, ~20 Tokens pro NPC-Preset (1 Textzeile), sofort mit 98 Clips animierbar | `packages/engine/src/player-figure*.ts`, `packages/figur3d` |
| **2. Prozedurale Voxel-Generatoren** | Bäume, Blumen, Büsche, Felsen, Zäune, Wolken, modulare Plattformen | **Einmalig ~400 Tokens Code** → unendlich viele Seed-Varianten, 0 KB Assets, 1–3 Draw Calls (`InstancedMesh`/Merge) | `packages/welt3d/src/voxel/generators.ts` (`W5`) |
| **3. Kompakte Box-Baupläne** | Einzigartige kleine Requisiten (Brunnen, Wegweiser, Truhe, Sprungfeder, Stern) | **~150 Tokens** pro Objekt (8–18 Quader statt hunderter Einzel-Voxel), fest eingecheckt | `BoxBuilder.ts` (`W2`) |
| **4. Lokale Desktop-Pipeline (RTX 5070)** | Markante Gebäude, Wahrzeichen, Voxel-Props, Block-Texturen, Skyboxes, Lightmaps | **0 Cloud-Tokens**, Nacht-Batch möglich (`--manifest`), ≤ 150 KB/GLB, `CC BY-SA 4.0`, Originale in `brett-und-blatt-grafik` | `scripts/3d/{erzeugen.mjs,aufbereiten.py --voxel,uebernehmen.mjs}`, `atlas-bauen.mjs` (`W5`) |
| **5. CC0-Baukästen** | Schneller Grundstock für modulare Wände, Dächer, Treppen, Natur | **Sofort verfügbar**, **CC0-1.0** (z. B. Kenney *Platformer/Nature/Fantasy*, Quaternius, Poly Haven) | Import zwingend über `scripts/3d/uebernehmen.mjs` (`THIRD_PARTY.md`, `tests/3d-figuren.test.ts`) |

### Was lokal auf `cornelius-desktop` gerendert wird – und was nicht
- **Lokal rendern:**
  - Statische Hero-Props und Gebäude (glatt oder mit neuem Blender-Schalter `--voxel 0.04` über `Remesh mode='BLOCKS'` in 2 s lokal voxelisiert – **0 LLM-Tokens**).
  - Nahtlose Block-Texturen (Gras, Erde, Pflaster, Fachwerk, Holz, Wasser) → gepackt in einen einzigen **Block-Atlas** (`atlas-bauen.mjs`).
  - **Gebackene Lightmaps** in Blender Cycles (~30–60 s) für feste Levels/Inseln (wie `scripts/xr/licht-backen.mjs` in der Taverne) → hochwertige Schatten auf Handys & Quest 3.
  - Himmelspanoramen / Skyboxes für Tageszeiten & Welten.
- **Nicht über TRELLIS.2 erzeugen:**
  - Keine animierten Spielfiguren/Kreaturen (dafür immer `figur3d` oder geriggte CC0-Kits).
  - Keine kompletten begehbaren Landschaften in einem Mesh (VRAM-Limit > 30k Voxel & schlechte Kollision; immer aus modularen Einzelteilen in Blender bauen).

### Blender als Level-Editor (`W2` + `W5`)
Statt einen eigenen Web-Level-Editor zu programmieren, nutzt jedes GLB-Level feste Namenspräfixe in Blender (`LevelLoader.tsx`):
- `col_box_*` (Quader-Collider), `col_mesh_*` (TriMesh-Collider, optional mit `three-mesh-bvh`),
- `spawn_*` (Startpunkte), `goal_*` (Ziel), `trigger_<typ>_*` (Checkpoint, Sprungfeder, Rätseltor),
- `plat_<pfad>_*` (bewegte Plattform), `deco_*` (reine Deko ohne Kollision), `light_*` (Punktlicht, zählt gegen `PERF_BUDGET.lights <= 4`).

### Optionale Drittpakete (bei Bedarf, strikt ohne `minimumReleaseAgeExclude`)
- `@react-three/uikit`: scharfe 3D-Flexbox-Panels in VR/3D.
- `three-mesh-bvh`: schnelles Raycasting auf komplexen Level-Meshes (Bau-Modus / Zielen).
- `three-pathfinding`: NavMesh-Wegfindung für NPCs und begleitende Tiere um Hindernisse.
Jedes neu aufgenommene Paket muss in `THIRD_PARTY.md` dokumentiert werden und die pnpm-Wartefrist einhalten.

---

## 9. Etappenplan `W0`–`W9`

| Etappe | Issue | Inhalt in Kürze | Abhängig von | Aufwand |
|---|---|---|---|---|
| **W0** | [#1612](https://github.com/ichthys2k/brett-und-blatt/issues/1612) | **umgesetzt (16.12.2026):** `packages/welt3d` (`./light` vs. lazy), `WorldModule`, Loop, `worldContractChecks`, CI-/Vite-/Repo-Tests | – | M |
| **W1** | [#1613](https://github.com/ichthys2k/brett-und-blatt/issues/1613) | **umgesetzt (16.12.2026):** `WorldInputManager`, Touch-Sticks, Gamepad, WebXR, 5 Kameras (`WorldCameraRig`), `stepFigureAnim` + `AvatarRig3D` | #1612 | L |
| **W2** | [#1614](https://github.com/ichthys2k/brett-und-blatt/issues/1614) | **umgesetzt (16.12.2026):** `WorldPhysics` (Rapier `KinematicCharacterController`, Coyote/Buffer, Plattformen, Sensoren), `LevelLoader`, `BoxBuilder` | #1612, #1613 | L |
| **W3** | [#1615](https://github.com/ichthys2k/brett-und-blatt/issues/1615) | **umgesetzt (16.12.2026):** Spielwiese `#/spielwiese` (`#1587` Phase 6) inkl. `window.__worldContext`, `scripts/welt-rauchtest.mjs`, optionale `figur3d` in `apps/xr` | #1613, #1614 | M |
| **W4** | [#1616](https://github.com/ichthys2k/brett-und-blatt/issues/1616) | **umgesetzt (16.12.2026):** `WorldNet` (`WorldNetTransport`, `MeshHostTransport`, `RtcMesh` `pose`/`ereignis`, 90-ms-Interpolation, Host-Übergabe, 10-Hz-DO-Fallback, Spielwiese-Multiplayer, `welt-net-probe.mjs`) | #1612, #1615 | L |
| **W5** | [#1617](https://github.com/ichthys2k/brett-und-blatt/issues/1617) | **umgesetzt (16.12.2026):** Asset- & Voxel-Pipeline (`aufbereiten.py --voxel`, `erzeugen.mjs --manifest`, `generators.ts`, `atlas-bauen.mjs` + Block-Atlas, `level-entwerfen.md`) | #1614 | M |
| **W6** | [#1618](https://github.com/ichthys2k/brett-und-blatt/issues/1618) | **umgesetzt (16.12.2026):** Pilot 1 **„Gipfelhüpfer“** (`packages/worlds/gipfelhuepfer`, `#/welt/gipfelhuepfer`, 4 Kurse, Geist-Bestzeit, Koop-Schalter, Rätseltor, `WorldNet`, `vrDiorama`) | #1615, #1616, #1617 | L |
| **W7** | [#1619](https://github.com/ichthys2k/brett-und-blatt/issues/1619) | **umgesetzt (16.12.2026):** Pilot 2 **„Brezelbach 3D“** (`packages/worlds/brezelbach-3d`, `#/welt/brezelbach-3d`, 19 Bau-Typen aus `tisch3d`-GLBs + W5-Voxeln, Baukasse + Kreativ, lesende Brezelbach-Brücke, Persistenz, Online-Baurechte) | #1615, #1616, #1617 | L |
| **W8** | [#1620](https://github.com/ichthys2k/brett-und-blatt/issues/1620) | **umgesetzt (16.12.2026):** Pilot 3: Mini-Voxel-Welt **„Klötzchenland“** (16³-Chunks, Worker Greedy Meshing, AABB-Sweep + DDA, Ego/3rd/VR, Delta-Sync) | #1616, #1617 | XL |
| **W9** | [#1621](https://github.com/ichthys2k/brett-und-blatt/issues/1621) | **umgesetzt (17.12.2026):** Einbindung in Bibliothek („Welten & Abenteuer“), VR-Taverne-Portal, Lobby, `FREIGABEN`-Schalter (`#1359`), Gesamtproben | #1618 | M |

### Etappen im Detail

#### W0 – Kernpaket `packages/welt3d`, Schnittstelle und Vertragstests ([#1612](https://github.com/ichthys2k/brett-und-blatt/issues/1612), umgesetzt 16.12.2026)
- **Dateien:** `pnpm-workspace.yaml` (`packages/welt3d`, `packages/worlds/*`), `tsconfig.json`, `packages/welt3d/package.json` (`exports: { ".": "./src/index.ts", "./light": "./src/light/index.ts" }`), `packages/welt3d/src/light/{types.ts,loop.ts,testing.ts,index.ts}`, `packages/welt3d/src/index.ts`, `packages/welt3d/test/welt3d-light.test.ts`, `scripts/ci-umfang.mjs` (+ `tests/ci-umfang.test.ts`), `scripts/emoji-zaehlen.mjs`, `apps/web/vite.config.ts` (Precache-Ignore + `runtimeCaching`), `tests/welten-repo.test.ts`.
- **Prüfung:** `welt3d-light.test.ts` beweist, dass `@brett-und-blatt/welt3d/light` ohne DOM/three/Rapier/React läuft und prüft Determinismus, Snapshot/Restore, Szenenkontext sowie Eingabenormalisierung.

#### W1 – Steuerung, Kameras und `figur3d`-Animationsautomat ([#1613](https://github.com/ichthys2k/brett-und-blatt/issues/1613), umgesetzt 16.12.2026)
- **Dateien:** `packages/welt3d/src/light/{inputMath.ts,cameraMath.ts,anim.ts}`, `packages/welt3d/src/input/{GamepadSource.ts,WorldInputManager.ts,TouchSticks.tsx,touch-controls.css}`, `packages/welt3d/src/camera/WorldCameraRig.tsx`, `packages/welt3d/src/avatar/AvatarRig3D.tsx`, `packages/welt3d/src/index.ts`, gemeinsame Hilfen genutzt in `apps/xr/src/{virtual-input.ts,locomotion.ts}` (`apps/xr/package.json`), Tests `packages/welt3d/test/{welt3d-input,welt3d-camera,welt3d-anim-avatar,welt3d-avatar-rerender}.test.ts*`.
- **Prüfung:** Unit-Tests für Eingabe-Normalisierung, Totzone, Gamepad/Touch/XR, alle 5 Kameramodi, `stepFigureAnim` + `stepPetFollow`, 120-Frame-Laufzeit und 0-React-Rerender-Nachweis für `AvatarRig3D`; alle `tests/xr-*.test.ts` grün.

#### W2 – Echtzeit-Physik, GLB-Level-Loader und Voxel-Baukasten ([#1614](https://github.com/ichthys2k/brett-und-blatt/issues/1614), umgesetzt 16.12.2026)
- **Dateien:** `packages/physik3d/src/{characterLight.ts,WorldPhysics.tsx,light.ts,physik3d-rapier.tsx}` + Export `./character` in `packages/physik3d/package.json` (`PhysicsTable.tsx` unberührt), `packages/welt3d/src/light/levelConventions.ts`, `packages/welt3d/src/level/LevelLoader.tsx`, `packages/welt3d/src/voxel/BoxBuilder.ts`, Tests `packages/physik3d/test/world-physics.test.ts` und `packages/welt3d/test/welt3d-level-voxel.test.ts`.
- **Prüfung:** Reine Mathe-Tests (Coyote Time, Jump Buffering, variable Sprunghöhe, Plattform-Zyklus, Sensor-Regeln), echte Rapier-`WorldPhysicsSimulation`-Tests (Boden, Treppenstufe, begehbare Schräge vs. steile Klippe, Wandgleiten, bewegte Plattform, Sensoren), `LevelLoader`-Konventionsparser & Lichtbudget sowie `BoxBuilder`-Draw-Call-Tests (`merged` & `instanced`).

#### W3 – Spielwiese `#/spielwiese` & `figur3d` in der Taverne ([#1615](https://github.com/ichthys2k/brett-und-blatt/issues/1615), umgesetzt 16.12.2026)
- **Dateien:** `packages/welt3d/src/avatar/AvatarRig3D.tsx` (`clipRef`, `hidePerson`), `apps/web/package.json`, `apps/web/src/lib/router.ts`, `apps/web/src/{consoleTabs.ts,screens.tsx}` (`ROUTES_WITHOUT_PLACE`, streng lazy), `apps/web/src/console/spielwiese/{playgroundCourse.ts,PlaygroundStage.tsx,ConsolePlayground.tsx,spielwiese.css}`, `apps/xr/package.json`, `apps/xr/src/{figures.ts,presence.ts,scene/Avatar.tsx,scene/Meet.tsx,App.tsx,styles.css}` (optionale Pass-`figur3d` mit Kenney-Rückfall), Tests `apps/web/test/spielwiese.test.ts`, `tests/xr-avatare.test.ts` sowie `scripts/welt-rauchtest.mjs`.
- **Prüfung:** `tests/konsole-routen.test.ts`, `apps/web/test/{spielwiese,consoleTabs}.test.ts`, `tests/xr-avatare.test.ts` und `scripts/welt-rauchtest.mjs` (Desktop + Handy-Touch, `KeyW`, `Space`, Touch-Stick & Sprung, 5 Kameras, `window.__worldContext`, `PERF_BUDGET`).

#### W4 – Echtzeit-Multiplayer `WorldNet` ([#1616](https://github.com/ichthys2k/brett-und-blatt/issues/1616), umgesetzt 16.12.2026)
- **Dateien:** `packages/welt3d/src/net/{transport.ts,protocol.ts,interpolation.ts,authority.ts,MeshHostTransport.ts}` (inkl. `pendingRtcSignals`-Pufferung & 5-s-Fallback-Frist), `packages/welt3d/src/light/{anim.ts,index.ts}`, `packages/welt3d/src/avatar/AvatarRig3D.tsx`, `packages/welt3d/src/index.ts`, `packages/welt3d/package.json`, `packages/rtc/src/mesh.ts` (`isReliableOpen` + kollisionsfreier Datenkanal-Erstaufbau), `packages/online/src/{protocol.ts,room.ts,index.ts}` (`world`, `worldPose`, `worldEvent`, `WORLD_POSE_INTERVAL_MS = 100`, `WORLD_EVENTS_PER_SECOND = 10`) + `docs/protokoll.schema.json` + `docs/protokoll.md`, `apps/server/src/index.ts` (Hibernation-Attachment `world`), `apps/web/src/lib/{online.ts,router.ts}`, `apps/web/src/console/{screens.tsx,spielwiese/{playgroundNet.ts,playgroundCourse.ts,ConsolePlayground.tsx,PlaygroundStage.tsx,spielwiese.css}}` (inkl. `connection.subscribe`-Sync & StrictMode-Schutz), Tests `packages/welt3d/test/welt3d-net.test.ts`, `packages/online/test/room.test.ts`, `tests/rtc-mesh.test.ts`, `apps/web/test/spielwiese.test.ts` sowie Mehrgeräte-Probe `scripts/welt-net-probe.mjs`.
- **Prüfung:** `tests/protokoll-schema.test.ts`, `tests/rtc-mesh.test.ts` (inkl. Glare-Vermeidung), `packages/online/test/room.test.ts`, `packages/welt3d/test/welt3d-net.test.ts` (Kompakt-Pose ~45 B, 90-ms-Interpolation & 150-ms-Extrapolationsgrenze, Host-Übergabe, TURN-only in öffentlichen Räumen, Early-Offer-Pufferung, `WorldMessageBudget`, Plausibilitätsprüfungen), `scripts/welt-rauchtest.mjs` und Mehrgeräte-Browser-Probe `scripts/welt-net-probe.mjs` (P2P Desktop + Handy, Nachzügler-Snapshot, Host-Wechsel, 10-Hz-WebSocket-Fallback).

#### W5 – Asset- & Voxel-Pipeline ([#1617](https://github.com/ichthys2k/brett-und-blatt/issues/1617), umgesetzt 16.12.2026)
- **Dateien:** `scripts/3d/aufbereiten.py` (`--voxel`, `--voxel-palette`, `compute_voxel_octree_depth`, `quantize_rgb_palette`, BVH-Farbbake in Vertex-Colors `Col`), `scripts/3d/erzeugen.mjs` (`--manifest`, `--filter`, `--dry-run`, `--voxel`, Sammel-Kontaktbogen + `scripts/3d/manifest-welten-beispiel.json`), `packages/welt3d/src/voxel/{generators.ts,atlas.ts,block-atlas.webp,block-atlas.json}`, Export in `packages/welt3d/src/light/index.ts`, `scripts/3d/atlas-bauen.mjs`, `docs/grafik/level-entwerfen.md`, Tests `packages/welt3d/test/welt3d-voxel-generators.test.ts` und `tests/welten-asset-pipeline.test.ts`.
- **Prüfung:** `welt3d-voxel-generators.test.ts` (alle 7 Generatoren deterministisch, ohne `three`/DOM/Z-Fighting, ≤ 3 Draw Calls in `BoxBuilder`; Atlas-Layout/UV-Helfer), `tests/welten-asset-pipeline.test.ts` (Block-Atlas `512×256` / `11,3 KB`, `atlas-bauen.mjs --pruefen`, `erzeugen.mjs --manifest --dry-run`, Python-Hilfen in `aufbereiten.py` + `py_compile`, `level-entwerfen.md`). Lokal auf `cornelius-desktop` mit RTX 5070/Blender zusätzlich `--voxel` & `--manifest` direkt an einem Roh-GLB prüfbar.

#### W6 – Pilotspiel 1: Jump'n'Run „Gipfelhüpfer“ ([#1618](https://github.com/ichthys2k/brett-und-blatt/issues/1618), umgesetzt 16.12.2026)
- **Dateien:** `packages/physik3d/src/WorldPhysics.tsx` (`setColliderEnabled`, `disabledColliderIds`), `packages/welt3d/src/avatar/AvatarRig3D.tsx` (`opacity`/`tintColor` für Bestzeit-Geister), `packages/worlds/gipfelhuepfer/` (`src/{meta,courses,ghost,riddles,net,world,index}.ts`, `src/ui/{WorldStage.tsx,index.tsx,gipfelhuepfer.css}`, `draft: true`, 4 Kurse mit W5-Voxel-Deko, Rätseltor via `deriveItems` + `<MathText />`, Koop-Schalter, Geist-Aufzeichnung), `apps/web/src/{lib/worlds.ts,lib/router.ts,console/consoleTabs.ts,console/screens.tsx,console/welten/ConsoleWorld.tsx}`, `scripts/welt-rauchtest.mjs`, `docs/spiele/gipfelhuepfer.md`.
- **Prüfung:** `worldContractChecks` + Kurs-/Geist-/Rätsel-/Netz-Tests in `packages/worlds/gipfelhuepfer/test/gipfelhuepfer.test.ts`, `apps/web/test/welten-route.test.ts`, `packages/physik3d/test/world-physics.test.ts`, `packages/welt3d/test/welt3d-anim-avatar.test.ts`, Bundle-Isolation sowie `node scripts/welt-rauchtest.mjs gipfelhuepfer` (Desktop + Handy + alle 4 Kurse unter `PERF_BUDGET`).

#### W7 – Pilotspiel 2: 3D-Aufbauspiel „Brezelbach 3D“ ([#1619](https://github.com/ichthys2k/brett-und-blatt/issues/1619), umgesetzt 16.12.2026)
- **Dateien:** `packages/tisch3d/{package.json,src/figures/FigureModel.tsx}` (schlanke `./catalog`- und `./figures`-Exporte, sauberes Material-Dispose), `packages/welt3d/src/net/MeshHostTransport.ts` (`setAllowBuild`, `isBuildAllowed`), `apps/web/src/{lib/worlds.ts,console/welten/ConsoleWorld.tsx}` (rein lesendes `brezelbachBuildings`), `packages/worlds/brezelbach-3d/` (`src/{meta,catalog,village,net,world,index}.ts`, `src/ui/{WorldStage.tsx,index.tsx,brezelbach-3d.css}`, `draft: true`, 19 Bau-Typen aus `tisch3d`-GLBs + W5-Voxeln, Baukasse + Kreativ, Dorfaufgaben mit `<MathText />`, `localStorage`-Persistenz, Online-Baurechte), `scripts/welt-rauchtest.mjs`, `docs/spiele/brezelbach-3d.md`.
- **Prüfung:** `worldContractChecks`, Katalog-/Bau-/Persistenz-/Baurechte-Tests in `packages/worlds/brezelbach-3d/test/brezelbach-3d.test.ts`, `packages/welt3d/test/welt3d-net.test.ts`, `apps/web/test/welten-route.test.ts`, Bundle-Isolation sowie `node scripts/welt-rauchtest.mjs brezelbach-3d` (Desktop + Handy + Bauen + Reload-Persistenz unter `PERF_BUDGET`).

#### W8 – Pilotspiel 3: Mini-Voxel-Welt „Klötzchenland“ ([#1620](https://github.com/ichthys2k/brett-und-blatt/issues/1620), umgesetzt 16.12.2026)
- **Dateien:** `packages/welt3d/src/voxel/{chunks.ts,greedyMesher.ts,mesher.worker.ts,ChunkMesh.tsx,voxelPhysics.ts}`, `packages/welt3d/src/avatar/{heldBlock.ts,AvatarRig3D.tsx}`, `packages/worlds/kloetzchenland/` (`draft: true`, `requiresServerSaveFeature: true`), `scripts/welt-rauchtest.mjs`, `docs/spiele/kloetzchenland.md`.
- **Prüfung:** `packages/welt3d/test/welt3d-voxel-engine.test.ts` (Greedy Mesher, Vertex-AO, Sync-Fallback, DDA-Raycast, AABB-Sweep, Deltas), `packages/worlds/kloetzchenland/test/kloetzchenland.test.ts` (`worldContractChecks`, Persistenz, Anti-Griefing), `apps/web/test/welten-route.test.ts`, Bundle-Isolation sowie `node scripts/welt-rauchtest.mjs kloetzchenland`.

#### W9 – Plattform-Einbindung & Schul-Freigaben ([#1621](https://github.com/ichthys2k/brett-und-blatt/issues/1621))
- **Dateien:** `apps/web/src/console/` (Rubrik „Welten & Abenteuer“, Lobby-Integration, `releaseDates.json`, `controllerGrades.json`), `apps/xr/` (Taverne-Portal), `packages/online/src/features.ts` (`welten-speichern`), `LegalTexts.tsx`.
- **Prüfung:** `corepack pnpm check`, `node scripts/konsole-gesamtprobe.mjs`, `node scripts/welt-rauchtest.mjs`, `apps/xr/test/leistung.mjs`.

---

## 10. Übergabe- & Arbeitsregeln für Gemini und Claude

### Start-Checkliste für jede Etappe (`W0`–`W9`)
1. `git pull` auf `main`; prüfen, ob die gewünschte Etappe wirklich `status: Ready` hat (und alle `blocked-by`-Vorgänger in `status: Done` oder geprüft sind) und noch kein `🔒`-Kommentar vorliegt.
2. Eigenen Zweig anlegen: `git switch -c <agent>/w<nr>-<kurzname> origin/main` (z. B. `claude/w0-welt3d-kern` oder `gemini/w1-steuerung`).
3. Im Issue mit `🔒 Übernehme ich: <Agent/Konto>, Zweig <zweig> — <UTC>` reservieren und Label auf `status: In progress` stellen (nie Assignees setzen).
4. Umsetzen gemäß Abschnitt „Fertig, wenn“ im Issue und den Verträgen hier; nach Änderungen `corepack pnpm check` sowie die etappenspezifischen Browser-/XR-Proben ausführen und im Browser prüfen.
5. Eigenen Zweig pushen (`git push -u origin HEAD`), PR gegen `main` mit `Refs #<Nr>` (nie `Fixes`/`Closes`!) öffnen, im Issue zusammenfassen + `status: Review` setzen. **Nie selbst nach `main` mergen oder pushen** – das geschieht nur auf Cornelius' ausdrückliches Wort „deploy“.

### Die 10 wichtigsten Brett-&-Blatt-Fallstricke (vor dem Commit prüfen!)
1. **Immer `corepack pnpm …`** benutzen (`pnpm` ist nicht überall im PATH) und **keine** `minimumReleaseAgeExclude`-Ausnahmen in `pnpm-workspace.yaml` eintragen. Neue Drittpakete sofort in `THIRD_PARTY.md` nachtragen.
2. **Commit-Adresse prüfen:** Immer `Cornelius Lipponer <855814+ichthys2k@users.noreply.github.com>`, sonst scheitert `scripts/commit-adresse-pruefen.sh` in der CI.
3. **Emoji-Ratsche = 0 (`tests/emoji-frei.test.ts`):** Keine neuen freien Emoji in Code/UI schreiben! Immer `<Icon name="…" />` aus `packages/ui/src/icons/` verwenden.
4. **Konsolen-UI & Dialoge:** Niemals `window.confirm`/`alert`/`prompt` nutzen – immer `askConfirm`/`askAlert`/`askText`. Aktionsknöpfe tragen `bub-game-button`, eigene Fenster `bub-game-panel`. Jede neue Route braucht einen Eintrag in `apps/web/src/console/consoleTabs.ts` und `screens.tsx` (`tests/konsole-routen.test.ts`).
5. **Lazy-Grenzen & PWA-Precache:** Weder `three` noch `@dimforge/rapier3d-compat` dürfen im Hauptbundle von `apps/web` landen; in `apps/web/vite.config.ts` (`globIgnores` + `runtimeCaching`) prüfen.
6. **Protokoll-Schema (`W4`, `W9`):** Nach jeder Änderung an `packages/online/src/protocol.ts` zwingend `node scripts/protokoll-schema.mjs` ausführen (`tests/protokoll-schema.test.ts`).
7. **Originale & Klänge gehören nur in die privaten Repos:** 3D-Originale/Texturen nach `../brett-und-blatt-grafik/originale/` (via `scripts/3d/uebernehmen.mjs`), MP3s nach `../brett-und-blatt-klaenge` – niemals ins öffentliche Repo kopieren.
8. **Kinderregeln & Datenschutz (`#1359`):** Kein reales Geld, kein Schaden/Blut/Tod (stattdessen `heimlaufen`/Rücksprung), keine freien Textchats mit Fremden, öffentliche Runden via TURN-only, serverseitige Nutzerwelten hinter `FREIGABEN`-Schalter in `packages/online/src/features.ts`.
9. **Leistungsbudgets einhalten:** `PERF_BUDGET` (72 FPS Quest / 60 FPS Handy, ≤ 150k Dreiecke, ≤ 100 Draw Calls, ≤ 4 Lichter je Ansicht), `prefers-reduced-motion` respektieren.
10. **Abschluss-Doku:** Bei jeder abgeschlossenen Etappe den Stand hier in `docs/spiele/welten-engine.md` und oben in `docs/CHRONIK.md` auf demselben Arbeitszweig nachtragen.
