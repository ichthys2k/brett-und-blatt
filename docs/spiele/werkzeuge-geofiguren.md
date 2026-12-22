# Figuren für Erdkunde und Geschichte (`geofiguren`)

Erzeugte SVG-Bilder wie bei Mathe und Physik (`packages/engine/src/math/geoFigures.ts`, Tests `packages/engine/test/geo-figures.test.ts`). Länderkarten gehören nicht hierher.

## So kommt ein Bild in eine Inhaltsdatei

- **Aufgabenvorlage** (Feld „Bild“): `name(ausdruck; ausdruck; …)`, Variablen der Vorlage sind erlaubt, z. B. `massstab(n; cm)`.
- **Feste Frage, Begriff, Merkkasten** (Feld „Bild“): `<img src="figur-NAME-WERT-WERT.svg">`. Jeder Wert beginnt mit `-`; ein Minuszeichen wird `m`, ein Komma wird `p`. Beispiele: `kompass(135)` → `figur-kompass-135.svg`; `zeitleiste(-1000; 500; -753)` → `figur-zeitleiste-m1000-500-m753.svg`; `massstab(25000; 3,5)` → `figur-massstab-25000-3p5.svg`; `erdschalen()` → `figur-erdschalen.svg`. In der Anki-Textdatei steht das Feld mit verdoppelten Anführungszeichen: `"<img src=""figur-erdschalen.svg"">"`.
- Argumente sind **immer Zahlen** (keine Wörter). Werte mit `;` trennen; Dezimalzahlen in Vorlagen mit Komma oder Punkt.
- Unsinnige Werte machen das Bild ungültig (es wird nicht gezeigt); eine Vorlage würfelt dann neu.

## Aufrufe

`n` in Klammern am Ende ist freiwillig und hebt die Nummer `n` farbig hervor (0 = keine).

