# Wege und Bahnen selbst abstecken

Teil des Echazwerks im Gelände (Masterplan B4, T2 und Straßennetz). Das Paket `packages/bahn` rechnet aus selbst gesetzten Punkten den Verlauf, die Erdmengen, den Preis und die Fahrzeiten einer Strecke. Angeschlossen ist davon die Eisenbahn an der Fabrik (D7, siehe „Die Bahn im Spiel“).

## Was man wählt

Nichts legt sich von selbst. Man setzt die Punkte, je Punkt die Gleishöhe, je Knick den Bogenhalbmesser und je Abschnitt die Bauweise. Passt etwas nicht, kommt eine Meldung und keine stille Korrektur.

| Bauweise | Wirkung |
|---|---|
| Damm und Einschnitt (`earth`) | ebenes Planum, daneben die Böschung des Stoffs |
| Stützmauer (`wall`) | nur das Planum, Mauerfläche wird berechnet |
| Brücke (`bridge`) | der Boden bleibt; die Böschung eines anschließenden Damms reicht darunter, an einer Mauer nicht |
| Dem Gelände folgen (`ground`) | nur Trampelpfad: nichts wird gegraben, Höhen und Steigung (über 4 m gemessen) kommen vom Gelände. Er hat kein Planum: Kehren dürfen sich bis auf 2 m nahekommen |

Stößt eine Mauer an Damm oder Brücke, wird die Stirnseite als Flügelmauer mitgerechnet. `walled` nennt die gehaltenen Punkte; dort darf beim Bauen nichts nachrutschen.

## Wegarten

| Art | Steigung | kleinster Bogen | höchste Brücke | Fahrzeuge |
|---|---|---|---|---|
| Erdweg (`trail`) | 25 % | 2 m | 6 m (Steg) | Esel |
| Schotterweg aus Kalkstein (`path`) | 12 % | 6 m | 12 m | Esel, Ochsenwagen, Kutsche |
| Pflasterstraße mit Kopfstein (`road`) | 10 % | 8 m | 20 m | Esel, Ochsenwagen, Kutsche |
| Holzgleis (`wood`) | 6 % | 12 m | 15 m | Loren |
| Eisenbahn (`rail`) | 4 %, mit Zahnstange 15 % | 40 m | 30 m | Zug |

Ein Knick bis etwa 5° braucht keinen Bogen, mehr als 150° geht nicht. Tunnel gibt es nicht. Bliebe eine Wand stehen, die nicht hält (etwa zwei Arme einer Kehre in verschiedener Höhe), kommt die Meldung `slide`. Damm und Einschnitt sind höchstens 15 m hoch. Wo ein Pfad auf dem Gelände an Erdbau, Mauer oder Brücke anschließt, darf die Stufe höchstens 50 cm sein (`step`). Über Wasser führt jede Wegart nur mit einer Brücke. Alle Zahlen und Preise in `src/rules.ts` sind Startwerte, noch nicht erspielt. Der Erdweg kostet nichts, außer Steg und Mauer.

## Fahrzeiten

`travelTicks(line, kind, vehicle)` (mit `Survey.line`) gibt die Fahrzeit hin und zurück in Takten (20 je Sekunde), `null` heißt: fährt dort nicht. Höhe zählt als zusätzlicher Weg, bergauf doppelt so stark wie bergab; wie empfindlich ein Fahrzeug ist, steht in `VEHICLES` (`src/travel.ts`). Ladung, Halte und Durchsatz rechnen die Linien (T1). Holzrutsche gibt es nicht; die Greifenpost (T6) fliegt gerade von Horst zu Horst (`works.ts`); Kahn und Floß (T5) fahren dem Fluss nach und rechnen in `packages/fabrik-gelaende/src/river.ts`.

## Tempo und Wegwahl

Startwerte, noch nicht erspielt und von Cornelius noch nicht bestätigt. Kinder laufen auf der Wiese so schnell wie bisher; gebremst werden nur Lieferanten und Fahrzeuge.

