# Erdkunde-Lernpakete nach dem Bildungsplan Baden-Württemberg (Fach Geographie, Gymnasium und Sekundarstufe I, Klasse 5–10)

Stand: 21.12.2026, Themenplan zu Issue #2007. Gebaut und fachlich gegengelesen: alle 37 Pakete dieses Plans (22.12.2026). Baut auf dem Lernen-Hub und den Regeln aus [Mathe-Lernpakete nach dem Bildungsplan BW](mathe-lehrplan-bw.md) auf; Lernarten siehe [Weitere Fächer, Abschnitt 3.8](lernen-weitere-faecher-recherche.md). Im Plan heißt das Fach **Geographie**; in den Paketen bleibt der Name „Erdkunde“ (`fach::erdkunde`). Diese Fassung ersetzt die vom 19.12.2026 (getrennte Reihen `gym<n>`/`sek<n>`, Sek I ungeprüft).

## 1. Quelle und Stand

- **Gymnasium G9, Geographie, V3.0** („Überarbeitete Fassung vom 08. April 2026“), abgerufen am 21.12.2026: `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_GYM_GEO(V3.0)`. Kapitel 3.1 (Klassen 5/6), 3.2 (7/8) und 3.3 (9/10) vollständig gelesen.
- **Sek I, Geographie, Gemeinsamer Bildungsplan 2016**, abgerufen am 21.12.2026: Übersicht `https://www.bildungsplaene-bw.de/,Lde/BP2016BW_ALLG_SEK1_GEO`, Unterseiten `…_IK_5-6_…`, `…_IK_7-8-9_…`, `…_IK_10_…` (alle 18, Spalten G, M, E vollständig gelesen). Die Seiten nennen keine Fassung; die Adresse `DE_BW_…_SEK1_GEO(V3.0)` gibt es nicht (404), und die Seite „Inkrafttreten“ führt für Sek I Geographie keine neuere Fassung auf. Es gilt also die Fassung von 2016.
- **Gültigkeit Gymnasium** (Seite „Inkrafttreten“, `https://www.bildungsplaene-bw.de/32504784`): V3.0 gilt seit 1.8.2026, erstmals für alle, die 2026/27 in Klasse 5, 6 oder 7 eintreten. Wer vorher in Klasse 7 eingetreten ist, hat noch die Fassung vom 22.02.2023 (V2). Diese V2 wurde **nicht** verglichen; die Pakete folgen V3.0.
- **Nicht gelesen:** Klasse 11, Kursstufe 12/13 (außerhalb des Auftrags), Beispielcurricula, die alte Gymnasialfassung V2.
- **Unterschiede der Schularten:** Endogene Prozesse (Schalenbau, Plattentektonik, Gesteinskreislauf) stehen in der Sek I in 7/8/9, am Gymnasium in 9/10. „Zukunftsgestaltung“ (3.2.5.2, Demokratiebildung) hat nur das Gymnasium. In der Sek I sind Talbildung, Boden (3.1.1.2) und Gesteinskreislauf (3.2.1.1) **nur in Spalte E** ausgewiesen (G und M leer).
- Die Aufteilung der Doppelklassen (5/6, 7/8/9) auf einzelne Klassen ist **eigene Aufteilung, nicht amtlich**. Texte in eigenen Worten. Die Spalte „Stoff“ ergänzt die Fachbegriffe des Plans um Beispiele aus allgemeinem Wissen (z. B. Flussnamen, Stockwerkbau, Welthandelsgüter); diese sind nicht vorgeschrieben.

## 2. Regeln für die Pakete

