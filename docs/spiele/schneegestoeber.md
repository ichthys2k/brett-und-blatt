# Schneeball Royale (früher Schneegestöber)

Gewaltfreies Battle Royale mit Schneebällen als eigenes Spiel in der 3D-Welt (#2204). Stand: **S0 bis S2 und die Geländekarten „Uracher Kessel“ (S4/S5 in klein), „Achalm“ und „Lichtenstein“ mit begehbaren Orten, dazu Schlitten (S9, erster Teil) und sieben Spielarten** (seit 24.12.2026 mit „Arena“, seit 25.12.2026 mit „Einfrieren und Auftauen“ und „Schneeballvorrat“, seit 27.12.2026 mit „Völkerball“) in `packages/worlds/schneegestoeber`: in 3D spielbar unter `#/welt/schneegestoeber`, allein mit Bots oder online mit bis zu 32 Plätzen (Standard 16). Als Experiment markiert (`meta.experiment`), also nicht unter den vorgestellten Welten.

## Ziel

Aus dem Luftschiff abspringen, Ausrüstung suchen, mit Schneebällen werfen, dem Sturm ausweichen, sich im Squad helfen. Zufall (Route, Zone, Funde, Ballon-Abwürfe) macht jede Runde anders. Allein, zu zweit oder zu viert, bis 32 Plätze, freie Plätze spielen Bots. Kein Bauen (nur der Schneewall-Bausatz).

## Jugendschutz-Linie

- Schneebälle statt Waffen; wer keine Wärme mehr hat, ist **eingeschneit** und kann aufgetaut werden. Kein Schaden, kein Blut, keine Verletzung.
- Fremde sehen nur Zeichen und feste Sätze, nie Freitext oder Sprache (`docs/jugendschutz.md`). Zeig-Zeichen im Regelkern sind vier feste Arten, gehen nur ans eigene Squad (in „Gemeinsam gegen Bots“ ans ganze Team) und sind ratenbegrenzt.
- Keine Abschussliste: Es wird nirgends festgehalten, wer wen getroffen hat. Das Ergebnis nennt den Platz je Squad und je Figur nur eigene Werte (Treffer, aufgetaut).
- In Oberflächentexten keine Wörter wie Waffe, Munition, Kampf, Angriff.
- „Würfe treffen Figuren“ und „Ausscheiden“ gelten nach Cornelius' Entscheidung vom 22.12.2026 für diesen Modus. Der Wurf-Baustein `welt3d/light/throwable.ts` (Ziele sind sonst Dinge) liefert hier nur die Flugbahn.
- Vor der Freischaltung mit Fremden geht jede Kommunikationsfunktion durch die Prüfliste in `docs/jugendschutz.md`.

## Karten

Eigenes Spiel mit eigenen Karten: Formen, Orte und Namen stammen aus keinem anderen Spiel. Die Aufstellung bietet fünf Karten, `src/karten/index.ts`:

- **Uracher Kessel** (Standard, `src/karten/urach.ts`): 6 × 5 km echte Landschaft rund um Bad Urach, siehe unten.
- **Achalm** (`src/karten/achalm.ts`): 2,4 × 2,4 km rund um den Reutlinger Hausberg, für kurze Runden mit 8 oder 16 Plätzen, siehe unten.
- **Lichtenstein** (`src/karten/lichtenstein.ts`): 3,2 × 3,0 km Albtrauf mit Schloss, Honau im Tal und Hochfläche, 16 oder 32 Plätze, siehe unten.
- **Mutschelbach (Test)** (`src/karten/mutschelbach.ts`): die offene Welt selbst in sieben wählbaren Gebieten, siehe unten.
- **Graukarte** (`GRAUKARTE_1KM`): 1 × 1 km, flach, frei erfunden, acht Orte, fünf Lagerfeuer. Sie bleibt für Tests und kurze Runden.

### Mutschelbach (Test)

Seit 29.12.2026 als Probe. Link mit Vorwahl: `#/welt/schneegestoeber?karte=mutschelbach`.

| Thema | Stand |
|---|---|
| Quelle | **Keine Kopie:** `installMutschelbach` baut beim Laden die Welt (`buildWelt` aus `world-mutschelbach`) und leitet Höhen (8-m-Raster), Hindernisse, Bäume und Orte daraus ab. Änderungen an Mutschelbach gelten hier ab der nächsten Veröffentlichung |
| Gebiete | Zweite Wahl „Gebiet“ in der Aufstellung (`REGIONS`): Stadt und Umland (2,8 km), Tübingen und Neckar, Albtrauf und Hochfläche (je 1,6 km), Savanne, Wüste, Regenwald, Bambusberge (je 1,4 km). Jedes Gebiet ist eine eigene Karte (`mutschelbach-wueste` usw.); ein neues Gebiet ist eine Zeile |
| Höhen | ungestaucht; auf den kleinen Gebieten spielt eine Runde auf der ganzen Fläche |
| Orte, Lagerfeuer | Ortschaften der Welt im Gebiet (`ORTSCHAFTEN`); wo es weniger als sechs sind, Treffpunkte im Raster („Wüste Nord“), je ein Feuer auf freiem Platz |
| Hindernisse | Blocker der Welt als Kästen, bei Häusern bis zum First; Bäume und schmale Stämme rund, große Felsen als Kästen |
| Bewuchs | `bewuchs()` in `world-mutschelbach`: Landschaften, ihre Orte und der Wald am Albtrauf, ohne Gras und Kleinzeug |
| Wasser | zugefroren: Boden nie unter dem Wasserspiegel, als Eis gefärbt (`MapSpec.ice`) |
| Bild | Boden von `Terrain.tsx`, alles Gebaute und Gewachsene als Kenney-Bausteine der Welt mit Schnee (`ui/Stadt.tsx`) |
| Fehlt noch | Häuser sind nicht begehbar (Funde liegen draußen), keine eigenen Felswände am Albtrauf, Tübingen hat noch keine Bauten (die Welt auch nicht), keine Spielerbauten und kein Gegrabenes, keine Schlitten-Orte, VR und Handy ungeprüft |

Geprüft in `test/mutschelbach.test.ts` (auch eine ganze Bot-Runde), damit Änderungen an der Welt die Karte nicht unbemerkt unspielbar machen. Kennzahlen: `node scripts/schneegestoeber-runden.mjs 10 mittel mutschelbach 16 2`.

### Uracher Kessel

| Thema | Stand |
|---|---|
| Lage | UTM32 Ost 526000–532000, Nord 5368500–5373500; Ursprung der Karte 529000 / 5371000, x nach Osten, z nach Süden |
| Datenquelle | **Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0** (DGM1, Stand 2017). Verändert: zugeschnitten, auf 10 m verkleinert, Höhen gestaucht. Der Hinweis steht auch in der Aufstellung und in `THIRD_PARTY.md` |
| Datei | `data/urach-10m.bin`, 600 × 500 Werte, Unterschiede gepackt mit gzip, 251 KB; erzeugt mit `node scripts/schneegestoeber-gelaende.mjs <5-m-Datei>`. Sie liegt nicht im Programmbündel: `src/ui/laden.ts` lädt sie beim Öffnen der Aufstellung, Tests und Skripte lesen sie von der Platte |
| Höhen | 409 bis 793 m über Meer, im Spiel auf **60 %** gestaucht (`HEIGHT_SCALE`): 0 bis 230 m. Abfrage bilinear (`src/relief.ts`). Der Spielstand enthält nur die Kennung des Höhenfelds |
| Orte | 18, frei gesetzt: 2 `hot` (Ruine Hohenurach, Sägewerk im Tal), 8 `town`, 8 `village`. Echte Namen nur für Bad Urach, Ruine Hohenurach, Uracher Wasserfall und Rutschenfelsen; alle übrigen sind neutral. An jedem stehen begehbare Bauten, siehe „Orte und Bauten“ |
| Wege | 23 Linienzüge, aus dem Höhenfeld berechnet (`node scripts/schneegestoeber-wege.mjs`, Ergebnis `src/karten/urach-wege.ts`), keine fremden Wegedaten. Nach Änderungen an den Orten neu rechnen |
| Lagerfeuer | 78: 13 nahe an den Wegen, 18 auf den Dorfplätzen, 47 dazwischen auf ebenen Stellen; im Mittel 250 m bis zum nächsten |
| Wald | Rund 36 700 Bäume an Hängen und Rändern der Hochfläche, Talboden und Orte frei, mindestens 7 m neben Wegen und 10 m neben Lagerfeuern (`woodAt`, `treesOf` in `src/map.ts`). Sie gehören zur Karte, nicht zum Spielstand: Jedes Gerät berechnet aus Kartenkennung und Höhenfeld dieselbe Liste (einmal je Karte, etwa 0,3 s). Stamm samt dichten Ästen ist ein Zylinder von 1 bis 1,4 m Radius und 6 bis 10 m Höhe |
| Ausschnitt | Ein zufälliges Quadrat (`chooseArea`, `sectionFor`): bis 16 Plätze 2 × 2 km mit mindestens vier Orten, darüber 2,8 × 2,8 km mit mindestens sechs. So bleibt je Figur gleich viel Platz und die Runde unter 16 Minuten. Route, Funde und Sturmkreise liegen im Ausschnitt, außerhalb stürmt es von Anfang an |

### Achalm

| Thema | Stand |
|---|---|
| Lage | UTM32 Ost 516800–519200, Nord 5370000–5372400; Ursprung der Karte 518000 / 5371200, x nach Osten, z nach Süden. Der Gipfel (706 m) liegt gut 30 m neben der Mitte |
| Datenquelle | **Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0** (DGM1, Stand 2017). Verändert: zugeschnitten, auf 10 m gemittelt, Höhen gestaucht. Der Hinweis steht auch in der Aufstellung und in `THIRD_PARTY.md` |
| Datei | `data/achalm-10m.bin`, 240 × 240 Werte, gleiches Format wie beim Uracher Kessel, 46 KB; erzeugt mit `node scripts/schneegestoeber-gelaende.mjs achalm <Ordner mit den entpackten DGM1-Kacheln>` |
| Höhen | 395 bis 706 m über Meer, im Spiel auf 60 % gestaucht: 0 bis 186 m |
| Orte | 12, frei gesetzt: Gipfel und Gasthof (`hot`), Schafstall, Hof am Scheibengipfel, Hof auf den Wiesen, Stadtrand Reutlingen und Ortsrand Eningen (`town`), Weinberghäuschen, Obsthof, Obstwiesen, Scheune im Süden und Hütte am Bach (`village`). Echt sind nur die Namen Achalm, Scheibengipfel, Reutlingen und Eningen; Bauten, Wege und Wiesen bilden nichts nach |
| Bauten | 32: 9 Fachwerkhäuser, 8 Scheunen, 6 Hütten, 5 Weinberghäuschen, Gasthof, Aussichtsturm (begehbar), Burgreste und der Pferch neben dem Schafstall. Neue Bausätze `gasthof`, `haeusle`, `burgrest`, `pferch` in `src/bau/saetze.ts`. Die Stadtränder sind angedeutet (je vier Häuser) |
| Bewuchs | 2 649 Bäume, davon 557 Obstbäume auf sechs Streuobstwiesen; Waldstücke, offene Weiden und Obstwiesen sind Kreise in der Karte (`rules.woods`, `clearings`, `orchards`) |
| Wege | 16 Linienzüge aus dem Höhenfeld (`node scripts/schneegestoeber-wege.mjs achalm`, Ergebnis `src/karten/achalm-wege.ts`), keine fremden Wegedaten |
| Lagerfeuer, Kästen | 22 Lagerfeuer, 229 Kästen und Heuballen |
| Ausschnitt | Bis 8 Plätze 1,2 km, sonst 1,3 km; „Kurze Runde“ 0,9 und 1,2 km. Der Gipfel liegt immer darin. In 40 % der Runden (`rules.outskirts`) liegt dazu ein Stadtrand, Reutlingen oder Eningen, mit allen Bauten im Ausschnitt, sein Platz im ersten Sturmkreis, und die Flugroute führt so nah vorbei, dass man dort landen kann. In der „Kurzen Runde“ mit 8 Plätzen passen Gipfel und Stadtrand nicht zusammen hinein |
| Plätze zu viert | Immer 16 (`rules.minSquads` = 4): Mit 8 Plätzen wären es nur zwei Squads. Die Aufstellung bietet 8 dann nicht an (`slotsFor`), `planOf` hebt an; das gilt auch für „Gemeinsam gegen Bots“ |
| Enger Kreis | In „Klassisch“ formen Bots ab Sturmschritt 5 auch dicht vor Fremden Bälle (`rules.tightFrom`) |
| Sturmzeiten | 0,7-fach, „Kurze Runde“ 0,86-fach (bis 24.12.2026 0,66) |
| Schlitten | Zuerst am Gipfel, dann Gasthof und Höfe, soweit im Ausschnitt (3 Schlitten bei 8, 6 bei 16 Plätzen) |

Alles, worin eine Karte von den Vorgaben der Spielart abweicht, steht als Daten in `MapSpec.rules` (`MapRules` in `src/map.ts`): Platzzahlen, Mindestzahl der Squads, Ausschnitt, Sturmzeit, fester Ort, Orte am Rand, Bälle im engen Kreis und Schlitten-Orte. Ohne `rules` gilt alles wie bisher; Uracher Kessel und Graukarte haben keine. Bietet eine Karte die gewählte Platzzahl nicht an, gilt ihre größte (`fitSlots`, `planOf` in `src/net.ts`).

**32 Plätze** bietet die Achalm nicht an. Zehn Bot-Runden (allein und zu viert) liefen zwar durch (9,3 und 9,7 min, je ein Sieger, niemand hing fest), aber auf 1,3 km stehen doppelt so viele Figuren je Fläche wie bei 16, Netz und Bildlast sind mit 32 nicht gemessen, und die Karte ist für kleine Gruppen gedacht.

Geprüft in `test/achalm.test.ts`; Testlagen für den Browser: `gipfel`, `aussicht`, `burg`, `gasthof`, `hof`, `ortsrand`, `pferch`.

### Lichtenstein

| Thema | Stand |
|---|---|
| Lage | UTM32 Ost 517600–520800, Nord 5360400–5363400; Ursprung der Karte 519200 / 5361900, x nach Osten, z nach Süden |
| Datenquelle | **Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0** (DGM1). Verändert: zugeschnitten, auf 10 m gemittelt, Höhen gestaucht. Der Hinweis steht auch in der Aufstellung und in `THIRD_PARTY.md` |
| Datei | `data/lichtenstein-10m.bin`, 320 × 300 Werte, 77 KB; erzeugt mit `node scripts/schneegestoeber-gelaende.mjs lichtenstein <Ordner mit den entpackten DGM1-Kacheln>` |
| Höhen | 511 bis 834 m über Meer, im Spiel auf 60 % gestaucht: 0 bis 194 m |
| Orte | 19, frei gesetzt: Schloss Lichtenstein und Honau (`hot`); Forsthaus, Mühle an der Echaz, Traifelberg, Holzelfingen, Hof auf der Alb, Weiler im Süden und Hof am Westrand (`town`); Ruine Alter Lichtenstein, Olgahöhle, Echazquelle, Hütte an der Steige, Traifelbergfelsen, Schafstall, Hof auf der Heide, Wacholderheide, Turm auf der Kuppe und Hof in der Senke (`village`). Echt sind nur die Namen und die ungefähre Lage; Bauten, Wege und Wiesen bilden nichts nach |
| Bauten | 59, zwei neue Bausätze in `src/bau/saetze.ts`. `schloss`: 28 × 36 m, Mauerring mit Tor im Süden und zwei Pforten, Turm mit vier Geschossen und Plattform, Palas mit Halle, Saal und Altan über dem Tal, Kapelle, Wehrgang, abgedeckter Brunnen; ein erfundener Bau, nicht der echte. `quelle`: Felsenhalbrund mit vereistem Becken und offenem Dach |
| Bewuchs | 8 974 Bäume, davon 331 Obstbäume auf vier Streuobstwiesen |
| Wege | 27 Linienzüge aus dem Höhenfeld (`node scripts/schneegestoeber-wege.mjs lichtenstein`, Ergebnis `src/karten/lichtenstein-wege.ts`), höchstens 38 % steil, keine fremden Wegedaten. Tal und Hochfläche sind mehrfach verbunden, jeder Ort ist vom Schloss aus und zurück erreichbar |
| Lagerfeuer, Kästen | 41 Lagerfeuer, 388 Kästen und Heuballen |
| Ausschnitt | Bis 16 Plätze 1,6 km mit mindestens fünf Orten, bis 32 2,2 km mit acht; „Kurze Runde“ 1,3 und 1,5 km. Das Schloss liegt immer darin, Honau dank `rules.outskirts` in 63 % der Runden mit 16 und in allen mit 32 Plätzen („Kurze Runde“ 53 und 70 %) |
| Enger Kreis, Sturm | In „Klassisch“ formen Bots ab Sturmschritt 4 auch dicht vor Fremden Bälle (`rules.tightFrom`); mit 5 schieden zu viert 34 % durch den Sturm aus. Sturmzeiten 0,85-fach |
| Schlitten | Zuerst an Schloss, Traifelberg und Forsthaus oben am Trauf, dann Steige und Höfe |

8 Plätze bietet die Karte nicht an: Der Ausschnitt müsste so klein werden, dass Schloss und Tal nicht mehr zusammen hineinpassen. Geprüft in `test/lichtenstein.test.ts`; Testlagen für den Browser: `schloss`, `schlosshof`, `schlossturm`, `altan`, `honau`, `altburg`, `olgahoehle`, `quelle`, `traifelberg`.

### Orte und Bauten

85 Bauten aus sieben Bausätzen (`src/bau/saetze.ts`), alle frei erfunden und im Code erzeugt, ohne fremde Modelle oder Texturen: 30 Hütten, 27 Fachwerkhäuser (zwei Geschosse, zwei Türen), 18 Scheunen (zwei Tore, Heuboden), 6 Türme (drei Geschosse und Plattform), dazu Ruine, zwei Höhlen und Wasserfall.

- **Eine Datenquelle:** Ein Bau ist eine Liste von Quadern und Keilen (Rampen, Dächer) mit absoluter Höhe. Regeln, Sicht, Wegsuche der Bots, Minikarte und 3D-Bild (`src/ui/Bauten.tsx`) lesen dieselbe Liste (`buildingsOf` in `src/map.ts`). Wie der Wald entsteht sie auf jedem Gerät aus Kartenkennung und Höhenfeld (`src/bau/orte.ts`, etwa 20–30 ms) und steht weder im Spielstand noch im Rahmen. Nur Zierrat (Balken, Rahmen, Laternen, Fahnen) kennen die Regeln nicht.
- **Regeln:** Wände halten Figuren, Bälle und Blicke auf; durch Türen geht, wirft und sieht man, durch Fenster (Brüstung ab 1 m) wirft und sieht man nur. Bälle **zerplatzen** an der Wand wie an Kästen und Hängen, sie springen nicht zurück. Stufen bis 0,5 m steigt man, darüber braucht es eine Rampe, einen Sprung an die Kante oder eine Leiter. Von Kanten fällt man ohne Schaden. Der Sturm wirkt drinnen wie draußen, auch in Höhlen. Vom Luftschiff und mit dem Gleitschirm landet man seit 23.12.2026 auch auf Dächern, Türmen, Wehrgang und Bergfried (`perchAt` in `src/map.ts`), nicht auf Zinnen, Kanten und Felsbauten. Herunter kommt man von jedem Dach (`test/landen.test.ts`).
- **Funde:** An jedem Ort liegen bis zu 65 % in den Bauten (`LOOT_INDOORS`), auf jedem Fundplatz höchstens einer. Türme, Ruine, Höhlen und Wasserfall haben bessere Seltenheit (`RARITY_WEIGHTS.fine`). Aufheben geht nur auf demselben Geschoss. Ein Fund liegt nie, wo ihn niemand erreicht: Ein Fundplatz in einer Mauer bekommt nichts (`openSpot`), lose Funde und der Ballon weichen auf freien Boden aus; `test/funde.test.ts` läuft dafür alle vier Karten ab.
- **Funde als Aufkleber (25.12.2026):** Jeder Fund ist ein selbst gezeichneter, dicker Aufkleber, der sich dreht (`src/sticker.ts`, `src/ui/Funde.tsx`); die liegende Mütze auch. Alle teilen sich ein Netz und ein Bildblatt (ein Zeichenaufruf). Dasselbe Bild steht in der Leiste.
- **Ruine Hohenurach:** 28 × 56 m, Mauerring mit fünf Breschen und Tor im Süden, Hof mit abgedecktem Brunnen und Mauerstümpfen, Bergfried mit drei Geschossen und Plattform, dachlose Halle, Wehrgang mit Rampe. Der Grundriss ist erfunden, nicht der echte.
- **Höhlen** (Grotte und Höhle am Talschluss): Felsbauten **auf** dem Hang mit zwei Eingängen, Knick und Kammer. Das Höhenfeld kennt keine Hohlräume; in den Berg hinein führt nichts.
- **Wasserfall:** 11 bis 14 m hohe Felswand mit Eisvorhang und fallendem Wasser, Gang dahinter, sechs Felsen um das Becken. Auch sie ist aufgesetzt, das Becken ist flach und nur Bild.
- **Karte und Minikarte** zeigen die Grundrisse (bei Ruine und Wasserfall die Mauern und Felsen). Auf der großen Karte ist ein Haus nur zwei bis drei Bildpunkte groß.
- **Möbel** (`src/bau/saetze.ts`): Tische, Bänke, Betten, Kisten, Öfen und Heuballen sind Bauteile wie Wände, also Deckung in Regeln und Bild. Zwischen Möbeln und Wänden bleibt nie eine Lücke von genau einer Figurbreite; `test/moebel.test.ts` prüft jeden Bausatz mit den Schritten der Regeln darauf, dass niemand festsitzt.
- **Kamera drinnen** (`src/ui/schnitt.ts`, `Camera` in `src/ui/Scene.tsx`): Steht etwas zwischen Kamera und Figur, blendet der Schattierer der Bauten aus, was auf der Kameraseite der Figur, höher als ihre Füße und unter der Decke liegt. Das gilt nur fürs Bild und kostet keinen Zeichenaufruf. Unter einem Dach geht der Abstand weich von 6,5 auf 4,4 m (hochkant 5,4 m) und die Kamera bleibt unter der Decke; sie springt nicht mehr an Wände heran.
- **Licht drinnen:** Flächen unter einem Dach bekommen beim Bauen des Netzes eine dunklere, wärmere Eckpunktfarbe (`INDOOR` in `src/ui/Bauten.tsx`), Höhlen dazu einen dunklen Boden. Eigene Lichter gibt es nicht.
- Die Felsflächen weichen im Bild bis 0,22 m von den Regeln ab. Die Graukarte hat keine Häuser bekommen.

## Regeln (Zahlen in `src/tuning.ts`)

| Bereich | Regel |
|---|---|
| Ablauf | Warten 5 s, Flug 30 s, Spiel, Ende. Feste Schritte zu 50 ms, Zufall nur über den Seed-Rng der Engine. |
| Absprung | Luftschiff auf zufälliger Geraden; Gleitweite höchstens 600 m und höchstens ein Viertel der Kantenlänge (1 km: 250 m), 25 m/s; am Ende springt jede Figur von selbst. |
| Sturm | Warten/Zuziehen in s: 155/55, 110/40, 95/35, 80/30, 65/25, 45/25 (seit 24.12.2026 zieht er schneller zu, weil man rennen kann; die Dauer ist gleich); Durchmesser 0,6 / 0,35 / 0,175 / 0,075 / 0,025 / 0 der Kantenlänge; neuer Kreis zufällig im alten. Außerhalb geht eine Wärmestufe je 24 / 18 / 13 / 9 / 7 / 5 s verloren (Kleidung hilft nicht). Sturm ab Ende des Flugs, ganz zu nach 12 min 40 s. |
| Bewegung | Gehen 5,5 m/s, Rennen 9,5 m/s, geduckt 2 m/s, eingeschneit 1,2 m/s; Anlauf, Sprung (auch kurz nach der Kante oder kurz vor der Landung gedrückt) und Fall rechnet der Bewegungskern der 3D-Welten (`stepCharacterVelocity` in `physik3d/character`) in drei Teilschritten je Rechenschritt, die Kollision die Runde selbst. Auf Kisten, Schneewälle und Mauern bis Sprunghöhe (etwa 1,7 m) kommt man im Sprung und steht oben. Am Steilhang kein Absprung. Geduckt reicht die Trefferfläche nur bis 0,8 m, Augen und Wurfhand liegen tiefer. Eingeschneite können weder rennen noch springen noch ducken. |
| Gelände | Bergauf langsamer (`1 / (1 + 1,6 s + 6 s²)`), bergab bis 15 % schneller, auf Wegen 25 % schneller. Steiler als 42° (`MAX_SLOPE` 0,9) geht es nicht hinauf; wer dort steht, rutscht ab. Bälle zerplatzen am Hang, Geländerücken verdecken die Sicht. |
| Gleitflug | Endet auf dem Gelände, einem Dach oder einer Plattform, auch früher, wenn ein Hang im Weg ist. Das Luftschiff fliegt 40 m über dem höchsten Punkt des Ausschnitts; je Meter über 80 m Bodenabstand reicht der Flug 1 m weiter (höchstens 1,6-fach). Lauftasten oder Stick geben nur die Richtung vor (Ziel weit voraus); derselbe Landepunkt beginnt den Flug nicht neu, in den letzten 0,6 s wird nicht mehr gelenkt, und tief über dem Boden reicht das Lenken nur noch 12 m je Meter Höhe (mindestens 10 m). Vorher schwebte, wer die Lauftaste hielt, einen Meter über dem Boden, bis er sie losließ (23.12.2026). |
| Gleitschirm | Fund, nutzt sich nicht ab: Absprung nur, wenn 20 m voraus der Boden mindestens 7 m tiefer liegt; bis 300 m weit, 14 m/s, danach 25 s Pause. |
| Größere Karten | Sturmzeiten 1,15-fach bis 2 km, 1,2-fach bis 3 km, 1,3-fach darüber (`stormTimeFactor`). |
| Wärme | 3 Stufen; ein Treffer kostet eine. Kleidung (Schal, Mütze, Jacke) fängt 1–3 Treffer ab, je nach Seltenheit; getragen wird die beste. |
| Eingeschneit | Bei 0: langsam, kann nicht werfen. Auftauen durch ein Mitglied in 2 m, 5 s ohne Unterbrechung, dann Wärme 1. Nach 30 s ohne Hilfe ausgeschieden (im Sturm doppelt so schnell). Weitere Bälle gehen vorbei. Ist das ganze Squad eingeschneit, scheidet es sofort aus (allein also gleich). |
| Rückkehr | Nur in Sturmschritt 1–3 bleibt die Mütze liegen. Ein Mitglied hebt sie auf und hält 3 s am Lagerfeuer „Helfen“; Rückkehr im Gleitflug mit Wärme 2 und 3 Bällen. |
| Bäume | Deckung wie ein Kasten: Würfe bleiben hängen, die Sicht endet, niemand läuft hindurch; an einem Stamm gleitet man seitlich vorbei. |
| Schlitten | Rodel (ein Platz) und Hörnerschlitten (zwei), siehe unten. |
| Bälle | Beutel höchstens 12, Start 3, Formen 1 s je Ball im Stehen. Flug als flacher Bogen mit Flugzeit (Schwerkraft auf Bälle `BALL_GRAVITY` 5,6 m/s², seit 24.12.2026; Tempo unverändert); Treffer als Kugel gegen Kapsel; Kästen geben Deckung; das eigene Squad wird nie getroffen. |
| Fangen | Fenster 0,35 s, Abklingzeit 1,5 s; nur Bälle von vorn (±72°) wandern in den Beutel. |
| Wurfgeräte | Hand (17 m/s, Pause 1 s), Schleuder (23, 1,1), Wurfarm (27, 0,95), Ballonschleuder (17, 2 s, 2 Bälle, 2 m Fläche). Je Seltenheitsstufe 6 % schneller. Steigung von −57° (`THROW_PITCH_MIN`) bis 69°. |
| Ballarten | Eisball 25 % schneller, Matschball bremst 3 s, Pulverball lässt 6 s eine Sichtschutzwolke (4 m) zurück. |
| Wärmen | Kakao +1 (3 s Ruhe), Suppe +2 (4,5 s), Wärmflasche +3 (6 s). |
| Weiteres | Regenschirm (hält nach vorn 2–5 Treffer ab, nicht gleichzeitig werfen), Schneeschuhe (+10 %), Sprungfeder (kurzer Schub), Schneewall-Bausatz (Deckung 3 m). |
| Funde | 4 Seltenheitsstufen; 30 / 22 / 12 je Ort (`hot` / `town` / `village`) und 45 lose je km²; bessere Stufen häufiger in `hot`. Leiste 6 Plätze, Aufgehoben wird von selbst in 2 m, was Platz hat oder besser ist; Kleidung wird gleich angezogen. Bei vollem Beutel tauscht man den nächsten Fund gegen den einfachsten Gegenstand, der nicht in der Hand liegt (`swapSlot`). |
| Ballon | 1–2 Abwürfe je Runde zwischen Spielminute 2,5 und 7 im nächsten Kreis, 20 s Sinkzeit, vier Funde der Stufen 3–4. |
| Sieg | Letztes Squad mit einer warmen Figur. Gleichzeitiges Ausscheiden: Treffer und Hilfen, sonst Los. |
| Sicht | Eigenes Squad ganz; Fremde bis 250 m ohne Deckung oder Wolke dazwischen (nur Ort, Blick, Zustand, Schirm); Funde in 60 m; Sturm, Ballons und Route immer. Kein Zufallszustand, kein Startwert. |

### Spielarten

Gewählt in der Aufstellung (`RoundSetup.mode`), Zahlen als Daten je Spielart in `MODES` am Ende von `src/tuning.ts`. Fehlt das Feld (ältere Geräte), gilt „Klassisch“; Unbekanntes lehnt `acceptWire` ab. Die Tabelle oben beschreibt „Klassisch“; `test/klassisch.test.ts` vergleicht drei ganze Runden Schritt für Schritt mit dem Stand vor den Spielarten.

| | Klassisch | Kurze Runde | Gemeinsam gegen Bots |
|---|---|---|---|
| Ziel | letztes Squad | letztes Squad | kein Bot-Squad mehr übrig, mindestens ein Mensch noch dabei |
| Ausschnitt (Uracher Kessel) | 2 / 2,8 km | 1,1 km mit mindestens 2 Orten, mit 32 Plätzen 1,5 km mit 3 | wie Klassisch |
| Flug | 30 s | 20 s | 30 s |
| Sturm, Warten/Zuziehen (s) | 155/55 … 45/25 | 105/35, 65/25, 55/20, 50/20, 50/20, 50/25 | wie Klassisch |
| Durchmesser der Kreise | 0,6 / 0,35 / 0,175 / 0,075 / 0,025 / 0 | 0,65 / 0,35 / 0,16 / 0,07 / 0,03 / 0 | wie Klassisch |
| Wärmestufe im Sturm je | 24 / 18 / 13 / 9 / 7 / 5 s | 36 / 24 / 13 / 9 / 7 / 5 s | wie Klassisch |
| Funde | – | 1,4-fach je Ort, 2-fach lose | wie Klassisch |
| Rückkehr am Feuer | Sturmschritt 1–3 | Sturmschritt 1–3 | Sturmschritt 1–3 |
| Squads | 1, 2 oder 4 | 1, 2 oder 4 | immer 4 |

**Gemeinsam gegen Bots:**

- Alle Menschen im Raum sind ein Team aus so vielen Squads zu viert wie nötig (`RoundState.allies` = Zahl der ersten Squads im Team), Lücken füllen Bot-Mitglieder der Stufe „mittel“. Die gewählte Stufe gilt den Bot-Squads. Allein spielst du mit drei Bot-Mitgliedern.
- Das Team belegt höchstens drei Viertel der Plätze; sind mehr Menschen da, wachsen die Plätze (`planOf`), bei mehr als 24 schauen die übrigen zu.
- Verbündete Squads treffen sich nicht, landen am selben Ort, sehen einander immer (Karte und Minikarte: türkis) und tauen sich gegenseitig auf. Mützen löst jedes Team-Mitglied ein. Marken gehen ans ganze Team, feste Sätze nur ans eigene Squad.
- Vorbei ist die Runde, sobald kein Bot-Squad mehr da ist (gewonnen) oder der letzte Mensch ausscheidet (verloren, auch wenn noch Bot-Mitglieder stehen). Passiert beides im selben Schritt, ist sie verloren.
- Ausgleich (`coopStart`): Kleidung beim Start soll „mittel“ in Reichweite von 35 bis 60 % halten. Ein einzelnes Team-Squad startet mit 4 (16 Plätze, ab drei Menschen 3) oder 5 (32 Plätze) abgefangenen Treffern, bei mehreren Team-Squads bekommen stattdessen die Bot-Squads etwas (`COOP_FOES`): Kleidung für höchstens 8 Treffer (16 Plätze: 2 bei zwei, 7 bei drei Team-Squads; 32 Plätze: 0 / 4 / 7 / 7 / 8 bei zwei bis sechs) und, bei großen Teams (ab 9 von 16 bzw. 17 von 32), einen vollen Beutel (12 Bälle) und ab Sturmschritt 2 (`COOP_SHARP_FROM`) genauere Würfe: Streuung 0,6-, 0,65- bzw. 0,35-fach, ganz voll mit 32 Plätzen auch halbe Reaktionszeit. Mit 8 Plätzen gibt es keinen Ausgleich.
- Bots kennen keinen Unterschied zwischen Menschen und Bots.
- Die Ergebniskarte nennt nur Summen des Teams (Bot-Squads, Treffer, Aufgetaut), keine Namen und keine Reihenfolge.

Nur in den beiden neuen Arten: Ab Sturmschritt 4 formen Bots auch nah an Fremden Bälle (`tightFrom`; sonst stehen im engen Kreis alle ohne Ball da und nur der Sturm entscheidet). In allen Arten gilt: Wer zwischen Wand und Möbel klemmt, kommt frei (`unjam`).

### Arena

Seit 24.12.2026 die vierte Spielart (`arena`), Nachfolgerin der [Schneeballwiese](schneeball.md): eine kurze Schneeballschlacht auf einer eigenen kleinen Karte, dem „Schneekessel“. Link mit Vorwahl: `#/welt/schneegestoeber?spielart=arena` (`#/schneeball` führt ebenfalls dorthin), dazu eine eigene Kachel unter `#/3d` und das bisherige Tor der Schneeballwiese in Mutschelbach.

| Thema | Stand |
|---|---|
| Regeln | `src/arena.ts`, Zahlen `ARENA_…` in `src/tuning.ts`: 4 min, kein Luftschiff, kein Sturm, keine Schlitten, kein Auftauen. Wer jemanden einschneit, bekommt einen Punkt; Eingeschneite kommen nach 4 s an einem Startplatz abseits der anderen mit voller Wärme und ihrer Ausrüstung zurück und sind 2,5 s geschützt (endet beim eigenen Wurf) |
| Bälle, Funde | Start mit 6 Bällen, Formen in 0,55 s je Ball; 14 Fundplätze, die nach 9 s wieder gefüllt werden; ohne Gleitschirm und Glocke |
| Teams | Jeder für sich oder zwei Teams, 8 oder 16 Plätze; Menschen abwechselnd auf beide Teams, Spätere ins kleinere, Bots füllen auf |
| Ende | Meiste Punkte, bei Gleichstand mehr Treffer. Die Ergebniskarte nennt die drei Besten bzw. beide Teamsummen; wer wen getroffen hat, steht nirgends |
| Karte | `src/karten/arena.ts`, 100 × 100 m, im Kern rund 80 m, Höhenfeld aus Formeln (Raster 2,5 m) mit Marktmulde, Hügeln und unbesteigbarem Felsrand. Burg mit Wehrgang im Norden, zweistöckiges Holzhaus mit Treppe und Balkon im Osten, Blockhaus im Westen, Hütte, Scheune, Schanze aus Schneemauern im Süden, dazwischen Marktstände, Kisten, Zäune, Schneemänner, Bäume |
| Bausteine | Kenney `holiday-kit` und weitere (CC0) über `packages/kenney3d`; `src/bau/kenney.ts` gibt jedem Modell feste Körper (`SHAPES`) oder erklärt es zur Zierde (`SOFT`), sodass Bild, Würfe, Laufen und Bots dieselben Wände kennen. Figuren sind die eigenen Avatare |
| Bild | `src/ui/Arena.tsx`: feste Teile je 26-m-Zelle in einem Netz, Randbäume instanziert; im Software-Browser 19 bis 49 Zeichenaufrufe und 65 000 bis 145 000 Dreiecke je Bild |
| Bots | Dasselbe Wegenetz wie in den Orten, hier über die ganze Arena. In den Testrunden (8 und 16 Plätze) kam keiner länger als 3,9 s nicht vom Fleck |

Geprüft in `test/arena.test.ts`. **Offen:** Abnahme mit echten Geräten und der VR-Brille, Balance mit Menschen, gezackter Übergang von Schnee zu Fels am Rand, beim ersten Bot-Weg rechnet die Leitung einmalig rund 0,15 s.

### Einfrieren und Auftauen, Schneeballvorrat

Seit 25.12.2026 zwei weitere Spielarten im Schneekessel (`frost`, `vorrat`, #2546). Aufstellung, Karte und Netz wie in der Arena (8 oder 16 Plätze, Bots füllen auf). Links: `#/welt/schneegestoeber?spielart=frost` und `?spielart=vorrat`. Zahlen und Haufen in `src/modi.ts`, Durchgänge in `src/frost.ts`, Bot-Wissen in `src/modi-bot.ts`.

| Thema | Einfrieren und Auftauen | Schneeballvorrat |
|---|---|---|
| Vorbild | Freeze-Tag bzw. Ausscheiden mit Auftauen | Ein-Treffer-Schneeballmodi |
| Aufstellung | immer zwei Teams zu 4 oder 8 | jeder für sich oder zwei Teams |
| Treffer | wie sonst: 3 Wärmestufen, Kleidung fängt ab | ein Treffer schneit ein, keine Funde |
| Eingeschneit | bleibt es ohne Frist, bis ein Mitglied auftaut (5 s, wie in den großen Runden) | kommt nach 4 s zurück, 2,5 s geschützt |
| Bälle | wie Arena: Start 6, Formen 0,55 s, Funde | höchstens 3, Start 3; nur an den acht Schneehaufen (2,2 m, je Ball 0,45 s, ohne Taste); Fangen füllt den Beutel |
| Zählung | Durchgänge: Alle eines Teams eingeschneit, oder nach 120 s mehr Warme (sonst mehr Wärme samt Kleidung, sonst keiner). 4 s Pause, Seitenwechsel, alles neu | je Einschneien ein Punkt |
| Ende | 3 gewonnene Durchgänge, spätestens nach 7 (dann mehr Durchgänge, sonst mehr Treffer, sonst geteilt) | 4 min |

- **Bild und Karte:** Haufen aus Schneekugeln mit blauem Ring und blauer Raute darüber (`src/ui/Haufen.tsx`), auf der Karte weiße Rauten. Der Knopf „Formen“ fehlt im Schneeballvorrat.
- **Bots:** Bei „Einfrieren“ läuft das jeweils nächste Bot-Mitglied zum Eingeschneiten; am Ziel taut es auch weiter, wenn Fremde nah sind. Menschen zählen dabei nicht mit. Im Schneeballvorrat gehen sie leer zum nächsten Haufen (nicht zu einem mit Fremden daneben) und füllen ohne Gegenüber in 22 m ganz auf.
- **Netz:** Der Stand der Durchgänge reist im Rahmen (`view.arena.freeze`) und in der Übergabe der Raumleitung mit.

Geprüft in `test/modi.test.ts`, auch ganze Runden nur mit Bots. **Offen:** Balance mit Menschen (Bots brauchen für „Einfrieren“ etwa 4 bis 8 Minuten), Abnahme mit echten Geräten und VR-Brille.

### Völkerball

Seit 27.12.2026 (`voelkerball`, #2705), Link `#/welt/schneegestoeber?spielart=voelkerball`. Zahlen und Zonen in `src/modi.ts`, Durchgänge wie bei „Einfrieren“ in `src/frost.ts`, Seitenwechsel und Linien in `src/sim.ts`, Bots in `src/modi-bot.ts`.

| Thema | Regel |
|---|---|
| Feld | Wiese im Schneekessel (`voelkerwiese()` in `src/karten/arena.ts`: derselbe Kessel ohne Markt, großen Baum und Kleinteile in der Mitte). 18 m breit, ein Bach trennt zwei Hälften von je 11 m; dahinter je ein 4 m tiefer Außenstreifen |
| Teams | zwei zu viert oder acht (8 oder 16 Plätze), Seiten fest |
| Treffer | ein Ball genügt: Die Figur wechselt sofort in den Außenstreifen hinter dem Feld der anderen und ist 1,2 s geschützt. Niemand scheidet aus, niemand wird eingeschneit |
| Zurück | wer von außen jemanden im Feld trifft, kommt sofort ins eigene Feld zurück. Figuren außen kann man nicht treffen |
| Fangen | wie überall: kein Treffer, der Ball kommt in den Beutel |
| Bälle | Start 1, alle 3 s einer von selbst, höchstens 3; wer hinausgeht, hat mindestens einen. So liegt nirgends ein Ball, an den jemand nicht herankommt; „Formen“ gibt es nicht |
| Linien | Bach und Linien hält die Regel selbst ein (`keepInZone`), auch in der Vorhersage der Gäste |
| Durchgang | Feld der anderen leer, sonst nach 150 s das Team mit mehr Figuren im Feld, bei Gleichstand keiner |
| Sieg | drei gewonnene Durchgänge, spätestens nach sieben |

- **Netz:** Ob jemand im Feld oder außen ist, folgt allein aus Team und Lage (`isOuter`); Spielstand und Rahmen haben keine neuen Felder. Nur ein fliegender Ball merkt sich, ob er von außen kam (`Ball.outer`).
- **Bots:** bewerfen die nächste Figur im Feld (lieber eine, die wegschaut), gehen mit Ball nach vorn und ohne nach hinten, außen folgen sie ihrem Ziel an der Linie. Fangen und Ausweichen wie sonst.
- **Gemessen** (27.12.2026, je 10 reine Bot-Runden je Stufe mit 8 und 16 Plätzen): 1 bis 4 Minuten je Spiel (Mitte gut 2), keiner der 187 Durchgänge lief in die Zeit, beide Seiten gewannen etwa gleich oft (29 : 31), rund zwei Drittel der Hinausgeworfenen kamen wieder zurück, niemand kam länger als 1,6 s nicht vom Fleck.
- **VR:** dieselben Regeln und Anzeigen wie in den anderen Spielarten; nicht eigens geprüft.

Geprüft in `test/modi.test.ts`. **Offen:** Balance und Spieldauer mit Menschen, Abnahme mit echten Geräten und VR-Brille.

### Schlitten

`src/schlitten.ts` (rein), Zahlen im Block „Schlitten“ in `src/tuning.ts`.

- **Verteilung:** allein aus dem Startwert, 0,4 je Platz (6 bei 16, 13 bei 32), zuerst je Ort einer, dann an Wegen und lieber oben als unten. Vier von fünf Squads kommen im Lauf der Runde einem auf 60 m nahe. Sie stehen immer auf dem Gelände, nie auf oder in Bauten.
- **Auf- und Absteigen** mit der Kontexttaste in 2,2 m, wenn der Schlitten höchstens 3 m/s schnell ist; dazusteigen kann nur das eigene Squad. Der erste lenkt, der zweite kann werfen, fangen, formen und sich wärmen. Steigt der Lenker ab, rückt der Mitfahrer nach vorn.
- **Tempo:** Gefälle treibt an, höchstens 15 m/s (das Dreifache des Laufens in der Ebene); eben 9 m/s auf Wegen und 6,5 im Schnee, bergauf immer langsamer, ab 25 % Steigung steht er. Wald bremst bis 45 %. Gegen die Fahrtrichtung lenken bremst.
- **Rempler:** Ab 6 m/s mitten gegen Wand, Kasten, Baum oder Steilhang purzeln alle herunter und sind 1,2 s benommen (nicht laufen, nicht werfen). Das kostet **nie Wärme**. Wer etwas nur streift (die Mitte des Schlittens geht vorbei) oder langsam ist, gleitet vorbei oder bleibt stehen.
- **Niemand wird überfahren:** Vor Figuren und anderen Schlitten hält er an und schiebt nur sanft.
- Treffer und Sturm wirken wie zu Fuß. Wer eingeschneit ist, fällt ab; der Schlitten rollt aus und bleibt liegen, auch für andere.
- **Sicht:** Schlitten sieht man bis 150 m auch hinter Deckung (man hört die Kufen), wer darauf sitzt aber nur, wenn man die Figur selbst sehen könnte.
- Spur (14 s) und Schneestaub zeichnet jedes Gerät für sich; sie gehen nicht durchs Netz und verraten Bots nichts.

## Bots

Sie sehen nur die Sicht ihres Squads (`SquadView`): an einem erreichbaren Ort landen (bei bis zu vier Squads jedes an einem anderen, notfalls auf freiem Feld an der Route), sammeln, rechtzeitig in die Zone gehen, Bälle formen, mit Vorhalt werfen, fangen oder ausweichen, auftauen, Mützen einlösen. Steht jemand tiefer, werfen sie nach unten (seit 24.12.2026). Die Stufen unterscheiden sich in Reaktionszeit, Streuung, Wurfweite und Fang- bzw. Ausweichquote.

In und um Bauten (Rand 2,5 m) laufen sie auf einem 0,5-m-Raster mit Geschossen (`src/bau/wege.ts`): durch Türen, Rampen hinauf, zum Fund und wieder hinaus. Einen angesteuerten Fund behalten sie, bis er liegt oder weg ist. Ohne Schneeball und mit einer fremden Figur unter 30 m gehen sie höchstens 3 s hinter einen Baum, einen Kasten oder ins nächste Haus, dann 15 s nicht wieder (`coverFrom`, `mayHide`); Fenster und Türme besetzen sie nicht gezielt.

Auf Karten mit Höhen suchen sie ihren Weg auf einem 20-m-Raster (`src/nav.ts`, A* mit Laufzeit als Kosten): Steilhänge sind gesperrt, Wege günstiger. `welt3d/src/nav` passt dafür nicht, es rechnet mit ganzzahligen Höhenstufen und ohne Steigungskosten. Einen Gleitschirm nutzen sie, wenn er sie ihrem Ziel deutlich näher bringt. Bäume nutzen sie nur als solche kurze Deckung; die Wegsuche kennt sie nicht, weil man an einem Stamm vorbeigleitet.

Außerhalb des nächsten Sturmkreises rennen sie. Springen und ducken tun sie noch nicht.

Damit sie nicht zwischen zwei Zielen hin und her laufen (so sahen die früher „festhängenden“ Figuren aus), gilt: Wer zum nächsten Kreis aufbricht, läuft bis auf 65 % seines Radius; Funde und Mützen, von denen es gleich zurück in die Zone ginge, bleiben liegen; zur Leitfigur schließen sie ab 25 m auf und bleiben bis 12 m dran; 1,5 m vor dem Ziel bleiben sie stehen.

Gegen echtes Festhängen (seit 23.12.2026): Ein zufälliges Streifziel liegt nie im Steilhang oder in einem Bauwerk (`standable` in `src/nav.ts`), und wer es nach langem Laufen nicht erreicht, nimmt ein neues (`targetLeft`). Wer 8 s laufen will und keine 4 m weit kommt (`jammed`), lässt den Fund liegen, der ihn hielt, vergisst Ziel und Weg und geht zuerst Schritt für Schritt 10 bis 25 m ins Freie (`breakFree`, `wayOut`); 20 s lang läuft er dann auch nahe Ziele über die Wegsuche an. Kommt jemand beim Werfen nicht näher an eine fremde Figur heran (Wand, Fenster), geht er 8 s lang außen herum.

Einen Schlitten holen sie aus bis zu 140 m, wenn die Fahrt samt Umweg mindestens 3 s spart (`ridePlan`), meist auf dem Weg in den nächsten Kreis. Mit dem Hörnerschlitten warten sie bis 4 s auf Mitglieder in der Nähe. Vor Fremden unter 18 m, bei einem eingeschneiten Mitglied, am Ziel und wenn es nicht vorangeht, steigen sie ab. Einen Schlitten, der an seiner Stelle nicht loskam, versucht derselbe Bot dort nicht noch einmal (`duds`).

## Darstellung und Leistung

`src/gelaende.ts` (rein) und `src/ui/Terrain.tsx`: Kacheln in einem Viererbaum, 800 m in der Ferne bis 50 m vor den Füßen, alle mit 20 × 20 Feldern (Gitterweite 40 bis 2,5 m). Die groben Kacheln stehen von Anfang an und sind zugleich das Übersichtsnetz für Flug und Ferne; geteilt wird, wenn eine Kachel näher ist als das 0,75-Fache ihrer Kantenlänge, und erst, wenn alle vier Kinder fertig sind; darum entstehen keine Löcher. Anders als in Mutschelbach (feste 64-m-Kacheln) bleibt so die Zahl der Zeichenaufrufe klein. Farben nach Höhe, Steigung, Wald, Wegen und Orten; die Bäume aus den Regeln bis 260 m um die Kamera (im Flug 320 m) als ein Satz Kegel, höchstens 1100. Die Tannen der flachen Graukarte bleiben reiner Schmuck. Sichtweiten in `SICHT`. Das Bild der Minikarte entsteht beim Start aus dem Höhenfeld.

Figuren kosten am meisten Zeichenaufrufe. Deshalb sind nur die fünf nächsten zur Kamera (die eigene immer) ausführliche Figuren (`FULL_RIGS`), alle übrigen vier Klötzchen aus einem gemeinsamen Netz; Ringe, Schneemänner, Gleit- und Regenschirme, Treffer-Belag und der nächste Sturmkreis sind je ein Netz. Im Haut-Netz von `figur3d` kostet das Gesicht einen Zeichenaufruf statt sechs (gilt für alle Welten ohne Umriss).

Gemessen am 22.12.2026 mit `renderer.info` (`__schneegestoeber.leistung()`), Rechner ohne Grafikkarte; Richtwert der Quest: 100 Aufrufe, 150 000 Dreiecke. „16 Figuren“: alle vor die eigene gestellt, Sturm weit weg; „alles“ zusätzlich Funde, Mützen, Bälle, Wall, Wolke, Ballon, Zeichen, Glöckchen und Schneemänner.

| Lage (1280 × 720) | Aufrufe vorher | Aufrufe jetzt | Dreiecke jetzt |
|---|---|---|---|
| Talmühle, 16 Figuren | 188 | 73 | 45 000 |
| Bad Urach, 16 Figuren | 237 | 72 | 45 000 |
| Ruine Hohenurach, 16 Figuren | 235 | 75 | 54 000 |
| Dieselben drei mit „alles“ | – | 88–94 | 53 000–62 000 |
| An Bord des Luftschiffs | 70–81 | 71 | 72 000 |
| Gleitflug / kurz danach | 95 | 64 | 45 000 |
| Wald am Hang (Bäume als Deckung) | – | 67–69 | 53 000 |
| Handy hochkant (390 × 844), 16 Figuren | – | 55–60 (vor dem gröberen Gelände gemessen) | 25 000–37 000 |

Mit 32 Figuren, alle vor die eigene gestellt (22.12.2026, ohne Funde und Bälle im Übermaß; 1280 × 720 / 390 × 844):

| Lage | Aufrufe | Dreiecke |
|---|---|---|
| Graukarte, Mitte | 74 / 57 | 50 000 / 31 000 |
| Talmühle | 68 / 57 | 65 000 / 52 000 |
| Bad Urach | 71 / 60 | 72 000 / 59 000 |
| Ruine Hohenurach | 86 / 57 | 75 000 / 58 000 |

Mit den Bauten (23.12.2026, 1280 × 720, alle Figuren vor die eigene gestellt). Jeder Ort ist ein Netz mit Farben je Ecke, dazu ein zweites für den Zierrat bis 110 m:

| Lage | 16 Figuren: Aufrufe / Dreiecke | 32 Figuren: Aufrufe / Dreiecke |
|---|---|---|
| Bad Urach, Straße | 68 / 64 000 | 72 / 70 000 |
| Bad Urach, auf dem Turm | 73 / 67 000 | 75 / 73 000 |
| Ruine, Hof (nach Norden / Süden) | 67 / 63 000 · 70 / 65 000 | 69 / 61 000 · 67 / 64 000 |
| Ruine, auf dem Bergfried | 75 / 71 000 | 72 / 69 000 |
| Vor der Höhle | 67 / 56 000 | 73 / 63 000 |
| Wald am Hang | 71 / 58 000 | 72 / 64 000 |
| Freies Feld | – | 69 / 62 000 |

Ohne aufgestellte Figuren: am Wasserfall 60 / 52 000, in Haus, Scheune und Höhle 55–65 / 51 000–62 000, freies Feld mit 16 Plätzen 63 / 54 000; Handy hochkant 42–48 / 34 000–46 000. Zusätzlich mit „alles“ (Bälle, Wolken, Ballon …) ist es an den neuen Orten nicht gemessen.

Mit Möbeln, dunkleren Innenräumen und aufgeschnittenen Bauten (23.12.2026, höchster Wert aus zwei Sekunden, Bots danach in Bewegung):

| Lage | ohne aufgestellte Figuren, 1280 × 720 | 32 Figuren vor der eigenen, 1280 × 720 | Handy hochkant, ohne aufgestellte Figuren |
|---|---|---|---|
| Bad Urach, Straße | 59 / 60 000 | 93 / 73 000 | 45 / 47 000 |
| Bad Urach, im Haus | 58 / 59 000 | 62 / 64 000 | 43 / 47 000 |
| Ruine, Hof | 60 / 57 000 | 91 / 82 000 | 44 / 39 000 |
| Turm, Plattform | 68 / 71 000 | – | 49 / 53 000 |
| Höhle | 60–62 / 55 000–58 000 | – | 47 / 42 000 |

Mit Schlitten (23.12.2026, höchster Wert aus etwa fünf Sekunden; alle 32 Figuren und 13 Schlitten vor die eigene gestellt): Bad Urach, Straße 94 / 89 000, Ruine, Hof 97 / 76 000, Handy hochkant 78 / 69 000 und 79 / 64 000. Beide Bauarten und die Spur sind je ein Netz mit Instanzen (`src/ui/Schlitten.tsx`), zusammen höchstens drei Aufrufe. Auf der Fahrt 57–68 / 63 000. Der Abstand zu 100 Aufrufen war damit klein (seither zusammengelegt, siehe unten).

**Zusammengelegt (23.12.2026).** Die Aufteilung je Aufruf zeigte: Den größten Teil kostete nicht das Dorf, sondern das Gelände (28 bis 42 Kacheln, jede ein Aufruf) und die Sturm- und Grenzwände (10, weil three.js durchsichtige Flächen mit zwei Seiten doppelt zeichnet). Jetzt ist je ein Aufruf:

- das ganze Gelände (`TileSheet` in `src/ui/Terrain.tsx`): ein Grundriss als Instanzen; Höhe, Normale und Farbe je Eckpunkt liest der Schattierer aus einer Textur mit einer Zeile je Kachel (480 Zeilen, 8 MB). Eine neue Kachel lädt nur ihre Zeile hoch, unsichtbare Kacheln fallen wie bisher weg.
- die Sturmwand und die vier Grenzwände (`forceSinglePass`, `fenceGeometry`); die fernere der beiden wird zuerst gezeichnet.
- die Klötzchen der schlichten Figuren (bisher vier), Kästen samt Schneehauben, Flammen der Lagerfeuer, Wälle samt Paketen (je bisher zwei).

`test/grafiklast.test.ts` sichert Gelände und Grenzwände ab. Aufrufe / Dreiecke, 32 Plätze, 1280 × 720, eingefrorene Lage, gleiche Runde vorher und nachher:

| Lage | vorher | jetzt |
|---|---|---|
| Bad Urach, Straße | 61 / 65 000 | 23 / 65 000 |
| Bad Urach, im Haus | 60 / 63 000 | 23 / 62 000 |
| Turm, Plattform | 70 / 77 000 | 23 / 75 000 |
| Ruine, Hof | 64 / 70 000 | 21 / 68 000 |
| Höhle | 64 / 62 000 | 20 / 62 000 |
| Wasserfall | 66 / 59 000 | 22 / 59 000 |
| Wald am Hang | 64 / 61 000 | 17 / 59 000 |
| Schlitten am Weg / auf der Fahrt | 61 / 55 000 · 62 / 62 000 | 20 / 55 000 · 24 / 60 000 |
| An Bord des Luftschiffs | 69 / 62 000 | 26 / 56 000 |
| Straße, 32 Figuren und 13 Schlitten vor der eigenen | 78 / 71 000 | 39 / 71 000 |
| Ruine, ebenso | 82 / 77 000 | 36 / 77 000 |
| Turm, ebenso | 90 / 86 000 | 41 / 84 000 |
| Straße, dazu „alles“ | 88 / 87 000 | 38 / 82 000 |
| Ruine, dazu „alles“ | 91 / 82 000 | 46 / 82 000 |

Handy hochkant (390 × 844): Straße mit 32 Figuren 64 → 32, Ruine mit „alles“ 73 → 43; Graukarte mit „alles“ 86 → 52. Je nachdem, welche fünf Figuren gerade ausführlich sind, schwanken die Werte mit 32 Figuren um etwa zehn Aufrufe; der höchste gemessene nachher ist 52. Die Bildzeit auf dem Rechner ohne Grafikkarte blieb gleich (dort zählt die Füllrate, nicht die Zahl der Aufrufe); auf Handy und Brille ist sie weiter nicht gemessen. Luft nach unten bieten noch die ausführlichen Figuren (Muster und Zubehör je ein eigener Aufruf, `packages/figur3d`).

Der Schnitt zeichnet Vorder- und Rückseiten der Bauten; was das auf einem Handy an Füllrate kostet, ist nicht gemessen.

Die Spalte „vorher“ stammt für die 16 Figuren vom Stand mit Bäumen, aber vor dem Bündeln; die Werte an Bord und im Gleitflug aus der ersten Messung der Karte (höchster Wert damals 116 an der Talmühle). Bilder je Sekunde sind nicht gemessen; echte Handys und eine Brille stehen aus.

Karte „Lichtenstein“ (23.12.2026, 1280 × 720, 32 Plätze, Höchstwert über gut 3 s, Rechner ohne Grafikkarte; „mit 32“: alle übrigen Figuren vor die eigene gestellt):

| Lage | Aufrufe / Dreiecke | mit 32 |
|---|---|---|
| Vor dem Schloss | 26 / 72 000 | 55 / 80 000 |
| Schlosshof | 22 / 68 000 | 47 / 73 000 |
| Schlossturm, Plattform | 25 / 69 000 | 41 / 71 000 |
| Altan | 24 / 67 000 | 30 / 69 000 |
| Honau | 23 / 66 000 | 47 / 69 000 |
| Ruine Alter Lichtenstein | 24 / 58 000 | 42 / 60 000 |
| Olgahöhle | 23 / 64 000 | 29 / 64 000 |
| Echazquelle | 24 / 56 000 | 34 / 57 000 |
| Traifelberg | 20 / 59 000 | 28 / 59 000 |

An Bord des Luftschiffs waren es 26 bis 34 Aufrufe.

Karte „Achalm“ (23.12.2026, 1280 × 720, `__schneegestoeber.leistung()`; „mit 16“: 15 weitere Figuren vor die eigene gestellt, Höchstwert über gut 3 s, Rechner ohne Grafikkarte):

| Lage | Aufrufe / Dreiecke | mit 16 |
|---|---|---|
| Gipfel mit Turm | 31 / 52 800 | 42 / 58 500 |
| Burgreste | 28 / 53 300 | 40 / 57 900 |
| Plattform des Turms | 24 / 52 400 | 42 / 59 100 |
| Gasthof | 29 / 54 800 | 41 / 59 000 |
| Hof am Scheibengipfel | 23 / 51 400 | 40 / 54 500 |
| Ortsrand Eningen | 21 / 43 000 | 37 / 49 000 |
| Schafstall mit Pferch | 34 / 59 200 | 46 / 63 400 |
| Zwei Schlitten am Schafstall | 37 / 55 200 | 49 / 60 000 |

## Klänge

Zehn eigene Klänge (Auswahl Cornelius, 23.12.2026), Katalognamen `sg-…` in `packages/ui/src/audio/catalog.json`, Dateien nur im privaten Klang-Repo. Alles kommt aus dem Vergleich zweier Rahmen der eigenen Sicht (`src/ui/store.ts`), die Regeln wissen nichts davon.

| Klang | Wann |
|---|---|
| `sg-wurf` | Ein neuer Ball des eigenen Squads (oder Teams) fliegt; wer geworfen hat, steht nicht im Rahmen |
| `sg-treffer` | Ein Ball zerplatzt an einer Figur: selbst getroffen laut, eigener Treffer leiser, fremde am leisesten; auch bei Wärmeverlust durch Kälte. Beim Fangen nicht |
| `sg-einschneien` | Eigene Figur; leiser Mitglieder des Squads, am leisesten Verbündete und sichtbare Fremde bis 40 m |
| `sg-auftauen` | Eigene Figur oder von ihr aufgetautes Mitglied; leiser, wenn andere im Squad auftauen |
| `sg-warmreiben` | Einmal zu Beginn von Auftauen (helfend oder selbst) und Einlösen einer Mütze |
| `sg-landen` | Eigene Figur setzt nach dem Gleitflug auf |
| `sg-schlitten-stopp` | Einmal, wenn die eigene Fahrt endet: angehalten, abgesprungen oder heruntergepurzelt. Vom stehenden Schlitten klingt das Absteigen wie ein Schritt |
| `sg-schlitten-fahrt` (Schleife) | Eigene Figur auf fahrendem Schlitten, lauter mit dem Tempo; still, wenn die Runde angehalten ist |
| `sg-sturm` (Schleife) | Ab 60 m vor dem Rand der sicheren Zone, im Sturm am lautesten; nicht während der Suchzeit |
| `sg-lagerfeuer` (Schleife) | Bis 25 m vom nächsten Lagerfeuer |

Die Lautstärken der Schleifen rechnet `loopLevels` (`src/ui/ambience.ts`), nachgeführt zehnmal je Sekunde über `SoundPlayer.setLoop` (`packages/ui/src/audio/sound.ts`; Rückrufe `onSoundLoop` und `onSoundPreload` in `apps/web/src/lib/worlds.ts`). Sie verstummen an Bord, als Eule, am Rundenende, beim Verlassen und bei verborgenem Reiter und folgen den Ton-Einstellungen. Vorab geladen werden nur die sieben kurzen Klänge, die Schleifen (rund 820 KB) erst beim ersten Ton. Test: `test/klang.test.ts`.

## Schnittstelle

`createRound(Optionen)`, `stepRound(Stand, Eingaben)`, `viewFor(Stand, Squad)`, `roundResult(Stand)`, `createBots(Stand)`, `botInputs(Stand, Bots)`, `playBotRound(Stand)`, `RoundHost` (`src/net.ts`). Oberfläche in `src/ui/` (Einstieg `worldUi`), HUD als Daten in `src/hud.ts`.

## Netz

Eigene, schlanke Runde (`src/net.ts`, `src/ui/useRound.ts`) statt `useMatch`/`StratGame`: Die Strategie-Spiele setzen zwei feste Teams mit Teamwahl voraus, hier sind es bis zu 32 Squads ohne Teamwahl. Das Prinzip ist dasselbe.

- Nur die Raumleitung rechnet `stepRound` (20 Schritte je Sekunde). Gäste schicken gehaltene und einmalige Eingaben höchstens zehnmal je Sekunde, unveränderte nur alle 0,5 s; jede wird geprüft und wirkt nur auf die eigene Figur.
- **Vorhersage beim Gast** (`src/predict.ts`): Die eigene Bewegung rechnet der Gast mit denselben Regeln (`moveStep`) sofort mit. Eingaben sind nummeriert; jeder Rahmen quittiert die letzte (`Ack`), dann werden nur die offenen Schritte neu gerechnet. Kleine Abweichungen klingen weich aus, ab 4 m (`SNAP`) springt die Figur. Alle übrigen Figuren gleiten zwischen zwei Rahmen im gemessenen Rahmenabstand (`Track`). Die Leitung entscheidet weiter allein; Treffer, Fangen und Aufheben werden nicht vorhergesagt.
- **Schlitten im Rahmen:** Nummer, Art, Ort, Richtung, Tempo und Mitfahrende in drei Listen (vom eigenen Squad besetzte auf 1 cm, fremde fahrende und stehende auf 10 cm), damit ein fahrender nicht alle stehenden mitschickt; die Höhe rechnet der Gast aus dem Gelände. Der Übergabe-Stand enthält alle. Wer lenkt, rechnet den Schlitten mit `driveStep` voraus wie das Laufen; der Mitfahrer gleitet zwischen den Rahmen, weil er die Eingaben des Lenkers nicht kennt.
- **Stern statt Netz:** Gäste verbinden sich nur mit der Leitung (`MeshHostTransport`, Option `topology: 'star'`; die anderen Welten bleiben beim Netz). Mit 32 Geräten sind das 31 statt 496 Verbindungen. Angebot und Antwort tragen ihre Kandidaten gleich mit (`bundleCandidatesMs` in `packages/rtc`), denn der Raum lässt je Gerät nur 120 Vermittlungsnachrichten je Minute durch. Kommt eine Verbindung nach 15 s nicht zustande, versucht es die Leitung bis zu dreimal neu. Mit dem Raumnachweis (`iceProof`) gibt der Server auch Umweg-Adressen (TURN) heraus, wenn er welche hat; ohne sie liefe ein öffentlicher Raum ganz über den Raum-Server.
- Jedes Mitglied bekommt nur die Sicht seines Squads als gepackten Rahmen (unter 8000 Byte, notfalls mit weniger Funden und Bällen), direkt zehnmal je Sekunde. Alle zwei Sekunden geht ein ganzer Rahmen hinaus, dazwischen nur geänderte Felder (`FrameWriter`, `FrameReader`); Fremde ab 90 m Entfernung werden 2,5-mal je Sekunde aufgefrischt. Mitglieder eines Squads teilen sich die berechnete Sicht. Staut sich die Leitung zu einem Gast, fällt ein Rahmen aus.
- Ohne direkte Verbindung geht es über den Raum-Server. Er lässt der Leitung zehn Ereignisse je Sekunde; sie nutzt höchstens neun (`ServerMeter`), davon acht für Rahmen aller Betroffenen zusammen. Zuerst bekommt, wer Fremde in der Nähe hat, zuletzt, wer ausgeschieden ist (`SlowLane`).
- Die Aufstellung geht ohne Spielfiguren ins Netz (mit 32 wäre sie größer als eine Nachricht); jedes Gerät kennt die Figuren aus dem Raum.
- Squads entstehen nach der Beitrittsreihenfolge; freie Plätze spielen Bots. Wer geht, wird von einem Bot übernommen; wer dazukommt, übernimmt eine Bot-Figur.
- Übergabe: Etwa alle 5 bis 8 s (über den Raum-Server bis 12 s) geht der Stand in Teilen an höchstens vier mögliche Nachfolger (`heirsOf`): die ersten im Raum und die mit der kleinsten Kennung. So weit springt die Runde beim Wechsel zurück. Verlässt die Raumleitung den Raum, rechnet die nächste weiter (fliegende Bälle und Zeichen gehen verloren).

### Gemessen mit 32 Plätzen

`node scripts/schneegestoeber-netz.mjs <Karte> 32 <Squad-Größe>`, ganze Bot-Runde, alle 31 übrigen als Gäste gerechnet, 22.12.2026 (Rechner mit 4 Kernen, kein Handy):

| Kennzahl | Uracher Kessel allein / zu viert | Graukarte allein / zu viert | vorher |
|---|---|---|---|
| Schritt mit allen Bots, Mittel / 99 % / höchstens | 0,23 / 1,5 / 85 ms · 0,39 / 2,0 / 49 ms | 0,19 / 1,6 / 4 ms · 0,20 / 1,6 / 9 ms | 0,1–0,7 / 2,5 / 147 ms (ganze Karte) |
| Sichten und Rahmen für 31 Gäste, Mittel / höchstens | 2,4 / 11 ms · 2,7 / 11 ms | 2,0 / 11 ms · 2,6 / 9 ms | 0,6–5,4 / 16 ms |
| Rahmen, Mittel / höchstens | 339 / 2228 · 651 / 4021 Byte | 347 / 2245 · 546 / 3958 Byte | 1270–2730 / 3730 Byte |
| Ein Gast empfängt | 3,4 · 6,5 kB/s | 3,5 · 5,5 kB/s | 13–27 kB/s |
| Die Leitung sendet (mit Übergabe-Stand) | 124 · 221 kB/s, Spitze 241 · 308 | 127 · 188 kB/s, Spitze 188 · 300 | 390–850 kB/s ohne Stand |

Mit den Bauten (23.12.2026, gleicher Aufruf; vorher → nachher am selben Tag auf demselben Rechner): Rahmen im Mittel 345 → 326 Byte allein und 662 → 562 zu viert, höchstens 2246 → 2217 und 4061 → 4023; ein Gast empfängt 3,4 → 3,3 und 6,6 → 5,6 kB/s; Übergabe unverändert sechs Teile und knapp 5 kB/s. Der Schritt mit allen Bots dauert länger: 0,19 → 0,31 ms und 0,32 → 0,48 ms im Mittel. Es ist je eine Runde; ein Teil der Unterschiede ist Zufall des Verlaufs.

Mit Schlitten (23.12.2026, je eine Runde, allein / zu viert): Rahmen im Mittel 303 / 508 Byte, höchstens 2302 / 4179 (vorher 325 / 502 und 2217 / 4023); ein Gast empfängt 3,0 / 5,1 kB/s, die Leitung sendet 116 / 180 kB/s mit Übergabe, weiter sechs Teile je Stand. Schritt mit allen Bots im Mittel 0,25 / 0,38 ms.

Mit Spielarten (23.12.2026, `… <Karte> <Plätze> <Squad-Größe> <Spielart> <Menschen>`, je eine Runde, Uracher Kessel; Grenze je Rahmen 8000 Byte):

| Aufbau | Rahmen Mittel / höchstens | Gast empfängt | Leitung sendet | Übergabe |
|---|---|---|---|---|
| Klassisch, 32, allein / zu viert | 303 / 2302 · 508 / 4179 Byte | 3,0 · 5,1 kB/s | 116 · 180 kB/s | 6 Teile |
| Kurze Runde, 32, allein / zu viert | 352 / 2716 · 680 / 4219 | 3,5 · 6,8 | 130 · 232 | 7 |
| Gemeinsam, 16, 4 Menschen | 568 / 3864 | 5,7 | 26 | 4 |
| Gemeinsam, 32, 8 Menschen | 820 / 4250 | 8,2 | 79 | 6 |
| Gemeinsam, 32, 24 Menschen | 1036 / 4903 | 10,4 | 259 | 7 |

In „Klassisch“ hat der Rahmen keine neuen Felder. Verbündete stehen gepackt darin, ferne seltener aufgefrischt. Die Übergabe trägt Spielart und Team. Mit zwei Browsern und vier Statisten am lokalen Server geprüft: Der Gast sieht die gewählte Spielart, beide sind im selben Team, und nach dem Weggang der Leitung läuft die gemeinsame Runde weiter.

Achalm mit 16 Plätzen (23.12.2026, je eine Runde, alle als Gäste gerechnet, allein / zu zweit / zu viert): Rahmen im Mittel 313 / 445 / 643 Byte, höchstens 2138 / 2606 / 3874; ein Gast empfängt 3,1 / 4,4 / 6,4 kB/s, die Leitung sendet 58 / 78 / 107 kB/s, Übergabe drei bis vier Teile.

Ein Nachfolger empfängt zusätzlich knapp 5 kB/s (sechs Teile je Stand). Der höchste Wert je Schritt ist ein einzelner Aussetzer, vermutlich beim ersten Aufbau des Wegrasters.

Im Browser (`node scripts/schneegestoeber-netz-probe.mjs`, lokaler Server, echtes WebRTC, alles auf einem Rechner):

| Aufbau | Ergebnis |
|---|---|
| Leitung + 2 Browser + 29 leichte Gäste ohne 3D-Bild (32 Menschen) | 31 von 31 direkt verbunden, alle abgesprungen, je 10,1 Rahmen/s, Leitung 19,9 Schritte/s und 96 kB/s |
| Leitung + 7 Browser, davon einer im Rückfall, + 24 Statisten nur über den Raum-Server | 8 von 8 Browsern abgesprungen; über den Server zusammen etwa 3,5 Rahmen/s für die Statisten, also nur alle 7 bis 10 s einer – ein so voller Raum ohne direkte Verbindung ist **nicht spielbar** |
| Leitung + 5 Browser, alle im Rückfall | läuft, alle abgesprungen, die Runde rückt bei jedem vor; Rahmen je Gast nicht gezählt, rechnerisch 1 bis 1,6 je Sekunde |
| Weggang der Leitung in allen Läufen | die nächste übernimmt, 32 Figuren bleiben, alle bekommen weiter Rahmen |

## Steuerung

| Handlung | Tastatur und Maus | Controller | Finger |
|---|---|---|---|
| Laufen, Umsehen | W A S D; rechte Taste ziehen oder Zeiger fangen, Komma/Punkt | linker, rechter Stick | Stick, Wischen |
| Kamera näher, weiter, Ich-Ansicht | Mausrad | – | zwei Finger |
| Rennen | Umschalt | L3 | Stick ganz drücken |
| Springen | Leertaste | A | Springen-Knopf |
| Ducken | Z | B | – |
| Bauchrutschen | beim Rennen Z drücken | beim Rennen B drücken | – |
| Hechtsprung | X | X | – |
| Kante greifen, hochziehen | im Sprung gegen die Wand; hochziehen geht von selbst oder mit Leertaste | dasselbe mit A | im Sprung gegen die Wand, Hochziehen von selbst |
| Kante oder Leiter loslassen | X oder Z, Stick zurück | X oder B | Stick zurück (Kante) |
| Leiter hinauf, hinunter | zur Wand hin, von ihr weg | Stick | Stick |
| Werfen | Linksklick, F | RT | Werfen-Knopf |
| Fangen | Q, Rechtsklick | RB, oder LT, wenn nichts zu benutzen ist | Fangen-Knopf |
| Aufheben | von selbst beim Darüberlaufen | von selbst | von selbst |
| Tauschen (Beutel voll), Auftauen, Mütze einlösen | R, H | LT | Knopf in der Meldung |
| Auf den Schlitten, wieder herunter | R, H | LT | Knopf in der Meldung (beim Fahren auch Benutzen-Knopf) |
| Schlitten lenken (nach hinten bremst) | W A S D | linker Stick | Stick |
| Schneeball formen | R, T, Leistenplatz | Steuerkreuz hoch | Leistenplatz, Beutel |
| Platz ablegen | C, Beutel | Beutel | Beutel |
| Platz der Leiste benutzen | 1–6 nimmt, noch einmal wendet an | LB blättert, Steuerkreuz rechts nimmt den Platz | Platz antippen |
| Zeigen | V, Leistenplatz | Steuerkreuz links | Beutel bzw. Karte antippen |
| Feste Sätze, Beutel, Karte | G, E, M | Steuerkreuz runter, Y, Select | Knöpfe |
| Absprung, Lenken | Leertaste, Lauftasten | A, linker Stick | Knopf in der Meldung oder Karte, Stick |
| Ziel oder Marke auf der großen Karte | anklicken | rechter Stick führt ein Fadenkreuz, A bestätigt | antippen |
| Als Eule das Mitglied wechseln | R, H | LT | Knopf in der Meldung, Benutzen-Knopf |

**Bewegung wie in den Welten (seit 24.12.2026, Etappe 1):** siehe die Zeile „Bewegung“ in den Regeln. Noch nicht: ein Ducken- und ein Hecht-Knopf für Finger (drei Daumenknöpfe sind das Höchste).

**Klettern, Hecht, Rutschen (seit 25.12.2026, Etappe 2):** Der Bewegungskern (`physik3d/character`) rechnet Hängen, Hangeln, Hochziehen, Leitern und Hecht; `src/klettern.ts` sagt ihm, wo Kanten und Leitern sind. Greifbar ist jede Oberkante 0,55 bis 1,3 m über den Füßen, wenn oben Platz zum Stehen ist, also mit Sprung bis etwa 3 m: Kisten, Wälle, niedrige Mauern, Dachkanten. Leitern stehen am Heuboden der Scheune und außen an der Rückwand des Turms bis auf die Plattform (`ladders` in `src/bau/saetze.ts`). Wer beim Rennen duckt, rutscht auf dem Bauch (bergab schneller, bis 12 m/s); wer aus der Luft mit gedrückter Duck-Taste landet, rollt. Beim Hängen, Klettern, Hechten und Rutschen wirft niemand, beim Hängen und Klettern ist auch Fangen, Aufheben und Benutzen gesperrt; ein Treffer lässt fallen. Hecht, Rolle und Rutschen machen klein wie Ducken. Eingeschneite können nichts davon. Bots klettern noch nicht (Etappe 4).

**Parcours (seit 25.12.2026, Etappe 3):** Jeder Ort der vier großen Karten hat, wo ebener Platz ist, einen Parcours, abwechselnd **Gerüst** und **Sprungturm** (`geruest`, `sprungturm` in `src/bau/saetze.ts`, gesetzt in einem zweiten Durchgang in `src/bau/orte.ts`, damit die übrigen Bauten bleiben, wo sie waren); im Schneekessel stehen je einer im Osten und im Westen. Das Gerüst hat drei Stufen (1,2 m, 2,8 m, 4,6 m: springen, dann Kante greifen), an der Rückseite eine Leiter und oben einen Balken zum Ausguck. Beim Sprungturm wirft eine Sprungfeder auf ein 3,4 m hohes Podest; daneben steht eine 4,4 m hohe Laufwand, an der man hinaufläuft (`run`) oder von der man sich abstößt. Oben liegen die besseren Funde. Sprungfeder, Laufwand, Kanten und Leitern wirken nur auf Menschen; Bots laufen außen vorbei, lassen Funde dort oben liegen (`aloft`) und niemand landet aus der Luft auf einem Parcours. Regeln, Sicht, Karte und 3D lesen dieselben Bauteile; `test/parcours.test.ts` geht jeden Weg mit den Schritten der Regeln. Die Graukarte hat nur Parcours, keine Häuser.

**Bergab werfen (seit 24.12.2026):** Man schaut bis −68° hinunter (`LOOK_DOWN` in `src/ui/controller.ts`), der Wurf geht immer 10° höher hinaus als der Blick, also bis −57°. Vorher begrenzte der Wurf-Baustein jeden Wurf auf waagerecht oder höher. Im gemeinsamen Baustein (`welt3d/light/throwable.ts`) ist die Untergrenze jetzt ein Wert (`ThrowParams.minPitch`, sonst weiter 0), den nur das Schneegestöber setzt. Beim Blick nach unten steigt die Kamera bis 77° über die Figur, damit man an ihr vorbei den Hang darunter sieht; unter einem Dach bleibt sie bei höchstens 52°. Runde und Bahnvorschau rechnen den Abwurf mit derselben Funktion (`launchFrom` in `src/sim.ts`), auch mit einem Eisball in der Hand; die Vorschau reicht jetzt bis zum Ende des längsten Flugs.

Gelenkt wird wie gelaufen, also in Blickrichtung; die Kamera steht beim Fahren weiter weg und dreht weich in Fahrtrichtung mit, außer man sieht sich gerade um. „Benutzen“ nimmt das Nähere von Fund und Schlitten, Helfen geht vor.

Am Controller zeigt der Rahmen der Leiste den Zeiger; was in der Hand ist, steht im Namen darüber. Leere Plätze werden übersprungen. Die ganze Runde mit dem Controller prüft `node scripts/schneegestoeber-controller-probe.mjs` nach dem Bauen (`PROBE_URL` nimmt einen laufenden Dev-Server, `--bilder <Ordner>` legt Bilder ab): Aufstellung, Karte, Absprung, Gleiten, Laufen, Werfen, Fangen, Hechten, Formen und Aufheben im Spiel; Leiste, von einer Kante jemanden rund 10 m tiefer treffen (Testlage `bergab`), Auftauen, Eule und Rundenende mit gestellten Lagen. Sie läuft nicht in der CI.

## Jugendschutz: Prüfliste

Siehe `docs/jugendschutz.md`, Abschnitt „Geprüft: Schneegestöber“.

## Prüfen

`corepack pnpm exec vitest run packages/worlds/schneegestoeber`. Die Controller-Probe geht in jeder Spielart alle Zeilen der Aufstellung hinunter und hinauf (`PROBE_BREITE`, `PROBE_HOEHE` für andere Bildgrößen). Im Browser: `window.__schneegestoeber.demo(Sekunden)` spult bei der Raumleitung vor (Bots spielen alle Figuren); `scripts/welten-bilder.mjs` nutzt das für das Vorschaubild. `window.__schneegestoeber.lage(name)` stellt bei der Raumleitung eine Testlage her (`LAGEN` in `src/lagen.ts`: Fangen, Treffer, Eingeschneit, Auftauen, Mütze, Feuer, Eule, Ende; an Schauplätzen `strasse`, `haus`, `oben`, `scheune`, `turm`, `ruine`, `bergfried`, `hoehle`, `eingang`, `wasserfall`, `wald`, `feld`; auf der Achalm `gipfel`, `aussicht`, `burg`, `gasthof`, `hof`, `ortsrand`, `pferch`; auf Lichtenstein `schloss`, `schlosshof`, `schlossturm`, `altan`, `honau`, `altburg`, `olgahoehle`, `quelle`, `traifelberg`; mit Schlitten `schlitten`, `fahrt`, `zuzweit`, `rempler`). Fahrregeln, Netz, Vorhersage und Bots auf Schlitten prüft `test/schlitten.test.ts`. Bauten in den Regeln prüft `test/orte.test.ts`, einzelne Häuser stellt `withBuilding` auf eine Prüfwiese.

## Kennzahlen der Bot-Runden

201 Runden mit 32 Figuren (je 67 allein, zu zweit, zu viert), Stufe mittel, Stand S0 (`node scripts/schneegestoeber-runden.mjs`, etwa 5 min):

| Kennzahl | Wert |
|---|---|
| Dauer allein / zu zweit / zu viert (Mittel) | 12,0 / 13,4 / 13,1 min |
| Kürzeste / längste Runde | 8,2 / 13,5 min |
| Genau ein Sieger-Squad | 201 von 201 |
| Ausscheiden durch den Sturm | 18 % |
| Rückkehren je Ausscheiden | 7 % |
| Siegquote je Squad nach Landeort (`hot` / `town` / `village`) | 5,8 / 5,9 / 4,9 % |

Damit keine Runde unter 8 Minuten endet, werfen die Bots absichtlich ungenau (Streuung 0,34 im Bogenmaß, erst ab 13 m bei „mittel“); mit genauen Bots waren Runden nach 6–8 Minuten vorbei. Die vorgegebenen Sturmzeiten bleiben. Viele Runden gehen jetzt bis zum Ende des Sturms; das ist mit Menschen neu zu messen. Im Test laufen nur 9 Runden (200 wären für die CI zu langsam).

**Bots werfen auch bergab** (24.12.2026, je 30 Runden, Stufe mittel, 16 Plätze, gleiche Startwerte vorher und nachher; „unterhalb“ = Ziel mindestens 2 m und ein Viertel der Entfernung tiefer):

| | Uracher Kessel | Achalm | Lichtenstein | Arena |
|---|---|---|---|---|
| Rundendauer, Mittel aus allein / zu zweit / zu viert (min) | 12,7 / 14,1 / 13,6 → 12,1 / 13,6 / 14,2 | 8,9 / 9,4 / 9,5 → 8,8 / 9,2 / 9,6 | 10,7 / 11,1 / 10,3 → 10,2 / 10,2 / 10,4 | fest 4 |
| Ausscheiden durch Sturm | 9,8 → 9,0 % | 21,4 → 21,6 % | 7,2 → 5,3 % | – |
| Würfe auf Ziele unterhalb, die treffen | 0,6 → 8,8 % | 1,1 → 10,7 % | 0,7 → 9,6 % | 1,7 → 11,8 % |
| Alle Würfe, die treffen | 8,2 → 9,3 % | 9,0 → 9,8 % | 8,2 → 9,6 % | 10,4 → 10,7 % |

Niemand hängt fest. Allein im Uracher Kessel (40 weitere Runden) sank das Mittel von 13,1 auf 12,3 min, die kürzeste Runde von 9,9 auf 6,8 min: Einzelne kurze Runden kommen jetzt häufiger vor.

### Spielarten

`node scripts/schneegestoeber-runden.mjs 30 <Stufe> uracher-kessel <Plätze> <Squad-Größe> <Spielart> <Menschen>`, je 30 Runden, 23.12.2026. Klassisch ist unverändert (16 Plätze: allein 12,9 min, zu viert 14,0 min, alle Werte wie unter „Mit Schlitten“).

Kurze Runde, Stufe mittel (Ziel: 7 bis 9 min im Mittel):

| Kennzahl | 8, allein | 8, zu viert | 16, allein | 16, zu viert | 32, allein | 32, zu viert |
|---|---|---|---|---|---|---|
| Dauer Mittel (min) | 7,4 | **6,4** | 8,0 | 7,1 | 8,1 | 8,0 |
| Kürzeste–längste (min) | 3,8–9,7 | 4,4–7,8 | 5,7–9,7 | 5,4–9,6 | 6,4–9,8 | 6,7–9,8 |
| Genau ein Sieger-Squad | 30 von 30 | 30 von 30 | 30 von 30 | 30 von 30 | 30 von 30 | 30 von 30 |
| Ausscheiden durch den Sturm | 3,8 % | 0 % | 2,4 % | 1,3 % | 1,4 % | 5,8 % |
| Rückkehr der früh Ausgeschiedenen | – | 3,1 % | – | 6,0 % | – | 13,3 % |
| Über 20 s nicht vom Fleck | 0 | 0 | 0 | 0 | 0 | 0 |

Gemeinsam gegen Bots, 16 Plätze (1 / 2 / 4 Menschen, gespielt von Bots der Stufe „mittel“):

| Stufe der Bot-Squads | Geschafft | Dauer Mittel (kürzeste–längste) | Über 20 s nicht vom Fleck |
|---|---|---|---|
| leicht | 77 / 77 / 77 % | 12,6 min (9,8–15,3) | 0 |
| mittel | 50 / 53 / 53 % | 11,9 / 12,0 / 12,1 min (10,3–14,0) | 0 |
| schwer | 30 / 30 / 30 % | 11,4 / 11,6 / 11,6 min (5,5–15,4) | 0 |

Die drei Zahlen liegen so dicht beisammen, weil bis vier Menschen immer dasselbe eine Squad spielt; hier unterscheidet sich nur, ob die Runde mit dem letzten Menschen früher endet. Über den Einfluss echter Mitspieler sagen sie nichts. Mit mehr Menschen (Stufe mittel, vor der letzten kleinen Korrektur gemessen): 16 Plätze mit 8 Menschen 60 %; 32 Plätze mit 4 / 8 / 12 / 16 / 24 Menschen 47 / 40 / 63 / 67 / 80 %. Mit 8 Plätzen und 4 Menschen 43 %, dabei kam eine von 240 Figuren einmal 32 s nicht vom Fleck.

### Feinschliff und Balance

23.12.2026, Stufe mittel, `node scripts/schneegestoeber-runden.mjs`, vorher → nachher mit denselben Startwerten. `ORTSZEIT=1` zählt je Ort Ausschnitte, Landungen und Laufzeit, `PLAN=0` überspringt die Anhebung der Plätze, `MENSCHEN=schwer` lässt die „Menschen“ stärker spielen.

Achalm, klassisch, je 60 Runden:

| Kennzahl | 8, allein | 8, zu zweit | 8, zu viert (nachher 16) | 16, allein | 16, zu zweit | 16, zu viert |
|---|---|---|---|---|---|---|
| Dauer Mittel (min) | 8,5 → 8,4 | 9,0 → 9,3 | 7,8 → 9,2 | 9,0 → 8,9 | 9,5 → 9,4 | 9,5 → 9,2 |
| Kürzeste (min) | 3,3 → 5,1 | 5,6 → 6,7 | 3,3 → 5,8 | 6,1 → 6,1 | 7,0 → 7,0 | 5,9 → 5,8 |
| Ausscheiden durch den Sturm | 20 → 11 % | 43 → 38 % | 34 → 33 % | 15 → 9 % | 33 → 21 % | 51 → 33 % |
| Squads, die an einem Stadtrand landen | 0 → 65 von 480 | 0 → 19 von 240 | 0 von 120 → 23 von 240 | 38 → 145 von 960 | 4 → 48 von 480 | 5 → 23 von 240 |

Die längste Runde bleibt bei 9,7 min, jede hat genau ein Sieger-Squad, niemand hing fest. Der Sturm-Anteil über alle Squad-Größen fällt mit 16 Plätzen von 32 auf 21 %, mit 8 Plätzen (allein und zu zweit) von 31 auf 23 %; zu viert bleibt er höher. Mit `tightFrom` 4 wären es nur noch 6 bis 10 % (30 Runden je Größe). Ein Stadtrand liegt nach 1 000 Startwerten so oft samt Umkreis im Ausschnitt: mit 8 Plätzen 0 → 42 %, mit 16 Plätzen 14 → 46 %, „Kurze Runde“ mit 16 Plätzen 0 → 42 %, mit 8 weiter 0 %; dabei kommen 388 bis 463 verschiedene Ausschnitte vor, keiner in mehr als 1,5 % der Runden. Weil die meisten Squads anderswo landen und der Sturm weiterzieht, bleiben trotzdem nur etwa 2 bis 6 % der Laufzeit an den Stadträndern (vorher unter 1 %).

„Kurze Runde“ auf der Achalm mit 16 Plätzen (30 → 40 Runden je Größe): 5,9 / 5,8 / 5,4 → 5,8 / 5,9 / 5,5 min, Sturm 13 → 12 %. Zu viert mit 8 Plätzen waren es vorher 4,7 min (kürzeste 1,7), jetzt spielt die Runde mit 16.

Gemeinsam gegen Bots, Team geschafft mit 1 / 2 / 3 / 4 Menschen:

| Aufbau | vorher | nachher |
|---|---|---|
| Uracher Kessel, 16 Plätze (80 → 100 Runden) | 56 / 58 / 59 / 59 % | 55 / 56 / 45 / 45 % |
| ebenso, „Menschen“ auf Stufe „schwer“ (60; nachher mit 3 und 4 Menschen 60 und 100) | 67 / 70 / 75 / 85 % | wie vorher / wie vorher / 55 / 71 % |
| Achalm, 16 Plätze (100) | 44 / – / – / 47 % | 45 / 47 / 44 / 45 % |

„Menschen“ sind hier Bots; das ist nur eine Näherung. Spielen sie wie „mittel“, war das Spiel mit drei oder vier Menschen kaum leichter als allein. Erst wenn die Menschen besser spielen als ihre Bot-Mitglieder, wächst der Vorteil mit ihrer Zahl. Deshalb startet das Team ab drei Menschen mit einem abgefangenen Treffer weniger; mit zwei weniger fiel die Quote auf 38 %. Unverändert sind 8 Plätze (48 % mit 1 wie mit 4 Menschen, 60 Runden) und 32 Plätze (43 % mit 1 und mit 4 Menschen, 60 und 40 Runden; ein Treffer weniger ergab dort 35 %).

Größere Teams, damals nicht geändert (je 40 Runden; Stand danach unter „Festhängen und volle Teams“): Uracher Kessel mit 16 Plätzen und 8 Menschen 58 %, mit 32 Plätzen und 8 / 12 / 16 / 24 Menschen 38 / 53 / 58 / 85 %; Achalm mit 8 / 12 Menschen 55 / 95 %. Ganz volle Teams (drei Viertel der Plätze) gewinnen also fast immer.

Gegenprobe: Uracher Kessel (16 Plätze) und Graukarte (32 Plätze), klassisch, je 10 Runden allein, zu zweit und zu viert: alle Kennzahlen vor und nach der Änderung gleich.

### Festhängen und volle Teams

23.12.2026, Stufe mittel, vorher → nachher mit denselben Startwerten. `AB=20` lässt das Skript bei einem späteren Startwert beginnen, so teilen sich lange Messungen in kurze Läufe.

Klassisch, allein, zu zweit und zu viert zusammen:

| Kennzahl | Lichtenstein, 16 | Lichtenstein, 32 | Uracher Kessel, 16 | Uracher Kessel, 32 | Achalm, 16 |
|---|---|---|---|---|---|
| Runden | 60 | 100 | 120 | 60 | 120 |
| Über 20 s nicht vom Fleck | 1 (39 s) → 0 | 3 (115 s) → 0 | 1 (36 s) → 0 | 0 → 0 | 0 → 0 |
| Genau ein Sieger-Squad | alle → alle | alle → alle | alle → alle | alle → alle | alle → alle |
| Dauer Mittel allein (min) | 10,4 → 10,6 | 11,1 → 11,0 | 13,0 → 13,0 | 15,0 → 15,1 | 9,0 → 9,0 |
| Dauer Mittel zu zweit (min) | 10,7 → 10,9 | 11,2 → 11,2 | 13,0 → 13,6 | 15,4 → 15,4 | 9,4 → 9,3 |
| Dauer Mittel zu viert (min) | 10,6 → 10,3 | 10,8 → 10,9 | 14,2 → 14,2 | 14,8 → 14,9 | 9,3 → 9,2 |
| Ausscheiden durch den Sturm | 8,5 → 8,1 % | 8,8 → 9,2 % | 12,5 → 13,8 % | 8,2 → 7,7 % | 26,4 → 26,5 % |

„Gemeinsam gegen Bots“, Uracher Kessel, 32 Plätze, 4 Menschen, 60 Runden: 2 Figuren (längstens 170 s) → 0, Team geschafft 43 → 48 %. Auch in den übrigen Runden der nächsten Tabelle hing nachher niemand fest. Die Ursachen waren verschieden: ein Streifziel in der Steilwand, ein Tritt am Steilhang, von dem es geradeaus nicht weiterging, und das Pendeln zwischen einem Fund genau an der Sichtgrenze (60 m) und dem Streifziel. `test/festhaengen.test.ts` stellt die Stellen nach.

Volle Teams (die „Menschen“ sind Bots der Stufe „mittel“, also nur eine Näherung), Team geschafft; je 40 Runden, mit * 80 nach der Änderung:

| Menschen / Plätze | Uracher Kessel | Achalm | Lichtenstein |
|---|---|---|---|
| 8 / 16 | 58 → 52 % | 52 → 50 % | 60 → 59 %* |
| 12 / 16 | 88 → 52 % | 95 → 52 % | 98 → 55 %* |
| 8 / 32 | 38 → 52 % | – | 35 → 44 %* |
| 12 / 32 | 52 → 60 %* | – | 48 → 40 %* |
| 16 / 32 | 58 → 68 % | – | 50 → 45 % |
| 20 / 32 | nicht gemessen → 55 % | – | nicht gemessen |
| 24 / 32 | 85 → 66 %* | – | 95 → 49 %* |

Bei 40 Runden schwankt eine Quote um rund ± 8 Punkte (eine Standardabweichung); bei 16 von 32 Plätzen hat sich am Ausgleich nichts geändert, der Unterschied dort kommt nur von den Bots und vom Zufall. Mit 1 bis 4 Menschen ist der Ausgleich unverändert, vorher → nachher (40 Runden): Uracher Kessel mit 1 / 2 / 4 Menschen 52 / 55 / 42 → 42 / 42 / 52 %, Achalm mit 4 Menschen 45 → 48 %, Lichtenstein mit 1 / 4 Menschen 55 / 52 → 58 / 42 %.

### Volle Teams weniger zäh und „Kurze Runde“ nachgemessen

24.12.2026, Stufe mittel. Bisher fing in vollen Teams jede Bot-Figur 13 bis 19 Treffer ab; jetzt höchstens 8, dafür werfen die Bots genauer und starten mit vollem Beutel. „Treffer“ sind Balltreffer (Kleidung und Wärme, von allen Seiten) bis zum ersten Einschneien einer Bot-Figur. Vorher 40 Runden, nachher 120 (Startwerte 0 bis 119), die kürzeste Runde ist deshalb nur grob vergleichbar:

| Menschen / Plätze, Karte | Geschafft | Treffer je Bot-Figur | Dauer Mittel (min) | Kürzeste (min) |
|---|---|---|---|---|
| 12 / 16, Uracher Kessel | 45 → 51 % | 17,1 → 10,0 | 13,0 → 11,3 | 10,1 → 6,2 |
| 12 / 16, Achalm | 52 → 57 % | 17,2 → 9,9 | 8,3 → 7,1 | 5,3 → 3,1 |
| 12 / 16, Lichtenstein | 50 → 58 % | 16,2 → 9,6 | 9,8 → 8,7 | 4,2 → 4,2 |
| 20 / 32, Uracher Kessel | 57 → 53 % | 15,7 → 10,0 | 13,7 → 12,4 | 7,1 → 6,5 |
| 20 / 32, Lichtenstein | 28 → 47 % | 14,3 → 9,6 | 10,7 → 9,5 | 8,1 → 2,2 |
| 24 / 32, Uracher Kessel | 68 → 57 % | 21,7 → 10,9 | 13,4 → 11,3 | 7,1 → 3,7 |
| 24 / 32, Lichtenstein | 48 → 49 % | 19,9 → 10,6 | 10,5 → 8,8 | 8,5 → 3,8 |

- Mit 120 Runden schwankt eine Quote um rund ± 5 Punkte, mit 40 um ± 8 (eine Standardabweichung).
- Andere Stufen (12 von 16, Achalm / Uracher Kessel, 40 Runden; 24 von 32, Uracher Kessel, 30 Runden): „leicht“ 92 / 85 / 87 %, „schwer“ 20 / 28 / 40 %. Nicht mit dem alten Ausgleich verglichen.
- Genauere Würfe schon ab dem Absprung beendeten einzelne Runden nach 1,5 bis 3 Minuten mit einer Niederlage. Deshalb gelten sie erst ab Sturmschritt 2. Eine Schleuder zum Start half kaum und ist nicht dabei.
- Unverändert sind alle Aufstellungen mit bis zu 16 von 32 und 8 von 16 Menschen; 4 von 16 im Uracher Kessel ergab vor und nach der Änderung dieselben Kennzahlen (17 von 40 geschafft). Dort lagen 16 von 32 bei 70 % (Uracher Kessel) und 42 % (Lichtenstein), 12 von 32 im Uracher Kessel bei 68 %.

Kurze Runde, allein / zu zweit / zu viert, je 40 Runden (mit 32 Plätzen je 30):

| Karte, Plätze | Dauer Mittel (min) | Kürzeste–längste (min) | Ausscheiden durch den Sturm | Über 20 s nicht vom Fleck |
|---|---|---|---|---|
| Uracher Kessel, 8 | 7,3 / 7,0 / 6,5 | 3,8–9,7 | 1,6 % | 0 |
| Uracher Kessel, 16 | 7,9 / 7,3 / 7,2 | 5,5–9,7 | 2,1 % | 0 |
| Uracher Kessel, 32 | 8,0 / 8,1 / 8,1 | 6,4–9,8 | 3,5 % | 0 |
| Lichtenstein, 16 | 6,9 / 6,9 / 6,7 | 5,4–8,0 | 10,1 % | 0 |
| Lichtenstein, 32 | 7,5 / 7,4 / 6,9 | 5,7–8,0 | 13,2 % | 0 |
| Achalm, 8 (zu viert 16) | 5,4 / 5,4 / 5,4 → 6,6 / 6,4 / 6,4 | 3,9–6,4 → 3,8–8,1 | 12,6 → 5,1 % | 0 → 0 |
| Achalm, 16 | 5,8 / 5,9 / 5,4 → 7,1 / 6,7 / 6,4 | 4,4–6,4 → 5,2–8,1 | 13,2 → 4,0 % | 0 → 0 |

Jede Runde hatte genau ein Sieger-Squad. Die Achalm lag unter 6 Minuten; ihre Sturmzeiten sind darum in der „Kurzen Runde“ 0,86- statt 0,66-fach.

### Achalm

Stand vor dem Feinschliff (Zahlen danach oben). `node scripts/schneegestoeber-runden.mjs 20 mittel achalm <Plätze> 1,2,4 <Spielart>`, je 20 Runden allein / zu zweit / zu viert, 23.12.2026:

| Kennzahl | Klassisch, 16 | Klassisch, 8 | Kurze Runde, 16 | Kurze Runde, 8 |
|---|---|---|---|---|
| Dauer Mittel (min) | 8,8 / 9,5 / 9,5 | 8,4 / 9,2 / 7,8 | 6,0 / 5,8 / 5,3 | 5,4 / 5,5 / 4,8 |
| Kürzeste–längste (min) | 7,2–9,7 | 3,7–9,7 | 4,3–6,4 | 1,7–6,4 |
| Genau ein Sieger-Squad | 60 von 60 | 60 von 60 | 60 von 60 | 60 von 60 |
| Ausscheiden durch den Sturm | 29,6 % | 32,3 % | 13,8 % | 10,7 % |
| Über 20 s nicht vom Fleck | 0 von 960 | 0 von 480 | 0 von 960 | 0 von 480 |
| Gefahren: Figuren / Squads | 14,1 / 14,6 % | 15,8 / 20,7 % | 6,5 / 7,7 % | 7,5 / 10,7 % |

„Gemeinsam gegen Bots“ mit 4 Menschen und 16 Plätzen: 20 Runden, 8,0 min (6,9–9,5), Team geschafft 7 von 20, niemand hing fest.

Der Sturm-Anteil ist in „Klassisch“ deutlich höher als im Uracher Kessel (5,3 % in 10 Runden je Squad-Größe am selben Tag). Eine Aufschlüsselung über je 12 Runden (allein und zu viert) zeigt: Er fällt fast ganz in den letzten Schritt, in dem sich der Kreis schließt; vorher kostet der Sturm kaum jemanden. Viele Bot-Runden enden also erst mit dem Sturm. Mehr Sturmzeit hätte den Anteil gesenkt, aber die Runden über 10 Minuten getrieben.

Der Uracher Kessel ist unverändert: 30 Runden klassisch mit 16 Plätzen und 10 kurze mit 32 ergaben vor und nach der Änderung dieselben Kennzahlen, `test/klassisch.test.ts` vergleicht Schritt für Schritt.

### Lichtenstein

`node scripts/schneegestoeber-runden.mjs <Runden> mittel lichtenstein <Plätze> <Squad-Größe> <Spielart>`, allein / zu zweit / zu viert, 23.12.2026:

| Kennzahl | Klassisch, 16 | Klassisch, 32 | Kurze Runde, 16 | Kurze Runde, 32 |
|---|---|---|---|---|
| Runden | 20 / 20 / 20 | 10 / 10 / 12 | 10 / 10 / 10 | 10 / 10 / 10 |
| Dauer Mittel (min) | 10,6 / 11,1 / 10,5 | 11,3 / 11,1 / 11,0 | 6,9 / 7,1 / 6,9 | 7,4 / 7,2 / 7,1 |
| Kürzeste–längste (min) | 8,8–11,6 | 9,7–11,6 | 5,3–8,0 | 6,0–8,0 |
| Genau ein Sieger-Squad | 60 von 60 | 32 von 32 | 30 von 30 | 30 von 30 |
| Ausscheiden durch den Sturm | allein und zu zweit 10,8 %, zu viert 13,6 % | 8,1 %, zu viert 9,6 % | 8,8 % | 12,6 % |
| Über 20 s nicht vom Fleck | 1 von 960 (22 s) | 3 von 1024 (längstens 115 s) | 0 von 480 | 0 von 960 |

Danach fiel eine Hütte neben dem Schloss weg; 24 weitere Runden klassisch mit 16 Plätzen (8 je Squad-Größe) bestätigten die Werte: 9,6 bis 11,6 min zu zweit und zu viert, Sturm 8,3 %, niemand hing fest, 6 Schlitten je Runde, 11 % der Figuren und 15 % der Squads fuhren, im Mittel 282 m weit. „Gemeinsam gegen Bots“ mit 4 Menschen und 16 Plätzen: nur 5 Runden, 9,1 min (8,2–10,1), Team geschafft 4 von 5.

Gegenprobe: Uracher Kessel und Achalm, klassisch, 16 Plätze, je 5 Runden allein und zu viert: Alle ausgegebenen Kennzahlen sind mit und ohne die neue Karte gleich.

### Mit Schlitten

Je 30 Runden, 23.12.2026, vorher → nachher:

| Kennzahl | 16, allein | 16, zu viert | 32, allein | 32, zu viert |
|---|---|---|---|---|
| Dauer Mittel (min) | 13,5 → 12,9 | 14,3 → 14,0 | 15,1 → 15,0 | 15,3 → 14,9 |
| Kürzeste–längste nachher (min) | 9,9–15,4 | 11,2–15,4 | 12,3–16,0 | 9,9–16,0 |
| Genau ein Sieger-Squad | 30 von 30 | 30 von 30 | 30 von 30 | 30 von 30 |
| Ausscheiden durch den Sturm | 4,7 → 4,0 % | 26,6 → 11,5 % | 4,9 → 4,4 % | 10,5 → 12,4 % |
| Rückkehr der früh Ausgeschiedenen | – | 6,0 → 10,7 % | – | 16,5 → 12,9 % |
| Über 20 s nicht vom Fleck | 0 → 0 | 0 → 0 | 0 → 0 | 1 → 0 |
| Gefahren: Figuren / Squads | 5,8 / 5,8 % | 20,6 / 48,3 % | 4,5 / 4,5 % | 9,3 / 22,1 % |
| Squads, die einem auf 60 m nahe kamen | 82 % | 76 % | 80 % | 89 % |
| Fahrten, Mittel | 31 zu 218 m | 129 zu 253 m | 53 zu 219 m | 130 zu 318 m |
| Rempler in 30 Runden | 14 | 54 | 12 | 32 |

Quoten aus 30 Runden schwanken stark. Belastbarer ist der Vergleich über je 60 Runden mit denselben Startwerten, einmal mit Bots, die nie fahren (Zwischenstand vor der schärferen Rempler-Regel): Ausscheiden durch den Sturm zu viert 26,0 → 20,5 % (16 Plätze) und 13,0 → 10,0 % (32), Rückkehr 8,3 → 16,2 % und 15,9 → 14,9 %. Mit 32 Plätzen hilft der Schlitten also wenig: Die meisten scheiden dort erst in Sturmschritt 5 und 6 aus, wenn der Kreis klein ist.

In 60 Runden allein mit 32 Plätzen (derselbe Zwischenstand) kamen drei von 1920 Figuren über 20 s nicht vom Fleck, eine 61 s. Alle waren zu Fuß und sind nie gefahren; der längste Fall drückte am Hang gegen einen Baum.

### Mit Möbeln und Landen auf Dächern

Je 30 Runden wie unten, 23.12.2026, vorher → nachher:

| Kennzahl | 16, allein | 16, zu viert | 32, allein | 32, zu viert |
|---|---|---|---|---|
| Dauer Mittel (min) | 12,9 → 13,5 | 14,1 → 14,3 | 14,7 → 15,1 | 14,7 → 15,3 |
| Kürzeste–längste nachher (min) | 10,5–15,4 | 9,7–15,4 | 12,2–16,0 | 11,7–16,0 |
| Genau ein Sieger-Squad | 30 von 30 | 30 von 30 | 30 von 30 | 30 von 30 |
| Ausscheiden durch den Sturm | 3,3 → 4,7 % | 23,3 → 26,6 % | 3,7 → 4,9 % | 7,1 → 10,5 % |
| Rückkehr der früh Ausgeschiedenen | – | 8,8 → 6,0 % (8 von 133) | – | 17,3 → 16,5 % |
| Über 20 s nicht vom Fleck | 0 → 0 von 480 | 0 → 0 von 480 | 0 → 0 von 960 | 1 → 1 von 960 (24 s) |

Die eine Figur saß nicht fest, sondern wich in der Hütte einem Fremden vor dem Fenster hin und her aus. Netz mit 32 Plätzen danach: Rahmen im Mittel 325 Byte (allein) und 502 Byte (zu viert), höchstens 2217 und 4023 Byte.

### Mit begehbaren Orten

`node scripts/schneegestoeber-runden.mjs 30 mittel uracher-kessel <Plätze> <Squad-Größe>`, je 30 Runden, 23.12.2026, vorher → nachher:

| Kennzahl | 16, allein | 16, zu viert | 32, allein | 32, zu viert |
|---|---|---|---|---|
| Dauer Mittel (min) | 13,8 → 12,9 | 14,3 → 14,1 | 15,4 → 14,7 | 15,4 → 14,7 |
| Kürzeste–längste nachher (min) | 9,7–15,4 | 11,1–15,4 | 12,3–16,0 | 11,5–16,0 |
| Genau ein Sieger-Squad | 30 von 30 | 30 von 30 | 30 von 30 | 30 von 30 |
| Ausscheiden durch den Sturm | 6,4 → 3,3 % | 25,7 → 23,3 % | 8,1 → 3,7 % | 21,4 → 7,1 % |
| Rückkehr der früh Ausgeschiedenen | – | 7,1 → 8,8 % | – | 18,4 → 17,3 % |
| Über 20 s nicht vom Fleck | 0 → 0 von 480 | 0 → 0 von 480 | 0 → 0 von 960 | 1 → 1 von 960 (51 → 22 s) |

In acht weiteren Runden mit 32 Plätzen (je vier allein und zu viert) war gut die Hälfte der Bots (134 von 256) mindestens einmal unter einem Dach und ein Viertel (63) in einem oberen Geschoss, auf einer Plattform oder Mauer; zusammen sind das gut 2 % ihrer Laufzeit. Bauten sind für Bots also Fundorte, kein Aufenthalt.

### 32 Plätze auf beiden Karten

`node scripts/schneegestoeber-runden.mjs 20 mittel <Karte> 32`, je 60 Runden, 22.12.2026:

| Kennzahl | Uracher Kessel, 2,8 × 2,8 km | Graukarte |
|---|---|---|
| Dauer allein / zu zweit / zu viert (Mittel) | 15,5 / 15,3 / 15,6 min | 11,8 / 13,4 / 13,1 min |
| Kürzeste / längste Runde | 11,7 / 16,0 min | 9,6 / 13,5 min |
| Genau ein Sieger-Squad | 60 von 60 | 60 von 60 |
| Ausscheiden durch den Sturm | 15 % | 17 % |
| Rückkehren je Ausscheiden | 1,3 % | 9,2 % |
| Siegquote `hot` / `town` / `village` / frei | 5,8 / 4,5 / 5,2 / 6,6 % | 6,2 / 7,3 / 3,9 / 3,6 % |
| Figuren, die über 20 s nicht vom Fleck kamen | 2 von 1920 (0,1 %), längstens 55 s | 0 von 1920 |

### Rückkehr mit dichteren Lagerfeuern

`node scripts/schneegestoeber-runden.mjs 30 mittel uracher-kessel <Plätze> <Squad-Größe>`, je 30 Runden, 23.12.2026. Ziel: Von den in Sturmschritt 1–3 Ausgeschiedenen kommen grob 5 bis 15 % zurück.

| Kennzahl | 16 Plätze, zu zweit | 16, zu viert | 32, zu zweit | 32, zu viert |
|---|---|---|---|---|
| Dauer Mittel (kürzeste–längste) | 14,3 (12,0–15,4) min | 14,3 (10,3–15,4) | 15,4 (11,7–16,0) | 15,4 (12,1–16,0) |
| Ausgeschieden in Sturmschritt 1–3 | 262 | 112 | 613 | 423 |
| davon, während noch jemand vom Squad da war | 74 | 37 | 173 | 189 |
| Mützen eingesammelt | 52 | 24 | 77 | 113 |
| Zurückgekehrt (Anteil an den Ausgeschiedenen) | 38 (14,5 %) | 8 (7,1 %) | 53 (8,6 %) | 78 (18,4 %) |

Zusammen 177 von 1410 (12,6 %), zu viert mit 32 Plätzen etwas über dem Ziel. Mit 109 Feuern waren es 9 bis 21 %, mit 31 noch 4 bis 12 % (dort ohne 32 Plätze zu viert). Die Bots holen Mützen jetzt bis 300 m weit (`CAP_REACH`), wählen ein Feuer in der Zone (`nearestFire`) und lösen ein nahes auch auf dem Weg in den nächsten Kreis noch ein (`FIRE_DETOUR`). Die Werte weiter unten stammen von vorher.

### Uracher Kessel

`node scripts/schneegestoeber-runden.mjs 30 mittel uracher-kessel` (16 Plätze, 90 Runden) und `… 4 mittel uracher-kessel 32` (12 Runden), 22.12.2026 mit Bäumen. Die Spalten mit 32 Plätzen stammen von der ganzen Karte, die seit der Etappe „Netz für 32“ keine Runde mehr nutzt:

| Kennzahl | 16 Plätze, 2 × 2 km | vorher | 32 Plätze, 6 × 5 km | vorher |
|---|---|---|---|---|
| Dauer allein / zu zweit / zu viert (Mittel) | 13,8 / 14,4 / 14,4 min | 13,8 / 14,6 / 13,9 | 17,3 / 17,3 / 17,3 min | 17,3 / 17,3 / 17,3 |
| Kürzeste / längste Runde | 10,3 / 15,4 min | 6,1 / 15,4 | 17,1 / 17,3 min | 17,2 / 17,3 |
| Genau ein Sieger-Squad | 90 von 90 | 90 von 90 | 12 von 12 | 12 von 12 |
| Ausscheiden durch den Sturm | 17 % | 17 % | 33 % | 39 % |
| Rückkehren je Ausscheiden | 0,5 % | 1,2 % | 0,8 % | 1,1 % |
| Siegquote `hot` / `town` / `village` / frei | 10,8 / 12,1 / 10,8 / 7,6 % | 12,0 / 10,2 / 10,7 / 9,9 | 5,3 / 8,0 / 4,5 / 2,4 % | 5,3 / 2,6 / 5,4 / 11,1 |
| Figuren, die über 20 s nicht vom Fleck kamen | 1 von 1440 (0,1 %), längstens 54 s | 48 (3,3 %) | 0 von 384 | 7 (1,8 %) |

Graukarte (201 Runden mit 32 Figuren) mit den neuen Bot-Regeln: 12,0 / 13,3 / 13,0 min, kürzeste 8,4, längste 13,5 min, 201 Sieger-Squads, niemand hängt fest, Rückkehren 8,3 %.

Die kurze Runde (6,1 min) entstand, weil die Route des Luftschiffs nur an ein oder zwei Orte reichte und alle vier Squads dort landeten.

## Etappen

S0–S2 sind nach Issue #2204 beschlossen; die Gliederung ab S3 ist ein Vorschlag, jede Etappe bekommt ein eigenes Issue.

| Etappe | Inhalt | Stand |
|---|---|---|
| S0 | Regelkern als reine Logik mit Bots, Tests und Bot-Runden | umgesetzt |
| S1 | Graukarte 1 × 1 km in 3D, Würfe treffen Figuren, Sturm sichtbar, HUD aus Bausteinen, bis 16 Plätze (auch online) | umgesetzt |
| S2 | Luftschiff, Absprung, Gleitflug, Zeigen in 3D, Auswahlrad, Eule, Glöckchen und Sprungfeder | umgesetzt |
| S3 | Ausrüstung mit Grafik und Klang (Sprung der Feder, Glöckchen-Köder) | Vorschlag |
| S4 | Online: Raumleitung rechnet, jedes Squad bekommt seine Sicht, Wiedereinstieg | umgesetzt, seit 22.12.2026 mit 32 Plätzen („Netz für 32“); offen: Tests auf echten Geräten |
| S5 | Squads in der Party, Auftauen und Rückkehr in 3D, Zuschauen nach dem Ausscheiden | Spielgefühl und Squad-Spiel umgesetzt (23.12.2026): Fortschrittsring, Fanghinweis, Balken und Schal am Schneemann, Lichtsäulen zu Mütze und Feuer, Wurf- und Helfen-Bewegung, Vorhersage für Gäste, dichtere Lagerfeuer; Squads nur mit Freunden im privaten Raum, freie Plätze füllen Bots |
| S6 | Geländekarte: „Uracher Kessel“ statt der Insel Kaltenau (Entscheidung 22.12.2026; im Auftrag „S4/S5 in klein“) | umgesetzt; seit 23.12.2026 mit begehbaren Häusern, Ruine, Höhlen und Wasserfall (Etappe „Orte“) |
| S7 | Touch, Controller und Leistung auf Handys | Bedienung umgesetzt (23.12.2026): ganze Runde mit Controller und mit Touch, Kamera und Licht in Innenräumen, Möbel, Landen auf Dächern; offen: Leistung und Spieltest auf echten Handys |
| S8 | Jugendschutz-Prüfung für Fremde, Namen und Zeichen | Vorschlag |
| S9 | Fahrzeuge (Schlitten) und größere Karte | Schlitten umgesetzt (23.12.2026): Rodel und Hörnerschlitten, online, Bots fahren mit; offen: größere Karte |
| – | Spielarten „Kurze Runde“ und „Gemeinsam gegen Bots“ | umgesetzt (23.12.2026); offen: Spieltest mit Menschen |
| S10 | Feinschliff, Balance mit Spieltests, Freischaltung in der Bibliothek | Vorschlag |

## Offene Punkte der Karte „Uracher Kessel“

- Auf der ganzen Karte liefen fast alle Runden bis zum Ende des Sturms; deshalb spielen auch 32 Plätze in einem Ausschnitt. Ob die Schlitten (S9) für die ganze Karte reichen, ist nicht gemessen.
- Höhlen und Wasserfall sind auf das Gelände gesetzt; echte Hohlräume im Berg bräuchten ein anderes Geländemodell.
- Keine Leitern, keine Türflügel; Innenräume sind nur über die Eckpunktfarben dunkler (keine eigenen Lichter).
- Beim Aufschneiden sieht man drinnen seitlich ins Freie, auch an Stellen, an denen eine Wand steht. Neben hohen Mauern bleibt eine dunkle Schnittkante im Bild.
- Auf Dächern landen Bots nur zufällig; sie nutzen sie nicht gezielt.
- Auf Türmen und an Fenstern sind Menschen im Vorteil, weil Bots solche Stellen nicht gezielt nutzen.
- Figuren jenseits der fünf nächsten sind schlichte Klötzchen ohne Gehbewegung.
- Die Bäume kosten beim Öffnen einmal Rechenzeit (auf dem Messrechner 0,3 s); auf Handys nicht gemessen.

## Offene Punkte der Karte „Achalm“

- Nur mit Bots gemessen, kein Spieltest mit Menschen; auf echten Handys und in der Brille nicht gemessen.
- Zu viert scheidet weiter jede dritte Figur durch den Sturm aus, zu zweit mit 8 Plätzen 38 % (siehe „Feinschliff und Balance“).
- Allein mit 8 Plätzen enden einzelne Runden schon nach gut 5 Minuten.
- Die Stadtränder von Reutlingen und Eningen sind mit je vier Häusern nur angedeutet. In der „Kurzen Runde“ mit 8 Plätzen kommen sie nie vor.
- Der Zaun des Pferchs ist ein geschlossener Bretterzaun, der am Hang in Stufen steht.

## Offene Punkte der Karte „Lichtenstein“

- Nur mit Bots gemessen, kein Spieltest mit Menschen; auf echten Handys, in der Brille und online mit mehreren Geräten nicht gemessen.
- Mit 16 Plätzen liegt die Mühle an der Echaz nie und Holzelfingen selten (höchstens jede zehnte Runde) im Ausschnitt, weil das Schloss immer dabei ist. Mit 32 Plätzen kommen beide vor.
- Einzelne Hangstücke sind begehbar, aber langsam.
- Die Olgahöhle ist wie die Höhlen im Uracher Kessel auf den Hang gesetzt; Honau und Holzelfingen sind mit wenigen Häusern nur angedeutet.

## Offene Punkte zu den Spielarten

- Die Siegquoten stammen nur von Bots; mit Menschen ist der Ausgleich neu zu messen, vor allem bei ganz vollen Teams (12 von 16 oder 24 von 32 Plätzen). Dort werfen die Bots ab Sturmschritt 2 genauer als sonst auf ihrer Stufe: Ob sich das fair anfühlt, ist offen.
- „Kurze Runde“ mit 8 Plätzen zu viert ist mit 6,4 min kürzer als gewollt: Es sind nur zwei Squads. Auf der Achalm ist das behoben (`rules.minSquads`), auf den beiden anderen Karten nicht.
- **Klemmen zwischen Wand und Tisch:** Im Turm kann eine Figur zwischen Wand und Tischplatte geraten; beide Bauteile schieben sie dann jeden Schritt ins jeweils andere zurück, und sie kommt nicht mehr heraus. Gemessen an einem Bot, für Menschen gilt dieselbe Rechnung. Das ist in allen Spielarten behoben (`unjam`); in „Klassisch“ verschob sich das Mittel der Rundendauer dadurch nur von 12,9 auf 13,0 min.
- In einem öffentlichen Raum wären bei „Gemeinsam gegen Bots“ auch Unbekannte ein Team. Das gehört zur offenen Entscheidung über private Räume (S8, `docs/jugendschutz.md`).
- Hochkant am Handy springt das Steuerkreuz eines Controllers unterhalb der Auswahlzeilen in die Reiterleiste statt zu „Los geht’s“; im Querformat stimmt die Reihenfolge.

## Offene Punkte zu den Schlitten

- Noch nicht von Menschen gefahren: Tempo, Lenkung und Kamera sind nur in Bildern und mit gestellten Eingaben auf einem langsamen Rechner ohne Grafikkarte geprüft, nicht auf Gefühl und Flüssigkeit.
- Aufsteigen und Rempler haben keinen eigenen Klang (Schritt im Schnee bzw. Bremsklang).
- Allein fahren Bots selten (rund 5 % der Figuren): Oft lohnt der Umweg nicht oder ein Fremder ist nahe.
- Der Mitfahrer sieht den Schlitten um etwa einen Rahmen verzögert.

## Offene Punkte zu 32 Plätzen

- Nur auf einem Rechner geprüft: keine echten Geräte, kein WLAN, kein Mobilfunk. Ob ein Handy als Leitung 32 Plätze trägt, ist nicht gemessen; Laptop oder Desktop sind die bessere Wahl. Die Leitung braucht bis etwa 3 Mbit/s im Upload.
- Ohne direkte Verbindung ist der Raum-Server der Engpass: acht Rahmen je Sekunde für alle zusammen. Bei vier Betroffenen sind das rechnerisch zwei je Sekunde und Gast, bei vielen reicht es nicht zum Spielen. TURN ist mit dem lokalen Server nicht prüfbar und bleibt am echten Server zu testen.
- Beim Wechsel der Leitung springt die Runde um einige Sekunden zurück.
- Läuft die Leitung in einem verborgenen Reiter, bremst der Browser ihre Uhr (wie bisher).
- Squads folgen der Beitrittsreihenfolge im Raum; eine Vermittlung von Fremden in gemeinsame Squads gibt es nicht (entschieden am 22.12.2026: nur Freunde, freie Plätze füllen Bots).

## Mit der VR-Brille (24.12.2026)

Einstieg: Runde in 2D aufstellen und starten, dann Weltmenü → Ansicht → „In VR betreten“. Man steht als eigene Figur in der Welt; eine neue Runde lässt die Sitzung laufen, „Zur Aufstellung“ und das Verlassen der Welt beenden sie. Regeln, Balance und Netzprotokoll sind unverändert: Aus der Brille kommt derselbe Wurf (Richtung, Steigung, Stärke) wie vom Bildschirm.

| Controller | Wirkung |
| --- | --- |
| Stick links | laufen (ganz gedrückt: rennen; ducken gibt es mit der Brille noch nicht), im Gleitflug und auf dem Schlitten lenken; drücken: feste Sätze |
| Stick rechts | links/rechts drehen (Schritte von 30°, auf Wunsch weich); hoch/runter durch die Leiste blättern, drücken nimmt den Platz |
| Abzug oder Griff rechts | halten nimmt einen Ball, im Schwung loslassen wirft ihn |
| Abzug rechts, ruhig losgelassen | gerader Wurf mit voller Kraft entlang des Strahls (die Punkte zeigen die Bahn) |
| Griff rechts, ruhig losgelassen | Ball zurückstecken |
| Abzug links | benutzen: aufheben, auftauen, einlösen, auf- und absteigen; als Eule das nächste Mitglied |
| Griff links | zeigen |
| A / B / X / Y | Absprung und springen / fangen / formen / Beutel |

- **Wurf aus der Hand** (`src/brille.ts`, reine Rechnung mit `test/brille.test.ts`): schnellste Bewegung der Hand in den letzten 0,15 s, gemessen im Raum der Brille, damit Laufen und Drehen nicht mitzählen. Unter 1,5 m/s ist es kein Schwung, ab 6 m/s volle Kraft. Schwung und Strahl werfen auch bergab (bis −57°); fällt die Hand beim Wurf nur leicht ab (bis 9°), bleibt er waagerecht, ab 26° gilt genau die geführte Richtung.
- **Bequemlichkeit:** Nichts dreht oder kippt den Blick, auch nicht beim Lenken des Schlittens; im Gleitflug und auf dem Schlitten dunkeln die Ränder ab (abschaltbar), weite Sprünge werden kurz überblendet. Als Eule schwebt man 8 m hinter dem Mitglied.
- **Tafeln** (`SNOW_HUD.panels`): rechts Sturm, Wärme, Bälle, Fortschritt, Squad und Meldungen; links die Karte, eine Stelle mit dem Strahl wählt Absprungziel, Flugrichtung oder Marke; Beutel, Sätze und Ergebnis als Fenster, die Leiste am Unterarm. Nichts ist kopffest; bei schneller Fahrt fahren die Tafeln mit den Füßen mit.
- **Last im Quest-3-Nachbau** (`node scripts/welt-vr-messung.mjs schneegestoeber`, dazu die Orte von Achalm und Lichtenstein von Hand): je Auge 25 bis 57 Zeichenaufrufe und 48 000 bis 111 000 Dreiecke (höchster Wert im Gleitflug), HUD höchstens 5 Aufrufe und 24 Dreiecke. Die Sichtweiten mussten nicht kleiner werden.

Grenzen: nicht auf einer echten Brille gespielt; ob Schwung, Kraft und Gleitflug sich gut anfühlen, zeigt erst der Test. Geworfen wird immer mit rechts. Wie in den anderen Welten steht der Kopf stets über den Füßen der Figur: Sich vorbeugen oder im Zimmer gehen versetzt sie nicht. Handtracking ohne Controller geht nicht. Gemeinsame Runden über den Raum sind mit der Brille nicht erprobt.

## Offene Punkte nach S2

- Noch nicht mit mehreren Menschen an echten Geräten gespielt; die Online-Probe lief mit zwei Browsern auf einem Rechner (privat und offen, samt Übergabe).
- Die Vorhersage der Gäste gilt nur fürs Laufen, Springen und Ducken; Würfe, Fangen und Aufheben warten auf die Leitung. Gemessen mit zwei Browsern auf einem Rechner: Die eigene Figur läuft nach rund 10 bis 50 ms los statt nach 110 bis 260 ms.
- Wurf- und Helfen-Bewegung zeigen nur die fünf nächsten Figuren; die schlichten Klötzchen dahinter bleiben steif. Wer geworfen hat, leitet die Oberfläche aus der Nähe zum neuen Ball ab.
- Glöckchen und Sprungfeder haben keinen eigenen Klang.
- Allein gibt es nach dem Ausscheiden niemanden zum Mitfliegen; die Karte bietet „Neue Runde“ oder „Zur Aufstellung“.
- Auf dem kleinsten Handy (360 × 640) mit doppelter Schrift und auf sehr niedriger Bühne (300 px) liegen die Meldungen über anderen Zonen (`softWidgets`).
- Unter 390 px Höhe quer (gemessen 667 × 375) wird die Bühne neben den Kopfleisten der Seite zu niedrig: Die Minikarte fehlt, die Karte öffnet dann nur das Weltmenü. Im Vollbild ist mehr Platz.
- VR ist nur im Quest-Nachbau geprüft (siehe „Mit der VR-Brille“); Leistung auf echten Handys nicht gemessen.
- Bots nutzen Sprungfeder, Wandbausatz, Ballonschleuder und Zeig-Zeichen nicht gezielt; auf der Graukarte ist Wegfindung einfaches Ausweichen.
