# Geschichte-Lernpakete nach dem Bildungsplan Baden-Württemberg (Klasse 5–10, Ausblick 11)

Stand: 21.12.2026, Themenplan zu Issue #2007. Gebaut und fachlich gegengelesen: alle 37 Pakete dieses Plans (22.12.2026). Vollständig überarbeitet: eine gemeinsame Paketreihe `kl5` … `kl10` für Gymnasium und Sekundarstufe I, Sek I jetzt gegen die Quelle geprüft. Baut auf dem Lernen-Hub und den Regeln aus [Mathe-Lernpakete nach dem Bildungsplan BW](mathe-lehrplan-bw.md) auf; Lernarten siehe [Weitere Fächer, Abschnitt 3.7](lernen-weitere-faecher-recherche.md). Alle Texte in eigenen Worten.

## 1. Quelle und Stand (alles am 21.12.2026 abgerufen)

| Schulart | Fassung | Adresse | Gliederung |
|---|---|---|---|
| Gymnasium G9 (Niveau E) | V3.0, „Überarbeitete Fassung vom 21. Mai 2026“ | `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_GYM_G(V3.0)` | 3.1 Kl. 7/8, 3.2 Kl. 9/10, 3.3 Kl. 11, 3.4 Kl. 12/13 |
| Sek I (Niveaus G, M, E) | Bildungsplan 2016 vom 23.3.2016; **kein V3.0** | Übersicht `https://www.bildungsplaene-bw.de/,Lde/BP2016BW_ALLG_SEK1_G`, Kapitel unter `…_SEK1_G_IK_5-6_00…04`, `_IK_7-8-9_00…09`, `_IK_10_00…02`, Leitgedanken `…_SEK1_G_LG` | 3.1 Kl. 5/6, 3.2 Kl. 7/8/9, 3.3 Kl. 10 |

- **Kein V3.0 für Sek I:** `…SEK1_G(V3.0)` liefert 404, und die Seite „Inkrafttreten“ (`https://www.bildungsplaene-bw.de/32504784`) führt für Sek I keine neue Geschichte-Fassung.
- **Gültigkeit Gymnasium** (Seite „Inkrafttreten“): V3.0 gilt ab 1.8.2026 für Schülerinnen und Schüler, die 2026/27 in Klasse 5, 6 oder 7 eintreten; wer früher in Klasse 7 eingetreten ist, bleibt beim Plan vom 23.3.2016. 2026/27 arbeitet also nur Klasse 7 nach V3.0, Klasse 8–10 wechseln aufsteigend.
- **Sek I beginnt in Klasse 5/6** mit Geschichte (Ägypten, Antike, Spätantike). Der chronologische Durchgang endet mit Klasse 9, Klasse 10 hat Dekolonisierung und europäische Integration.
- **Gymnasium V3.0 beginnt laut Kapiteln und Leitgedanken (1.4.2) in Klasse 7.** Der Plan widerspricht sich aber an zwei Stellen: 3.1.1 (unter „Klassen 7/8“) spricht vom Zeitraum der „Klassen 5/6“, und 1.4.3 nennt einen in der „Orientierungsstufe“ begonnenen Durchgang. Die Stundentafel wurde nicht geprüft.
- **Amtliche Hinweise zur Verteilung auf Klassen** (Leitgedanken): Gymnasium Klasse 8 beginnt mit dem Mittelalter, Klasse 10 behandelt die Zeit ab 1933. Sek I Klasse 7 beginnt mit dem Mittelalter. Alles Übrige in diesem Dokument ist eine **eigene Aufteilung, nicht amtlich**.
- **„Fenster zur Welt“:** kurze globalgeschichtliche Blicke (laut Leitgedanken etwa eine Doppelstunde), in den Tabellen mit (F) markiert.
- **Nicht gelesen bzw. nicht geprüft:** Kursstufe (3.4, nur Überschriften), Anhang mit der chronologischen Übersicht, der alte Gymnasialplan von 2016 (gilt noch für die laufenden Klassen 8–10), Beispielcurricula. Die prozessbezogenen Kompetenzen wurden nur überflogen.