- **Eine gemeinsame Reihe** für Gymnasium und Sek I: Ordner `content/erdkunde/kl<n>/<nn>-<thema>/` (klein, ohne Umlaute, Bindestriche), je Notiztyp eine Datei.
- **Schlagwörter** je Notiz: `fach::erdkunde`, `klasse::<n>` und `niveau::g`, `niveau::m`, `niveau::e` (mehrere möglich). Faustregel: Grundstoff `g m e`; Begriffe und Vertiefungen, die unten als „M E“ oder „E“ stehen, nur dort. Gymnasialstoff ist `niveau::e`.
- **Stapel:** `Brett & Blatt::Erdkunde::<Thema>`. **guid:** `bub:erdkunde:kl<n>-<nn>:<art>-<kennung>`.
- **Umfang:** je Paket etwa 40–80 Notizen.
- **Lernarten:** `choice`, `pair`, `cloze`, `term`, `profile`, `event` (selten), `estimate`, `task`, `hotspot`, getippte Antwort.
- **Daten:** Natural Earth (gemeinfrei), Wikidata (CC0), Commons je Datei prüfen; jede Quelle in `THIRD_PARTY.md`. Zeitabhängige Zahlen (Einwohner, Klimawerte) nennen Jahr bzw. Messzeitraum in der Erklärung. Keine eigenen SVG in Feldern, nur `figur:…`.
- Wo der Plan „ein Beispiel“ verlangt (Raum, Welthandelsgut, Naturereignis), bietet das Paket mehrere, per Schlagwort `thema::` filterbar, weil die Schule wählt.

## 3. Bestand

| Datei | Inhalt | Nutzen |
|---|---|---|
| `content/kompendium/orte.txt` | 595 Quizfragen „Länder & Orte“, alle `fach::erdkunde`, Klassen 3–7, Unterthemen `thema::orte::…` (Europa, Deutschland, Hauptstädte, Flaggen, Kontinente, Flüsse, Gebirge, Klimazonen, Gradnetz u. a.), ohne Bilder und ohne `niveau::` | Grundstock für kl5/03–05, kl6/01–02, kl7/07; `niveau::` nachtragen, guid behalten |
| `content/kompendium/natur.txt` | wenige Fragen mit `fach::erdkunde` (6) | einzeln zu kl9 und Wetter zuordnen |
| `content/klassenspiele/schaetzen.txt` | Schätzfragen (Allgemein, Bibel, Mathe), kein eigener Erdkunde-Stapel | einzelne Zahlen nutzbar |
| `content/mathe/` | Maßstab als Mathe-Stoff (Vorlagen) | Vorbild für die Maßstab-Vorlagen |

Ein Ordner `content/erdkunde/` existiert noch nicht. Eine Kartenfigur oder Kartenlernart gibt es noch nicht.

## 4. Themenplan (eigene Aufteilung der Klassen, nicht amtlich)

„Kapitel“ = Gym V3.0 / Sek I. „alle“ = `g m e`.

