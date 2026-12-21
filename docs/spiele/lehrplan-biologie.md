# Biologie-Lernpakete nach dem Bildungsplan Baden-Württemberg (Gymnasium und Sekundarstufe I, Klasse 5–10)

Stand: 21.12.2026. Gebaut und fachlich gegengelesen: alle 29 Pakete dieses Plans (22.12.2026). Lernarten: [`lernen-hub.md`](lernen-hub.md), Bildzonen: [`lernen-hotspot.md`](lernen-hotspot.md). Der Physikanteil von BNT liegt schon unter `content/physik/bnt5`, `bnt6` (siehe [`physik-lehrplan-bw/bnt.md`](physik-lehrplan-bw/bnt.md)) und wird hier nicht wiederholt.

## 1. Quelle und Stand

Alles am 21.12.2026 abgerufen.

- **Gymnasium Biologie V3.0** („Überarbeitete Fassung vom 08. April 2026“): `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_GYM_BIO(V3.0)`. Kapitel 3.1 (Klassen 5/6), 3.2 (7/8) und 3.3 (Klasse 10) vollständig gelesen. Eine Klasse 9 gibt es für Biologie nicht. 3.4 bis 3.6 (Klasse 11 und Kursstufe) sind nicht Teil dieses Plans und wurden nicht gelesen.
- **Sek I Biologie V3.0** (gleiches Datum): `…_ALLG_SEK1_BIO(V3.0)`. Kapitel 3.1 (5/6), 3.2 (7/8/9) und 3.3 (Klasse 10) mit den Spalten G, M, E vollständig gelesen.
- **BNT, Klassen 5/6, V1** vom 23.3.2016 (für BNT gibt es keine V3.0, die Adresse liefert 404): `https://www.bildungsplaene-bw.de/,Lde/BP2016BW_ALLG_GYM_BNT` und `…SEK1_BNT`, Unterseiten `…_IK_5-6_05` bis `_09` (Wirbeltiere, Entwicklung des Menschen, Wirbellose, Pflanzen, Ökologie), beim Gymnasium dazu `_01` (Arbeitsweisen).
- **Gültigkeit** (Seite „Inkrafttreten“, `https://www.bildungsplaene-bw.de/32504784`): Biologie V3.0 gilt ab 1.8.2026 für alle, die 2026/27 in Klasse 5, 6 oder 7 eintreten. Wer vorher in Klasse 7 eingetreten ist, lernt weiter nach V2 (8.3.2022). Im Schuljahr 2026/27 laufen also Klasse 5–7 nach V3.0, Klasse 8–10 noch nach V2 (aufsteigend abgelöst).
- **BNT-Verhältnis (eigene Ableitung):** V3.0 führt in 5/6 eigene Biologie-Kapitel. Was BNT darüber hinaus verlangt (Lebensraum erkunden, Baumarten, Gruppen der Wirbellosen, Jungentypen, Kulturfolger), ist unten mit **BNT** markiert. Ob es ab 2026/27 noch unterrichtet wird, ist nicht geklärt. Ein ausdrückliches Außerkrafttreten des BNT-Plans wurde nicht gefunden.
- **Nicht geprüft:** V2 (Inhalte für die jetzigen Klassen 8–10), Beispielcurricula und Schulbücher, die Verteilung innerhalb der Doppelklassen. Die Stoffangaben unten sind eigene Worte; Einzelheiten, die der Plan nicht nennt (zum Beispiel Namen von Pflanzenfamilien oder Blutzellen), sind fachliche Ausfüllung.

## 2. Regeln für die Pakete

