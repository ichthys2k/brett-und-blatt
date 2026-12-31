# Höhenvertrag: abbaubares Gelände

Grundlage für das Echazwerk im Gelände (Masterplan A3). Das Paket `packages/gelaende` legt fest, wie Höhe, Raster, Stoffe und Schichten in ganzen Zahlen beschrieben werden. Es rechnet auch das Rutschen (`DigSite`), zeichnet aber nichts. Bühne und Physik von Mutschelbach lesen es (siehe unten), im Spiel ist noch kein Abbaugebiet offen. Der Fabrikkern kann Höhen davon abschreiben (`heightsFrom`, [Fabrik](fabrik.md), Abschnitt Höhe) und Mengen zum Abbauen bekommen (`putDeposit`, Abschnitt Vorkommen).

## Maße

| Größe | Wert |
|---|---|
| Rasterpunkt | alle 2 m bei `(2·i, 2·j)`, auf den Eckpunkten des Geländenetzes; steht für eine Säule von 2 × 2 m |
| Kachel | 32 × 32 Punkte = 64 m, wie `KACHEL` in Mutschelbach |
| Höhe | ganze Zentimeter, −50 bis 300 m |
| Menge | 1 Einheit = 1 cm einer Säule; 25 Einheiten = 1 Ware = 1 m³ |
| Baufeld der Fabrik | 1 m, also 2 × 2 Felder zwischen vier Punkten |
| Takt | 1/20 Sekunde wie im Fabrikkern |

2 m tragen auf schwachen Geräten: Die Abbau-Probe hielt am 28.12.2026 auf einem Kindle Fire zehn Minuten lang im Mittel 54,8 Bilder je Sekunde (schwächste zehn Sekunden 50,5; 199.196 Dreiecke; 1,4 ms Rechenzeit je Bild, höchstens 36,8 ms), noch ohne Schatten, Figur, Physik und Stadt. Der Wert steht nur in `grid.ts`.

## Regeln

- **Drei Schichten:** Grundgelände für alle, gemeinsame Abbauberge (`shared`), Gruppenstand (`group`). Verändert wird nur in Gebieten aus ganzen Kacheln. Gruppengebiete dürfen Abbauberge nicht berühren (`checkRegion`).
- **Höhen festschreiben:** Beim Erschließen schreibt ein Gerät oder der Server die Höhen einmal ganzzahlig auf (`freezeGround`). Danach gilt nur die Abschrift. Niemand rechnet sie aus der Höhenfunktion nach, deren Kommazahlen je Gerät abweichen können.
- **Fassungen:** Jedes Gebiet trägt einen Stempel (`LayerStamp`). Ältere Stände bleiben lesbar, neuere bleiben liegen und werden nie überschrieben (`stampState`). Wer Stoffe oder Böschungen ändert, erhöht `MATERIAL_VERSION`; wer Gestein ändert, `Strata.version`; wer die Landschaft ändert, deren Fassung.
- **Säule:** gewachsener Boden bis `firm`, darauf lockere Lagen. Das Gestein wird aus dem Ort berechnet und nie gespeichert. Festes wird beim Lösen nicht mehr und nicht weniger.
- **Nichts geht verloren:** `addLoose`, `takeLoose` und `takeFirm` erhalten die Menge je Stoff genau. Reste unter einer Ware bleiben als Einheiten stehen.
- **Rand:** Die äußerste Punktreihe eines Gebiets ist fest (`editable`), sonst risse das Netz zum Grundgelände auf.
- **Begehbar:** Lockeres hält höchstens 141 cm Unterschied je 2 m. So bleibt jedes Dreieck unter 45°. Geprüft werden beim Rutschen alle acht Nachbarn (`diagonalStep`).
- **Befehle statt Höhen:** Graben und Schütten sind Befehle mit Takt und laufender Nummer. Wer führt, ordnet sie und rechnet.
- **Lesen nur über `HeightField`:** Bühne, Physik, Fabrik und Bahnplanung kennen die Schichten nicht. `heightAt` trifft genau die Dreiecke des Geländenetzes.

Nummern von Stoffen werden nie neu vergeben. Quarzsand, Kupfererz und Salz kamen mit den Vorkommen dazu (`MATERIAL_VERSION` 2). Böschungen und Grabkraft sind Startwerte.

## Wo die Geografie steht

