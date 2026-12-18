# Mathe-Werkzeuge für Geometrie und Analysis (Recherche zu #1732)

Stand: 18.12.2026. Nur belegte Angaben; Unsicheres ist als „unbelegt“ markiert. Die abgerufenen Seiten stammen teils aus Zwischenspeichern (Versionsangaben können veraltet sein), Größen müssen vor einer Entscheidung im Projekt selbst gemessen werden (Bundle-Analyse).

## 1. Ergebnis und Empfehlung

| Punkt | Empfehlung |
|---|---|
| (1) Konstruktionen und Ortslinien | **Einbinden: JSXGraph**, nur per dynamischem Import in der Figurenansicht (nie im Hauptbundle). Lizenz MIT oder LGPL-3.0+ wählbar, damit AGPL-verträglich. GeoGebra-Embedding **nicht** einbinden (nicht-kommerzielle Sonderlizenz, passt nicht zu AGPL/CC BY-SA). Mafs/function-plot nur, wenn es um reine Funktionsgraphen geht – dafür reicht aber auch eine eigene SVG-Figur. |
| (2) Isometrische Vektorfiguren | **Selbst bauen** als weitere SVG-Figuren in `figures.ts` (feste Projektion, keine Fremdbibliothek). Aufwand klein bis mittel (siehe Abschnitt 3). |
| (3) Ableiten und Integrieren | **Selbst bauen**: kleiner Ableiter und Schrittfolgen in `expr.ts`-Nähe mit exakten Brüchen. Keine Fremd-CAS: sie liefern Ergebnisse, aber keine schulgerechten Schrittfolgen, und sie sind groß bzw. schwer zu bändigen. |
| (4) Gauß-Schrittgenerator | **Selbst bauen** auf `rational.ts` (Entwurf in Abschnitt 4). Kleiner Aufwand, volle Kontrolle über die Zeilenoperationen. |

## 2. Lizenzprüfung

| Name | Lizenz | Version (abgerufen) | Größe | AGPL-kompatibel | Quelle |
|---|---|---|---|---|---|
| JSXGraph | MIT **oder** LGPL-3.0-or-later (frei wählbar) | 1.8.0 (npm-Seite, Zwischenspeicher); README auf jsDelivr nennt 1.14.3 | „ca. 160 KByte“ eingebettet (Herstellerangabe, Kompression unklar) | Ja (MIT) | https://npmjs.com/package/jsxgraph , https://cdn.jsdelivr.net/npm/jsxgraph@1.14.3/README.md |
| GeoGebra | Quellcode EUPL 1.2; Installer und Webdienste eigene Nicht-kommerziell-Lizenz; Sprachdateien, Doku, UI-Bilder CC BY-NC-SA 4.0 | unbelegt | unbelegt (groß, nicht gemessen) | Nein für das Produkt/Embedding (NC); EUPL-Quellcode allein nicht geprüft | https://geogebra.org/license |
| function-plot | MIT | 1.25.1 | 732 kB entpackt, baut auf D3 | Ja | https://npmjs.com/package/function-plot |
| Mafs | unbelegt (Seite nicht abrufbar) | unbelegt | unbelegt | unbekannt; setzt React voraus (unbelegt) | https://npmjs.com/package/mafs |
| Algebrite | MIT | unbelegt | unbelegt | Ja | https://github.com/davidedc/Algebrite |
| Nerdamer (nerdamer-prime) | MIT | 1.5.0 laut Seite | unbelegt | Ja | https://app.unpkg.com/nerdamer-prime@1.3.1/files/README.md |
| math.js | Apache-2.0 | 15.3.0 | Vollbundle 174 kB (min+gzip); Ausdrucksparser etwa Viertel davon | Ja (Apache-2.0 ist mit AGPL-3.0 kompatibel) | https://mathjs.org/download.html |
| Cortex Compute Engine | MIT | 0.29.1 | 3,66 MB entpackt | Ja | https://npmjs.com/package/@cortex-js/compute-engine |

Anmerkungen: math.js bringt Ableiten laut Seite nur über ein separates Plugin `math.diff`. Beim Compute Engine nennt die Seite weder Ableitung noch Integral (unbelegt). Algebrite nennt Ableitungen und Integrale; Schrittausgabe nicht belegt. Nerdamer nennt `diff` im Calculus-Zusatz, Integral auf der abgerufenen Seite nicht belegt.

## 3. Begründungen

