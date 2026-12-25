# Mutschelland: begehbares Gelände mit Höhen

Vorhaben [#2137](https://github.com/ichthys2k/brett-und-blatt/issues/2137), Stand 21.12.2026. Plan und Vergleich mit anderen Open Worlds: https://claude.ai/artifact/4A6dN3yiML6H2Tk7Zxo1q2. Entscheidung Cornelius 21.12.: Hybrid mit glattem Heightfield-Gelände; kleinere Voxel verworfen (auch 5-cm-Würfel bilden Treppen).

## Umgesetzt (T0/T1)

- `packages/worlds/mutschelbach/src/relief.ts`: reine Höhenfunktion `buildRelief(seed).y(x, z)` (plus `steigung`): Hügel, Planierung der Stadt auf Höhe 0, Achalm-Kegel mit ebener Kuppe für die Burg (`ACHALM_KUPPE`), Albtrauf im Süden, Echaz-Einschnitt mit Damm bei x = 0 (Brücke), abfallender Weltrand. Die Geografie (Achalm, Echaz, Albtrauf) liegt in `geografie.ts`.
- `gelaende.ts` (rein) und `ui/Gelaende.tsx`: Kacheln von 64 m in vier Gitterweiten (2/4/8/16 m, Stufen bei 110/260/480 m), Low-Poly mit Dreiecksfarben nach Boden (`bodenAt`: Wiese, Acker, Sand, Fels), Röckchen statt Nahtflicken, Bau höchstens 5 ms je Bild, Wasserfläche auf `WASSER_Y`.
- `welt.ts`: `Welt.relief` und `Welt.gehe` (Kollision plus Steigungsgrenze `MAX_STEIGUNG` = 1, also 45°); `mitBlockern` baut Kollision und Gehen nach Editor-Änderungen neu.
- `umland.ts`: keine Hex-Kacheln für Wiese, Hügel, Berg und Wasser mehr; Bäume und die Brücke sitzen auf dem Relief.
- Mutschelbach hat eine eigene einfache Bewegung ohne Rapier; Hänge brauchen deshalb keinen Trimesh-Collider, die Fußhöhe ist `relief.y`. Rapier würde erst mit Springen nötig.

## Spielgefühl und Landstraßen (T3, 21.12. abends)

- Landstraßen vor den Toren sind keine Kachelbänder mehr, sondern Bodenfarbe `weg` im Gelände (`aufLandstrasse` in `geografie.ts`, `bodenAt` in `umland.ts`): sie folgen den Hügeln. Stadt, Wahrzeichen und Burg standen schon auf ebenem Grund (Stadtplanierung, ebene Achalm-Kuppe); ein Test prüft nur die Straßen.
- Tempo am Hang (`hangTempo` in `welt.ts`): bergauf kürzerer Schritt (bei Steigung 1 ein Drittel), bergab bis 1,25-fach.
- Schritte je Untergrund (`untergrund.ts`, `schrittKlangAt`): Pflaster in der Stadt, Stein auf Weg und Fels, Sand am Ufer, Gras sonst, im Wasser still; `WorldStage` spielt sie über `onSound` nach 1,7 m Strecke.
- Nicht gebaut: Rutschen an steilen Hängen (sie sperren einfach); Springen gibt es in Mutschelbach noch nicht.

## Fernes Land (#2257)

- Südlich von z = 1488 (`FERN_AB` in `ferne.ts`) schließt neues Gelände an: Albpass und Savannenkessel. Innerhalb der alten Welt darf sich keine Höhe ändern, sonst verrutscht Gebautes; `test/ferne.test.ts` prüft das mit Prüfsummen, die nie angepasst werden.
- Ein weiteres Land bekommt seine Formel in `ferne.ts`, sein Gebiet in den Grenzen (`begrenze`, `randColliders`) und seine Landschaft in `FERNE_BIOME`; Pflanzen kommen kachelweise aus `fernKacheln.ts`.

## Bambusberge (#2385)

- Das zweite ferne Land liegt westlich des Savannenkessels (`BAMBUS_GEBIET` in `bambus.ts`, x −1500 bis −740, z 1900 bis 2860). Zu Fuß führt die Westschlucht vom Kesselrand hinauf (Wegweiser beim Rastlager und am Kesselrand), dazu Schnellreise „Bambusberge“ und ein eigenes Kartenblatt.
- Gelände: ringsum ein Bergrand zur alten Hochfläche (rund 90 m), darin Terrassen von 40 bis 58 m, ein Aussichtshügel und die Nebelschlucht (18 m tief, Wände nicht erkletterbar, an beiden Enden Rampen). Zwei Hängebrücken mit Seilen; aus dem Grund kommt man nach Norden und Süden wieder hinauf.
- Am Bestand ändert sich nur der Einschnitt am Westrand des Kessels (x < −520, z 2340 bis 2500): Dort wird nur abgetragen, und die Pflanzen am Hang folgen der neuen Höhe. Höhen, Pflanzen und Orte von Albpass und Savanne sonst hält `test/bambus.test.ts` mit Prüfsummen fest, die nie angepasst werden.
- Orte: Teehaus, Rastplatz, Aussichtsterrasse, Sprungfelsen; Pandas und Koalas (`ZIERTIERE`). Bambus hat keinen festen Kern, deshalb darf am Handy jeder zweite wegbleiben (`duennerBambus`).
- Ältere Geräte kennen das Gelände nicht: Sie sehen Reisende dort im Berg (nicht zu sehen), sonst ändert sich nichts.

## Regenwald (#2392)

- Das dritte ferne Land liegt östlich des Savannenkessels (`REGEN_GEBIET` in `regenwald.ts`, x 340 bis 1180, z 1900 bis 2860). Zu Fuß führt die Ostschlucht vom Kesselboden hinein (Wegweiser beim Rastlager und am Kesselrand), dazu Schnellreise „Regenwald“ und ein eigenes Kartenblatt.
- Becken mit drei Stufen (10, 18, 26 m), Flussschlucht mit Wasser und trockene Farnschlucht (beide laufen an den Enden als Rampe aus), drei Hängebrücken (Bausteine aus `bambus.ts`), Baumdorf und Aussichtsbaum: Decks, Treppen (Stufen höchstens 25 cm) und Geländer stehen als Daten in `regenwald.ts`, daraus entstehen Zeichnung, Körper und `urwaldDeck`.
- Am Bestand ändert sich nur der Einschnitt am Ostrand des Kessels (x > 150, z 2340 bis 2500): Dort wird nur abgetragen. `test/regenwald.test.ts` hält die Bambusberge, `test/bambus.test.ts` Albpass und Savanne mit Prüfsummen fest.
- Riesenbäume und Palmen haben feste Stämme, auf dem Grund der Schluchten steht keiner. Der Unterwuchs hat keinen Kern, deshalb darf am Handy jede zweite Pflanze wegbleiben (`duennerBambus`).
- Der Schauer (`schauerAktiv`, eine von vier Minuten) ist nur Ansicht und Klang (vorhandene Wirkung „Regen“); `Atmosphaere` zeichnet dort weniger Tropfen (`niederschlag`). Steile Wände haben eine eigene Moosfarbe (`Biom.boden.fels`).

## Wüste (#2402)

- Das vierte ferne Land liegt östlich des Regenwalds (`WUESTE_GEBIET` in `wueste.ts`, x 1180 bis 2100, z 1900 bis 2860, innerhalb von `WORLD_NET_RADIUS`, das je Achse gilt). Zu Fuß führt der Weg vom Aussichtsbaum durch die Sandschlucht hinunter (Wegweiser am Forscherlager und beim Aussichtsbaum), dazu Schnellreise „Wüste“ und ein eigenes Kartenblatt.
- Flacher Sandboden (4 m) mit Dünenkämmen, die um Wege und Orte auslaufen; zwei Oasen mit Wasser und Palmen, zwei Felsbögen, die Karawanserei (Mauern, Zelte, Stände, Lagerfeuer, ohne Kamele) und der Tafelfels mit Rampe als Aussichtspunkt. Füchse, Hasen und Vögel; `ui/Flugsand.tsx` zeichnet etwas Flugsand (nur Ansicht, ein Zeichenaufruf).
- Am Bestand ändert sich nur der Einschnitt am Ostrand des Regenwalds (x > 1080, z 2340 bis 2500): Dort wird nur abgetragen; 4 m beiderseits des neuen Wegs fallen Pflanzen weg, und hinter x = 1180 wächst kein Wald mehr. Die Ostwand des Regenwalds ist offen. `test/wueste.test.ts` hält den Rest mit Prüfsummen fest.
- Ältere Geräte kennen das Gelände nicht: Sie sehen Reisende dort im Berg (nicht zu sehen), sonst ändert sich nichts.

## Greifenreisen (#2409)

- Zehn Horste mit wartendem Greif (Stadt, Echaz-Auen, Buchenwald, Sonnensteine, Streuobstwiese, Achalm, Savanne, Bambusberge, Regenwald, Wüste), alle von Anfang an offen; die Schnellreise bleibt. Logik in `packages/worlds/mutschelbach/src/greifen.ts` (rein): Stationen, feste Verbindungen mit Zwischenpunkten, kürzeste Route mit Umsteigen ohne Landung, ausgerundete Bahn (`ausrunden`), Tempo (30 m/s, sanft an und ab), „am nächsten Halt absteigen“.
- Die Höhe entsteht je Flug aus der gerade gültigen Welt: Boden und alles darauf (auch Gebautes aus dem Welt-Editor) plus 22 m, Steigung unterwegs höchstens 0,45, beim Abheben und Landen steiler.
- Horste sind nur Zierde (`ui/Greifen.tsx`, ein instanziertes Netz). Sie haben keinen Körper und ändern kein Gelände; ist ein Platz verbaut oder umgegraben, gilt der nächste der Liste, sonst steht dort kein Horst.
- Der Greif ist ein Gelenkmodell aus Code (`ui/greifModell.ts`, ein Zeichenaufruf, angelegte Flügel als Morph-Form); seine Haltung folgt allein der Flugbewegung (`ui/greifAnim.ts`), gilt also auch für Mitspieler. Figur und Begleittier haben eigene Plätze (`ReitSitz`, `AvatarRig3D`). Die gemeldete Pose bleibt 0,95 m über den Füßen des Greifs.
- Bedienung: am Horst „Benutzen“ → Flugkarte; im Flug ruht die Physik, Umschauen ist frei, Schnellreise bricht den Flug ab. In VR (25.12.2026) öffnet der Abzug am Horst die Tafel „Flugziele“; man fliegt auf dem Greif mit (`greifVr.ts`: Augen über dem Sattel, der Blick dreht höchstens 34°/s mit, Ränder dunkeln bei Tempo und Kurven ab, abschaltbar mit der VR-Komfortblende; Flug 25 % langsamer). Die Schnellreise steht in der Tafel „Sagen und Gesten“. Wer im Flug die Brille aufsetzt, fliegt weiter.
- Netz: Flug ist das vorhandene Bit `WORLD_POSE_FLAG_RIDE` (das Flag-Feld ist mit acht Bit voll) samt „sitzt“. Nur höchstens 45 m neben den Linien aus `MUTSCHELBACH_FLIGHT_PATHS` (packages/online) gilt das höhere Tempo, für Raum und Empfänger (`WorldMotionTracker`); neue Stationen oder Zwischenpunkte dort mit eintragen (`test/greifen.test.ts`). Geräte mit altem Stand sehen Fliegende sitzend und ohne Greif, teils ruckartig.

## Tiere in den Ländern (#2426)

- Zu den Kenney-Tieren (`weltbau/wesen`) kommen eigene Modelle aus einfachen Formen (`ui/Tiere.tsx`): Echaz-Auen Otter, Enten, Frösche, Fische; Buchenwald Eichhörnchen, Eulen; Sonnensteine Eidechsen, Schildkröten, Ringelnattern; Streuobstwiese Schafe, Igel; Achalm Gämsen, Adler; Albpass Gämsen; Savanne Zebras; Regenwald Rotaugenfrösche; Wüste Wüstenfüchse, Eidechsen, Skorpione. Bambusberge haben schon Pandas und Koalas.
- Wo welches Tier lebt, steht als Daten in `tiere.ts` (`TIER_REVIERE`). Jedes Tier zieht allein nach der Uhr eine kleine Schleife um einen festen Heimatpunkt; die ganze Schleife wird beim Aufstellen geprüft (Bauten, Wege, Horste, Orte, Gebautes und Geformtes, Wasser bzw. Land). Keine Kollision, nichts gespeichert; neue Reviere prüft `test/tiere.test.ts`.
- Sparsam: je Art ein instanziertes Netz (Nattern zwei), nur Reviere näher als 80 m (Handy 55 m und halb so viele Tiere, Adler 220 m). Gemessen kommen 1 bis 4 Zeichenaufrufe je Bild dazu.

## Orte zum Mitmachen (#2426)

Drei Dinge zum Selbertun, alle nur auf dem Gerät; nichts geht an Server oder Spielerpass. Logik rein in `packages/worlds/mutschelbach/src/` (`gasthof.ts`, `boot.ts`, `stempel.ts`), Anzeige in `ui/Rundgang.tsx`, Tests in `test/mitmachen.test.ts`.

- **Gasthof „Zu den fernen Tieren“** im Gelehrtenviertel beim Stadt-Greifenhorst: Fachwerkhaus aus Kenney-Teilen mit Schild, fünf Gäste (Zebra, Panda, Wüstenfuchs, Frosch, Gämse) mit je festem Satz, an der Tür Hinweis auf Greif und Schnellreise.
- **Boot auf der Echaz** neben dem Entensteg: „Benutzen“ startet eine feste Rundfahrt (etwa 1 bis 2 Minuten), „Benutzen“ oder „Aussteigen“ bringt jederzeit zum Steg zurück. Mitfahrende werden ohne Protokolländerung erkannt (sitzend, ohne Reit-Bit, auf Bootshöhe auf einer Bootsroute). Nicht in VR.
- **Stempelrundgang:** neun Stempelstellen beim jeweiligen Greifenhorst, Stempelbuch im Weltmenü (`CollectionBook`, Merkliste `brett-und-blatt:sammelbuch`), mit allen neun eine kleine Feier im Gasthof. Keine Rangliste, kein Zeitdruck.

Alle Plätze haben Ausweichorte und prüfen gegen gebaute Teile, Wege und Bearbeitungen der Baustelle; ist alles verbaut, fehlt der Ort, statt etwas zu überdecken. Kein Gelände geändert. Der Welt-Editor zeigt diese Orte nicht.

## Offen (T2–T5)

- Feinschliff Darstellung: Wege, weichere Fernsicht.
- **Messung (21.12., Rechner ohne GPU):** rund um den Spawn 516 Kacheln und etwa 94 000 Dreiecke (Test `gelaende.test.ts` hält unter 110 000). Bau einer Kachel: 3,9 ms bei 2 m, 0,5 ms bei 4 m, 0,15 ms bei 8 m, 0,05 ms bei 16 m; auf einem Handy ist die feinste Stufe wohl drei- bis viermal langsamer, also ein möglicher Ruckler beim Nachladen (Abhilfe: Höhen zwischenspeichern oder im Worker bauen). Bilder je Sekunde lassen sich ohne GPU nicht messen; Mutschelbach hat keine VR-Ansicht, der Quest-Nachbau (`scripts/welt-vr-messung.mjs`) deckt es nicht ab. Handy und Quest bitte von Hand prüfen.
- Die Echaz ist seit 21.12. schmal (rund 10 m Wasserbreite, Ufer flacher auslaufend).
- Spielgefühl: Rutschen an steilen Hängen, Schrittgeräusche je Boden, Wegfindung mit Gefälle, Minikarte mit Höhenlinien.
- Mehrspieler: Server prüft die Fußhöhe mit derselben Funktion (`WorldStage` sendet `relief.y`).
- Formen (Delta-Raster, Welt-Editor): Der Editor-Tausch von Hex-Kacheln (E3) hat in Mutschelbach keine Kacheln mehr zum Tauschen.