Die Geografie von Mutschelbach liegt in `packages/worlds/mutschelbach/src/geo/` (Einstieg `index.ts`, dort steht, was in welche Datei gehört): Berge, Flüsse, Wege, Gebiete, Orte, Bodenart und Wald, die Koordinaten der Reiseziele in den Landschaften und die Höhenfunktion (`hoehe.ts`). Sie ist rein, ohne three und DOM. Zeichnen, Bauen und Kollision bleiben in `src/`; die früheren Module dort reichen die Namen weiter. Jede geänderte Höhe erhöht `HEIGHT_VERSION` in `geo/hoehe.ts`: `test/hoehenfassung.test.ts` vergleicht die Höhen auf festen Rastern, auf ganze Zentimeter gerundet, mit der Prüfsumme der Fassung. Geprüft werden nur diese Punkte, nicht jede Stelle der Welt. Lage und Gebiet der Pflanzen- und Tierlandschaften (`biome/`, `auen.ts`), die Stadtviertel und die Stadt selbst stehen weiterhin in `src/`. Seit dem 28.12.2026 gilt die neue Landschaft für alle, `landschaft=alt` zeigt die frühere. Steigen `HEIGHT_VERSION` oder `HOME_STRATA.version`, steigt `WORLD` in `apps/server/src/gruppe.ts` mit. `MINE_WORLD` (`abbauberge.ts`) steigt nur, wenn sich in einem der vier Berggebiete selbst eine Höhe ändert, sonst ginge der gemeinsame Abbau verloren.

## Rutschen (B1, `src/site.ts`)

`DigSite` hält ein Gebiet: `apply` führt Befehle aus und gibt die bewegten Mengen zurück, `slide` rechnet einen Takt, `settle` bis alles still liegt, `state` liefert den Stand samt Warteschlange.

- **Nur wo sich etwas ändert:** Warteschlange in fester Reihenfolge, höchstens 600 geprüfte Punkte je Takt, höchstens 40 cm je Schritt. Das Budget ändert nur das Tempo, nie den Endstand.
- **Hört sicher auf:** Es wandert höchstens der halbe Überschuss, die Lage sinkt also bei jedem Schritt.
- **Nur der oberste Stoff rutscht.** Rutscht gewachsener Boden, wird er locker.
- **Unberührte Hänge halten:** Gewachsener Boden trägt 50 cm mehr als seine natürliche Steigung (`ROOT_HOLD`). Beim Roden (C6) kann dieser Wert sinken.
- **Gehaltene Punkte:** `DigSite` nimmt als letzten Wert `holds(i, j)`. Dort rutscht nichts weg und nichts darüber. Beim eigenen Graben sind das Bauten, Wege, Wasser und die eigenen Stationen; die gemeinsamen Abbauberge haben keine. Die Antwort muss auf jedem Gerät gleich sein, im Stand steht sie nicht.
- **Grabkraft:** `unitsFor` rechnet die Kraft eines Werkzeugs in Einheiten um; wer führt, setzt daraus den Befehl.
- **Stand speichern:** Die Warteschlange gehört dazu, sonst läuft ein geladener Stand anders weiter.

## Offenes Land (`src/land.ts`)

Paket G2 der [Geländeaufträge](../plaene/fabrik/gelaende-auftraege.md). `Land` ist ein Gebiet aus einzelnen Kacheln, das wachsen kann.

- **Veränderlich** ist ein Punkt, wenn alle Kacheln offen sind, die er und seine Nachbarn berühren (`editableIn`). In einem einzelnen Rechteck ist das die Regel `editable`.
- **Stücke:** Gespeichert wird je Stück in dessen eigenen Punktnummern, neu je Kachel eines mit der Kennung `land-<tx>-<tz>` (`landId`, Minus als `m`). Kacheln, die sich berühren, rechnen zusammen in einem `DigSite`.
- **Rutschen** geht hier nach der Lage der wartenden Punkte, nicht nach ihrem Alter. Der Stand braucht so keine Reihenfolge. Das Budget je Takt gehört damit zum Ergebnis: Nachgeholt wird mit demselben Budget.
- **Öffnen** (`DigWork.openLand`): das Rechteck samt einer Kachel Rand. Die Welt muss es erlauben (`WorkPlace.land`) und nennt gesperrte Kacheln (Abbauberge, Fabrikplätze). Höchstens 64 offene Kacheln. Frühere Gruben, die an offene Kacheln stoßen, gehen darin auf; ohne offenes Land bleibt alles wie zuvor.
- **Noch nicht erlaubt in der Welt:** Säulen an den Nähten weist `loadWorksite` ab. Erst die neue Speicherfassung (G3) liest sie; bis dahin setzt keine Welt `WorkPlace.land`. In der gemeinsamen Stadt fehlen Protokoll und Rücknahme dafür (G6), Fabrikplätze müssen gesperrt werden (G7 bzw. Überall E1).
- **Gemessen** in Node auf einem Rechner in der Cloud: 64 Kacheln öffnen 37 ms, ein Takt mit 8.100 wartenden Punkten 0,3 ms. Auf einem Tablet ist nichts gemessen.

