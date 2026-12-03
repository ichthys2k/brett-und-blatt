# Spieler rund um einen Tisch (W-020) – Umsetzungsplan

Aufgabenstatus und Freigabe: [GitHub Issue #53](https://github.com/ichthys2k/brett-und-blatt/issues/53). Dieser Plan enthält technische Details, nicht den aktuellen Aufgabenstatus.

Stand 2.11.2026. 13 Spiele sitzen am Tisch und sind veröffentlicht. Tiefflug bleibt ohne Tisch (Raster passen nicht). Poker sitzt seit 12.11.2026 ebenfalls auf `SeatRing` (bis zu 10 Plätze, siehe unten).

Geprüft mit Zufallspartien auf 1280 × 800, 1024 × 768 und 768 × 1024: keine Fehler, kein Überlauf in Ruhe, Plätze im Bild. Online zu dritt (Skat, lokaler Spieleserver): Jeder sitzt bei sich unten. Nicht geprüft: echte Tablets mit Fingerbedienung. Die Flug-Animationen sind am 12.11.2026 für Mau-Mau und Eins! zu viert bei 1280 × 800 nachgemessen: Sie beginnen und enden an den Sitzen, am Talon und an der Ablage (Eins!: die Flugkarte landete zu groß, weil sie am Rahmen der Ablage samt Farbmarke maß, nicht an der Karte; behoben).

## Ziel

Bei genug Platz sitzen die Spieler wie beim Poker um einen Tisch, das Spielgeschehen liegt in der Mitte. Das Handy bleibt, wie es ist.

## Ausgangslage

- `Play.tsx` zeigt alle Spieler als `PlayerChip` in der Spielerleiste, im Querformat links in der Seitenleiste. Das Spielfeld (`ui.Board`) kennt diese Leiste nicht.
- **Poker** hat schon einen eigenen ovalen Tisch (`seatCoordinates` in `packages/games/poker/src/ui/index.tsx`), der eigene Platz sitzt unten.
- **Stichspiele** (Skat, Schafkopf, Doppelkopf, Binokel) legen den Stich über `TrickTable` räumlich in die Mitte, die Plätze ordnen sich schon um den eigenen (`bottomSeat`).
- **Viele Kartenspiele** zeigen die Mitspieler zusätzlich als eigene Reihe im Spielfeld, mit Kartenzahl oder offener Auslage: Mau-Mau (`mau-opponents`), Präsident (`prs-opponents`), Elf zuerst! (`elv-others`), Schwarzer Peter (`bp-others`), Quartett (`qt-others`), Tiefflug (`lf-others`), Eins!. Diese Reihen enthalten Spielwissen, das der allgemeine Chip nicht hat.

Der Spieler erscheint dort also doppelt. Am Tisch darf er nur noch einmal vorkommen.

## Welche Spiele

| Gruppe | Spiele | Tisch? |
| --- | --- | --- |
| Hatte schon einen Tisch | Poker | seit 12.11.2026 auf `SeatRing`, 2 bis 10 Plätze; auf kleiner Fläche weiter das kompakte Oval |
| Stichspiele | Skat, Schafkopf, Doppelkopf, Binokel | ja, am einfachsten: die Mitte steht schon |
| Karten und Würfel reihum | Mau-Mau, Eins!, Elf zuerst!, Präsident, Schwarzer Peter, Quartett, Domino, Mäxle, Tiefflug | ja |
| Brett mit festen Plätzen | Nicht ärgern!, Sternhalma, Vierer-Schach, Rübenacker, Marktplatz | nein: das Brett zeigt die Plätze schon |
| Zwei Spieler | Schach, Go, Reversi usw. | nein: kein Gewinn |
| Alle gleichzeitig, bis 30 Plätze | Klassenspiele, Bingo, Bibel-Quiz, Enten-Rallye usw. | nein: passt nicht in einen Ring |
| Eigene Arena | Narrenhof, Drachenspiel, Kartenblitz, Speed, Wortgitter | nein |

## Wege

**A – Der Rahmen setzt die Chips um das Spielfeld, das Spiel bleibt unverändert.** Geringster Aufwand, aber die Mitspieler-Reihen im Spielfeld blieben als Doppelung stehen, und Karten liegen nicht bei ihrem Spieler.

**B – Gemeinsamer Baustein, jedes Spiel füllt seine Plätze (Empfehlung).** Neuer Baustein `SeatRing` in `packages/ui`; das Spiel gibt je Platz seinen Inhalt hinein (etwa den kleinen Kartenfächer), die Mitte bleibt sein Spielgeschehen. Das kostet je Spiel etwas Arbeit, sieht aber aus wie ein echter Tisch und lässt sich Spiel für Spiel einführen.

**C – Jedes Spiel baut seinen Tisch selbst, wie bisher Poker.** Am freiesten, führt aber zu vielen ähnlichen Kopien. Verworfen.

## Bauplan für Weg B

1. **`SeatRing` (`packages/ui`).** Rechnet die Plätze auf einem Oval aus (Formel aus Poker), der eigene Platz sitzt unten, die Mitte ist ein freier Bereich. Reihenfolge im DOM bleibt die Sitzfolge, damit Tastatur und Vorleser ihr folgen können.
2. **Wann der Tisch gilt.** `Play.tsx` misst die Spielfläche mit `useElementSize`: gemessen am freien Platz, nicht am Gerät, mindestens 680 × 560 px und 3 bis 8 Spieler (`seatRingFits`, ausprobiert: damit gilt der Tisch ab 1024 × 768 im Querformat und auf Tablets im Hochformat). Sonst zeigt das Spiel seine bisherige Reihe. So ist „nicht auf dem Handy“ von selbst erfüllt, auch beim gedrehten Tablet.
3. **`GameUi.seatsAround` und `BoardProps.table`.** Das Spiel meldet, dass es am Tisch selbst die Plätze zeigt; passt der Tisch, bekommt es `table.seatChip` und setzt `SeatRing`. `Play.tsx` blendet dann die Spielerleiste aus; Kopfzeile, Status und Knöpfe bleiben in der Seitenleiste. Der Chip selbst (Name, Uhr, „ist dran“, abwesend, Punkte) wird im Platz wiederverwendet, nichts davon geht verloren.
4. **Blickrichtung.** Unten sitzt der eigene Platz, online und allein gegen Bots. Zuschauer sehen Platz 0 unten. Am selben Gerät dreht der Tisch mit dem Spieler am Zug: Unten liegt seine Hand, `TrickTable` dreht ebenso, und der Übergabe-Bildschirm trennt die Wechsel. Im Pilot so entschieden; ein fester Tisch hätte die eigene Hand vom eigenen Platz getrennt.
5. **Pilot: Mau-Mau und Skat.** Je ein Spiel mit und ohne `TrickTable`. Danach gemeinsam ansehen, bevor es weitergeht.
6. **Ausrollen.** Erst die übrigen Stichspiele, dann Elf zuerst!, Präsident, Schwarzer Peter, Eins!, zuletzt Quartett, Domino, Mäxle, Tiefflug. Am Ende Poker auf `SeatRing` umstellen.

## Prüfung

- Der Rauchtest läuft bisher im Handy-Hochformat. Dazu kommt ein Durchlauf mit Tisch-Maßen (1280 × 800) und höchster Platzzahl je umgestelltem Spiel: nichts überlappt, nichts ragt heraus, die Seite rollt nicht.
- Die Regel aus F-011 bleibt: Die Knöpfe unter dem Spielfeld sind erreichbar.
- Im Hochformat ändert sich nichts; das zeigen die Bilder des Rauchtests vor und nach dem Umbau.
- Geheimnisse sind nicht betroffen, weil nur die vorhandene Sicht anders angeordnet wird. Die Spielregeln und `ruleVersion` bleiben unverändert.

## Risiken

- **Enge bei acht Plätzen.** Eins! geht bis 10 Plätze, die obere Grenze für den Tisch ist deshalb 8; darüber bleibt die Reihe.
- **Flug-Animationen.** Mau-Mau und Eins! lassen Karten fliegen. Die Start- und Zielpunkte müssen zum neuen Platz passen.
- **Rollendes `main`.** Der Tisch darf nicht mitrollen, er braucht die volle Höhe der Spielfläche.

## Aufwand

Baustein und Rahmen etwa ein Arbeitsgang, die beiden Pilotspiele ein weiterer. Jedes weitere Spiel ist deutlich kleiner, die Stichspiele am kleinsten.

## Stand des Piloten

- Gebaut: `packages/ui/src/SeatRing.tsx`, Rahmen in `Play.tsx`, Mau-Mau und Skat. Weg B; der Tisch gilt bei genug Platz immer, ohne Schalter (Vorschlag, Cornelius hat nicht widersprochen).
- Der Rauchtest prüft Mau-Mau zu fünft und Skat zu viert bei 1024 × 768, 1280 × 800 und auf dem Handy.
- Nebenbei behoben: `TrickTable` legte am Vierertisch Karten falsch, wenn ein Platz aussetzte; Übergabe- und Pausenbildschirm lagen in Mau-Mau hinter der Tischmitte und ließen sich dort nicht antippen; die Spielerzeichen von Mau-Mau waren hell auf hell.

## Nach Cornelius' Test (1.11.2026)

Rückmeldung zu Mau-Mau am Desktop: Die Mitte soll größer sein, die linke Leiste soll entfallen. Umgesetzt:

- Am Tisch gibt es keine Seitenleiste mehr. Darüber liegt nur eine Kopfzeile: Zurück, Name, Raumcode, Zug zurück, Tipp, Menü „⋯“ (Neu starten, Aufgeben, Lobby), Hilfe, Ton, Pause. Online-Reaktionen liegen unter dem Tisch.
- „Du bist dran“ und der Status stehen neben dem eigenen Platz (`BoardProps.table.status`, `SeatRing.status`).
- Ob der Tisch gilt, misst `Play.tsx` am ganzen Fenster abzüglich Kopfzeile, nicht am Spielfeld: Das wächst durch den Wegfall der Leiste selbst und ließe das Layout sonst springen.
- Die Tischmitte ist ein Größen-Container: Spiele bemessen ihre Mitte mit `cqw`/`cqh`. Mau-Mau-Stapel wachsen bei 1280 × 800 von 88 auf 121 px, in Full HD auf etwa 220 px; die Handkarten wachsen am Tisch mit der Fensterhöhe.

Spiele ohne `seatsAround` behalten ihre Leiste.

## Ausgerollt (1.11.2026, auf Cornelius' Wort)

Am Tisch: Mau-Mau, Skat, Schafkopf, Doppelkopf, Binokel, Elf zuerst!, Präsident, Schwarzer Peter, Eins!, Quartett, Domino, Mäxle, Marktstände.

- **Tiefflug bleibt ohne Tisch:** Jeder Mitspieler hat ein ganzes Kartenraster, bei 8 Spielern überlappen die Plätze.
- **Poker auf `SeatRing` (12.11.2026, #53):** `seatRingFits` hat als vierte Angabe `SeatRingFitOptions` (`minSeats`, `maxSeats`, `minWidth`; Poker: 2, `SEAT_RING_WIDE_MAX_SEATS` = 10, 600 bzw. ab 7 Plätzen 640); alle anderen Spiele bleiben bei 3 bis 8. Poker misst seine eigene Fläche (`useElementSize`, wie `Play.tsx`) und setzt ab 680 × 560 px alle Plätze mit `SeatRing`, die Tischmitte (Pot, Gemeinschaftskarten) in die Mitte, den eigenen Platz unten. Poker braucht dafür bis 6 Plätze nur 600 px Breite statt 680 (`SEAT_RING_POKER_MIN_WIDTH`), ab 7 Plätzen 640 px (`SEAT_RING_POKER_CROWDED_MIN_WIDTH`), sonst wird die Tischmitte zu schmal für die fünf Gemeinschaftskarten, ab 9 berühren sich auch die Sitzschilder. Bis 3.12.2026 galten 640 px für alle; seit dem breiteren Rahmen um die Spielfläche bleiben bei 1024 × 768 nur noch 617 px. Dort sitzen 2 bis 6 Spieler am Ring; mit 7 bis 10, darunter und auf dem Handy bleibt das bisherige Oval (`poker-table-felt`). Sitz, Einsatz-Blase und Karten sind in beiden Fällen dieselbe Funktion (`renderSeatNode`). Poker meldet kein `seatsAround`: Die Seitenleiste bleibt, weil die Sitzschilder mehr zeigen als der allgemeine Chip. Rauchtest prüft 10 Plätze bei 1280 × 800 und 768 × 1024, 6 bei 1024 × 768 sowie 2 Plätze auf Überlappung und Lage im Bild.
- Schwarzer Peter zieht in der Mitte: Am Sitz wären die Karten zu eng zum Antippen.
- `SeatRing` trennt seitliche Plätze (begrenzen die Breite der Mitte) und Plätze darüber oder darunter (begrenzen ihre Höhe).
- **Sitzschilder wachsen mit dem Tisch (16.11.2026, #494):** `SeatRing` wählt je nach Fläche `compact`, `medium` oder `large` (`seatRingScale`); Maße über CSS-Variablen, Poker bleibt `compact`. Einzelheiten in `docs/spiele/platz-am-bildschirm.md`.

## Breites Querformat (30.11.2026, #1050)

Ab 900 px Breite und einem Seitenverhältnis von 1,3 (`seatRingWide`) sitzen eigener Chip und Statuszeile links neben der Hand statt darüber (`data-wide`, drei Spalten: eigener Platz, Spiel, gleich breite freie Spalte). So bleibt die Tischmitte hoch genug, etwa bei Eins! auf 1600 × 732. Hochformat und schmale Flächen bleiben unverändert.
