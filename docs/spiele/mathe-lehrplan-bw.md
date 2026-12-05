# Mathe-Lernpakete nach dem Bildungsplan Baden-Württemberg (Klasse 1–7)

Stand: 3.12.2026, Recherche und Issues auf Wunsch von Cornelius. Baut auf [Mathe im Lernen-Hub](mathe-lernen.md) (Vorhaben #1126, Pakete M6 #1132) auf.

> „Ich möchte gerne eine große Anzahl an Lernpaketen im Fach Mathe erstellen. Dazu möchte ich alle Lernstoffe der ganzen Grundschule abfragen, unter Berücksichtigung des Lehrplans für Baden-Württemberg. Außerdem möchte ich auch Klasse 5, 6 und 7 abfragen, sowohl für Hauptschulniveau als auch Realschulniveau und Gymnasialniveau. Recherchiere ausführlich, was diese Stoffe sein könnten, und schreibe dann einen großen Haufen an Issues zu jedem Thema, das ich dann an eine andere KI wie Gemini weitergeben kann.“

## 1. Recherche

Die ausführlichen Themenlisten stehen in drei Dateien. Je Thema nennen sie Leitidee, Stelle im Bildungsplan, Inhalte, Aufgabenformen, typische Schülerfehler (für Falschantworten) und ob es sich als erzeugte Aufgabe, als feste Frage oder nur mit Bild eignet:

| Datei | Schulart, Klassen | Gültige Planfassung 2026/27 | Themen |
|---|---|---|---|
| [`mathe-lehrplan-bw/grundschule.md`](mathe-lehrplan-bw/grundschule.md) | Grundschule, Klasse 1–4 | Bildungsplan 2016 in der Fassung V2 vom 29.2.2024, seit 2026/27 in allen vier Klassen | 15 + 15 + 14 + 14 |
| [`mathe-lehrplan-bw/sek1-gm.md`](mathe-lehrplan-bw/sek1-gm.md) | Haupt-/Werkrealschule, Realschule, Gemeinschaftsschule (Niveau G und M), Klasse 5–7 | Gemeinsamer Bildungsplan Sek I, Fassung V2 vom 29.2.2024 | 14 + 13 + 13 |
| [`mathe-lehrplan-bw/gymnasium.md`](mathe-lehrplan-bw/gymnasium.md) | Gymnasium G9 (Niveau E), Klasse 5–7 | Bildungsplan Gymnasium V3.0 vom 21.5.2026 (G9), seit 1.8.2026 | 14 + 14 + 14 |

**Wichtig:**
- Die Pläne nennen nur Doppelklassen (1/2, 3/4, 5/6) bzw. 7/8/9. Die Aufteilung auf einzelne Klassen stammt aus Stoffverteilungsplänen und Inhaltsverzeichnissen der Verlage. Sie ist nicht amtlich, Schulen dürfen anders verteilen.
- Das Gymnasium ist früher dran: negative Zahlen in Klasse 5 (M: Klasse 7), Kreis, Trapez und antiproportionale Zuordnungen in 5/6 (G/M: 7–9).
- Im G9 liegen binomische Formeln, Wurzeln, Gleichungssysteme, lineare Funktionen und Strahlensätze in Klasse 8. Ältere Materialien für „Klasse 7 BW“ aus der G8-Zeit passen deshalb nicht.
- Der Landesbildungsserver schule-bw.de ist seit November 2026 abgeschaltet. Die amtlichen Beispielcurricula ließen sich nicht mehr einsehen.
- Die Texte sind in eigenen Worten geschrieben. Schulbücher dienten nur für Reihenfolge und Zuordnung. **Vor dem Einsatz fachlich prüfen.**

## 2. Aufteilung in Issues

- **Vorhaben** (Eltern-Issue) mit zwei Grundlagen-Issues und zehn Klassen-Vorhaben. Die Klassen-Vorhaben sind Grundschule 1–4, Haupt-/Realschule 5–7 (G/M) und Gymnasium 5–7 (E).
- Unter jedem Klassen-Vorhaben steht **ein Issue je Thema**: Es liefert ein Lernpaket mit Aufgabenvorlagen, Merkkästen, Quizfragen, Fachbegriffen, Paaren und, wo es passt, Schätzfragen. Jedes Issue enthält den Abschnitt aus der Recherche, damit eine andere KI (z. B. Gemini) es ohne weiteren Kontext bearbeiten kann.
- **Haupt-/Realschule und Gymnasium sind getrennte Pakete**: Dasselbe Thema steht dort oft in verschiedenen Klassen. Für die Gemeinschaftsschule deckt das Gymnasialpaket das Niveau E ab.
- Nicht als eigenes Issue: Sek I 6.13 (nur E in 5/6; steckt in den Gymnasialpaketen 6.10/6.11 und für G/M in 7.12) und Sek I 7.14 (Ausblick Klasse 8).

## 3. Regeln für die Pakete

Gelten für jedes Themen-Issue; mit dem Gerüst #1189 bestätigt und durch `tests/mathe-pakete.test.ts` geprüft. Vorbild sind die bestehenden Pakete unter `content/mathe/` (#1132) und die ersten Beispielpakete `content/mathe/gs2/08-einmaleins-reihen-ableiten/` und `content/mathe/gym6/04-brueche-addieren-subtrahieren/` (je drei Vorlagen und ein Merkkasten, dürfen in ihren Themen-Issues #1223 und #1315 weiterwachsen).

**Ablage:** ein Ordner je Thema, `content/mathe/<stufe>/<nn>-<kurzname>/`.
- `<stufe>`: `gs1` … `gs4` (Grundschule), `sek5` … `sek7` (Haupt-/Realschule, G/M), `gym5` … `gym7` (Gymnasium, E).
- `<nn>`: Themennummer aus der Recherche, zweistellig.
- Im Ordner je Notiztyp eine Datei: `vorlagen.txt` (Brett & Blatt: Aufgabenvorlage), `merkkaesten.txt` (Brett & Blatt: Merkkasten), `fragen.txt` (Brett & Blatt: Quizfrage), `begriffe.txt` (Brett & Blatt: Begriff), `paare.txt` (Einfach), `schaetzen.txt` (Brett & Blatt: Schätzfrage). Kopf und Spalten wie in den gleichnamigen Dateien unter `content/mathe/`.
- Beispiel: `content/mathe/gs3/05-schriftliche-addition/vorlagen.txt`.

**Kopfzeile `#bub paket`:**
- `"id"`: eindeutig, z. B. `"gs3-05-vorlagen"`.
- `"name"`: z. B. `"Mathe Klasse 3 – Schriftliche Addition (Aufgabenvorlagen)"`.
- `"license"`: `"CC-BY-SA-4.0"`.
- `"hinweis"`: `"Von <Agent> erstellt (<Datum>, #<Issue>) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."`

**Stapel:** `Brett & Blatt::Mathe::<Thema>`, z. B. `Brett & Blatt::Mathe::Schriftliche Addition`. Das Thema erscheint im Hub so. Behandeln Haupt-/Realschule und Gymnasium ein Thema in derselben Klasse, sollte der Name gleich sein. Dann führt der Hub beide Pakete als ein Thema mit den Niveaus G, M und E.

**guids:** `bub:mathe:<stufe>-<nn>:<art>-<kennung>`, z. B. `bub:mathe:gs3-05:v-ohne-uebertrag`.
- `<art>`: `v` Vorlage, `mk` Merkkasten, `f` Frage, `b` Begriff, `p` Paar, `s` Schätzfrage.
- Eine geänderte Notiz behält ihre guid, eine neue bekommt eine neue.

**Schlagwörter** (Spalte Tags, mit Leerzeichen getrennt):
- `fach::mathe` und `klasse::<n>` immer.
- Haupt-/Realschule: zusätzlich `niveau::g` und/oder `niveau::m` je Notiz, nach den Grenzen in `sek1-gm.md`, Abschnitt 3.
- Gymnasium: zusätzlich `niveau::e`.
- Grundschule: kein Niveau.
- Liegt ein Thema je nach Buch in zwei Klassen, beide Klassen-Schlagwörter setzen.

**Inhalt je Thema (Richtwerte):**
- Aufgabenvorlagen: mindestens 8, wo das Thema als erzeugte Aufgabe taugt ([V] bzw. 🎲 bzw. Z in der Recherche).
  - Die Schwierigkeit staffelt das Feld **Stufe** (1–5).
  - Im Feld **Fehler** stehen typische Schülerfehler als `kennung = Ausdruck`.
- Merkkästen: 3–6, die Lücken liegen auf Fachbegriffen und Kernaussagen.
- Quizfragen: mindestens 12. Die Falschantworten sind typische Fehler, keine Zufallszahlen.
- Fachbegriffe: 5–10, wo das Thema Fachwörter hat. Für die Grundschule gilt die Wortliste im Anhang des Plans (siehe `grundschule.md`).
- Paare: mindestens 10, z. B. Aufgabe ↔ Ergebnis, Begriff ↔ Beispiel, Bruch ↔ Dezimalzahl.
- Schätzfragen: nur bei Größen, Sachrechnen und Fermi-Aufgaben.
- Themen, die ein Bild brauchen, bekommen es seit #1190 über das Feld **Bild** der Aufgabenvorlage: eine Zeichnung aus dem Katalog mit Werten aus den Variablen, z. B. `uhr(h; m)`, `geld(betrag)`, `zahlenstrahl(0; 100; 10; a)`, `saeulen(a; b; c)`, `bruchkreis(z; n)` oder `wuerfelbau(2; a; b; c; d)`. Den Katalog nennt `docs/spiele/mathe-lernen.md`, Abschnitt 8. Das Feld **Beispiel-Bild** trägt `MATHE_SCHREIBEN=1` ein, wie Beispiel und Beispiel-Lösung.
- Seit #1341 zeichnet der Katalog auch Koordinatensystem, Spiegelmuster, Dreiecke, Parallelogramm, Trapez, Kreis, Winkel an Geradenkreuzungen und Parallelen, Würfel- und Quadernetze, Quader im Schrägbild, Kreis-, Streifen- und Liniendiagramm sowie Baumdiagramme. Feste Quizfragen, Begriffe und Merkkästen tragen ein solches Bild über das Feld „Bild“ als `<img src="figur-….svg">` (Dateiname wie `figureFileName`, z. B. `figur-wuerfelnetz-5.svg`).
- Was der Katalog nicht zeichnen kann (Konstruktionen mit Zirkel und Lineal, freie Skizzen), bleibt bei festen Fragen ohne Bild; Bildideen dafür kommen in einen Kommentar am Issue.

**Vorlagen-Syntax:** Kopf von `packages/engine/src/math/template.ts`.
- Variablen: `a: 1..9`, `d: 0,1..0,9 schritt 0,1`, `p: 10|20|25`, `s = a + b`.
- Bedingungen: `a + b < n`, `ggT(a; n) = 1`.
- Funktionen: `ggT`, `kgV`, `min`, `max`, `abs`, `ganz`, `rund`, `sgn`, `vergleich` (#1387).
- Formate: `bruch`, `gemischt`, `dezimal`, `prozent`, `geld`, `gegliedert`, `zeichen` (#1387, siehe `mathe-lernen.md` Abschnitt 9); mit `!` (z. B. `bruch!`) nur in dieser Schreibweise.
- Fehlerkennungen stehen in `packages/engine/src/math/errors.ts` (`ERROR_RULES`, seit #1189 auch alle Vorschläge der Recherche und Grundschul-Fehler wie `zaehlfehler`, `zahlendreher`, `zehneruebergang`, `nachbaraufgabe`, `plus-statt-mal`, `rest-zu-gross`, `stunde-100-minuten`). Neue Kennungen dort mit Anzeigenamen ergänzen.

**Formeln:** in `\(…\)` (KaTeX), z. B. `\(\frac{3}{4}\)`. In Vorlagen geht auch `{a}/{b}`.

**Prüfen:**
1. Die Beispiele eintragen: `MATHE_SCHREIBEN=1 corepack pnpm exec vitest run tests/mathe-inhalte.test.ts`.
2. Danach müssen grün sein: `corepack pnpm exec vitest run tests/mathe-pakete.test.ts tests/mathe-inhalte.test.ts tests/inhalte-anki.test.ts packages/ui/test/learn-topics.test.ts` und `corepack pnpm check`. `tests/mathe-pakete.test.ts` prüft die Regeln dieses Abschnitts (Ordner, Dateiname zum Notiztyp, Paket-id und -name, guid-Präfix, Stapel, `fach::`, `klasse::` passend zum Ordner, Niveau passend zur Schulart).
3. Im Browser unter Lernen → Stoffe nachsehen: Erscheint das Thema bei Mathe in der richtigen Klasse?

**Urheberrecht:** eigene Worte, keine Aufgaben, Merkkästen oder Bilder aus Schulbüchern. Lizenz CC BY-SA 4.0.

## 4. Issues (angelegt am 3.12.2026)

- Vorhaben #1188
- Gerüst #1189 (zuerst), Bilder in Aufgabenvorlagen #1190

**Klasse 1 (Grundschule)** – #1191

- #1201 Zahlen bis 10 – zählen, Anzahlen erfassen, Ziffern
- #1202 Zahlen bis 10 vergleichen und ordnen
- #1203 Zerlegen bis 10 (Teile-Ganzes)
- #1204 Addieren bis 10
- #1205 Subtrahieren bis 10, Umkehraufgaben, Aufgabenfamilien
- #1206 Zahlenraum bis 20 – Zehner und Einer, Zahlenstrahl
- #1207 Verdoppeln und Halbieren, gerade und ungerade Zahlen
- #1208 Rechnen bis 20 ohne Zehnerübergang, operative Übungen
- #1209 Addition mit Zehnerübergang
- #1210 Subtraktion mit Zehnerübergang
- #1211 Rechengeschichten, Gleichungen und Ungleichungen
- #1212 Kombinieren (erste Kombinatorik)
- #1213 Lage, Formen und Muster
- #1214 Geld bis 20 €
- #1215 Zeit, Daten und Zufall im Alltag

**Klasse 2 (Grundschule)** – #1192

- #1216 Zahlen bis 100 – Bündeln, Zehner und Einer, Zahlwörter
- #1217 Orientierung im Hunderterraum
- #1218 Addieren und Subtrahieren ohne Zehnerübergang (bis 100)
- #1219 Addition mit Zehnerübergang bis 100, Rechenwege
- #1220 Subtraktion mit Zehnerübergang bis 100, Ergänzen
- #1221 Operative Formate und Gleichheit
- #1222 Multiplikation verstehen, Kernaufgaben
- #1223 Einmaleins – Reihen ableiten und automatisieren
- #1224 Division – Aufteilen und Verteilen, Division mit Rest
- #1225 Geld bis 100 €
- #1226 Längen – Meter und Zentimeter
- #1227 Uhrzeit, Zeitspannen und Kalender
- #1228 Körper, Würfelgebäude, Baupläne, Ansichten
- #1229 Symmetrie und Flächen auslegen
- #1230 Daten, Zufall und Kombinatorik

**Klasse 3 (Grundschule)** – #1193

- #1231 Einmaleins sichern, Division mit Rest
- #1232 Zahlen bis 1000 – Stellenwerte und Darstellungen
- #1233 Orientierung bis 1000, Runden
- #1234 Kopf- und halbschriftliches Addieren und Subtrahieren bis 1000
- #1235 Schriftliche Addition
- #1236 Schriftliche Subtraktion
- #1237 Multiplikation und Division mit Zehnerzahlen, Vielfache und Teiler
- #1238 Halbschriftliche Multiplikation und Division
- #1239 Geld und Längen – Kommaschreibweise, km–m–cm–mm
- #1240 Gewichte und Rauminhalte
- #1241 Zeit – Stunden, Minuten, Sekunden, Zeitspannen
- #1242 Ebene Figuren – Rechteck und Quadrat, parallel und senkrecht, Symmetrie
- #1243 Körper, Würfelnetze, Würfelbauten
- #1244 Sachrechnen, Daten, Kombinatorik und Zufall

**Klasse 4 (Grundschule)** – #1194

- #1245 Zahlen bis 1.000.000 – Stellenwertsystem
- #1246 Orientierung, Runden und Überschlagen im großen Zahlenraum
- #1247 Kopfrechnen, Rechengesetze und Terme
- #1248 Addition und Subtraktion bis 1.000.000 (halbschriftlich und schriftlich)
- #1249 Schriftliche Multiplikation
- #1250 Schriftliche Division
- #1251 Teilbarkeit, Zahlenmuster, Knobeln
- #1252 Größen umwandeln, Kommaschreibweise, Brüche bei Größen
- #1253 Zeit – Zeitpunkte, Zeitspannen, Fahrpläne, Kalender
- #1254 Sachrechnen – funktionale und proportionale Zusammenhänge
- #1255 Umfang und Flächeninhalt, Kreis, Vergrößern und Verkleinern
- #1256 Körper, Quadernetze, Ansichten, Rauminhalt
- #1257 Orientierung im Raum – Pläne, Karten, Wege, Symmetrie und Muster
- #1258 Daten, Diagramme, Wahrscheinlichkeit und Kombinatorik

**Klasse 5 (Haupt-/Realschule, G/M)** – #1195

- #1259 Daten erheben und in Diagrammen darstellen
- #1260 Natürliche Zahlen – Stellenwerte, große Zahlen, Zahlenstrahl, Runden
- #1261 Addieren und Subtrahieren natürlicher Zahlen
- #1262 Multiplizieren und Dividieren natürlicher Zahlen
- #1263 Rechenregeln, Rechengesetze, Zahlterme und Potenzen
- #1264 Teiler, Vielfache, Teilbarkeitsregeln, Primzahlen
- #1265 Größen – Geld, Zeit, Masse, Länge – Einheiten und Umrechnen
- #1266 Maßstab
- #1267 Geometrische Grundbegriffe – Strecke, Gerade, senkrecht, parallel, Abstand, Koordinatensystem
- #1268 Achsensymmetrie und Vierecke (Punktsymmetrie M/E)
- #1269 Kreis und Winkel
- #1270 Flächeninhalt und Umfang von Rechteck und Quadrat, Flächeneinheiten
- #1271 Brüche – Anteile darstellen und Bruchteile von Größen (Einstieg)
- #1272 Dezimalschreibweise (Einstieg) und Quader/Würfel

**Klasse 6 (Haupt-/Realschule, G/M)** – #1196

- #1273 Brüche erweitern, kürzen, vergleichen und ordnen
- #1274 Brüche addieren und subtrahieren
- #1275 Brüche multiplizieren und dividieren
- #1276 Dezimalzahlen – Stellenwert, Vergleichen, Runden, Umwandeln (mit Prozentschreibweise)
- #1277 Rechnen mit Dezimalzahlen
- #1278 Zahlterme mit Brüchen und Dezimalzahlen, Rechengesetze
- #1279 Terme aufstellen und einfache Gleichungen lösen (Vorstufe zur Algebra)
- #1280 Körper – Netze, Schrägbilder, Ansichten
- #1281 Volumen und Oberfläche von Quader und Würfel
- #1282 Zuordnungen und Dreisatz (proportional; antiproportional nur E)
- #1283 Häufigkeiten, Mittelwert, Kreis- und Streifendiagramm
- #1284 Negative Zahlen – Zahlengerade, Ordnen, Koordinatensystem

**Klasse 7 (Haupt-/Realschule, G/M)** – #1197

- #1285 Rationale Zahlen addieren und subtrahieren
- #1286 Rationale Zahlen multiplizieren und dividieren, Terme mit rationalen Zahlen
- #1287 Zuordnungen – proportional und antiproportional, Dreisatz
- #1288 Prozentrechnung – Grundwert, Prozentwert, Prozentsatz
- #1289 Prozentuale Veränderung – Rabatt, Erhöhung, Mehrwertsteuer
- #1290 Zinsrechnung
- #1291 Terme mit Variablen – aufstellen, berechnen, Zahlenfolgen
- #1292 Terme umformen – zusammenfassen, ausmultiplizieren, ausklammern
- #1293 Lineare Gleichungen lösen und Sachaufgaben
- #1294 Winkel an Geradenkreuzungen, Winkelsumme im Dreieck, Basiswinkel
- #1295 Dreiecke – Arten, Kongruenz, Konstruktionen
- #1296 Besondere Linien im Dreieck, Ortslinien; Flächeninhalt und Umfang des Dreiecks
- #1297 Daten – Mittelwert und Median, Diagramme bewerten

**Klasse 5 (Gymnasium)** – #1198

- #1298 Daten erheben, darstellen und ablesen
- #1299 Natürliche Zahlen und Stellenwertsysteme
- #1300 Rechnen mit natürlichen Zahlen
- #1301 Terme, Rechengesetze und Potenzen
- #1302 Teilbarkeit und Primzahlen
- #1303 Geometrische Grundbegriffe und Koordinatensystem
- #1304 Achsen- und Punktsymmetrie
- #1305 Vierecke und Kreise
- #1306 Körper, Netze und Schrägbilder
- #1307 Größen, Einheiten und Maßstab
- #1308 Flächeninhalt und Umfang
- #1309 Quader – Volumen und Oberfläche
- #1310 Negative Zahlen am Zahlenstrahl
- #1311 Rechnen mit ganzen Zahlen

**Klasse 6 (Gymnasium)** – #1199

- #1312 Bruchzahlen – Anteile darstellen und deuten
- #1313 Erweitern, Kürzen, Vergleichen – Brüche auf der Zahlengeraden
- #1314 Dezimalzahlen und Prozent als Schreibweise
- #1315 Brüche addieren und subtrahieren
- #1316 Dezimalzahlen addieren und subtrahieren, runden und überschlagen
- #1317 Brüche multiplizieren und dividieren
- #1318 Dezimalzahlen multiplizieren und dividieren
- #1319 Rationale Zahlen gemischt – Terme und Rechenvorteile
- #1320 Winkel
- #1321 Flächeninhalt von Parallelogramm, Dreieck und Trapez
- #1322 Kreis – Umfang, Flächeninhalt und die Zahl π
- #1323 Proportionale und antiproportionale Zuordnungen, Dreisatz
- #1324 Prozente, relative Häufigkeiten und Diagramme
- #1325 Kenngrößen von Daten – Mittelwert, Median, Spannweite

**Klasse 7 (Gymnasium)** – #1200

- #1326 Zahlterme mit rationalen Zahlen
- #1327 Terme mit Variablen aufstellen und berechnen
- #1328 Terme umformen – zusammenfassen, ausmultiplizieren, ausklammern
- #1329 Proportionale und antiproportionale Zusammenhänge vertieft
- #1330 Konstruieren mit Zirkel und Lineal – Ortslinien und Tangenten
- #1331 Dreiecke konstruieren und Kongruenz
- #1332 Lineare Gleichungen
- #1333 Winkel an Geradenkreuzungen und Parallelen
- #1334 Winkelsumme und gleichschenklige Dreiecke – Beweisen
- #1335 Satz des Thales, Umkreis und Inkreis
- #1336 Prozentrechnung
- #1337 Zinsen, Zinseszins, Kredit und Tilgung
- #1338 Daten auswerten und Zufallsexperimente
- #1339 Laplace-Wahrscheinlichkeit, Abzählen und Gegenereignis