## 2. Regeln für die Pakete

- **Ablage:** `content/geschichte/kl<n>/<nn>-<thema>/`, eine Reihe für beide Schularten, je Notiztyp eine Datei (`fragen.txt`, `ereignisse.txt`, `begriffe.txt`, `paare.txt`, `lueckentexte.txt`, `profile.txt`, `schaetzen.txt`). Richtwert 40–80 Notizen je Paket.
- **Ordnerklasse und Schlagwörter:** Die Ordnerklasse folgt in Klasse 5/6 der Sek I, sonst der eigenen Aufteilung. Jede Notiz bekommt `fach::geschichte`, `niveau::g`, `niveau::m`, `niveau::e` (mehrere möglich) und `klasse::<n>`; liegt das Thema am Gymnasium in einer anderen Klasse, zusätzlich dieses `klasse::` (in den Tabellen als „Gym Kl. n“). Gymnasialstoff ist `niveau::e`.
- **Stapel:** `Brett & Blatt::Geschichte::<Thema>`. **guid:** `bub:geschichte:kl<n>-<nn>:<art>-<kennung>`.
- **Vor dem Bau im Code nötig** (`packages/ui/src/packs/learnTopics.ts`): `geschichte/` in `OFFICIAL_SUBJECTS` und in die Abfrage `useTags` aufnehmen; heute zählt außerdem nur das **erste** `klasse::`-Schlagwort, ein Paket erschiene also für Gymnasium in der falschen Klasse.
- **Jahre:** `event` hat ein Zahlenfeld `Jahr` bzw. `Rang`. Jahre v. Chr. als negative Zahl würden in abgeleiteten Fragen als „-753“ erscheinen (siehe Abschnitt 5). Ungefähre Daten im Ereignistext mit „um“ kennzeichnen, ohne die Jahreszahl zu verraten. Ein Ereignis hat genau ein Jahr; Zeiträume als Beginn formulieren.
- **Niveau G:** Sachverhalte, Grundbegriffe, wenige Jahreszahlen. **M:** dazu Zusammenhänge, Ursachen, Folgen. **E:** dazu die nur dort genannten Fachbegriffe, Vergleiche, Urteile (als Auswahlfrage nach der Begründung, nicht als Meinungsfrage).
- **Quellen:** Jahreszahlen und Fakten vor Freigabe prüfen. Bilder nur gemeinfrei bzw. selbst gezeichnet. Keine Verlagstexte.

### Verbindliche Daten des Plans (Pflichtbestand für `event`)

- **Kl. 5/6:** Übergang Alt-/Jungsteinzeit in Europa (10. Jahrtausend v. Chr.), ägyptische Hochkultur (ab 4. Jahrtausend v. Chr.), athenische Demokratie (5. Jh. v. Chr.), römische Kaiserzeit (ab Ende 1. Jh. v. Chr.), Kaiserkrönung Karls des Großen (800).
- **Kl. 7–9 (Sek I) bzw. 7/8 und 9/10 (Gym):** Mittelalter (6.–15. Jh.), Neuzeit ab 15. Jh. (Renaissance, Expansion), 1517, 1789, 1848, Hochindustrialisierung nach 1850, 1871, Imperialismus und Globalisierung um 1900, 1914–1918, 1917 Oktoberrevolution, 1918/19–1933 Weimarer Republik, 1933–1945, 9.11.1938, 1939–1945, 8.11.1939 Elser, 20.7.1944, 1947–1989 Kalter Krieg, 1949 BRD/DDR, 1952 Baden-Württemberg, 17.6.1953, 1961 Mauerbau, ab 1989 Revolutionen in Osteuropa, 9.11.1989, 3.10.1990; nur Gymnasium zusätzlich ab 1950 europäische Integration und ab 2009 EU.
- **Kl. 10 (Sek I):** ab 1950 europäische Integration, 1960–1970 Höhepunkt der Dekolonisierung, 1992 Maastricht, ab 2009 EU.