| km/h | Wiese | Erdweg | Schotterweg | Pflasterstraße |
|---|---|---|---|---|
| Esel | 5 | 10 | 20 | 30 |
| Ochsenwagen | – | – | 15 | 20 |
| Pferdekutsche | – | – | 20 | 30 |

`new RoadNet(strecken, offen).route(von, nach, fahrzeug)` (`src/route.ts`) sucht den schnellsten Weg nach Reisezeit:

- Strecken lassen sich alle 10 m betreten und verlassen. Sie sind verbunden, wo sie sich bis auf 3 m nahekommen und höchstens 1,5 m Höhenunterschied haben.
- Der Esel darf von überall geradeaus über die Wiese, auch zwischen zwei Wegen, aber nicht mitten von einer Brücke. Ob dort Wasser oder ein Gebäude im Weg ist, sagt `offen(a, b)`. Um ein Hindernis herum wird nicht gesucht.
- Wagen und Kutschen laden höchstens 8 m neben dem Weg.
- Jede Route wird je Netz einmal gerechnet und gemerkt. Nach einer Änderung an einer Strecke baut man ein neues Netz.
- Gemessen am Rechner der Cloud: 10 km Straßen mit Kreuzungen (1.020 Haltepunkte) in 12 ms gebaut, zwei Routen in 80 ms. Auf Handy und Tablet ist das nicht gemessen; dort im Arbeitsfaden rechnen.

Pfade, die von selbst durch häufiges Laufen entstehen, sind nur ein Vorschlag und nicht gebaut.

## Rechnen

- Gespeichert wird nur die Eingabe (`Track`, `validTrack`), in ganzen Zentimetern.
- `surveyTrack(track, site)` liefert Meldungen, Höhenprofil, neue Höhen je Rasterpunkt, Aushub, Auftrag, Förderweg und Preis. Das Gelände liest es nur über `HeightField` aus `packages/gelaende`; Wasser und Tabuorte meldet der Aufrufer mit `site.blocked`.
- Der Verlauf kommt ohne Winkelfunktionen aus (Bogen durch Halbieren), damit er auf jedem Gerät gleich ist.
- Der Förderweg zählt nur, was vom Einschnitt in den Damm fährt; Übriges wird an Ort und Stelle abgelegt oder geholt.
- Die längste Strecke (64 Punkte, 6 km) braucht am Rechner einige Zehntelsekunden. D7 rechnet deshalb im Arbeitsfaden oder erst nach dem Loslassen.
- Gelesen wird nur der oberste Stoff. Weichere Schichten, die ein tiefer Einschnitt freilegt, sieht die Planung nicht.
- Die Böschungen sind 2 cm je Feld flacher als die Grenze des Stoffs, damit frisch Geschüttetes nicht rutscht.

## Streckenvorschlag (B1, Knopf seit B2)

`suggestTrack(site, start, end, {maxGrade, radius, maxPoints})` (`src/suggest.ts`) entwirft eine Eisenbahn zwischen zwei Punkten. Der Vorschlag ist eine gewöhnliche Strecke zum Weiterändern; gebaut wird dadurch nichts. Im Spiel heißt der Knopf „Weg vorschlagen“ (B2 im [Plan der Bahn](../plaene/fabrik/bahn.md)).

