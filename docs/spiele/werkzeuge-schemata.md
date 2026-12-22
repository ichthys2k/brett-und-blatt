# Werkzeug: beschriftbare Schemata (Bildzonen) für Biologie, Geschichte, Erdkunde, Chemie und Musik

Stand 22.12.2026, Teil von #2006. 52 selbst gezeichnete Bildtafeln (27 Biologie, 7 Geschichte, 7 Erdkunde, 5 Chemie, 6 Musik) für die Lernart „Bild-Hotspot“ (Konzept: [`lernen-hotspot.md`](lernen-hotspot.md)). Jede Tafel hat nummerierte Teile, die man benennen („Was ist markiert?“) oder antippen („Wo ist …?“) kann. Zu jeder Tafel gibt es schon ein fertiges Paket unter `content/<fach>/bildzonen/`: **Bildzonen-Notizen nicht noch einmal anlegen**, sondern die Tafeln als Bild in eigenen Fragen nutzen.

Beim Menschen gilt die Sicht von vorn: **Die rechte Körperseite liegt links im Bild.** Die Zeichnungen sind Schemata und vor dem Einsatz fachlich zu prüfen.

## Tafeln und Nummern der Teile

### Biologie

Die Nummer ist das Argument der Figur. `zellen.txt` enthält außerdem `pflanzenzelle` (1 Zellwand, 2 Zellmembran, 3 Zellplasma, 4 Zellkern, 5 Vakuole, 6 Chloroplast) und `tierzelle` (1 Zellmembran, 2 Zellplasma, 3 Zellkern, 4 Mitochondrium).