## 3. Bestand im Repo

| Datei | Inhalt | Nutzen |
|---|---|---|
| `content/kompendium/geschichte.txt` | 261 Auswahlfragen; Schlagwörter `klasse::3`–`7` und `thema::geschichte::…` (Ägypten, Steinzeit, Griechen, Römer, Mittelalter, Ritter, Reformation, Neuzeit, Erfindungen, Entdecker, Heimat, Reutlingen u. a.) | Fragenvorrat vor allem für `kl5`–`kl7`; die Klassenangaben folgen nicht diesem Plan, `niveau::` fehlt. Nur passende Fragen in Pakete übernehmen |
| `content/klassenspiele/zeitstrahl.txt` | 141 Ereignisse, davon 30 im Teil „Geschichte“ (Rang statt Jahr, Jahr im Text) | Anregung; für die Pakete neu als `Jahr`-Ereignisse anlegen |
| `content/geschichte/` | noch nicht vorhanden | alle Pakete neu |

## 4. Themenplan

Plan-Kapitel: „Gym“ = V3.0, „S“ = Sek I. In allen Paketen ist `event` vorgesehen, `estimate` nur, wo genannt.

### Klasse 5 (Gym Kl. 7)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl5/01-geschichte-entdecken` | Erste Begegnung, Zeit und Quellen | 3.1.1, 3.1.2 / 3.1.0, 3.1.1 | Geschichte im eigenen Leben; Quelle (schriftlich, nichtschriftlich), Darstellung; Zeitrechnung v./n. Chr., Jahrhundert, Jahrtausend, Epoche; Arbeit in Museum und Archiv | G: Quelle, Epoche; M: auch Quellenarten, Zeitrechnung; E: auch Perspektive | choice, term, pair, cloze, event | Zeitleiste |
| `kl5/02-steinzeit` | Alt- und Jungsteinzeit in Europa | 3.1.3 (4) / 3.1.2 (4) | Leben der Jäger und Sammler, Sesshaftwerden, Ackerbau, Viehzucht, Werkzeuge, Behausungen; Vergleich mit Ägypten | M/E: „Neolithische Revolution“ | choice, term, pair, event | Zeitleiste; Zeichnung Langhaus (`hotspot`) |
| `kl5/03-aegypten` | Ägypten als Hochkultur | 3.1.3 (1–3) / 3.1.2 (1–3) | Nilschwemme (Bewässerung, Vorräte), Pharao, Hierarchie, Pyramide, Mumie, Schrift, Götter und Totenkult; (F) Recht unter Hammurapi | M: Kalender, Arbeitsteilung, Götterwelt, Totenkult; E: Geometrie, Staat, Monarchie, Polytheismus, Hammurapi (nur E) | choice, pair, term, cloze, event, profile | Karte Nil; Gesellschaftspyramide und Pyramidenschnitt (`hotspot`) |
| `kl5/04-griechische-polis` | Leben in der Polis, Demokratie in Athen | 3.1.4 (1, 2, 7) / 3.1.3 (1, 2, 7) | Stadtstaat, Freie und Sklaven, Götter, Olympische Spiele; Volksversammlung; Erbe in der Gegenwart (Theater, Philosophie) | G: Volksversammlung; M: Polis, Wahl; E: Adel, Oikos, Theater, Agora, Aristokratie, Bürger, Losverfahren | choice, term, pair, event, profile | Karte Griechenland mit Kolonien; Schema Athener Demokratie (`hotspot`) |

