# Bilder lokal erzeugen (ComfyUI + FLUX.2 [klein] 4B)

Seit 5.12.2026 (Refs #786) gibt es auf dem Desktop `cornelius-desktop` eine **kostenlose, lokale Bilderzeugung** als Alternative zu Gemini und Canva. Sie läuft vollständig auf der eigenen Grafikkarte; es fallen keine API-Kosten an und keine Prompts verlassen den Rechner.

> **Stand:** Eingerichtet und mit einem Testbild geprüft. In `scripts/grafik/erzeugen.mjs` ist ComfyUI **noch nicht** eingebunden; die Angaben unten (Port, Workflow-Datei, Aufruf) sind die Grundlage dafür.

## Was wo liegt

| Was | Wo |
| --- | --- |
| ComfyUI (Programm, eigener Git-Klon) | `~/code/comfyui` – **außerhalb** dieses Repos |
| Python-Umgebung (venv) mit PyTorch (CUDA 13.0) | `~/code/comfyui/.venv` |
| Startskript | `~/code/comfyui/start-brett-und-blatt.sh` |
| Bildmodell | `~/code/comfyui/models/diffusion_models/flux-2-klein-4b.safetensors` (7,8 GB) |
| Text-Encoder (Qwen3 4B) | `~/code/comfyui/models/text_encoders/qwen_3_4b.safetensors` (8,0 GB) |
| VAE | `~/code/comfyui/models/vae/flux2-vae.safetensors` (0,3 GB) |
| Ausgaben der Weboberfläche | `~/code/comfyui/output/` |
| Workflow (API-Format) | [`docs/grafik/comfyui-flux2-klein-4b.json`](comfyui-flux2-klein-4b.json) |

Modelle und erzeugte Bilder gehören **nie** ins Repo. Rohbilder für ein Paket kommen wie gewohnt nach `grafik-roh/<manifest>/<motiv>/v1.png`, Originale nur ins private Repo `brett-und-blatt-grafik` (siehe [`grafik-erzeugen.md`](../../.agent/workflows/grafik-erzeugen.md)).

## Modell und Lizenz

- **FLUX.2 [klein] 4B** von Black Forest Labs, Modellseite `huggingface.co/black-forest-labs/FLUX.2-klein-4B`, **Lizenz Apache-2.0** (geprüft am 5.12.2026: `LICENSE.md` dort ist der Apache-2.0-Text, Modellkarte `license: apache-2.0`, kein Zustimmungsformular, keine Anmeldung nötig). Erzeugte Bilder dürfen damit auch unter CC BY-SA 4.0 veröffentlicht werden.
- Die Dateien stammen aus dem für ComfyUI zerlegten Paket `huggingface.co/Comfy-Org/Flux-2-Klein-4B` (ebenfalls Apache-2.0, `split_files/…`).
- **Nicht** verwenden: FLUX.2 [klein] **9B** und FLUX.2 [dev] – beide nur für nicht-kommerzielle Nutzung lizenziert.
- Klein 4B ist ein **destilliertes** Modell: 4 Schritte, CFG 1, kein negativer Prompt (unerwünschte Dinge also nicht als „Avoid: …“ erwarten, sondern das Motiv positiv beschreiben). Daneben gibt es `flux-2-klein-base-4b` (nicht destilliert, etwa 20 Schritte, CFG 5) – derzeit nicht geladen.
- In `THIRD_PARTY.md` als Modell „FLUX.2 [klein] 4B (lokal), <Monat Jahr>“ eintragen.

## Starten

```bash
~/code/comfyui/start-brett-und-blatt.sh
```

ComfyUI lauscht dann **nur auf `127.0.0.1:8188`** (nicht im Netz erreichbar). Die Weboberfläche liegt unter http://127.0.0.1:8188; dort lässt sich die Workflow-Datei auch per „Workflow → Öffnen“ laden. Beenden mit Strg+C.

Hardware (Desktop): RTX 5070 mit 12 GB VRAM, 78 GB RAM. Bild- und Textmodell passen nicht gleichzeitig in den Grafikspeicher; ComfyUI lagert den Text-Encoder nach dem Kodieren selbst in den Arbeitsspeicher aus. Ein Bild 1024 × 1024 dauert nach dem ersten Laden etwa **3 Sekunden**; das erste Bild nach dem Start etwa 30 Sekunden, weil die 16 GB Modelle von der Platte geladen werden (gemessen 5.12.2026, ComfyUI 0.47.0, PyTorch 2.14.1+cu130).

## Über die API erzeugen

Die Workflow-Datei ist im **API-Format** (Knoten-ID → `class_type` + `inputs`). Für ein Bild:

1. Workflow laden, Prompt in Knoten **`4`** (`inputs.text`) einsetzen, Zufallszahl in Knoten **`9`** (`inputs.noise_seed`), Größe in Knoten **`6`** und **`7`** (`width`, `height`, jeweils beide gleich setzen; Vielfache von 16).
2. `POST http://127.0.0.1:8188/prompt` mit `{"prompt": <Workflow>, "client_id": "<beliebige UUID>"}` → Antwort enthält `prompt_id`.
3. `GET /history/<prompt_id>` abfragen, bis der Eintrag erscheint (`status.status_str` = `success`). Alternativ Fortschritt über den WebSocket `ws://127.0.0.1:8188/ws?clientId=<UUID>`.
4. Ergebnis steht unter `outputs["13"].images[0]` (`filename`, `subfolder`, `type`); das PNG holt `GET /view?filename=…&subfolder=…&type=output`. Es liegt außerdem in `~/code/comfyui/output/`.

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
- Den „Avoid: …“-Teil der Manifeste (`ohne`) beim lokalen Erzeugen **weglassen** und stattdessen bei der Selbstprüfung (Schritt 4 in `grafik-erzeugen.md`) genau hinsehen. Eine Einbindung in `erzeugen.mjs` sollte das berücksichtigen.

### Erfahrungen aus den Emoji-Ersatzbildern (5.12.2026, #306)

- **Freistellen:** Nicht mit #00B140 und 22 %, sondern mit dem tatsächlich gemalten Grün (Bildecke) und 16 %: Manifest-Felder `"grund": "gemessen"`, `"fuzz": 16`, dazu `"saum": "rand"` (Grünsaum nur am Rand dämpfen) und für Symbole `"trimmen": true`. Mit der alten Einstellung bekamen olivgrüne Blätter Löcher und wurden durch den Saumfilter braun.
- **Grüne Teile** im Motiv als „deep olive-green“ beschreiben.
- **Dunkle Motive** (schwarzer Kater, Zylinder, Fledermaus …) mit „with a thick cream-white outline around the whole silhouette“. „glowing rim“ oder „halo“ mischt sich mit dem Grün und bleibt nach dem Freistellen grünlich.
- **Hohe, schmale Motive** (Schlüssel, Geige, Zauberstab) „lying diagonally“ bestellen, sonst sind sie bei 40 px zu klein.
- Verwechslungsgefahr beachten: ein senkrecht erhobener Zeigefinger kann wie ein Mittelfinger aussehen; Hand lieber waagerecht zeigen lassen.

## Pflege

- ComfyUI aktualisieren: `cd ~/code/comfyui && git pull && .venv/bin/pip install -r requirements.txt`.
- PyTorch ist aus `https://download.pytorch.org/whl/cu130` installiert (die RTX 5070 – Blackwell, `sm_120` – braucht mindestens CUDA 12.8).
- Nur auf dem Desktop eingerichtet (braucht mindestens 8 GB VRAM); auf dem Laptop weiter Gemini oder Canva.