- **Eine Paketreihe für Gymnasium und Sek I:** `content/biologie/kl<n>/<nn>-<thema>/`, je Notiztyp eine Datei.
- **Schlagwörter je Notiz:** `fach::biologie`, genau eine `klasse::<n>` (der Hub wertet nur die erste aus) und `niveau::g|m|e` (mehrere möglich). `e` steht für Gymnasium und Sek-I-Niveau E.
- **Stapel:** `Brett & Blatt::Biologie::<Thema>`. **guid:** `bub:biologie:kl<n>-<nn>:<art>-<kennung>`.
- **BNT:** Pakete der Klassen 5/6 nennen in `#bub paket` unter `hinweis` „auch für BNT“.
- **Verteilung auf einzelne Klassen: eigene Aufteilung, nicht amtlich.** Gym 7/8 auf `kl7`/`kl8`, Sek I 7/8/9 auf `kl7`–`kl9`. `kl9` enthält Stoff, den das Gymnasium erst in Klasse 10 hat (Sinne, Hormone) oder erst in Klasse 11 vertieft (Immunbiologie).
- **Umfang:** 40–80 Notizen je Paket, 29 Pakete.
- **Sensible Themen** (Sexualität, Geschlecht und Identität, Essstörungen, Sucht, vorgeburtliche Diagnose, Weltbevölkerung): sachlich und wertfrei nach Plan, keine Wertfragen mit einer „richtigen Meinung“, keine Fragen zum eigenen Körper der Spielenden.
- **Beim Bauen:** neue Dateien in `tests/inhalte-anki.test.ts` eintragen. `tests/bildzonen-inhalte.test.ts` prüft bisher nur `content/biologie/bildzonen/` (guid ohne weitere Doppelpunkte); liegen Bildzonen in den `kl`-Ordnern, muss der Test erweitert werden.

## 3. Bestand im Repo

| Datei | Inhalt | Nutzen |
|---|---|---|
| `content/biologie/bildzonen/zellen.txt` | 2 Bildzonen-Notizen (Pflanzenzelle, Tierzelle), getaggt `klasse::6` | gehört nach V3.0 zu `kl7/01-zellen`; umtaggen, guid behalten |
| `content/kompendium/natur.txt` | 217 Fragen mit `fach::biologie` (Klasse 3: 34, 4: 44, 5: 80, 6: 53, 7: 6), sehr viele Tierfragen, etwa 100 davon „Zu welcher Tiergruppe zählt …“ (Wikidata) | Vorlage und Doppelungsprüfung für `kl5` und `kl6`; nicht verschieben |
| `content/paare/tiere.txt`, `content/quartett/tiere.txt`, `dinosaurier.txt` | Tierpaare und Quartette | Spielstoff, nicht planbezogen |
| `content/klostergarten/pflanzen.txt` | Pflanzen des Klostergartens | nicht planbezogen |
| `packages/engine/src/math/zoneBoards.ts` | Bildtafeln `pflanzenzelle`, `tierzelle` | Muster für alle weiteren Schemata |

## 4. Themenplan

Spalte „Plan-Kapitel“: Gymnasium / Sek I. „–“ heißt: dort nicht verlangt. Niveau-Spalte: was erst ab M oder E dazukommt; ohne Angabe gilt `g m e`.

### Klasse 5