### Klasse 6 (Gym Kl. 7)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl6/01-rom-weltreich` | Vom Stadtstaat zum Imperium | 3.1.4 (3, 4) / 3.1.3 (3, 4) | Gründungsmythos, Ausdehnung, Imperium Romanum, Republik, Kaiserzeit, Brot und Spiele | M: Gründungsmythos, Kaiserkult; E: Prinzipat, Monarchie | choice, event, term, pair, profile, estimate | Karte Ausdehnung; Zeitleiste |
| `kl6/02-roemer-bei-uns` | Römisches Germanien und Erbe Roms | 3.1.4 (5, 7) / 3.1.3 (5, 7) | Limes, Provinzstadt, Fernstraße, villa rustica, Lehnwörter, romanische Sprachen | M: Romanisierung; E: Forum, Amphitheater, Therme, Provinz, Statthalter, Bürgerrecht, Aquädukt, religiöse Vielfalt, Erbe (7) | choice, term, pair, cloze, event | Karte Limes; villa rustica und römische Stadt (`hotspot`) |
| `kl6/03-rom-und-china` | (F) China, Seidenstraße, Christentum im Imperium | 3.1.4 (6), 3.1.5 (1) / 3.1.3 (6), 3.1.4 (1) | Chinesisches Großreich, Kaiser, Große Mauer und Limes; Judentum, Christentum, Verfolgung, Staatsreligion | E: Seidenstraße, Augustus im Vergleich, Monotheismus, Konstantinische Wende, Ausbreitung | choice, pair, term, event, profile | Karte Seidenstraße und beide Reiche |
| `kl6/04-frankenreich` | Frankenreich und Neuordnung am Mittelmeer | 3.1.5 (2) / 3.1.4 (2) | Frankenreich, Karl der Große, Kirche, Pfalz, Reisekönigtum, Papsttum, Kaisertum | G: Kirche, Pfalz; M: Reisekönigtum, Reichsidee; E: Byzanz, islamische Reiche, Missionierung, Imperator | choice, event, term, profile, pair | Karte dreigeteilte Mittelmeerwelt; Pfalz (`hotspot`) |
| `kl6/05-islam` | (F) Entstehung und Ausbreitung des Islam | 3.1.5 (3) / 3.1.4 (3) | Mohammed, Islam, Ausbreitung, Einflüsse auf Europa (Lehnwörter, Wissenschaft, Zahlen) | E: Expansion, Vernetzung, religiöse Vielfalt, Begegnung der Kulturen | choice, term, pair, cloze, event | Karte Ausbreitung |

### Klasse 7 (Gym Kl. 8)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl7/01-dorf-burg-kloster` | Lebenswelten im Mittelalter | 3.1.6 (1) / 3.2.1 (1) | Grundherrschaft, Dorf, Burg, Kloster, Kirche, Glaube an Himmel und Hölle | M: Rittertum, Frömmigkeit; E: Agrargesellschaft, Klosterschule | choice, term, pair, cloze | Burg, Kloster, Dorf mit Dreifelderwirtschaft (`hotspot`) |
| `kl7/02-herrschaft-und-staende` | Stände und persönliche Bindungen | 3.1.6 (2) / 3.2.1 (2) | Klerus, Adel, Bauern, Lehen, Treueid, Königtum | im Sek-I-Plan **nur E** (Grundherrschaft schon G/M in 01) | choice, term, pair, cloze, event | Ständepyramide, Lehnsschema (`hotspot`) |
| `kl7/03-stadt` | Die mittelalterliche Stadt | 3.1.6 (3) / 3.2.1 (3) | „Stadtluft macht frei“, Bürger, Zunft, Juden in der Stadt | M: Rat, Markt; E: Selbstverwaltung, Schutzprivileg, Vergleich mit heute | choice, term, pair, cloze, event | Stadtplan (`hotspot`) |
| `kl7/04-kreuzzuege-und-fernhandel` | (F) Jerusalem, Kreuzzüge, Handel mit Asien | 3.1.6 (4, 5) / 3.2.1 (4, 5) | Ursachen und Folgen der Kreuzzüge, Seidenstraße, Seide, Pest | M: Jerusalem für Juden, Christen, Muslime; E: „Heiliger Krieg“, Mongolisches Reich, pax mongolica | choice, event, term, pair | Karte Kreuzzüge und Handelswege |
| `kl7/05-neue-horizonte` | Vom Mittelalter zur Neuzeit | 3.1.7 (1) / 3.2.2 (1) | Epochenwechsel, Buchdruck, Kopernikanische Wende, neues Menschenbild | M: Naturbeobachtung; E: Renaissance, Individuum, Bankwesen, Fernhandel | choice, event, term, profile, pair | Zeitleiste; Druckerpresse (`hotspot`) |
| `kl7/06-osmanen-und-seewege` | (F) Osmanisches Reich und Seeweg nach Indien | 3.1.7 (2) / 3.2.2 (2) | Ausdehnung der Osmanen, Folgen für Europa, Suche nach dem Seeweg | E: Kulturtransfer und Kulturkonflikt | choice, event, term, profile | Karte Entdeckungsfahrten |
| `kl7/07-europa-und-amerika` | (F) Expansion Europas und ihre Folgen | 3.1.7 (3) / 3.2.2 (3) | Kolumbus, Eroberung, Azteken, Inka, Maya, Dreieckshandel, Folgen für die Neue Welt | M: Kolonialisierung, Folgen für die Alte Welt; E: Asien, Luxuswaren | choice, event, term, profile, estimate | Karte Dreieckshandel; sensibel |
| `kl7/08-reformation` | Reformation und Folgen | 3.1.7 (4) / 3.2.2 (4) | Luther, Grundideen, politische Folgen | M: Territorialstaat, Konfessionalisierung; E: Bauernkrieg, Reich, pax universalis | choice, event, term, profile, cloze | Karte Konfessionen |

