# Bilder lokal erzeugen (ComfyUI + FLUX.2 [klein] 4B)

Seit 5.12.2026 (Refs #786) gibt es auf dem Desktop `cornelius-desktop` eine **kostenlose, lokale Bilderzeugung** als Alternative zu Gemini und Canva. Sie läuft vollständig auf der eigenen Grafikkarte; es fallen keine API-Kosten an und keine Prompts verlassen den Rechner.

> **Stand (6.12.2026, #1418):** `scripts/grafik/erzeugen.mjs --anbieter=comfyui` erzeugt ganze Manifeste über dieses ComfyUI (Abschnitt „Mit erzeugen.mjs“). Die Angaben zur API weiter unten braucht man nur noch für eigene Aufrufe.

## Was wo liegt

| Was | Wo |
| --- | --- |
| ComfyUI (Programm, eigener Git-Klon) | `/mnt/SSD/code/comfyui` – **außerhalb** dieses Repos |
| Python-Umgebung (venv) mit PyTorch (CUDA 13.0) | `/mnt/SSD/code/comfyui/.venv` |
| Startskript | `/mnt/SSD/code/comfyui/start-brett-und-blatt.sh` |
| Bildmodell | `/mnt/SSD/code/comfyui/models/diffusion_models/flux-2-klein-4b.safetensors` (7,8 GB) |
| Text-Encoder (Qwen3 4B) | `/mnt/SSD/code/comfyui/models/text_encoders/qwen_3_4b.safetensors` (8,0 GB) |
| VAE | `/mnt/SSD/code/comfyui/models/vae/flux2-vae.safetensors` (0,3 GB) |
| Ausgaben der Weboberfläche | `/mnt/SSD/code/comfyui/output/` |
| Workflow (API-Format) | [`docs/grafik/comfyui-flux2-klein-4b.json`](comfyui-flux2-klein-4b.json) |

> **Ort (seit 14.12.2026):** ComfyUI liegt fest auf der 4-TB-SSD unter `/mnt/SSD/code/comfyui`, nicht mehr in `~/code` (dort synchronisiert Synology Drive; ein Symlink wird vom NAS überschrieben). Skripte lesen den Ordner aus `COMFYUI_DIR` (Standard `/mnt/SSD/code/comfyui`).

Modelle und erzeugte Bilder gehören **nie** ins Repo. Rohbilder für ein Paket kommen wie gewohnt nach `grafik-roh/<manifest>/<motiv>/v1.png`, Originale nur ins private Repo `brett-und-blatt-grafik` (siehe [`grafik-erzeugen.md`](../../.agent/workflows/grafik-erzeugen.md)).

## Modell und Lizenz

- **FLUX.2 [klein] 4B** von Black Forest Labs, Modellseite `huggingface.co/black-forest-labs/FLUX.2-klein-4B`, **Lizenz Apache-2.0** (geprüft am 5.12.2026: `LICENSE.md` dort ist der Apache-2.0-Text, Modellkarte `license: apache-2.0`, kein Zustimmungsformular, keine Anmeldung nötig). Erzeugte Bilder dürfen damit auch unter CC BY-SA 4.0 veröffentlicht werden.
- Die Dateien stammen aus dem für ComfyUI zerlegten Paket `huggingface.co/Comfy-Org/Flux-2-Klein-4B` (ebenfalls Apache-2.0, `split_files/…`).
- **Nicht** verwenden: FLUX.2 [klein] **9B** und FLUX.2 [dev] – beide nur für nicht-kommerzielle Nutzung lizenziert.
- Klein 4B ist ein **destilliertes** Modell: 4 Schritte, CFG 1, kein negativer Prompt (unerwünschte Dinge also nicht als „Avoid: …“ erwarten, sondern das Motiv positiv beschreiben). Daneben gibt es `flux-2-klein-base-4b` (nicht destilliert, etwa 20 Schritte, CFG 5) – derzeit nicht geladen.
- In `THIRD_PARTY.md` als Modell „FLUX.2 [klein] 4B (lokal), <Monat Jahr>“ eintragen.

## Starten

```bash
/mnt/SSD/code/comfyui/start-brett-und-blatt.sh
```

ComfyUI lauscht dann **nur auf `127.0.0.1:8188`** (nicht im Netz erreichbar). Die Weboberfläche liegt unter http://127.0.0.1:8188; dort lässt sich die Workflow-Datei auch per „Workflow → Öffnen“ laden. Beenden mit Strg+C.

Hardware (Desktop): RTX 5070 mit 12 GB VRAM, 78 GB RAM. Bild- und Textmodell passen nicht gleichzeitig in den Grafikspeicher; ComfyUI lagert den Text-Encoder nach dem Kodieren selbst in den Arbeitsspeicher aus. Ein Bild 1024 × 1024 dauert nach dem ersten Laden etwa **3 Sekunden**; das erste Bild nach dem Start etwa 30 Sekunden, weil die 16 GB Modelle von der Platte geladen werden (gemessen 5.12.2026, ComfyUI 0.47.0, PyTorch 2.14.1+cu130).

## Mit erzeugen.mjs (Manifeste)

```bash
node scripts/grafik/erzeugen.mjs scripts/grafik/manifeste/<name>.json --anbieter=comfyui [--varianten=3] [--nur=a,b]
node scripts/grafik/kontaktbogen.mjs scripts/grafik/manifeste/<name>.json --anbieter=comfyui
```

- Ablage wie bei Gemini: `grafik-roh/<manifest>/<motiv>/v<n>.png`, daneben `v<n>.json` mit Zufallszahl, Größe, Prompt und Rechenzeit (zum Nachstellen; der Kontaktbogen beschriftet die Bilder damit als „ComfyUI“). Vorhandene Varianten werden übersprungen, ein Abbruch setzt also beim nächsten Aufruf fort.
- **Größe** aus `format` des Motivs bzw. Manifests: etwa 1 Megapixel, Breite und Höhe auf Vielfache von 16 gerundet (4:5 → 912 × 1152, 1:1 → 1024 × 1024, 16:9 → 1360 × 768). `--megapixel=2` für größere Bilder (dauert länger).
- **Zufallszahl** je Variante neu; `--seed=<n>` gibt v1 die Zahl n, v2 n + 1 usw.
- **Prompt** = `stil` + `prompt`. Der „Avoid“-Teil (`ohne`) bleibt weg (siehe unten), die Ausgabe weist darauf hin. Referenzbilder aus `referenzen` gehen nicht mit; den Stil trägt allein der Prompt.
- **Adresse** aus `COMFYUI_URL` (Standard `http://127.0.0.1:8188`). Läuft ComfyUI nicht oder fehlt das Modell, bricht das Skript vor dem ersten Bild mit einer klaren Meldung ab.
- **Gemeinsame Warteschlange:** Andere Sitzungen (z. B. Videos mit `bewegen.mjs`) reihen sich in dieselbe Warteschlange ein; das Skript meldet wartende Aufträge und wartet bis zu 30 Minuten je Bild. Große Manifeste in Chargen (`--nur`) erzeugen, damit andere dazwischen drankommen.

## Über die API erzeugen

Die Workflow-Datei ist im **API-Format** (Knoten-ID → `class_type` + `inputs`). Für ein Bild:

1. Workflow laden, Prompt in Knoten **`4`** (`inputs.text`) einsetzen, Zufallszahl in Knoten **`9`** (`inputs.noise_seed`), Größe in Knoten **`6`** und **`7`** (`width`, `height`, jeweils beide gleich setzen; Vielfache von 16).
2. `POST http://127.0.0.1:8188/prompt` mit `{"prompt": <Workflow>, "client_id": "<beliebige UUID>"}` → Antwort enthält `prompt_id`.
3. `GET /history/<prompt_id>` abfragen, bis der Eintrag erscheint (`status.status_str` = `success`). Alternativ Fortschritt über den WebSocket `ws://127.0.0.1:8188/ws?clientId=<UUID>`.
4. Ergebnis steht unter `outputs["13"].images[0]` (`filename`, `subfolder`, `type`); das PNG holt `GET /view?filename=…&subfolder=…&type=output`. Es liegt außerdem in `/mnt/SSD/code/comfyui/output/`.

Beispiel mit `curl` und `jq`:

```bash
jq --arg p "Painterly storybook oil illustration of …" '."4".inputs.text=$p | ."9".inputs.noise_seed=42' \
  docs/grafik/comfyui-flux2-klein-4b.json | jq '{prompt: .}' \
  | curl -s -X POST -H 'Content-Type: application/json' -d @- http://127.0.0.1:8188/prompt
```

## Prompts für Klein 4B (Erfahrungen vom Testbild)

Das destillierte Modell malt **alles, was im Prompt steht** – auch Verneinungen und Lichtangaben:

- „warm candlelight from the upper left“ ergab eine gemalte Kerzenflamme, „lit from the upper left“ einen Lichtstrahl, „no cast shadow“ einen Schlagschatten. Für freigestellte Motive deshalb **keine Licht-, Schatten- und Verbotswörter**, stattdessen positiv: „soft highlights“, „floating fully inside the image with wide margin“.
- „on a plain flat pure green background (#00B140)“ allein lieferte ein gedämpftes Grün (etwa `#68B24C`). Gut funktioniert: **„Isolated on a completely flat, uniform, saturated chroma-key green background (#00B140), like a green screen.“** Das Grün liegt dann bei etwa `#0BDC0B`; `uebernehmen.mjs` stellt es mit dem Standard `--fuzz=22` sauber frei (geprüft).
- Bewährter Testprompt (goldener Burgturm, 3 von 3 Zufallszahlen sauber):
  > Painterly storybook oil illustration of a single game piece: a golden octagonal castle tower with battlements and small arched windows, polished warm gold metal with soft highlights, simple bold silhouette that stays readable at very small size, centred and floating fully inside the image with wide margin around it. Isolated on a completely flat, uniform, saturated chroma-key green background (#00B140), like a green screen.
- Den „Avoid: …“-Teil der Manifeste (`ohne`) beim lokalen Erzeugen **weglassen** und stattdessen bei der Selbstprüfung (Schritt 4 in `grafik-erzeugen.md`) genau hinsehen. `erzeugen.mjs --anbieter=comfyui` tut das von selbst.

### Erfahrungen aus den Emoji-Ersatzbildern (5.12.2026, #306)

- **Freistellen:** Nicht mit #00B140 und 22 %, sondern mit dem tatsächlich gemalten Grün (Bildecke) und 16 %: Manifest-Felder `"grund": "gemessen"`, `"fuzz": 16`, dazu `"saum": "rand"` (Grünsaum nur am Rand dämpfen) und für Symbole `"trimmen": true`. Mit der alten Einstellung bekamen olivgrüne Blätter Löcher und wurden durch den Saumfilter braun.
- **Grüne Teile** im Motiv als „deep olive-green“ beschreiben.
- **Dunkle Motive** (schwarzer Kater, Zylinder, Fledermaus …) mit „with a thick cream-white outline around the whole silhouette“. „glowing rim“ oder „halo“ mischt sich mit dem Grün und bleibt nach dem Freistellen grünlich.
- **Hohe, schmale Motive** (Schlüssel, Geige, Zauberstab) „lying diagonally“ bestellen, sonst sind sie bei 40 px zu klein.
- Verwechslungsgefahr beachten: ein senkrecht erhobener Zeigefinger kann wie ein Mittelfinger aussehen; Hand lieber waagerecht zeigen lassen.

## Pflege

- ComfyUI aktualisieren: `cd /mnt/SSD/code/comfyui && git pull && .venv/bin/pip install -r requirements.txt`.
- PyTorch ist aus `https://download.pytorch.org/whl/cu130` installiert (die RTX 5070 – Blackwell, `sm_120` – braucht mindestens CUDA 12.8).
- Nur auf dem Desktop eingerichtet (braucht mindestens 8 GB VRAM); auf dem Laptop weiter Gemini oder Canva.

## Bewegte Bilder (Wan 2.2 TI2V 5B)

Seit 5.12.2026 (Refs #1395) macht ComfyUI aus einem Standbild eine kurze Videoschleife, zuerst für die Avatare Fuchs und Hase.

| Was | Wo |
| --- | --- |
| Videomodell (Text und Bild zu Video, 5 Mrd. Parameter) | `/mnt/SSD/code/comfyui/models/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors` (10,0 GB) |
| Text-Encoder (umT5-XXL, fp8) | `/mnt/SSD/code/comfyui/models/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors` (6,7 GB) |
| VAE | `/mnt/SSD/code/comfyui/models/vae/wan2.2_vae.safetensors` (1,4 GB) |
| Workflow (API-Format) | [`docs/grafik/comfyui-wan22-ti2v-5b.json`](comfyui-wan22-ti2v-5b.json) |

- **Lizenz:** Wan 2.2 TI2V 5B von Wan-AI (Alibaba), Modellseite `huggingface.co/Wan-AI/Wan2.2-TI2V-5B`, **Apache-2.0** (geprüft am 5.12.2026, ohne Anmeldung). Die Dateien stammen aus `huggingface.co/Comfy-Org/Wan-2.2` (`split_files/…`, ebenfalls Apache-2.0); Prüfsummen stimmen mit den Angaben dort überein. Nicht verwenden: LTX-Video bzw. LTX-2 (eigene Lizenz mit Umsatzgrenze).
- **Laden:** Hugging Face liefert je Verbindung nur etwa 1,5 MB/s; mit acht parallelen Teil-Downloads (`curl -r`) dauerten die 18 GB rund 30 Minuten.
- **Grafikspeicher und Dauer:** 73 Bilder (3 s bei 24 Bildern/s) in 640 × 640 mit 20 Schritten brauchen etwa **100 Sekunden** und bis zu **10,6 GB** Grafikspeicher (gemessen 5.12.2026). Das Modell teilt sich die Warteschlange mit FLUX; ComfyUI lädt das jeweils nötige Modell selbst nach.

### Ablauf

```bash
node scripts/grafik/bewegen.mjs --bild ../brett-und-blatt-grafik/originale/apps/web/src/assets/avatare/avatar-fuchs.png \
  --ziel /tmp/bewegt/fuchs --seed 2 --prompt "Oil painting portrait of a fox … The fox closes both eyes completely, then opens them again, a slow natural blink. … Static camera, locked-off shot, unchanged dark background, consistent painterly brushwork."
node scripts/grafik/schleife.mjs --quelle /tmp/bewegt/fuchs --ziel /tmp/bewegt/out --name avatar-fuchs --groesse 384
```

`bewegen.mjs` lädt das Bild hoch, reiht den Workflow ein (laufende Aufträge anderer Sitzungen kommen zuerst dran) und speichert die Einzelbilder. `schleife.mjs` blendet die letzten 12 Bilder in die ersten über (Modus `blende`, alternativ `pendel` vorwärts und rückwärts) und kodiert WebM (VP9, `--crf 40`), MP4 (H.264) und animiertes WebP. Die WebM- und MP4-Dateien kommen nach `apps/web/src/assets/avatare/bewegt/avatar-<id>.webm|mp4`.

### Erfahrungen

- Ohne ausdrücklichen Wunsch bewegt sich fast nichts; **„closes both eyes completely, then opens them again“** löst Blinzeln aus. Gleiche Pose und gleichen Ausdruck positiv beschreiben, die Kamera als „static camera, locked-off shot“. Der negative Prompt in Knoten `6` hält Kamerafahrten und verformte Gesichter fern.
- Je Zufallszahl fällt die Bewegung sehr verschieden aus (von fast still bis Augen bleiben zu); zwei bis drei Zufallszahlen probieren und die Augenpartie über die Bilder ansehen.
- Das Video verändert das Gesicht leicht (kräftigere Farben, beim Fuchs breiteres Lächeln). Die App blendet es deshalb weich über das Standbild ein.
- Größen bei 384 px und 2,5 s: WebM 11–18 KB, MP4 13–23 KB, animiertes WebP 12–154 KB (stark schwankend, darum nicht verwendet).
- Originale (Einzelbilder in 640 px) gehören wie Bilder nur ins private Repo `brett-und-blatt-grafik`.

### Gefühle und aneinanderreihbare Clips (Probe 5.12.2026)

- Für Clips, die sich in beliebiger Reihenfolge aneinanderreihen sollen (Ruhe → Freude → Ruhe → Sprechen …), `schleife.mjs --modus pendel` nehmen: Der Clip läuft vorwärts und zurück, beginnt und endet also im ersten Bild. Das erste Bild ist bei jedem Lauf dasselbe Standbild nach VAE (Abweichung zwischen Läufen etwa 0,1 %), die Übergänge springen daher nicht.
- Je Gefühl genügen 49 Bilder (2 s, etwa 55 s Rechenzeit), gependelt 4 s, WebM 25–68 KB.
- Bewährte Prompt-Teile: Freude „bursts into a happy, hearty laugh, eyes squeezing shut with joy“; Traurig „eyes looking down, ears drooping, mouth turning down into a gentle frown“; Staunen „suddenly gasps in astonishment: its eyes open very wide and its mouth drops open into a big round O“; Sprechen „its mouth clearly opening and closing again and again while speaking“. Sprechen bleibt zurückhaltend; Lippensynchronisation zu Ton kann das Modell nicht. Manche Zufallszahlen übertreiben (aufgerissenes Maul), darum je Gefühl 2–3 probieren.
- **In der App (Stand 5.12.2026):** die Ruhe-Schleifen von Fuchs und Hase im Modus `pendel` (6 s, zwei Lidschläge), WebM 27–34 KB, MP4 24–40 KB; `apps/web/test/avatarClips.test.ts` erlaubt bis 60 KB je Datei. Die Originale in 640 px liegen unter `originale/apps/web/src/assets/avatare/bewegt/` im privaten Grafik-Repo.

### Figuren des Märchenstammtischs (Stand 5.12.2026)

- Porträts im Hochformat 3:4: `bewegen.mjs --breite 480 --hoehe 640 --frames 49` (Ruhe 73), etwa 40 Sekunden je Versuch.
- Kodieren für den Tisch (Porträt höchstens 160 px breit): `schleife.mjs --modus pendel --groesse 288 --hoehe 384 --crf 48 --crf-h264 32 --fps-aus 15`, je Clip 26–78 KB. Die gemalten Szenen mit Kerzenlicht sind bei 384 × 512 und 24 Bildern/s drei- bis fünfmal so groß.
- Clip-Satz je Figur (11): `ruhe`, `sprechen1` (erzählen), `sprechen2` (flüstern), `sprechen3` (aufgeregt), `freude`, `aerger`, `staunen`, `traurig`, `nachdenken`, `stark` und `schwach` (Marotten aus `tells.ts`). Dateien `packages/ui/src/stammtisch/bewegt/mst-<figur>-<bewegung>.webm|mp4`.
- Je Bewegung zwei bis drei Zufallszahlen; „stays seated in the middle of the picture“ hält wilde Bewegungen (Wut, Hüpfen) im Bild. Für Staunen half „eyes pop open very wide … mouth falls wide open in a big round O“.

## Stil-LoRA „Brett & Blatt“ (`bubstil`, #1421)

Seit 6.12.2026 gibt es ein eigenes Stil-LoRA (`bub-stil.safetensors`, 45 MB, trainiert auf 45 eigenen Originalen aus `brett-und-blatt-grafik` mit AI-Toolkit auf FLUX.2 [klein] 4B Base, Apache-2.0). **Projektweite Vorgabe (Cornelius, 7.12.2026):** Für lokales Rendern am Desktop bevorzugt die **Base-Variante mit Stil-LoRA** verwenden. Die LoRA-Datei liegt nur lokal am Desktop (`/mnt/SSD/code/comfyui/models/loras/bub-stil.safetensors`) und im privaten Grafik-Repo (`../brett-und-blatt-grafik/loras/bub-stil.safetensors`), **nie** im öffentlichen Repo.

| Was | Workflow | Schritte / CFG | Zeit/Bild (warm) | Einsatz |
| --- | --- | --- | --- | --- |
| **Base + LoRA (Standard, bevorzugt)** | [`comfyui-flux2-klein-base-4b-stil-lora.json`](comfyui-flux2-klein-base-4b-stil-lora.json) | 25 / CFG 4 | ~33 s | Volle Stilwirkung mit kurzem Prompt (`bubstil, <Motiv>`), ohne langen Stil-Kopf. Benötigt `flux-2-klein-base-4b.safetensors` in `/mnt/SSD/code/comfyui/models/diffusion_models/`. |
| **Destilliert + LoRA** | [`comfyui-flux2-klein-4b-stil-lora.json`](comfyui-flux2-klein-4b-stil-lora.json) | 4 / CFG 1 | ~4 s | Lädt ohne Warnung, aber das LoRA wirkt schwächer (eher realistisch) und bei Karten/Wappen kann `bubstil` als Text erscheinen. |

- **Prompt:** Mit `bubstil, ` beginnen und nur das Motiv beschreiben (keinen langen Stil-Kopf). Für freigestellte Objekte auf Grün weiterhin den bewährten Chroma-Key-Zusatz anhängen.
- **Negativ-Prompt bei Base:** Im Base-Workflow ist Knoten `5` ein leerer `CLIPTextEncode` (`""`) – **nicht** `ConditioningZeroOut` verwenden, sonst übersteuern die Farben bei CFG > 1 stark.
- **Einzelheiten** zu Training, Einstellungen, 45 Trainingsbildern und dem 7-Motive-Vergleich: [`stil-lora.md`](stil-lora.md).

## Bilder hochrechnen (SeedVR2 3B FP8, #1424)

Seit 6.12.2026 (Refs #1424) rechnet ComfyUI am Desktop Bilder lokal mit **SeedVR2 3B** (inkl. Alpha-Kanal für freigestellte Symbole) scharf hoch – z. B. für Fernseher (1080p/4K) und die Großansicht (`CardInspect`), wenn kein ausreichend großes Original im privaten Grafik-Repo vorliegt.

| Was | Wo |
| --- | --- |
| Custom Node (`numz/ComfyUI-SeedVR2_VideoUpscaler`, Apache-2.0) | `/mnt/SSD/code/comfyui/custom_nodes/seedvr2_videoupscaler` |
| DiT-Modell (3B FP8, 3,2 GB) | `/mnt/SSD/code/comfyui/models/SEEDVR2/seedvr2_ema_3b_fp8_e4m3fn.safetensors` |
| VAE (FP16, 479 MB) | `/mnt/SSD/code/comfyui/models/SEEDVR2/ema_vae_fp16.safetensors` |
| Workflow (API-Format, inkl. Alpha) | [`docs/grafik/comfyui-seedvr2-upscale.json`](comfyui-seedvr2-upscale.json) |

- **Lizenz:** `ByteDance-Seed/SeedVR2-3B` (Gewichte und Code) steht unter **Apache-2.0** (`gated: false`, geprüft am 6.12.2026 über die HuggingFace-API); die ComfyUI-Portierung `numz/SeedVR2_comfyUI` ebenfalls unter Apache-2.0.
- **Alpha-Kanal:** Für freigestellte RGBA-Bilder speist `LoadImage` + `JoinImageWithAlpha` den 4-Kanal-Eingang von `SeedVR2VideoUpscaler` (Ausgabe bleibt RGBA ohne Farbsaum). Für opake RGB-Bilder kann `LoadImage` direkt an `SeedVR2VideoUpscaler` hängen.
- **Gemessene Zeiten (RTX 5070 12 GB, `blocks_to_swap: 16`, tiled VAE):** Erstes Bild inkl. Laden ~23 s; danach 360×450 → 768×960 und 192×192 RGBA → 768×768 je **3,5 s**, 960×536 → 1934×1080 **7,1 s**, 960×540 → 2560×1440 **10,1 s**.
- **Wann nötig (Messung 6.12.2026):** Bei Bot-Porträts, Drachenspiel-Karten, Vollbild-Kulissen (bis 1440p) und Fix-gefunden!-Symbolen sind die Originale im Grafik-Repo schon groß genug (896–2752 px). Echten Upscaling-Bedarf haben Räume (`assets/raeume`, 960×536), Narrenhof-Kulissen (960×540) und Wölfe-Rollenkarten (360×450) ohne größere Originale sowie 4K-Stufen der Kulissen.

## Nahtlos kachelbare 3D/VR-Texturen (#1426)

Für gemalte Oberflächen des 3D-Tischs (`packages/tisch3d`) und der VR-Taverne (`apps/xr/public/texturen/`) entstehen eigene Kacheltexturen in drei Schritten:

1. **Farbkarte erzeugen:** Mit FLUX.2 [klein] 4B Base + Stil-LoRA (`bubstil`), 1024 × 1024, flache Draufsicht („flat top-down orthographic seamless repeating surface texture …, even diffuse lighting, completely flat perspective with no objects“), etwa 33 s je Fläche.
2. **Nahtlos kacheln:** Zyklischer 50-%-Versatz mit normierter 2D-Kosinus-Fensterung (`sin²(x)·sin²(y)`) blendet die Bildränder ohne Helligkeitssprung in die Mitte ein (0 px Sprung im 2×2-Kacheltest).
3. **Normal- und ARM-Karte ableiten:** Periodische Sobel-Gradienten (OpenGL-Konvention `+Y`) liefern eine ebenfalls nahtlose Normal-Map (`-normal.webp`, Qualität 92); aus der Luminanz entsteht die ARM-Karte (`-arm.webp`, R = Ambient Occlusion, G = materialtypische Rauheit z. B. Holz 0,58–0,86, Filz 0,86–0,98, Stein 0,70–0,95, B = 0).

- **Dateigrößen (Probe 6.12.2026, 1024 × 1024 WebP):** Tischholz 29 / 237 / 5 KB, Spielfilz 176 / 485 / 2 KB, Steinboden 61 / 433 / 10 KB – deutlich unter dem Limit von 1 MB/Datei und 10 MB gesamt (`tests/xr-modelle.test.ts`).
- **Übernahme in `apps/xr`:** Erst nach Cornelius' Entscheidung zur Regel für eigene Texturen (`eigen:<Pfad>`, `CC BY-SA 4.0` / `CC0-1.0` analog zu `apps/xr/modelle.json`) über `scripts/xr/textur-uebernehmen.mjs`, danach `node scripts/xr/licht-backen.mjs` und `apps/xr/test/leistung.mjs`.

## Bilder per Anweisung abwandeln (Qwen-Image-Edit 2511, #1422)

Seit 6.12.2026 (Refs #1422) wandelt ComfyUI am Desktop vorhandene Bilder per Textanweisung deckungsgleich ab (Tag → Nacht, Jahreszeiten, andere Pose derselben Figur, Schrift im Bild ändern) – mit **Qwen-Image-Edit 2511** und dem 4-Schritte-Lightning-LoRA.

| Was | Wo |
| --- | --- |
| Bildmodell (FP8 mixed, 20,5 GB, `Comfy-Org/Qwen-Image-Edit`) | `/mnt/SSD/code/comfyui/models/diffusion_models/qwen_image_edit_2511_fp8mixed.safetensors` |
| Text-Encoder (Qwen 2.5 VL 7B FP8, 9,4 GB, `Comfy-Org/Qwen-Image_ComfyUI`) | `/mnt/SSD/code/comfyui/models/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors` |
| VAE (254 MB, `Comfy-Org/Qwen-Image_ComfyUI`) | `/mnt/SSD/code/comfyui/models/vae/qwen_image_vae.safetensors` |
| Lightning-LoRA (4 Schritte, 850 MB, `lightx2v/Qwen-Image-Edit-2511-Lightning`) | `/mnt/SSD/code/comfyui/models/loras/Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors` |
| Workflow (API-Format, native ComfyUI-Knoten) | [`docs/grafik/comfyui-qwen-image-edit-2511.json`](comfyui-qwen-image-edit-2511.json) |

- **Lizenzen (geprüft am 6.12.2026 über HuggingFace-API):** `Qwen/Qwen-Image-Edit-2511`, `Comfy-Org/Qwen-Image-Edit`, `Comfy-Org/Qwen-Image_ComfyUI` und `lightx2v/Qwen-Image-Edit-2511-Lightning` stehen alle unter **Apache-2.0** (`gated: false`).
- **Leistung (RTX 5070 12 GB, 78 GB RAM, 4 Schritte, CFG 1,0, `ModelSamplingAuraFlow` shift 3,1 + `CFGNorm` 1,0):** Erstes Bild inkl. Laden ~32 s; danach **~17 s je Bild** (1024 × 1024 bis 1344 × 768) bei ~11,5 GiB VRAM (automatisches RAM-Offloading durch ComfyUI).
- **Bewährte Anweisungen:** Explizit benennen, was gleich bleiben soll (*„keep all buildings, composition and painterly storybook oil style identical“* bzw. *„Keep the exact same fox character, face, fur markings…“*) und die gewünschte Änderung klar positiv beschreiben. Textänderungen in Anführungszeichen angeben (*`from "TAVERNE" to "BREZELBACH"`*).

### Lippensynchrones Sprechen (InfiniteTalk / Wan 2.1 14B, #1423)

Seit 6.12.2026 (Refs #1423) erzeugt ComfyUI am Desktop über den nativen Knoten `WanInfiniteTalkToVideo` lippensynchrone Sprech-Clips aus einem Porträt und einer Sprachaufnahme (`../brett-und-blatt-klaenge/stammtisch/`).

| Was | Wo |
| --- | --- |
| Videomodell (Wan 2.1 I2V 480p 14B FP8, 15,6 GB, Apache-2.0) | `/mnt/SSD/code/comfyui/models/diffusion_models/wan2.1_i2v_480p_14B_fp8_e4m3fn.safetensors` |
| InfiniteTalk-Patch (Single Speaker, 4,9 GB, Apache-2.0) | `/mnt/SSD/code/comfyui/models/model_patches/wan2.1_infiniteTalk_single_fp16.safetensors` |
| CLIP Vision (1,2 GB, Apache-2.0) | `/mnt/SSD/code/comfyui/models/clip_vision/clip_vision_h.safetensors` |
| Audio-Encoder (wav2vec2-chinese-base FP16, 190 MB, MIT) | `/mnt/SSD/code/comfyui/models/audio_encoders/wav2vec2-chinese-base_fp16.safetensors` |
| VAE (Wan 2.1, 242 MB, Apache-2.0) | `/mnt/SSD/code/comfyui/models/vae/wan_2.1_vae.safetensors` |
| 4-Schritte-LoRA (`lightx2v`, 738 MB, Apache-2.0) | `/mnt/SSD/code/comfyui/models/loras/lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors` |
| Workflow (API-Format, native ComfyUI-Knoten) | [`docs/grafik/comfyui-wan21-infinitetalk.json`](comfyui-wan21-infinitetalk.json) |

- **Lizenzen (geprüft am 6.12.2026 über HuggingFace-API):** `MeiGen-AI/InfiniteTalk`, `Wan-AI/Wan2.1-I2V-14B-480P` und `Comfy-Org/Wan_2.1_ComfyUI_repackaged` stehen unter **Apache-2.0** (`gated: false`), `TencentGameMate/chinese-wav2vec2-base` unter **MIT**.
- **Probe (RTX 5070 12 GB, 78 GB RAM, 4 Schritte, CFG 1,0):** Till Eulenspiegel (`480 × 640`) + 2,80-s-Satz (`73 Frames` bei 25 fps) in **97,5 s** (inkl. Modell-Laden). In Tischgröße (`288 × 384`, 15 fps, stumm) **50 KB MP4** / 126 KB WebM (Vergleich Wan 2.2: 41 KB MP4 / 27 KB WebM).
- **Ablage & Batch-Skript (seit 7.12.2026):** Originale und Stimmungs-Referenzbilder liegen im privaten Grafik-Repo (`../brett-und-blatt-grafik/originale/packages/ui/src/stammtisch/stimmungen/<figur>/`), Sprachaufnahmen im privaten Klang-Repo. `node scripts/grafik/lippensync.mjs <figur> [--limit=N] [--neu]` ordnet jede MP3 per FNV-1a-Hash ihrer Stimmung zu, rendert über ComfyUI und legt kompakte stumme Tisch-MP4s (`288 × 384`, 15 fps, CRF 28, `faststart`) nach `packages/ui/src/stammtisch/lippensync/<figur>-<hash>.mp4` ab (fortsetzbar, vorhandene Clips werden übersprungen). `FigureMotion` lädt sie erst beim Sprechen nach (nicht im PWA-Precache). Pilot Till Eulenspiegel: alle 37 Sätze zusammen ~3,4 MB (58–144 KB je Clip).