| Tafel | Bild | Klasse | Niveau | Paket | Teile |
|---|---|---|---|---|---|
| `bluete` | Blüte | 5 | g, m, e | `bluete.txt` | 1 Kelchblatt, 2 Kronblatt, 3 Staubblatt, 4 Stempel, 5 Blütenboden |
| `bluetenteile` | Blüte genau | 5 | g, m, e | `bluete.txt` | 1 Kelchblatt, 2 Kronblatt, 3 Staubbeutel, 4 Staubfaden, 5 Narbe, 6 Griffel, 7 Fruchtknoten, 8 Samenanlage, 9 Blütenboden |
| `fisch` | Fisch | 5 | g, m, e | `fisch.txt` | 1 Maul, 2 Auge, 3 Kiemendeckel, 4 Brustflosse, 5 Bauchflosse, 6 Afterflosse, 7 Schwanzflosse, 8 Rückenflosse, 9 Seitenlinie |
| `insekt` | Honigbiene | 6 | g, m, e | `insekt.txt` | 1 Kopf, 2 Brust, 3 Hinterleib, 4 Fühler, 5 Facettenauge, 6 Flügel, 7 Bein, 8 Stachel, 9 Rüssel |
| `geschlechtsorganew` | Weibliche Geschlechtsorgane | 6 | g, m, e | `geschlechtsorgane.txt` | 1 Eierstock, 2 Eileiter, 3 Gebärmutter, 4 Gebärmutterschleimhaut, 5 Gebärmutterhals, 6 Scheide (Vagina) |
| `geschlechtsorganem` | Männliche Geschlechtsorgane | 6 | g, m, e | `geschlechtsorgane.txt` | 1 Harnblase, 2 Harnröhre, 3 Penis, 4 Hoden, 5 Nebenhoden, 6 Hodensack, 7 Samenleiter, 8 Vorsteherdrüse (Prostata), 9 Bläschendrüse |
| `laubblatt` | Laubblatt im Querschnitt | 7 | e | `laubblatt.txt` | 1 Kutikula (Wachsschicht), 2 Obere Epidermis, 3 Palisadengewebe, 4 Schwammgewebe, 5 Leitbündel (Blattader), 6 Untere Epidermis, 7 Spaltöffnung |
| `verdauung` | Verdauungsorgane | 7 | g, m, e | `verdauung.txt` | 1 Mund (Mundhöhle), 2 Speiseröhre, 3 Leber, 4 Gallenblase, 5 Magen, 6 Bauchspeicheldrüse, 7 Dünndarm, 8 Dickdarm, 9 Blinddarm, 10 After |
| `zahn` | Backenzahn | 7 | g, m, e | `zahn.txt` | 1 Zahnschmelz, 2 Zahnbein, 3 Zahnmark (Pulpa), 4 Zahnfleisch, 5 Zahnzement, 6 Kieferknochen, 7 Nerv und Blutgefäße |
| `skelett` | Skelett | 7 | g, m, e | `skelett.txt` | 1 Schädel, 2 Schlüsselbein, 3 Rippen, 4 Wirbelsäule, 5 Oberarmknochen, 6 Elle, 7 Speiche, 8 Becken, 9 Oberschenkelknochen, 10 Kniescheibe, 11 Schienbein, 12 Wadenbein |
| `gelenk` | Gelenk | 7 | g, m, e | `gelenk.txt` | 1 Gelenkkopf, 2 Gelenkpfanne, 3 Gelenkknorpel, 4 Gelenkspalt mit Gelenkschmiere, 5 Gelenkkapsel, 6 Band |
| `herz` | Herz | 8 | g, m, e | `herz.txt` | 1 Rechter Vorhof, 2 Rechte Herzkammer, 3 Linker Vorhof, 4 Linke Herzkammer, 5 Herzscheidewand, 6 Segelklappe, 7 Taschenklappe, 8 Aorta (Körperschlagader), 9 Lungenarterie, 10 Lungenvene, 11 Obere Hohlvene |
| `kreislauf` | Blutkreislauf | 8 | g, m, e | `kreislauf.txt` | 1 Lunge, 2 Körper (Organe und Muskeln), 3 Rechte Herzhälfte, 4 Linke Herzhälfte, 5 Lungenarterie, 6 Lungenvene, 7 Körperarterie (Aorta), 8 Körpervene (Hohlvene) |
| `atmung` | Atmungsorgane | 8 | g, m, e | `atmung.txt` | 1 Nasenhöhle, 2 Rachen, 3 Kehlkopf, 4 Luftröhre, 5 Bronchien, 6 Lungenflügel, 7 Lungenbläschen, 8 Zwerchfell |
| `auge` | Auge | 9 | g, m, e | `auge.txt` | 1 Hornhaut, 2 Iris (Regenbogenhaut), 3 Pupille, 4 Linse, 5 Ziliarmuskel, 6 Glaskörper, 7 Netzhaut, 8 Aderhaut, 9 Lederhaut, 10 Gelber Fleck, 11 Blinder Fleck, 12 Sehnerv |
| `ohr` | Ohr | 9 | g, m, e | `ohr.txt` | 1 Ohrmuschel, 2 Gehörgang, 3 Trommelfell, 4 Hammer, 5 Amboss, 6 Steigbügel, 7 Bogengänge, 8 Hörschnecke, 9 Hörnerv, 10 Ohrtrompete |
| `haut` | Haut | 9 | g, m, e | `haut.txt` | 1 Oberhaut, 2 Lederhaut, 3 Unterhaut (Fettgewebe), 4 Haar, 5 Talgdrüse, 6 Schweißdrüse, 7 Blutgefäß, 8 Tastkörperchen |
| `bakterium` | Bakterium | 9 | g, m, e | `bakterium.txt` | 1 Zellwand, 2 Zellmembran, 3 Zellplasma, 4 Bakterienchromosom (DNA), 5 Plasmid, 6 Ribosom, 7 Geißel, 8 Pili (Haftfäden) |
| `virus` | Virus | 9 | g, m, e | `virus.txt` | 1 Oberflächenprotein, 2 Virushülle, 3 Kapsid (Eiweißkapsel), 4 Erbinformation |
| `neuron` | Nervenzelle | 10 | e | `nervenzelle.txt` | 1 Dendrit, 2 Zellkörper (Soma), 3 Zellkern, 4 Axon, 5 Markscheide (Myelinscheide), 6 Schnürring, 7 Endknöpfchen |
| `synapse` | Synapse | 10 | e | `synapse.txt` | 1 Endknöpfchen, 2 Synaptisches Bläschen (Vesikel), 3 Präsynaptische Membran, 4 Synaptischer Spalt, 5 Botenstoff (Transmitter), 6 Rezeptor, 7 Postsynaptische Membran |
| `chromosom` | Chromosom | 10 | m, e | `chromosom.txt` | 1 Chromatid, 2 Centromer, 3 Telomer (Chromosomenende), 4 Histone (Eiweiße), 5 DNA-Doppelhelix |
| `dna` | DNA-Abschnitt | 10 | m, e | `dna.txt` | 1 Phosphat, 2 Zucker (Desoxyribose), 3 Base, 4 Wasserstoffbrücken, 5 Nukleotid |
| `reflexbogen` | Reflexbogen | 10 | e | `reflexbogen.txt` | 1 Rezeptor (Sinneszelle), 2 Sensorischer Nerv (sensorische Nervenfaser), 3 Spinalganglion, 4 Rückenmark, 5 Schaltneuron (Interneuron), 6 Motorischer Nerv (motorische Nervenfaser), 7 Muskel (Effektor) |
| `wirbelsaeule` | Wirbelsäule | 7 | m, e | `wirbelsaeule.txt` | 1 Halswirbelsäule, 2 Brustwirbelsäule, 3 Lendenwirbelsäule, 4 Kreuzbein, 5 Steißbein, 6 Bandscheibe, 7 Dornfortsatz |
| `darmzotte` | Darmzotte | 7 | m, e | `darmzotte.txt` | 1 Mikrovilli (Bürstensaum), 2 Darmepithel (Deckgewebe), 3 Blutkapillaren (Kapillarnetz), 4 Lymphgefäß, 5 Arterie, 6 Vene |
| `armmuskeln` | Muskeln und Knochen im Arm | 7 | m, e | `armmuskeln.txt` | 1 Beuger (Bizeps), 2 Strecker (Trizeps), 3 Sehne, 4 Oberarmknochen, 5 Elle, 6 Speiche, 7 Ellenbogengelenk, 8 Schulterblatt |

