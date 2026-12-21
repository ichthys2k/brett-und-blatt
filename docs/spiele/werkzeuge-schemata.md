# Werkzeug: beschriftbare Schemata für Biologie (Bildzonen)

Stand 21.12.2026, Teil von #2006. 23 selbst gezeichnete Bildtafeln für die Lernart „Bild-Hotspot“ (Konzept: [`lernen-hotspot.md`](lernen-hotspot.md)). Jede Tafel hat nummerierte Teile, die man benennen („Was ist markiert?“) oder antippen („Wo ist …?“) kann. Zu jeder Tafel gibt es schon ein fertiges Paket unter `content/biologie/bildzonen/`: **Bildzonen-Notizen nicht noch einmal anlegen**, sondern die Tafeln als Bild in eigenen Fragen nutzen.

Beim Menschen gilt die Sicht von vorn: **Die rechte Körperseite liegt links im Bild.** Die Zeichnungen sind Schemata und vor dem Einsatz fachlich zu prüfen.

## Tafeln und Nummern der Teile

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

`bluete` und `bluetenteile` zeigen dasselbe Bild. `bluete` nennt Staubblatt und Stempel als Ganzes (leichter), `bluetenteile` ihre Einzelteile.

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

`packages/engine/src/math/zoneBoardsBio.ts` (Pflanzen, Tiere, Zellen) und `zoneBoardsBioMensch.ts` (Körper) nutzen die Zeichenhilfen aus `zoneBoardsDraw.ts`: `blob`, `poly`, `oval`, `box`, `tube`, `ringPart` ergeben eine Form, die `paint` zeichnet und `zone(form, plakette, ziel)` als Maske verwendet. `boardOf` setzt daraus die Tafel zusammen. Regeln, die `packages/engine/test/zone-boards.test.ts` prüft: 4 bis 12 Teile, keine Schrift, Plaketten bei 320 px Breite mindestens 44 px auseinander (bei 340 Einheiten Breite also 47 Einheiten), der Zielpunkt der Führungslinie trifft beim Antippen genau seinen Teil. Danach eine Notiz unter `content/biologie/bildzonen/` anlegen, deren Feld „Occlusion“ gleich `ZONE_BOARDS[tafel].occlusion` ist. **Wer Zonen ändert, muss dieses Feld neu übernehmen**; `tests/bildzonen-inhalte.test.ts` meldet Abweichungen. Ansehen: `#/bausteine`, Reiter „Rechnen“, Abschnitt „Bildzonen“.

## Grenzen

- Die Quiz-Hülle, Wissensrad, Schatzleiter und Turmaufstieg zeigen Bilder. Spiele ohne Bildanzeige lassen Bildzonen-Fragen weg.
- `dna` unterscheidet die vier Basen nur über Form und Farbe, nicht über Buchstaben. Zwei Striche zwischen den Basen stehen für Adenin–Thymin, drei für Cytosin–Guanin.
- `skelett` zeigt Brustbein und Schulterblatt ohne eigene Nummer, `herz` nur die obere Hohlvene mit Nummer (höchstens 12 Teile je Tafel).
- Noch nicht gezeichnet: Vogelskelett, Feder, Gebiss, Hundeskelett, Maulwurf, Mikroskop, Samen, Darmzotte, Wirbelsäule, Armmuskeln, Drüsen, Reflexbogen, Embryo, Nahrungsnetz.