## Wald (C6, `src/forest.ts`)

`Forest` hält die Bäume eines Gebiets: `apply` fällt und pflanzt, `trees` liefert, was in einer Kachel steht, `revision` sagt, wann neu gezeichnet werden muss.

- **Plätze:** höchstens ein Baum je 4 × 4 m, auf geraden Rasterpunkten. Der ursprüngliche Wald wird beim Erschließen festgeschrieben (`freezeForest`); gespeichert wird nur, was davon abweicht.
- **Fällen:** Schlagkraft sammelt sich am Baum. Fällt er, gibt er Holz nach seiner Größe und lässt einen Stumpf.
- **Wachsen ohne Rechnen:** Die Größe folgt allein aus dem Takt des Pflanzens, auch nach Wochen ohne Spiel.
- **Nie endgültig kahl:** Ein Stumpf treibt nach 24 Stunden von selbst aus. Nachpflanzen geht viel schneller (Fichte 2, Buche 3 Stunden bis ausgewachsen).
- **Graben:** Bäume sperren es (`blocksDigging`). Stümpfe und Setzlinge gehen mit der Erde weg (`uproot`) und kommen dort nicht von selbst wieder.
- Ausbeute, Schlagkraft und Zeiten sind Startwerte für B3. Artnummern nie umsortieren.
- **Anschluss in Mutschelbach (`src/forst.ts`, `ui/Forst.tsx`):** `openForest` schreibt den Hangwald am Albtrauf in einem Gebiet fest, `forestSource.set(wald, uhr)` zeigt ihn. Dort blendet `Trauf.tsx` seine Bäume aus. Eine Kachel entsteht nur neu, wenn sich `revision` oder der Boden ändert. Zum Ausprobieren: `window.__mutschelGelaende.openForest` und `.forest`.
- **Noch offen:** Nur der Hangwald ist angeschlossen; die Bäume rund um Stadt und Orte und die der Landschaften bleiben feste Hindernisse. Das Walddach in der Ferne, die Karte und die VR-Ansicht zeigen gefällte Flächen nicht. Bedienung, Werkzeuge und das Umfallen: `graben.md`.

## Geländeaufträge (`src/order.ts`)

Ein `TerrainOrder` hält die Sollhöhe je Rasterpunkt; Handplanung, Baustellen und Bahn benutzen dasselbe Format (Plan `docs/plaene/fabrik/gelaende-auftraege.md`, Paket G1). Es sind nur reine Regeln, noch nirgends angeschlossen und nicht gespeichert. Orte sind Rasterpunkte der Welt `(i, j)`, nicht Bauplätze.