### Klasse 5 (8 Pakete)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl5/01-erde-sonne-mond` | Erde im All, Tag und Nacht | 3.1.1.1 (1) / 3.1.1.1 (1) | Sonne, Erde, Mond, Erdrotation, Erdachse, Umlaufbahn/Revolution, Tag und Nacht, Mondumlauf, Jahreslänge, Schaltjahr | alle; „Erdrevolution“ E | choice, term, cloze, hotspot | Schema Erde–Sonne–Mond, Tag-Nacht-Seite |
| `kl5/02-karten-orientierung` | Karte, Kompass, digitale Hilfen | 3.1.1.1 (4) / 3.1.1.1 (4) | Himmelsrichtungen (8), Kompass, Legende, Kartenzeichen, Maßstab (Strecke berechnen), Höhenlinien, digitale Karte, Navigation; GPS | alle; GPS E | choice, term, task, hotspot | Kompassrose, Maßstab-Vorlage, Höhenlinienbild, Kartenausschnitt |
| `kl5/03-kontinente-gradnetz` | Kontinente, Ozeane, Gradnetz | 3.1.1.1 (2) / 3.1.1.1 (2) | Kontinente und Ozeane (Lage, Größe, Form), Äquator, Nord-/Südhalbkugel, Pole, Globus, Breitenkreis, Längenhalbkreis, Nullmeridian | Lage alle; Größe, „Meridian“ M E; Form E | choice, pair, hotspot, task, estimate | Weltkarte, Gradnetz-Figur |
| `kl5/04-deutschland-politisch` | Deutschland: Länder und Hauptstädte | 3.1.1.1 (3) / 3.1.1.1 (3) | 16 Bundesländer, Landeshauptstädte, Berlin als Bundeshauptstadt, Nachbarstaaten, große Städte, Einwohner und Fläche im Vergleich | alle | hotspot, pair, choice, estimate, getippt | Karte Deutschland mit Bundesländern |
| `kl5/05-deutschland-naturraum` | Naturräume, Flüsse, Gebirge Deutschlands | 3.1.5.1 (1) / 3.1.5.1 (1) | Küste, Tiefland, Mittelgebirge, Alpenvorland, Hochgebirge; Rhein, Donau, Elbe, Weser, Neckar, Main; Bodensee; Nord- und Ostsee, Inseln, Halbinsel | alle; „Halbinsel“ M E | hotspot, pair, choice, getippt | physische Karte Deutschland (Flüsse, Gebirge) |
| `kl5/06-bw-kueste-alpen` | Landschaften: Baden-Württemberg, Küste, Alpen | 3.1.1.2 (1), 3.1.5.1 (2) / gleich | Oberrheingraben (Grabenbruch), Schwarzwald (Grundgebirge, Deckgebirge), Schwäbische Alb (Karsthöhle, Doline, Tropfstein, Trockental), Alpenvorland (Gletscher, Zungenbeckensee, Moräne), Watt, Flach- und Steilküste, Mittel- und Hochgebirge, Vulkan; Nutzung (Weinbau, Tourismus, Küstenschutz) und Nachhaltigkeit | alle; Zeugenberg M E; Gestein, Schichtstufe E | term, choice, pair, profile, hotspot | Profilschnitte Grabenbruch/Schichtstufe/Karst/Küste/Gletscher, Karte BW |
| `kl5/07-taeler-boden-naturereignisse` | Täler, Boden, Naturgefahren | 3.1.1.2 (2–4) / 3.1.1.2 (2–4) | Talbildung (Fluss, Abtragung, Kerbtal/Trogtal), Boden (Humus, Bodenlebewesen, Ausgangsgestein, Schichten), Sturm, Hochwasser, Sturmflut, Lawine, Erdbeben, Vulkanausbruch, Bedrohung und Schutz; Naturereignis und Naturkatastrophe | Ereignisse alle; Talbildung, Boden E | term, choice, cloze, hotspot | Bodenprofil, Talformen |
| `kl5/08-wetter` | Wetter beobachten, Wetter und Klima | 3.1.2.1 / 3.1.2.1 | Temperatur, Wind, Niederschlag, Bewölkung; Thermometer, Regenmesser, Windfahne; Tagesmittel berechnen; Wetter gegen Klima; Klimadiagramm lesen; maritimes und kontinentales Klima; Steigungsregen | alle; zwei Versuche M E; Steigungsregen E | choice, term, task, hotspot | Klimadiagramm, Messgeräte, Steigungsregen-Schema |