`bluete` und `bluetenteile` zeigen dasselbe Bild. `bluete` nennt Staubblatt und Stempel als Ganzes (leichter), `bluetenteile` ihre Einzelteile.

### Geschichte

| Tafel | Bild | Klasse | Niveau | Paket | Teile |
|---|---|---|---|---|---|
| `burg` | Burg | 7 | g, m, e | `burg.txt` | 1 Bergfried, 2 Palas, 3 Ringmauer, 4 Zugbrücke, 5 Burggraben (Graben), 6 Torhaus, 7 Zwinger, 8 Burgkapelle (Kapelle) |
| `kloster` | Kloster | 7 | g, m, e | `kloster.txt` | 1 Kirche, 2 Kreuzgang, 3 Dormitorium (Schlafsaal), 4 Refektorium (Speisesaal), 5 Skriptorium (Schreibstube), 6 Klostergarten (Garten), 7 Vorratsraum (Vorratskeller), 8 Küche (Klosterküche) |
| `domus` | Römisches Stadthaus (Domus) | 6 | m, e | `domus.txt` | 1 Vestibulum (Eingang), 2 Atrium (Innenhof), 3 Impluvium (Regenwasserbecken), 4 Cubiculum (Schlafzimmer), 5 Tablinum (Arbeitszimmer), 6 Triclinium (Speisezimmer), 7 Peristyl (Säulenhof), 8 Culina (Küche) |
| `aegyptenpyramide` | Gesellschaft im alten Ägypten | 5 | g, m, e | `gesellschaft-aegypten.txt` | 1 Pharao, 2 Wesir, 3 Priester und hohe Beamte, 4 Schreiber, 5 Handwerker, 6 Bauern |
| `mittelalterpyramide` | Gesellschaft im Mittelalter | 7 | e | `staendepyramide.txt` | 1 König, 2 Klerus (Geistliche), 3 Adel, 4 Bürger (Stadtbewohner), 5 Bauern |
| `dreifelder` | Dreifelderwirtschaft im Frühsommer | 7 | g, m, e | `dreifelderwirtschaft.txt` | 1 Wintergetreide (Winterfeld), 2 Sommergetreide (Sommerfeld), 3 Brache, 4 Dorf, 5 Allmende (Gemeindeweide), 6 Wald |
| `gewaltenteilung` | Gewaltenteilung | 8 | m, e | `gewaltenteilung.txt` | 1 Legislative (gesetzgebende Gewalt), 2 Exekutive (ausführende Gewalt), 3 Judikative (rechtsprechende Gewalt), 4 Volk, 5 Wahl |

`mittelalterpyramide` und `aegyptenpyramide` sind Bildtafeln mit Zonen; die ältere Figur `staendepyramide(n)` aus `geoFigures.ts` bleibt davon unberührt.

