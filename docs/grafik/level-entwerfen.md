# Level-, Voxel- & 3D-Asset-Bau für Echtzeit-Welten (`W5`)

Stand: 16.12.2026 (`#1611`, `W5 #1617`). Dieser Leitfaden bündelt die fünf Asset-Quellen für 2.5D/3D-Welten, die Blender-Level-Konventionen (`LevelLoader`), Lightmap-Baking, die lokale `--voxel`- und `--manifest`-Pipeline auf `cornelius-desktop` (RTX 5070), lizenzsauberen CC0-Import sowie den sinnvollen Umgang mit Google AI Studio / XR Blocks.

---

## 1. Wann welche der 5 Asset-Quellen?

| Quelle | Einsatz | Token-/Größen-Profil | Werkzeug / Ort |
|---|---|---|---|
| **1. `packages/figur3d`** | Alle Spielerfiguren, NPCs, Wirte, Händler, Passtiere | **0 KB Download**, ~20 Tokens je Preset, 98 Clips sofort nutzbar | `packages/engine/src/player-figure*.ts`, `AvatarRig3D` |
| **2. Prozedurale Voxel-Generatoren** | Bäume, Blumen, Felsen, Zäune, Wolken, Fachwerkhäuser, Podest-Blöcke | **0 KB Assets**, deterministisch über `seed`, 1–3 Draw Calls (`BoxBuilder`) | `packages/welt3d/src/voxel/generators.ts` |
| **3. Kompakte `BoxBuilder`-Baupläne** | Einzelne Spiel-Requisiten (Wegweiser, Laterne, Stern, Sprungfeder, Tor) | ~150 Tokens im Code, Toon-Material + optional Glow | `packages/welt3d/src/voxel/BoxBuilder.ts` |
| **4. Lokale Pipeline (RTX 5070)** | Hero-Props (Dorfbrunnen, Truhe, Fass), Voxel-Umbau (`--voxel`), Block-Atlas, Lightmaps | **0 Cloud-Tokens**, Nacht-Batch (`--manifest`), ≤ 150 KB/GLB | `scripts/3d/{erzeugen,atlas-bauen,uebernehmen}.mjs`, `aufbereiten.py` |
| **5. CC0-Baukästen** | Modulare Natur-, Mittelalter- und Dungeon-Teile | **CC0-1.0**, sofort einbindbar über Übernahmeskripte | `scripts/3d/uebernehmen.mjs`, `scripts/xr/{modell,textur}-uebernehmen.mjs` |

---

## 2. Blender als Level-Editor (`LevelLoader` + `WorldPhysics`)

Statt einen eigenen Web-Level-Editor zu pflegen, entsteht jedes 3D-Level direkt in Blender und wird als meshopt-komprimiertes GLB mit `LevelLoader` (`packages/welt3d/src/level/LevelLoader.tsx`) geladen.

### Maßstab & Ausrichtung
- **Koordinaten:** `1 Blender-Einheit = 1 Meter`. Figuren (`figur3d`) sind je nach Statur ca. `1,5–1,75 m` groß, Stufen bis `0,35 m` nimmt `CharacterController` per `autostep` automatisch.
- **Standfläche & Export:** glTF exportiert automatisch mit **Y oben** (`export_yup=True`). Bodenhöhe des Hauptplatzes auf `0 m` legen, vor dem Export alle Objekt-Transformationen anwenden (`Ctrl+A` → *Rotation & Scale* bzw. *All Transforms*).
- **Kein Z-Fighting:** Niemals deckende Zierleisten oder Nachbarblöcke mit exakt identischer Oberkante (`topY`) ineinander ragen lassen; Deckplatten bündig und untere Sockel leicht eingezogen modellieren (wie `voxelPlatform` oder `buildPlaygroundTerrainBoxes` in der Spielwiese).

### Verbindliche Namenskonventionen (`levelConventions.ts`)