- Zurück kommt nur, was `surveyTrack` ohne Meldung annimmt, sonst `null`. `null` heißt „nichts gefunden“, nicht „unmöglich“: Suche und Vermessungen sind begrenzt.
- `start` und `end` haben Lage und Gleishöhe in ganzen Zentimetern und bleiben genau so stehen. Steigung und Halbmesser dürfen strenger sein als die Regel der Eisenbahn, lockerer werden sie nie. Ohne Angabe höchstens 40 Punkte.
- Gesucht wird auf einem Raster von 8 bis 16 m in 16 Richtungen, höchstens 200 bis 600 m neben den Enden. Danach fallen Knicke weg, die nichts sparen; das Höhenprofil gleicht Damm und Einschnitt etwa aus.
- Über Wasser und ab 8 m Dammhöhe kommt eine Brücke, am Ufer und wo die Böschung nicht passt eine Mauer. Zahnstangen schlägt er nicht vor.
- Gemessen am ausgelasteten Desktop, 120 zufällige Hügelfelder mit Häusern und Tümpeln, rund 450 m Luftlinie: 111 Vorschläge, meist 0,1 bis 0,6 s; ohne Ergebnis bis gut 4 s. Auf Handy und Tablet nicht gemessen, deshalb im Arbeitsfaden rechnen.
- Bedienung (B2): „Weg vorschlagen“ erscheint, sobald erster und letzter Punkt an Lagern auf zwei Plätzen liegen, und ersetzt die Pflöcke dazwischen; höchstens 40 Punkte, mit dem gewählten Halbmesser und der gewählten Steigung. Gerechnet wird im Arbeitsfaden (`console/bahn/railSuggest.ts`, `railSuggest.worker.ts`), Gelände und Häuser gehen als Ausschnitt mit. Wer währenddessen Punkte oder Grenzen ändert, bricht die Suche ab.

## Die Bahn im Spiel (D7, erster Teil)

Unverlinkt unter `#/welt/mutschelbach?fabrik=1&bahn=1` (allein) und in der Gruppe unter `#/welt/mutschelbach?gruppe=<Kennung>&bahn=1`. Code in `apps/web/src/console/bahn/`.

- **Abstecken:** In der Nähe der Fabrik „Gleise verlegen“. Antippen (oder „Punkt in die Mitte“) setzt Pflöcke; der erste und der letzte liegen höchstens 14 m neben einem Lager, eines am Hang, eines am Talplatz. Je Punkt „Höher“ und „Tiefer“, je Abschnitt Damm, Mauer, Brücke und Zahnstange; „Gleichmäßig steigen“ verteilt die Höhen. Unter „Mehr“ wählt man je Strecke den Bogenhalbmesser (40, 60 oder 90 m) und die größte Steigung (2, 3 oder 4 %). Die Steigung prüft nur strenger, gilt für Abschnitte ohne Zahnstange und wird nicht mit der Strecke gespeichert. Ein Pflock höchstens 8 m neben dem Ende einer gebauten Strecke rastet dort ein, samt Höhe. E und Q heben und senken den gewählten Punkt. Unter Häusern und Bändern wird nicht gebaut.
- **Ziehen (1.1.2027):** Nach dem ersten Pflock folgt die Strecke dem Zeiger: der Maus, dem Finger, der am letzten Pflock zieht, oder der Bildmitte beim Schieben mit den Knöpfen. Blau passt sie, rot nicht, und ein Satz sagt warum (`console/bahn/railAim.ts`). Passt beim zweiten Tipp am anderen Lager die gerade Strecke nicht, läuft „Weg vorschlagen“ von selbst; findet sich nichts, bleiben die eigenen Punkte. Gebaut wird weiter erst mit „Gleis bauen“. Die Suche ersetzt dabei die gerade Strecke durch Punkte mit Bögen. Gespeichert wird nichts Neues.
- **Planung (B4, nur allein):** Führt die abgesteckte Strecke von einem Lager zu einem auf einem anderen Platz, legt „Planung speichern“ sie ab, auch mit Meldungen (etwa zu steil): ohne Linie, Zug und Erdbau, als durchsichtige Strecke in der Welt. Höchstens 4 Planungen. Unter „Mehr“ stehen sie mit „Ändern“ (ersetzt beim Speichern bzw. erledigt sich beim Bauen), „Verwerfen“ (ohne Rückfrage, wie „Abbauen“) und „Bauen“. „Bauen“ baut gleich, wenn es nichts zu melden und nur eine Ware gibt, sonst öffnet sich die Planung. Gespeichert wird je Gerät unter `brett-und-blatt:bahnplan:<Fabrik>` (`RailPlan {track, from, to}`, Lager als Kennung des Platzes und des Lagers); „Neu anfangen“ und das Entfernen des Passes löschen sie mit den Gleisen. Die gewählte Steigung wird auch hier nicht gespeichert, der Halbmesser steht nur in Strecken mit Knick. In Klassenstädten und der öffentlichen Stadt stehen Planungen im gemeinsamen Stand (B8, Schalter `stadt-gleisplan`, aus; Regeln in [`stadtwelt.md`](stadtwelt.md), „Gleise planen“; Bedienung in `console/bahn/CityPlans.tsx`).
- **Erdbau als Auftrag (B5, nur allein):** Mit `?aufbau=1&anlieferung=1&auftrag=1&bahn=1` und einer Fabrik mit Trägern gibt „Gleis bauen“ zuerst den Boden in Auftrag (`TerrainOrder` mit `origin: 'rail'`, `console/bahn/railEarth.ts`). Die Strecke bleibt so lange Planung; unter „Mehr“ steht, wie viele Stellen fertig sind und woran es hängt. Ist der Boden fertig, entsteht das Gleis von selbst; gibt es am Start mehrere Waren und wurde beim Bauen keine gewählt (oder die Seite neu geladen), fragt das Bedienfeld danach. „Verwerfen“ und eine geänderte Strecke ziehen den Auftrag zurück, der Boden bleibt.
  - Gespeichert wird nur der Auftrag samt Erdhaufen im Werkort. Planung und Gleis finden ihn über `refOf(track)`, eine Kennung aus den Punkten der Strecke; wie sie gerechnet wird, darf sich nie ändern.
  - Böschungen sind höchstens `ORDER_STEP` steil (`Site.maxStep`), auch im Fels. Wege, Wasser und Häuser der Welt lassen sich nur mit einer Brücke queren. Stützmauern hält der Auftrag (`walled`), dort rutscht nichts.
  - Strecken mit fertigem Bahnauftrag zeigen den echten Boden (höchstens 5 cm neben der Gleishöhe), alle anderen weiter das Erdprofil (`earthwork`). Gibt es den Auftrag nicht mehr (Graben neu begonnen), liegt wieder das Erdprofil darüber.
  - Unter Gleisen und auf fertigem Bahnboden wird nicht gegraben, geschüttet, geebnet oder gebaut; der Auftrag lässt sich erst abbrechen, wenn das Gleis weg ist. „Abbauen“ nimmt ihn mit, der Boden bleibt.
  - Noch nicht erspielt: Der Boden für 149 m Gleis zwischen Hang und Talplatz braucht rund 820 Waren Erde, die von anderswo kommen müssen.
