# Mathe im Lernen-Hub

Stand: 3.12.2026, Konzept auf Wunsch von Cornelius (Vorhaben #1126); alle Schritte M1–M8 gebaut (Abschnitt 7). Baut auf dem [Lernen-Hub](lernen-hub.md) (Vorhaben #790) auf.

> „Schau dir mal die Lernen-Funktionen in Brett und Blatt an. Wie könnte man sie für Mathe fruchtbar machen?“

Gegliedert nach dem Natural Planning Model: Zweck, Ergebnisbild, Ideensammlung, Ordnung in Schritte, nächste Schritte.

## 1. Zweck und Grundsätze

**Zweck:** Mathe soll im Lernen-Hub so selbstverständlich laufen wie Wissensfragen. Eine Lehrkraft wählt ein Thema der Klassen 5–7 (Brüche, Dezimalzahlen, Prozente, Körper, Zuordnungen, Daten, rationale Zahlen) und bekommt passende Spiele für Übungsphasen, Wiederholung und Klassenrunden am Beamer.

**Grundsätze:**
- **Üben statt auswendig lernen:** Mathe-Aufgaben werden erzeugt, nicht nur aus festen Karten gezogen. Jede Runde hat neue Zahlen.
- **Falschantworten sind typische Fehler**, keine zufälligen Rückseiten aus dem Stapel (bei \(\tfrac25+\tfrac15\) etwa \(\tfrac3{10}\), weil die Nenner addiert wurden). So zeigt eine falsche Wahl, wo das Verständnis hakt.
- **Gleichwertige Antworten zählen:** \(0{,}75 = \tfrac34 = \tfrac68 = 75\,\%\), wo die Aufgabe das nicht ausdrücklich ausschließt (z. B. „vollständig gekürzt“).
- **Alles bleibt Anki:** Aufgabenvorlagen sind Notizen mit festem Notiztyp, exportierbar und in Anki bearbeitbar. In Anki selbst zeigt die Karte ein festes Beispiel.
- **Differenzierung:** dasselbe Paket in den Niveaus G, M und E (Bildungsplan Baden-Württemberg) bzw. Haupt- und Realschule, über Schlagwörter.
- Wie im ganzen Hub: Zufall nur über den Seed-Rng, Lösungen online nur im Spielstand, nie in der Sicht.

## 2. Ergebnisbild

Eine Lehrkraft öffnet **Lernen → Spielen**, wählt „Mathe → Rechnen mit Brüchen → Niveau M“ und sieht Kacheln: Enten-Rallye (Brüche), Rechenmauer, Schatzleiter mit erzeugten Bruchaufgaben, Quiz-Vier-gewinnt, Zahlenstrahl. Sie startet eine Klassenrunde. Hinterher zeigt die Auswertung nicht „Karte 17 falsch“, sondern „Nenner addiert: 9-mal“ oder „Kehrwert vergessen: 4-mal“. Schülerinnen und Schüler üben zu Hause dieselbe Aufgabenart im Karteikasten weiter.

## 3. Bestand (3.12.2026)

| Baustein | Für Mathe heute |
|---|---|
| Lernschicht (`anki/learnItems.ts`) | 8 Lernarten. Für Mathe nutzbar: Paar, Auswahlfrage, Schätzfrage, Ereignis (Feld **Rang**), Steckbrief, Umfrage |
| Formeln (`anki/math.ts`, `apps/web/src/lib/math.ts`) | KaTeX für `\(…\)` und `\[…\]` in allen Karten, nachgeladen |
| Offizielle Pakete `content/paare/` | Brüche/Komma/Prozent, ganze Zahlen, Größen, Teilbarkeit, Kopfrechnen, kleines und großes Einmaleins |
| `content/quartett/geometrie.txt` | Geometrie-Quartett |
| Spiele mit eigenem Aufgabenerzeuger (Stufe „M“ im Hub-Plan) | Enten-Rallye (`duck-rally`: Grundrechenarten, Gleichungen, Brüche, Prozente & Primzahlen), Rechenmauer (`number-wall`: natürliche, negative und Dezimalzahlen), Zielzahl (`target-number`), Teiler-Duell (`factor-grid`). **Keines hängt am Hub**, und ihr Lernstand fließt nirgends hin |
| Quiz-Hülle (`quiz-hull.ts`) | Tic-Tac-Toe, Vier in einer Reihe und Schiffe versenken mit Frage vor jedem Zug, nur mit festen Karten |
| Fragen-Kompendium (#1088 ff.) | Schlagwort `klasse::3` … `klasse::7` und Option „Klassenstufe“ (#1092), Mathe nur als mögliches Zusatzpaket |

**Lücke:** Die Lernschicht denkt in festen Karten. Die Erzeuger der Enten-Rallye stecken im Spiel (`generateMathProblem`, `generateFractionProblem`, `reduceFraction`, `isCorrectAnswer` in `packages/games/duck-rally/src/rules.ts`) und sind für andere Spiele nicht erreichbar.

## 4. Ideensammlung

**4.1 Aufgabenvorlage als neuer Notiztyp (größter Hebel)**
- Notiztyp „Brett & Blatt: Aufgabenvorlage“ mit den Feldern **Vorlage**, **Variablen**, **Lösung**, **Bedingungen**, **Fehler**, **Erklärung**, **Stufe**, **Thema** und **Beispiel** (feste Fassung für Anki).
- Beispiel: Vorlage `\(\frac{a}{n}+\frac{b}{n}\)`, Variablen `a: 1..9; b: 1..9; n: 3..12`, Bedingung `a+b < n`, Lösung `(a+b)/n`, Fehler `nenner-addiert, nicht-gekuerzt`.
- Die Lernschicht erzeugt daraus mit dem Seed-Rng beliebig viele Einträge der vorhandenen Lernarten: **Auswahlfrage** (Ablenker aus den Fehlerregeln), **Schätzfrage** (bei Größen und Überschlag), **Paar** (Aufgabe ↔ Ergebnis für Paare finden, Bingo, Domino).
- Kein `eval`: ein kleiner eigener Ausdrucksleser für Brüche, Dezimalzahlen, ganze Zahlen und Prozent mit exakter Bruch-Arithmetik.
- Der Lernstand hängt an der Vorlage, nicht an der einzelnen erzeugten Aufgabe: „Brüche gleichnamig addieren“ wird geübt, nicht „2/7 + 3/7“.
- Die Erzeuger der Enten-Rallye ziehen in die Engine (`packages/engine/src/math/`). Die Enten-Rallye nutzt sie von dort, ohne sich zu ändern.

**4.2 Fehlerkatalog für Ablenker**
- Benannte Fehlerregeln je Thema, z. B.
  - Brüche: Nenner addiert, über Kreuz addiert, nicht gekürzt, Kehrwert vergessen, Kehrwert vom falschen Bruch;
  - Dezimalzahlen: Komma falsch gesetzt, Stellen nicht untereinander;
  - Prozent: Grundwert und Prozentwert vertauscht;
  - rationale Zahlen: Vorzeichen falsch, Betrag statt Zahl;
  - Größen: Umrechnungszahl 10 statt 100.
- Ergibt eine Regel zufällig die richtige Lösung oder eine Dublette, wird sie übersprungen. Reichen die Regeln nicht, füllen Nachbarzahlen auf (± kleiner Abstand, gleiche Form).
- Die gewählte Falschantwort meldet ihre Fehlerregel. Daraus entsteht die Fehlerauswertung (4.7).

**4.3 Antwort tippen statt wählen**
- Eingabefeld mit Ziffernblock (auch Steuerkreuz + A) für Brüche, gemischte Zahlen, Dezimalzahlen, negative Zahlen und Prozent.
- Prüfung auf Gleichwertigkeit, abschaltbar je Vorlage („vollständig gekürzt“, „als Dezimalzahl“).
- Als Option in Schatzleiter, Wissensrad und Quiz-Hülle: „Antworten: wählen | tippen“.

**4.4 Zahlenstrahl**
- Der Zeitstrahl ordnet heute Ereignisse nach Jahr oder **Rang**. Mit dem Zahlenwert als Rang wird daraus „Ordne \(\tfrac34\), \(0{,}7\), \(72\,\%\) und \(\tfrac23\) der Größe nach“.
- Darstellung als Zahlenstrahl mit Skala statt Jahreszahlen; Karten aus einer Vorlage erzeugt (4.1) oder fest im Paket.
- Passt zu Brüchen, Dezimalzahlen, rationalen Zahlen und Größen.

**4.5 Mathe-Spiele in den Hub**
- Enten-Rallye, Rechenmauer, Zielzahl und Teiler-Duell als Kacheln unter **Lernen → Spielen** mit Voreinstellungen je Thema (z. B. „Rechnen mit Dezimalzahlen → Rechenmauer Dezimal, Enten-Rallye Grundrechenarten“).
- Lernstand je Aufgabenart in den Karteikasten (eine eingebaute Vorlage je Aufgabenart).
- Enten-Rallye nimmt zusätzlich Aufgabenvorlagen aus einem Paket an (bisher als H7-Idee „Enten-Rallye mit Fragen“).

**4.6 Offizielle Mathe-Pakete Klasse 5–7**
- Je Thema ein Paket aus Vorlagen, festen Auswahlfragen und Paaren, mit Schlagwörtern `klasse::5` … `klasse::7` (wie im Kompendium) und `niveau::g`, `niveau::m`, `niveau::e`.
- Themen, die in den Lehrplänen der Klassen 5–7 fast überall vorkommen: Brüche, Rechnen mit Brüchen, Dezimalzahlen und Prozente, Rechnen mit Dezimalzahlen, Körper/Netze/Schrägbilder, Quader (Oberfläche, Volumen), Zuordnungen und Dreisatz, Daten und Diagramme, rationale Zahlen.
- Geometrie über vorhandene Lernarten: **Steckbrief** „Körper“ (Ecken, Kanten, Flächen, Flächenformen) für Wer bin ich? und Quartett, **Paare** Netz ↔ Körper mit Bildern.
- Größen und Quader zusätzlich als Schätzfragen für den Schätzmeister („Wie viele Liter passen in …?“).

**4.7 Fehlerauswertung**
- In der Auswertung (H8, #798) neben „schwache Karten“ eine Zeile je Fehlerregel: wie oft gewählt, in welchen Vorlagen. Nur mit Zustimmung und Ende-zu-Ende verschlüsselt wie der übrige Lernstand der Klasse.

**4.8 Daten und Diagramme aus der Mehrheitsfrage**
- Die Mehrheitsfrage sammelt echte Antworten der Klasse. Am Ende zusätzlich: Strichliste, Häufigkeitstabelle (absolut, relativ, in Prozent) und Säulendiagramm, als CSV und Bild herunterladbar.
- Damit entsteht der Datensatz für das Thema „Daten und Häufigkeit“ aus der eigenen Klasse.

**4.9 Merkkästen und Grundwissen wiederholen**
- Klassisches Grundwissen (Merkkästen aus dem Unterricht, Fachbegriffe, Regeln) läuft schon heute über vorhandene Notiztypen: Merksatz als **Lückentext** (Lücken auf Fachbegriffe und Kernaussagen), Fachbegriffe als **Begriff**, Anwendungen als **Auswahlfrage** mit typischen Fehlern, Gegenüberstellungen als **Paar**.
- Daraus speisen sich Karteikasten, Galgenmännchen, Verboten!, Paare finden, Bingo, Schatzleiter und die Quiz-Hülle, ohne neuen Code.
- Neu wäre ein Notiztyp „Brett & Blatt: Merkkasten“ (Titel, Merksatz mit Lücken, Beispiel, Bild, Quelle). Er zeigt den Merkkasten als Ganzes auf der Rückseite und leitet sich in der Lernschicht wie ein Lückentext ab.
- Merkkästen aus Schulbüchern sind urheberrechtlich geschützt: Bilder und Wortlaut nur in privaten oder Klassenpaketen, offizielle Pakete (M6) in eigenen Worten.

**4.10 Später denkbar (nicht in diesem Vorhaben)**
- Geometrie-Aufgaben mit erzeugten Zeichnungen (Winkel, Quader als Schrägbild mit Maßen).
- Textaufgaben aus Vorlagen mit Namen- und Sachkontext-Listen.
- Rechenwege Schritt für Schritt (Zwischenergebnisse eingeben).

## 5. Ordnung: Schritte

| Schritt | Inhalt | Größe | Braucht |
|---|---|---|---|
| **M1** #1127 Aufgabenvorlagen | Notiztyp, Ausdrucksleser mit Bruch-Arithmetik, Erzeuger in `packages/engine/src/math/`, Lernschicht erzeugt Auswahlfrage/Schätzfrage/Paar, Enten-Rallye auf Engine-Erzeuger umgestellt | L | – |
| **M2** #1128 Fehlerkatalog | benannte Fehlerregeln je Thema, Ablenker daraus, gewählte Fehlerregel im Lernstand | M | M1 |
| **M3** #1129 Antwort tippen | Eingabe mit Gleichwertigkeit, Ziffernblock für Finger und Controller, Option in Schatzleiter, Wissensrad und Quiz-Hülle | M | M1 |
| **M4** #1130 Zahlenstrahl | Zeitstrahl ordnet Zahlen (Rang = Wert), Skala, Karten aus Vorlagen | S–M | (M1) |
| **M5** #1131 Mathe-Spiele im Hub | Kacheln mit Voreinstellungen je Thema, Lernstand je Aufgabenart, Enten-Rallye mit Vorlagen aus dem Paket | M | M1 |
| **M6** #1132 Offizielle Mathe-Pakete | Pakete je Thema Klasse 5–7 mit `klasse::` und `niveau::`, Körper-Steckbriefe, Netz-Paare | M–L | M1, M2 |
| **M7** #1133 Daten aus der Mehrheitsfrage | Strichliste, Häufigkeitstabelle, Säulendiagramm, CSV | S–M | – |
| **M8** #1134 Notiztyp Merkkasten | Notiztyp mit Titel, Merksatz mit Lücken, Beispiel, Bild, Quelle; Lernschicht leitet ihn wie einen Lückentext ab; Vorschau im Hub | S | – |

**Reihenfolge:** M1 zuerst, weil fast alles darauf baut. M4, M7 und M8 gehen unabhängig und sind schnelle Gewinne. Die Fehlerauswertung (4.7) wird Teil von H8 (#798), sobald M2 steht.

## 6. Entscheidungen (Cornelius, 3.12.2026)

1. **Niveaus:** beides – Feld **Stufe** (1–5) für die Spiele, Schlagwort `niveau::g|m|e` zum Filtern.
2. **Antwort tippen** auch online, in Quiz-Hülle, Schatzleiter und Wissensrad.
3. **Offizielle Pakete:** alle neun Themen.
4. **Ein PR je Issue**, aufeinander aufbauend (M8 → M4 → M7 → M1 → M2 → M3 → M5 → M6).

## 7. Umgesetzt (3.12.2026)

Alle acht Schritte, je ein PR, gestapelt in dieser Reihenfolge (jeder PR zeigt nur seinen Schritt; zusammenführen von unten nach oben):

- **M8 Notiztyp Merkkasten (#1134):** `BUB_FACT_BOX_NOTETYPE` (Lückentext-Typ: Merksatz, Titel, Beispiel, Bild, Quelle) in `packages/engine/src/anki/gameNotetypes.ts`. Die Lernschicht liest ihn als Lückentext mit `title` und `source`; abgeleitete Paare und Begriffe tragen den Titel als Vorspann. Hub „Erstellen“ mit „Merkkasten (Lückentext)“ und KI-Vorlage.
- **M4 Zahlenstrahl (#1130):** Zeitstrahl-Reihen mit Zahlenwerten als Rang (oder „Zahlenstrahl“ im Namen) zeigen nach der Auflösung eine Skala (`isNumberSeries`, `parseScaleValue`, `NumberLine` in `packages/games/timeline/`). Neues Paket „Zahlen ordnen“ (8 Reihen) in `content/klassenspiele/zeitstrahl.txt`, nicht in „Alles gemischt“.
- **M7 Klassendaten (#1133):** Mehrheitsfrage mit „📊 Klassendaten“ (Strichliste, Häufigkeitstabelle, Säulendiagramm), Download als CSV und PNG (`frequencyTable`, `frequencyCsv`); eigene Umfragen kamen parallel mit #1138.
- **M1 Aufgabenvorlagen (#1127):** `packages/engine/src/math/` – `rational.ts` (exakte Brüche, Lesen und Schreiben in allen Formaten), `expr.ts` (Ausdrücke ohne `eval`, „/“ als Bruchstrich), `template.ts` (Vorlagen, Variablen, Bedingungen, Beispiele, Falschantworten in der Nähe). Die Erzeuger der Enten-Rallye bleiben im Spiel: Seit #1139 nimmt sie eigenen Stoff als Auswahlfragen, ein Umzug hätte damit kollidiert. Notiztyp `BUB_TASK_NOTETYPE`, Lernart `task`; die Lernschicht erzeugt daraus Auswahlfragen, Paare und Schätzfragen (`taskInstances`, je Vorlage drei Aufgaben). Hub „Erstellen“ prüft Vorlagen und rechnet das Beispiel für Anki aus.
- **M2 Fehlerkatalog (#1128):** `packages/engine/src/math/errors.ts` (`ERROR_RULES`), Feld „Fehler“ mit `kennung = Ausdruck`, `trapAnswers`; Auswahlfragen tragen `traps`. Quiz-Hülle und Schatzleiter melden die Regel der gewählten Falschantwort; das Gerät zählt sie (`TrapTally`, Speicher `brett-und-blatt:fehler`), der Hub zeigt sie unter „Auswertung → Typische Fehler“. Die Auswertung für die ganze Klasse folgt mit H8 (#798).
- **M3 Antwort tippen (#1129):** `checkTypedAnswer` (Gleichwertigkeit; mit „!“ im Format, z. B. `bruch!`, nur in der Form der Lösung), Option „Antworten: Wählen | Tippen“ in Quiz-Hülle, Schatzleiter (dann ohne Joker) und Wissensrad, Baustein `TypedAnswer` mit Ziffernblock. Die VR-App bietet das Tippen noch nicht an.
- **M5 Mathe-Spiele im Hub (#1131):** Abschnitt „Mathe ohne Stapel“ unter Lernen → Spielen mit Voreinstellungen je Thema (`apps/web/src/lib/mathTopics.ts`). Lernstand je Aufgabenart über das Paket `content/mathe/aufgabenarten.txt` und Zeilen `guid:<guid>` (Enten-Rallye ohne eigenen Stoff je Aufgabenart, Rechenmauer, Zielzahl, Teiler-Duell je Partie). Aufgabenvorlagen spielt die Enten-Rallye über ihren eigenen Stoff (#1139) als Auswahlfragen.
- **M6 Offizielle Pakete (#1132):** `content/mathe/` mit Aufgabenvorlagen (44), Merkkästen (38), Quizfragen (44), Begriffen (30), Paaren (43) und Schätzfragen (12) zu neun Themen. `tests/mathe-inhalte.test.ts` prüft jede Vorlage; `MATHE_SCHREIBEN=1` trägt die Beispiele für Anki ein. Körper-Steckbriefe liefert das Quartett „Geometrie & Körper“.

Noch offen: Fehlerauswertung der Klasse (H8 #798), Fehlerregeln im Wissensrad, Vorlagen mit Zeichnungen (4.10) – seit #1190 umgesetzt, siehe Abschnitt 8.

## 8. Erzeugte Bilder in Aufgabenvorlagen (#1190, 3.12.2026)

Eine Aufgabenvorlage kann ein Bild mitbringen, das mit jeder Aufgabe neu gezeichnet wird. Das Feld **Bild** (zwölftes Feld des Notiztyps) enthält einen Aufruf aus dem Katalog; die Werte sind Rechenausdrücke mit den Variablen der Vorlage und durch `;` getrennt, z. B. `uhr(h; m)` oder `zahlenstrahl(0; 10 · b; b; a · b)`. Groß- und Kleinschreibung und Umlaute im Namen sind egal (`Würfel` = `wuerfel`).

| Bild | Aufruf | Wofür |
|---|---|---|
| Zehnerfeld, Zwanzigerfeld, Hunderterfeld | `zehnerfeld(n)`, `zwanzigerfeld(n)`, `hunderterfeld(n)` | Anzahlen, Zerlegen, Zehnerübergang |
| Würfel | `wuerfel(a; b; …)` (1–4 Würfel) | Augen zählen, Addieren, Wahrscheinlichkeit |
| Uhr | `uhr(stunde; minute)` | Uhrzeit, Zeitspannen |
| Geld | `geld(betrag)` (Euro, möglichst wenige Scheine und Münzen) | Geldbeträge, Wechselgeld |
| Zahlenstrahl | `zahlenstrahl(von; bis; schritt; markiert)` | Zahlenraum, Einmaleins, Dezimalzahlen, negative Zahlen |
| Säulendiagramm | `saeulen(w1; w2; …)` (bis 8 Säulen A, B, C …) | Daten ablesen, Mittelwert |
| Strichliste | `strichliste(n)` | Häufigkeiten |
| Winkel | `winkel(grad)` | Winkelarten, Winkel schätzen |
| Rechteck | `rechteck(a; b)` | Umfang und Flächeninhalt |
| Bruchkreis, Bruchstreifen | `bruchkreis(z; n)`, `bruchstreifen(z; n)` | Bruchteile, Ergänzen zum Ganzen |
| Stellenwerttafel | `stellenwerttafel(zahl)` | Stellenwerte bis zu den Millionen |
| Würfelgebäude, Bauplan | `wuerfelbau(spalten; h1; h2; …)`, `bauplan(spalten; h1; h2; …)` | Würfel zählen, Bauplan und Ansicht |

**Technik:** `packages/engine/src/math/figures.ts` zeichnet jedes Bild als SVG ohne Fremdbibliothek (`FIGURES`, `FIGURE_HELP`). In der Aufgabe steht es als Code `figur:uhr(3; 45)` (`TaskInstance.figure`); die Lernschicht reicht ihn als `image` der Auswahlfrage weiter. `LearnFigure` (`packages/ui/src/math/`) zeigt ihn in Quiz-Hülle, Schatzleiter und Wissensrad mit Beschreibung für Bildschirmleser (`figureAlt`). Für Anki und den Karteikasten wird daraus ein Medium `figur-uhr-3-45.svg` (`figureFileName`, `figureMediaSvg`): Das Feld **Beispiel-Bild** verweist darauf, der Karteikasten zeichnet es aus dem Namen (`useMediaResolver`), und das `.apkg` der offiziellen Pakete legt die Dateien bei (`apps/web/kataloge.ts`). Eingebettetes SVG in Feldern lässt der Bereiniger weiterhin nicht zu. Hub „Erstellen“ hat das Feld Bild mit Vorschau; ältere gespeicherte Notiztypen bekommen die beiden neuen Felder angehängt. Tests: `packages/engine/test/math-figures.test.ts`.

**Tippen in der VR-App (3.12.2026):** umgesetzt – Ziffernblock und Buchstabentastatur in `apps/xr/src/scene/input.tsx`, Formeln als Klartext auf den Schildern (`math-plain.ts`); Einzelheiten in `docs/CHRONIK.md`. Offen: Die VR-Lobby kann die Option „Antworten“ noch nicht einstellen, und der Quiz-Tisch zeigt LaTeX roh (#1181).