`parseLevelNodeName` (`packages/welt3d/src/light/levelConventions.ts`) erkennt Präfixe unabhängig von Groß-/Kleinschreibung und entfernt Blenders `.001`-Suffixe automatisch:

| Präfix in Blender | Rolle im Spiel | Hinweise |
|---|---|---|
| `col_box_<name>` | Quader-Collider (`WorldPhysics`) | Achsparallele Quader; im Spiel unsichtbare reine Kollision oder einfacher Bodenblock. |
| `col_mesh_<name>` | TriMesh-Collider | Für schräge Rampen (`<= 35°` begehbar) und gewölbte Hänge; Dreiecksanzahl knapp halten. |
| `spawn_<tag>` | Startpunkt (`spawn_haupt`) | `Empty` oder kleines Hilfsobjekt; Rotation um Z (Blender) bestimmt die Start-Blickrichtung (`yaw`). |
| `goal_<tag>` | Ziel-Sensor | Wird zu `WorldSensorSpec` (`kind: 'goal'`). |
| `trigger_<typ>_<tag>` | Interaktiver Sensor | Unterstützte `<typ>`-Werte: `goal`/`ziel`, `checkpoint`/`sicherung`, `spring`/`sprungfeder`/`feder`, `hazard`/`gefahr`/`wasser`/`grube`, `collectible`/`sammel`/`stern`/`muenze`, `gate`/`lerntor`/`raetseltor`/`tor` (sonst generisch `trigger`). |
| `plat_<pfad>_<tag>` | Bewegte Plattform | `plat_pingpong_*` bewegt sich deterministisch per `sampleMovingPlatform` und nimmt den Spieler samt Bodenhaftung mit. |
| `deco_<name>` | Reine Deko | Keine Physik-Kollision (Büsche, Schilder, Fahnen im Hintergrund). |
| `light_<name>` | Punktlicht | Zählt gegen `LEVEL_LIGHT_BUDGET = 4`; überzählige Lichter werden verworfen + gewarnt. |
| *(ohne Präfix)* | Sichtbare Geometrie (`visual`) | Rendert normal als Level-Mesh; braucht ggf. separaten `col_box_`/`col_mesh_`-Collider. |

### Leistungs- & Größenbudgets (`PERF_BUDGET`)

- **Lichter:** maximal **4 aktive Lichter** je Szene (`LEVEL_LIGHT_BUDGET`).
- **Dreiecke:** höchstens **150 000** je Szene (`LEVEL_TRIANGLE_BUDGET`), einzelne Props **≤ 3 000 Dreiecke** (LOD0) bzw. **≤ 800** (LOD1).
- **Draw Calls:** höchstens **100** (`LEVEL_DRAWCALL_BUDGET`) — identische Meshes zusammenfassen (`BoxBuilder` `merged`/`instanced` oder Block-Atlas).
- **Dateigröße:** jedes GLB mit `meshoptimizer` + `EXT_texture_webp` verdichten (`≤ 150 KB` für Props; Level-GLBs schlank halten).

---

## 3. Lightmaps backen (Handy- & Quest-freundliches Licht)

Echtzeit-Shadow-Maps sprengen auf Handys und der Quest 3 leicht das Frame-Budget. Für feste Level-Inseln wird stattdessen weiches indirektes Licht in **Blender Cycles** in einen separaten UV-Kanal (`UVMap_Licht`) gebacken — genau nach dem erprobten Muster der VR-Taverne (`scripts/xr/licht-backen.mjs` und `scripts/xr/licht-backen.py`):

1. **Zweiten UV-Satz anlegen:** Alle statischen Level-Meshes vereinigen oder sauber entpacken (`Lightmap Pack`, ausreichend Margin ≥ `4 px`).
2. **Mit Cycles backen:** `DIFFUSE` (nur Direct + Indirect Lighting ohne Color) in eine **RGBM-komprimierte 1024×1024 WebP-Textur** backen (Faktor `faktor` mit speichern, damit Helligkeiten `> 1.0` erhalten bleiben).
3. **Im Shader einhängen:** Das gebackene WebP wird als `lightMap` (`lightMapIntensity`) auf das Level-Material gelegt — so bleibt das gesamte Level mit nur **1–3 Lichtern** plastisch ausgeleuchtet und hält 60/72 FPS stabil.

