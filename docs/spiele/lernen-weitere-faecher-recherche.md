# Lernen: weitere Fächer – Recherche (#1733)

Stand: 18.12.2026. Recherche zu Sprachen (Englisch, Französisch, Latein), Deutsch, Chemie, Biologie, Geschichte, Erdkunde, Musik; Physik und Informatik nur kurz (Physik ist eigenes Vorhaben #1862/#1863, Informatik läuft in einem anderen Thread).

**Wie belastbar ist das?** Der Repo-Teil (vorhandene Inhalte und Lernarten) ist am Code geprüft. Die Bildungsplan-Themen und die Lizenzangaben stammen aus allgemeinem Wissen und **wurden in dieser Recherche nicht im Netz gegengeprüft**; sie sind als „zu prüfen“ markiert, wo sie vor einer Übernahme noch gegen die Quelle abgeglichen werden müssen (Bildungsplan 2016 BW: bildungsplaene-bw.de; Lizenztexte auf den genannten Seiten). Bei Bildern, Tönen und Datensätzen gilt immer die Lizenz der **einzelnen Datei bzw. des Datensatzes**.

## 1. Empfehlung

**Reihenfolge:**

1. **Geschichte** – der Stoff passt schon heute zu den vorhandenen Lernarten (Ereignis mit Jahr → Zeitstrahl/Zeitband, Auswahlfrage, Lückentext), und es gibt einen Grundstock (`content/kompendium/geschichte.txt`, 250 Fragen). Es fehlt nur Stoff nach Klassenstufe und Epoche, keine neue Technik. Geringstes Risiko, schnellster Gewinn.
2. **Erdkunde** – ebenfalls mit vorhandenen Lernarten startbar (`orte.txt` 595 Fragen, Schätzfragen für Zahlen), und mit **Natural Earth** (gemeinfrei) gibt es eine saubere Kartenbasis. Der große Mehrwert ist eine neue Lernart „Ort auf der Karte antippen“; sie ist ein eigenes, mittelgroßes Vorhaben.
3. **Englisch** – größte Nachfrage in Klasse 5–10 und die beste freie Datenlage (Tatoeba, Wiktionary). Vorhanden ist nur ein 30-Wörter-Paket. Lücken: Tippen statt Auswählen, Beispielsätze mit Lücke, unregelmäßige Verben, Aussprache (Ton).
4. **Biologie und Chemie** gemeinsam – Bildbeschriftung (Zelle, Organe, Blüte) und Periodensystem/Formeln brauchen dieselbe neue Lernart „Beschriften/Zuordnen auf einem Bild“. Quartett, Klostergarten und Quiz decken Grundwissen schon ab.
5. **Latein und Französisch** – Vokabeln und Formen laufen wie Englisch (Paar, Lücke, Tippen); Latein braucht zusätzlich Deklinations-/Konjugationstabellen. Freie Daten sind schwächer (Wiktionary ist gut, Lehrbuchvokabular ist nicht frei, muss selbst geschrieben werden).
6. **Deutsch** – Rechtschreibung/Grammatik lässt sich gut als Lückentext und Auswahl bauen, aber freie Wortlisten sind rar; der Stoff ist eigenes Schreiben. Mittlerer Nutzen, hoher Schreibaufwand.
7. **Musik** – hoher Reiz (Notenlesen, Intervalle, Rhythmus), aber nur mit neuer Technik (Notenbild, Klang): **VexFlow** oder **abcjs** machen das lizenzrechtlich sauber, die Lernart „Notenbild“ ist neu. Spät, weil es als einziges Fach ohne vorhandenen Stoff und mit neuem Darstellungsbaustein startet.

Physik: #1862/#1863. Informatik: eigener Thread (kurzer Hinweis unten).

**Querschnittsbefund:** Mit den vorhandenen Lernarten (Paar, Auswahlfrage, Lückentext, Schätzfrage, Ereignis, Begriff, Steckbrief, Umfrage, Aufgabenvorlage) lässt sich jedes Fach als Grundstock füllen. Vier **neue Lernarten bzw. Bausteine** würden die meisten Lücken schließen (siehe Abschnitt 5): **Tippantwort** für Text (für Mathe gibt es `checkTypedAnswer`, für Wörter nicht), **Bild-Hotspot** (Beschriften/Antippen, auch für Karten), **Notenbild**, **Wortform-Tabelle** (Latein/Französisch/Deutsch).

## 2. Vorhandener Bestand (am Repo geprüft)

- Lernarten in `packages/engine/src/anki/learnItems.ts`: `pair`, `choice`, `cloze`, `estimate`, `event`, `term`, `profile`, `poll`, `task` (Aufgabenvorlage, bisher Mathe; Feld `figure`, `tool`).
- Inhalte unter `content/`: `kompendium/` (Alltag 250, Geschichte 250, Kunst 277, Natur 360, Orte 595, Sport 250, dazu Star Trek/Star Wars je 400), `quartett/` (Bibel, Dinosaurier, Geometrie, Tiere, Weltraum, je 32), `paare/englisch.txt` (30 Paare), `paare/tiere.txt`, `klostergarten/pflanzen.txt` (15), `wortspiele/begriffe.txt` (94), `klassenspiele/` (Zeitstrahl, Schätzen, Mehrheit), `bibelquiz`, `mathe/` (große Struktur nach Klasse und Thema).
- Plan und Bausteine: `docs/spiele/lernen-hub.md` (Themen nach Fach/Klasse/Niveau über Schlagwörter `fach::`, `klasse::`, `niveau::`), `docs/spiele/mathe-lernen.md`, `docs/spiele/mathe-lehrplan-bw.md` (Vorbild für einen Themenplan je Fach).
- Es gibt **keine** Pakete für Französisch, Latein, Deutsch, Chemie, Musik; Biologie nur über Kompendium „Natur“ und Klostergarten.

## 3. Fächer im Einzelnen

### 3.1 Englisch

- **Themen (Gymnasium BW, Kl. 5–10, zu prüfen):** Wortschatz nach Themenfeldern (Familie, Schule, Freizeit, Essen, Reisen, Umwelt, Medien), Grammatik (simple/progressive/perfect, will-future, Konditionalsätze, Passiv, indirekte Rede, Relativsätze, Steigerung), unregelmäßige Verben, Redemittel.
- **Vorhanden:** `content/paare/englisch.txt` (30 Wörter), allgemeine Lernarten Paar/Lücke/Auswahl.
- **Lücken:** Umfang; getippte Antwort; Beispielsatz mit Lücke (Cloze aus Satzdaten); unregelmäßige Verben (Formen-Tabelle: infinitive – simple past – past participle); Aussprache.
- **Werkzeug/Quelle:** Tatoeba-Sätze (Deutsch–Englisch-Paare, Lücken automatisch erzeugbar), Wiktionary-Daten (Wortart, Formen, IPA, Beispiel), Aussprache-Dateien auf Commons. Lehrbuchwortschatz ist nicht frei, daher Themenwortschatz selbst schreiben.

### 3.2 Französisch

- **Themen (zu prüfen):** Begrüßung/Alltag, Artikel und Plural, Verben auf -er/-ir/-re, être/avoir/aller/faire, passé composé, imparfait, Verneinung, Fragen, Adjektivangleichung.
- **Vorhanden:** nichts.
- **Lücken:** alles; Konjugationstabellen als Lückentext; Genus (le/la) als Auswahl.
- **Werkzeug/Quelle:** Wiktionary (Formen, Genus), Tatoeba (Beispielsätze), Verbformen lassen sich auch regelbasiert selbst erzeugen (eigene Arbeit, keine Fremdlizenz).

### 3.3 Latein

- **Themen (zu prüfen):** a-/o-/konsonantische Deklination, Verben (Präsens, Imperfekt, Perfekt), AcI, Partizipien, Ablativus absolutus, Grundwortschatz, Fremdwörter, Antike Kultur (Rom).
- **Vorhanden:** nichts; Römer-Themen nur indirekt im Geschichts-Kompendium.
- **Lücken:** Formenbestimmung (Kasus/Numerus/Genus, Person/Tempus), Vokabeln mit Stammformen; Textarbeit.
- **Werkzeug/Quelle:** Wiktionary (Deklinations- und Konjugationstabellen als Daten), Wikisource (lateinische Originaltexte, gemeinfrei als Text; Ausgaben/Übersetzungen einzeln prüfen), Perseus-Texte (Lizenz je Werk, meist CC BY-SA 3.0, **unklar**, ob nach 4.0 übernehmbar).

### 3.4 Deutsch

- **Themen (zu prüfen):** Wortarten, Satzglieder, Zeiten, Fälle, Rechtschreibung (s/ss/ß, das/dass, Groß-/Kleinschreibung, Dehnung/Schärfung), Zeichensetzung, Textsorten, Stilmittel, Epik/Lyrik/Drama, Fachbegriffe.
- **Vorhanden:** `wortspiele/begriffe.txt` (Spielbegriffe, kein Schulstoff).
- **Lücken:** Regelstoff als Lückentext und Auswahl; Wortartenbestimmung im Satz (Klick auf Wörter); Stilmittel mit Beispielen.
- **Werkzeug/Quelle:** weitgehend eigener Text; Wiktionary für Wortarten/Flexion; gemeinfreie Gedichte/Texte (Wikisource, Projekt Gutenberg-DE, Rechtslage je Werk/Ausgabe prüfen) für Stilmittel-Beispiele. Rechtschreibwörterlisten (Hunspell/Duden) sind **nicht** ohne Weiteres frei übernehmbar.

### 3.5 Biologie

- **Themen (zu prüfen):** Kl. 5/6 Wirbeltiere/Pflanzen/Ökosystem Wald, Sinne, Ernährung; Kl. 7–8 Zelle, Fotosynthese, Atmung, Kreislauf, Verdauung; Kl. 9–10 Genetik, Evolution, Neurobiologie, Ökologie.
- **Vorhanden:** Kompendium „Natur“ (360), Quartett Tiere/Dinosaurier, `klostergarten/pflanzen.txt` (15), Paare Tiere.
- **Lücken:** Schul-Systematik nach Klassenstufe; Bildbeschriftung (Zelle, Blüte, Herz, Auge); Vorgangsfolgen (Reihenfolge, z. B. Zellteilung).
- **Werkzeug/Quelle:** Wikimedia Commons (Skizzen und Fotos, Lizenz je Datei; SVG-Schemata besonders brauchbar), Wikispecies/Wikidata (Taxonomie, CC0), GBIF-Datensätze (je Datensatz CC0 oder CC BY). Nicht verwenden: Bilder unter „NC“ (z. B. viele iNaturalist-Fotos).

### 3.6 Chemie

- **Themen (zu prüfen):** (Kl. 8–10) Stoffe und Eigenschaften, Teilchenmodell, Periodensystem, Atombau, Bindungen, Reaktionsgleichungen, Säuren/Basen, Redox, organische Chemie (Alkane/Alkohole).
- **Vorhanden:** nichts.
- **Lücken:** Periodensystem als Lernmittel (Symbol ↔ Name ↔ Ordnungszahl, Steckbrief: Lernart `profile` passt), Formeln (Reaktionsgleichungen ausgleichen, Lernart Aufgabenvorlage), Strukturformeln.
- **Werkzeug/Quelle:** Elementdaten aus Wikidata (CC0) oder PubChem (US-Behördendaten, im Kern gemeinfrei; Nutzungshinweise prüfen); Formeln/Moleküle zeichnen mit RDKit.js (BSD-3) oder SVG; Simulationen PhET (Lizenz zu prüfen, siehe Tabelle).

### 3.7 Geschichte

- **Themen (zu prüfen):** Kl. 5/6 Ur- und Frühgeschichte, Ägypten, Griechenland, Rom, Mittelalter; Kl. 7/8 Neuzeit, Reformation, Absolutismus, Aufklärung, Französische Revolution, Industrialisierung, Nationalstaat; Kl. 9/10 Erster Weltkrieg, Weimar, NS, geteiltes Deutschland, Wiedervereinigung, EU.
- **Vorhanden:** `kompendium/geschichte.txt` (250 Quizfragen), Zeitstrahl in `klassenspiele/zeitstrahl.txt`, Lernart `event` (Jahr/Rang) trägt Zeitstrahl und Zeitband.
- **Lücken:** Zuordnung nach Klasse und Epoche über Schlagwörter; Ereignisse mit Jahr als eigene Pakete je Epoche; Quellen-/Bildarbeit; Karten (Reiche, Grenzen).
- **Werkzeug/Quelle:** Wikipedia/Wikidata (Daten, CC BY-SA bzw. CC0), Commons (Bilder, gemeinfrei bei älteren Werken), Historische Karten (Commons, je Karte prüfen).

### 3.8 Erdkunde

- **Themen (zu prüfen):** Orientierung (Karte, Maßstab, Gradnetz), Deutschland (Bundesländer, Hauptstädte, Flüsse, Gebirge), Europa, Kontinente, Klima- und Vegetationszonen, Plattentektonik, Landwirtschaft, Bevölkerung, Entwicklungsländer, Globalisierung.
- **Vorhanden:** Kompendium „Orte“ (595, davon Bildfragen mit Commons-Fotos), Schätzfragen, Quartett Weltraum.
- **Lücken:** Karten-Lernart (Land/Stadt/Fluss antippen, Hauptstadt zuordnen), Diagramme (Klimadiagramm lesen), Gradnetz-Aufgaben.
- **Werkzeug/Quelle:** Natural Earth (gemeinfrei), `world-atlas` bzw. TopoJSON auf Natural-Earth-Basis, `d3-geo` zum Zeichnen; Wikidata für Hauptstädte/Einwohner/Flächen (CC0); GeoNames (CC BY 4.0). **OpenStreetMap** nur mit Vorsicht (ODbL, siehe Tabelle).

### 3.9 Musik

- **Themen (zu prüfen):** Notenschlüssel, Notennamen, Notenwerte, Pausen, Taktarten, Tonleitern (Dur/Moll), Intervalle, Dreiklänge, Instrumentenkunde, Musikgeschichte (Epochen), Gehörbildung.
- **Vorhanden:** Kompendium „Kunst“ (enthält ggf. Musikfragen, nicht ausgewertet); das Spiel „Plattenjahr“ ist ein Sonderfall (Spotify) und kein Lernstoff.
- **Lücken:** alles, was ein Notenbild oder Klang braucht; Instrumentenkunde (Bild/Ton-Zuordnung).
- **Werkzeug/Quelle:** **VexFlow** (Notensatz) oder **abcjs** (ABC-Notation, mit Wiedergabe), **OpenSheetMusicDisplay** für MusicXML, Web Audio (eigene Klänge erzeugen, keine Fremdsamples nötig); Klangquellen auf Commons je Datei prüfen; gemeinfreie Noten (IMSLP, Lizenz je Werk/Ausgabe, **zu prüfen**).

### 3.10 Physik (kurz)

Eigenes Vorhaben #1862/#1863 (in diesem Dokument nicht vertieft). Für PhET-Simulationen und Formelbilder gilt die Lizenzprüfung unten.

### 3.11 Informatik (kurz)

Läuft in einem anderen Thread. Für diese Recherche nur vermerkt: Blockly (Apache-2.0) und Pyodide (MPL-2.0) sind lizenzrechtlich unproblematisch zu prüfen, siehe Tabelle; die Bildungsplan-Zuordnung (Informatik in BW meist ab Klasse 7 bzw. als Fach Informatik/Mathematik-Verbund) nicht geklärt.

## 4. Lizenzprüfung

Legende: **Kompatibel** gilt in zwei Richtungen: Code muss mit AGPL-3.0 zusammenpassen, Inhalte mit CC BY-SA 4.0 (Fremdinhalte unter BY, CC0, Public Domain oder BY-SA 4.0 dürfen aufgenommen werden). Spalte „Prüfstand“ sagt, ob die Lizenzangabe aus der Erinnerung stammt und vor Übernahme gegen die Seite geprüft werden muss (in dieser Recherche **nicht** im Netz abgerufen).

| Name | Lizenz (nach bisherigem Kenntnisstand) | Kompatibel | Hinweis | Quelle |
|---|---|---|---|---|
| Wikipedia-Text | CC BY-SA 4.0 (ältere Texte teils 3.0) | ja (4.0), 3.0 unklar | Namensnennung, Share-Alike; im Repo schon für Quellenlinks genutzt | https://de.wikipedia.org/wiki/Wikipedia:Lizenzbestimmungen |
| Wikimedia Commons (Bilder/Ton) | je Datei: PD, CC0, CC BY, CC BY-SA, selten GFDL | ja, nur mit Filter | nie NC/ND; Vorgehen wie `scripts/kompendium/bild-uebernehmen.mjs`; steht schon in THIRD_PARTY.md | https://commons.wikimedia.org/wiki/Commons:Lizenzen |
| Wiktionary-Daten (de/en; Wiktextract/kaikki.org) | CC BY-SA 4.0 (und GFDL) | ja | Wortarten, Formen, IPA, Beispiele; Share-Alike passt zu den Inhalten | https://de.wiktionary.org/wiki/Wiktionary:Lizenz ; https://kaikki.org |
| Wikidata | CC0 | ja | Elementdaten, Hauptstädte, Taxonomie | https://www.wikidata.org/wiki/Wikidata:Licensing |
| Tatoeba-Sätze | CC BY 2.0 FR (Teil CC0) | ja | Urheber nennen; Audio je Datei unterschiedlich, **unklar** | https://tatoeba.org/de/terms_of_use |
| Natural Earth | Public Domain | ja | keine Bedingungen | https://www.naturalearthdata.com/about/terms-of-use/ |
| OpenStreetMap-Daten | ODbL 1.0 | **unklar / eher nein** | Share-Alike für Datenbanken, schwer mit CC BY-SA mischbar; erzeugte Kartenbilder („Produced Work“) möglich, aber Prüfung nötig. Öffentliche Kachel-Server dürfen nicht massiv genutzt werden | https://www.openstreetmap.org/copyright |
| GeoNames | CC BY 4.0 | ja | Namensnennung | https://www.geonames.org/export/ |
| GBIF-Datensätze | je Datensatz CC0 / CC BY / CC BY-NC | nur CC0 und CC BY | NC ausschließen | https://www.gbif.org/terms/data-user |
| iNaturalist-Fotos | je Foto, viele CC BY-NC | nur CC0/BY/BY-SA | NC ausschließen | https://www.inaturalist.org/pages/help#cc-licensing |
| PubChem | US-Regierungsdaten, im Kern gemeinfrei (Teilquellen können Beschränkungen haben) | wahrscheinlich ja, **unklar** je Datensatz | Elementdaten und Strukturen | https://pubchem.ncbi.nlm.nih.gov/docs/downloads |
| PhET-Simulationen | Simulationen CC BY 4.0, Quelltext meist GPL-3.0 bzw. MIT je Repository (zu prüfen) | **unklar** | CC BY ist nach BY-SA übernehmbar, GPL-3.0 passt mit AGPL-3.0; Einbindung als iframe/Link statt Kopie ist einfacher | https://phet.colorado.edu/en/licensing |
| VexFlow | MIT (frühere Versionen MIT oder GPL, zu prüfen) | ja | Notensatz im Browser | https://github.com/0xfe/vexflow |
| abcjs | MIT | ja | ABC-Notation und Wiedergabe | https://github.com/paulrosen/abcjs |
| OpenSheetMusicDisplay | BSD-3-Clause | ja | MusicXML anzeigen | https://github.com/opensheetmusicdisplay/opensheetmusicdisplay |
| RDKit.js (@rdkit/rdkit) | BSD-3-Clause | ja | Moleküle zeichnen; WASM etwa mehrere MB, nur nachgeladen | https://github.com/rdkit/rdkit-js |
| Blockly | Apache-2.0 | ja (mit AGPL-3.0 vereinbar) | Blöcke für Informatik | https://github.com/google/blockly |
| Pyodide | MPL-2.0 | ja | großer Download (mehrere MB) | https://github.com/pyodide/pyodide |
| d3-geo / world-atlas (TopoJSON) | ISC; Daten auf Natural-Earth-Basis | ja | Karten zeichnen ohne Kartendienst | https://github.com/d3/d3-geo ; https://github.com/topojson/world-atlas |
| Hunspell-Wörterbücher (de_DE u. a.) | je Wörterbuch (GPL/LGPL/MPL, uneinheitlich) | **unklar** | nur nach Einzelprüfung als Wortliste | https://github.com/LibreOffice/dictionaries |
| Perseus Digital Library (Latein) | meist CC BY-SA 3.0 | **unklar** | 3.0 ist nicht ohne Weiteres nach 4.0 überführbar | https://www.perseus.tufts.edu/hopper/ |
| Duden, Lehrbuch-Vokabellisten, Oxford 3000 | urheberrechtlich geschützt | **nein** | nicht übernehmen; eigene Listen schreiben | – |

## 5. Vorschlag für Folge-Issues

Alle als `status: Idee` anlegen, Freigabe nur durch Cornelius.

1. **Geschichte: Pakete nach Klasse und Epoche** (Ereignis mit Jahr, Quiz, Lückentext; Themenplan wie `mathe-lehrplan-bw.md`; Schlagwörter `fach::geschichte`, `klasse::`). Kein neuer Code.
2. **Erdkunde: Pakete und Karten-Lernart „Ort antippen“** (Natural Earth über `world-atlas`/d3-geo; Aufteilung in Pakete zuerst, Lernart danach als eigenes Vorhaben).
3. **Englisch: Wortschatz- und Satzpakete** (Themenwortschatz selbst, Beispielsätze aus Tatoeba mit Lücke, unregelmäßige Verben) und **Lernart „Tippantwort“** für Wörter (Normalisierung, Tippfehler-Toleranz).
4. **Bild-Hotspot-Lernart (Beschriften/Antippen)**, gemeinsam für Biologie (Zelle, Organe), Chemie (Periodensystem), Erdkunde und Geschichte (Karten); Konzept zuerst.
5. **Biologie: Pakete nach Klasse** (Natur-Kompendium schlagwortieren, Bildfragen mit Commons-Schemata ergänzen).
6. **Chemie: Periodensystem als Steckbrief-Paket und Formeln** (Daten aus Wikidata, Aufgabenvorlagen für Gleichungen; Moleküldarstellung mit RDKit.js prüfen).
7. **Latein und Französisch: Vokabel- und Formenpakete** (inklusive Lernart „Wortform-Tabelle“ für Deklination/Konjugation; Daten aus Wiktionary).
8. **Deutsch: Regelstoff als Lückentext und Wortartenbestimmung** (Eigenleistung, Bildungsplan-Abgleich).
9. **Musik: Konzept Notenbild** (VexFlow oder abcjs prüfen, Lernart „Notenbild“, Ton über Web Audio, Intervalle, Rhythmus).
10. **Lizenz- und Quellenpflege:** `THIRD_PARTY.md` für jede übernommene Quelle ergänzen (Wiktionary, Tatoeba, Natural Earth u. a.), Lizenzspalten oben vor jeder Übernahme gegen die Originalseite prüfen.
11. **Bildungsplan-Abgleich je Fach** (je Fach ein Themenplan wie `mathe-lehrplan-bw.md`, Quelle bildungsplaene-bw.de; Voraussetzung für Issues 1 bis 9).
