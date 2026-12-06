# Stil-LoRA „Brett & Blatt“ (#1421) – Stand und Übergabe

Ziel: ein eigenes Stil-LoRA auf **FLUX.2 [klein] 4B Base** (Apache-2.0), damit lokal erzeugte Bilder ohne lange Stil-Köpfe im Tavernenstil der [Stilbibel](STILBIBEL.md) gelingen. Ablauf und Hardware wie in [`lokal-erzeugen.md`](lokal-erzeugen.md) (Desktop `cornelius-desktop`, RTX 5070 12 GB).

## Stand (6.12.2026, Übergabe an Antigravity)

| Schritt | Stand |
| --- | --- |
| Trainingsbilder ausgewählt (45) | ✅ Liste mit Bildunterschriften: [`stil-lora-bildunterschriften.tsv`](stil-lora-bildunterschriften.tsv); Kontaktbogen lag Cornelius im Projekt-Thread vor, noch ohne ausdrückliches OK |
| AI-Toolkit am Desktop eingerichtet | ✅ |
| Modell geladen und geprüft | ✅ |
| Datensatz am Desktop gebaut | ✅ 45 PNG + 45 TXT |
| Konfiguration | ✅ vorbereitet, **nicht gestartet** |
| Training | ❌ offen – GPU war belegt (#1420 Gefühls-Clips, #1432 Vorleser) |
| Kontaktbogen mit/ohne LoRA | ❌ offen |
| ComfyUI-Workflow mit LoRA | ✅ Entwurf [`comfyui-flux2-klein-4b-stil-lora.json`](comfyui-flux2-klein-4b-stil-lora.json), ungetestet |
| Anleitung in `lokal-erzeugen.md` | ❌ offen (nach dem Vergleich) |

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
- 12-GB-Schalter: `quantize`/`quantize_te` mit `qfloat8`, `low_vram: true`, `gradient_checkpointing: true`
- flowmatch, `timestep_type: weighted`, `content_or_style: balanced`
- Speichern und Proben alle 250 Schritte (4 Probe-Prompts: Igel-Bäcker, Burghof, Eule auf Ast, Schatztruhe auf Grün; guidance 4, 30 Schritte, seed 42)

Ob das in 12 GB passt, zeigt erst der echte Lauf; sonst `layer_offloading` einschalten oder Auflösung 1024 weglassen.

## Nächste Schritte

1. **GPU frei?** `nvidia-smi` – ComfyUI und andere Läufe müssen beendet sein (der Lauf belegt die Karte 1,5–3 h; vorher mit Cornelius bzw. den anderen Aufgaben abstimmen).
2. Training starten:
   ```bash
   cd ~/code/ai-toolkit && .venv/bin/python run.py config/bub-stil.yaml
   ```
   Dauer, Spitzen-VRAM und gewählte Einstellungen notieren. Probebilder je 250 Schritte ansehen; bei Überanpassung (Motive der Trainingsbilder tauchen auf, Gesichter gleich) einen früheren Stand nehmen.
3. Gewählten Stand nach `~/code/comfyui/models/loras/bub-stil.safetensors` kopieren (AI-Toolkit speichert im diffusers-Format; prüfen, ob ComfyUI ihn ohne Warnung „lora key not loaded“ lädt, sonst umwandeln).
4. **Vergleich:** 6–8 Motive aus bestehenden Manifesten (`scripts/grafik/manifeste/`, z. B. je ein Porträt, Avatar, Kulisse, Kartenbild, Wappen, Gegenstand auf Grün), je gleiche Zufallszahl
   - ohne LoRA: destilliert, voller Stil-Kopf ([`comfyui-flux2-klein-4b.json`](comfyui-flux2-klein-4b.json))
   - mit LoRA am destillierten Modell: `bubstil, ` + Motiv ohne Stil-Kopf ([`comfyui-flux2-klein-4b-stil-lora.json`](comfyui-flux2-klein-4b-stil-lora.json), Knoten `14` = LoRA, Stärke 0,8–1,0 probieren)
   - mit LoRA am Base-Modell (≈20 Schritte, CFG 5; dafür `flux-2-klein-base-4b.safetensors` nach `~/code/comfyui/models/diffusion_models/` verlinken und im Workflow Knoten `1`, `7`, `10` anpassen)
   Als Kontaktbogen Cornelius vorlegen; er entscheidet, ob es Standard wird. Zeit je Bild notieren.
5. LoRA-Datei nur im privaten Grafik-Repo (z. B. `loras/bub-stil.safetensors`) bzw. am Desktop – **nie** ins öffentliche Repo. Anleitung in `lokal-erzeugen.md` ergänzen, `THIRD_PARTY.md` ggf. um AI-Toolkit/Base-Modell, Chronik-Eintrag, Issue #1421 auf `status: Review`.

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