- **Material (B6, nur allein):** In einer Fabrik mit Anlieferung und Beutel (`?aufbau=1&anlieferung=1&bahn=1`) kostet jedes neue Gleis, was `Survey.cost` nennt. „Gleis bauen“ speichert die Planung und bestellt bei den Trägern (`console/bahn/railGoods.ts`); geliefert wird an das Lager am Anfang, geholt wie für Baustellen aus Baulagern und Lagern bis 128 m. Was im Beutel ist, liegt sofort dort; Baustellen gehen vor. Erst wenn alles da und mit B5 auch der Boden fertig ist, liegt das Gleis, und die Bestellung ist verbaut. Unter „Mehr“ steht je Ware, wie viel da ist und was im Lager fehlt.
  - Gespeichert wird nur die Bestellung im vorhandenen Eintrag `fuhren`; sie nennt keine Planung. Im selben Besuch merkt sich `RailStore.orders` die Zuordnung. Nach dem Laden zählen Lieferort und die Mengen von Schienen, Schwellen, Schotter und Zahnrädern: Sie hängen nur an der Strecke, die Quader für Brücken und Mauern dagegen am Boden, den der Erdbau ändert.
  - Passen nach dem Laden nicht gleich viele Planungen wie Bestellungen zusammen, ist die Planung verworfen oder geändert oder fehlt das Lager am Anfang, kommt alles ins Baulager (`gibGleisZurueck`). Dann steht an der Planung „Bauen“ oder „Material bestellen“. Wird der ganze Bauplatz entfernt, geht das Bestellte ins Baulager des nächsten Platzes.
  - Bestellt bleibt bestellt: Der Preis gilt vom Tippen auf „Gleis bauen“ an. Wer erst nach dem Erdbau neu bestellt, zahlt für Mauern weniger, weil der Boden dort schon passt.
  - **Abbauen (B7):** Ein Gleis merkt sich beim Verlegen, was wirklich geliefert wurde (`Rail.delivered`, optional). „Abbauen“ legt genau das ins Lager am Anfang zurück; was dort nicht passt (Größe oder Lagerware) oder wenn das Lager fehlt, kommt ins Baulager desselben Platzes. Unter „Mehr“ steht das schon vorher. Der Boden bleibt. Gleise ohne das Feld (alte und kostenlose) geben nichts zurück, nachgetragen wird nichts. Wird ein Bauplatz entfernt, verschwinden seine Gleise wie bisher ohne Rückgabe.
