# Graben, Fällen, Werkbank und Ofen

Masterplan D1 bis D3 (#2577). Zwei Orte: für alle in der offenen Welt auf den Rohstofflagern nahe der Stadt unter `#/welt/mutschelbach?graben=1` (allein, ohne Raum; fester Spielstand des Passes, früherer Teststand unter `?graben=probe`) und als unverlinkte Probe auf einer Wiese unter `#/graben`. In der Stadt selbst ist nirgends etwas zu graben: Dorthin führt Mats am Gartentor (`ort-graben`, `apps/web/src/lib/grabenWeg.ts`), „Zurück“ führt wieder zu ihm. Räume teilen das Gelände noch nicht, und in der VR-Brille bietet er das Graben nicht an.

| Datei | Inhalt |
|---|---|
| `packages/graben/src/work.ts` | `DigWork`: Stiche, Schütten, Rutschen, Fällen, Pflanzen, Beutel und Werkzeug; zugleich das Höhenfeld der Welt |
| `packages/graben/src/carry.ts` | Größe des Beutels, Wahl des Stoffs |
| `packages/graben/src/aim.ts`, `pointer.ts` | Zielen, Halten mit Maus und Finger |
| `packages/graben/src/recipes.ts` | Rechnen mit Kosten und die Texte dazu |
| `packages/graben/src/tools.ts` | Werkzeugleiter: Kraft, Kosten, was an der Werkbank entsteht |
| `packages/graben/src/stations.ts` | Werkbank und Lehmofen: Kosten, Schmelzen, Platz vor der Figur |
| `packages/graben/src/goal.ts` | Zielanzeige: Reihenfolge und Texte von der Steinaxt bis zur Eisenhacke |
| `packages/graben/src/trees.ts` | Welchen Baum die Figur meint |
| `packages/graben/src/deeds.ts` | Taten und ihre Namen für Quests |
| `packages/graben/src/hud.ts` | Gegenstände (`DIG_ITEMS`), Leiste, Balken, Hinweise und Belegung als Daten für `packages/hud` |
| `apps/web/src/console/graben/` | Probewiese (`ConsoleDig`), Probe in der Welt (`DigWorld`), gemeinsam Sichern und Klänge |
| `packages/worlds/mutschelbach/src/grabgebiete.ts` | Wo gegraben wird: Gebiete, Wäldchen, Felsen und Erzbrocken |
| `packages/worlds/mutschelbach/src/graben.ts` | Werkort der Probe, Einstieg, Grabregeln und HUD in Mutschelbach (`MUTSCHEL_DIG_HUD`) |
| `packages/worlds/mutschelbach/src/ui/stage/DigLayer.tsx` | Eingaben, Zielring, Brocken; legt Grube und Wald unter die Bühne |
| `packages/worlds/mutschelbach/src/ui/stage/Stations.tsx` | Werkbank, Ofen mit Rauch und Erzbrocken |
| `packages/worlds/mutschelbach/src/ui/Werkstatt.tsx` | Fenster „Beutel“ mit der Werkstatt daneben |
| `packages/worlds/mutschelbach/src/ui/plaetze.ts` | Wo welcher Stapel im Beutel liegt (je Gerät) |

## Regeln

- **Bedienung:** Graben mit Linksklick, F, RT, Daumenknopf oder ruhendem Finger auf dem Boden; Schütten mit Rechtsklick, R, LT oder Daumenknopf, alles gehalten. Den Stoff wählen 1 bis 6 (7 = Setzling), LB/RB oder Antippen. Reichweite 6 m.
- **Ein Stich** je Viertelsekunde mit Grabkraft 10: Erde 10 cm, Lehm 5, Kalkstein 2. Gegraben wird am höchsten von fünf Punkten um das Ziel, geschüttet am tiefsten, nie unter die eigenen Füße.
- **Fällen:** Dieselbe Taste wie Graben. Steht ein Baum im Weg oder tippt man einen an, gilt die Axt, sonst die Hacke, immer die beste; gewechselt wird nie von Hand. Der Baum fällt von der Figur weg. Ein Druck fällt höchstens einen Baum, danach muss man neu drücken. Passt das Holz nicht in den Beutel, fängt das Fällen gar nicht an.
- **Holz aus der ganzen Welt:** Außerhalb des Wäldchens lassen sich alle gestreuten Bäume fällen, rund um die Stadt, am Albtrauf und in den fernen Ländern (`packages/worlds/mutschelbach/src/wildwald.ts`). Stehen bleiben Stadtbäume, Bäume, die zu einem Ort gehören, und alles näher als 8 m an einem Weg oder 12 m an Stadt und Ortschaften. Die Bedienung zum Graben gilt dort ab 3,5 m neben einem solchen Baum und endet erst bei 7 m, damit die Leiste nicht flackert; gibt es an der Stelle etwas zu benutzen, bleibt es bei der gewöhnlichen. Der Boden bleibt draußen heil. Buche und Fichte geben so viel wie ausgewachsene im Wäldchen, alle anderen Arten 4 Holz und keine Setzlinge (`WILD_WOOD`). Nach einem Tag steht der Baum wieder da.
- **Setzlinge:** 2 von einem ausgewachsenen Baum, 1 von einem jungen; sie belegen keinen Platz im Beutel. Gepflanzt wird mit der Taste fürs Schütten, zuerst die Art, von der man mehr hat. Wer unter Stumpf oder Setzling gräbt, nimmt ihn mit weg; den Setzling bekommt man zurück.
- **Der Wald wächst nach der Uhrzeit,** auch ohne Spiel. Eine zurückgestellte Uhr lässt nichts schrumpfen.
- **Werkzeuge** nutzen sich nicht ab. Je Stich bzw. Schlag:

| Stufe | Hacke | Kosten | Axt | Kosten |
|---|---|---|---|---|
| Hand | 10 | | 4 | |
| Stein | 20 | 3 Holz, 2 Kalkstein | 10 | 2 Holz, 2 Kalkstein |
| Eisen | 40 | 3 Holz, 2 Eisen | 20 | 2 Holz, 2 Eisen |

  Die Steinaxt baut man von Hand, alles andere höchstens 5 m neben der Werkbank. Die Zielanzeige sagt bis zur Eisenhacke, was als Nächstes zu tun ist.
- **Bohnerz** löst erst die Steinhacke (`ORE_TIER`), von Hand kommt ein Hinweis.
- **Werkbank** (4 Holz) und **Lehmofen** (6 Lehm, 3 Kalkstein) stehen nach dem Knopf „Aufstellen“ sofort vor der Figur auf dem besten freien Feld; der Boden darf dort höchstens 70 cm schief sein. Einen Modus zum Platzieren gibt es nicht. Auf ihrem Feld wird nicht gegraben, geschüttet oder gepflanzt. Wegräumen gibt alles zurück, auch den Inhalt des Ofens. Es steht je eine da.
- **Schmelzen:** 3 Bohnerz und 2 Holz geben in 10 Sekunden 1 Eisen, höchstens 5 zugleich. Der Ofen rechnet nach der Uhrzeit weiter, auch ohne Spiel. Er ist nur fürs eigene Werkzeug da; der große Schmelzofen der Fabrik bleibt in Kapitel 4.
- **Beutel:** 20 Waren (500 Einheiten), Stoffe und Holz zusammen. Ist er voll, wird nicht weitergegraben; verloren geht nichts. Alle Zahlen sind Startwerte und nicht mit Kindern erprobt.
- **Beutel-Fenster (Inventar I1 und I2):** Der Knopf „Werkstatt“ öffnet „Beutel“: 18 Plätze (2 Reihen zu 9) mit Stapeln bis 10, darin Stoffe und Waren; mehr Plätze entstehen nur, wenn sonst etwas nicht hineinpasste. Die Werkstatt ist die zweite Spalte, auf schmalen Geräten ein zweiter Reiter; er ist zuerst offen, wenn gerade etwas zu bauen ist, die Figur am Ofen steht oder jemand in der Nähe Hilfe braucht. Stapel lassen sich teilen, tauschen und umlegen. Plätze sind nur die Anordnung: Sie liegt je Gerät unter `brett-und-blatt:mutschelbach:plaetze`, die Mengen stehen allein im Spielstand. Gegrabenes unter einer Ware (25 Einheiten) ist kein Stapel und steht als „Angebrochen“ unter den Plätzen.
- **Lager:** Lagerhäuser und Baulager der Fabrik öffnen sich ebenso, mit dem Beutel darunter ([`fabrik.md`](fabrik.md), „Lager öffnen“).
- **Ablegen und Aufheben:** Waren (Holz, Eisen, Lehmziegel …) legt man im Beutel-Fenster ab: mit „Ablegen“ am aufgenommenen Stapel, mit `Q` (eine, mit Umschalt oder Strg der ganze Stapel) oder durch Herausziehen. Sie liegen dann als Stapel neben der Figur (`packages/graben/src/heaps.ts`), gleiche Ware kommt auf einen Stapel im Umkreis von 2 m. Mit der Grabetaste hebt man alles auf, was in 3 m Reichweite davor liegt und in den Beutel passt; der Rest bleibt liegen. Steht ein Baum näher, gilt die Axt. Gegrabene Stoffe lassen sich im Fenster nicht ablegen; Erde und Gestein werden weiter geschüttet. In der öffentlichen Stadt heißt der Knopf „Wegwerfen“: Die Ware ist weg, durch Herausziehen geht es dort nicht. Ein Stapel liegt sieben Tage (Startwert, von Cornelius nicht bestätigt), höchstens 300 je Werkort. Gezeichnet werden alle Stapel mit zwei Zeichenaufrufen (`packages/worlds/mutschelbach/src/ui/stage/Heaps.tsx`).
- **Boden und Beutel** ändern sich im selben Takt und werden in einem Vorgang gesichert.
- **Quests:** `questDeeds` macht aus den Taten Namen wie `dug:clay`, `felled:spruce`, `planted:beech`, `crafted:stone-axe`, `built:oven` und `smelted:iron`. Die Welt-Probe sammelt sie und meldet sie höchstens alle zwei Sekunden als `worldEvent` der Welt `mutschelbach` (`useDigQuests`, `countWorldEvents`), und nur, wenn eine Quest darauf wartet. Ein Ziel `dug` zählt jeden Stoff, `dug:clay` nur Lehm. Eine Quest dazu gibt es noch nicht, weil die Probe nicht verlinkt ist.
- **Feste Dinge:** Ausgewachsene und halb große Bäume, Felsen, Werkbank und Ofen halten die Figur auf (`packages/worlds/mutschelbach/src/grabenFest.ts`). Was an der Figur neu entsteht, etwa ein Baum, der groß wird, wird erst fest, wenn sie weggeht. Wer sich einbaut, kommt also immer heraus. Setzlinge halten niemanden auf.

## Einstieg mit Maulwurf Mats

- Zu jedem Handgriff sagt Mats einen Satz, vom ersten Loch bis zum ersten Werkzeug aus Eisen (`packages/graben/src/guide.ts`, Vorgabe aus dem Konzept: je Schritt ein Handgriff, ein gesprochener Satz, ein Fingerzeig). Er steht 14 Sekunden an der Stelle des Ziels und kommt nach 45 Sekunden ohne Fortschritt wieder.
- Eine Fahne zeigt zum nächsten Baum, Felsen oder Erzbrocken, zum Lehm, zur Werkbank oder zum Ofen (`guideTarget`, gezeichnet von `ZielMarke`). Ein selbst gesetztes Ziel geht vor. Ist die Werkstatt dran, leuchtet ihr Knopf.
- Wer das Gebiet verlässt, wird zurückgerufen und sieht weiter die Fahne (bis 100 m vom Rand). Liegt der nächste Handgriff im anderen Gebiet, etwa das Bohnerz oder danach der Ofen, ruft niemand zurück: Die Fahne führt bis zu 500 m weit dorthin (`guideSite`).
- Wo man ist, ergibt sich nur aus Beutel, Werkzeug und Werkstatt. Es wird nichts gespeichert, und wer etwas schon hat, überspringt den Satz. Deshalb nutzt der Einstieg die gezählten Quest-Namen nicht: Ein Zähler bliebe bei allen hängen, die ihre Axt schon haben. Sie sind für die späteren Quests im Quest-Buch da.
- Die Sätze spricht Mats mit seiner Stimme aus dem Klang-Repo (`quests/mats-<Schlüssel>.mp3`, `useQuestVoice`), von selbst nur bei „automatisch vorlesen“, sonst nach Antippen. Ein geänderter Satz bleibt bis zur neuen Aufnahme stumm.
- **Kindertest am 28.12.2026** (drei Kinder, 7 bis 9 Jahre, noch ohne Mats): Steinaxt nach 7 Minuten mit Hilfe (Handy), gar nicht (Kindle, heiß und ruckelig), nach 4 Minuten (PC, hatte schon zugesehen). Nicht bestanden. Das Ziel oben wurde übersehen, ein Kind lief immer wieder weg, die Zahlen in der Leiste waren am Touchscreen weiß auf hellem Grund.
- **Zweiter Kindertest am 29.12.2026, mit Mats:** bestanden. Cornelius: „Mit Mats geht das prima. Die Kinder checken das.“ Zahl der Kinder und Dauer sind nicht notiert.

## Aufträge der Leute

Wer ein Werkzeug aus Eisen hat, wird um Hilfe gebeten: neun Bauaufträge, die meisten am Ostrand der Stadt, etwa ein Platz für die Hütte oder ein Teich für die Enten. Plätze, Ablauf und Offenes stehen in [`anliegen.md`](anliegen.md), Abschnitt „Im Spiel“. Mats' Sätze gehen in der Zielanzeige immer vor.

## Sammelbuch

Nur in Mutschelbach mit `?graben=1`: Menü → „Sammelbuch“. 71 Einträge in acht Abschnitten (Gesteine und Böden, Bäume, Kräuter, ferne Pflanzen, Orte, ferne Orte, Versuche am Boden, Versuche mit Holz). Daten und Fundregeln stehen in `packages/worlds/mutschelbach/src/aufbaubuch.ts`, geführt wird es von `ui/useAufbaubuch.ts`.

- Ein Fund ist entweder eine Tat (`Deed`), ein Modell der Welt, neben dem man zu Fuß steht (5 m), oder ein Ort. Im Flug und auf Fahrten zählt nichts.
- Offen steht da, wo man sucht; gefunden kommt ein Satz Wissen dazu.
- Gemerkt werden nur Kennungen, je Gerät, unter `brett-und-blatt:sammelbuch` (Welt `aufbau`). „Neu anfangen“ lässt das Buch stehen.
- Neue Taten (etwa Ofen und Erz) bekommen hier ihren Eintrag. Kennungen nie umbenennen, sonst ist der Fund weg.

## Anschluss an die offene Welt

- Bühne und Physik lesen `DigWork` als Höhenfeld; `covers(tx, tz)` sagt, welche Kacheln aus einer Grube kommen, `revision` steigt bei Änderungen.
- Die Welt liefert Grundgelände, Gestein und `mayChange(i, j)` (nein bei Bauten, Wegen, Wasser und auf der Steintreppe). Das sperrt Graben, Schütten und Rutschen: Neben einem Haus bleibt eine steile Kante stehen, das Haus verliert seinen Boden nicht. Dasselbe gilt für Werkbank und Ofen.
- `step(dt, …)` läuft einmal je Bild nach dem Lesen der Eingaben und vor der Bewegung der Figur.
- Gegraben wird an vier Stellen, drei davon auf den echten Lagern aus `vorkommen.ts` (`DEPOSITS` in `packages/worlds/mutschelbach/src/grabgebiete.ts`): `kalk-lehm` am Ostrand der Stadt (4 × 4 Kacheln mit dem ganzen Kalk- und dem ganzen Lehmlager) und `erz` auf der Kuppe dahinter (2 Kacheln, Bohnerz). Dazwischen sind es rund 250 m über freie Wiesen; ein Weg hin genügt, der Beutel fasst das Erz für zwei Eisen. Dazu kommen `sand` auf den Wiesen südlich der Stadt (2 × 2 Kacheln, das ganze Lager Flusssand) und `steilhang` neben der Steintreppe auf die Alb (2 Kacheln, für den Karrenweg). Neue Gebiete nur anhängen: `withArea` gibt sie älteren Ständen beim Öffnen unberührt dazu. Nur dort (und 3 m ringsum) gelten Modus „graben“, Leiste und Beutelbalken; LT und R schütten dann, statt zu benutzen.
- Man beginnt zwischen einem Wäldchen und Felsbrocken, die auf dem Kalk liegen; das Bohnerz zeigen rostrote Brocken. Das Gestein kommt ganz aus `HOME_STRATA`. Nur unter den Brocken und an den Lehmstellen der Fahne reicht das Lager bis 10 statt 40 cm unter das Gras (`outcrop`): Sonst brächte das erste Werkzeug sieben Waren Erde in den Beutel statt einer.
- Die Proben sichern unter eigener Kennung (`graben-probe`, `graben-probe-lager`) und berühren den Werkort des Passes nicht.
- **Frühere Stände am Hang** (`graben-probe-welt`, 28.12.2026) lassen sich unverändert weiterspielen: Wer einen hat, wird beim ersten Mal gefragt und kann danach im Weltmenü wechseln. Dort gilt weiter die alte Kachel (1, −9) mit erfundenem Kalk und erfundener Erzader (`SLOPE` in `grabgebiete.ts`, nicht ändern); auch die Probe an den gemeinsamen Bergen nutzt sie noch für Werkbank und Holz. Welches Gebiet gilt, folgt aus dem Stand (`areaOf`).
- Gesichert wird beim Loslassen, beim Graben jede Sekunde und beim Verlassen. Wer mitten im Graben neu lädt, verliert höchstens die letzte Sekunde, Boden und Beutel zusammen.

## Gefällte Bäume draußen

- Im Werkort stehen nur gefällte oder angeschlagene Bäume (`wild`, Eintrag `wildholz`, ab Fassung 6): Ort in Dezimetern, Uhrzeit, Fortschritt. Höchstens 2.000; der älteste fällt zuerst heraus. Welcher Baum dort steht, sagt die Welt (`WorkPlace.wildTree`), nie der Stand.
- Gezeichnet wird kein Baum zusätzlich: `KenneyMerged` nimmt gefällte über `gone` aus dem fertigen Netz, `Trauf.tsx` aus den Instanzen. Alle Stümpfe zusammen sind ein Zeichenaufruf. In der Physik liegen die Stämme im veränderlichen Teil der Abschnitte; beim Fällen wird nur der eine getauscht.
- Handy und „Sparsam“ zeichnen am Albtrauf weniger, dafür größere Kronen an anderen Stellen. Wer das Gerät oder die Stufe wechselt, sieht dort gefällte Bäume darum wieder stehen.
- Baut eine Gruppe zusammen, steht die Baumart im Handgriff (`wild` in `packages/graben/src/live.ts`): Nicht jedes Gerät zeichnet draußen dieselben Bäume, gerechnet werden muss aber überall dasselbe.
- In der Ferne gibt es Ausnahmen: Das geschlossene Walddach am Albtrauf und die Karte zeigen gefällte Bäume weiter.

## Noch offen

- Die gewählten Bodenbilder. Die Kiepe zeigt immer Steine, auch wenn der Beutel leer ist (das Modell ist ein Stück).
- Alle Kosten, Kräfte und Zeiten sind Startwerte; sie stehen als Zahlen oben in `tools.ts` und `stations.ts`, die Hinweise in `goal.ts` und `hud.ts`.
- Am Lehmlager liegt noch kein Zeichen, nur die Fahne führt hin; die Färbung des Bodens über den Lagern kommt eigens.
- Gemessen ist das große Gebiet (16 Kacheln) auf schwachen Geräten noch nicht.
- Auf der Probewiese haben Bäume, Felsen, Werkbank und Ofen keine Kollision, in der Welt schon.
- In der VR-Brille und in Räumen mit anderen wird nicht gegraben.
- Rechenzeit und Bedienung auf echten Handys und mit echtem Controller.

## Gelände planen (Probe)

`#/welt/mutschelbach?graben=1&auftrag=1`, unverlinkt (Paket G4 der [Geländeaufträge](../plaene/fabrik/gelaende-auftraege.md)). Im Weltmenü unter „Gerade“ steht „Gelände planen“. Die beiden Ecken tippt man auf dem Boden an (bei gefangener Maus mit dem Zielkreuz) oder setzt sie dort, wo die Figur steht, so auch mit dem Controller; dann wählt man Ebene, Rampe, Abtragen oder Kippe und die Zielhöhe als feste Zahl in halben Metern. Die Auftragsliste sagt, warum ein Auftrag ruht. Liegt eine Ecke auf einem offenen Auftrag, schließt die neue Fläche an dessen geplante Höhe an und darf in dessen Böschung reichen (nicht in der gemeinsamen Stadt: dort bleibt die Böschung beim älteren Auftrag). Rot heißt abtragen, blau aufschütten, ein dunkles Kreuz geht nicht. Aufträge lassen sich pausieren, vorziehen und abbrechen; der Boden bleibt dabei, wie er ist. Von Hand mitgraben zählt im Fortschritt. Abgearbeitet werden die Aufträge nur neben einer eigenen Fabrik mit Anlieferung (`?aufbau=1&auftrag=1`, [`fabrik.md`](fabrik.md), „Arbeiter an Geländeaufträgen“), sonst bleiben sie liegen.

Beim Anlegen werden die Kacheln des Auftrags samt einer Kachel Rand als offenes Land festgeschrieben. An den gemeinsamen Bergen und an Fabrikplätzen bleibt der Boden zu. Wo schon offenes Land liegt, entsteht später kein neues Grabgebiet (`withArea` lässt es aus).

## Geländeaufträge abarbeiten (Regeln)

Paket G5, `packages/graben/src/orders.ts`. Aufgerufen wird es allein von den Arbeitern der Fabrik (`packages/fabrik-gelaende/src/erdarbeit.ts`, Träger P9), in der gemeinsamen Stadt noch von niemandem.

- `DigWork.workOrder()` führt je Aufruf genau einen Handgriff aus (fällen, graben, schütten). Wie oft, bestimmt der Aufrufer; das Nachrutschen rechnet weiter `step`.
- Für mehrere Arbeiter zugleich: `nextOrderJob(scope)` plant nur, was `scope` zulässt (Punkte, Art, freie Haufen), `workOrder(job)` führt genau diesen Handgriff aus, soweit er dann noch geht (`renewJob`), sonst `null`.
- Bei einer Kippe lässt sich wählen, was darauf darf: alles, nur Erde, Lehm, Sand oder Kalk (`only` in `plan.ts`). Was ein Auftrag erlaubt, stand schon immer im Stand.
- Aushub liegt als Erdhaufen links neben dem ersten Sollpunkt des Auftrags und wird von dort verschüttet, ohne Zwischenstand unterwegs.
- Was keine Aufschüttung braucht und eine Ware ist (Lehm, Sand, Kalk, Erze, Salz), tragen die Arbeiter der eigenen Fabrik in ganzen Waren ins Lager: in ein Lagerhaus, das sie nimmt, sonst ins Baulager, wenn sich damit bauen lässt. Ohne passendes Lager in Reichweite bleibt es im Boden. Erde nimmt kein Lager.
- Gegraben wird nur, solange eine Aufschüttung noch Platz für den Stoff hat. Sonst meldet `orderState` `no-destination`, ohne Erde zum Schütten `no-material`.
- Reihenfolge: Vorrang, dann Aufträge mit eigenem Abtrag, dann das Alter. Innerhalb eines Auftrags erst Bäume, dann Schütten, dann Graben.
- Gesperrt wie beim Graben von Hand (`mayChange`), dazu Stationen, Aufträge der Leute, Wäldchenbäume und Erz ohne passende Hacke.
- Gestreute Wildbäume kommen über `WorkPlace.wildOn`; keine Welt liefert das bisher. Das Holz bleibt als Haufen liegen, Setzlinge gibt es dabei keine.
- Ein erreichter Auftrag wird `done`, sobald nichts mehr rutscht.