### Klasse 8 (Gym Kl. 8 für 01–02, Gym Kl. 9 für 03–08)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl8/01-ursachen-der-revolution` | Ursachen; (F) Amerikanische Revolution | 3.1.8 (1, 4) / 3.2.3 (1, 4) | Sonnenkönig, Dritter Stand, Ständegesellschaft, Unabhängigkeitserklärung | M: Aufklärung; E: Lesegesellschaft, Bildungsreise, Ideentransfer | choice, event, term, profile, pair | Ständegesellschaft (`hotspot`) |
| `kl8/02-franzoesische-revolution` | Umbruch 1789 und Bedeutung | 3.1.8 (2, 3) / 3.2.3 (2, 3) | Sturz des Ancien Régime, Menschen- und Bürgerrechte, Verfassung, Freiheit | M: Republik, Gleichheit; E: konstitutionelle Monarchie, Zensus- und allgemeines Wahlrecht, Nation, Schreckensherrschaft | choice, event, term, cloze, profile | Zeitleiste; Verfassungsschema 1791 (`hotspot`) |
| `kl8/03-napoleon-und-suedwesten` | Napoleon, Südwesten, Wiener Kongress | 3.2.2 (1, 2) / 3.2.4 (1, 2) | Neuordnung des Südwestens, Wiener Kongress, Restauration, Einheit und Freiheit | G/M: „napoleonische Flurbereinigung“; E: Säkularisation, Mediatisierung, Nationalismus, Liberalismus | choice, event, term, pair, profile | Karte Südwesten vorher/nachher |
| `kl8/04-vormaerz-und-1848` | Bürgertum, 1848/49, Auswanderung | 3.2.2 (3–5) / 3.2.4 (3–5) | bürgerliches Leben, Europäischer Völkerfrühling, Revolution, (F) Auswanderung nach Amerika | M: Zensur, Verfassung; E: Verein, Freiheitslied, Nationalversammlung, Wahlrecht, Gegenrevolution | choice, event, term, cloze, estimate | Karte Revolutionsorte |
| `kl8/05-reichsgruendung-und-erinnerung` | Kaiserreich und nationale Erinnerung | 3.2.2 (6), 3.2.3 (4) / 3.2.4 (6), 3.2.5 (4) | Reichsgründung „von oben“ 1870/71, Vergleich mit Frankreich; Sedantag, Kaisergeburtstag, 14. Juli, Obrigkeitsstaat | M/E: Vergleich auch mit Polen | choice, event, term, pair, profile | Karte Deutsches Reich 1871 |
| `kl8/06-industrialisierung` | Industrie, Arbeit, Soziale Frage | 3.2.3 (1, 2, 5) / 3.2.5 (1, 2, 5) | Fabrik, Eisenbahn, Arbeiter und Unternehmer, Arbeiterbewegung, Gewerkschaft, Sozialdemokratie, Kommunismus; (F) Dampfschiff, Telegraf | M: Migration; E: Wirtschaftsliberalismus, Klassengesellschaft, Sozialgesetzgebung, Weltausstellung | choice, event, term, pair, profile, estimate | Dampfmaschine (`hotspot`); Karte Eisenbahnnetz |
| `kl8/07-gesellschaft-um-1900` | Moderne Lebenswelten | 3.2.3 (3) / 3.2.5 (3) | Großstadt, Fortschritt und Schattenseiten | M: Juden- und Frauenemanzipation, Antisemitismus, Militarismus; E: Urbanisierung, Radikalnationalismus | choice, term, pair, cloze, event | sensibel |
| `kl8/08-imperialismus` | (F) Imperialismus am Beispiel Afrikas | 3.2.4 (1) / 3.2.6 (1) | Kolonie, Kolonialreich, Rassismus, deutsche Kolonien, Widerstand der Kolonisierten | E: Sozialdarwinismus | choice, event, term, pair | Karte Afrika um 1914; sensibel |

