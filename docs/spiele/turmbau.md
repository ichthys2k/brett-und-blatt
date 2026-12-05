# Turmbau (Lernspiel, Echtzeit)

*Lernspiel für 1–30 Kinder: Wer eine Frage richtig beantwortet, setzt Steine. Gemeinsam gegen das steigende Wasser oder im Wettklettern um den höchsten Platz.*

Issue #1364 (Plan im Kommentar dort, Entscheidung Cornelius 5.12.2026: beide Arten zusammen bauen).

| Steckbrief | |
|---|---|
| Spieler | 1–30 (Lehrkraft spielt mit oder leitet nur) |
| Modi | Solo gegen Bots, Hot-Seat, online (Klassenraum mit Tafel) |
| Muster | gleichzeitig, kooperativ (Hochwasser) bzw. parallel (Wettklettern) |
| Lernstoff | eingebautes Kopfrechnen (Standard) oder jeder Auswahl-Stoff aus dem Lernen-Hub (`learnOptionSpec(['choice'], 12)`) |
| Ordner | `packages/games/tower-climb` (id `tower-climb`) |

## Ablauf je Kind

1. **Stufe wählen:** Feldstein (leicht, 2 Antworten), Ziegel (mittel, 3) oder Marmor (schwer, 4). Die Stufe kommt aus `difficulty` des Stoffs, sonst aus `level` (1–2 → 1, 3 → 2, ab 4 → 3); fehlt eine Stufe, nimmt das Spiel die nächstliegende.
2. **Frage beantworten:** richtig bringt so viele Steine bzw. Stockwerke wie die Stufe. Falsch zeigt die richtige Antwort und sperrt bis zum nächsten Takt („Kurz verschnaufen“).

Zeit läuft nur über den Systemzug `tick` (alle 2 s, der erste nach 3 s Countdown); die Regeln kennen keine Uhr.

## Hochwasser (kooperativ)

- Alle bauen an einem Turm. Ein Stockwerk braucht `max(2, 2 × Kinder)` Steine, so wächst der Turm bei jeder Klassengröße ähnlich schnell.
- Falsche Antwort: ein Stein des angefangenen Stockwerks bröckelt ab.
- Das Wasser beginnt 1,5 Stockwerke unter dem Fuß und steigt je Takt um `Grund + Takte × Beschleunigung / 100` (Tausendstel Stockwerk). Tempo langsam 47/150, normal 67/217, schnell 94/300 – eine durchschnittliche Klasse hält auf „normal“ etwa vier Minuten durch.
- Ziel offen (Rekordjagd, Rekord je Tempo und Stoff im Browser der Tafel) oder 15/25/40 Stockwerke. Ende, wenn das Wasser die Turmspitze erreicht oder das Ziel geschafft ist.
- Lehrkraft: Wasser 30 Sekunden anhalten (höchstens 3-mal) und Wasser anheben (+0,5 Stockwerke, höchstens 3-mal). So endet jede Partie sicher.

## Wettklettern

- Jedes Kind klettert an der eigenen Wand. Alle 5 Stockwerke ist ein **Lager**; eine falsche Antwort wirft zurück aufs letzte Lager.
- Ende nach 3/5/8 Minuten oder wenn jemand den Gipfel (30/50/80) erreicht. Es gewinnt, wer am höchsten ist; bei Gleichstand, wer seltener gefallen ist.

## Sichten und Geheimnisse

Jedes Kind sieht nur die eigene Frage (ohne Lösung und Fallen), andere nur Stufe und Höhe. Ereignisse gehen nur an den eigenen Platz (`eventView`), damit 30 Geräte keine Flut an Klängen bekommen. Die Auswertung im Karteikasten (`learningReport`) nennt je Frage auch die gewählte Falle.

## Bots

`turmbauerin`: wählt Stufen nach Gewicht (leicht 6/3/1, mittel 2/5/3, schwer 1/3/6) und antwortet mit der Trefferquote der Quiz-Bots (`QUIZ_BOT_KNOWS`) nach kurzer Denkzeit.

## Oberfläche

- Hochwasser: Turm auf der Insel, Steine fliegen ein, Wasser mit Pegel („noch X Stockwerke Abstand“) und Rekordlinie.
- Wettklettern: Wand mit Lagern und farbigen Kletterern (Anfangsbuchstaben), die besten fünf und die Restzeit.
- **Tafel** (📺): `RoundWall` mit QR-Code zum Beitreten; eine Lehrkraft, die nur leitet, sieht nur Tafel und Lehrerknöpfe.
- Gemalte Bilder nur im Aussehen „Taverne“ (CSS-Variablen `--tc-*` aus `src/ui/bilder.ts`), sonst schlichte Formen. Manifest `scripts/grafik/manifeste/turmbau-brett.json` (Kulisse, drei Steine, Turmspitze, Lagerfahne, Mauer, Wasser), Wappen in `wappen.json`; erzeugt lokal mit FLUX.2 [klein] 4B (`docs/grafik/lokal-erzeugen.md`).

## Offen

- Eigene Klänge (derzeit vorhandene: `mauer-stein`, `stein-fallen`, `wasser` …).
- Lava als zweite Kulisse (verschoben, Standard ist Wasser).
- Mathe-Stoff nach Klasse direkt als Standard statt des eingebauten Kopfrechnens.
