# Wege und Bahnen selbst abstecken

Teil des Echazwerks im Gelände (Masterplan B4 und T2). Das Paket `packages/bahn` rechnet aus selbst gesetzten Punkten den Verlauf, die Erdmengen, den Preis und die Fahrzeiten einer Strecke. Es ist im Spiel noch nirgends angeschlossen; Abstecken, Vorschau und Bauen kommen mit den Etappen im Spiel (Bahn: D7).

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
| Trampelpfad (`trail`) | 25 % | 2 m | 6 m (Steg) | Esel |
| Feldweg (`path`) | 12 % | 6 m | 12 m | Esel, Ochsenwagen, Kutsche |
| Steinstraße (`road`) | 10 % | 8 m | 20 m | Esel, Ochsenwagen, Kutsche |
| Holzgleis (`wood`) | 6 % | 12 m | 15 m | Loren |
| Eisenbahn (`rail`) | 4 %, mit Zahnstange 15 % | 40 m | 30 m | Zug |

Ein Knick bis etwa 5° braucht keinen Bogen, mehr als 150° geht nicht. Tunnel gibt es nicht. Bliebe eine Wand stehen, die nicht hält (etwa zwei Arme einer Kehre in verschiedener Höhe), kommt die Meldung `slide`. Damm und Einschnitt sind höchstens 15 m hoch. Wo ein Pfad auf dem Gelände an Erdbau, Mauer oder Brücke anschließt, darf die Stufe höchstens 50 cm sein (`step`). Über Wasser führt jede Wegart nur mit einer Brücke. Alle Zahlen und Preise in `src/rules.ts` sind Startwerte, noch nicht erspielt. Der Trampelpfad kostet nichts, außer Steg und Mauer.

## Fahrzeiten

`travelTicks(line, kind, vehicle)` (mit `Survey.line`) gibt die Fahrzeit hin und zurück in Takten (20 je Sekunde), `null` heißt: fährt dort nicht. Höhe zählt als zusätzlicher Weg, bergauf doppelt so stark wie bergab; wie empfindlich ein Fahrzeug ist, steht in `VEHICLES` (`src/travel.ts`). Ladung, Halte und Durchsatz rechnen die Linien (T1). Holzrutsche, Floß und Kahn (T5) und die Greifenpost gibt es hier nicht.

## Rechnen

- Gespeichert wird nur die Eingabe (`Track`, `validTrack`), in ganzen Zentimetern.
- `surveyTrack(track, site)` liefert Meldungen, Höhenprofil, neue Höhen je Rasterpunkt, Aushub, Auftrag, Förderweg und Preis. Das Gelände liest es nur über `HeightField` aus `packages/gelaende`; Wasser und Tabuorte meldet der Aufrufer mit `site.blocked`.
- Der Verlauf kommt ohne Winkelfunktionen aus (Bogen durch Halbieren), damit er auf jedem Gerät gleich ist.
- Der Förderweg zählt nur, was vom Einschnitt in den Damm fährt; Übriges wird an Ort und Stelle abgelegt oder geholt.
- Die längste Strecke (64 Punkte, 6 km) braucht am Rechner einige Zehntelsekunden. D7 rechnet deshalb im Arbeitsfaden oder erst nach dem Loslassen.
- Gelesen wird nur der oberste Stoff. Weichere Schichten, die ein tiefer Einschnitt freilegt, sieht die Planung nicht.
- Die Böschungen sind 2 cm je Feld flacher als die Grenze des Stoffs, damit frisch Geschüttetes nicht rutscht.

## Offen bis zum Einbau

- Die neuen Höhen in Grabe- und Schüttbefehle übersetzen und prüfen, ob sie in einem eigenen Gebiet liegen (Randreihe bleibt fest).
- Schotter, Schwelle, Schiene, Quader und Eisenzahnrad im Warenkatalog (B2).
- Ab welchem Kapitel es welche Wegart, Brücke und welches Fahrzeug gibt (Techbaum, B3).