| Paket | Thema | Plan-Kapitel | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl5/01-lebewesen-haustiere` | Kennzeichen, Heim- und Nutztiere (BNT) | 3.1.1 (1–6) / 3.1.1 (1–6) | Kennzeichen der Lebewesen; Säugetiermerkmale; Hund, Katze, Rind, Schwein, Pferd: Gebiss, Ernährung, Skelett, Fortbewegung, Verhalten; Wildform und Zuchtform (Wolf, Wildschwein, Auerochse), Artbegriff; Haltung und Tierschutz | Abgrenzung zu Robotern e; Verhalten m e; Haltung g beschreiben, e beurteilen | choice, pair, term, profile, cloze | hotspot `gebiss`, `hundskelett` |
| `kl5/02-heimische-saeugetiere` | Angepasstheiten heimischer Säugetiere (BNT) | 3.1.1 (7) / 3.1.1 (7) | Eichhörnchen, Igel, Maulwurf, Fledermaus (Wal nur Gym): Körperbau und Lebensweise, Grabhand, Flughaut, Echoortung, Stacheln, Greiffüße; **BNT:** Kulturfolger | Wale e | profile, choice, pair, term, estimate | Tierbilder, hotspot `maulwurf` |
| `kl5/03-fische-amphibien-reptilien` | Wirbeltiere im Wasser und an Land (BNT) | 3.1.2 (1–4) / 3.1.2 (1–4) | Kiemen, Flossen, Stromlinienform, Schwimmblase, Laich, äußere Befruchtung; Froschentwicklung mit Metamorphose, Haut- und Lungenatmung; Reptilien: Hornschuppen, beschaltes Ei, innere Befruchtung; Gefährdung und Schutz von Amphibien und Reptilien | Konflikt bewerten m e | choice, pair, cloze, term | hotspot `fisch`; Reihenfolge Froschentwicklung |
| `kl5/04-voegel-jahreszeiten` | Vögel, Überwintern, Wirbeltiergruppen (BNT) | 3.1.2 (5–8) / 3.1.2 (5–8) | Federtypen, Leichtbau, hohle Knochen, Flügel; gleichwarm und wechselwarm, Vogelzug, Winterschlaf, Winterruhe, Kältestarre; Vergleich der fünf Gruppen (Atmung, Fortbewegung, Fortpflanzung, Körperbedeckung); häufige heimische Arten; **BNT:** Nesthocker und Nestflüchter | Begründen der Passung m e | choice, pair, term, profile | hotspot `vogelskelett`, `feder`; Artenbilder |
| `kl5/05-bluetenpflanzen` | Bau, Blüte, Fortpflanzung (BNT) | 3.1.5 (1, 2, 6) / 3.1.5 (1, 2, 6) | Wurzel, Spross, Blatt, Blüte; Kelch-, Kron-, Staubblätter, Fruchtknoten, Narbe; Bestäubung, Befruchtung, Frucht, Samen; Ausläufer, Knollen, Zwiebeln; Keimung: Wasser, Luft, Wärme (Versuche auswerten) | Keimung g beschreiben, e beurteilen | hotspot, choice, cloze, pair | hotspot `bluete`, `pflanze`, `samen`; Messdiagramm Keimung |

### Klasse 6

| Paket | Thema | Plan-Kapitel | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl6/01-pflanzenfamilien-ausbreitung` | Familien, Bestimmen, Samenausbreitung (BNT) | 3.1.5 (3–5) / 3.1.5 (3–5) | zum Beispiel Kreuz-, Lippen-, Schmetterlingsblütler, Rosen-, Korbblütler: Merkmale; heimische Blumen; Wind-, Tier-, Wasser-, Selbstausbreitung; **BNT:** Laub- und Nadelbäume | Familien: g 2, m 3, e 4; Ausbreitungswege: g, m, Gym 2, Sek E 3 | choice, pair, profile, term | Blatt- und Blütenbilder |
| `kl6/02-insekten` | Insekten und andere Wirbellose (BNT) | 3.1.4 / 3.1.4 | Kopf, Brust, Hinterleib, sechs Beine, Fühler, Facettenauge; vollständige und unvollständige Verwandlung (Schmetterling, Heuschrecke); Bein- und Mundwerkzeugtypen; Bestäubung, Gefährdung, Schutz; **BNT:** Gruppen der Wirbellosen, Vergleich innerer Bau mit Wirbeltieren, Staatenbildung | unvollständige Verwandlung m e; Abgrenzung zu Spinnen, Krebsen e | hotspot, choice, pair, term | hotspot `insekt`; Bildreihe Metamorphose, Beintypen |
| `kl6/03-pubertaet-fortpflanzung` | Erwachsenwerden (BNT) | 3.1.3 / 3.1.3 | Geschlechtsorgane mit Fachnamen und Funktion; körperliche und seelische Veränderungen; Eizelle, Spermium, Menstruationszyklus, Geschlechtsverkehr, innere Befruchtung; **BNT:** Schwangerschaft, Geburt; Intimhygiene | Hormone als Ursache e; g nennen | choice, term, cloze, pair | hotspot `geschlechtsorganew`, `geschlechtsorganem`; Zyklus-Zeitleiste |
| `kl6/04-lebensraum-erkunden` | Lebensraum vor der Haustür (**nur BNT**) | BNT 3.1.9 / BNT | Wiese, Hecke, Baum: typische Organismen mit Bestimmungshilfe; jahreszeitliche Veränderungen; Umweltfaktoren Licht, Temperatur, Wasser; Naturschutzregeln | g in Gruppen fassen, e begründen | choice, pair, profile, term | Bestimmungsschlüssel, Artenbilder |

### Klasse 7