### Erdkunde

| Tafel | Bild | Klasse | Niveau | Paket | Teile |
|---|---|---|---|---|---|
| `gesteinskreislauf` | Gesteinskreislauf | 9 | e | `gesteinskreislauf.txt` | 1 Magma, 2 Vulkanisches Gestein (Vulkanit), 3 Tiefengestein (Plutonit), 4 Verwitterung und Abtragung, 5 Lockersediment (Ablagerung), 6 Sedimentgestein, 7 Umwandlungsgestein (Metamorphit) |
| `hoehenstufen` | Höhenstufen in den Alpen | 6 | e | `hoehenstufen.txt` | 1 Talstufe (Äcker, Wiesen und Siedlungen), 2 Laub- und Mischwald, 3 Nadelwald, 4 Krummholz (Zwergsträucher), 5 Matten (Almwiesen), 6 Fels und Schutt, 7 Schnee und Eis |
| `erdaufbau` | Schalenbau der Erde | 9 | g, m, e | `schalenbau.txt` | 1 Erdkruste (Kruste), 2 Oberer Erdmantel (oberer Mantel), 3 Unterer Erdmantel (unterer Mantel), 4 Äußerer Erdkern (äußerer Kern), 5 Innerer Erdkern (innerer Kern) |
| `wasserkreis` | Kreislauf des Wassers | 5 | g, m, e | `wasserkreislauf.txt` | 1 Verdunstung, 2 Wolkenbildung (Kondensation), 3 Transport durch den Wind, 4 Niederschlag, 5 Oberflächenabfluss (Fluss), 6 Versickerung, 7 Grundwasser |
| `vulkanschnitt` | Schichtvulkan | 9 | g, m, e | `vulkan.txt` | 1 Magmakammer, 2 Schlot, 3 Krater, 4 Lavastrom (Lava), 5 Aschewolke, 6 Nebenkrater (Seitenkrater), 7 Vulkankegel (Schichten aus Asche und Lava) |
| `stadtmodell` | Aufbau einer Stadt | 6 | g, m, e | `stadt.txt` | 1 City (Innenstadt), 2 Wohngebiet mit Einfamilienhäusern (Wohnviertel), 3 Industriegebiet, 4 Hochhaussiedlung (Großwohnsiedlung), 5 Park (Grünfläche), 6 Umland |
| `klimazonen` | Klimazonen der Erde (vereinfacht) | 7 | g, m, e | `klimazonen.txt` | 1 Polargebiete (Polarzone), 2 Gemäßigte Zone (gemäßigte Breiten), 3 Subtropen, 4 Tropen, 5 Äquator, 6 Wendekreis, 7 Polarkreis |

Karten und Umrisse stehen in [`werkzeuge-karten.md`](werkzeuge-karten.md). Ähnliche Figuren ohne Zonen (`vulkan`, `erdschalen`, `wasserkreislauf`) stehen in [`werkzeuge-geofiguren.md`](werkzeuge-geofiguren.md); die Tafeln hier heißen deshalb anders. `erdaufbau` zeigt die Kruste zu dick, `klimazonen` die Breitenkreise in gleichen Abständen und die Zonen vereinfacht nach der Sonneneinstrahlung.

### Chemie

| Tafel | Bild | Klasse | Niveau | Paket | Teile |
|---|---|---|---|---|---|
| `titration` | Titration | 10 | e | `titration.txt` | 1 Stativ, 2 Bürette, 3 Maßlösung, 4 Hahn, 5 Erlenmeyerkolben, 6 Probelösung mit Indikator (Probelösung), 7 Magnetrührer |
| `elektrolysezelle` | Elektrolyse einer Kupferchlorid-Lösung | 9 | m, e | `elektrolyse.txt` | 1 Spannungsquelle, 2 Anode (Pluspol), 3 Kathode (Minuspol), 4 Elektrolyt (Salzlösung), 5 Kation, 6 Anion, 7 Abgeschiedenes Metall (Kupfer) |
| `destillation` | Destillation | 7 | g, m, e | `destillation.txt` | 1 Gasbrenner (Heizquelle), 2 Rundkolben (Destillierkolben), 3 Gemisch, 4 Thermometer, 5 Kühler, 6 Kühlwasserzulauf (Zulauf), 7 Vorlage (Auffanggefäß), 8 Destillat |
| `gasbrenner` | Gasbrenner | 7 | g, m, e | `gasbrenner.txt` | 1 Brennerrohr, 2 Luftregulierung, 3 Gasregulierung (Gasschraube), 4 Gasschlauch, 5 Fuß (Standfuß), 6 Innenkegel, 7 Außenkegel |
| `kohlenstoffkreislauf` | Kreislauf des Kohlenstoffs | 10 | m, e | `kohlenstoffkreislauf.txt` | 1 Atmosphäre (Kohlenstoffdioxid in der Luft), 2 Fotosynthese, 3 Atmung (Zellatmung), 4 Zersetzung, 5 Verbrennung, 6 Fossile Brennstoffe (Kohle und Erdöl), 7 Ozean (Meer) |