### Klasse 6 (7 Pakete)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl6/01-europa-staaten` | Europas Staaten und Hauptstädte, EU | 3.1.1.1 (3) / gleich | ausgewählte Staaten mit Hauptstadt und Lage, Europäische Union (Mitglieder, Euro, Symbole), Grenzen Europas | alle (kleine Staaten E) | hotspot, pair, choice, getippt, profile | politische Europakarte |
| `kl6/02-europa-naturraum` | Europas Großräume und Naturraum | 3.1.5.1, 3.1.1.2 (1) / 3.1.5.1 (1) | Gebirge (Alpen, Pyrenäen, Karpaten, Skanden, Ural), Flüsse (Donau, Wolga, Rhein, Seine, Po), Meere, Halbinseln, Inseln; Fjord, Vulkan; Nord-, Süd-, West-, Osteuropa | alle; weiterer europäischer Raum E | hotspot, pair, profile, estimate | physische Europakarte, Fjordschnitt |
| `kl6/03-klimazonen-europas` | Klimazonen Europas | 3.1.2.2 (1) / 3.1.2.2 (1) | vereinfachte Klimakarte: subpolar/polar, kühlgemäßigt maritim, Übergang, kontinental, mediterran, Hochgebirge; Temperatur, Niederschlag, Vegetation; arid, humid, Golfstrom | alle; arid/humid, Golfstrom E | choice, pair, profile, hotspot | Klimadiagramme, Klimakarte |
| `kl6/04-klima-nutzung-europa` | Klima, Vegetation, Land- und Forstwirtschaft | 3.1.2.2 (2) / 3.1.2.2 (2) | Nord: Tundra, borealer Nadelwald, Forstwirtschaft; Süd: Hartlaubvegetation, Regen- und Bewässerungsfeldbau; Mitte: Laub- und Mischwald; Höhenstufen, Almwirtschaft | Nord und Süd alle; Mitteleuropa, Höhenstufen, Almwirtschaft E | choice, pair, cloze, term, hotspot | Höhenstufen-Schema, Klimadiagramm |
| `kl6/05-stadt-land` | Lebensraum Stadt und Dorf | 3.1.3.1 / 3.1.3.1 | Stadtviertel (City, Wohn-, Gewerbegebiet), Bevölkerungsdichte, Verkehr, Pendler, Vergleich Stadt und Dorf; Erholung, Bildung | alle; Erholungsfunktion, Bildungsangebote E | choice, term, cloze, task | Stadtplan-Schema, Aufgabe Bevölkerungsdichte |
| `kl6/06-landwirtschaft-industrie` | Bauernhof und Industriestandort | 3.1.4.1 (1–2) / 3.1.4.1 (1–2) | Ackerbau, Grünlandwirtschaft, Sonderkultur, Boden, Markt, regionale und saisonale Produkte; Industrie, Arbeitskräfte, Flächenbedarf, Verkehrsweg, Rohstoff, Folgen | alle; „Standort“ E | choice, term, pair, cloze | Saisonkalender (Bild optional) |
| `kl6/07-dienstleistung-tourismus` | Dienstleistungen und Nachhaltigkeit | 3.1.4.1 (3), 3.1.5.1 (2) / gleich | Tourismus (Alpen, Küste, Mittelmeer), Handel/Einzelhandel, Wirkung auf den Raum, sanfter Tourismus, Nachhaltigkeit | alle; Standortvergleich und Abwägen E | choice, term, cloze | — |

### Klasse 7 (7 Pakete)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl7/01-exogene-prozesse` | Verwitterung bis Ablagerung | 3.2.1.1 (1) / 3.2.1.1 (4) | Verwitterung (physikalisch, chemisch, biologisch), Abtragung, Transport, Ablagerung durch Wasser, Wind, Eis; Beispiele aus Tropen, Trocken- oder Polarräumen (Düne, Wadi, Gletscher) | alle (G beschreibend) | term, choice, cloze, hotspot | Prozesskette, Dünen-/Gletscherschema |
| `kl7/02-wetter-tropen-extreme` | Wetter in Tropen und Mitteleuropa, Extreme | 3.2.2.1 / 3.2.2.1 | Tageszeiten- und Jahreszeitenklima, tropischer Mittagsregen, Luftfeuchtigkeit; Westwindzone, Zyklone, Luftdruck; Orkan, Hurrikan, Taifun, Tornado, Blizzard, Dürre, Starkregen und Folgen | alle; Luftdruck, Westwinde, Zyklone E | choice, term, pair, cloze | Tagesgang-Diagramm, Wirbelsturm-Schema, Wetterkarte |
| `kl7/03-beleuchtung-klimazonen` | Sonnenstand, Jahreszeiten, Klimazonen | 3.2.2.2 (1) / 3.2.2.2 (1) | Schrägstellung der Erdachse, Jahreszeiten, Wende- und Polarkreise, Polartag, Polarnacht, Beleuchtungs-, Temperatur- und Klimazonen, Klimadiagramm | alle (G/M charakterisieren, E erläutern) | choice, term, hotspot, task | Schema Erdbahn, Zonenglobus, Klimadiagramm |
| `kl7/04-zirkulation-vegetation` | Passatkreislauf und Vegetationszonen | 3.2.2.2 (2–3) / gleich | Zenitalregen, Passate, Regen- und Trockenzeit; arid, humid; ITC, Hoch-/Tiefdruck, subtropisch-randtropische Hochdruckzone; Vegetationszonen im Überblick und ihre Klimazonen | Passat alle; arid/humid M E; ITC und Druckgebiete E | hotspot, pair, cloze, choice | Passatkreislauf-Schnitt, Weltkarte Vegetationszonen |
| `kl7/05-regenwald-savanne` | Tropen: Regenwald und Savanne | 3.2.5.1 / 3.2.5.1 | Stockwerkbau, Nährstoff-/Mineralstoffkreislauf, Bodenfruchtbarkeit, Brandrodung, Plantagen; Savannentypen, Desertifikation; nachhaltige Nutzung | alle; Mineralstoffkreislauf, Desertifikation M E; Bodenfruchtbarkeit E | choice, term, cloze, profile, hotspot | Stockwerkbau, Kreislauf-Schema |
| `kl7/06-wueste-polar-nadelwald` | Trocken- und Polarräume, borealer Wald | 3.2.5.1 / 3.2.5.1 | Wüstenarten, Oase, Bewässerung, Versalzung; Tundra, Permafrost, borealer Nadelwald, Holz- und Rohstoffnutzung; Beispielräume | alle; Tundra M E | profile, choice, term, pair | Oasen-Schnitt, Permafrost-Profil |
| `kl7/07-welt-topographie` | Ergänzung: Länder, Flüsse, Gebirge der Erde | kein eigenes Kapitel (Grundlage für 3.2.x) | große Staaten und Hauptstädte je Kontinent, Ströme (Nil, Amazonas, Jangtse, Mississippi, Kongo), Gebirge (Himalaja, Anden, Rocky Mountains), Wüsten | alle; Flaggen und kleine Staaten freiwillig | hotspot, pair, getippt, estimate | Weltkarte, Kontinentkarten |

