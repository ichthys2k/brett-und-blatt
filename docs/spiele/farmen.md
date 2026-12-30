# Farmen: Zäune, Gehege, Felder

Teil des Echazwerks im Gelände (Masterplan L1 bis L5, #2577). Felder und Zäune baut man von Hand, danach liefert die Farm im Rechenkern mit fester Rate. Nichts verhungert oder verwelkt. Der Hof in der Feldflur ([`brezelbach-hof.md`](brezelbach-hof.md), `packages/hof`) bleibt davon unberührt.

## Stand

L1 (Zäune, Gehege, Äcker), L2 (Ertrag im Rechenkern, [`fabrik.md`](fabrik.md)) L3 (Säen und Ernten), L4 (Tiere) und L5 (Dung, Wasser, Bienen), alles auf der Probewiese: Logik in `packages/farmen`, Bedienung auf der unverlinkten Probewiese `#/graben` ([`graben.md`](graben.md)). In der offenen Welt noch nicht.

| Datei | Inhalt |
|---|---|
| `src/cells.ts` | Zaun, Tor und Acker je 1-m-Baufeld setzen und wegnehmen, Ablehnungsgründe, Prüfung gespeicherter Stände |
| `src/ground.ts` | Höhe, Nässe und Boden eines Baufelds aus dem [Höhenvertrag](gelaende-vertrag.md) |
| `src/crops.ts` | Saat, Wachstum, Ernte und Hofstapel, gerechnet aus der Uhrzeit |
| `src/animals.ts`, `src/follow.ts` | Tiere anlocken, halten, Nachwuchs; Folgen entlang der Spur |
| `src/find.ts` | Gehege, Felder und offene Zaunenden erkennen, Platz für Tiere |
| `src/stroke.ts`, `src/hud.ts` | Handgriff, Meldungen und Werkzeuge in der Leiste |
| `apps/web/src/console/graben/FarmMesh.ts`, `useFarm.ts` | Bild und Ablage der Probe |

## Höfe in der Fabrik

Seit dem 30.12. gibt es die Farm-Gebäude auch in der Fabrik im Gelände, in der Bauleiste unter „Hof“, mit eigenen, einfacheren Regeln (`packages/fabrik-gelaende/src/farms.ts`):

- **Zaun** (1 Holz je Feld) und **Ackerstück** (kostenlos) zieht man wie Wellen. Bahnen schließen nicht daran an.
- **Gehege:** eine Fläche am Haus, die nirgends offen bis zum Rand des Bauplatzes ist und an der mindestens ein Zaun steht. Häuser zählen als Wand. Tore braucht es nicht, die Tiere ziehen von selbst ein.
- **Tiere:** freie Felder ÷ Platz je Tier (Huhn 2, Schaf und Ziege 6, Kuh 12), mindestens zwei, höchstens so viele wie das Rezept erlaubt. Eine geteilte Fläche bekommt der ältere Hof.
- **Acker:** Ackerstücke, die am Haus oder aneinander hängen, höchstens 64.

Die Regeln unten (Anlocken, Säen, Wasser, Dung, Bienen) gelten nur auf der Probewiese.

## Regeln der Probewiese

- **Baufeld:** 1 m wie in der Fabrik, je Feld ein Stück. Ein Tor hält Tiere wie ein Zaun und ersetzt ein Zaunstück direkt.
- **Gehege:** waagerecht und senkrecht vom Rand der Baufläche nicht erreichbar. Schräg gesetzte Zäune halten, die Ecken eines Rechtecks sind also freiwillig. Ohne Tor kommt kein Tier hinein.
- **Gelände:** nie auf nassem Grund. Zaun bis 100 cm Höhenunterschied je Feld, Acker bis 25 cm und nur auf Erde, Lehm oder unberührtem Boden. Weide ist bis 50 cm Unterschied nutzbar, Ziegen nutzen bis 100 cm.
- **Graben danach:** Zäune bleiben stehen; Acker und Weide zählen nur, was noch passt. Nichts wird von selbst entfernt.
- **Platz je Tier** (kleinste Weide): Huhn 2 m² (4), Schaf und Ziege 6 m² (12), Kuh 12 m² (24), höchstens 24 Tiere je Gehege.

- **Säen und ernten:** Die Hacke lockert den Boden und sät gleich (Korn, Flachs oder Krapp). Nach 90 Sekunden ist das Feld reif; wer mit der Hacke darübergeht, erntet 1 Ware auf den Hofstapel, und die Pflanze wächst wieder. Nichts verwelkt. Mit dem Acker verschwindet die Saat.

- **Wasser:** Ein Brunnen oder nasser Grund bis 4 m (auch schräg) lässt ein Feld in 60 statt 90 Sekunden reifen.
- **Dung:** Liegt ein Gehege mit Tieren bis 8 m entfernt, bringt jede Ernte 2 statt 1.
- **Bienen:** Ein Bienenkorb gibt alle 3 Minuten 1 Honig und 1 Wachs, wenn bis 6 m Flachs oder Krapp wachsen. Geerntet wird mit der Hand am Korb.

- **Tiere:** Vier wilde Tiere (Huhn, Schaf, Ziege, Kuh) stehen an festen Stellen. Wer die Haupthandlung auf eines richtet, füttert es mit Korn vom Hofstapel (1, 2, 2, 3), und es folgt, höchstens drei zugleich. In einem Gehege mit Platz bleibt es; verschiedene Arten teilen sich die Weide. Füttert man eines von zwei großen derselben Art, gibt es ein Junges (höchstens eines je Minute und Art je Gehege), das 90 Sekunden braucht. Kein Tier hungert, läuft weg oder stirbt.

Alle Zahlen sind Startwerte und nicht mit Kindern erprobt.

## Bedienung (Probewiese)

Zaun, Tor und Hacke liegen auf Platz 7 bis 9 neben den Stoffen (Ziffer, LB/RB, Antippen). Das dritte Werkzeug wechselt zwischen Korn, Flachs, Krapp, Brunnen und Bienenkorb, wer es noch einmal antippt (Ziffer 9) oder mit LB/RB weiterblättert; mehr als neun Plätze hat keine Leiste. Haupthandlung (Linksklick, F, RT, Daumenknopf, ruhender Finger) setzt, die zweite (Rechtsklick, R, LT) nimmt weg; gehalten und weitergegangen entsteht eine Reihe. Zäune halten die Figur auf, durch das Tor geht man. Rote Klötze zeigen offene Zaunenden, fertige Gehege werden hellgrün, Zeilen nennen Platz, Ackerfläche, reife Felder und den Hofstapel. Die Probe sichert unter `brett-und-blatt:graben-farm` und `…:graben-saat` bzw. `…:graben-tiere` und berührt keinen Werkort.

## Offen

- Einbau in Mutschelbach, sobald das Graben dort drin ist (nach A5).
- Wer führt, speichert `FarmCells` im Werkort (B5/B6); Zaunstücke aus Holz als Kosten erst mit D2/D3.
- Hofstapel, Tiere und Rechenkern sind noch nicht verbunden (mit dem Werkort, nach D4); die Tiere liefern deshalb noch nichts.
- Die Tiere sind einfache Klötzchen (`AnimalMesh.ts`), die Modelle noch nicht ausgewählt. Keine Klänge.
- Honig und Wachs haben noch keine Verwendung.
