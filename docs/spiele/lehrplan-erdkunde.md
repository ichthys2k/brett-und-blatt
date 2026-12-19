# Erdkunde-Lernpakete nach dem Bildungsplan Baden-Württemberg (Fach Geographie, Gymnasium und Sekundarstufe I, Klasse 5–11)

Stand: 19.12.2026, Themenplan zu Issue #2007 (zurückgestellt, nur Planung, noch kein Paket gebaut). Baut auf dem Lernen-Hub und den Regeln aus [Mathe-Lernpakete nach dem Bildungsplan BW](mathe-lehrplan-bw.md) auf; Lernarten siehe [Weitere Fächer, Abschnitt 3.8](lernen-weitere-faecher-recherche.md). Im Plan heißt das Fach **Geographie**; in den Paketen bleibt der Name „Erdkunde“ (Fachschlagwort `fach::erdkunde`).

## 1. Quelle und Stand

- **Gymnasium G9, Geographie, V3.0** („Überarbeitete Fassung vom 08. April 2026 (V3.0)“), abgerufen am 19.12.2026: `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_GYM_GEO(V3.0)`. Gelesen wurden die Gliederung und Kurzinhalte (die Seite war nur zu etwa 84 % lesbar, Kursstufe und Anhang fehlen).
- **Sek I Geographie (Gemeinsamer Bildungsplan):** von `…/LS/BP2016BW/ALLG/SEK1/GEO/IK/7-8-9` nur die Kapitelliste Klassen 7/8/9 (Teilsysteme Erdoberfläche, Wetter und Klima, Gesellschaft, Wirtschaft, Natur- und Kulturräume), ohne Fassungsangabe. Eine V3.0-Seite für Sek I ließ sich nicht abrufen (Fehler). Klasse 5/6 und 10 und die Niveaus G/M/E sind **nicht gegen die Quelle geprüft**.
- **Gültigkeit:** Für Physik und Mathe nennt die Seite „Inkrafttreten“ (`https://www.bildungsplaene-bw.de/32504784`) den 1.8.2026, erstmals für Klassen 5, 6, 7 im Schuljahr 2026/27. Für Geographie nicht eigens gelesen; Annahme: ebenso, aufsteigend. **Nicht gegen die Quelle geprüft.**
- Die Aufteilung der Doppelklassen (5/6, 7/8, 9/10) auf einzelne Klassen ist nicht amtlich und nur ein Vorschlag. Texte in eigenen Worten, keine Verlagsinhalte, keine Seitenzahlen. Die Themenzuordnung unten verbindet die Plan-Überschriften mit allgemeinem Wissen; Einzelinhalte (z. B. welche Länder) legt der Plan teils offen und sind zu prüfen.

## 2. Regeln für die Pakete

Wie bei Mathe (Abschnitt 3 dort), mit diesen Änderungen:

- **Ablage:** `content/erdkunde/<stufe>/<nn>-<thema>/` mit `<stufe>` = `gym5` … `gym11` und `sek5` … `sek10` (Paketname `erdkunde/gym5/01-orientierung`). Kartenbasierte Aufgaben fehlen als Lernart (Lücke, siehe Abschnitt 5).
- **Schlagwörter:** `fach::erdkunde`, `klasse::<n>`; Gymnasium `niveau::e`, Sek I `niveau::g` und/oder `niveau::m`.
- **Stapel:** `Brett & Blatt::Erdkunde::<Thema>`. **guid:** `bub:erdkunde:<stufe>-<nn>:<art>-<kennung>`.
- **Lernarten:** `choice` (Quizfrage, auch mit Bildfeld), `pair` (Land und Hauptstadt, Fluss und Mündung), `estimate` (Einwohner, Fläche, Höhen), `term` (Fachbegriffe), `cloze` (Lücken in Erklärungen), `profile` (Steckbrief Land oder Klimazone), `event` (selten, z. B. Entdeckungen) und `task` (erzeugte Aufgaben, etwa Maßstab oder Gradnetz).
- Daten aus Wikidata (CC0), Natural Earth (gemeinfrei), Commons-Bilder je Datei prüfen. Zahlen nennen immer das Jahr der Quelle.

## 3. Bestand

| Datei | Inhalt | Nutzen für den Plan |
|---|---|---|
| `content/kompendium/orte.txt` | rund 600 Fragen zu Orten, teils Bildfragen mit Commons-Fotos | nach Raum (Deutschland, Europa, Welt) einsortieren, Schlagwörter ergänzen |
| `content/klassenspiele/schaetzen.txt` | Schätzfragen (`estimate`) | Zahlen zu Ländern, Städten, Höhen herausfiltern |
| Quartett Weltraum | nicht Erdkunde im engeren Sinn | nur Randbezug (Erde im Sonnensystem) |