---

## 4. Lokale 3D-, Voxel- & Atlas-Pipeline (`cornelius-desktop`, RTX 5070)

Voraussetzung auf `cornelius-desktop`: ComfyUI (`PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True /mnt/SSD/code/comfyui/start-brett-und-blatt.sh`), Blender im `PATH`, ImageMagick (`magick`) und das private Grafik-Repo unter `../brett-und-blatt-grafik`.

### 4a) Voxel-Umbau per Blender `--voxel` (`scripts/3d/aufbereiten.py`)
Wandelt beliebige `bub-stil`- oder TRELLIS.2-GLBs lokal und mit **0 LLM-Tokens** in klare Block-Props um:

```bash
blender -b -P scripts/3d/aufbereiten.py -- \
  --eingabe grafik-roh/3d/welten/dorfbrunnen/v1-roh.glb \
  --ausgabe grafik-roh/3d/welten/dorfbrunnen/v1-lod0.glb \
  --meta grafik-roh/3d/welten/dorfbrunnen/v1.meta.json \
  --hoehe 1.4 \
  --lod0 2400 \
  --voxel 0.05 \
  --voxel-palette 20 \
  --kollision zylinder
```

- Wendet nach Maßstab-Normalisierung `REMESH(mode='BLOCKS')` (Octree-Tiefe automatisch aus Objektgröße ÷ `--voxel`) + `DECIMATE(PLANAR)` an, sodass gerade Kanten erhalten bleiben.
- Greift je Voxel-Fläche per `BVHTree` die nächste Quellfarbe (Textur + UV oder BSDF-Grundfarbe) ab, quantisiert per Median-Cut auf `--voxel-palette` Farben in ein einziges `Col`-Vertex-Color-Attribut (texturlos → extrem kleine GLBs) und schaltet auf Flat Shading.

### 4b) Nacht-Batch über `--manifest` (`scripts/3d/erzeugen.mjs`)
Erzeugt mehrere Props hintereinander ohne Aufsicht, entlädt zwischen den Motiven ComfyUI-Modelle (`/free`) und fängt Einzelfehler sauber ab:

```bash
# Trockenlauf (prüft Auftragsliste ohne ComfyUI):
node scripts/3d/erzeugen.mjs --manifest scripts/3d/manifest-welten-beispiel.json --dry-run

# Nachtlauf auf der RTX 5070:
node scripts/3d/erzeugen.mjs --manifest scripts/3d/manifest-welten-beispiel.json

# Einzelne Motive aus dem Manifest nachziehen:
node scripts/3d/erzeugen.mjs --manifest scripts/3d/manifest-welten-beispiel.json --filter dorfbrunnen,schatztruhe
```

Morgens liegen je Motiv die Varianten unter `grafik-roh/3d/<satz>/<name>/kontaktbogen.html` sowie eine Gesamtübersicht unter `grafik-roh/3d/<manifest-name>/kontaktbogen.html`. Nach Wahl durch Cornelius wird wie gewohnt übernommen:

```bash
node scripts/3d/uebernehmen.mjs --satz welten --name dorfbrunnen --variante 1 --titel "Brezelbacher Dorfbrunnen"
```

*(Tipp aus [`docs/grafik/lokal-erzeugen-3d.md`](lokal-erzeugen-3d.md): Bei langen Nachtläufen `PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True` setzen und offene Browser-3D-Vorschauen schließen, damit 12 GB VRAM nicht fragmentieren.)*