- **Eingabehilfen:** `flat` und `ramp` geben Sollpunkte, `withBatter` ergänzt die Böschung bis zum Gelände. Wo das Gelände selbst steiler als `ORDER_STEP` ist, kann ein Rest bleiben, den `checkOrder` meldet.
- **Rutschfest:** Höchstens `ORDER_STEP` (110 cm, die flachste lockere Böschung aller Stoffe) zum geraden, `diagonalStep` davon zum schrägen Nachbarn, außer beide stehen in `walled`. `HeightField` sagt nicht, welcher Stoff nach dem Abtrag oben liegt; deshalb nicht die Böschung des einzelnen Stoffs. Wer ausführt, muss die Punkte aus `walled` halten (`holds` in `DigSite`).
- **Prüfen:** `checkOrder(order, ground, blocked, { region, others })`. `blocked` liefert den Sperrgrund (etwa aus `digRefusal`). Gebiet und fester Rand werden nur mit `region` geprüft, Überschneidung und die Grenze von 32 offenen Aufträgen nur mit `others`. Höchstens 4.096 Punkte.
- **Fortschritt:** `orderProgress(order, field, blocked)` liest das Gelände. `cutLeft`, `fillLeft` und `blocked` sind Einheiten; `blocked` ist der Teil der beiden an gesperrten Punkten. Ein Punkt ist bei höchstens 5 cm Abweichung fertig. `order.done` setzt, wer ausführt; es bleibt.
- **Offene Arbeit:** `openWork(order, field, blocked)` gibt je Punkt höchstens eine Ware: erst Abtrag vom höchsten Überstand, dann Auftrag vom tiefsten Loch. `material` ist beim Abtrag der oberste Stoff, soweit `surface` ihn kennt (auf unberührtem Boden nicht), beim Schütten nur bei genau einem erlaubten Stoff. Gesperrte Punkte fehlen; ein ruhender oder fertiger Auftrag hat keine Arbeit. Ob Erde zum Schütten da ist, entscheidet, wer ausführt.

## Anschluss an Bühne und Physik

`packages/worlds/mutschelbach/src/abbau.ts` verbindet die Welt mit einem `LiveField`: `terrainSource.set(feld)` legt es unter die Welt, `set(null)` nimmt es weg. Die Bühne liest es nur in den Kacheln, die `covers` nennt. Ohne Feld ist die Welt bitgleich zu vorher.

- **Netz:** Steigt `revision` einer Kachel, zieht `zieheAbbauNach` nur Höhen, Normalen und Farben nach (etwa 1 ms statt rund 20 ms für einen Neubau). Auf Freigelegtem wächst kein Gras.
- **Physik:** Offene Kacheln haben ein eigenes Höhenfeld im 2-m-Raster und werden einzeln getauscht (`WorldColliderSections.live`). Steigt der Boden über die Füße der Figur, wird sie angehoben.
- **Für die Spielregeln:** `groundField` (Grundgelände in ganzen Zentimetern), `HOME_STRATA` (Gestein der Heimat, seit Fassung 4 die Alb ganz aus Kalk, die Hochalb ganz aus Erz, die Wüste ganz aus Quarzsand, dazu die Lager aus `vorkommen.ts`; `bodenschatzAn(x, z)` sagt, welcher Rohstoff unter einer Stelle liegt), `digRefusal` (Bauten, Wege und Wasser sind gesperrt). Gegraben wird im Bild zwischen `readInput` und `moveFigure`.
- **Grundwasser:** Die Wasserfläche der Welt liegt überall bei −0,45 m. Eine Grube, die tiefer reicht, steht unter Wasser; im Tal passiert das schon nach ein bis zwei Metern. Schwimmen kann man dort noch nicht. Erste Gebiete gehören deshalb an den Hang.

## Noch offen

- Gestein der Heimat und Adern (D3).
- Wer ein Gebiet anlegt, trägt `HEIGHT_VERSION` und `HOME_STRATA.version` in dessen Stempel ein (D1).
- Gebäude, Bäume und Personen in offenen Kacheln sinken nicht mit; Gebiete liegen vorerst auf freiem Gelände.
- Karte und ferne Kulisse zeigen den Abbau nicht. Die Bildrate mit offener Grube ist auf echten Geräten noch nicht gemessen.

## Naht zu Fabrikplätzen (Paket G7, 31.12.2026)

- Geländeaufträge reichen vom offenen Land in eigene Bauplätze: `OrderGround` (`packages/graben/src/work.ts`), je Platz `Hill.orderGround`.
- An der Naht hält keine Seite ihren Rand fest (`DigSite.seam`, `Land.seam`). Gerutscht wird nur im eigenen Gebiet.
- Der Boden bleibt unter Gebautem, auf Halden, in der Grube, an der Quelle, auf Schauplätzen und auf Plätzen mit `keep`.
- Jede Änderung geht sofort in die Höhen der Fabrik und in ihren Spielstand; das Speicherformat ist unverändert.
- Boden des Platzes (Fabrikteil) und Erdhaufen (Grabteil) werden getrennt gesichert. Bricht das Gerät dazwischen ab, kann etwas Erde fehlen oder doppelt sein.
- Nur am eigenen Stand (`?graben=1&auftrag=1`), nicht in der gemeinsamen Stadt: Dort gehören Plätze anderen Personen.