## 4. Themenplan Gymnasium G9 (Niveau E)

Kapitel nach den Überschriften des Plans V3.0.

| Paket | Thema | Stoff (kurz) | Lernarten | Bestand |
|---|---|---|---|---|
| `erdkunde/gym5/01-orientierung` | Teilsystem Erdoberfläche: Grundlagen der Orientierung | Himmelsrichtungen, Karte, Maßstab, Legende, Gradnetz, Atlas | choice, task, term, cloze | wenig |
| `erdkunde/gym5/02-naturraeume-deutschland-europa` | Gestaltung der Erdoberfläche in Deutschland und Europa | Gebirge, Tiefland, Küsten, Flüsse, Eiszeit, Vulkane (Überblick) | choice, pair, estimate, term | Orte teilweise |
| `erdkunde/gym5/03-wetter-klima-grundlagen` | Grundlagen von Wetter und Klima | Wetterelemente, Wetterkarte, Klimadiagramm lesen, Jahreszeiten | choice, term, cloze, task | wenig |
| `erdkunde/gym6/01-klimazonen-europas` | Klimazonen Europas | Meeres-, Übergangs-, Kontinental-, Mittelmeer-, Polarklima, Beispiele | choice, pair, profile | wenig |
| `erdkunde/gym6/02-lebensraum-stadt` | Teilsystem Gesellschaft: Lebensraum Stadt | Stadtfunktionen, Stadtteile, Verkehr, Stadtplanung | choice, term, pair | wenig |
| `erdkunde/gym6/03-wirtschaft-und-naturraum` | Wechselwirkung von Wirtschaft und Naturraum | Landwirtschaft, Industrie, Tourismus, Eingriffe in die Natur | choice, term, cloze | wenig |
| `erdkunde/gym6/04-raeume-deutschland-europa` | Analyse ausgewählter Räume in Deutschland und Europa | Bundesländer und Hauptstädte, Europäische Länder, wichtige Landschaften | pair, choice, estimate, profile | Orte, Schätzfragen |
| `erdkunde/gym7/01-exogene-prozesse` | Grundlegende exogene Prozesse | Verwitterung, Erosion, Ablagerung, Wasser, Wind, Eis | choice, term, cloze | wenig |
| `erdkunde/gym7/02-klimazonen-der-erde` | Globale Wetter- und Klimaphänomene, Klimazonen der Erde | Zirkulation, Monsun, Passate, Klima- und Vegetationszonen, Klimadiagramme | choice, pair, profile, task | wenig |
| `erdkunde/gym8/01-klimawandel` | Phänomene des Klimawandels | Treibhauseffekt, Folgen, Anpassung und Klimaschutz (Grundlagen) | choice, term, estimate, cloze | wenig |
| `erdkunde/gym8/02-verstaedterung-disparitaeten` | Globale Verstädterung und Disparitäten | Megastädte, Landflucht, Entwicklungsindikatoren, Arm und Reich | choice, estimate, term, pair | Schätzfragen teilweise |
| `erdkunde/gym8/03-wirtschaft-raumwirksam` | Raumwirksamkeit wirtschaftlichen Handelns | Rohstoffe, Handel, Globalisierung, Standortfaktoren | choice, term, cloze | wenig |
| `erdkunde/gym8/04-geozonen-raeume` | Ausgewählte Räume in unterschiedlichen Geozonen | z. B. tropischer Regenwald, Savanne, Wüste, Gebirge, Polarregion (Auswahl offen) | profile, choice, pair, estimate | Orte teilweise |
| `erdkunde/gym9/01-digitale-orientierung` | Digitale Orientierung | GPS, Webkarten, Geoinformation, Koordinaten | choice, task, term | keiner |
| `erdkunde/gym9/02-endogene-exogene-prozesse` | Endogene und exogene Prozesse | Plattentektonik, Vulkane, Erdbeben, Gebirgsbildung, Verwitterung | choice, term, cloze, estimate | wenig |
| `erdkunde/gym10/01-zukunftsfaehige-raeume` | Zukunftsfähige Gestaltung von Räumen | Nachhaltigkeit, Stadt- und Regionalplanung, Ressourcen | choice, term, cloze | wenig |
| `erdkunde/gym10/02-meeresraeume` | Analyse ausgewählter Meeresräume | Ozeane, Strömungen, Küsten, Nutzung und Gefährdung (Auswahl offen) | choice, profile, estimate | wenig |
| `erdkunde/gym11/01-ressourcen-weltwirtschaft` | Ressourcenmanagement, Weltwirtschaftsregionen (Klasse 11, optional) | Rohstoffe, Energie, Weltwirtschaftsregionen | choice, term, estimate | keiner |

