# Mutscheltag – Würfeln um die Mutschel

| Steckbrief | |
|---|---|
| Spieler | 2–6 |
| Modi | Solo, Hot-Seat, online |
| Muster | offen; beim Wächter liegen zwei Würfel unter dem Becher (nur der Platz am Zug darf schauen, `playerView` verbirgt sie) |
| Bausteine | Würfel, Becher, Strichliste |
| Ordner | `packages/games/mutscheltag` |
| Stand | umgesetzt 20.12.2026 (Refs #2081); Wappen und Kachelbild offen |

Am Reutlinger Mutscheltag (Mutschelmontag, Montag nach Neujahr) würfeln die Reutlinger mit drei Würfeln um Mutscheln. Gespielt wird mit Strichen: Wer verliert, bekommt einen Strich, wer am Ende die wenigsten hat, gewinnt.

## Quelle

- GEA (Reutlinger General-Anzeiger): „Traditionelle Würfelspiele zum Reutlinger Mutscheltag zum Nachspielen“, https://www.gea.de/reutlingen_artikel,-traditionelle-w%C3%BCrfelspiele-zum-reutlinger-mutscheltag-zum-nachspielen-_arid,6705630.html. Die Regeln hier sind in eigenen Worten nachgebaut.
- Brauch und Heimatbuch: laut Wikipedia („Mutscheltag“) im Reutlinger Heimatbuch von 1954 beschrieben.

## Aufbau

Option `variante` wählt eines von fünf Spielen, Option `rounds` die Zahl der Runden (Standard 5). Reihum beginnt jede Runde ein anderer Platz. Wer verliert, bekommt in der Runde einen Strich (bei Gleichstand alle Beteiligten); nach der letzten Runde gewinnt, wer die wenigsten Striche hat (alle gleich: unentschieden).

1. **Nacket's Luisle** (`luisle`): Die Ziele laufen 1, 2 … 10, dann noch einmal 10 (die 10 gilt also zweimal) und wieder hinunter 9 … 1, insgesamt 20 Schritte. Wer am Zug ist, wirft die drei Würfel; trifft der Wurf das aktuelle Ziel, rückt der Spieler vor und wirft gleich noch einmal, sonst ist der Nächste dran. Wer zuletzt fertig wird (alle anderen sind durch), bekommt den Strich.
2. **Der Wächter bläst vom Turm** (`watchman`): Zwei Würfel liegen verdeckt unter dem Becher (Knopf „Würfeln“, der Spieler am Zug darf den Becher gedrückt halten und heimlich schauen), der dritte wird mit „Blasen“ gewürfelt. Option `waechter`: (a) Summe aller drei, (b) Summe der verdeckten mal der weggeblasene, (c) „Hoch mal hoch durch nieder“: der weggeblasene Würfel zum Quadrat, geteilt durch die Summe der verdeckten. Der niedrigste Wert bekommt den Strich.
3. **Langer Entenschiss** (`duck`): Gewertet wird nur ein Wurf, der gleichzeitig 1, 2 und 3 zeigt. Wer in seinen Würfen (Option `wuerfe`: 1 bis 3, Standard 3) keinen solchen Wurf hat, bekommt den Strich. Ein Treffer beendet den Zug sofort.
4. **Pasch** (`pasch`): Jeder wirft dreimal. Der Wert eines Wurfs ist die Augensumme, drei Einser zählen 19 (und schlagen drei Sechser mit 18). Würfe eins und zwei zählen nur mit mindestens zwei gleichen Zahlen, sonst null; der dritte Wurf zählt immer. Niedrigste Summe bekommt den Strich. Option `paschArt` = „Reihum bis 21“ (`chain`): Jeder wirft je Zug einmal, nur Würfe mit zwei oder drei gleichen Zahlen werden addiert; wer 21 oder mehr erreicht, bekommt den Strich, die Runde endet.
5. **Kleine Hausnummer** (`house`): Die Würfel ergeben als Ziffern geordnet die kleinste dreistellige Zahl. Option `hausWuerfe`: einmal werfen oder dreimal werfen mit Liegenlassen (nach jedem Wurf einzelne Würfel antippen, „So lassen“ beendet früher). Die höchste Zahl bekommt den Strich.

## Umsetzung

- `src/rules.ts`: Zustand (`MutschelState`) als reines JSON, Würfel nur über den Seed-Rng im Zustand; Zugarten `roll`, `blow`, `stop`, `toggleHold`; Wertungsfunktionen (`paschValue`, `houseNumber`, `canMakeSum`, `watchmanScore`) einzeln getestet. `playerView` verbirgt die verdeckten Würfel (`hidden`) vor allen außer dem Platz am Zug und nullt den Zufallszustand; `sampleHidden` ergänzt sie für Bots.
- `src/describe.ts` (Zugtexte, je Variante), `src/bots.ts` (Bot „Mutschel-Max“: nur bei der Hausnummer mit drei Würfen gibt es etwas zu entscheiden), `src/tisch.ts` (3D-Tisch: drei Würfel und Becher, beim Wächter verdeckt mit `peek`), `src/ui/` (Würfel mit Strichlisten, Becher zum Schauen, Zusammenfassung der letzten Runde; CSS-Präfix `mtt-`).
- `hiddenInformation` ist `false`: Der Vertragscheck „verbirgt etwas“ gilt für das ganze Spiel und passt nur auf eine der fünf Spielarten; die Sicht verbirgt die Würfel trotzdem (Test „zwei Würfel bleiben verdeckt, bis geblasen wird“). Am gleichen Gerät gilt wie beim Mäxle: gedrückt halten zum Schauen.
- Eingetragen: Spieleserver, VR-Katalog (`BOARD_GAMES`, Namensliste, `tables.ts`), `releaseDates.json`, Rubrik „Familien-, Lege- & Gesellschaftsspiele“, Musik „Spielabend“, Kulisse „Würfelstube“ (`sceneTable.ts`). Klänge nur aus dem vorhandenen Katalog (`wuerfelbecher-schuetteln`, `wuerfeln`, `wuerfel-halten`, `stein-setzen`, `leben-weg`).

## Annahmen

Wo die Quelle knapp oder unklar ist, gilt die einfachste sinnvolle Lesart:

- **Luisle, Teilsummen:** Mit drei Würfeln ist die Augensumme 1 oder 2 unmöglich (und 3 fast nie). Ein Ziel gilt deshalb als getroffen, wenn eine beliebige nicht leere Auswahl der drei Würfel die Zielzahl als Summe ergibt (für 1 genügt eine Eins). Außerdem darf nach einem Treffer sofort noch einmal geworfen werden, sonst dauert eine Runde viel zu lang. „Die 10 zweimal“ ist als Zielfolge …9, 10, 10, 9 … gelesen.
- **Luisle, Strich:** Wer als Letzter nicht fertig wird, bekommt den Strich, alle anderen nicht.
- **Wächter, Gleichstand:** Alle mit dem niedrigsten Wert bekommen einen Strich. „Hoch mal hoch durch nieder“ wird exakt verglichen (Werte mit 27 720 vervielfacht, damit die Division ganzzahlig bleibt) und mit zwei Nachkommastellen angezeigt.
- **Entenschiss:** Ein Treffer beendet den Zug; wer ihn nicht schafft, bekommt den Strich. Treffer und Nicht-Treffer sind danach gleichwertig, es gibt kein Ranking unter den Treffern.
- **Pasch:** „Pasch“ heißt mindestens zwei gleiche Zahlen. Der Wert eines Wurfs ist die Augensumme; als einzige Ausnahme zählen drei Einser 19. Die Quelle nennt für die anderen Pasche keinen eigenen Wert. Niedrigste Wertung bekommt den Strich.
- **Pasch reihum:** Die Quelle sagt „wer 21 oder mehr erreicht, bekommt einen Strich und beginnt neu“. Hier endet damit die Runde, die Summen aller Plätze beginnen in der nächsten Runde bei null. Jeder Zug ist ein Wurf, gezählt wird nur ein Pasch (zwei oder drei gleiche Zahlen), die Regel „dritter Wurf zählt immer“ gilt nur im Spiel mit drei Würfen.
- **Kleine Hausnummer:** Die Quelle nennt keine Strichregel; angenommen wird, dass die höchste Zahl den Strich bekommt. Beim Spiel mit drei Würfen darf der Spieler jederzeit aufhören; Würfel, die er liegen ließ, bleiben bis zum Ende des Zuges liegen.
- **Mehrere Runden:** Die Quelle spricht von „Strichen“, nicht von einer festen Rundenzahl; Standard sind 5 Runden (Luisle sind lang, dafür besser 1 bis 2).

## Offene Fragen

- Quelle prüfen: Heimatmuseum Reutlingen oder Stadtarchiv Reutlingen (und das Heimatbuch 1954) fragen, ob die Regeln des GEA-Artikels dem Original entsprechen, vor allem: Teilsummen beim Luisle, Wert der Pasche, Strichregel der Hausnummer, Ablauf von „Pasch reihum“.
- Wappen und Kachelbild (Mutschel-Motiv) – Bilder rendert ein anderer Prozess; danach `scripts/grafik/manifeste/wappen.json` ergänzen.
- Soll ein Spiel aus den fünf Spielarten als Mutscheltag-Fest im Brezelbach/Mutschelbach vorkommen (eigene Belohnung)? Gehört zum Plan „Mutschelbach“.
- Controller-Eignung (`controllerGrades.json`) und Bildschirmfotos sind noch nicht gemessen.