| Paket | Thema | Plan-Kapitel | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl7/01-zellen` | Zellen und Mikroskop | 3.2.1 (1–3) / 3.2.1 (1, 2) | Mikroskopteile, Vergrößerung; Pflanzen- und Tierzelle vergleichen; Zellkern, Zellwand, Membran, Plasma, Chloroplast, Vakuole, Mitochondrium; Zellen als Kennzeichen (Teilung, Wachstum); spezialisierte Zellen: Bau und Funktion | Mitochondrium, Vakuole m e (g: Kern, Wand, Chloroplast, Membran); spezialisierte Zellen e (Gym) | hotspot, choice, pair, term, task | `pflanzenzelle`, `tierzelle` (vorhanden), `mikroskop` |
| `kl7/02-fotosynthese-zellatmung` | Stoffwechsel und Laubblatt | 3.2.1 (4), 3.2.3 (1–3) / 3.2.1 (3–5) | Wortgleichungen beider Vorgänge, Ausgangsstoffe und Herkunft, Chloroplast und Mitochondrium; Glucose, Stärke, Nachweise; Versuche mit Variablen planen und auswerten; Blattgewebe, Spaltöffnungen (Gym) | Ort der Zellatmung m e; Laubblattgewebe e (Gym) | cloze, choice, term, pair | Gleichungs-Baukasten (Wortgleichung), hotspot `laubblatt`, Versuchsdiagramme |
| `kl7/03-ernaehrung` | Nährstoffe und gesunde Ernährung | 3.2.2 (1, 4–7) / 3.2.3 (1, 2, 5–7) | Kohlenhydrate, Eiweiße, Fette und Bausteine; Vitamine, Mineralstoffe, Ballaststoffe, Wasser; Bau- und Betriebsstoffe; Grund-, Leistungs-, Gesamtumsatz; Brennwert und Nährwerttabelle; Essstörungen; Lebensmittelqualität (Sek I) | Bewerten mit globaler Verantwortung Sek E | choice, pair, task, estimate, term | task mit Nährwerttabelle |
| `kl7/04-verdauung` | Verdauung | 3.2.2 (1–3) / 3.2.3 (3, 4) | Weg der Nahrung: Mund, Speiseröhre, Magen, Dünn- und Dickdarm; Bauchspeicheldrüse, Leber; Enzyme (Amylase, Pepsin, Lipase), Stärkeabbau-Versuch und Modell; Zotten und Mikrovilli, Oberflächenvergrößerung | Leber, Bauchspeicheldrüse, Enzymnamen, Oberflächenprinzip m e | hotspot, choice, cloze, pair | hotspot `verdauung`, `darmzotte`; Reihenfolge |
| `kl7/05-skelett-bewegung` | Körperbau und Bewegung | – / 3.2.2 | Skelettteile und Knochennamen, Wirbelsäule, Fußgewölbe, Gelenkarten, Beuger und Strecker (Gegenspieler), Muskeln, Sehnen, Bänder; rückengerechtes Heben, Tragen, Sitzen | Wirbelsäule, Fußgewölbe, Gelenke erläutern und Gegenspielerprinzip m e (nur Sek I, fürs Gym Zusatz) | hotspot, choice, pair, term | hotspot `skelett`, `wirbelsaeule`, `gelenk`, `armmuskeln` |

### Klasse 8

| Paket | Thema | Plan-Kapitel | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl8/01-blut-kreislauf` | Blut und Herz | 3.2.5 (1, 3–6) / 3.2.5 (2, 3) | rote und weiße Blutzellen, Blutplättchen, Plasma; Transport, Abwehr, Gerinnung; Körper- und Lungenkreislauf; Herzteile und Herzklappen; Arterien, Venen, Kapillaren, Stoffaustausch; Puls, Belastung; Arteriosklerose, Vorbeugung (Gym) | Gefäße und Arteriosklerose e (Gym); Plasma m e | hotspot, choice, pair, term, task (Puls) | hotspot `herz`, `kreislauf`, `blut` |
| `kl8/02-atmung` | Atmung und Lunge | 3.2.5 (3) nur Atemfrequenz / 3.2.5 (1, 4) | Nase, Kehlkopf, Luftröhre, Bronchien, Lungenbläschen, Gasaustausch; Atemfrequenz, Atemvolumen, Blutdruck messen; Atemwegserkrankungen, Rauchen | g nennen, m e erklären | hotspot, choice, task, estimate | hotspot `lunge`, `lungenblaeschen`; Messdiagramm |
| `kl8/03-fortpflanzung-entwicklung` | Schwangerschaft, Verhütung, Vielfalt | 3.2.6 / 3.2.4 | befruchtete Eizelle, Zellteilung, Differenzierung, Einnistung, Embryo, Fetus, Plazenta, Geburt; Gesundheit von Mutter und Kind; Verhütungsmittel: Empfängnis- und Infektionsschutz; sexuelle Orientierung, geschlechtliche Identität, Selbstbestimmung; Gym: biologisches Geschlecht über die Art der Keimzellen, davon unterschieden die empfundene Identität | Verhütung beurteilen e | choice, term, pair, cloze | hotspot `embryo`; Zeitleiste Schwangerschaft |
| `kl8/04-oekosystem` | Ökosystem untersuchen | 3.2.4 (1–3, 6), 3.2.3 (5) / 3.2.8 (1–3) | zum Beispiel Wald oder See: Arten, Zeigerarten, Umweltfaktoren; Symbiose, Parasitismus, Konkurrenz, Räuber und Beute; Nahrungskette und -netz, Erzeuger, Verbraucher, Destruenten; Gym: Energiefluss, Biomasse je Stufe, Angepasstheit durch Selektionsvorteil | Energiefluss, Selektion e (Gym) | choice, pair, term, task (Biomasse) | hotspot `nahrungsnetz`, `waldschichten`; Pfeildiagramm |
| `kl8/05-artenvielfalt-klima` | Artenschutz, Kohlenstoff, Klima | 3.2.4 (4, 5), 3.2.3 (4, 6) / 3.2.8 (4–6) | Wert der Vielfalt; Blühstreifen, Naturgarten, Nisthilfen; Nutzungskonflikte; Nutzpflanzen und Bedeutung der Fotosynthese; Kohlenstoffkreislauf, fossile Brennstoffe, Folgen des Klimawandels für Arten, nachhaltige Ernährung | g nennen und beschreiben, m darstellen, e bewerten | choice, cloze, pair, estimate | Kreislaufbild, Zeitleiste oder Diagramm CO2 |