### Klasse 9 (Gym Kl. 9 für 01–02, Gym Kl. 10 für 03–08)

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl9/01-erster-weltkrieg` | Ursachen, Alltag, Epochenwende | 3.2.4 (2, 3) / 3.2.6 (2, 3) | Rüstungswettlauf, Materialschlacht, Heimatfront, Ende der Monarchien, Demokratie und Kommunismus | G: Blankoscheck; M: Bündnispolitik, Radikalnationalismus, Oktoberrevolution; E: Imperium, Demokratieexport | choice, event, term, cloze, pair | Karte Bündnisse 1914 |
| `kl9/02-demokratie-zwischen-den-kriegen` | Weimarer Republik und Europa | 3.2.5 (1–3) / 3.2.7 (1–3) | 14 Punkte, Selbstbestimmungsrecht, Verfassung und Grundrechte, Weltwirtschaftskrise, Diktaturen, Vergleich mit Frankreich | M: Nachfolgestaat, Reichsverfassung, Kriegsschuldartikel; E: Weimarer Koalition, Versailler Vertrag, alte Eliten, „Machtergreifung“, 6. Februar 1934, Front populaire | choice, event, term, cloze, profile, pair | Schema Weimarer Verfassung (`hotspot`); Karte Europa 1919 |
| `kl9/03-ns-ideologie-und-macht` | Ideologie und Machtübernahme | 3.2.6 (1, 2) / 3.2.8 (1, 2) | Nationalsozialismus, Rassismus, Antisemitismus, „Volksgemeinschaft“, Führerprinzip, Ermächtigungsgesetz | M: Gleichschaltung; E: Sozialdarwinismus, Lebensraum, „Machtergreifung“ | choice, event, term, cloze | Zeitleiste 1933/34; sensibel |
| `kl9/04-alltag-verfolgung-widerstand` | Leben in der Diktatur | 3.2.6 (3) / 3.2.8 (3) | Propaganda, HJ und BdM, Terror, Konzentrationslager, Pogrom, „Arisierung“, verfolgte Gruppen, „Euthanasie“, Widerstand | M: Massenorganisation; E: Profiteure, Stabilität der Herrschaft | choice, term, pair, event, profile | sensibel |
| `kl9/05-weltkrieg-und-shoah` | Zweiter Weltkrieg, Holocaust, Verantwortung | 3.2.6 (4–7) / 3.2.8 (4–7) | Vernichtungskrieg, Holocaust/Shoah, Besatzung, Zwangsarbeit, Kollaboration, Widerstand, (F) Japan; Schuld und Verantwortung | M: Mitschuld; E: „Schlussstrich“, Singularität | choice, event, term | Karte besetztes Europa; sensibel |
| `kl9/06-nachkriegszeit-und-kalter-krieg` | Nachkrieg, Blöcke, (F) Kuba | 3.2.7 (1, 2) / 3.2.9 (1, 2, 7) | Flucht und Vertreibung, Zusammenbruchsgesellschaft, Ost-West-Konflikt, Blockbildung, Rüstungswettlauf | E: Systemgegensatz, Staatenteilung. Kuba nur Sek I (G: Revolution; M: Kubakrise; E: Putsch, Militärdiktatur) | choice, event, term, pair | Karte Besatzungszonen und Blöcke |
| `kl9/07-brd-und-ddr` | Zwei Systeme, Alltag, Protest | 3.2.7 (5–8) / 3.2.9 (3–6) | Mehrparteiensystem und Einheitsliste, Wirtschaftswunder und Grundversorgung, Gast- und Vertragsarbeiter, Mauer, 17. Juni, „Republikflucht“, 1960er/70er Jahre | M: Grundrechte, Marktwirtschaft und Zentralverwaltungswirtschaft, Stasi, „1968“; E: Grundgesetz, Volksdemokratie, Soziale Marktwirtschaft, Pluralisierung | choice, event, pair, term, cloze | Karte geteiltes Deutschland; Staatsaufbau BRD/DDR (`hotspot`) |
| `kl9/08-wende-und-einheit` | Ende des Ostblocks, Friedliche Revolution | 3.2.7 (9, 10) / 3.2.9 (8, 9) | Reformpolitik, Mauerfall, Zwei-plus-Vier-Vertrag, Deutsche Einheit | G: Staatsverschuldung; M: Rüstungskontrolle, Fluchtbewegung; E: digitale Revolution, Bürgerrechtsbewegung | choice, event, term, profile | Zeitleiste 1985–1990 |

### Klasse 10

| Paket | Thema | Plan-Kapitel (Gym / Sek I) | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl10/01-dekolonisierung` | Ursachen der Dekolonisierung | – / 3.3.1 (1) | Unabhängigkeitsbewegungen, Beispiele aus Afrika und Asien | nur Sek I; E: Imperium, Selbstbestimmungsrecht | choice, event, term, profile, estimate | Karte Unabhängigkeiten mit Jahr; sensibel |
| `kl10/02-nahost-konflikt` | Israel und Palästina | 3.2.7 (4) (F) / 3.3.1 (2) | Palästina, Israel, Staatsgründung, Konfliktverlauf | E/Gym: Shoah, UN-Teilungsplan, Dekolonisierung | choice, event, term, cloze | Karte Teilungsplan und Stand danach; sensibel |
| `kl10/03-konflikte-der-gegenwart` | Ein aktueller Konflikt historisch | – / 3.3.1 (3) | Beispiele des Plans: 11. September, Islamismus, zerfallener Staat (failed state), ethnische Minderheit | G/M/E gleiche Begriffe, E urteilt | choice, term, pair, event | sensibel; nur abgeschlossene Fakten |
| `kl10/04-europaeische-integration` | Von den Anfängen zur EU | 3.2.7 (3, 11) / 3.3.2 | deutsch-französische Aussöhnung, Europäische Gemeinschaft, Maastricht, EU, Chancen und Risiken | M: Supermacht, Staatenbund und Bundesstaat; E: Erweiterung, Vertiefung | choice, event, term, pair, profile | Karte Beitrittsrunden |

