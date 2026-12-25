# Rübenacker

*Laufspiel für Kinder ab etwa 4 Jahren, 2–6 Spieler: Hasen laufen auf einem Spiralweg den Rübenhügel hinauf zur Riesenrübe des Königs. Zwei Spielarten: **Drehrübe** (wie das Original – wer die Rübe dreht, öffnet unter dem Weg Löcher) und **Maulwurf** (Junior – Gärtner Maulwurf gräbt, aber man sieht vorher, wo).*

> **Name und Herkunft:** eigene Fassung in der Art von „Lotti Karotti“ (Ravensburger); Name, Brett, Drehkarotte und Bilder sind eigen. Arbeitstitel „Rübenacker“, id `turnip-patch` (W-042, Etappe 7 der Planungsliste, Paket A, Entwurf von Cornelius freigegeben am 1.11.2026).

| Steckbrief | |
|---|---|
| Spieler | 2–6 |
| Modi | Solo gegen Bots, Hot-Seat, online |
| Muster | Zug um Zug, offen bis auf die Reihenfolge im Kartenstapel |
| Bausteine | SVG-Brett in Ebenen (gemalter Königsgarten, Spiralweg, Drehscheibe unter Lochfenstern), Kartenstapel aus dem Seed |
| Aufwand | Regeln S, Oberfläche M, Bot S |
| Ordner | `packages/games/turnip-patch` |

## Regeln

- **Setting:** Im Königsgarten unter der Narrenhof-Burg wächst auf dem Rübenhügel die Riesenrübe. Hasenfamilien wollen sie als Erste erreichen.
- **Weg (seit 23.11.2026):** Wiese (Start) → Felder 1 bis 26 als Spirale im Uhrzeigersinn um den Hügel → Rübe in der Mitte. Zehn Felder sind **Lochfelder** (3, 6, 9, 12, 15, 17, 19, 21, 23, 25): Fenster im Weg, durch die man die Drehscheibe unter dem Hügel sieht.
- **Hasen:** je Spieler 3 (Option: 4, 2 oder 1), alle auf der Wiese.
- **Karten statt Würfel:** 28 Karten (10 × 1, 7 × 2, 5 × 3, 6 Sonderkarten), gemischt aus dem Seed; ist der Stapel leer, werden die gezogenen Karten neu gemischt.
- **Zahlenkarte:** Ein Hase deiner Wahl hüpft so viele Felder vorwärts. Besetzte Felder werden übersprungen und nicht mitgezählt. Wer über Feld 26 hinauskommt, ist an der Rübe.
- **Spielart Drehrübe (Standard, wie das Original):** Sonderkarte „Rübe drehen“. Die Scheibe unter dem Hügel rastet 1 bis 11 von 12 Stellen weiter (Zufall aus dem Seed). An jeder Stelle sind zwei oder drei Lochfelder offen (Tabelle `DISC_OPENINGS` in `src/board.ts`; an der Anfangsstelle nur Löcher weit oben). Ein Hase über einem offenen Loch fällt hinein; wer auf ein offenes Loch hüpft, ebenso. Option „Wer ins Loch fällt“: **aus dem Spiel** (Standard, Original) oder zurück auf die Wiese. Wer keine Hasen mehr hat, setzt aus; fallen alle Hasen, ist es unentschieden.
- **Spielart Maulwurf (Junior):** Sonderkarte „Maulwurf“. Der Maulwurf taucht am Erdhügel auf, ein Hase dort purzelt zurück zum letzten Zaunpfahl (8, 14, 20; ist der besetzt, weiter zum Pfahl davor, zuletzt auf die Wiese – seit 25.12.2026, vorher begonnene Partien behalten den geteilten Pfahl über die verborgene Option `fencePost`; Option „streng“: zurück auf die Wiese). Danach wandert der Hügel auf der Maulwurfspur über die Lochfelder (9 → 3 → 15 → 21 → 6 → 17 → 12 → 23 → 19 → 25 → von vorn). Der nächste Hügel ist immer zu sehen (der übernächste blass) – Kinder können ausweichen und planen.
- **Sieg:** Wer zuerst einen Hasen an der Rübe hat (Option: alle eigenen Hasen, die noch im Spiel sind).

## Spielmodell

`TurnipState` mit Spielart (`variant`: `turn` | `mole`), Feld je Hase (`-1` = aus dem Spiel), Stapel (in der Sicht verdeckt), offenen gezogenen Karten, Stelle des Hügels auf der Maulwurfspur (`hill`), gedrehten Raststellen der Scheibe (`turned`, die Stelle ist `turned mod 12`; zählt weiter, damit die Scheibe immer vorwärts dreht) und gezogener Zahlenkarte. Züge `draw` und `hop` (Hase). `sampleHidden` mischt die noch nicht gezogenen Karten neu. Brett-Daten und Geometrie in `src/board.ts` (Feldmitten auf der Spirale, Lochfelder, Öffnungen je Scheibenstelle). `ruleVersion` 2.