- **Bauen:** kostet ohne Anlieferung nichts. Ohne Geländeaufträge oder Träger entsteht das Gleis wie bisher sofort. Damm und Einschnitt werden nur über das Gelände gelegt (`earthwork`), der Boden des Spielstands bleibt.
- **Zug:** eine gewöhnliche Linie (T1) mit dem Fahrzeug „Zug“, eine Lok mit zwei Wagen, mit „was da ist“. Ladung höchstens, was in die Lager passt. „Abbauen“ entfernt Gleis und Linie.
- **Speichern:** die Strecken wie die Fabrik selbst je Gerät (nicht je Pass) unter `brett-und-blatt:bahn:solo`; Fabrikstand, Kern und Gruppenformat sind unverändert.
- **In der Gruppe:** Linie und Gleis gehen als ein Zug (`rail`) in die gemeinsame Reihe und stehen im Stand der Gruppenfabrik (Eintrag `gleise` neben den Bauplätzen, `packages/fabrik-gelaende/src/rails.ts`). Abbauen ist der gewöhnliche Zug `unline`; alle in der Gruppe dürfen beides. Höchstens 40 Punkte, damit der Zug in eine Nachricht passt.
  - **Fahrzeit (B8):** Der Zug `rail` nennt keine Fahrzeit mehr. Server und Geräte rechnen sie selbst aus der Strecke (`railTravel` in `rails.ts`); was ein Gerät trotzdem mitschickt, zählt nicht. In Städten muss das Gleis an seinen beiden Lagern beginnen und enden (`docksAt`, 14 m), sonst wäre ein kurzes Gleis irgendwo eine Abkürzung. Ob es zu steil ist oder durch ein Haus führt, prüft weiter nur das Gerät.
  - **Zurücknehmen (B8):** Trägt ein Gleis `delivered`, steht das im Protokoll der Stadt hinter `#` und kommt mit dem Gleis zurück. Aus einem Zug `rail` darf das Feld nur die Rücknahme der Leitung setzen (`CitySite`); sonst bekommen es nur geplante Gleise.
- **Offen:** wirklich gegrabener Bahnboden in der Stadt (dort arbeitet noch niemand Geländeaufträge ab), Freigabe des Datenschutztexts für Planungen, Probe auf Kindle und mit Kindern. Wer nach dem Gleisbau dort baut, ändert die Strecke nicht.

## Offen bis zum Einbau

- Schotter, Schwelle, Schiene, Quader und Eisenzahnrad im Warenkatalog (B2).
- Ab welchem Kapitel es welche Wegart, Brücke und welches Fahrzeug gibt (Techbaum, B3).

### Hilfe beim Verlegen (29.12.2026, zweiter Schritt)

Cornelius fand ohne Erklärung nicht hinein. Seitdem führt Maulwurf Mats (`console/bahn/railGuide.ts`, rein aus dem Stand abgeleitet, nichts gemerkt): draußen und in der Bauansicht, was noch fehlt; beim Verlegen den nächsten Handgriff. Er ersetzt dort die Starthilfe der Fabrik, die passenden Knöpfe blinken. Gelbe Pfeile stehen über den Lagern, ein Tipp auf Lager oder Pfeil setzt den Punkt von selbst daneben (`dockAt`), „Zahnrad einbauen“ löst das Steigungsproblem. Höhen, Damm, Mauer, Brücke, einzelne Zahnstange und „Abbauen“ liegen hinter „Mehr“.

