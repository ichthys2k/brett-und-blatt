# Stil-LoRA „Brett & Blatt“ (#1421) – Stand und Übergabe

Ziel: ein eigenes Stil-LoRA auf **FLUX.2 [klein] 4B Base** (Apache-2.0), damit lokal erzeugte Bilder ohne lange Stil-Köpfe im Tavernenstil der [Stilbibel](STILBIBEL.md) gelingen. Ablauf und Hardware wie in [`lokal-erzeugen.md`](lokal-erzeugen.md) (Desktop `cornelius-desktop`, RTX 5070 12 GB).

## Stand (6.12.2026, Training und Vergleich abgeschlossen)

| Schritt | Stand |
| --- | --- |
| Trainingsbilder ausgewählt (45) | ✅ Liste mit Bildunterschriften: [`stil-lora-bildunterschriften.tsv`](stil-lora-bildunterschriften.tsv) |
| AI-Toolkit am Desktop eingerichtet | ✅ |
| Modell geladen und geprüft | ✅ |
| Datensatz am Desktop gebaut | ✅ 45 PNG + 45 TXT |
| Training (2000 Schritte, Rang 16) | ✅ 1 h 10 min Training + Probebilder = **1 h 46 min** gesamt; Spitzen-VRAM **8,4 GiB** |
| Vergleich mit/ohne LoRA (7 Motive) | ✅ Kontaktbogen erstellt (Seed 101, 4 Varianten); **Entscheidung Cornelius (7.12.2026):** Base + LoRA bevorzugt zum Rendern verwenden |
| ComfyUI-Workflows mit LoRA | ✅ [`comfyui-flux2-klein-base-4b-stil-lora.json`](comfyui-flux2-klein-base-4b-stil-lora.json) (empfohlen, Base) und [`comfyui-flux2-klein-4b-stil-lora.json`](comfyui-flux2-klein-4b-stil-lora.json) (destilliert), beide in ComfyUI getestet |
| Anleitung in `lokal-erzeugen.md` | ✅ ergänzt |
| LoRA archiviert | ✅ `/mnt/SSD/code/comfyui/models/loras/bub-stil.safetensors` und `../brett-und-blatt-grafik/loras/bub-stil.safetensors` (45 MB, **nicht** im öffentlichen Repo) |

## Auswahl der Trainingsbilder

Nur eigene Originale aus dem privaten Repo `brett-und-blatt-grafik` (`originale/…`): 11 Bot-Porträts, 7 Avatare, 5 Märchenstammtisch-Figuren, 10 Kulissen/Räume, 7 Drachenspiel-Karten, 3 Wappen, 2 freigestellte Gegenstände auf Grün (Hauptmenü-Stationen).

Bewusst **nicht** genommen: rund beschnittene Porträts (weiße oder schwarze Ecken – das LoRA lernte sonst Kreise), die Quartett-Sätze (eigener Pergament-Stil), Wappen unter 900 px.

Bildunterschriften: beginnen alle mit dem Triggerwort **`bubstil`** und beschreiben nur den Inhalt (Motiv, Kleidung, Raum), nie den Malstil – so landet der Stil im LoRA. Die Pfade der Bilder ergeben sich aus dem Dateinamen; vollständige Liste der Quellpfade unten.

## Am Desktop (außerhalb des Repos)

| Was | Wo |
| --- | --- |
| AI-Toolkit (Ostris, MIT), Commit `e811eda` (1.12.2026) | `~/code/ai-toolkit` |
| Python 3.12 in eigener venv (mit dem mitgelieferten uv angelegt; System-Python 3.14 passt nicht zu den festen Paketen) | `~/code/ai-toolkit/.venv` |
| torch 2.13.0+cu130, diffusers 0.39.0.dev0, transformers 5.5.3; `torch.cuda.is_available()` = True, sm_120 | – |
| Modell `black-forest-labs/FLUX.2-klein-base-4B` (7,75 GB, LICENSE.md = Apache-2.0 geprüft) | `~/code/ai-toolkit/modelle/FLUX.2-klein-base-4B/flux-2-klein-base-4b.safetensors` |
| VAE (FLUX.2, Apache-2.0, aus `ai-toolkit/flux2_vae`) | `…/modelle/FLUX.2-klein-base-4B/ae.safetensors` |
| Text-Encoder `Qwen/Qwen3-4B` (8,05 GB, Apache-2.0, Revision `1cfa9a7`; Pfad im AI-Toolkit fest verdrahtet) | HF-Cache `~/.cache/huggingface/hub/models--Qwen--Qwen3-4B` |
| Ladeskripte (parallele Teil-Downloads mit `curl -r`, sha256 gegen HF-API) | `~/code/ai-toolkit/werkzeuge/hf-teile.sh`, `modelle-laden.sh` |
| Datensatz (45 PNG, lange Seite höchstens 1536 px, RGB, + gleichnamige `.txt`) | `~/code/ai-toolkit/datensaetze/bub-stil/` |
| Konfiguration | `~/code/ai-toolkit/config/bub-stil.yaml` |
| Ausgabe (LoRA-Stände alle 250 Schritte, Proben) | `~/code/ai-toolkit/output/bub-stil/` |