Das Periodensystem mit Zonen steht in [`werkzeuge-chemie.md`](werkzeuge-chemie.md).

### Musik

| Tafel | Bild | Klasse | Niveau | Paket | Teile |
|---|---|---|---|---|---|
| `oktavlagen` | Oktavlagen auf der Klaviatur | 8 | e | `oktavlagen.txt` | 1 Kontraoktave, 2 Große Oktave, 3 Kleine Oktave, 4 Eingestrichene Oktave, 5 Zweigestrichene Oktave, 6 Dreigestrichene Oktave, 7 Viergestrichene Oktave |
| `orchester` | Sitzordnung im Sinfonieorchester | 7 | g, m, e | `orchester.txt` | 1 Erste Violinen, 2 Zweite Violinen, 3 Bratschen, 4 Celli (Violoncelli), 5 Kontrabässe, 6 Holzbläser, 7 Blechbläser, 8 Schlagwerk (Schlaginstrumente), 9 Dirigentenpult (Dirigent) |
| `gitarre` | Gitarre | 5 | g, m, e | `gitarre.txt` | 1 Kopf (Kopfplatte), 2 Wirbel (Stimmwirbel), 3 Sattel, 4 Griffbrett, 5 Bundstäbchen (Bund), 6 Saiten, 7 Schallloch, 8 Steg, 9 Korpus (Resonanzkörper) |
| `geige` | Geige (Violine) | 5 | g, m, e | `geige.txt` | 1 Schnecke, 2 Wirbel (Stimmwirbel), 3 Griffbrett, 4 F-Loch (Schallloch), 5 Steg, 6 Saitenhalter, 7 Kinnhalter, 8 Korpus (Resonanzkörper), 9 Bogen |
| `trompete` | Trompete | 5 | g, m, e | `trompete.txt` | 1 Mundstück, 2 Mundrohr, 3 Ventile, 4 Stimmzug, 5 Schallbecher (Schalltrichter), 6 Wasserklappe |
| `querfloete` | Querflöte | 5 | g, m, e | `querfloete.txt` | 1 Verschlusskappe (Krone), 2 Kopfstück, 3 Mundlochplatte (Mundloch), 4 Mittelstück, 5 Fußstück, 6 Klappe |

`orchester` zeigt eine verbreitete Aufstellung, andere sind üblich. In `oktavlagen` markiert der Punkt das eingestrichene c. Noten und einfache Klaviatur: [`werkzeuge-musik.md`](werkzeuge-musik.md).

## Aufruf

| Aufruf | Zeigt | Dateiname im Feld „Bild“ |
|---|---|---|
| `figur:herz()` | nur das Bild | `figur-herz.svg` |
| `figur:herz(0)` | alle Teile mit Nummer | `figur-herz-0.svg` |
| `figur:herz(4)` | Teil 4 markiert, mit Pfeil | `figur-herz-4.svg` |

In Inhaltsdateien steht im Feld „Bild“ **immer der Dateiname als `<img>`**. In einer Textdatei mit Tabulatoren gehört das Feld in Anführungszeichen, und die inneren werden verdoppelt. Eine Nummer, die es nicht gibt, ergibt kein Bild.

## Beispiele für das Feld „Bild“ einer Quizfrage

Zum Kopieren in die Bild-Spalte (Notiztyp „Brett & Blatt: Quizfrage“); Frage und Antworten stehen in ihren eigenen Spalten.

1. Funktion eines markierten Teils. Frage: „Welche Aufgabe hat der markierte Teil des Herzens?“, richtig: „Er pumpt Blut in den ganzen Körper.“
   ```
   "<img src=""figur-herz-4.svg"">"
   ```