Das Wissen zu Ländern, Hauptstädten, Flüssen und Gebirgen (klassisch „Topographie“) taucht im Plan nicht als eigene Überschrift auf, wird aber über die Räume (`gym6/04`, `gym8/04`) abgefragt. Ein eigenes, klassenübergreifendes Paket „Topographie Deutschland, Europa, Welt“ ist sinnvoll und beruht auf Wikidata (Hauptstädte, Einwohner, Flächen, CC0).

## 5. Themenplan Sekundarstufe I (Niveau G und M)

Nach den Teilsystemen des Sek-I-Plans (3.2.1 bis 3.2.5 für Klassen 7/8/9). **Nicht gegen die Quelle geprüft:** Klasse 5/6 (liegt dort vermutlich im Verbund), Klasse 10, Aufteilung G/M/E und genaue Inhalte. Arbeitshypothese: gleiche Themen wie am Gymnasium, aber mit anschaulicheren Fragen und weniger Fachbegriffen auf `niveau::g`.

| Paket | Thema | Teilsystem | Lernarten | Bestand |
|---|---|---|---|---|
| `erdkunde/sek7/01-erdoberflaeche` | Erdoberfläche: Karte, Orientierung, Landschaftsformen | 3.2.1 | choice, pair, term, task | Orte teilweise |
| `erdkunde/sek7/02-wetter-klima` | Wetter und Klima, Klimazonen | 3.2.2 | choice, pair, profile, task | wenig |
| `erdkunde/sek8/01-gesellschaft` | Gesellschaft: Städte, Bevölkerung, Unterschiede zwischen Räumen | 3.2.3 | choice, estimate, term | Schätzfragen teilweise |
| `erdkunde/sek8/02-wirtschaft` | Wirtschaft und Raum | 3.2.4 | choice, term, cloze | wenig |
| `erdkunde/sek9/01-natur-kulturraeume` | Ausgewählte Natur- und Kulturräume | 3.2.5 | profile, choice, pair | Orte teilweise |
| `erdkunde/sek9/02-erdbeben-vulkane` | Prozesse der Erde (Plattentektonik, Vulkane, Erdbeben), falls im Plan | nicht geprüft | choice, term, cloze | wenig |
| `erdkunde/sek10/…` | Plan für Klasse 10 fehlt | nicht geprüft | – | – |

## 6. Lücken und Ausbau

- **Kartenlernart** (Land, Stadt oder Fluss auf der Karte antippen, Hauptstadt zuordnen): fehlt, siehe Abschnitt 3.8 der Recherche (Natural Earth, `world-atlas`, `d3-geo`). Bis dahin nur `pair` und `choice`, Bildfragen mit Commons.
- **Klimadiagramm lesen** und **Maßstab/Gradnetz** als erzeugte Aufgaben (`task`) mit Bild, nach dem Vorbild der Mathe-Figuren; Figuren dürfen nie als eigenes SVG in Felder gelegt werden.
- Reihenfolge: (1) Bestand `orte.txt` und Schätzfragen mit Fach-, Klassen- und Niveau-Schlagwörtern versehen, (2) Topographiepakete aus Wikidata, (3) Themenpakete `gym5`–`gym8`, (4) Sek-I-Varianten, (5) Karten- und Diagramm-Lernart.

## Offene Fachfragen

- Gilt V3.0 Geographie vom 8.4.2026 auch für Sek I, und gilt für Geographie dieselbe Inkraftsetzung (1.8.2026, ab Klasse 5/6/7)?
- Liegen Klasse 5/6 der Sek I im Fächerverbund (z. B. Geographie, Wirtschaft, Geschichte)? Wenn ja, welche Erdkundethemen und welches Niveau gehören dorthin?
- Aufteilung der Doppelklassen 5/6, 7/8, 9/10 auf einzelne Klassen: Vorschlag oben ist nicht amtlich.
- Welche konkreten Räume, Länder und Meeresräume sind verbindlich (der Plan nennt ausgewählte Räume, die Schule wählt)? Daher Topographie als eigenes, unabhängiges Paket planen.
- Sek I Klasse 10 und Niveaus G/M/E: Themen und Abgrenzung nicht geprüft.
- Wie wird mit zeitabhängigen Zahlen (Einwohner, Klimadaten) umgegangen: Jahr in der Erklärung nennen, Aktualisierungsrhythmus?
- Darf Wikidata/Natural Earth als Quelle systematisch genutzt werden (Eintrag in `THIRD_PARTY.md`)? Soll die Kartenlernart als eigenes Vorhaben angelegt werden?
- Name des Fachs in der Oberfläche: „Erdkunde“ (gewohnt) oder „Geographie“ (Planname)?
