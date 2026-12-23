# Lernen-Hub – beliebiger Lernstoff in allen passenden Spielen

Stand: 24.11.2026, Konzept auf Wunsch von Cornelius (Vorhaben #790). **H1–H5 (#791–#795) und der Pilot von H6 (#796) sind gebaut** (Abschnitt 11), H7 und H8 folgen. Baut auf den Anki-Lernpaketen (Vorhaben #101, L1–L8) auf.

> „Ich möchte, dass die Fragen als Anki-Karten abgelegt werden. Sie sollen exportierbar sein und man soll über Anki-Sets auch Fragen importieren können. Ziel ist, dass Lehrer beliebige Lernstoffe abfragen können und dafür die verschiedenen Spielformate benutzen können. […] Am besten mit einem zentralen ‚Lernen‘-Hub für Lehrer.“

## 1. Ausgangslage

**Was es schon gibt (#101):**
- Das Anki-Datenmodell in `packages/engine/src/anki/`: Sammlung, Notizen, Notiztypen, Stapel, Medien. `.apkg` lesen (alle drei Fassungen) und schreiben (Legacy 2), dazu Anki-Text ein- und ausgeben.
- Karteikasten mit FSRS (`#/lernen`) und Lernbuch im Pass.
- Pakete der Klasse (über R2 geteilt) und Lernstand je Mitglied für die Leitung (nur mit Zustimmung, Ende-zu-Ende verschlüsselt).
- Eigene Notiztypen für Spielkarten (`gameNotetypes.ts`): Spielblatt, Kampfkarte, Hof- und Rollenkarte, Quartettkarte. Konverter in beide Richtungen (`gameConverters.ts`).
- Drei Spiele nehmen ein Paket aus dem Karteikasten: Paare finden, Schwarzer Peter und Bingo, über die verborgene Option `pack`. Die Sicht lautet „Paket = Stapel“ und nutzt nur **Paare** (A ↔ B). Paare finden meldet zurück, welche Paare sicher saßen (`GameUi.learning`).

**Was fehlt:**
- **Alle anderen Fragen liegen in eigenen JSON-Formaten**, in Anki gibt es sie nicht: `content/wissensrad/fragen.json`, `content/bibelquiz/fragen.json` (auch Schatzleiter), `content/klassenspiele/*.json` (Schätzmeister, Mehrheitsfrage, Zeitstrahl), `content/wortspiele/*.json` (Verboten!, Wer bin ich?, Kategorien-Sprint).
- **Kein Notiztyp für Auswahlfragen**, Schätzfragen, Ereignisse mit Jahr oder Begriffe mit Tabuwörtern. Die Quiz-Spiele können deshalb keinen eigenen Stoff nehmen.
- **Kein zentraler Ort**, an dem eine Lehrkraft einen Stoff wählt und sieht, welche Spiele dazu passen.

## 2. Leitidee

**Ein Stoff, viele Spiele.** Die Lehrkraft pflegt ihren Stoff einmal als Anki-Paket, in Brett & Blatt oder in Anki selbst. Jedes Spiel holt sich daraus, was es braucht. Dafür gibt es eine **Lernschicht** zwischen Sammlung und Spiel:

```
Anki-Paket (.apkg / Anki-Text / eigene Sammlung / Klassenpaket / offizielles Paket)
        │  Notizen mit Notiztyp
        ▼
Lernschicht  learnItemsOf(sammlung, stapel) → Lerneinträge nach Lernart
        │  Ableitungen (z. B. Paar → Auswahlfrage mit Falschantworten aus dem Stapel)
        ▼
Spiel        bekommt nur die Lernart, die es kennt (verborgene Option), meldet Gut/Schwer zurück
```

Die Spiele kennen kein Anki. Sie kennen nur Lernarten. Die Lernschicht übersetzt fremde und eigene Notiztypen.

## 3. Lernarten und Notiztypen

| Lernart | Notiztyp (Felder) | In Anki selbst | Beispiel |
|---|---|---|---|
| **Paar** | Anki „Einfach“ / „Einfach und umgekehrt“ (Vorderseite, Rückseite) – vorhanden | wie gewohnt | „Hund“ ↔ „dog“ |
| **Auswahlfrage** | neu „Brett & Blatt: Quizfrage“: Frage, Richtig, Falsch 1–3 (optional), Erklärung, Quelle, Bild/Emoji, Stufe (1–5), Kategorie | Vorderseite Frage, Rückseite Richtig + Erklärung (offen abrufen, nichts verrät die Lösung) | „Welcher Fluss fließt durch Köln?“ |
| **Lückentext** | Anki „Lückentext“ (Cloze) – vorhanden | wie gewohnt | „Die Hauptstadt von {{c1::Frankreich}} ist Paris.“ |
| **Schätzfrage** | neu „Brett & Blatt: Schätzfrage“: Frage, Zahl, Einheit, Min, Max, Erklärung, Quelle | Rückseite Zahl mit Einheit | „Wie hoch ist die Zugspitze?“ |
| **Ereignis** | neu „Brett & Blatt: Ereignis“: Ereignis, Jahr (oder Rang), Erklärung, Quelle | „Wann war …?“ | „Mauerfall – 1989“ |
| **Begriff** | neu „Brett & Blatt: Begriff“: Begriff, Erklärung, Tabuwörter, Hinweise | Vorderseite Erklärung, Rückseite Begriff | „Photosynthese“ |
| **Steckbrief** | „Brett & Blatt: Quartettkarte“ – vorhanden | Karte mit Werten | Planeten, Tiere |
| **Meinungsfrage** | neu „Brett & Blatt: Umfrage“: Frage, Antworten (kein Lernstand, kein Richtig) | – | Einstieg, Rückblick |
| **Bild mit Zonen** (#2012) | neu „Brett & Blatt: Bildzonen“: Occlusion (Masken wie bei Ankis Bildverdeckung), Bild (eingebaute Bildtafel `figur-<tafel>.svg`), Titel, Erklärung, Beschriftungen (eine Zeile je Zone), Stufe, Thema | Bildverdeckung wie in Anki (Masken, Kopf, Zusatz, Kommentar) | Pflanzenzelle mit sechs Teilen |

**Ableitungen in der Lernschicht** (damit wenige Lernarten viele Spiele tragen):
- **Paar → Auswahlfrage:** A wird die Frage, B die richtige Antwort. Die Falschantworten kommen aus den Rückseiten anderer Notizen desselben Stapels. Bevorzugt werden Antworten gleicher Art (Zahl zu Zahl, ähnliche Länge, gleiche Kategorie bzw. gleicher Tag). So machen es Paare finden und Bingo heute schon mit Paaren.
- **Auswahlfrage → Paar:** Frage ↔ Richtig.
- **Lückentext → Auswahlfrage / Wort:** Die Lücke ist die Lösung. Die Falschantworten kommen aus anderen Lücken des Stapels.
- **Ereignis → Reihenfolge, Schätzfrage, Auswahlfrage:** Ein paar Ereignisse werden nach Jahr sortiert. Oder: „In welchem Jahr …?“ als Schätzfrage.
- **Steckbrief → Auswahlfrage, Schätzfrage, Wer bin ich?:** „Welches Tier ist am schwersten?“, Ja/Nein-Fragen aus den Werten.
- **Begriff ↔ Paar:** Begriff ↔ Erklärung.
- **Reihenfolge legen (#2297):** Eine Quizfrage mit `reihenfolge(erstes; zweites; drittes)` im Feld „Richtig“ wird zur Auswahlfrage (Antworten sind Reihenfolgen) mit dem Werkzeug `reihenfolge([…])` zum Legen (`packages/engine/src/order.ts`, Plan [`grosser-preis.md`](grosser-preis.md)).
- **Bild mit Zonen → Auswahlfrage (#2012):** Je Zone zwei Fragen: „Was ist markiert?“ (Bild mit markierter Zone, Antwort die Beschriftung) und „Wo ist …?“ (Bild mit Nummern, Antwort die Nummer; beim Tippen das Werkzeug `zone(<tafel>)` zum Antippen). Falschantworten stammen nur aus derselben Tafel. Spiele ohne Bildanzeige bekommen diese Fragen nicht (`LearnPicker images`). Konzept: [`lernen-hotspot.md`](lernen-hotspot.md).
- **Stufe fehlt** (fremde Pakete): Sie wird geschätzt aus der FSRS-Schwierigkeit im Lernstand, aus der Reihenfolge im Stapel oder aus einem Tag `stufe::3`.

**Fremde Notiztypen:** Felder werden nach Namen zugeordnet (Front/Back, Vorderseite/Rückseite, Question/Answer, Frage/Antwort). Der vorhandene Zuordnungsdialog im Anki-Text-Import (`ConsoleAnkiText.tsx`) wird zum allgemeinen Dialog „Was ist was?“. Die Zuordnung wird je Notiztyp gemerkt. Unbekannte Felder bleiben unverändert erhalten (Grundregel aus #101).

## 4. Fragen als Anki-Karten ablegen, exportieren, importieren

**Stabile Kennungen:** Jede mitgelieferte Frage bekommt eine feste Anki-`guid` (z. B. `bub:wissensrad:17`) und eine Notiz-id aus `idFromSeed`. Ein erneuter Import in Anki oder Brett & Blatt **aktualisiert** dann die Frage, statt sie doppelt anzulegen, und der Lernstand bleibt erhalten.

**Wo die mitgelieferten Fragen im Repo liegen – entschieden (Cornelius, 24.11.2026): Anki-Text als Quelle (Weg 2).** Die übrigen Wege stehen zum Nachvollziehen da.
1. **JSON bleibt Quelle, Anki wird beim Bauen erzeugt.** Ein Erzeuger (`scripts/inhalte-anki.mjs` bzw. Funktionen in der Engine) macht aus jedem Katalog eine `AnkiCollection` und schreibt beim Bauen `.apkg` und Anki-Text neben die App. Vorteile: Die Dateien bleiben im Repo lesbar und prüfbar (Diffs, Tests, Server-Routen bleiben). Nachteil: Zwei Formen desselben Inhalts, ein Rundlauf-Test muss sie gleich halten.
2. **Anki-Text als Quelle – gewählt.** `content/<spiel>/<paket>.txt` mit Kopfzeilen `#separator:tab`, `#html:true`, `#notetype:`, `#deck:`, `#columns:` und `#guid column:` (feste Kennung je Frage). Die Dateien sind näher an Anki und lassen sich trotzdem lesen und in Diffs prüfen. Alle Kataloge, Server-Routen und Tests ziehen dafür um. Felder mit mehreren Zeilen stehen als HTML (`<br>`) in einer Zeile. Damit Anki die Datei ohne vorhandenen Notiztyp lesen kann, liefert der Build zusätzlich ein `.apkg` mit den Notiztypen. Laden und Prüfen übernimmt `anki/textfile.ts` (vorhanden) plus die Lernschicht. Ein Test sichert, dass jede Datei fehlerfrei liest und jede guid eindeutig ist.
3. **`.apkg` im Repo.** Diese Dateien sind binär und in Diffs nicht prüfbar. Nicht empfohlen.

**Zur Laufzeit gilt in allen drei Fällen:** Die Spiele lesen jeden Stoff über die Lernschicht. Mitgelieferte Pakete stehen im Hub als **„Offizielle Pakete“**: ansehen, als `.apkg` oder Anki-Text herunterladen, „In meine Sammlung übernehmen“ und dort bearbeiten.

**Import (vorhanden, wird erweitert):**
- `.apkg` aus Anki oder AnkiWeb (L3) und Anki-Text bzw. Tabelle aus Excel oder Google Sheets mit Tab oder Semikolon (L2).
- **Neu:** Nach dem Einlesen zeigt der Hub je Stapel, welche Lernarten er enthält und welche Spiele er trägt, z. B. „42 Paare, 18 Auswahlfragen → passt zu 14 Spielen“.
- **Neu:** KI-Vorlage je Lernart (`lib/aiPrompt.ts` erweitern). Die Lehrkraft lässt sich Fragen im Spaltenformat schreiben und fügt sie ein. Sie prüft die Fragen selbst, und der Hub weist darauf hin.

**Export:**
- `.apkg` (Legacy 2, vorhanden) mit den Brett-&-Blatt-Notiztypen samt Vorlagen und CSS, damit die Karten in Anki gut aussehen.
- Anki-Text.
- **Neu: Druckvorlagen** – Bingo-Bögen, Domino-Steine, Quartettkarten und Fragekarten zum Ausschneiden.

## 5. Alle 64 Spiele nach Eignung

Gezählt sind alle Ordner unter `packages/games/`, auch das Wissensrad (Entwurf) und das Plattenjahr (nicht gelistet).

**Stufen:**
- **A – Stoff ist der Spielinhalt:** Das Spiel wird mit eigenem Stoff zum Lernspiel.
- **B – Variante mit Stoff:** Das Spiel bekommt eine eigene Lern-Variante.
- **H – Quiz-Hülle:** Das Spiel bleibt, wie es ist. Vor dem Zug kommt eine Frage aus dem Stoff (Abschnitt 6).
- **M – Mathe mit eigenem Aufgabenerzeuger:** Der Stoff kommt aus Einstellungen, nicht aus einem Paket.
- **C – nicht sinnvoll:** Lange Strategie, Echtzeit oder ein reines Kartenspiel ohne Wissensbezug.

### A – Stoff ist der Spielinhalt (12)

| Spiel | id | Lernart | Heute | Was zu tun ist |
|---|---|---|---|---|
| Paare finden | `pairs` | Paar | ✅ eigenes Paket, Lernstand | auch Auswahlfrage/Begriff als Paar annehmen |
| Bingo | `bingo` | Paar | ✅ eigenes Paket | Lernstand für alle, Bögen drucken |
| Schwarzer Peter | `black-peter` | Paar | ✅ eigenes Paket | Lernstand für alle |
| Quartett | `quartett` | Steckbrief | Kartensets über Anki, ohne Lernstand | Lernstand, Steckbrief-Editor im Hub |
| Bibel-Quiz | `bible-quiz` | Auswahlfrage (+ Emoji) | eigener JSON-Katalog | Katalog als offizielles Paket, eigener Stoff |
| Die Schatzleiter | `treasure-ladder` | Auswahlfrage mit Stufe 1–5 | nur Bibel-Paket | = S5 #768 über die Lernschicht |
| Wissensrad | `knowledge-wheel` | Auswahlfrage in 6 Kategorien | eigener JSON-Katalog | 6 Kategorien = 6 Unterstapel oder Tags |
| Schätzmeister | `estimate` | Schätzfrage (auch aus Ereignis, Steckbrief) | JSON-Pakete | eigener Stoff |
| Zeitstrahl | `timeline` | Ereignis (Reihenfolge) | feste Reihen in JSON | Reihen aus Ereignissen mit Jahr ziehen |
| Galgenmännchen | `hangman` | Begriff / Paar (Hinweis + Wort) | eingebaute Wortliste | Fachwörter mit Hinweis, Lückentext |
| Verboten! | `describe-duel` | Begriff (Tabuwörter) | JSON-Pakete | eigener Stoff; ohne Tabuwörter nur Erklären |
| Wer bin ich? | `who-am-i` | Steckbrief / Begriff | JSON-Pakete | Ja/Nein-Fragen aus Steckbrief-Werten |

### B – Variante mit Stoff (8)

| Spiel | id | Idee |
|---|---|---|
| Domino | `dominoes` | **Lern-Domino:** Jede Steinhälfte trägt A oder B, angelegt wird, was zusammengehört (Paar). Klassiker im Unterricht, auch zum Drucken. |
| Fix gefunden! | `symbol-match` | Begriffe statt Symbole: Auf zwei Karten gibt es genau ein zusammengehöriges Paar (A auf der einen, B auf der anderen Karte). |
| Enten-Rallye | `duck-rally` | Statt Rechenaufgaben Auswahlfragen aus dem Stoff – das Wettrennen bleibt. |
| Flüsterwald | `whisper-wood` | ✅ Die 13 verlorenen Dinge kommen aus dem Stoff (Bild oder Begriff), gemeldet wird mit der Erklärung (#1138). |
| Kategorien-Sprint | `category-sprint` | ✅ Kategorien aus dem Stoff (Kategorie/Unterstapel), freie Eingaben mit +5 Stoffwort-Bonus (#1138). |
| Wortgitter | `scrabble` | ✅ Fachwortschatz als zusätzliches Wörterbuch mit +5 Bonus für Stoffwörter (#1138). |
| Wort-Salat | `word-salad` | ✅ Das Stammwort kommt aus dem Stoff (langes Fachwort ≥ 7 Buchstaben, Stammwort zählt selbst, #1138). |
| Mehrheitsfrage | `majority` | ✅ Meinungsfragen der Lehrkraft (Umfrage `poll`) als Einstieg oder Rückblick – kein Lernstand (#1138). |

### H – Quiz-Hülle (16)

Hier gibt es nur Felder, Steine oder Würfe, wenn die Frage davor richtig beantwortet ist. Das kennen viele aus dem Unterricht („Quiz-Tic-Tac-Toe“).

| Spiel | id | So greift die Hülle |
|---|---|---|
| Tic-Tac-Toe | `tic-tac-toe` | Feld setzen nur nach richtiger Antwort (Pilot) |
| Ultimate Tic-Tac-Toe | `ultimate-tic-tac-toe` | wie oben |
| Vier in einer Reihe | `four-in-a-row` | Stein einwerfen nach richtiger Antwort (Pilot) |
| Gomoku | `gomoku` | wie oben |
| Schiffe versenken | `battleship` | Schuss nur nach richtiger Antwort (Pilot) |
| Nicht ärgern! | `ludo` | Würfeln nach richtiger Antwort, falsch = aussetzen |
| Rübenacker | `turnip-patch` | wie Nicht ärgern!, für Jüngere mit Bildfragen |
| Maulwurfsgänge | `mole-tunnels` | wie oben |
| Mühle | `mill` | Zug nach richtiger Antwort (eher für Ältere) |
| Dame | `checkers` | wie Mühle |
| Reversi | `reversi` | wie Mühle |
| Mau-Mau | `mau-mau` | Ablegen nach richtiger Antwort, sonst ziehen |
| Eins! | `uno` | wie Mau-Mau |
| Würfelblock | `kniffel` | Ein Extrawurf je richtiger Antwort |
| Mäxle | `maexle` | Falsche Antwort kostet ein Leben |
| Farbe & Form | `color-and-shape` | Ziehen nach richtiger Antwort |

### M – Mathe mit eigenem Aufgabenerzeuger (3)

Ausbau für Mathe insgesamt (Aufgabenvorlagen, Fehlerkatalog, Zahlenstrahl, Hub-Anbindung, Pakete): [Mathe im Lernen-Hub](mathe-lernen.md), Vorhaben #1126.

| Spiel | id | Anbindung |
|---|---|---|
| Zielzahl | `target-number` | Lernstand je Aufgabenart statt Paket; Hub verlinkt mit Voreinstellung |
| Teiler-Duell | `factor-grid` | wie oben |
| Rechenmauer | `number-wall` | wie oben |

### C – nicht sinnvoll (25)

Schach (`chess`), Vierer-Schach (`four-player-chess`), Go (`go`), Sternhalma (`chinese-checkers`), Drachentürme (`dragon-towers`), Skat (`skat`), Schafkopf (`schafkopf`), Doppelkopf (`doppelkopf`), Binokel (`binokel`), Poker (`poker`), Elf zuerst! (`elevens`), Marktstände (`market-stalls`), Drachenspiel (`drachenspiel`), Narrenhof (`color-sorter`), Solitaire (`solitaire`), Kartenblitz (`ligretto`), Speed (`speed`), Präsident (`president`), Zehn Stufen (`ten-stages`), Grafschaft (`grafschaft`), Marktplatz (`marketplace`), Tiefflug (`low-flight`), Obstglocke (`fruit-bell`), Wölfe im Schafspelz (`wolves-sheep`), Plattenjahr (`record-year`, eigener Musikinhalt).

Technisch ließe sich die Quiz-Hülle auch um viele dieser Spiele legen. Der Hub bietet sie nicht eigens an; „Mit Fragen“ gibt es seit Etappe 4 von #2216 trotzdem in der Einrichtung jedes rundenbasierten Spiels (6.4).

**Summe:** 12 + 8 + 16 + 3 + 25 = 64.

## 6. Systemweite Umsetzung

### 6.1 Lernschicht in der Engine (`packages/engine/src/learn/` bzw. `anki/learnItems.ts`)
- `type LearnKind = 'pair' | 'choice' | 'estimate' | 'event' | 'term' | 'profile' | 'poll'`.
- `learnItemsOf(col, deckIds, mapping?)` liefert typisierte Einträge mit Notiz-Kennung (für den Lernstand), Stufe, Kategorie und Medien.
- `derive(items, kind, rng)` – die Ableitungen aus Abschnitt 3, mit `distractorsFor(item, pool, rng)`. Distraktoren nur aus dem Seed-Rng, damit online alle dasselbe sehen.
- Reine Logik, getestet wie `anki-*.test.ts`.

### 6.2 Spiele melden, was sie können
- Neu im Steckbrief: `GameInfo.learn?: { kinds: LearnKind[]; min: number; variant?: string; hull?: boolean }`.
  - `kinds`: Lernarten, die das Spiel annimmt.
  - `min`: so viele Einträge braucht das Spiel mindestens.
  - `variant`: Name der Lern-Variante, z. B. „Lern-Domino“.
- Der Hub findet passende Spiele so automatisch, wie die Bibliothek heute die Spiele findet.
- `tests/repo.test.ts` prüft: Jedes Spiel mit `learn` nimmt die verborgene Lern-Option an und besteht die Vertragsprüfungen mit einem Probepaket je Lernart.

### 6.3 Übergabe an das Spiel
- Die verborgene Option `pack` (heute nur Paare) wird zur allgemeinen Option `lern`: `{ n: Name, k: Lernart, e: [[Kennung, …Felder]] }`. Die Lernschicht kodiert und dekodiert sie, der Server prüft sie mit demselben Decoder.
- **Größe:** Online sind 14 000 Zeichen erlaubt, das sind grob 60–100 Fragen. Für größere Stoffe nimmt der Raum eine **Paket-Kennung** und lädt das Paket über den vorhandenen Paketspeicher (R2, `PackageShare`). Die Option trägt dann nur Kennung und Auswahl.
- **Geheimnis online:** Bei Quiz-Spielen steht die Lösung im Stoff. Heute sehen alle Mitglieder eines Raums die Optionen. **Zu prüfen in `packages/online/src/room.ts`:** Die Lern-Option darf bei Quiz-Spielen nicht an die Clients zurückgehen, nur der Server kennt sie. Die Spiele zeigen Antworten wie bisher erst nach der Auflösung (`playerView`).

### 6.4 Quiz-Hülle `withQuiz(spiel)` – „Mit Fragen“ (#796, Etappe 4 von #2216)
- **Für jedes rundenbasierte Spiel.** In der Einrichtung und in der Online-Lobby gibt es den Schalter „Mit Fragen“. Er wechselt zur Fassung `quiz-<id>`, die beim Laden aus dem Grundspiel entsteht (`packages/engine/src/quiz-hulls.ts`, `quizEligible`, gemeinsam für Web-App, Server und VR-App) – keine eigenen Pakete, keine eigenen Kacheln. Nur Tic-Tac-Toe, Vier in einer Reihe und Schiffe versenken stehen zusätzlich im Lernen-Hub.
- **Ausgenommen** (`QUIZ_EXCLUDED`): Echtzeit (`button-quiz`, `duck-rally`, `einer-gegen-alle`, `estimate`, `fruit-bell`, `majority`, `symbol-match`, `tafelrunde`, `timeline`, `tower-climb`, `who-has`, `wolves-sheep`), Tempospiele um die Wette (`ligretto`, `speed`, `bingo`, `number-wall`, `target-number`, `category-sprint`, `word-salad`, `describe-duel`), Spiele, die selbst bei jedem Zug fragen (`bible-quiz`, `knowledge-wheel`, `team-relay`, `treasure-ladder`), und `drachenspiel` (hat das Lern-Drachenspiel). Entwürfe und unverlinkte Spiele sind nie dabei.
- **Vorrat:** Eine richtige Antwort speichert genau einen Zug. Antworten darf man jederzeit, auch während andere ziehen; die Antwort hält keine Uhr an und verwirft keinen rechnenden Bot (`GameModule.keepsClock`, `SELF_CALL_MOVE_TYPES`).
- **Eine Frage je Runde am Zug**, nicht je Einzelzug. Zwangszüge sind frei (Würfeln nicht), Vormerken (`toggle…`) verbraucht nichts. Spielen alle nebeneinander, endet die Runde, wenn der Platz nicht mehr dran ist; im Narrenhof mit der Vorführung, im Weg zum Drachenei mit „Fertig“ (`QUIZ_TURN_MOVES`). Wer allein spielt, braucht je Zug eine Frage. Ein Zusatzzug unmittelbar danach (etwa Aussetzen zu zweit) gehört noch zur selben Runde.
- **Falsche Antwort:** kein Zufallszug mehr; die Lösung wird gezeigt, dann kommt eine neue Frage. Läuft die Zugzeit ab, zieht der Standardzug des Spiels (`quizTimeout`), sonst entfällt die Frage und der Bot zieht (`quizSkip`); beide kann nur die Spielleitung schicken.
- **Antworten:** Wählen, Tippen oder **Gemischt** (23.12.2026): Aufgaben mit Antwort-Werkzeug werden mit ihm eingegeben, alle anderen gewählt (`typed` je Frage, `isTypedQuestion`).
- **Bots** würfeln je Stufe, ob sie die Antwort wissen (`quizBot`), und versuchen es bis zur richtigen.
- **Gemeinsames Gerät:** kein Vorarbeiten – nur wer dran ist, sieht eine Frage.
- **Oberfläche** (`withQuizUi`): Fragefläche unter dem Spielfeld (quer ab 900 px daneben), einklappbar, mit „Zug frei“ und wer schon bereit ist. Jede Sicht enthält nur die eigene Frage, Zuschauende keine.

**Abwägung Wartezeit:** Vorarbeiten während der fremden Züge nimmt die Fragepause weitgehend aus dem Spielablauf; der Vorrat von nur einem Zug verhindert, dass jemand viele Züge auf Halde sammelt und das Lernen vom Spielen trennt. Nachteile: Die Frage konkurriert am Handy mit dem Blick aufs Spielfeld (darum einklappbar), am gemeinsamen Gerät geht es nicht, und falsche Antworten ohne Ersatzzug können die Runde aufhalten (mit Zugzeit begrenzt). Bei Spielen mit vielen Einzelzügen je Runde (Solitaire, allein) fragt die Hülle oft.

**Grenzen:** Außer der Reihe stehen keine Züge in `legalMoves`; 3D-Modus, VR-App und Text-Client lesen die offene Frage deshalb aus der Sicht (seit Etappe 5). Antwort-Werkzeuge gibt es in VR und im Text-Client nur in vereinfachter Form bzw. als Text; im Text-Client lassen sich Bildzonen und lange Formentabellen nicht lösen (dort gibt `antwort ?` auf). Der Tipp-Knopf hilft erst, wenn der Zug frei ist. Quiz-Fassungen stehen nicht in Turnieren.

### 6.5 Lernstand aus jedem Spiel
- `GameUi.learning.report` gibt es schon (Paare finden). Es wird zur Pflicht für alle Spiele mit `learn`: Jede gestellte Frage meldet sich mit Gut, Schwer oder Nochmal.
- Weiter gilt: nie vor der Fälligkeit, und importierte fremde Pakete melden in ihren eigenen Lernstand.
- In der Klasse fließen die Ergebnisse in die vorhandene Übersicht der Leitung, nur mit Zustimmung und Ende-zu-Ende verschlüsselt.

### 6.6 Server
- Die Server-Routen der offiziellen Pakete laufen über eine gemeinsame Route `/inhalte/<paket>` (Anki-Sicht und JSON), statt je Spiel eine eigene.
- Die Online-Spielleitung dekodiert die Lern-Option mit der Lernschicht. Sie lädt große Pakete per Kennung aus R2.

## 7. Der Lernen-Hub

Der heutige Reiter „Lernen“ (`#/lernen`, Karteikasten) wird zum Hub. Gebaut wird nur aus den Konsolen-Bausteinen (`Kns…`). Jede neue Route bekommt ihren Eintrag in `consoleTabs.ts` und ihren Bildschirm in `console/screens.tsx`.

| Unterreiter | Inhalt |
|---|---|
| **Heute** | fällige Karten (wie heute), zuletzt gespielte Lernspiele, Aufgaben der Klasse |
| **Stoffe** | Meine Pakete, Pakete der Klasse, Offizielle Pakete; je Stapel Abzeichen der Lernarten („30 Paare · 12 Auswahlfragen“) |
| **Erstellen** | Assistent: Lernart wählen → Formular mit Vorschau als Spielkarte, Tabelle einfügen, KI-Vorlage oder Anki-Paket einlesen |
| **Spielen** | Stoff wählen → Kacheln aller passenden Spiele nach Stufe (A, B, H), mit Hinweis, was fehlt („braucht 6 Paare, hat 4“; „Falschantworten werden aus dem Stapel ergänzt“) → wer spielt: allein, am Tisch (Hot-Seat), Klasse online (Raum mit Code/QR), Beamer (Tisch-Bildschirm, Turnier) |
| **Klasse** | Paket in die Klasse legen; Aufgabe stellen („bis Freitag: Schatzleiter mit Stapel Römer, Stufe 10“); Klassenspiel starten |
| **Auswertung** | schwache Karten der Klasse, Fortschritt je Kind (mit Zustimmung), Ergebnisse der Klassenspiele |
| **Ausgeben** | `.apkg`, Anki-Text, Druckvorlagen |

**Weg einer Lehrkraft in drei Schritten:** **Stoff** (einlesen oder schreiben) → **Spiel** (Kachel antippen) → **Runde** (allein, Klasse oder Beamer). Alles Weitere, also Optionen, Stufen und Unterstapel, hat Voreinstellungen und steht ausgeklappt darunter.

Zuständig für die Rechte ist die Rolle „Lehrkraft“ (#741). Lernen selbst steht allen offen, auch Familien und Einzelnen.

## 8. Schritte (Vorschlag für ein Vorhaben mit Unter-Issues)

1. **H1 (#791) Lernschicht und Notiztypen:**
   - neue Notiztypen Quizfrage, Schätzfrage, Ereignis, Begriff, Umfrage
   - `learnItemsOf`, Ableitungen, Distraktoren, Tests
   - Größe M
2. **H2 (#792) Offizielle Pakete als Anki-Text:**
   - alle Kataloge unter `content/` einmalig nach Anki-Text umstellen (mit stabilen guids), JSON-Dateien entfernen
   - Spiele, Server-Routen, `tests/katalog.ts` und `apps/web/kataloge.ts` lesen die Textdateien über die Lernschicht
   - `.apkg` mit Notiztypen beim Bauen, Test: jede Datei liest fehlerfrei, guids eindeutig
   - Größe M
3. **H3 (#793) Quiz-Spiele lesen eigenen Stoff:**
   - Schatzleiter (= S5 #768), Wissensrad, Bibel-Quiz, Schätzmeister, Zeitstrahl, lokal und online
   - geheime Lern-Option, Lernstand
   - Größe L
4. **H4 (#794) Hub-Oberfläche:**
   - Unterreiter, Erstellen-Assistent je Lernart, Spiel-Eignung aus `GameInfo.learn`
   - Größe L
5. **H5 (#795) Weitere A-Spiele:**
   - Galgenmännchen, Verboten!, Wer bin ich?, Lernstand für Quartett, Bingo, Schwarzer Peter
   - Größe M
6. **H6 (#796) Quiz-Hülle:**
   - `withQuiz` mit Pilot Tic-Tac-Toe, Vier in einer Reihe und Schiffe versenken, dann die übrigen H-Spiele
   - Größe M
7. **H7 (#797) B-Varianten:**
   - Lern-Domino, Fix gefunden! mit Begriffen, Enten-Rallye mit Fragen, Flüsterwald, Kategorien-Sprint
   - je S–M
8. **H8 (#798) Klasse:**
   - Aufgaben mit Frist, Auswertung, Druckvorlagen, große Pakete im Raum per Kennung
   - Größe M

**Reihenfolge:** H1 und H2 zuerst, weil alle anderen Schritte darauf bauen. H3 und H4 bringen den größten Nutzen für Lehrkräfte. H6 bringt mit wenig Arbeit viele Spiele dazu.

## 9. Risiken und offene Punkte

- **Lösungen online:** siehe 6.3. Muss vor H3 online gelöst sein.
- **Güte der Falschantworten** bei abgeleiteten Fragen: Antworten gleicher Art, keine Dubletten. Die Lehrkraft kann je Frage eigene Falschantworten eintragen, eigene gehen vor abgeleiteten.
- **Rechte an fremden Paketen:** Fremde Pakete aus AnkiWeb dürfen nur privat oder in der Klasse geteilt werden, wie heute auch. Offizielle Pakete stehen unter CC BY-SA 4.0.
- **Medien:** Bilder in Fragen laufen durch `CardHtml` und den Bereiniger. Fremdes JavaScript läuft nie.
- **Stufen fremder Pakete** sind nur geschätzt. Die Schatzleiter braucht je Stufe mindestens drei Kandidaten, sonst rückt sie benachbarte Stufen nach.
- **Kinder ohne Lesefähigkeit:** Fragen mit Bild und Vorlesen (`{{tts}}` gibt es schon) für Rübenacker und Paare finden.

## 10. Entscheidungen (Cornelius, 24.11.2026)

1. **Quelle der mitgelieferten Fragen:** Anki-Text als Quelle (Abschnitt 4, Weg 2).
2. **Erste Runde:** H1–H4 (Lernschicht, offizielle Pakete, Quiz-Spiele mit eigenem Stoff, Hub). Quiz-Hülle und Varianten danach.
3. **Issues:** Vorhaben #790 mit den Unter-Issues H1–H8 (#791–#798) auf `status: Idee`; S5 #768 wird Teil von H3 (#793).

## 11. Umgesetzt

**H1 Lernschicht (#791, 24.11.2026):**
- Notiztypen in `packages/engine/src/anki/gameNotetypes.ts` (`BUB_LEARN_NOTETYPES`). Abweichend vom Entwurf in Abschnitt 3 hat die Quizfrage zusätzlich das Feld **Schwierigkeit** (1–3, Bibel-Quiz und Wissensrad), neben **Stufe** (1–5, Schatzleiter). Das Ereignis hat getrennte Felder **Jahr** und **Rang** und dazu **Reihe**. Der Begriff hat zusätzlich **Bild** und **Auch richtig** (andere Schreibweisen).
- Lernschicht in `packages/engine/src/anki/learnItems.ts`:
  - `learnItemsOf`, `suggestMapping` (Zuordnung fremder Felder nach Namen), `deriveItems`, `distractorsFor`, `eventSeries`, `learnWords`
  - Option `lern` mit `encodeLearnOption`, `decodeLearnOption` und `learnOptionSpec`. Die Option prüft sich über das neue `OptionSpec.validate` in `resolveOptions`, auf dem Server und im Browser mit demselben Code.
  - Die Lernart **Lückentext** heißt `cloze` und steht als eigene Lernart neben den anderen.
- `GameInfo.learn` ist angelegt. Es wird noch von keinem Spiel gesetzt, das kommt mit H3.
- Noch offen (H3): die Stufe fremder Pakete aus der FSRS-Schwierigkeit schätzen, die geheime Lern-Option online.

**H2 Offizielle Pakete (#792, 24.11.2026):**
- Jede frühere JSON-Datei ist eine Anki-Textdatei gleichen Namens unter `content/`. Mehrere Pakete eines Katalogs (Schätzmeister, Verboten! …) stehen in einer Datei, getrennt durch die Stapel-Spalte. Das weicht vom Vorschlag `content/<spiel>/<paket>.txt` ab, damit jeder Verbraucher wie bisher genau eine Datei liest.
- Format, Leser und Schreiber stehen in `packages/engine/src/anki/contentPacks.ts`.
- Im Build liegen alle Dateien als `inhalte/<pfad>.txt` und `.apkg` neben der App, dazu `inhalte/index.json`. Der Hub (H4) zeigt sie dort als „Offizielle Pakete“.
- `adoptContentPack` ist „In meine Sammlung übernehmen“: Ein erneuter Import aktualisiert über die guid, Notiz-ids und Lernstand bleiben.
- Von Hand zu prüfen: ein `.apkg` in Anki-Desktop importieren (z. B. `inhalte/wissensrad/fragen.apkg`).

**H3 Quiz-Spiele mit eigenem Stoff (#793, 24.11.2026):**
- Schatzleiter (= S5 #768), Bibel-Quiz, Wissensrad, Schätzmeister und Zeitstrahl nehmen die Option `lern` an. Die Mindestmengen stehen in `GameInfo.learn`.
- Der Stoff liegt nur im Spielstand. Online gehen über `OptionSpec.redact` und `publicOptions` nur Name und Anzahl an die Clients (6.3 gelöst).
- Antworten melden sich als Gut oder Schwer an den Karteikasten. „Nochmal“ meldet kein Spiel; das bleibt wie in #223 dem Karteikasten vorbehalten.
- Der Zeitstrahl meldet keinen Lernstand, weil eine Runde aus mehreren Karten besteht.
- Die Stapelwahl in Einrichtung und Lobby übernimmt `LearnPicker`.
- Noch offen: die Stufe fremder Pakete aus der FSRS-Schwierigkeit schätzen. Bis dahin gilt die Reihenfolge im Stapel.

**H4 Hub-Oberfläche (#794, 24.11.2026):**
- Die Unterreiter Heute, Stoffe, Erstellen, Spielen, Klasse, Auswertung und Ausgeben stehen unter `#/lernstoff/<teil>`.
- Klasse und Auswertung verlinken vorerst die vorhandenen Klassen und zeigen den eigenen Lernstand.
- Aufgaben mit Frist und die Auswertung der Klassenspiele folgen mit H8 (#798); die Druckvorlagen sind seit #1173 fertig.

**H5 Weitere A-Spiele (#795, 24.11.2026):**
- Galgenmännchen, Verboten! und Wer bin ich? nehmen eigenen Stoff an.
- Bingo und Schwarzer Peter melden den Lernstand bei eigenem Paket.
- Offen: das Quartett. Seine Karten aus Anki brauchen erst eine Zuordnung zur Karteikarte.

**H6 Quiz-Hülle (#796, 24.11.2026, Pilot):**
- `withQuiz` und `withQuizUi` stehen. Gebaut sind Tic-Tac-Toe, Vier in einer Reihe und Schiffe versenken als `quiz-…`.
- Sie erscheinen nur im Hub, sind aber online spielbar (Entscheidung Cornelius).
- Bei falscher Antwort gab es zunächst einen Zufallszug; seit Etappe 4 von #2216 nicht mehr (6.4).
- Bots würfeln mit `quizBot`, ob sie die Antwort wissen. Ein Client könnte diesen Zug auch selbst schicken; er umgeht damit die Frage, erfährt aber keine Lösung.
- Seit Etappe 4 von #2216 gilt die Hülle für alle rundenbasierten Spiele, ohne eigene Pakete (6.4).

**H7 Lern-Varianten mit eigenen Regeln (#1139, Teil Claude, 3.12.2026):**
- Lern-Domino (`dominoes`), Fix gefunden! mit Begriffen (`symbol-match`) und Enten-Rallye mit Fragen (`duck-rally`) nehmen die Option `lern` an; Einzelheiten und Dateien in `docs/CHRONIK.md`.
- Mindestmengen: 7 Paare (Domino), 13 Paare (Fix gefunden!), 8 Fragen (Enten-Rallye). Darunter läuft das gewöhnliche Spiel.
- Fix gefunden!: Mehr als zwei Karten teilen ein Symbol, daher stehen A und B nur bei etwa 57–67 % der Kartenpaare auf verschiedenen Karten.
- Bots der Enten-Rallye würfeln wie die Quiz-Hülle über den Zug `quizBot`, ob sie die Antwort wissen.
- Die Druckvorlage des Lern-Dominos gibt es seit #1173 (Hub, Reiter „Ausgeben“; `packages/engine/src/anki/printSheets.ts`).

**H7 B-Varianten – Wortspiele und Umfragen (#797, #1138, Teil Gemini, 3.12.2026):**
- Wort-Salat (`word-salad`, `term`/`cloze`/`pair`, min 5): Stammwörter ≥ 7 Buchstaben aus `learnWords`, Stammwort selbst zählt immer, Lernstand am Rundenende.
- Kategorien-Sprint (`category-sprint`, `term`/`pair`, min 3): Kategorien aus dem Stoff, freie Eingaben wie bisher, Stoffwörter gelten direkt und geben +5 Bonus, Lernstand je gefundenem Stoffwort.
- Wortgitter (`scrabble`, `term`/`cloze`/`pair`, min 5): Fachwortschatz aus `learnWords` als Zusatzwörterbuch (gültig auch bei strenger Wortliste, +5 Bonus je Stoffwort), Lernstand je gelegtem Stoffwort.
- Flüsterwald (`whisper-wood`, `term`/`pair`, min 13): 13 verlorene Dinge aus dem Stoff (Begriff/Seite B bzw. Emoji auf dem Baumplättchen, Erklärung/Seite A auf der Wunschkarte am Schloss), ungesehene Dinge in `playerView` verborgen, Lernstand je Meldung.
- Mehrheitsfrage (`majority`, `poll`, min 5): eigene Umfragen der Lehrkraft ohne Lernstand.

**Fragen-Import (#1767, 18.12.2026):** Lehrkräfte holen vorhandene Fragenbanken ins System: „Meine Pakete“ → „Fragenbank einlesen“ (Dialog `apps/web/src/console/packs/ConsoleQuestionImport.tsx`, Hinweiszeile auch im Lernen-Hub unter „Stoffe“).
- **Formate** (Erkennung durch `@teacherdotdev/question-commons` 0.3.1, Apache-2.0, eigener nachgeladener Chunk `fragenimport`, `apps/web/src/lib/questionImport.ts`): Kahoot- und Blooket-Tabelle (.xlsx, .csv), Quizlet-Export (.txt, wird als Paare gelesen, wenn nichts anderes passt), Moodle XML, GIFT und Aiken, QTI-Dateien und -Pakete (Canvas, Brightspace, Blackboard; .zip, .imscc, .xml), Respondus, Brightspace-CSV, Blackboard-Pools. Der PDF-Leser (Google-Forms-Ausdrucke) ist abgeschaltet, `unpdf` ist im Build durch `src/lib/unpdfLeer.ts` ersetzt.
- **Abbildung** (reine Logik `packages/engine/src/fragenimport/index.ts`, `convertQuestionBanks`): Einfachwahl → Quizfrage (höchstens drei Falschantworten, mehr werden mit Hinweis gekürzt); Wahr/Falsch → Quizfrage; Kurzantwort und Zahl → Begriff (weitere erlaubte Antworten unter „Auch richtig“, Toleranz im Hinweis); Lücken → Lückentext (nur die erste erlaubte Antwort je Lücke); Zuordnung (und Quizlet-Karten) → Paare im Schwesterstapel „… (Paare)“. Stapel `Fragen-Import::<Name>`, guid `bub:import:<Hash aus Stapel und Inhalt>`, ein erneutes Einlesen derselben Datei aktualisiert statt zu verdoppeln.
- **Prüfbericht:** Übersprungen werden mit Grund und Zeile Fragen ohne Text oder richtige Antwort, Mehrfachwahl mit mehreren richtigen Antworten, Reihenfolge-Fragen, Freitext ohne Musterantwort und alles, was die Bibliothek nicht lesen kann; „Übernommen mit Einschränkung“ nennt weggelassene Bilder, gekürzte Falschantworten und nicht ausgewertete Toleranzen. HTML aus der Datei wird auf Absätze, Fett, Kursiv, Listen, Hoch/Tief und Formeln `\(…\)` reduziert und später beim Import bereinigt; Bilder werden nicht übernommen.
- **Datenschutz:** Alles läuft im Browser, nichts geht an den Server. Lizenzen in `THIRD_PARTY.md`.
- **Tests:** `apps/web/test/questionImport.test.ts` (Beispieldateien je Format durch die echte Bibliothek bis in die Sammlung und den Lernstoff), `packages/engine/test/fragenimport.test.ts`.
- **Offen:** Bilder aus den Dateien (die Bibliothek liefert sie, der Import legt noch keine Medien an); Reihenfolge- und Mehrfachwahl-Fragen; Schlagwörter (`fach::`, `klasse::`) aus den Themen der Datei; Formatwahl von Hand, wenn die Erkennung falsch liegt; PDF.

- **Lernpaket einlesen und ausgeben (19.12.2026, Refs #1767):** Ein gemeinsamer Einlese-Dialog und ein gemeinsamer Ausgabe-Dialog in „Meine Pakete“ (und „Ausgeben“ im Lernen-Hub), alle Formate gleichberechtigt: Anki-Text, Anki-Paket, CSV-Tabelle, Kahoot, Blooket, Quizlet, Moodle (GIFT, XML, Aiken), QTI, Respondus (nur Einlesen). Entscheidungen: Aufgabenvorlagen (Lernart `task`) werden beim Ausgeben zu je drei konkreten Aufgaben mit festem Startwert gezogen (Anki-Formate behalten die Vorlage); Formeln stehen als lesbarer Text (`mathToPlain`), nur Anki behält TeX; Bilder und Töne gehen nur ins Anki-Paket; Kahoot als echte .xlsx (Mini-Schreiber, fflate nur zum Zippen), QTI als Paket (.zip) mit Einzelfragen; Quizlet und Kahoot haben keine Entsprechung für alles (Hinweise im Bericht). Nicht möglich: Respondus-Ausgabe, Blooket-Excel (nur CSV). Ungeprüft gegen die echten Werkzeuge (Kahoot, Blooket, Moodle, Canvas): Die Rundreise-Tests laufen gegen den Leser der Bibliothek, nicht gegen die Programme selbst. Code: `packages/engine/src/fragenexport/`, `apps/web/src/lib/learnExport.ts`, `learnFormat.ts`, `apps/web/src/console/packs/ConsoleLearnImport.tsx`, `ConsoleLearnExport.tsx`.
