# Mathe im Lernen-Hub

Stand: 3.12.2026, Konzept auf Wunsch von Cornelius (Vorhaben #1126). Baut auf dem [Lernen-Hub](lernen-hub.md) (Vorhaben #790) auf.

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

## 6. Offene Entscheidungen

1. **Niveaus:** G/M/E (Bildungsplan BW) als Schlagwort, oder allgemeiner „leicht/mittel/schwer“ über das vorhandene Feld **Stufe**? Vorschlag: beides – Stufe für die Spiele, `niveau::` zum Filtern im Hub.
2. **Antwort tippen** auch in der Quiz-Hülle online? Die Eingabe muss dann als Zug laufen, der nur „richtig/falsch“ verrät.
3. **Erste Themen für M6:** Vorschlag Brüche und Rechnen mit Brüchen, weil Enten-Rallye und Fehlerkatalog dort schon am weitesten sind.
4. **Wie viele Vorlagen je Thema?** Vorschlag: 8–15, damit die Auswertung je Aufgabenart lesbar bleibt.

## 7. Nächste Schritte

- Cornelius sichtet Vorhaben #1126 und die Unter-Issues M1–M8 (alle `status: Idee`) und entscheidet die Punkte in Abschnitt 6.
- Danach M1 auf `status: Ready`.