**JSXGraph.** Abhängigkeitsfrei, zeichnet SVG/Canvas, Mehrfach-Touch (README). Beschreibt sich als Bibliothek für euklidische und projektive Geometrie; Ortslinien/Konstruktionswerkzeuge sind auf den abgerufenen Seiten nicht ausdrücklich belegt (aus Kenntnis der Bibliothek plausibel, vor dem Bauen mit einem Prototyp prüfen). Barrierefreiheit: Die Seite nennt ARIA-Attribute und Tastatursteuerung als Möglichkeit, die der Autor selbst ergänzen muss; Umfang unbelegt, daher Controller- und Tastaturtauglichkeit (Konsole) selbst prüfen. Wegen der Größe nur nachladen (`import()`), nur in Spielen mit Konstruktionsaufgaben. Die Figur bleibt ein Anki-Medium: statisches SVG als Rückfall für Anki-Export und Barrierefreiheit (Alt-Text über `figureAlt`).

**GeoGebra.** Nicht-kommerzielle Lizenz: laut Seite hängt „kommerziell“ von der Nutzung ab, nicht vom Nutzer; zu AGPL/CC BY-SA passt das nicht. Die Seite selbst nennt GeoGebra nicht „frei“. Nicht einbinden.

**Isometrische Vektorfiguren.** Eine feste Parallelprojektion (z. B. x nach rechts-unten, y nach rechts, z nach oben) ist wenige Zeilen Rechnung; Pfeile, Gitter, Ebene als Parallelogramm, Quader und Strecken lassen sich mit den vorhandenen SVG-Bausteinen zeichnen. Schwierig sind nur Verdeckung (Sichtbarkeit von Kanten/Schnitten) und Beschriftungen ohne Überlappung; beides für wenige feste Figurtypen mit Hand-Regeln lösbar. Schätzung (nicht gemessen): zwei bis vier Figuren-Funktionen mit Tests.

**Ableiten/Integrieren.** Für Schulniveau (Potenz-, Summen-, Faktor-, Produkt-, Kettenregel; Stammfunktion von Polynomen und Grundfunktionen) genügt ein eigener Ableiter über den vorhandenen `Expr`-Baum mit exakten Brüchen. Vorteil: Schrittfolgen („Potenzregel: …“) entstehen als Nebenprodukt, Falschantworten aus typischen Fehlern (Exponent nicht verringert, Faktor vergessen) lassen sich gezielt erzeugen, und das Bundle wächst kaum. Fremd-CAS erzeugen nur Endergebnisse, ihre Schreibweisen müssten in unser Format übersetzt werden. Unsicher: ob `expr.ts` den Baum für Funktionen (sin, exp, ln) schon abbildet; vorher lesen.

## 4. Entwurf Gauß-Schrittgenerator

- Eingabe: Matrix aus `Rational` (`rational.ts`), erweitert um rechte Seite; Zeilenoperationen als Daten `{ art: 'tausch' | 'skalar' | 'addiere', zeile, mit, faktor }`.
- Algorithmus: Spaltenweise Pivot wählen (erste Zeile ab Position mit Eintrag ≠ 0; bevorzugt Pivot 1 oder kleinster Betrag für „schöne“ Zahlen), darunter eliminieren, zuletzt Rückwärtseinsetzen oder reduzierte Stufenform. Jeder Schritt erzeugt Text („II := II − 2·I“) und den Zwischenstand.
- Ausgang: eindeutig, unendlich viele (Parameter) oder keine Lösung; Zeilen `0 0 | c` mit c ≠ 0 erkennen.
- Aufgabenerzeugung: Lösung vorgeben (ganze Zahlen), Matrix daraus rückwärts bauen, damit alle Zwischenwerte schön bleiben; `safe()` in `rational.ts` schützt vor Überlauf.
- Typische Fehler als Falschantworten: Vorzeichen bei Zeilensubtraktion, nur eine Spalte der Zeile verrechnet, Faktor nicht auf die rechte Seite angewandt.
- Tests: Probe, dass die Lösung alle Gleichungen erfüllt, und Zufallsmatrizen gegen eine unabhängige Lösung.

## 5. Vorschlag für Folge-Issues

1. Mathe: Prototyp JSXGraph als nachgeladene Figur (Konstruktion + Ortslinie), Messung Bundle, Tastatur/Controller, statisches SVG als Rückfall.
2. Mathe: Isometrische Vektorfiguren (Pfeil, Ebene, Quader) in `figures.ts`.
3. Mathe: Eigener Ableiter mit Schrittfolgen in der Mathe-Engine (Potenz-, Summen-, Produkt-, Kettenregel), danach Stammfunktionen.
4. Mathe: Gauß-Schrittgenerator auf `rational.ts` mit Aufgabenvorlage und typischen Fehlern.
5. Recherche (klein): JSXGraph-Barrierefreiheit und Ortslinien in der aktuellen Version prüfen, Mafs-Lizenz belegen.