### Klasse 8 (7 Pakete)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl8/01-klimawandel` | Treibhauseffekt und Folgen | 3.2.2.3 / 3.2.2.3 | natürlicher und menschengemachter Treibhauseffekt, CO₂, Emission; Arktis, Antarktis, Meer- und Inlandeis, Permafrost, Meeresspiegel; Dürre, Überschwemmung; Verringern von Treibhausgasen | alle; Emission M E; Atmosphäre, Meer-/Inlandeis E | choice, term, cloze, estimate, hotspot | Schema Treibhauseffekt, Temperaturkurve |
| `kl8/02-weltbevoelkerung` | Entwicklung und Verteilung | 3.2.3.2 (1) / 3.2.3.2 (1) | Wachstum, Dichte, Altersstruktur, Geburten-, Sterbe-, Wachstumsrate, Alterspyramide, Prognose | alle; Prognose M E | choice, term, estimate, task, hotspot | Alterspyramide (neue Figur), Ratenaufgaben |
| `kl8/03-verstaedterung` | Verstädterung | 3.2.3.1 / 3.2.3.1 | Verstädterung, Megacity, Push- und Pull-Faktoren, Armutsviertel, Umweltbelastung; Infrastruktur, Flächenbedarf, informeller Sektor; Beispiele aus Afrika, Lateinamerika, tropischem Asien | alle; Infrastruktur, Flächenbedarf E; informeller Sektor E (Gym) | choice, term, pair, profile, hotspot | Weltkarte Megastädte |
| `kl8/04-disparitaeten` | Ungleichheit in der Einen Welt | 3.2.3.2 (2) / gleich | Ernährung, Gesundheit, Bildung, Einkommen; Disparität, Human Development Index | G „Ungleichheit“; „Disparität“ M E; HDI E | choice, term, estimate, cloze | Weltkarte mit Indexklassen |
| `kl8/05-migration-entwicklung` | Migration und Entwicklungszusammenarbeit | 3.2.3.2 (3–4) / gleich | wirtschaftliche, politische, religiöse, ökologische Ursachen, Flucht, Land-Stadt-Wanderung, Menschenrechte; Projekte, nachhaltige Entwicklungsziele (17 SDG) | alle; Umweltflucht E | choice, term, pair, cloze | — |
| `kl8/06-welthandel` | Ein Welthandelsgut | 3.2.4.1 / 3.2.4.1 | Kaffee, Kakao, Bananen, Baumwolle, Smartphone: Anbau/Förderung, Warenströme, Konsument, nachhaltige Produktion, Fairer Handel, Folgen für den Raum | alle | choice, profile, pair, cloze, estimate | Weltkarte Warenströme |
| `kl8/07-nachhaltige-zukunft` | Zukunftsgestaltung | 3.2.5.2 / (nur Gym; SDG-Bezug 3.2.3.2 (4)) | nachhaltige Entwicklung (Ökologie, Wirtschaft, Soziales), Zielkonflikte, Handlungsmöglichkeiten, Projektschritte | E; Grundbegriffe auch g m | choice, term, pair | Nachhaltigkeitsdreieck |

