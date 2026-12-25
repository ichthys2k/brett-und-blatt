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
- Gezeichnete Formen; die gemalten Teile entfielen am 24.12.2026 mit dem Aussehen „Taverne“. Wappen in `scripts/grafik/manifeste/wappen.json`.

## Turmplatz in der Stadtwelt (24.12.2026)

Das Wettklettern gibt es auch in Mutschelbach: östlich vor dem Gartentor, allein gegen Bots, die Figur wird mit dem Turm getragen (Entscheidung Cornelius 24.12.: erst getragen, Kletterwege später als Zugabe). Code `packages/worlds/mutschelbach/src/turm/`, `ui/Turm.tsx`, `ui/TurmFenster.tsx`; der Standort ist eine Konstante in `turm/sperre.ts`. Die Runde läuft örtlich (`LocalSession`), Lernergebnisse gehen noch nicht in den Karteikasten. Weitere Etappen: 3 Klänge und Kulisse, 4 Kletterwege, VR.

### Zusammen und als Klasse (25.12.2026)

Am Turmplatz wählt man „Zusammen mit anderen“: **Hochwasser** (ein gemeinsamer Turm in der Mitte, Wasser steigt im Becken, bis 30) oder **um die Wette** (ein Turm je Person, bis 6). Gerechnet wird in einem gewöhnlichen, **privaten** Turmbau-Raum auf dem Spieleserver neben dem Stadt-Raum (`apps/web/src/console/welten/useTurmRunde.tsx`, Vertrag `packages/worlds/mutschelbach/src/turm/gemeinsam.ts`); Server und Protokoll sind unverändert. Hinein kommt nur, wer den Emoji-Code hat. In der Klassenstadt kann die Klassenleitung die Runde **für die Klasse** eröffnen: Sie steht dann wie eine Tischrunde in `room.tables` (`tisch-turm-1`), Kinder sehen „Bei der Klasse mitbauen“, die Lehrkraft kann mitbauen oder nur leiten (Wasser anhalten und anheben). Zwischen den Mitspielern gibt es nur Namen und Höhen, keinen Freitext; neue Daten werden nicht gespeichert. Die anderen oben auf dem Hochwasser-Turm sind Platzhalter-Figuren, nicht ihre Spielfiguren. Zuschauen ohne Platz geht nur, wenn man in eine schon laufende Runde kommt.

## Stausee Glems (25.12.2026)

Spielart `lake`: 24 Stockwerke bis zur Dammkrone, das Wasser beginnt unter dem Grund und steigt in Stufen wie im Hochwasser-Tempo (`LAKE_*` in `rules.ts`). Jeder Platz baut den eigenen Turm; wer nass wird, scheidet aus, wer oben ankommt, ist gerettet, Gewinner sind alle Geretteten. Bis 32 Plätze. In der Stadtwelt: `packages/worlds/mutschelbach/src/stausee/` (Form, Turmplätze, Runde gegen Bots), gemeinsame Runden über `useTurmRunde` wie am Turmplatz. Vorbild: Ringdamm bis 19,5 m, Pegel 738,35 bis 755 m ü. NN, 900 000 m³.

## Offen

- Eigene Klänge (derzeit vorhandene: `mauer-stein`, `stein-fallen`, `wasser` …).
- Lava als zweite Kulisse (verschoben, Standard ist Wasser).
- Mathe-Stoff nach Klasse direkt als Standard statt des eingebauten Kopfrechnens.