## Bot „Langohr“

- **leicht:** jedes zweite Mal ein zufälliger Hase, sonst wie mittel (gewinnt gegen „schwer“ etwa 11 %).
- **mittel:** vorderster Hase, aber nicht auf den Erdhügel.
- **schwer:** bewertet Fortschritt und Gefahr nach den Sonderkarten im Stapel – bei der Drehrübe, wie oft das Zielfeld an den anderen Scheibenstellen offen ist, beim Maulwurf den Hügel und den nächsten Hügel; im Original zählt ein Hase im Spiel selbst etwas.

## Oberfläche

Das Brett (720 × 900) liegt in Ebenen übereinander wie bei Flüsterwald:

1. **Königsgarten** – gemalt (`src/ui/brett/acker.webp`: runder Rübenhügel, Gemüsebeete in den Ecken, Blumenwiese unten), sonst gezeichnete Kreise.
2. **Deko** am Rand – entfallen am 24.12.2026 mit dem Aussehen „Taverne“.
3. **Weg** – weiche Linie von der Wiese über alle Felder zur Rübe.
4. **Felder** – gemalte Trittplatten; **Lochfelder** sind Fenster: In jedem liegt, auf das Fenster zugeschnitten, die **Drehscheibe** (Erdtextur `scheibe.webp`) mit ihren Öffnungen (`loch.webp`), gedreht um die Hügelmitte. Zieht jemand „Rübe drehen“, dreht sich die Scheibe sichtbar weiter, Öffnungen wandern unter den Fenstern vorbei und bleiben unter den offenen Löchern stehen. Darüber der Lochrand.
5. **Riesenrübe** in der Mitte; sie dreht sich mit.
6. **Hasen**; gefallene Hasen drehen sich ins Loch und verschwinden.

Kartenstapel hüpft, wenn man ziehen muss; die gezogene Karte dreht sich auf. Danach hüpfen die wählbaren Hasen, ihre Ziele leuchten gelb (rot, wenn ein offenes Loch oder der Hügel). Offene Löcher tragen einen roten Ring. Im Maulwurf-Spiel Erdhügel, blasser nächster Hügel, gepunktete Spur und Zaunpfähle. Klänge `karte-umdrehen`, `ruebenacker-hopps`, `ruebenacker-maulwurf`, `nh-jubel`, `sieg`; Playlist „Spielabend“.

**Bilder (23.11.2026):** Manifeste `scripts/grafik/manifeste/ruebenacker-acker.json`, `ruebenacker-brett.json` und Karte „Rübe drehen“ in `ruebenacker-karten.json`. Erzeugt über Canva (die Gemini-API hatte kein Guthaben): `generate-image`, dann ein Design nur mit dem Bild anlegen und als PNG (1080 px) exportieren, mit `curl` nach `grafik-roh/<manifest>/<motiv>/v1.png` laden und wie gewohnt mit `uebernehmen.mjs` übernehmen. In der Cloud-Umgebung muss dafür `export-download.canva.com` erlaubt sein.

## In der Welt (Königsgarten in Mutschelbach)

Südöstlich der Stadt bei der Streuobstwiese (Schnellreise „Königsgarten“): der Hügel lebensgroß mit denselben 26 Feldern (`board.ts`), Falltüren über den
offenen Löchern, Riesenrübe, die sich mit der Scheibe dreht, und Hasen mit Halstuch in der Platzfarbe. Am Kartentisch:
gegen zwei Bots, zu zweit an einem Gerät oder mit Maulwurf; ziehen über die Knöpfe oder durch Antippen des Hasen. Wer 25 m
wegläuft, beendet die Partie. Code: `packages/worlds/mutschelbach/src/ruebenacker/` (Lage, Netz, Partie),
`src/ui/Ruebenacker.tsx` (Bühne, rund zehn Zeichenaufrufe), `src/ui/useRuebenacker.ts` (Zustand und Tafel). Fläche
`RUEBENACKER` ist in `bausperren.ts` gesperrt. Noch offen: gemeinsam online, Klänge, Spielen in VR.

## Offen

- Eigene Klänge (Maulwurf, Hasenhüpfer) nach Auswahl durch Cornelius.
- Endgültiger Name (Arbeitstitel Rübenacker).
- Eigener Klang für das Drehen der Rübe (Knarzen der Scheibe) nach Auswahl durch Cornelius.
- Bildvarianten: je Motiv vorerst eine Canva-Variante; einzelne Motive auf Wunsch neu erzeugen.