Zusammen **37 Pakete**: Kl. 5: 4, Kl. 6: 5, Kl. 7: 8, Kl. 8: 8, Kl. 9: 8, Kl. 10: 4.

### Ausblick Klasse 11 (nur Gymnasium, Kapitel 3.3, nicht eingeplant)

Ehemalige Imperien: der Begriff Imperium im Vergleich zum Nationalstaat (3.3.1); Russland vom Zarenreich über Marxismus-Leninismus und Stalinismus zu Gorbatschow (3.3.2); China vom Kaiserreich über Opiumkrieg und Maoismus zu den Reformen Dengs (3.3.3); Osmanisches Reich und Türkei mit Kemalismus und Arbeitsmigration (3.3.4); Vergleich mit der europäischen Integration (3.3.5). Möglich wären später vier Pakete `kl11/…`. Die Kursstufe 12/13 ist nicht geplant.

## 5. Werkzeug- und Bildwünsche

| Wunsch | Pakete | Beschreibung und Parameter |
|---|---|---|
| **Jahresanzeige v. Chr.** | `kl5`, `kl6` | negative `Jahr`-Werte überall als „753 v. Chr.“ zeigen (Frage, Antworten, Schätzfeld, Zeitstrahl); Falschantworten nicht über das Jahr 0 oder in die Zukunft |
| **Zeitleiste** | alle | Ereignis auf eine Leiste ziehen oder antippen; Parameter: von, bis, Skala (Jahrtausend/Jahrhundert/Jahr), Epochenbänder, Toleranz; auch Zeiträume als Balken |
| **Karte mit historischen Grenzen** | `kl5`–`kl10` | Antippen von Gebieten, Orten, Wegen. Natural Earth liefert Küsten, Flüsse und **heutige** Grenzen; historische Grenzen (Rom, Frankenreich, 1815, 1871, 1919, Besatzungszonen) müssen selbst gezeichnet oder aus frei lizenzierten Daten geprüft übernommen werden. Parameter: Grundkarte, Ebene(Jahr), Zielgebiet, Beschriftung an/aus |
| **Schemata (`hotspot`)** | siehe Tabellen | neue Tafeln in `zoneBoards.ts`: Gesellschaftspyramide Ägypten, Schema Athen, villa rustica, Burg, Kloster, Dorf, Stadt, Ständepyramide, Lehnsschema, Dampfmaschine, Verfassungen (1791, Weimar, BRD/DDR) |
| **Reihenfolge** | alle | vorhandene Reihen aus `event` (Zeitstrahl-Spiel) je Paket mit mindestens 5 Ereignissen und Feld „Reihe“ |
| **Quellenkarte** | später | kurzer gemeinfreier Quellentext oder Bild (Plakat, Karikatur, Gemälde) mit Frage dazu; Felder Quelle, Urheber, Jahr, Lizenz |