### Klasse 9 (4 Pakete)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl9/01-erdaufbau-plattentektonik` | Schalenbau und Platten | 3.3.1.2 (1–2) / 3.2.1.1 (1–2) | Kruste, Mantel, Kern; Lithosphäre, Asthenosphäre; Platten, Plattengrenzen, Gebirgsbildung, Grabenbildung; Subduktion, Ozeanbodenspreizung, Horizontalverschiebung, Tiefseerinne | Schalen und Platten alle; Grabenbildung M E; Lithosphäre, Subduktion, Spreizung usw. E | hotspot, term, choice, cloze | Erdschalen-Schnitt, drei Plattengrenzen, Plattenkarte |
| `kl9/02-vulkane-erdbeben` | Vulkane, Beben, Tsunami | 3.3.1.2 (2) / 3.2.1.1 (2) | Magma, Lava, Krater, Schicht- und Schildvulkan, Feuerring, Epizentrum, Hypozentrum, Magnitude, Tsunami, Seebeben, Schutz | alle; Seebeben E | choice, term, hotspot, pair | Vulkanschnitt, Erdbebenschema, Weltkarte |
| `kl9/03-gesteine` | Kreislauf der Gesteine | 3.3.1.2 (3) / 3.2.1.1 (3) | Magmatit, Sediment-, Umwandlungsgestein; Basalt, Granit, Gneis, Kalk- und Sandstein, Kies, Mineral; Kristallisation, Sedimentation, Metamorphose; Beispiele aus BW | E (Sek I nur E; Gym) | pair, hotspot, term, cloze | Gesteinskreislauf, Fotos (Commons) |
| `kl9/04-digitale-orientierung` | Fernerkundung und Web-GIS | 3.3.1.1 / 3.3.1.1 (Klasse 10) | Satelliten- und Luftbild, Fernerkundung, Geodaten, Web-GIS, Ebenen, Koordinaten, GPS; Bilder deuten | alle | choice, term, task, hotspot | Gradnetz-Figur, Satellitenbilder (gemeinfrei) |

### Klasse 10 (4 Pakete)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl10/01-raeume-zukunftsfaehig` | Raumentwicklung beurteilen | 3.3.2.1 / 3.3.2.1 | Landwirtschaft, Industrie, Dienstleistungen, Infrastruktur, Handel, Tourismus, Naturschutzgebiet, Nationalpark, Dorfentwicklung; Mobilität und Stadt; Energiewirtschaft | alle; Stadt und Mobilität G M, Energiewirtschaft E | choice, term, pair, cloze | Karte BW (Nationalpark, Biosphärengebiete) |
| `kl10/02-meer-relief-prozesse` | Meeresboden und Meer in Bewegung | 3.3.3.1 (1–2) / gleich | Tiefseerinne, ozeanischer Rücken, Insel, Schelf; Salzgehalt, Wellen, Strömungen, Gezeiten; Wärmespeicher, thermohaline Zirkulation, CO₂-Senke | Schelf, Wärmespeicher M E; Zirkulation, Senke E | hotspot, term, choice, estimate | Meeresboden-Profil, Strömungskarte, Gezeitenschema |
| `kl10/03-meer-klimawandel` | Ozeane im Klimawandel | 3.3.3.1 (3) / gleich | Erwärmung, Meeresspiegel, Meereis, Küstenveränderung; Gegen- und Schutzmaßnahmen, Küstenschutz; Wärmetransport, Versauerung | Folgen alle; Schutz M E; Wärmetransport, Versauerung E | choice, term, cloze | Meereiskarte |
| `kl10/04-meer-nutzung` | Nutzung und Gefährdung | 3.3.3.1 (4) / gleich | Überfischung, Fangquoten, Aquakultur; Verschmutzung (Müll, Öl, Rohstoffe, Energie); Tourismus und Ökosysteme; nachhaltige Nutzung | alle | choice, term, pair, estimate | Weltkarte Fischgründe |

Zusammen 37 Pakete (8, 7, 7, 7, 4, 4). Für Schüler, die 2026/27 nach der alten Fassung lernen, passen die Pakete der Klassen 8–10 nur dem Thema nach.