| Aufruf | Bedeutung |
|---|---|
| `klimadiagramm(t1; …; t12; n1; …; n12)` | Januar bis Dezember: erst 12 Temperaturen (°C, −60 bis 45), dann 12 Niederschläge (mm, 0 bis 1000). Kurve rot, Säulen blau, 10 °C ≙ 20 mm |
| `alterspyramide(form)` | 1 Pyramide, 2 Glocke, 3 Urne (Beispielwerte) |
| `alterspyramide(m1; …; m9; w1; …; w9)` | Prozent je Gruppe 0–9, 10–19 … 70–79, 80+; erst Männer (links), dann Frauen; 0 bis 40 |
| `gradnetz(breite; laenge)` | Punkt im flachen Gradnetz. Breite −90…90 (Süd negativ), Länge −180…180 (West negativ), **nur Zehnerschritte** |
| `globus(n)` | 1 Nordpol, 2 Äquator, 3 Nullmeridian, 4 (nördlicher) Breitenkreis, 5 Längenhalbkreis, 6 Südpol |
| `kompass(grad)` / `kompass(grad; 1)` | Pfeil ab Norden im Uhrzeigersinn: 0 N, 45 NO, 90 O, 135 SO, 180 S, 225 SW, 270 W, 315 NW. Ohne `1` ist nur N beschriftet (für „Wohin zeigt der Pfeil?“) |
| `massstab(nenner; cm)` | Strecke AB mit Lineal, „1 : nenner“. nenner 100 bis 100 000 000, cm 0,5 bis 10 (eine Nachkommastelle) |
| `massstab(nenner; cm; 1)` | Strecke AB über einer Maßstabsleiste in m bzw. km (ohne Verhältniszahl) |
| `hoehenprofil(h1; h2; …)` | 3 bis 12 Höhen in m (−500…9000), eine je Kilometer (0, 1, 2 …) |
| `hoehenlinien(unterste; abstand; linien; steil)` | Berg mit 3 bis 6 Linien, jede zweite beschriftet (von außen: 1., 3., 5.). `steil`: 1 Norden, 2 Osten, 3 Süden, 4 Westen. Punkt 1 liegt auf der 2. Linie von außen (Höhe `unterste + abstand`), Punkt 2 auf der 2. Linie von innen (`unterste + (linien − 2) · abstand`) |
| `erdschalen(n)` | 1 Erdkruste, 2 oberer Mantel, 3 unterer Mantel, 4 äußerer Kern, 5 innerer Kern |
| `plattengrenze(1; n)` | auseinander (divergent): 1, 2 ozeanische Platten, 3 aufsteigendes Magma, 4 Spalte/mittelozeanischer Rücken (`n` nur 1–3) |
| `plattengrenze(2; n)` | Subduktion: 1 abtauchende ozeanische Platte, 2 kontinentale Platte, 3 Tiefseegraben, 4 Vulkan, 5 Schmelze (`n` nur 1–2) |
| `plattengrenze(3; n)` | Transform, Blick von oben: 1, 2 Platten, 3 Plattengrenze/Verwerfung, 4 versetzter Fluss (`n` 1–3) |
| `plattengrenze(4; n)` | zwei Kontinente stoßen zusammen: 1, 2 Platten, 3 Faltengebirge, 4 Gebirgswurzel (`n` 1–2) |
| `vulkan(1; n)` | Schichtvulkan: 1 Magmakammer, 2 Schlot, 3 Krater, 4 Lavastrom, 5 Lava- und Ascheschichten, 6 Aschewolke |
| `vulkan(2; n)` | Schildvulkan: 1 bis 5 wie oben (keine Wolke, 5 = Lavaschichten) |
| `passatkreislauf(n)` | 30° S bis 30° N: 1 aufsteigende Luft mit Zenitalregen (Tief am Äquator), 2 Höhenströmung polwärts, 3 absinkende Luft (Hoch bei 30°), 4 Passat am Boden |
| `jahreszeiten(n)` | 1 links = 21. Juni, 2 unten = 23. September, 3 rechts = 21. Dezember, 4 oben = 21. März (Jahreszeit der **Nordhalbkugel**: Sommer, Herbst, Winter, Frühling) |
| `wasserkreislauf(n)` | 1 Verdunstung, 2 Kondensation (Wolken), 3 Wind/Wolkentransport, 4 Niederschlag, 5 Abfluss im Fluss, 6 Versickerung und Grundwasser |
| `zeitleiste(von; bis; jahr1; …)` | 1 bis 8 nummerierte Marken **mit** Jahreszahl; v. Chr. negativ, kein Jahr 0 als Marke |
| `zeitmarken(von; bis; jahr1; …)` | wie oben, Marken **nur mit Nummer** (für „Welche Nummer ist …?“ und Ablesen) |
| `zeitbalken(von; bis; anfang1; ende1; …)` | 1 bis 6 Zeiträume als nummerierte Balken |
| `staendepyramide(stufen; n)` | 3 bis 6 Stufen, 1 = oben (Spitze). Die Bedeutung legt die Frage fest, z. B. Mittelalter: 1 König, 2 Klerus, 3 Adel, 4 Bauern |

## Funktionen für Aufgabenvorlagen

Neben `ggT`, `kgV`, `min`, `max`, `rund` … gibt es (Werte mit `;` trennen, höchstens 24):

- `summe(…)` Summe, `mittel(…)` Mittelwert (z. B. Jahresmitteltemperatur: `rund(mittel(t1; …; t12); 1)`)
- `max(…)`, `min(…)` höchster bzw. tiefster Wert (Jahresamplitude: `max(…) − min(…)`)
- `maxstelle(…)`, `minstelle(…)` Stelle ab 1 des größten bzw. kleinsten Werts (wärmster Monat: 7 = Juli; bei Gleichstand die erste, darum eindeutige Werte wählen)
- `aridmonate(t1; …; t12; n1; …; n12)` Zahl der Monate mit Niederschlag < 2 · Temperatur

