# Bahnplanung: Strecken selbst abstecken

Teil des Echazwerks im Gelände (Masterplan B4). Das Paket `packages/bahn` rechnet aus selbst gesetzten Punkten den Verlauf, die Erdmengen und den Preis einer Strecke. Es ist im Spiel noch nirgends angeschlossen; Abstecken, Vorschau und Bauen kommen in Etappe D7.

## Was man wählt

Nichts legt sich von selbst. Man setzt die Punkte, je Punkt die Gleishöhe, je Knick den Bogenhalbmesser und je Abschnitt die Bauweise. Passt etwas nicht, kommt eine Meldung und keine stille Korrektur.

| Bauweise | Wirkung |
|---|---|
| Damm und Einschnitt (`earth`) | ebenes Planum, daneben die Böschung des Stoffs |
| Stützmauer (`wall`) | nur das Planum, Mauerfläche wird berechnet |
| Brücke (`bridge`) | der Boden bleibt; die Böschung eines anschließenden Damms reicht darunter, an einer Mauer nicht |

Stößt eine Mauer an Damm oder Brücke, wird die Stirnseite als Flügelmauer mitgerechnet. `walled` nennt die gehaltenen Punkte; dort darf beim Bauen nichts nachrutschen.

## Streckenarten

| Art | Steigung | kleinster Bogen |
|---|---|---|
| Karrenweg | 12 % | 6 m |
| Holzgleis | 6 % | 12 m |
| Eisenbahn | 4 %, mit Zahnstange 15 % | 40 m |

Ein Knick bis etwa 5° braucht keinen Bogen, mehr als 150° geht nicht. Tunnel gibt es nicht. Bliebe eine Wand stehen, die nicht hält (etwa zwei Arme einer Kehre in verschiedener Höhe), kommt die Meldung `slide`. Damm und Einschnitt sind höchstens 15 m hoch, Brücken 30 m. Alle Zahlen und Preise in `src/rules.ts` sind Startwerte, noch nicht erspielt.

## Rechnen

- Gespeichert wird nur die Eingabe (`Track`, `validTrack`), in ganzen Zentimetern.
- `surveyTrack(track, site)` liefert Meldungen, Höhenprofil, neue Höhen je Rasterpunkt, Aushub, Auftrag, Förderweg und Preis. Das Gelände liest es nur über `HeightField` aus `packages/gelaende`; Wasser und Tabuorte meldet der Aufrufer mit `site.blocked`.
- Der Verlauf kommt ohne Winkelfunktionen aus (Bogen durch Halbieren), damit er auf jedem Gerät gleich ist.
- Der Förderweg zählt nur, was vom Einschnitt in den Damm fährt; Übriges wird an Ort und Stelle abgelegt oder geholt.
- Die längste Strecke (64 Punkte, 6 km) braucht am Rechner einige Zehntelsekunden. D7 rechnet deshalb im Arbeitsfaden oder erst nach dem Loslassen.
- Gelesen wird nur der oberste Stoff. Weichere Schichten, die ein tiefer Einschnitt freilegt, sieht die Planung nicht.
- Die Böschungen sind 2 cm je Feld flacher als die Grenze des Stoffs, damit frisch Geschüttetes nicht rutscht.

## Offen bis D7

- Die neuen Höhen in Grabe- und Schüttbefehle übersetzen und prüfen, ob sie in einem eigenen Gebiet liegen (Randreihe bleibt fest).
- Schotter, Schwelle, Schiene, Quader und Eisenzahnrad im Warenkatalog (B2).
- Ab welchem Kapitel es welche Streckenart gibt (Techbaum, B3).