Die Sätze (zum Einsprechen):

- Dein Zug braucht Ware. Tippe auf „Haus“ und „Steinbruch“, dann an die helle Fläche.
- Stell am Hang einen „Stapelplatz“ auf. Dort wird dein Zug beladen.
- Wähle „Bahn“ und tippe erst den Steinbruch an, dann zweimal den Stapelplatz.
- Dein Zug braucht ein Ziel. Tippe auf „Talplatz“ und bau dort einen Stapelplatz.
- Tippe dicht neben einen gelben Pfeil. Dort beginnt dein Gleis.
- Das ist zu weit weg. Tippe „Punkt weg“ und dann dichter an einen Pfeil.
- In diesem Lager gibt es keine Ware. Beginne bei einem anderen Pfeil.
- Sehr gut! Schieb die Karte und setze Punkte bis zum Pfeil am anderen Lager.
- Ziel auf einen gelben Pfeil und setz dort den ersten Punkt. (mit der Figur)
- Das ist zu weit weg. Nimm den Punkt weg und ziel auf einen Pfeil. (mit der Figur)
- Sehr gut! Lauf weiter und setz Punkte bis zum Pfeil am anderen Lager. (mit der Figur)
- Da steht etwas im Weg. Tippe „Punkt weg“ und führ das Gleis daran vorbei.
- Zu steil für den Zug! Tippe auf „Zahnrad einbauen“.
- Auch mit Zahnrad zu steil. Nimm Punkte weg und fahr einen Umweg.
- Dein Gleis passt! Tippe auf „Gleis bauen“.
- Ich suche einen Weg. Das kann ein paar Sekunden dauern.
- Ich habe keinen Weg gefunden. Setz selbst Punkte, vielleicht geht es doch.
- Hallo! Für deinen Zug fehlt noch etwas. Tippe auf „Bauen“, ich zeige dir, was.
- Alles da! Tippe auf „Fertig“ und dann auf „Gleise verlegen“.
- Alles da! Tippe jetzt auf „Gleise verlegen“.
- Dein Zug fährt! Lauf zu den Gleisen und schau ihm zu.
- Dein Zug fährt! Jetzt etwas Großes: „Bauen“, „Mehr“, „Großprojekt“.
- Deine Arbeiter machen gerade den Boden für dein Gleis fertig.
- Es fehlt Erde für dein Gleis. Plane im Menü unter „Gelände planen“ eine tiefere Ebene, dort graben die Arbeiter sie aus.
- Beim Graben bleibt Erde übrig. Plane im Menü unter „Gelände planen“ eine Kippe, dort kommt sie hin.
- Hier kommen deine Arbeiter nicht hin. Leg näher am Gleis einen Bauplatz an.
- Hier gibt es keine Arbeiter, die den Boden für dein Gleis fertig machen.
- Hier kann gerade niemand graben. Etwas steht im Weg, oder das Erz ist noch zu hart für dein Werkzeug.
- Der Auftrag für dein Gleis macht Pause. Im Menü unter „Gelände planen“ geht es weiter.
- Der Boden ist fertig, aber mehr als 4 Gleise gehen nicht. Bau erst ein altes ab.
- Der Boden ist fertig, aber an einem Ende fehlt das Lager. Stell dort wieder eins auf.
- Der Boden ist fertig, aber im Lager am Anfang gibt es keine Ware.
- Der Boden für dein Gleis ist fertig. Wähle unter „Gleise verlegen“ und „Mehr“, was der Zug fahren soll.
- Hier steht oder liegt etwas, das bleiben muss. Führ das Gleis daran vorbei oder nimm eine Brücke.
- Hier liegt schon ein Gleis, dessen Boden bleiben muss. Halte mehr Abstand oder bleib auf seiner Höhe.
- Die Träger bringen das Material für dein Gleis.
- Für dein Gleis fehlt Material. Unter „Gleise verlegen“ und „Mehr“ steht, was.
- Für dein Gleis ist noch kein Material bestellt. Tippe unter „Gleise verlegen“ und „Mehr“ auf „Material bestellen“.