2. Nummer als Antwort. Frage: „Welche Nummer hat der Teil, in dem Gallensaft gespeichert wird?“, richtig: „4“, falsch: „3“, „5“, „6“
   ```
   "<img src=""figur-verdauung-0.svg"">"
   ```
3. Folge eines Ausfalls. Frage: „Was passiert, wenn sich der markierte Teil trübt?“, richtig: „Man sieht verschwommen (Grauer Star).“
   ```
   "<img src=""figur-auge-4.svg"">"
   ```
4. Bild nur als Anschauung. Frage: „Zu welcher Tiergruppe gehört dieses Tier?“, richtig: „Insekten“
   ```
   "<img src=""figur-insekt.svg"">"
   ```
5. Vergleich. Frage: „In welchem Bauteil unterscheiden sich zwei Nukleotide?“, richtig: „in der Base“
   ```
   "<img src=""figur-dna-5.svg"">"
   ```

Die Frage darf den Namen des markierten Teils nicht verraten, wenn er die Antwort ist. Umgekehrt nennt weder das Bild noch die Vorlesehilfe je den Namen eines Teils („Herz im Längsschnitt, Teil 4 markiert“).

## Erklärung je Teil

Hat das Feld „Erklärung“ einer Bildzonen-Notiz **genau so viele Zeilen wie Teile** (`<br>` getrennt, Reihenfolge wie die Beschriftungen), zeigt jede Frage nur die Zeile ihres Teils. Bei jeder anderen Zeilenzahl erscheint der ganze Text bei allen Fragen (so in `zellen.txt`).

## Neue Tafel im Code

`packages/engine/src/math/zoneBoardsBio.ts` (Pflanzen, Tiere, Zellen) und `zoneBoardsBioMensch.ts`, `zoneBoardsBioKoerper.ts` (Körper), dazu `zoneBoardsGeschichte.ts`, `zoneBoardsErdkunde.ts`, `zoneBoardsChemie.ts` und `zoneBoardsMusik.ts` nutzen die Zeichenhilfen aus `zoneBoardsDraw.ts`: `blob`, `poly`, `oval`, `box`, `tube`, `ringPart` ergeben eine Form, die `paint` zeichnet und `zone(form, plakette, ziel)` als Maske verwendet; kleine Bildteile (Person, Baum, Haus, Wolke, Pfeil) liegen in `zoneBoardsParts.ts`. Der Name einer Tafel darf keiner vorhandenen Figur gleichen, sonst überschreibt er sie. `boardOf` setzt daraus die Tafel zusammen. Regeln, die `packages/engine/test/zone-boards.test.ts` prüft: 4 bis 12 Teile, keine Schrift, Plaketten bei 320 px Breite mindestens 44 px auseinander (bei 340 Einheiten Breite also 47 Einheiten), der Zielpunkt der Führungslinie trifft beim Antippen genau seinen Teil. Danach eine Notiz unter `content/<fach>/bildzonen/` anlegen, deren Feld „Occlusion“ gleich `ZONE_BOARDS[tafel].occlusion` ist. **Wer Zonen ändert, muss dieses Feld neu übernehmen**; `tests/bildzonen-inhalte.test.ts` (Biologie) und `tests/bildzonen-schemata.test.ts` (übrige Fächer) melden Abweichungen. Ansehen: `#/bausteine`, Reiter „Rechnen“, Abschnitt „Bildzonen“.

## Grenzen

- Die Quiz-Hülle, Wissensrad, Schatzleiter und Turmaufstieg zeigen Bilder. Spiele ohne Bildanzeige lassen Bildzonen-Fragen weg.
- `dna` unterscheidet die vier Basen nur über Form und Farbe, nicht über Buchstaben. Zwei Striche zwischen den Basen stehen für Adenin–Thymin, drei für Cytosin–Guanin.
- `skelett` zeigt Brustbein und Schulterblatt ohne eigene Nummer, `herz` nur die obere Hohlvene mit Nummer (höchstens 12 Teile je Tafel).
- Noch nicht gezeichnet: Vogelskelett, Feder, Gebiss, Hundeskelett, Maulwurf, Mikroskop, Samen, Drüsen, Embryo, Nahrungsnetz.