### Klasse 9

| Paket | Thema | Plan-Kapitel | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl9/01-bakterien-viren` | Erreger und Infektion | – / 3.2.7 (1–3) | Bau und Vermehrung von Bakterien und Viren; Verlauf einer Infektion (Inkubation, Ausbruch, Genesung); Schutzbarrieren (Haut, Schleimhaut, Magensäure), Fresszellen; Hygiene | g nennen, m e erläutern | hotspot, choice, cloze, term | hotspot `bakterium`, `virus`; Wachstumsdiagramm, task Verdopplung |
| `kl9/02-immunsystem-impfung` | Erworbene Abwehr und Impfung | 3.2.5 (2) / 3.2.7 (4, 5) | Antikörper, Antigen, Schlüssel-Schloss, Helfer- und Killerzellen, Gedächtniszellen; Erst- und Zweitinfektion (Zahl weißer Blutzellen); aktive Impfung mit abgeschwächten Erregern, Bedeutung für Einzelne und Gesellschaft | g Immunität nennen; Gym nur Blutzellenzahl und Impfprinzip | choice, pair, cloze, term | Kurve Erst-/Zweitreaktion, Ablaufschema |
| `kl9/03-sinne-auge` | Sinnesorgane und Reiz-Reaktion | 3.3.1 (1, 2; Klasse 10) / 3.2.6 (1–4) | Reize und Sinnesorgane; Gefahren und Schutz (Auge, Gehör); Hornhaut, Iris, Pupille, Linse, Netzhaut, Stäbchen, Zapfen, Sehnerv; Reiz-Reaktions-Schema | Akkommodation e; Ohrbau nur als Beispiel (im Plan nicht ausdrücklich verlangt) | hotspot, choice, pair, cloze | hotspot `auge`, `ohr`, `haut`; Ablaufschema |
| `kl9/04-hormone-sucht-stress` | Hormone, Regelung, Sucht, Stress | 3.3.1 (4–8; Klasse 10) / 3.2.6 (5–7), 3.2.3 (8) | Hormone als Botenstoffe, Drüsen; Blutzucker: Insulin, Glucagon, negative Rückkopplung; Diabetes (Ursachen, Vorbeugung, Behandlung, Gym); Belohnungssystem, Sucht; Kurz- und Dauerstress, Bewältigung | Gegenspieler-Modell e; Diabetes, Belohnungssystem e (Gym) | choice, term, pair, cloze | Regelkreis-Schema, hotspot `druesen` |

### Klasse 10

Sek I: Klasse 10 hat nur Vorgaben für M und E (Spalte G ist leer).

| Paket | Thema | Plan-Kapitel | Stoff | Niveaus | Lernarten | Werkzeug/Bild |
|---|---|---|---|---|---|---|
| `kl10/01-nervenzelle` | Nervenzelle und Erregung | 3.3.1 (1, 3) / – | Zellkörper, Dendriten, Axon, Markscheide, Synapse, Transmitter, Rezeptor; Reflexbogen; Verarbeitung im Zentralnervensystem; Steuerung und Regelung | nur e (Gym) | hotspot, choice, pair, cloze | hotspot `neuron`, `synapse`, `reflexbogen` |
| `kl10/02-chromosomen-zellteilung` | Chromosomen, Mitose, Meiose | 3.3.3 (1, 2, 4) / 3.3.1 (1, 2, 4) | Chromosom, Chromatid, homologe Paare, einfacher und doppelter Satz; Zellzyklus, Mitosephasen; Meiose, Keimzellen, Neukombination | m e; Zellzyklus e; Phasennamen sind Ausfüllung | hotspot, choice, term, task (Chromosomenzahlen) | hotspot `chromosom`; Phasenbilder, Reihenfolge |
| `kl10/03-dna-mutation-gentechnik` | DNA, Mutationen, Gentechnik | 3.3.3 (3, 8) / 3.3.1 (3, 7, 9) | Doppelhelix, Nukleotid, Basenpaare A–T und C–G, Speicherung und Verdopplung; Mutation; Mukoviszidose, Sichelzellanämie, Trisomie 21; Gentechnik in Landwirtschaft, Medizin, Tierzucht (nur Sek I) | m e; Verdopplung e | hotspot, choice, task (Gegenstrang), cloze | hotspot `dna`; task Basenfolge ergänzen |
| `kl10/04-vererbung` | Erbgänge und Stammbäume | 3.3.3 (5–7, 9) / 3.3.1 (5, 6, 8) | Gen, Allel, Genotyp, Phänotyp, rein- und mischerbig, dominant, rezessiv; Kreuzungsschema; autosomal und gonosomal; XX/XY; Stammbaum auswerten; Variation der Geschlechtsmerkmale, Identität (Gym); vorgeburtliche Diagnose (Entscheidungskonflikt) | m dominant-rezessiv; autosomal, gonosomal, Stammbaum, Konflikt e | task, choice, term, cloze | Kreuzungsschema, Stammbaum-Figur |
| `kl10/05-evolution` | Selektion, Artbildung, Belege | 3.3.2 (1–4) / 3.3.2 (1–4) | Darwin: Überproduktion, Variabilität, Vererbung, Konkurrenz, Selektion; Art als Fortpflanzungsgemeinschaft; Mutation, Rekombination, Isolation; Landgang, Vögel, Wale, Blütenpflanzen; Fossilien, Homologie, Analogie zum Abgrenzen, rudimentäre Organe und Atavismen (Sek I) | m e | choice, term, pair, event (Darwin), estimate (Erdzeitalter) | Zeitleiste, Vergleich Vorderextremitäten (`gliedmassen`) |
| `kl10/06-menschwerdung` | Evolution des Menschen | 3.3.2 (5, 6) / 3.3.2 (5, 6) | Vergleich Mensch und „Lucy“: aufrechter Gang, Becken, Fuß, Gehirnvolumen, Kiefer; kulturelle Evolution: Feuer, Werkzeug, Sprache (Sek I); Ausbreitung aus Afrika, Menschheit als eine Population mit fließenden Übergängen (Gym) | m e | choice, pair, estimate, event | Karte (Ausbreitung), Zeitleiste, Skelettvergleich |

## 5. Werkzeug- und Bildwünsche

**a) Beschriftbare Schemata** (Bildtafeln in `zoneBoards.ts`: Name nur `[a-z]+` ohne Umlaute, mindestens 4 Zonen, keine Schrift im Bild, selbst gezeichnet). Ein Schema versorgt Antippen und Benennen.

| Vorrang | Tafel (Zonen) | Pakete |
|---|---|---|
| 1 | `bluete` (Kelch-, Kron-, Staubblatt, Narbe, Griffel, Fruchtknoten, Samenanlage) | kl5/05 |
| 1 | `herz` (4 Höhlen, Klappen, Aorta, Hohlvene, Lungengefäße) | kl8/01 |
| 1 | `verdauung` (Speiseröhre, Magen, Leber, Bauchspeicheldrüse, Dünn-, Dickdarm) | kl7/04 |
| 1 | `auge` (Hornhaut, Iris, Linse, Glaskörper, Netzhaut, Sehnerv, Ziliarmuskel) | kl9/03 |
| 1 | `skelett` (Schädel, Schlüsselbein, Rippen, Wirbelsäule, Becken, Arm- und Beinknochen) | kl7/05 |
| 1 | `neuron`, `synapse` | kl10/01 |
| 1 | `dna` (Zucker, Phosphat, vier Basen), `chromosom` | kl10/02–03 |
| 1 | `insekt` (Kopf, Brust, Hinterleib, Fühler, Facettenauge, Beine, Flügel) | kl6/02 |
| 2 | `lunge`, `laubblatt`, `ohr`, `zahn`/`gebiss`, `fisch`, `vogelskelett`, `gelenk`, `armmuskeln`, `bakterium`, `virus` | kl5, kl7–kl9 |
| 3 | `pflanze`, `samen`, `feder`, `maulwurf`, `hundskelett`, `mikroskop`, `darmzotte`, `lungenblaeschen`, `wirbelsaeule`, `kreislauf`, `blut`, `embryo`, `nahrungsnetz`, `waldschichten`, `haut`, `druesen`, `reflexbogen`, `gliedmassen`, `geschlechtsorganew`, `geschlechtsorganem` | verteilt; Geschlechtsorgane nur als nüchterner Schnitt |

**b) Weitere Werkzeuge**

| Werkzeug | Pakete | Parameter |
|---|---|---|
| Reihenfolge legen (neu) | kl5/03, kl6/02, kl7/04, kl8/03, kl9/02, kl10/02 | 3–8 Bausteine (Text oder Bild), richtige Folge, wahlweise Kreis |
| Messdiagramm als Figur | kl5/05, kl7/02, kl8/02, kl9/01–02 | Achsen mit Einheit, ein bis zwei Reihen aus Werten |
| Kreuzungsschema | kl10/04 | zwei Elterngenotypen, Allelzeichen, leere Felder, Zufallswerte, typische Fehler (Geno-/Phänotypverhältnis) |
| Stammbaum | kl10/04 | Personen (Geschlecht, betroffen), Eltern-Kind-Kanten, markierte Person, Erbgang |
| Nahrungsnetz und Kreislauf mit Pfeilen | kl8/04–05 | Knoten, gerichtete Kanten, fehlender Knoten oder Pfeil |
| Aufgabenvorlage für Biologie | kl7/01, 03, kl8, kl9/01, kl10 | Vergrößerung, Brennwert, Puls je Minute, Biomasse je Stufe, Verdopplung, Basengegenstrang (Zeichenketten; bisher rechnet die Vorlage nur Zahlen, zu prüfen) |
| Gleichungs-Baukasten | kl7/02 | Bausteine der Wortgleichungen auf beiden Seiten einsetzen |
| Zeitleiste, Karte (geplant) | kl10/05–06, kl8/03 | Millionen Jahre, Wochen; Ausbreitungswege |
| Tier- und Pflanzenbilder | kl5, kl6 | Artenkenntnis: gemeinfreie oder selbst erzeugte Bilder, als `choice` mit Bild |

## 6. Offene Fachfragen

1. **BNT:** Gilt für 5/6 ab 2026/27 nur noch Biologie V3.0, oder unterrichtet die Schule weiter „BNT“? Davon hängen `kl6/04` und die BNT-Zusätze ab.
2. **Klassen 8–10:** Sie lernen 2026/27 noch nach V2. Sollen die Pakete trotzdem allein V3.0 folgen (so geplant), oder soll vorher mit V2 verglichen werden?
3. **Doppelklassen:** Passt die eigene Aufteilung zum Schulcurriculum? Besonders `kl9` (Gymnasium hat in V3.0 keine Biologie-Standards für Klasse 9 und behandelt Sinne und Hormone in 10): Da je Notiz nur eine Klasse zählt, finden Gymnasiasten diese Themen unter Klasse 9.
4. **Vorhandene Zellen-Bildzonen:** von `klasse::6` auf `klasse::7` umstellen?
5. **Artenauswahl:** Welche Pflanzenfamilien, Vögel, Bäume und Amphibien sollen verbindlich abgefragt werden? Der Plan überlässt das der Schule.
6. **Sensible Themen:** Sollen `kl6/03` und `kl8/03` eigene, bewusst wählbare Pakete bleiben (etwa für Lehrkräfte abschaltbar in Klassenräumen)?
7. **Schemata:** Fachliche Prüfung der selbst gezeichneten Tafeln vor dem Einsatz durch eine Lehrkraft.