## 5. Werkzeug- und Bildwünsche

1. **Karten aus Natural Earth als Bildzonen-Tafeln** (kl5/03–06, kl6/01–03, kl7/07, kl8, kl10): erzeugt zur Bauzeit aus Natural Earth, Zonen als Polygon-Masken, damit die vorhandene Lernart `hotspot` genügt. Tafeln: Deutschland mit Bundesländern, Baden-Württemberg (Großlandschaften), Europa politisch, Europa physisch, Welt (Kontinente/Ozeane), je Kontinent. Parameter `figur:<tafel>(n)`; Namen nur Kleinbuchstaben (`kartede`, `karteeu`, `kartewelt`). Flüsse und Gebirge als Linien bzw. Regionen mit Trefferbreite. Kleine Gebiete (Stadtstaaten, Luxemburg) brauchen Lupe oder Mindestzielgröße; mehrteilige Staaten mehrere Formen je Nummer (zu prüfen).
2. **Klimadiagramm** (kl5/08, kl6/03–04, kl7): `klimadiagramm(station)` mit echten Werten des Deutschen Wetterdienstes (39 Stationen, Liste in `werkzeuge-geofiguren.md`) oder `klimadiagramm(t1…t12; n1…n12)` (24 freie Zahlen), Temperatur-Linie und Niederschlags-Säulen, Verhältnis 1:2 für arid/humid. Dazu Aufgaben: Jahresmittel, Niederschlagssumme, Amplitude, trockene Monate; Stationswerte als Liste in der Vorlage (sofern Vorlagen Tabellen ziehen können, sonst feste Fragen).
3. **Gradnetz und Maßstab** (kl5/02–03, kl9/04): `gradnetz(breite; laenge)` mit Punkt zum Ablesen; `kompass(richtung)`; Maßstab als Aufgabenvorlage (Karte→Wirklichkeit und zurück, typischer Fehler Zehnerpotenz), Maßstabsleiste `massstab(m; cm)`.
4. **Beschriftbare Schemata** (Zonen-Tafeln ohne Schrift): Grabenbruch, Schichtstufe, Karst, Gletscherlandschaft, Küstenformen, Bodenprofil, Höhenstufen, Passatkreislauf, Erdbahn mit Jahreszeiten, Treibhauseffekt, Erdschalen, Plattengrenzen, Vulkan, Erdbebenherd, Gesteinskreislauf, Stockwerkbau, Meeresboden-Profil.
5. **Alterspyramide** (kl8/02): `alterspyramide(m1…m9; w1…w9)` in Prozent je Altersstufe.
6. **Kartenfärbung für Daten** (kl7/04, kl8/04, kl10): Zonenkarten mit Klima-/Vegetationszonen bzw. Indexklassen; Megastädte und Warenströme als Punkte und Pfeile.
7. **Fotos** (Commons, gemeinfrei/CC BY/CC BY-SA, je Datei geprüft): Landschaften, Gesteine, Satellitenbilder.

## 6. Offene Fachfragen

1. **Topographie-Umfang:** Der Plan verlangt nur „ausgewählte“ europäische Staaten und keine Welt-Topographie. Alle Staaten Europas und das Ergänzungspaket `kl7/07-welt-topographie` anbieten (Vorschlag: ja, als eigenes Paket)?
2. **Klassenaufteilung:** Passt die eigene Verteilung (endogene Prozesse in Klasse 9, Verstädterung/Disparitäten in 8)?
3. **Grenzen und strittige Gebiete:** Natural Earth zeigt tatsächliche Kontrolle (z. B. Krim, Westsahara, Kosovo, Taiwan). Vorschlag: deutsche amtliche Sicht, strittige Gebiete nicht abfragen.
4. **Klimaklassifikation:** Der Plan lässt sie offen. Vorschlag: vereinfachte Zonen nach Neef für Europa und Erde; Schulbücher nutzen teils Troll/Paffen.
5. **Beispielräume:** Welche Räume, Länder und Welthandelsgüter nutzt die Schule? Sonst je Thema zwei bis drei Beispiele.
6. **Name in der Oberfläche:** „Erdkunde“ (gewohnt) oder „Geographie“ (Planname)?