Download: 16,2 GB in 27,6 min. **Nicht** geladen und nicht verwenden: FLUX.2 klein 9B, FLUX.2 dev (nicht-kommerzielle Lizenz).

AI-Toolkit kennt klein als `arch: flux2_klein_4b` (`extensions_built_in/diffusion_models/flux2/flux2_klein_model.py`); eine YAML-Vorlage gibt es nicht, die Konfiguration folgt den Vorgaben der AI-Toolkit-Oberfläche (`ui.tsx`).

### Konfiguration (Kern)

- LoRA Rang 16, alpha 16, ohne conv; adamw8bit, lr 1e-4, weight_decay 1e-4, 2000 Schritte, Batch 1, bf16
- Auflösungen 512/768/1024, Latents auf Platte zwischengespeichert, Text-Embeddings zwischengespeichert (dann wirken `trigger_word` und `caption_dropout` nicht – deshalb steht `bubstil` direkt in jeder Unterschrift)
- 12-GB-Schalter: `quantize`/`quantize_te` mit `float8`, `low_vram: true`, `layer_offloading: true` (`layer_offloading_text_encoder_percent: 1.0`, `layer_offloading_transformer_percent: 1.0`), `gradient_checkpointing: true`
- flowmatch, `timestep_type: weighted`, `content_or_style: balanced`
- Speichern und Proben alle 250 Schritte (4 Probe-Prompts: Igel-Bäcker, Burghof, Eule auf Ast, Schatztruhe auf Grün; guidance 4, 30 Schritte, seed 42)

### Trainingslauf (6.12.2026, RTX 5070 12 GB)

- **VRAM-Stolperstein beim Caching:** Standardmäßig kodiert AI-Toolkit 16 Prompts gleichzeitig (`TEXT_EMBED_CACHE_BATCH = 16` in `toolkit/dataloader_mixins.py`), was Qwen3-4B neben dem Desktop-VRAM (~4,1 GiB) ins OOM trieb. Lösung ohne Änderung am AI-Toolkit-Klon:
  ```bash
  cd ~/code/ai-toolkit && PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True \
    .venv/bin/python -c "import sys; sys.argv=['run.py', 'config/bub-stil.yaml']; import toolkit.dataloader_mixins as m; m.TEXT_EMBED_CACHE_BATCH = 1; import run; run.main()"
  ```
- **Dauer & Werte:** 2000 Schritte in **1 h 09 min 55 s** (~2,1 s/Schritt im Mittel über 512/768/1024 px), plus 9 × ~4 min für Probebilder = **1 h 46 min** gesamt; Spitzen-VRAM **8,4 GiB / 12 GiB** (100 % GPU-Last, ~79 °C).
- **Zwischenstände (0–2000):** Ab Schritt 750 greift der warme Ölmalerei-Stil klar; bei Schritt 500 tauchte noch vereinzelt „BUBSTIL“ als Text auf. Bis **Schritt 2000** (`bub-stil.safetensors`, 45 MB) keine Überanpassung, sauberster Gesamteindruck über alle vier Proben (insbesondere Kulisse und freigestellte Schatztruhe).
- **ComfyUI-Kompatibilität:** Das diffusers-LoRA aus AI-Toolkit lädt in ComfyUI 0.47.0 direkt über `LoraLoaderModelOnly` mit allen 80 Modulen (`80 patches attached`), ohne Warnungen und ohne Umwandlung.

## Vergleich: Base vs. destilliert (7 Motive, Seed 101)

Geprüft an 7 Motiven aus bestehenden Manifesten, die **nicht** im Trainingssatz waren (Bot-Porträt Otter-Admiral, Avatar Beagle, Märchenstammtisch Mephisto, Kulisse Jahrmarkt, Drachenspiel-Karte Eichelhäher, Wappen Galeone, Objekt auf Grün Kamin):

| Variante | Modell & Einstellungen | Prompt | Zeit/Bild (warm) | Ergebnis |
| --- | --- | --- | --- | --- |
| **A – Ohne LoRA** | `flux-2-klein-4b` (destilliert), 4 Schr., CFG 1 | voller Stil-Kopf aus Manifest | **3,9 s** | Schnell, malt aber teils ungewollte weiße Kreise, Kerzen oder Zierrahmen; verfehlt bei komplexen Prompts gelegentlich das Motiv (Eichelhäher → Fuchs). |
| **B / C – LoRA destilliert** | `flux-2-klein-4b` + `bub-stil` (0,85 / 1,0), 4 Schr., CFG 1 | `bubstil, ` + Motiv | **4,0 s** | Praktisch kein Zeitaufschlag, aber das LoRA wirkt am destillierten Modell deutlich schwächer (Porträts/Avatare bleiben eher fotorealistisch) und bei Karten-/Wappen-Prompts wird `bubstil` teils als Text ins Bild gemalt. |
| **D – LoRA Base (empfohlen)** | `flux-2-klein-base-4b` + `bub-stil` (1,0), 25 Schr., CFG 4, **leerer `CLIPTextEncode("")`** | `bubstil, ` + Motiv | **32,9 s** | **Volle Stilwirkung:** warmer Brett-&-Blatt-Tavernenstil bei Porträts, Avataren, Stammtisch, Kulissen, Karten und Objekten auf Grün – ohne langen Stil-Kopf, ohne weiße Kreise/Kerzen, ohne `bubstil`-Text. |

