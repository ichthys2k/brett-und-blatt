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
| Quader aus Würfeln | `quaderbau(länge; breite; höhe)` (wie `wuerfelbau` mit gleich hohen Säulen, Länge und Breite 1–4, Höhe 1–5) | Volumen als Würfelzählen |
| Zwei Punktgruppen | `zweigruppen(a; b)` (je 0–10, links orange, rechts blau) | Zusammenfügen, Dazukommen, Bildgeschichten |
| Koordinatensystem (#1341) | `koordinaten(xmin; xmax; ymin; ymax; x1; y1; …)` (bis 6 Punkte A, B, C …, auch negativ, halbe Schritte) | Punkte ablesen und eintragen, negative Zahlen |
| Kästchenmuster mit Spiegelachse | `spiegeln(spalten; zeilen; achse; k1; k2; …)` (k zeilenweise ab 1; achse 0 ohne, 1 senkrecht, 2 waagerecht, 3 beide, 4 Symmetriepunkt) | Achsen- und Punktsymmetrie, Muster ergänzen |
| Dreieck | `dreieck(a; b; c)` (Seiten), `dreieckwinkel(α; β; frage)` (Winkel; frage 1–3 setzt „?“ bei α, β oder γ, Vorgabe γ) | Dreiecksarten, Winkelsumme, Umfang |
| Parallelogramm, Trapez | `parallelogramm(g; h; versatz)`, `trapez(a; c; h; versatz)` | Flächeninhalt mit Höhe |
| Kreis | `kreis(wert; art)` (art 0 Radius, 1 Durchmesser, 2 Radius gesucht) | Radius und Durchmesser, Umfang, Fläche |
| Geradenkreuzung, Parallelen | `geradenkreuzung(w; frage)` (1 Nebenwinkel links, 2 Scheitelwinkel, 3 Nebenwinkel unten), `parallelen(w; frage)` (1–3 obere, 4–7 untere Kreuzung: oben rechts, oben links, unten links, unten rechts) | Neben-, Scheitel-, Stufen- und Wechselwinkel |
| Würfelnetz | `wuerfelnetz(nr)` (1–11 die elf Würfelnetze, 12–16 Sechslinge, die keine sind) | Würfelnetze erkennen |
| Quader | `quadernetz(a; b; c)`, `quader(a; b; c)` (Schrägbild, verdeckte Kanten gestrichelt) | Netz, Oberfläche, Volumen |
| Kreis-, Streifen-, Liniendiagramm | `kreisdiagramm(w1; …)`, `streifendiagramm(w1; …)` (bis 6 Anteile, rechnet Prozente selbst), `liniendiagramm(w1; …)` (2–12 Werte) | Anteile, Diagramme lesen und bewerten |
| Baumdiagramm | `baum(rot; blau; stufen; zurücklegen)` (1–3 Stufen, Wahrscheinlichkeiten an den Ästen) | Pfadregeln, mit und ohne Zurücklegen |
| Funktionsgraph (#1727) | `graph(xmin; xmax; ymin; ymax; typ; a; b; c; …)` mit 1 bis 3 Kurven f, g, h (je vier Werte); Grenzen in halben Schritten. Funktionsarten `typ`: 1 Gerade `a·x+b`, 2 Parabel `a·x²+b·x+c`, 3 Potenz `a·x^b+c` (b ganz, −3 bis 5), 4 Exponential `a·b^x+c`, 5 Sinus `a·sin(b·x)+c`, 6 Wurzel `a·√(x−b)+c`, 7 Betrag `a·\|x−b\|+c`, 8 Hyperbel `a/(x−b)+c`. Polstellen, Definitionslücken und Sprünge unterbrechen den Linienzug | Funktionen ablesen und zuordnen, Nullstellen, Schnittpunkte |
| Graph mit Punkten, Tangente, Fläche (#1727) | `kurvenpunkte(xmin; xmax; ymin; ymax; typ; a; b; c; x1; x2; …)` (bis 4 Punkte A–D auf der Kurve mit Hilfslinien), `tangente(…; typ; a; b; c; x0)` (Berührpunkt P und Tangente, die Steigung steht nicht in der Beschreibung), `flaeche(…; typ; a; b; c; von; bis)` (Fläche unter der Kurve, Grenzen an der Achse) | Wertetabelle ablesen, Ableitung, Integral |
| Rechtwinkliges Dreieck (#1727) | `rechtwinklig(a; b; zeigen; winkel)` (rechter Winkel bei C, Katheten a unten und b links, maßstäblich; `zeigen` Summe aus 1 = a, 2 = b, 4 = c mit Wert, was fehlt, steht als Buchstabe in Orange; `winkel` 1/2 = α/β mit Wert, 3/4 = α/β als Zeichen, 5 = beide) | Satz des Pythagoras, sin, cos, tan |
| Strahlensatz (#1727) | `strahlensatz(sa; ac; sb; bd; ab; cd; zeigen; gesucht)` (Längen müssen passen: `sa · bd = ac · sb`, `ab · (sa + ac) = cd · sa`; `zeigen` Bits 1 SA, 2 AC, 4 SB, 8 BD, 16 AB, 32 CD, `gesucht` 1–6 steht als „x“) | Strahlensätze, Verhältnisse |
| Zentrische Streckung (#1727) | `streckung(k; zx; zy; ax; ay; bx; by; cx; cy; bild)` (Dreieck ABC, Zentrum Z, \|k\| von 0,25 bis 5, auch negativ; `bild` 0 zeigt nur Original und Z) | Streckfaktor, Bildpunkte, Ähnlichkeit |
| Körper im Schrägbild (#1727) | `prisma(a; b; h)` (rechtwinkliges Dreieck als Grundfläche), `pyramide(a; b; h)`, `zylinder(r; h)`, `kegel(r; h)`, `kugel(r)`, `zylindernetz(r; h)`; letzter Wert `gesucht` (1, 2, 3 = das n-te Maß steht nur als Buchstabe) | Volumen, Oberfläche, Mantel, Netze |
| Vierfeldertafel (#1730) | `vierfeldertafel(ab; anb; sa; nab; nanb; sna; sb; snb; ges)` (9 Werte zeilenweise, Anzahlen oder Wahrscheinlichkeiten; −1 = Lücke „?“, Summen müssen aufgehen) | Bedingte Wahrscheinlichkeit, Unabhängigkeit |
| Histogramm (#1730) | `histogramm(start; breite; h1; h2; …)` (2–10 Klassen gleicher Breite) | Klassen, Häufigkeiten, Verteilungen lesen |
| Boxplot (#1730) | `boxplot(min; q1; median; q3; max; zahlen)` (`zahlen` 1 schreibt die Werte dazu, sonst Ablesen an der Skala) | Quartile, Spannweite, Quartilsabstand |
| Binomialverteilung (#1730) | `binomial(n; p; von; bis)` (n ≤ 30, Säulen aus exakten Binomialkoeffizienten, `von`/`bis` färben P(von ≤ X ≤ bis)) | Erwartungswert, Wahrscheinlichkeiten ablesen |

**Funktionsterme als Zahlen (#1727):** Bildcodes enthalten nur Zahlen (Dateinamen und Anki-Medien stützen sich darauf), deshalb steht ein Term nicht als Text im Aufruf, sondern als Funktionsart plus Beiwerte `typ; a; b; c` (Tabelle oben); `termText` in `figures.ts` setzt daraus die Beschreibung für Bildschirmleser zusammen, z. B. „f(x) = x² − 2x + 3“. Die Beschreibungen nennen Fenster und Terme, aber nie Gesuchtes (Steigung der Tangente, Flächeninhalt, gesuchte Seite). Strahlensatz und Streckung zeichnen maßstäblich und lehnen Längen ab, die nicht zusammenpassen.

**Technik:** `packages/engine/src/math/figures.ts` zeichnet jedes Bild als SVG ohne Fremdbibliothek (`FIGURES`, `FIGURE_HELP`). In der Aufgabe steht es als Code `figur:uhr(3; 45)` (`TaskInstance.figure`); die Lernschicht reicht ihn als `image` der Auswahlfrage weiter. `LearnFigure` (`packages/ui/src/math/`) zeigt ihn in Quiz-Hülle, Schatzleiter und Wissensrad mit Beschreibung für Bildschirmleser (`figureAlt`). Für Anki und den Karteikasten wird daraus ein Medium `figur-uhr-3-45.svg` (`figureFileName`, `figureMediaSvg`): Das Feld **Beispiel-Bild** verweist darauf, der Karteikasten zeichnet es aus dem Namen (`useMediaResolver`), und das `.apkg` der offiziellen Pakete legt die Dateien bei (`apps/web/kataloge.ts`). Eingebettetes SVG in Feldern lässt der Bereiniger weiterhin nicht zu. **Feste Fragen mit Bild (#1341):** Im Feld „Bild“ einer Quizfrage, eines Begriffs, Merkkastens oder Steckbriefs darf ein erzeugtes Bild als Medium stehen, z. B. `<img src="figur-wuerfelnetz-5.svg">` („Ist das ein Würfelnetz?“) oder `<img src="figur-spiegeln-6-6-1-1-8-15.svg">`; die Lernschicht macht daraus den Code und die Spiele zeichnen es (`figureFileName` nennt den Dateinamen zu einem Code). Hub „Erstellen“ hat das Feld Bild mit Vorschau; ältere gespeicherte Notiztypen bekommen die beiden neuen Felder angehängt. Tests: `packages/engine/test/math-figures.test.ts`.

**Beispielvorlagen (#1341)** – je eine pro neuem Bild; `packages/engine/test/math-figures.test.ts` prüft genau diese (Spalten Vorlage | Variablen | Lösung | Format | Bedingungen | Fehler | Bild):

| Vorlage | Variablen | Lösung | Format, Bedingungen, Fehler | Bild |
|---|---|---|---|---|
| Welche x-Koordinate hat der Punkt A? | `x: 1..8; y: 1..6` | `x` | `x != y`; `koordinaten-vertauscht = y` | `koordinaten(0; 8; 0; 6; x; y)` |
| Wie groß ist der Winkel γ? | `al: 30..80 schritt 5; be: 30..80 schritt 5` | `180 - al - be` | `winkelsumme-falsch = 360 - al - be` | `dreieckwinkel(al; be; 3)` |
| Wie groß ist der Flächeninhalt des Parallelogramms? | `g: 3..12; h: 2..8` | `g · h` | `halb-vergessen = g · h / 2` | `parallelogramm(g; h)` |
| Wie groß ist der Flächeninhalt des Trapezes? | `a: 6..12; c: 2..8; h: 2..6` | `(a + c) / 2 · h` | `c < a`; `halb-vergessen = (a + c) · h` | `trapez(a; c; h)` |
| Wie lang ist der Durchmesser des Kreises? | `r: 2..15` | `2 · r` | `radius-durchmesser = r / 2` | `kreis(r)` |
| Wie groß ist der Winkel mit dem Fragezeichen? | `w: 20..160 schritt 5` | `w` | `w != 90`; `neben-komplement = 180 - w` | `geradenkreuzung(w; 2)` |
| Wie groß ist der Winkel mit dem Fragezeichen? | `w: 25..155 schritt 5` | `180 - w` | `w != 90`; `neben-komplement = w` | `parallelen(w; 5)` |
| Wie groß ist das Volumen des Quaders? | `a: 2..9; b: 2..6; c: 2..6` | `a · b · c` | `flaeche-statt-volumen = a · b` | `quader(a; b; c)` |
| Wie groß ist der Oberflächeninhalt des Quaders? | `a: 2..8; b: 2..6; c: 2..6` | `2 · (a · b + a · c + b · c)` | `flaeche-statt-volumen = a · b · c` | `quadernetz(a; b; c)` |
| Welchen Anteil hat A? | `a: 1..9` | `a / 10` | `prozent` | `kreisdiagramm(a; 10 - a)` |
| Welchen Anteil hat B? | `a: 1..4; b: 1..4` | `b / 10` | `prozent`; `a + b < 10` | `streifendiagramm(a; b; 10 - a - b)` |
| Um wie viel ist der Wert von Woche 2 auf Woche 3 gestiegen? | `a: 5..20; b: 5..20; d: 1..10` | `d` | – | `liniendiagramm(a; b; b + d; b)` |
| Wie groß ist die Wahrscheinlichkeit, zweimal Rot zu ziehen? | `r: 1..5; b: 1..5` | `r / (r + b) · r / (r + b)` | `bruch`; `zaehler-und-nenner = 2 · r / (2 · (r + b))` | `baum(r; b; 2)` |
| Wie lang ist die Hypotenuse c? (Wurzel aus dem Ergebnis) | `a: 3..9; b: 3..9` | `a · a + b · b` | – | `rechtwinklig(a; b; 3)` |
| Welchen y-Wert hat die Parabel an der Stelle x = 2? | `a: 1..3; c: -2..2` | `a · 4 + c` | – | `graph(-3; 3; -3; 12; 2; a; 0; c)` |

Würfelnetze und Symmetrie taugen eher als feste Quizfragen mit Bild (siehe oben) als als Vorlage mit Zahlen.

**Tippen in der VR-App (3.12.2026):** umgesetzt – Ziffernblock und Buchstabentastatur in `apps/xr/src/scene/input.tsx`, Formeln als Klartext auf den Schildern (`math-plain.ts`); Einzelheiten in `docs/CHRONIK.md`. Offen: Die VR-Lobby kann die Option „Antworten“ noch nicht einstellen, und der Quiz-Tisch zeigt LaTeX roh (#1181).

## 9. Formate geld, gegliedert und zeichen (#1387, 5.12.2026)

Die Spalte „Format“ einer Aufgabenvorlage und Platzhalter `{ausdruck:format}` kennen jetzt neben `bruch`, `gemischt`, `dezimal` und `prozent` drei weitere Formate (`packages/engine/src/math/rational.ts`, Tests in `packages/engine/test/math-formate.test.ts`):

| Format | Ausgabe | Getippt zählt | Mit `!` |
|---|---|---|---|
| `geld` | genau zwei Nachkommastellen mit Komma: „40,30“, „5,00“, „−2,50“, ab 10 000 gegliedert; was nicht in Cent aufgeht, wird kaufmännisch gerundet (ohne „≈“) | „40,3“, „40,30“, „40.30“, „40,30 €“ | nur „40,30“ (Komma, zwei Stellen) |
| `gegliedert` | ganze Zahlen ab fünf Stellen in Dreiergruppen mit schmalem geschütztem Leerzeichen (U+202F): „12 500“, „1 250 000“; „2024“ bleibt; Brüche wie `bruch` | mit und ohne Gliederung: „1250000“, „1 250 000“, „1.250.000“ | ebenso (Gliederung ist Satz, keine Schreibweise) |
| `zeichen` | Vergleichszeichen nach dem Vorzeichen der Lösung: negativ „<“, null „=“, positiv „>“ | „<“, „=“, „>“ und Wörter („kleiner“, „ist größer als“, „gleich“); nie „≤“, „≥“ | nur die Zeichen |

- **Leer bzw. `auto` gliedert nicht:** 82 bestehende Vorlagen haben fünfstellige Zahlen in Aufgabe oder Beispiel; automatisches Gliedern hätte ihre Beispiele geändert. Wer gliedern will, schreibt `gegliedert` (Lösung) bzw. `{a:gegliedert}` (Platzhalter). Am Bruchstrich (`{z:gegliedert}/{n}`) bleibt die Zahl ungegliedert, in Formeln `\(…\)` werden die Gruppen zu `\,`.
- **Lesen:** `parseRational` nimmt Gruppen aus gewöhnlichen, schmalen und geschützten Leerzeichen nur noch als echte Dreiergruppen („1 25“ ist keine Zahl mehr); der Punkt als Tausendertrenner gilt nur eindeutig („1.250.000“, „1.250,5“), „1.250“ bleibt mehrdeutig.
- **Streng (`dezimal!`, `geld!`):** verlangt jetzt Komma und genau so viele Nachkommastellen wie die Lösung („0.5“ und „0,50“ zählen bei `dezimal!` mit Lösung „0,5“ nicht mehr).
- **Neue Funktionen:** `vergleich(a; b)` (−1, 0, 1) und `sgn(x)`. Beispiel: Vorlage „Setze das passende Zeichen ein: {a}/{n} _ {b}/{n}“, Variablen `a: 1..9; b: 1..9; n: 10`, Lösung `vergleich(a/n; b/n)`, Format `zeichen`.
- **Falschantworten:** `geld` erst ± 0,10, ± 1,00, Komma verschoben (· 10, : 10), dann ± 0,01, ± 0,50, ± 10,00; `zeichen` immer die beiden anderen Zeichen – die Lernschicht füllt solche Fragen nicht mit Antworten anderer Fragen auf (sie haben also zwei Falschantworten, auch wenn drei verlangt sind).
- **HTML:** Erzeugte Antworten sind Klartext und werden mit `MathText` als Text gesetzt; „<“ geht nicht verloren. In Anki-Feldern (`#html:true`) steht es als `&lt;` (`fieldHtml`/`fieldText` übersetzen), `checkTypedAnswer` versteht beides.
- **Tasten für Vergleichszeichen (#1392, 6.12.2026):** `TypedAnswer` (`signs`-Vorgabe) und der VR-Ziffernblock (`pad: 'sign'`, `apps/xr/src/scene/math-pad.ts`) zeigen beim Tippen statt der Ziffern nur „<“, „=“, „>“ und ⌫, auch mit Controller bedienbar. Erkannt wird das über `isComparisonOptions`: Die Sicht verrät dafür zusätzlich (ohne die Lösung zu zeigen), dass alle Antworten Vergleichszeichen sind (`QuizQuestion.signs`, `LadderQuestionView.signs`, `CurrentQuestion.signs`). **Weiterhin offen:** Weil `zeichen`-Aufgaben nur zwei Falschantworten haben (s. o.), erreichen sie über „Eigener Lernstoff“ nur die Quiz-Hülle (`quiz-…`-Spiele) – Schatzleiter und Wissensrad verlangen dort vier Antworten. Die KI-Vorlage in `apps/web/src/lib/aiPrompt.ts` nennt die neuen Formate noch nicht.

## 10. Klasse 8–10: Wurzeln, Terme und neue Antwortformen (#1728, #1729)

Reine Engine-Erweiterung in `packages/engine/src/math/` (Tests: `packages/engine/test/math-klasse8-10.test.ts`), ohne neue Abhängigkeit.

**Wurzeln und Potenzen in Ausdrücken** (`expr.ts`, `surd.ts`):
- Funktionen `sqrt(x)` (Alias `wurzel(x)`, auch `√x`, `√(x + 1)`), `pot(a; b)` (gleich `a^b`, auch mit Bruch als Hochzahl, z. B. `pot(8; 1/3)` = 2, `pot(4; -1/2)` = 1/2) und `log(basis; wert)` (`log(2; 8)` = 3, `log(4; 8)` = 3/2).
- Auf Bruch-Ebene (`evalExpr`) ist das Ergebnis exakt, wo es rational aufgeht; sonst eine Dezimalnäherung mit sechs Stellen (als Bruch `n/1000000`, anzeigen mit Format `dezimal`).
- Exakt als `a·√b` (b quadratfrei, normalisiert) rechnet `evalSurd(ausdruck, werte)`: `+ − · /`, ganze Hochzahlen, `sqrt`, `pot` und `^` mit Bruch-Hochzahl bei rationaler Basis. `sqrt(18)` ergibt `3√2`, `1/sqrt(2)` ergibt `√2/2`. Summen verschiedener Wurzeln (`√2 + √3`) und vierte Wurzeln sind nicht darstellbar und werfen `MathError`; die Vorlage zieht dann eine neue Belegung.
- **Format `wurzel`** (Feld „Format“ und Platzhalter `{ausdruck:wurzel}`): Lösung und Platzhalter werden mit `evalSurd` berechnet und als `3√2`, `√2/2`, `−3√2/2` (in Formeln `3\sqrt{2}`, `\frac{\sqrt{2}}{2}`) gezeigt. `TaskInstance.surd` trägt die exakte Zahl, `value` ihre Näherung. Fehlerregeln und `nearbyAnswers(…, task.surd)` liefern Wurzel-Ablenker (Beiwert oder Radikand verschoben, Vorzeichen).

**Terme vergleichen** (`term.ts`): `termsEqual(a, b)` multipliziert Polynome mit beliebig vielen Variablen aus (`2x`, `(a+b)(a-b)`, `x²`, `x/2` ohne Malpunkt) und vergleicht die Normalform; `normalForm(text)` gibt sie aus (`(a+b)^2` → `a^2 + 2ab + b^2`). Was kein Polynom ist (`1/x`, `sqrt(x^2)`, `abs`), prüft ein Stichprobentest an zehn festen Werten. `equationsEqual(a, b, sameForm?)` vergleicht Gleichungen bis auf einen Faktor (`2y=4x+6` = `y=2x+3`).

**`checkTypedAnswer`** steht jetzt in `answer.ts` (die alte Zahlenprüfung heißt `checkNumberAnswer`; alles, was früher zählte, zählt weiter). Neu, je nach Form der Lösung im Antworttext der Notiz:

| Lösung | Beispiel | zählt als richtig |
| --- | --- | --- |
| Wurzel | `3√2` | `3*sqrt(2)`, `3 √2`, `√18`; ohne `!` auch `4,243` (mind. drei Nachkommastellen, richtig gerundet); mit `!` nur vereinfacht (`√18` zählt nicht) |
| Punkt, Zahlenpaar | `(2\|3)` | `(2; 3)`, `P(2\|3)`, `2; 3`, `(0,5\|1/2)`; Reihenfolge zählt |
| Lösungsmenge | `L={-3; 2}` | `{2; -3}`, `2; -3`, `x=2; x=-3`; Reihenfolge egal, jede Lösung genau einmal; leere Menge `L={}` = `∅` |
| Gleichung | `y=2x+3` | `y = 3 + 2·x`, `y=x/2·4+3`; ohne `!` auch `2y=4x+6`, mit `!` muss die linke Seite gleich sein |
| Term | `(a+b)^2` | `a²+2ab+b²` u. a.; mit `!` darf keine Klammer stehen, wo die Lösung keine hat (ausmultiplizieren) |

Mehrere Lösungen trennt das Semikolon (oder Komma mit Leerzeichen; `2,5` bleibt eine Dezimalzahl). Punkte, Mengen und Gleichungen gelten für feste Fragen (Antworttext der Notiz); Aufgabenvorlagen liefern weiter eine Zahl (Bruch, Dezimalzahl, Wurzel).

**Neue Fehlerkennungen** in `errors.ts`: `wurzel-nicht-vereinfacht`, `wurzel-summe` (√(a + b) als √a + √b), `binom-mittelglied`, `vorzeichen-klammer`, `pq-vorzeichen`; `quadrat-vergessen` gilt jetzt auch für Terme ((3x)² als 3x²).

## 11. Werkzeug (#1775)

Stand 18.12.2026. Eine Aufgabenvorlage kann neben dem Bild ein **Werkzeug** nennen. Dann zeigt die Oberfläche beim Tippen statt des Eingabefelds ein interaktives Antwort-Werkzeug (zuerst „Schriftlich rechnen“, Oberfläche in #1776); das Werkzeug liefert am Ende die Antwort als Text, die wie bisher `checkTypedAnswer` prüft. Spiele und Prüfung ändern sich nicht.

- **Feld:** „Werkzeug“ ist das letzte Feld des Notiztyps „Brett & Blatt: Aufgabenvorlage“ (nach „Beispiel-Bild“) und in Inhaltsdateien **optional**: Die Spalte darf fehlen (`BUB_TASK_OPTIONAL_TAIL`). Der Schreiber lässt sie weg, solange keine Notiz sie füllt; bestehende Dateien und guids bleiben unverändert.
- **Schreibweise** wie beim Bild, durch `;` getrennt, mit Variablen der Vorlage: `schriftlich(plus; a; b)` (zwei bis vier Summanden), `schriftlich(minus; a; b)`, `schriftlich(mal; a; b)`, `schriftlich(geteilt; a; b)`. Das Subtraktionsverfahren steht nicht im Feld, es ist eine Einstellung der Oberfläche (`AnswerToolSettings`).
- **Aufgabe:** Beim Erzeugen werden die Zahlen eingesetzt, die Aufgabe trägt `tool` = `schriftlich(minus; 532; 278)` (`TaskInstance.tool`, `ChoiceItem.tool`, `QuizQuestion.tool`, in Wissensrad und Schatzleiter der Frage in der Sicht). Die Lösung steht nie darin. Belegungen, die sich nicht schriftlich rechnen lassen (negatives Ergebnis, Division durch 0, zu viele Stellen), fallen weg wie verletzte Bedingungen. In der Option `lern` ist `tool` das letzte Feld der Auswahlfrage und der Vorlage; der Server verwirft ein unbrauchbares Werkzeug und behält die Frage.
- **Engine** (`packages/engine/src/math/tools.ts`): `ANSWER_TOOLS`, `parseAnswerTool(spec)` (null bei Unbekanntem oder Ungültigem), `answerToolError(spec)` (deutsche Meldung für Inhaltsprüfungen), `answerToolResult(tool)` (z. B. „254“) und `answerToolHasRemainder`. Die Division mit Rest liefert „105 R 4“; dafür gibt es seit #1776 das Format `rest` (siehe unten); die Inhaltsprüfung vergleicht auch Aufgaben mit Rest mit der Lösung.
- **Oberfläche** (`packages/ui/src/answerTools/`): `registerAnswerTool(kind, Komponente)` meldet ein Werkzeug an, `AnswerInput` zeigt es oder – bei fehlendem Werkzeug, ungültiger Angabe oder nicht angemeldetem Werkzeug – das gewohnte `TypedAnswer`. `withQuizUi`, Wissensrad und Schatzleiter nutzen `AnswerInput`. Beim Wählen (A–D) bleibt das Werkzeug ungenutzt.
- **Inhaltsprüfung:** Vorlagen mit Werkzeug werden gegen die Engine geprüft; zu jeder erzeugten Beispielaufgabe gilt `answerToolResult` ≡ Lösung (über `checkTypedAnswer`).

### Oberfläche „Schriftlich rechnen“ und Division mit Rest (#1776)

Stand 18.12.2026.
- **Komponente** `packages/ui/src/answerTools/written/WrittenCalc.tsx` (Zustand und Regeln ohne Oberfläche in `writtenModel.ts`, Stile `written.css` mit Präfix `bub-wcalc-`, eingebunden in `apps/web/src/styles.css`). Sie zeichnet `writtenLayout` als Karopapier (CSS-Grid, Kästchen 26–48 px je nach Breite, leere Spalten schmal, kleine Notizen oben im Kästchen, Striche aus `lines`, Durchstreichen aus `strikes` erledigter Schritte). Verborgene Lösungen (`given: false`) stehen erst nach ihrem Schritt im DOM (Geführt, Zuschauen) bzw. nie, solange das Kind sie nicht schreibt (Allein).
- **Modi:** `watch` (Zuschauen: Weiter, Zurück, Abspielen, `speech` darunter, am Ende „Fertig“), `guided` (Geführt, Standard als Antwort-Werkzeug: das Kästchen des Schritts leuchtet, `prompt` darunter; falsch zeigt einen Hinweis zur Fehlerkennung – kindgerechte Sätze, sonst der Name aus `errors.ts` – und erlaubt neuen Versuch; nach dem letzten Schritt gibt es nach 0,7 s `onSubmit(Ergebnis)`), `free` (Allein: jedes Kästchen wählbar, „Prüfen“ markiert die erste falsche oder leere Stelle, „Abgeben“ schickt die Ergebniszeile des Kindes, auch falsch). Der Modus kommt über die Eigenschaft `mode` (über `WrittenCalcLazy`); `AnswerInput` nimmt Geführt. Das Subtraktionsverfahren kommt aus `settings.subtractionMethod`; eine Auswahl im Werkzeug gibt es nicht (Einstellung folgt in #1777).
- **Eingabe:** Ziffernblock (0–9, „R“ nur wenn ein Schritt R erwartet, ⌫, OK), echte Tastatur (Ziffern, R, Rücktaste, Enter), Pfeiltasten und Steuerkreuz (`useInputIntent`) zwischen den Kästchen im Modus Allein; die Kästchen sind Knöpfe mit `aria-label` („Zehner, Ergebnis“), A klickt sie. Geführt prüft selbstständig, sobald so viele Zeichen da sind, wie der Schritt erwartet („10“ zwei).
- **Anmeldung:** `answerTools/register.tsx` meldet `schriftlich` beim Import von `@brett-und-blatt/ui` an, nachgeladen über `React.lazy`; überall, wo `AnswerInput` steht, greift es (Quiz-Hülle, Wissensrad, Schatzleiter). Schauseite: `#/bausteine` → „Rechnen“ (alle Rechenarten, vier Subtraktionsverfahren, Modus umschaltbar).
- **Auswahl-Modus:** bewusst nicht umgesetzt. Beim Tippen ist `typed` ein Merkmal des ganzen Spielstands (Zugarten, Sicht ohne Antworten, Joker); pro Frage umzuschalten hieße, Zugliste, `isLegal`, Sicht, Bots und Joker in Quiz-Hülle, Wissensrad und Schatzleiter anzufassen. Aufgaben mit Werkzeug gehören daher in Läufe mit `antworten=tippen`.
- **Division mit Rest:** Format `rest` der Vorlage. Lösung = zwei Ausdrücke „Quotient; Rest“ (z. B. `q; r` mit `a = q · d + r` und Bedingung `r < d`), Antwort „105 R 4“, ohne Rest („r = 0“) nur „105“. `checkTypedAnswer` akzeptiert „105 R 4“, „105 R4“, „105 Rest 4“, „105 r 4“ (ohne Rest auch „105 R 0“). `TaskInstance.remainder`; Falschantworten (`trapAnswers`, `nearbyAnswers` mit Rest) behalten das Format; `restAnswerText`.
- **Inhalte:** je zwei neue Vorlagen mit Werkzeug in `gs3/05`, `gs3/06`, `gs4/04`, `gs4/05` und `gs4/06` (dort auch mit Rest); die Spalte „Werkzeug“ steht dafür in diesen fünf Dateien.

### Stellenwert-Material und Zahlenstrahl (#1778)

Stand 18.12.2026. Zwei weitere Werkzeuge im selben Feld „Werkzeug“; Lesen, Prüfen und Ergebnis in `packages/engine/src/math/numberTools.ts`, Aufruf in `tools.ts`. Die Zahlen im Aufruf sind ganz, ab 0, höchstens neun Stellen; alle Grenzen melden deutsche Fehler (`answerToolError`, `templateProblem`).

- **`stellenwert(legen; zahl)`:** Die Tafel ist leer, die Spalten (E, Z, H, T; mindestens E und Z) folgen der Stellenzahl der Zahl (1 bis 9999). Das Kind legt Plättchen mit „+“ und „−“. Die Zahl steht im Aufruf, weil die Aufgabe sie fürs Ergebnis braucht; die Oberfläche zeigt sie nicht (der Aufgabentext nennt sie). Antwort ist die dargestellte Zahl.
- **`stellenwert(buendeln; T; H; Z; E)`:** Vorgelegte, noch nicht gebündelte Plättchen (je Spalte 0 bis 40, Wert 1 bis 9999, mindestens eine Spalte mit 10 oder mehr). Das Kind bündelt (10 Plättchen → 1 Plättchen der Spalte links) und kann auch entbündeln. Die Antwort ist die Zahl; sie bleibt beim Bündeln gleich, deshalb gibt die Oberfläche erst ab, wenn in jeder Spalte höchstens 9 liegen.
- **`zahlenstrahl(einordnen; von; bis; schritt; zahl[; raster])`:** `schritt` ist der Abstand der beschrifteten Marken (höchstens 20 Abschnitte, bei mehr als 8 trägt nur jede zweite, dritte … eine Zahl), `raster` die Schrittweite des Markers (Standard `schritt`; muss in `schritt` aufgehen, höchstens 1000 Stellen). Gesetzt wird der Marker durch Ziehen, Tippen, die Pfeilknöpfe (kleiner Schritt `raster`, großer `schritt`), Pfeiltasten (Bild auf/ab: großer Schritt) und das Steuerkreuz bei fokussiertem Strahl. Antwort ist die gewählte Zahl.
- **`zahlenstrahl(runden; von; bis; schritt; zahl)`:** Die Zahl liegt als Punkt auf dem Strahl, `von` und `bis` sind Marken; der Marker rastet nur auf Marken ein. Antwort ist `rundeAuf(zahl, schritt)`, ab der Mitte aufgerundet (`roundToStep`). In Vorlagen die Lösung mit `rund(a / schritt; 0) · schritt` rechnen und die Mitte ausschließen (Bedingung `e != 5`), damit nichts Zweifelhaftes gefragt wird.
- **Oberfläche:** `packages/ui/src/answerTools/stellenwert/` (Präfix `bub-pv-`) und `zahlenstrahl/` (Präfix `bub-nl-`), nachgeladen angemeldet in `register.tsx`; alle Ziele mindestens 44 px, Beschriftungen deutsch, Fokus und A über normale Schaltflächen, keine `window.confirm`. Eine Abgabe geht nur einmal. Schauseite: `#/bausteine` → Rechnen.
- **Inhalte:** je 1 bis 3 neue Vorlagen mit Werkzeug in `gs1/06` (Einordnen, Legen), `gs2/01` (Bündeln, Legen), `gs2/02` (Einordnen, Runden auf Zehner), `gs3/02` (Legen, Bündeln), `gs3/03` (Runden auf Zehner und Hunderter, Einordnen), `gs4/01` (Legen bis 9999), `gs4/02` (Runden auf Tausender und Hunderter) und `sek5/02` (Runden auf Zehntausender, Bündeln). Neue Fehlerkennungen stehen im Abschnitt „Stellenwert-Material und Zahlenstrahl“ von `errors.ts`.
- **API-Änderung:** `checkToolShape` liefert `{ name, word, numbers }` (statt `op`); `answerToolCode(name, wort, zahlen)`; für das schriftliche Rechnen gibt es `writtenToolCode(op, zahlen)`. `AnswerTool` ist eine Vereinigung mit `kind` `schriftlich`, `stellenwert`, `zahlenstrahl`.

### Übungsseite „Rechnen“ und Subtraktionsverfahren (#1777)

Stand 18.12.2026.
- **Seite:** `#/lernstoff/rechnen` (Unterreiter „Rechnen“): Übung anlegen, Vorschau, Teilen (Link und QR), Arbeitsblatt und Lösungsblatt zum Drucken (Raster aus `writtenLayout`, Lösungsblatt im gewählten Verfahren). Geteilte Übung: `#/lernstoff/rechnen?u=<Text>`, ohne Hub-Reiter.
- **Link:** `encodePractice` (Text aus elf Teilen, Version 1, keine Lösungen, kein Server); `decodePractice` nimmt nur gültige Texte an. „Je Kind andere Zahlen“ mischt den Seed mit einer Gerätekennung (`brett-und-blatt:rechnen-kennung`).
- **Auswertung** nur auf dem Gerät: gleich richtig (keine falsche Eingabe, nicht nur zugeschaut), mit Hilfe, häufigste Fehlerart (`errorRuleLabel`); erledigte Übungen als kurze Liste (`brett-und-blatt:rechnen-erledigt`). Jede richtige Aufgabe zählt als Quest-Ereignis `answerCorrect` (`packId: rechnen`).
- **Subtraktionsverfahren (Vorrang, #1839):** Verfahren im Übungslink (b) vor der Vorgabe der Klasse bzw. des Familienrats (c) vor der persönlichen Einstellung (a, `brett-und-blatt:antwortwerkzeug`, Auswahl auf dem Reiter „Rechnen“) vor dem Standard „Abziehen mit Entbündeln“ (`effectiveSubtractionMethod(link, persönlich, klasse)`). `AnswerInput` liest (a) und (c) selbst, deshalb gilt das in allen Lernspielen.
- **(c) Klasse (umgesetzt, #1839):** Die Leitung wählt im Reiter „Lernen“ der Klasse unter „Schriftlich subtrahieren“ ein Verfahren oder „Keine Vorgabe“. Server: `ClassState.subtraction` (nur ein Wert aus `SUBTRACTION_METHODS`, sonst Fehler; nur die Leitung über `configure` mit `subtraction`, `null` nimmt die Vorgabe zurück), `ClassView.subtraction` nur für Mitglieder. Kein neuer Freigabe-Schalter (Einstellung der Klasse, keine Daten je Kind); das Protokoll für Räume ist nicht berührt (`protocol.ts` unverändert). Gerät: `lib/classes.ts` merkt die Vorgabe je Klassencode (`brett-und-blatt:klassen-subtraktion`, über `useClass` bei jedem Laden und über `refreshClassFlags`), `classToolDefault` bestimmt daraus die geltende und `saveClassToolDefault` legt sie je Pass unter `brett-und-blatt:antwortwerkzeug-klasse` ab (Pass-Schlüssel, also offline die zuletzt bekannte Vorgabe). **Mehrere Klassen:** Machen mehrere Klassen eines Passes unterschiedliche Vorgaben, gilt die der zuletzt besuchten Klasse (`KnownClass.at`, jedes Öffnen führt es nach); Klassen ohne Vorgabe zählen nicht. Anzeige: Mitglieder sehen in der Klasse „Deine Klasse rechnet mit …“; auf dem Reiter „Rechnen“ zeigt „Mein Subtraktionsverfahren“ einen Hinweis mit dem Klassennamen, die Auswahl ist gesperrt, die persönliche Wahl bleibt gespeichert und gilt wieder, sobald die Klasse keine Vorgabe mehr macht. **Familienrat:** Der Familienrat (Home Assistant, Repo `startseite`) spricht nicht mit dem Spieleserver; hier ist eine Familie eine Klasse (Code, Eltern als Leitung) und bekommt dieselbe Auswahl. Eine Auswahl im Familienrat selbst wäre eine Änderung in jenem Repo und ist offen.
- **Offen:** Auswahl in den Optionen (Kategorien dort sind übersetzt); Erweiterung auf weitere Werkzeuge (#1776 bis #1780).

### Malkreuz, Waage und Gerade (#1779)

Stand 18.12.2026. Drei weitere Werkzeuge im Feld „Werkzeug“, **ohne Wort** vor den Zahlen: `malkreuz(a; b)`, `waage(a; b; c; d)`, `gerade(m; b)`. `checkToolShape` liefert dafür `word` = ''; `answerToolCode` lässt das Wort weg. Lesen, Prüfen, Hinweise und Ergebnis: `packages/engine/src/math/multiplyTools.ts` (Malkreuz) und `algebraTools.ts` (Waage, Gerade). Nur Waage und Gerade nehmen negative Zahlen an (`SIGNED_TOOLS`); die Vorlagen-Belegung erlaubt sie dort ebenfalls (`template.ts`).

- **`malkreuz(a; b)`:** a und b ganz, 2 bis 999, das Kreuz hat mindestens zwei Felder (Nullstellen fallen weg: 205 → 200 + 5). a steht oben (Spalten), b links (Zeilen). Das Kind trägt die Teilprodukte ein; Enter im Feld bzw. „Felder prüfen“ prüft die ausgefüllten Felder: richtig = gesperrt und grün, falsch = Hinweis auf den wahrscheinlichen Denkfehler (Ziffernprodukt ohne Nullen, falsche Nullenzahl, Summe statt Produkt; nie die Lösung). Die Summe öffnet sich erst, wenn alle Felder stimmen; sie ist die Antwort und mit „Abgeben“ endgültig (auch falsch). Steuerkreuz und Pfeiltasten wechseln zwischen den Feldern. Antwort: das Produkt.
- **`waage(a; b; c; d)`:** Gleichung a·x + b = c·x + d, ganze Zahlen von −99 bis 99, a ≠ c, nicht schon gelöst. Das Kind stellt mit „−“/„+“ eine Zahl von 1 bis 20 ein und wählt die Umformung, die **immer auf beiden Seiten** gilt: „+ n“, „− n“, „· n“, „: n“ (n ≥ 2), „+ nx“, „− nx“, „· (−1)“ und „Seiten tauschen“. Die Rechnung läuft exakt mit Brüchen (`ScaleState` mit `x`- und `k`-Anteil je Seite), höchstens 16 Schritte, „Zurück“ nimmt den letzten Schritt zurück. Der Hinweis nennt, was als Nächstes sinnvoll ist (x auf eine Seite bringen, Zahl neben x ausgleichen, durch den Faktor teilen), ohne eine Zahl zu verraten. Abgegeben wird erst, wenn x = Zahl (oder Zahl = x) dasteht; **die Antwort ist die Lösung**, ganz oder als Bruch („3/2“, „−2“). Weil jede Umformung gleichwertig ist, kann das Kind nur bis zum Ziel gelangen, nicht falsch abgeben (Fehlerarten zeigen sich als Umwege; die Fehlerregeln der Vorlagen dienen der Auswahl-Form). Darstellung: Waage mit zwei Schalen oben, Gleichungszeilen mit dem Schritt je Zeile darunter.
- **`gerade(m; b)`:** m und b ganz, −5 bis 5; das Gitter reicht von −5 bis 5 auf beiden Achsen (`LINE_RANGE`). Zwei Punkte setzen (auf eine Gitterstelle tippen, ein Punkt auf einer belegten Stelle wird entfernt, ein dritter ersetzt den ältesten; oder Zeiger mit Pfeilknöpfen, Pfeiltasten, Steuerkreuz und „Punkt setzen“); durch beide erscheint die Gerade (senkrechte und waagerechte inbegriffen). Der Hinweis prüft jeden Punkt mit einem Rechenhinweis („Setze x = 2 in y = 2x − 1 ein …“), ohne y zu nennen. **Antwort-Text:** Liegen beide Punkte auf der Geraden, gibt das Werkzeug die **Steigung m** ab (`lineResult`); die Vorlage hat also `m` als Lösung. Sonst gibt es die Gleichung der gezeichneten Geraden („y = 2x + 1“, senkrecht „x = 1“) ab, die `checkTypedAnswer` nie für die Steigung annimmt – so wird auch eine parallele Gerade (gleiche Steigung, falscher Achsenabschnitt) nicht als richtig gewertet. Das Gitter wird mit einer eigenen SVG im Stil der Figur `graph` gezeichnet (die Figur selbst ist ein fertiger String ohne Koordinatenzugriff).
- **Oberfläche:** `packages/ui/src/answerTools/malkreuz/`, `waage/`, `gerade/` (Präfixe `bub-mk-`, `bub-wg-`, `bub-gz-`), nachgeladen angemeldet in `register.tsx`. Ziele mindestens 44 px (Ausnahme: die Gitterstellen selbst sind etwa 28 px groß, dafür gibt es die 44-px-Pfeilknöpfe), deutsche Beschriftungen, keine `window.confirm`. Schauseite `#/bausteine` → „Rechnen“.
- **Inhalte:** `gs3/08` (drei Malkreuz-Vorlagen: Zehner und Einer mal Einer, vierfelderig, drei Spalten), `sek7/09` (Waage mit ganzer Lösung, mit Minus und negativem x-Glied, mit Bruch als Lösung) und `gym7/07` (die beiden ersten), `sek8/06` (zwei Gerade-Vorlagen). Die Spalte „Werkzeug“ wurde in diesen vier Dateien ergänzt. Neue Fehlerkennung: `waage-nicht-geteilt`.
- **Nicht umgesetzt:** Waage als Auswahl der „richtigen“ Umformung (wie beim schriftlichen Rechnen gibt es keinen Auswahlmodus). Gebrochene Steigungen und Klammern kamen in #1811 (siehe unten).

### Dezimalzahlen im schriftlichen Rechnen (#1780)

Stand 18.12.2026. Das Werkzeug `schriftlich(…)` nimmt Zahlen mit Komma (bis vier Nachkommastellen, höchstens neun Ziffern ohne Komma); die Nachkommastellen entscheidet die Schreibweise im Aufruf (`3,50` hat zwei, `3,5` eine). Eine Vorlage schreibt wie bisher Ausdrücke (`schriftlich(plus; a; b)`); endliche Dezimalwerte setzt `instantiate` mit Komma ein, nicht endliche (1/3) verwerfen die Belegung. Antwort bleibt `checkTypedAnswer`: das Werkzeug liefert alle geschriebenen Stellen („16,150“, „4,500“), das gilt als gleich mit „16,15“.

- **Modell:** `WrittenTask.decimals` (Stellen je Zahl; `operands` ohne Komma) und `WrittenTask.exact` (Division bis zum Ende statt mit Rest; gilt von selbst, sobald eine Zahl Nachkommastellen hat, sonst über das Wort `geteilt-dezimal`, z. B. `schriftlich(geteilt-dezimal; 7; 4)` = 1,75). Das Komma ist ein Zeichen an einer Zelle (`WrittenLayout.commas`), keine eigene Spalte.
- **Addition/Subtraktion:** Komma unter Komma. **Entscheidung:** Die fehlenden Endnullen sind graue, vorgegebene Ziffern (`pad`), nicht Aufgabe des Kindes; auch eine ganze Zahl in der Aufgabe bekommt Komma und graue Nullen (`7 + 2,35`). Vor dem Komma steht mindestens eine Ziffer (`0,5`). Das Komma im Ergebnis ist kein eigener Schritt, es erscheint nach der letzten Nachkommastelle (und im Zuschauen-Satz steht es). Alle vier `SUBTRACTION_METHODS` laufen unverändert, nur die Stellennamen (Zehntel, Hundertstel, …) und die Zahl der Ergebnisziffern ändern sich.
- **Multiplikation:** Ohne Komma rechnen wie bisher, dann ein Schritt „Anzahl der Nachkommastellen“ (Zelle unter dem Ergebnis, Rolle `places`). Erst danach springt das Komma an seine Stelle; im Modus Allein baut `writtenAnswer` die Antwort aus der Stellenzahl, die das Kind geschrieben hat (eine falsche Zahl gibt also eine falsche Antwort). Fehlerkennungen: `nachkommastellen-gezaehlt` (nur die größere, nur eine Zahl, eine Stelle zu viel oder zu wenig), `komma-vergessen` (0). Ist das Ergebnis kürzer als die Stellenzahl („0,3 · 0,2“), schreibt das Kind vorne Nullen; schmale Aufgaben rutschen dafür nach rechts.
- **Division durch eine ganze Zahl:** Das Kind schreibt das Komma ins Ergebnis (Schritt `comma`, eigenes Kästchen, Taste „,“ oder „.“), und zwar direkt nach dem Herunterholen der ersten Ziffer hinter dem Komma des Dividenden. Passt der Teiler noch nicht in die Ziffern vor dem Komma, schreibt es 0 vor das Komma (und 0 nach dem Komma, wenn nötig: `0,03 : 5 = 0,006`). Bleibt ein Rest, hängt es eine 0 an (Schritt „Bring-down“ mit Hinweis) – höchstens vier; geht die Rechnung dann nicht auf (`10 : 3`, `1 : 32`), ist die Aufgabe ungültig (`validateWrittenTask`).
- **Division durch eine Dezimalzahl: umgesetzt.** Die Aufgabe steht erst gegeben in Zeile 1 („3,6 : 0,4 →“), das Kind schreibt, um wie viele Stellen das Komma in beiden Zahlen nach rechts wandert (Schritt `places`; Fehlerkennungen `komma-nicht-verschoben` bei 0 oder leer, `komma-nur-einmal-verschoben` bei einer Stelle zu wenig); danach erscheint darunter die umgeformte Aufgabe („36 : 4 =“, dem Dividenden werden bei Bedarf Nullen angehängt: `3 : 0,25` → `300 : 25`) und wird wie eine Division durch eine ganze Zahl gerechnet. Auf dem Arbeitsblatt steht nur die gegebene Zeile.
- **Grenzen:** Dividend nach dem Verschieben höchstens sieben Stellen, Teiler höchstens zweistellig ohne Komma, Faktoren zusammen höchstens sechs Nachkommastellen, Summanden mit angehängten Nullen höchstens neun Stellen.
- **Oberfläche:** `bub-wcalc-dot` (Komma, auf der Grundlinie der Ziffern, halb über der Kästchenlinie), `bub-wcalc-zero` (graue Null); der Ziffernblock zeigt „,“ nur, wenn ein Schritt es erwartet (Division). Schauseite `#/bausteine` → Rechnen: Schalter „Dezimalzahlen“ und „Teiler mit Komma“.
- **Übungsseite:** `PracticeSpec.decimals` (0 bis 3) und `mixedDecimals`; im Link ein optionaler zwölfter Teil `<Stellen><e|v>` (alte Links unverändert gültig). `e` = alle Zahlen haben genau so viele Stellen, `v` = jede zufällig 0 bis so viele (typisch „3,75 + 12,4“). Die Zahlenbereiche zählen die Ziffern ohne Komma. Division mit Dezimalzahlen geht immer auf (Wunsch „Rest“ entfällt), ein Teiler mit Komma kommt nur bei `v` vor. Übertrag/Entbündeln zählt die Spalten nach dem Angleichen der Stellen (`carryColumns`). Arbeits- und Lösungsblatt zeichnen Kommas und graue Nullen.
- **Inhalte:** zwölf neue Vorlagen mit Werkzeug: `gym5/10` (Längen addieren), `gym6/05` (Addieren mit Endnull, Subtrahieren mit Endnull), `gym6/07` (Dezimal mal Dezimal, Dezimal durch ganze Zahl, durch Dezimalzahl), `sek5/14` (Addieren, Subtrahieren), `sek6/05` (Plus, Minus, mal natürliche Zahl, Hundertstel durch natürliche Zahl); die Spalte „Werkzeug“ steht dafür in diesen fünf Dateien. Neue Fehlerkennung: `komma-nicht-verschoben`.
- **Offen:** Division mit Rest bei Dezimalzahlen (Rest nur bei ganzen Zahlen; sonst wird gerundet oder weitergerechnet, beides nicht angeboten); Dezimal-Aufgaben mit mehr als vier Stellen; die Prüfung der Hinweise für Allein-Modus beim Komma der Division ist nur über Tests, nicht von Kindern erprobt; Teiler mit Komma in den Wissensrad-/Schatzleiter-Läufen nicht eigens durchgespielt.

### Lücken der Antwort-Werkzeuge (#1811)

Stand 18.12.2026.

- **Controller-Probe:** `corepack pnpm build`, dann `RAUCHTEST_CHROMIUM=/usr/bin/chromium node scripts/werkzeug-probe.mjs` (mit `PROBE_ONLY=<Teil des Namens>` ein Szenario, mit `PROBE_TRACE=1` jeder Tastendruck mit Fokus). Sie bedient auf `#/bausteine` → „Rechnen“ alle sieben Werkzeuge (schriftlich Geführt und Allein, Stellenwert Legen und Bündeln, Zahlenstrahl Einordnen und Runden, Malkreuz, Waage mit allen fünf Gleichungen, Gerade mit ganzer und gebrochener Steigung, Kasse mit drei Beträgen) nur mit Steuerkreuz, A, B und der Bildschirmtastatur. Nur die Aufgabe wird mit der Maus gewählt. Die Probe läuft nicht in der CI (ein neues Skript in `scripts/` löst nach `ci-umfang.mjs` zwar die volle Prüfung aus, wird aber von keinem Schritt aufgerufen). Behoben: Stellenwert-Knöpfe unerreichbar (jetzt Platzhalter für gleiche Höhe), Fokus im Gerade-Gitter gefangen (Rand und B verlassen es), Allein-Modus wählte beim Wandern zum Ziffernblock Kästchen aus (mit Controller wählt A das Kästchen und springt zum Ziffernblock; mit Tastatur folgt die Auswahl wie bisher dem Fokus).
- **Druck:** geprüft mit `page.emulateMedia({ media: 'print' })` und `page.pdf({ format: 'A4' })` für 30 Aufgaben (Division mit Dezimalzahlen, das breiteste Raster): Von der Seite bleibt nur die Druckschicht, die Raster schrumpfen auf ihre Spalte (`--rp-size`), nichts bricht mitten im Raster um (`break-inside: avoid`), die Seitenfarbe ist weiß. Belege: `druck-arbeitsblatt.pdf`, `druck-loesungsblatt.pdf` (5 bis 6 Seiten).
- **Breite Divisionen am Handy:** Kästchen mindestens 20 px (vorher 26), Notizen mindestens 10 px; bei 390 px Breite passen bis etwa 17 Spalten (leere zählen 0,35) ohne waagerechtes Wischen. Die Eingabe geht über den Ziffernblock (Tasten 44 px), im Modus Allein springt „OK“ zum nächsten Kästchen, das Antippen der kleinen Kästchen ist nicht nötig. **Grenze:** Divisionen mit sechsstelligem Dividenden und Dezimalteiler (bis 22 Spalten, Übungsseite erlaubt sie) scrollen im Papier waagerecht; die Seite selbst nie.
- **Waage mit Klammern:** `waage(klammer; a; b; c)` = a(x + b) = c, `waage(klammer; a; b; c; d)` = a(x + b) = c(x + d). Faktor vor der Klammer ganz, Betrag 2 bis 12, Zahl in der Klammer ganz bis ±20, rechts (ohne Klammer) bis ±99, bei zwei Klammern a ≠ c. Zeile wie in der Schule: `2(x + 3) = 14`, der Schritt „Klammer ausmultiplizieren“ (Knopf oben, nur bei Klammer-Aufgaben) steht hinter dieser Gleichung; vorher gehen nur „Seiten tauschen“ und „Klammer ausmultiplizieren“ (alles andere meldet „Löse zuerst die Klammer auf“, die Knöpfe sind gesperrt, der Hinweis erklärt den Schritt ohne Zahlen). `ScaleSide.paren` trägt die Klammer, `ScaleTask.paren` (`links`/`beide`) die Form.
- **Gerade mit Bruch:** `gerade(z/n; b)`, Zähler und Nenner bis 9 (gekürzt; ergibt sich eine ganze Zahl, ist es die gewöhnliche Aufgabe), Achsenabschnitt ganz bis ±5; nur Geraden mit mindestens zwei Gitterpunkten im Fenster −5…5 (`y` ist nur dort ganz, wo `n` die Zahl `z·x` teilt). Antwort „1/2“ bzw. „−2/3“; `checkTypedAnswer` nimmt „1/2“, „0,5“ und „2/4“. In Vorlagen steht `gerade(z/n; b)` mit Zähler- und Nennervariablen. Eine parallele Gerade gibt weiter die Gleichung ab (`y = (1/2)x + 2`) und gilt nie als richtig.
- **Inhalte:** `sek7/09` (Klammer links, Klammern beidseitig), `gym7/07` (Klammer mit Minus), `sek8/06` (Bruch mit Plus, Bruch mit Minus); Fehlerkennungen aus `errors.ts` (`distributiv-halb`, `seitenwechsel-vorzeichen`, `waage-nicht-geteilt`, `steigung-achsenabschnitt-vertauscht`, `vorzeichen`, `dividend-divisor-vertauscht`), keine neuen.
- **Offen:** Dezimale Steigungen (0,5) im Aufruf (der Bruch genügt); die Probe prüft Erreichbarkeit und richtige Abgabe, nicht Geschmack der Bedienung (B im Gitter springt zu „Abgeben“; zweimal B geht wie sonst zurück); Klammer-Waage nur als ausmultiplizieren, nicht als „zuerst durch den Faktor teilen“.

### Kasse und Wechselgeld (#1769)

Stand 18.12.2026. Siebtes Werkzeug im Feld „Werkzeug“, **ohne Wort**: `kasse(preis; bezahlt)`, beide Beträge in **Cent** als ganze Zahlen (Preis 1 bis 99 999, bezahlt größer als der Preis und höchstens 100 000). Eine Vorlage rechnet in Euro und gibt dem Werkzeug Cent: `kasse(p · 100; b · 100)`, `kasse((a + c) · 100; 1000)` oder bei Preisen in Cent direkt `kasse(x1 + x2 + x3; b · 100)`. Lesen, Prüfen, Hinweise, Stückelung und Kundschaft: `packages/engine/src/math/cashierTools.ts`.

- **Antwort:** das Wechselgeld als Betrag mit Komma („1,55“, `cashierResult`), die Vorlage hat Lösung in Euro und **Format `geld`** (`checkTypedAnswer` nimmt auch „1,5“ und „1,55 €“). Die Inhaltsprüfung (`tests/mathe-inhalte.test.ts`) vergleicht wie bei allen Werkzeugen.
- **Stücke:** `CASH_UNITS` (1, 2, 5, 10, 20, 50 ct, 1, 2 €, Scheine 5, 10, 20, 50 €); angeboten wird alles bis zum bezahlten Betrag. Höchstens 30 Stücke auf dem Tisch. Eigene schlichte Zeichnungen in `packages/ui/src/answerTools/kasse/Cash.tsx`.
- **Herausgeben durch Ergänzen:** über dem Tisch steht, bei welchem Betrag das Kind gerade ist („Du bist bei 3,50 €. Zähle weiter bis 5,00 €.“), plus ein Balken; zu viel meldet „Du bist schon über 5,00 €. Nimm ein Stück zurück.“ Das Ergebnis steht nie im Text oder im DOM. „Herausgeben“ gibt die Summe ab, auch eine falsche (wie bei Zahlenstrahl und Waage prüft die Aufgabe; der Brezelstand zeigt dann `cashierWrongHint`).
- **Oberfläche:** `packages/ui/src/answerTools/kasse/Cashier.tsx` (Präfix `bub-ks-`), nachgeladen in `register.tsx`; alle Ziele mindestens 44 px, Schaltflächen für Steuerkreuz und A, deutsche Namen („50 Cent dazulegen“, „2 Euro dazulegen“). Schauseite `#/bausteine` → „Rechnen“ (drei Aufgaben).
- **Inhalte:** je zwei Vorlagen in `gs2/10-geld-100` (Brezel, zwei Waren, ganze Euro), `gs3/09-geld-laengen-kommaschreibweise-km-m-cm` (Apfel mit Cent, zwei Waren) und `gs4/10-sachrechnen-funktionale-proportionale` (drei Waren in 5-ct-Schritten, mehrere Stück). Thema „Kasse und Wechselgeld“. Die drei Dateien haben dafür die neue Spalte „Werkzeug“ (`#tags column:17`).
- **Brezelstand und Quest:** siehe `docs/spiele/quests.md` („Brezelstand“).
- **Offen:** kein Auswahlmodus „Welches Wechselgeld ist richtig“; keine Fremdwährungen; Preise über 1 000 €.

### Algebra-Kacheln und Termumformen (#1972)

Stand 19.12.2026. Achtes und neuntes Werkzeug im Feld „Werkzeug“, beide **mit Wort**. Die Antwort ist wie bei allen Werkzeugen **eine Zahl** (die Vorlage fragt „Welchen Wert hat k / t / m?“ bzw. nach x); Terme als Antwort kennen die Vorlagen nicht. Die Zahl, nach der gefragt ist, steht deshalb als letzte Zahl im Aufruf (`was`). Alle Zahlen im Aufruf dürfen negativ sein (`SIGNED_TOOLS`).

- **`kacheln(zusammenfassen; a; b; c; d; was)`:** Term a·x + b + c·x + d. Die Ablage ist leer, das Kind **legt** die Kacheln selbst (Vorrat: x², x, 1, je positiv und negativ), tippt eine positive und eine negative Kachel gleicher Art nacheinander an (**Nullpaar**, Animation; „Nullpaare entfernen“ löst alle), **dreht um** und **wegnehmen**. `was`: 1 = Zahl vor x, 0 = Zahl ohne x. „Abgeben“ geht erst, wenn auf der Ablage der Term der Aufgabe liegt und keine Nullpaare mehr da sind. Grenzen: |a|, |c| ≤ 6, |b|, |d| ≤ 9, höchstens 24 Kacheln.
- **`kacheln(ausmultiplizieren; a; b; was)`:** (x + a)(x + b) als **Rechteck**, die Faktoren stehen an den Seiten (x, dann |a| Einsen, negativ bei a < 0), die Fläche ist das Produkt: Kachel im Vorrat wählen, Feld antippen; passt sie nicht, sagt ein Hinweis, welche Seiten dort aufeinandertreffen (Fläche = Länge mal Breite, Minus mal Minus ergibt Plus), nie die Lösung. Danach Nullpaare entfernen. `was` ist die Hochzahl 2, 1 oder 0. |a|, |b| von 1 bis 4.
- **`kacheln(gleichung; a; b; c; d)`:** a·x + b = c·x + d auf zwei Seiten. Kacheln werden **auf beiden Seiten gleich** dazugelegt, Nullpaare entfernt, bei negativem x „Beide Seiten umdrehen“, dann „In Gruppen teilen“ (links nur x-Kacheln, rechts nur Einsen); Antwort ist die Lösung (ganz oder Bruch). |a|, |c| ≤ 5, |b|, |d| ≤ 9, a ≠ c.
- **`umformen(zusammenfassen; a; b; c; d; was)`, `umformen(klammer; a; b; c; d; was)` (a(bx + c) + d), `umformen(gleichung; a; b; c; d)`:** Das Kind schreibt Zeile für Zeile. Jede Zeile wird gegen die **letzte richtige** geprüft (`checkRewriteStep`: Terme mit `termsEqual`, Gleichungen mit `equationsEqual`; kein `eval`). Eine falsche Zeile bleibt rot und durchgestrichen mit Hinweis stehen („Für x = 2 ergibt die Zeile davor 7, diese aber 8“; bei Gleichungen „andere Lösung als die Zeile davor“), nie mit der Lösung. Bei Gleichungen steht hinter einem Strich die Umformung auf beiden Seiten („2x = 6 | − 1“, `parseRewriteOp`: + − · :); sie wird links und rechts nachgerechnet. Die Endform (`isRewriteFinal`: keine Klammern und gleichartige Glieder zusammengefasst bzw. `x = Zahl`) schaltet „Abgeben“ frei; abgegeben wird die gesuchte Zahl daraus. Die Zeichenreihe der Oberfläche ersetzt die Systemtastatur (`inputMode="none"`), so geht alles auch mit Controller.
- **Dateien:** Engine `packages/engine/src/math/tileTools.ts` (Ablage als reine Funktionen: `addTile`, `cancelPair`, `cancelAll`, `addBoth`, `divideGroups`, `fillCell`, `tileStatus`, `tileSubmitText`) und `rewriteTools.ts`; Oberflächen `packages/ui/src/answerTools/kacheln/Tiles.tsx` (Präfix `bub-ak-`) und `umformen/Rewrite.tsx` (`bub-um-`), nachgeladen in `register.tsx`. Negative Kacheln tragen Farbe, schräge Streifen **und** Minuszeichen. Schauseite `#/bausteine` → „Rechnen“; Tests `packages/engine/test/math-kacheln.test.ts`, `packages/ui/test/kacheln-umformen-tool.test.tsx`; die Werkzeug-Probe (`scripts/werkzeug-probe.mjs`) löst alle Arten nur mit Steuerkreuz und A.
- **Inhalte:** je Vorlage mit `v-werkzeug-…` in `sek7/08` (Kacheln k und t, Umformen zusammenfassen und Klammer), `sek7/09` (Kacheln Gleichung), `gym7/03` (Umformen Klammer, Kacheln negativ, Rechteck plus und minus) und `gym7/07` (Umformen Gleichung). `sek7/08` und `gym7/03` bekamen dafür die Spalte „Werkzeug“ (leer in den alten Zeilen).
- **Ausbau (19.12.2026, #1972):**
  - **`kacheln(ausmultiplizieren; p; a; q; b; was)`** (fünf statt drei Zahlen, `tileArity`: 3 oder 5): (p·x + a)(q·x + b) mit |p|, |q| von 1 bis 3 (auch negativ), |a|, |b| von 1 bis 4, höchstens 30 Felder. Ein Faktor hat |p| x-Streifen (negativ bei p < 0) und |a| Einer an der Seite; Ergebnis p·q·x² + (p·b + q·a)·x + a·b. Die drei Zahlen-Aufrufe gelten unverändert (p = q = 1). Bei vielen Streifen kürzt die Oberfläche die x-Streifen (`--ak-l`, nie unter 44 px), damit das Rechteck auf das Handy passt. Mit p = a und q = b (z. B. `kacheln(ausmultiplizieren; 3; 3; 1)`) legt man das Quadrat der ersten und zweiten binomischen Formel, mit a und −a die dritte.
  - **`kacheln(quadratisch; p; a; b; q; c; d; was)`:** p·x² + a·x + b + q·x² + c·x + d legen und zusammenfassen, `was` = Hochzahl 2, 1 oder 0. |p|, |q| ≤ 3, |a|, |c| ≤ 5, |b|, |d| ≤ 6, höchstens 22 Kacheln; „Umdrehen“ und Nullpaare wie bei „zusammenfassen“ (neue Art, damit `zusammenfassen` mit sechs Zahlen rückwärtskompatibel bleibt).
  - **`umformen(klammer; …)`** nimmt auch a = −1 („−(2x − 3) + 4“). Neu: **`umformen(klammerpaar; a; b; c; d; e; f; was)`** (a(bx + c) + d(ex + f); a und d weder 0 noch 1), **`umformen(binom; a; b; was)`** ((a·x + b)², a 1 bis 4, b ≠ 0 auch negativ, `was` = Hochzahl 2, 1, 0) und **`umformen(dritte; a; b; was)`** ((a·x + b)(a·x − b), b > 0, `was` 2 oder 0). Geprüft wird jede Zeile wie bisher mit `termsEqual`; die Endform lässt x² zu.
  - **Brüche als Koeffizienten** bei `umformen`: nicht gebaut. Die Aufrufe tragen nur ganze Zahlen, ein Bruch bräuchte eine neue Schreibweise (`z/n`) in `buildTool` für ein einzelnes Werkzeug; die Zeilenprüfung selbst rechnet schon mit Brüchen, ein Kind darf also Brüche schreiben.
  - **Term als Antwort:** bewusst nicht gebaut (Aufwand). Die Vorlage rechnet `Lösung` als Zahl (`Rational`), erzeugt daraus Falschantworten und prüft die Fehlerregeln; eine Term-Lösung bräuchte einen neuen Lösungstyp im Vorlagenmotor (`template.ts`: Auswertung, Anzeige, Falschantworten, Fehlerregeln, Beispiel-Lösung) und in den Inhaltsprüfungen. `checkTypedAnswer` und `term.ts` könnten den Vergleich schon, der Motor nicht. Bis dahin fragen mehrere Vorlagen je Koeffizient (k, m, t).
  - **Inhalte:** `sek8/02` hat jetzt die Spalte „Werkzeug“ und acht Vorlagen `v-werkzeug-…` (drei Rechtecke mit Vorzahlen, Quadrat plus und minus mit Kacheln, `umformen` binom plus, binom minus und dritte Formel); `sek7/08` und `gym7/03` je eine x²-Zusammenfassen-Vorlage mehr (`gym7/03` zwei), dazu Klammerpaar (`sek7/08`, `gym7/03`) und Minusklammer (`sek7/08`).
- **Offen:** Antwort als Term (siehe oben); Gleichungen mit Brüchen bei „umformen“ (Koeffizienten nur ganz); Rechteck mit mehr als 30 Feldern; Kacheln für (a·x + b)² mit Vorzahl größer 3.

## 12. Hinweisstufen (#1902)

Stand 20.12.2026. Beim Tippen bietet die Oberfläche bis zu drei Stufen an (`HintBar`, `packages/ui/src/answerTools/hints.tsx`): 1. Antwortform („als gekürzter Bruch“, automatisch aus dem Format, `answerForm`), 2. **Hinweis** zum Ansatz, 3. Aufgeben (die Antwort „?“ zählt als falsch, die Rückmeldung zeigt die Lösung). Die Lehrkraft kann die Hinweise für eine Klassenaufgabe sperren (`hints: false`).

- **Feld:** „Hinweis“ ist das letzte Feld der Aufgabenvorlage (nach „Werkzeug“) und in Inhaltsdateien **optional** (`BUB_TASK_OPTIONAL_TAIL` = 2). Ein Satz, höchstens 220 Zeichen, **ohne die Lösung** und ohne Platzhalter (er gilt für alle Zahlen der Vorlage; Formeln wie sonst in `\(…\)`). `tests/mathe-inhalte.test.ts` prüft die Länge und dass die Lernschicht ihn weiterreicht.
- **Weg:** Spalte → `TaskItem.hint` → `ChoiceItem.hint` → `QuizQuestion.hint` (Sicht, wie `form`) → `AnswerInput hint=…`; Wissensrad und Schatzleiter reichen `form` und `hint` ebenfalls durch. Die Erklärung (Feld „Erklärung“) bleibt in der Spielsicht verborgen.
- **Eingesetzt:** zuerst in den vier Parabel-Vorlagen von Klasse 9. Weitere Vorlagen bekommen den Hinweis nach und nach.
