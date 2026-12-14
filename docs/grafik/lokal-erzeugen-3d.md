# 3D-Spielfiguren lokal erzeugen (ComfyUI + TRELLIS.2 + Blender)

Seit 8.12.2026 (P3, #1457) erzeugt eine lokale Pipeline auf `cornelius-desktop` (RTX 5070 12 GB, ComfyUI 0.47.0, Blender) aus einem gemalten Vorlagebild fertige, leichte 3D-Spielfiguren (GLB ≤ 150 KB, LOD0 ≤ 3 000 Dreiecke) für Web-3D und VR.

## Was wo liegt

| Schritt / Werkzeug | Lizenz | Wo / Datei |
| --- | --- | --- |
| 1. Vorlagebild: FLUX.2 [klein] 4B Base + Stil-LoRA `bub-stil` | Apache-2.0 | [`docs/grafik/comfyui-flux2-klein-base-4b-stil-lora.json`](comfyui-flux2-klein-base-4b-stil-lora.json) |
| 2. Freistellen: BiRefNet (`birefnet.safetensors`) | MIT | [`docs/grafik/comfyui-birefnet-freistellen.json`](comfyui-birefnet-freistellen.json) (auch im TRELLIS.2-Workflow enthalten) |
| 3. Bild → 3D: TRELLIS.2 (`trellis_2_int8_convrot.safetensors` + Shape/Texture-VAE + DINOv3) | MIT | [`docs/grafik/comfyui-trellis2-bild-zu-3d.json`](comfyui-trellis2-bild-zu-3d.json) |
| 4. Aufbereiten + 8-Ansichten-Drehteller: Blender headless | GPL-3.0 | [`scripts/3d/aufbereiten.py`](../../scripts/3d/aufbereiten.py) |
| 5. Varianten-Erzeugung + Kontaktbogen | AGPL-3.0 | [`scripts/3d/erzeugen.mjs`](../../scripts/3d/erzeugen.mjs) |
| 6. Verdichten & Übernehmen (`@gltf-transform/core`, `meshoptimizer`, ImageMagick) | MIT | [`scripts/3d/uebernehmen.mjs`](../../scripts/3d/uebernehmen.mjs) |
| Originale (Vorlagebild, Roh-GLB, `.blend`) | privat | `../brett-und-blatt-grafik/originale/3d/<satz>/<name>/` |
| Fertige Figuren + Katalogliste (öffentlich) | CC BY-SA 4.0 / CC0 | `packages/tisch3d/src/figures/modelle/<satz>/<name>.glb`, `packages/tisch3d/src/figures/modelle.json` |

**Wichtig zur Modellwahl:**
- Für das Freistellen wird **BiRefNet (MIT)** verwendet – **nicht** RMBG-2.0 (nur nicht-kommerziell).
- Für Bild → 3D wird **TRELLIS.2 (MIT)** verwendet – **nicht** Hunyuan3D (Lizenz gilt nicht in der EU).

## Lizenzregel (entschieden 7.12.2026, #1457)

- **Selbst erzeugte 3D-Modelle** (`quelle: "eigen:…"`) stehen unter **CC BY-SA 4.0** mit Herkunftseintrag (Autor, verwendete Werkzeuge, Datum).
- **Fremdmodelle** (`quelle: "https://…"`) bleiben ausnahmslos **CC0-1.0**.
- Geprüft durch `tests/3d-figuren.test.ts` (Spielfiguren) und `tests/xr-modelle.test.ts` (VR-Taverne).

## Ablauf Schritt für Schritt

### 1. Varianten erzeugen und Kontaktbogen bauen

ComfyUI muss lokal laufen (`/mnt/SSD/code/comfyui/start-brett-und-blatt.sh` auf `127.0.0.1:8188`). Danach erzeugt ein Aufruf 3 Varianten inklusive Blender-Aufbereitung, 8-Ansichten-Drehteller, Vorschau-Verdichtung und Kontaktbogen:

```bash
node scripts/3d/erzeugen.mjs \
  --satz ludo \
  --name kegel \
  --titel "Spielfigur Kegel (Nicht ärgern!)" \
  --varianten 3 \
  --hoehe 0.045 \
  --kollision zylinder \
  --prompt "bubstil, handcrafted turned wooden classic board game pawn piece ..."
```

Ergebnis liegt in `grafik-roh/3d/<satz>/<name>/` (nicht eingecheckt):
- `v<n>-vorlage.png` – Vorlagebild (FLUX.2 Base + `bub-stil`)
- `v<n>-roh.glb` – Rohmodell aus TRELLIS.2
- `v<n>.blend` – aufbereitete Blender-Szene (Fußpunkt im Ursprung, Maßstab in Metern, geglättete Normalen)
- `v<n>-lod0.glb` / `v<n>-lod1.glb` – reduzierte Geometrie (LOD0 ≤ 3 000, LOD1 ≤ 800 Dreiecke)
- `v<n>.meta.json` – Dreiecke, Maße und berechnete Kollisionsform (`cylinder`, `capsule` oder `convex` ≤ 64 Punkte)
- `v<n>-drehteller.png` – 4×2-Kontaktbogen aus 8 Ansichten
- `kontaktbogen.html` – Übersicht aller Varianten mit Zeit, VRAM, Dreiecken und Zielgröße

Vorhandene Zwischenschritte werden beim erneuten Aufruf übersprungen.

### 2. Auswahl durch Cornelius

Vor der Übernahme immer anhalten und Cornelius den Kontaktbogen samt Kennzahlen zeigen.

### 3. Gewählte Variante übernehmen

```bash
node scripts/3d/uebernehmen.mjs \
  --satz ludo \
  --name kegel \
  --variante 1 \
  --titel "Spielfigur Kegel (Nicht ärgern!)"
```

`uebernehmen.mjs`:
1. Prüft zuerst, ob das private Repo `../brett-und-blatt-grafik/originale` existiert (sonst Abbruch).
2. Verdichtet LOD0 (und optional LOD1) mit `@gltf-transform/core`, `meshoptimizer` (`EXT_meshopt_compression`) und WebP-Texturen (`EXT_texture_webp`, ≤ 512 px) auf **≤ 150 KB** (bei Bedarf automatische Qualitätsstufe 78 → 68 → 55).
3. Prüft die Budgets (≤ 150 KB, ≤ 3 000 Dreiecke) und schreibt das GLB nach `packages/tisch3d/src/figures/modelle/<satz>/<name>.glb`.
4. Kopiert Vorlagebild, Roh-GLB und `.blend` ins private Repo unter `originale/3d/<satz>/<name>/`.
5. Aktualisiert `packages/tisch3d/src/figures/modelle.json` und `THIRD_PARTY.md`.

Im Anschluss im privaten Grafik-Repo committen und pushen und im Hauptrepo `corepack pnpm exec vitest run tests/3d-figuren.test.ts` ausführen.

## Budget-Grenzen je Spielfigur

| Kennzahl | Ziel / Limit |
| --- | --- |
| LOD0 Dreiecke | ≤ 3 000 |
| LOD1 Dreiecke | ≤ 800 |
| Textur | ≤ 512 × 512 px, WebP (`EXT_texture_webp`) |
| Dateigröße (GLB verdichtet) | ≤ 150 KB (`EXT_meshopt_compression`) |
| Fußpunkt | exakt `y = 0` (glTF), zentriert in X/Z |
| Kollisionsform | Zylinder, Kapsel oder konvexe Hülle ≤ 64 Punkte |

## Gemessene Probe (8.12.2026: Kegel für *Nicht ärgern!*)

Erster Durchlauf auf `cornelius-desktop` (RTX 5070 12 GB, ComfyUI 0.47.0, Blender 5.3.0) mit 3 Varianten (`ludo/kegel`, Zielhöhe `0,045 m`, Kollision `cylinder`):

| Variante | Seed | Zeit Bild | Zeit TRELLIS.2 | Zeit Blender | Peak-VRAM | Dreiecke (Roh → LOD0 / LOD1) | GLB-Größe |
| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| v1 | 101 | 126,7 s | 258,2 s | 4,0 s | 11,4 GB | 49 998 → 2 600 / 700 | 53,5 KB |
| **v2 (gewählt)** | 118 | 217,1 s | 268,6 s | 3,8 s | 11,4 GB | 50 000 → **2 600** / 700 | **47,4 KB** |
| v3 | 135 | 363,0 s | 207,7 s | 4,0 s | 11,4 GB | 49 994 → 2 600 / 700 | 50,7 KB |

Erfahrungen aus der Probe:
- `RemeshMesh` in ComfyUI 0.47.0 verlangt zusätzlich `sign_mode.fill` und `sign_mode.qef`.
- In Blender müssen vor/nach `DECIMATE` importierte Custom-Split-Normals gelöscht (`customdata_custom_splitnormals_clear`) und Normalen konsistent nach außen ausgerichtet werden; bei kleinen Figuren (`0,045 m`) muss `cam_data.clip_start` auf `≤ 0,002 m` gesetzt werden, sonst schneidet Blenders Standard-Near-Clip (`0,1 m`) die Vorderseite weg.

- **Grafikspeicher bei langen Läufen (10.12.2026, Kulissen #1498):** Nach einigen Stunden Dauerbetrieb scheitert TRELLIS.2 an `OutOfMemoryError`, obwohl PyTorch nur etwa 7 GB belegt: Der Speicher ist zersplittert. Abhilfe: ComfyUI mit `PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True /mnt/SSD/code/comfyui/start-brett-und-blatt.sh` starten und bei vielen Motiven zwischendurch neu starten. `erzeugen.mjs` gibt vor jedem 3D-Schritt Modelle frei (`/free`) und versucht es bei vollem Speicher ein zweites Mal (kleiner als 1024 lässt TRELLIS.2 die Auflösung nicht zu). Scheitert dieselbe Variante immer wieder beim Schritt `VaeDecodeShapeTrellis`, ist das Vorlagebild zu kleinteilig (viele kleine Teile wie Münzen, Brezeln, Kristalle, Netze; über etwa 30 000 belegte Voxel): Vorlagebild beiseitelegen und mit einer Beschreibung aus wenigen, großen, kompakten Formen neu erzeugen. Große kompakte Formen (Truhe, Fels) füllen das Raster ebenfalls stark; mehr Rand ums Objekt (`pad_factor` 1,6 statt 1,1 im Knoten `ImageCropToMask`) passt zwar in den Speicher, aber TRELLIS.2 macht aus dem Rand eine flache Bodenplatte unter dem Modell – unbrauchbar. Dann lieber weitere Varianten (anderer Seed) erzeugen. Eine 3D-Vorschau im Browser belegt zusätzlich Grafikspeicher und sollte während der Erzeugung geschlossen sein.