> **Wichtiger Hinweis zu Base + CFG > 1 in ComfyUI:** Knoten `5` (negatives Conditioning) muss ein leerer `CLIPTextEncode` (`""`) sein, **kein** `ConditioningZeroOut` – sonst übersteuern die Farben bei CFG 4–5 massiv. Im Workflow [`comfyui-flux2-klein-base-4b-stil-lora.json`](comfyui-flux2-klein-base-4b-stil-lora.json) ist das bereits richtig verdrahtet.

## Ablage der LoRA-Datei (nicht im öffentlichen Repo)

- Aktiv in ComfyUI am Desktop: `/mnt/SSD/code/comfyui/models/loras/bub-stil.safetensors` (Base-Modell verlinkt unter `/mnt/SSD/code/comfyui/models/diffusion_models/flux-2-klein-base-4b.safetensors`)
- Archiv im privaten Grafik-Repo: `../brett-und-blatt-grafik/loras/bub-stil.safetensors`
- Trainings-Checkpoints (250–2000) und Proben: `~/code/ai-toolkit/output/bub-stil/`

## Quellpfade der 45 Bilder (unter `originale/` im Grafik-Repo)

```
packages/ui/src/bots/portraits/bot-sauspieler.png
packages/ui/src/bots/portraits/bot-zahlenzwerg.png
packages/ui/src/bots/portraits/bot-mauerbaumeister.png
packages/ui/src/bots/portraits/bot-fuenferpanda.png
packages/ui/src/bots/portraits/bot-kartenkanzler.png
packages/ui/src/bots/portraits/bot-kartenprofi.png
packages/ui/src/bots/portraits/bot-marktschreier.png
packages/ui/src/bots/portraits/bot-mau-mau-meister.png
packages/ui/src/bots/portraits/bot-merkfant.png
packages/ui/src/bots/portraits/bot-pokerface.png
packages/ui/src/bots/portraits/bot-wuehlmaus.png
apps/web/src/assets/avatare/avatar-dachs.png
apps/web/src/assets/avatare/avatar-eichhoernchen.png
apps/web/src/assets/avatare/avatar-fuchs.png
apps/web/src/assets/avatare/avatar-frosch.png
apps/web/src/assets/avatare/avatar-hamster.png
apps/web/src/assets/avatare/avatar-katze.png
apps/web/src/assets/avatare/avatar-kuh.png
packages/ui/src/stammtisch/portraits/mst-eulenspiegel.png
packages/ui/src/stammtisch/portraits/mst-frauholle.png
packages/ui/src/stammtisch/portraits/mst-kater.png
packages/ui/src/stammtisch/portraits/mst-muenchhausen.png
packages/ui/src/stammtisch/portraits/mst-rotkaeppchen.png
apps/web/src/assets/kulissen/marktplatz.png
apps/web/src/assets/kulissen/hafen.png
apps/web/src/assets/kulissen/fluesterwald.png
apps/web/src/assets/kulissen/sternwarte.png
apps/web/src/assets/kulissen/schreibstube.png
apps/web/src/assets/kulissen/wuerfelstube.png
packages/ui/src/stammtisch/rooms/mst-raum-maerchenwald.png
packages/ui/src/stammtisch/rooms/mst-raum-rheinfelsen.png
apps/web/src/menu/taverne-leer-abend.png
packages/games/drachenspiel/src/ui/kulissen/wald_2x.png
packages/games/drachenspiel/src/ui/karten/bub-ds-bug_bee.png
packages/games/drachenspiel/src/ui/karten/bub-ds-c13.png
packages/games/drachenspiel/src/ui/karten/bub-ds-c42.png
packages/games/drachenspiel/src/ui/karten/bub-ds-f_marmot.png
packages/games/drachenspiel/src/ui/karten/bub-ds-farm_donkey.png
packages/games/drachenspiel/src/ui/karten/bub-ds-n_dragonmother.png
packages/games/drachenspiel/src/ui/karten/bub-ds-wild_meerkat.png
apps/web/src/wappen/fruit-bell.png
apps/web/src/wappen/tower-climb.png
apps/web/src/wappen/monastery-garden.png
apps/web/src/menu/stationen/options.png
apps/web/src/menu/stationen/online.png
```