## Beispiele zum Kopieren

Die Felder heißen wie im Notiztyp „Brett & Blatt: Aufgabenvorlage“. Die Klimawerte sind **erfundene** Beispiele; echte Stationen brauchen eine gemeinfreie Quelle mit Messzeitraum.

### 1. Maßstab rechnen (Vorlage)

- Vorlage: `Auf einer Karte im Maßstab 1 : {n:gegliedert} ist die Strecke AB {cm} cm lang. Wie lang ist sie in Wirklichkeit?`
- Variablen: `n: 25000|50000|100000; cm: 2..9`
- Lösung: `n*cm/100000`
- Format: `groesse:km`
- Fehler: `zehnerpotenz = n*cm/10000`
- Bild: `massstab(n; cm)`

### 2. Klimadiagramm ablesen (Vorlage)

- Vorlage: `Wie viel Niederschlag fällt im ganzen Jahr ungefähr?`
- Variablen: `d: 0..20 schritt 5; n1 = 40+d; n2 = 35+d; n3 = 45+d; n4 = 55+d; n5 = 75+d; n6 = 85+d; n7 = 80+d; n8 = 75+d; n9 = 60+d; n10 = 55+d; n11 = 50+d; n12 = 45+d`
- Lösung: `summe(n1; n2; n3; n4; n5; n6; n7; n8; n9; n10; n11; n12)`
- Format: `groesse:mm~8%`
- Bild: `klimadiagramm(1; 2; 6; 10; 14; 17; 19; 18; 15; 10; 5; 2; n1; n2; n3; n4; n5; n6; n7; n8; n9; n10; n11; n12)`

### 3. Trockene Monate zählen (Vorlage)

- Vorlage: `Wie viele Monate sind trocken (arid)?`
- Variablen: `k: 0..3; n6 = 20+k*20`
- Lösung: `aridmonate(10; 11; 13; 15; 19; 24; 27; 27; 23; 19; 15; 12; 80; 70; 60; 50; 40; n6; 5; 10; 40; 70; 90; 100)`
- Bild: `klimadiagramm(10; 11; 13; 15; 19; 24; 27; 27; 23; 19; 15; 12; 80; 70; 60; 50; 40; n6; 5; 10; 40; 70; 90; 100)`

### 4. Feste Fragen mit Bild

- Frage „Was zeigt Nummer 4?“, Bild `<img src="figur-erdschalen.svg">`, richtig „Den äußeren Erdkern“.
- Frage „In welche Himmelsrichtung zeigt der Pfeil?“, Bild `<img src="figur-kompass-225.svg">`, richtig „Südwesten“.
- Frage „Bei welchem Breitengrad liegt der Punkt?“, Bild `<img src="figur-gradnetz-50-10.svg">`, richtig „50° Nord“.
- Frage „Welche Marke steht für die Gründung Roms (753 v. Chr.)?“, Bild `<img src="figur-zeitmarken-m1000-500-m753-m44-476.svg">`, richtig „1“.

## Grenzen

- Klimadiagramme sind linear (auch über 100 mm, anders als die verkürzte Darstellung nach Walter/Lieth). Werte lassen sich nur ungefähr ablesen: bei getippten Antworten eine Toleranz setzen (`~8%`, `~1`).
- Schemata sind vereinfacht und nicht maßstäblich (Erdschalen, Jahreszeiten, Vulkane).
- Der Alternativtext nennt bei Diagrammen die Zahlen, bei Schemata nur Lage und Form. Nicht nach etwas fragen, das allein aus der Farbe folgt.
- Zeitleisten sind linear: sehr ungleiche Abstände (Steinzeit neben Neuzeit) stapeln die Marken übereinander. Dann lieber zwei Leisten.
- Die Zeitleiste ist nur ein Bild. Ein Antwort-Werkzeug „Ereignis auf die Leiste ziehen“ gibt es damit nicht.