## 6. Offene Fachfragen

1. **Tonlage NS, Holocaust, Kolonialismus, Nahost, Terror:** Sollen diese Themen in Spielen mit Punkten, Bots, Zeitdruck und Siegerehrung laufen, nur im Lernen-Hub ohne Spielhülle, oder in ausgewählten ruhigen Spielen? Vorschlag: keine Schätzfragen zu Opferzahlen, keine Scherz-Falschantworten, Opfer nie als „Antwortmöglichkeit“ verspotten, keine NS-Symbole in Bildern, Erklärung zu jeder Antwort. Jugendschutz-Prüfliste (`docs/jugendschutz.md`) mitdenken.
2. **Gymnasium Klasse 5/6:** Der Plan widerspricht sich (Abschnitt 1). Hat eine G9-Klasse 5/6 Geschichte? Bis zur Klärung tragen die Antikepakete zusätzlich `klasse::7`.
3. **Ordnerklasse:** Passt „Antike in `kl5`/`kl6` (Sek I), Gymnasium über `klasse::7`“? Das setzt mehrere Klassen je Notiz im Hub voraus (Abschnitt 2).
4. **Verteilung Sek I Klasse 7–9 und Gym-Doppelklassen:** nicht amtlich; gegen ein Stoffverteilungsbeispiel einer Schule prüfen.
5. **Alter Gymnasialplan:** Die Klassen 8–10 werden 2026/27 noch nach 2016 unterrichtet. Genügt V3.0, oder sollen Schlagwörter auch die alte Verteilung abbilden?
6. **Regionales:** Sollen Beispiele aus Reutlingen und Südwestdeutschland (im Kompendium vorhanden) in die Pakete?
7. **Klasse 11:** Bleibt der Ausblick, oder sollen die vier Pakete gebaut werden?
8. **Datenquellen:** Übernahme aus Wikipedia/Wikidata mit Quellenvermerk in `THIRD_PARTY.md` klären, bevor Fakten systematisch daraus gezogen werden.