### 4c) Kachelbarer Block-Textur-Atlas (`scripts/3d/atlas-bauen.mjs`)
Packt die 8 Grundblöcke (`gras`, `erde`, `pflaster`, `fachwerk`, `dachziegel`, `holz`, `wasser`, `stein`) aus `packages/tisch3d/src/texturen/`, optionalen eigenen Kacheln (`--quelle <ordner>`) und nahtlosen Prozedural-Mustern in eine einzige `512 × 256 px` WebP-Datei samt UV-Manifest (`packages/welt3d/src/voxel/block-atlas.{webp,json}`) mit 4 px gewrapptem Rand:

```bash
node scripts/3d/atlas-bauen.mjs
node scripts/3d/atlas-bauen.mjs --pruefen
```

Im Code liefert `@brett-und-blatt/welt3d/light` mit `computeBlockAtlasLayout`, `getBlockTileUv` und `uvRectForQuad` passende UVs — damit zeichnet später ein kompletter Voxel-Chunk (`W8`) alle Blockarten in **1 Draw Call**.

### 4d) Prozedurale Voxel-Generatoren (`packages/welt3d/src/voxel/generators.ts`)
Für Bäume, Blumen, Felsen, Zäune, Wolken, Fachwerkhäuser und Podeste braucht kein Asset heruntergeladen werden:
`voxelTree`, `voxelFlower`, `voxelRock`, `voxelFence`, `voxelCloud`, `voxelHouse` und `voxelPlatform` liefern rein deterministische `VoxelBlueprint`-Baupläne über `seed` (ohne `three`/DOM/`Math.random`) direkt für `buildVoxelBlueprint`.

---

## 5. CC0-Import & Lizenzhygiene

- **Zulässige Lizenzen:**
  - Fremde 3D-Modelle und Kacheltexturen (z. B. **Kenney** Platformer/Nature/Fantasy, **Quaternius**, **Poly Haven**): ausnahmslos **`CC0-1.0`** (`quelle: "https://…"`). Keine Modelle mit `CC BY` ohne ausdrückliche Freigabe und keine nicht-kommerziellen Quellen.
  - Selbst erzeugte Modelle (`quelle: "eigen:…"`): **`CC BY-SA 4.0`** (oder `CC0-1.0`), mit Originalen (`Vorlage`, `Roh-GLB`, `.blend`) im **privaten** Repo `../brett-und-blatt-grafik/originale/3d/<satz>/<name>/`.
- **Übernahme-Skripte (nie Dateien manuell ohne Eintrag kopieren!):**
  - Spielfiguren / Props: `node scripts/3d/uebernehmen.mjs …` (prüft Budget, schreibt `THIRD_PARTY.md` & JSON, archiviert Originale).
  - VR-Modelle: `node scripts/xr/modell-uebernehmen.mjs <glb> --name … --lizenz CC0-1.0 …`
  - Texturen: `node scripts/xr/textur-uebernehmen.mjs <ordner> --name … --lizenz CC0-1.0`
- **Automatische Prüfungen:** `tests/3d-figuren.test.ts`, `tests/xr-modelle.test.ts`, `tests/welten-asset-pipeline.test.ts`.

---

## 6. Google AI Studio / XR Blocks als externer Prototyp-Spielplatz

Die **XR Blocks** in Google AI Studio eignen sich gut zum schnellen **Brainstormen und Skizzieren von Interaktions- und Voxel-Ideen**, bleiben für *Brett & Blatt* aber strikt ein **externer Ideen-Spielplatz**:

- **Was wir nutzen:** Spielmechanik-Ideen, Kamera-Gefühl testen und das von dort inspirierte Muster `window.__worldContext` für Agenten-Proben (`scripts/welt-rauchtest.mjs`).
- **Was wir ausdrücklich NICHT übernehmen:** Kein `xrblocks`-SDK, keine Google-AI-Studio-Laufzeitbibliotheken oder Cloud-API-Abhängigkeiten im Repo. Alle Produktiv-Welten laufen auf unserem schlanken, datensparsamen Open-Source-Stack (`three.js` + `@react-three/fiber` + `@react-three/xr` + Rapier + lokale/prozedurale Assets).
