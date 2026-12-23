# Tafelrunde

Eigenes Aufstellspiel (Genre Auto-Battler) in der Welt von Brett & Blatt: Figuren aus Schach, Karten, Würfeln, Enten und Bauklötzen sammeln, Bündnisse bilden und zusehen, wie sie den Schneeball-Wettstreit austragen. Namen, Figuren, Zahlen der Fähigkeiten und alle Zeichnungen sind eigene.

## Steckbrief

2–8 Plätze (mit Bots auch allein), Muster verdeckt und gleichzeitig, id `tafelrunde`, Paket `packages/games/tafelrunde`. Zurücknehmen gibt es nicht.

## Regeln in Kürze

- **Spielleiter:** Zu Beginn wählt jeder eine von sechs Kräften (`COACHES`).
- **Planen:** Alle zugleich. Laden mit 5 Figuren; die Chancen je Kostenstufe hängen an der eigenen Stufe und sind sichtbar. Wechseln, Festhalten, Erfahrung, Verkaufen, Umstellen (Feld 7 × 4, Bank 8), Ausrüstung. Die Stufe bestimmt, wie viele Figuren aufs Feld dürfen.
- **Aufsteigen:** Drei gleiche ergeben 2 Sterne, drei davon 3 Sterne.
- **Bündnisse:** 5 Spielarten und 6 Zünfte, wirksam ab 2 und ab 4 verschiedenen Figuren.
- **Wettstreit:** Die Figuren werfen von allein mit Schneebällen; wer keine Trockenheit mehr hat, ist nass. Höchstens 30 Sekunden, ab 20 Sekunden schneit es.
- **Mut:** 100 zu Beginn. Wer verliert, büßt Mut ein; bei 0 ist Schluss, Plätze 1 bis 8.
- **Runden 1–3** gehen gegen Schneefiguren und bringen Ausrüstung.
- **Karussell:** Vor Runde 6, 12, 18 … liegen Figuren mit je einer Ausrüstung offen in der Mitte, eine mehr als Plätze im Spiel. Wer am wenigsten Mut hat, nimmt zuerst (bei Gleichstand: weniger Siege, dann das Los). Die Kostenstufe steigt: 2, 3, 4, 4, 5 (`CAROUSEL_COSTS`). Die Figur geht auf die Bank, bei voller Bank aufs Feld; ist beides voll, gibt es ihren Wert in Mutscheln und die Ausrüstung in den Vorrat. Nicht Genommenes geht zurück in den Vorrat. Mit Planungszeit hat jede Wahl 20 Sekunden, danach wählt die Spielleitung; ohne Uhr wird gewartet. Partien, die vor dem Karussell begonnen wurden, laufen ohne es weiter: Ihnen fehlt die verborgene Option `carousel`, `savedOptions` setzt sie auf „aus“.
- **Verstärkungen:** Vor Runde 4, 9 und 15 (`AUGMENT_ROUNDS`, nie zusammen mit dem Karussell) wählen alle gleichzeitig eine von drei eigenen, dauerhaften Regeln aus 14 (`AUGMENTS`): Geld (Sparschwein, Taschengeld, Fundgrube, Stammkundschaft), Wachstum (Kluge Köpfe, Noch ein Stuhl, Werkzeugkiste, Frischer Mut) und Wettstreit (Pullover, fester Schnee, flinke Finger, Puste, Schneemauer, Hochsitz). Nichts doppelt. Die Angebote sieht nur der eigene Platz, das Gewählte sehen beim Auskundschaften alle. Mit Planungszeit 30 Sekunden, danach gilt das erste Angebot; ohne Uhr wird gewartet. Partien, die davor begonnen wurden, laufen ohne sie weiter (verborgene Option `augments`, `savedOptions`).

Alle Zahlen stehen in `src/data.ts`.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/data.ts` | Figuren, Bündnisse, Ausrüstung, Spielleiter, Chancen, Geld |
| `src/sim.ts` | Wettstreit als ganzzahlige Rechnung; Ergebnis ist ein Film (Ereignisprotokoll), `filmStateAt` liefert den Zustand zu jedem Zeitpunkt |
| `src/rules.ts` | Züge, `actionProblem`, Ablauf (Systemzüge für Planungszeit und Filmdauer) |
| `src/view.ts` | Sicht eines Platzes, fertig ausgerechnet |
| `src/bots.ts` | Bot in drei Stufen, plant als Sammelzug (`batch`) |
| `src/ui/` | Oberfläche: `index.tsx` (Phasen), `Film.tsx`, `Panels.tsx` (Rangfolge, Auskundschaften, Endstand), `figures.tsx` und `look.ts` (Zeichnungen und Darstellungsdaten), `report.ts` („Woran es lag“) |

Die Darstellungsdaten (`ui/look.ts`) und das Filmprotokoll sind von React bzw. 2D unabhängig; eine 3D-Fassung kann denselben Film zeigen.

## Oberfläche

- Handy-Hochformat zuerst: Rangfolge oben (immer sichtbar), Bündnisse, Feld, Bank, unten Chancen, Laden und Knöpfe. Ab 820 px Breite steht die Rangfolge links, Bündnisse und Ausrüstung rechts.
- Antippen (Figur, dann Ziel) und Ziehen; verkaufen per Knopf oder durch Ziehen auf den Laden. Alles sind Knöpfe (Steuerkreuz und A).
- Großansicht über `CardInspect`. Antippen in der Rangfolge kundschaftet die Aufstellung des letzten Wettstreits aus.
- Ergebnis und Mut erscheinen erst nach dem Film (Tempo 1×, 2×, überspringen), dazu „Woran es lag“ aus dem Bericht.

## Hot-Seat, Online, VR

Am selben Gerät wird vor jedem Zug übergeben. Online läuft alles über die Sicht; fremde Läden, Mutscheln und Bänke bleiben geheim. Die VR-App zeigt die Spieltafel (Rangfolge, Geld, Feld).

**Kein 3D-Tisch (`tisch.ts`):** Der Tisch-Baukasten verlangt, dass jede Handlung genau ein erlaubter Zug ist. `legalMoves` nennt beim Umstellen je Figur nur ein Beispielfeld (frei gewählte Felder prüft `isLegal`), und der Wettstreit ist ein Film, keine Zugfolge. Ein Tisch könnte so weder frei aufstellen noch den Wettstreit zeigen.

## Lernmodus

Beim Anlegen ist ein Lernstoff wählbar (`LearnPicker`, mindestens 8 Auswahlfragen); ohne Stoff gibt es keine Fragen. Jeder Platz bekommt beim Planen je Runde eine eigene Frage, die Reihenfolge ist aus dem Startwert gemischt. Richtig bringt `LEARN_REWARD` (1) Mutschel, falsch kostet nichts; wer „Fertig“ tippt, ohne zu antworten, lässt sie verfallen. Die Planungszeit läuft dabei weiter. Die Lösung steht nur im Spielstand und erscheint erst nach der eigenen Antwort. Ernste Themen (`calmOnly`) filtert die Stoffauswahl heraus. Bots der Stufen „leicht“ und „mittel“ raten, „schwer“ lässt die Frage liegen (so rechnet auch der Tipp-Knopf). Partien von vorher haben keine Option `lern` und bleiben unverändert.

## Rangliste

Seite `#/rangliste` (Ich → Rangliste; Knopf in Einrichtung und am Partie-Ende). Punkte je gewerteter Partie ab Runde 4 (mindestens eine Minute): Spieler am Tisch − Platz + 1.

| Liste | Woher die Zahlen kommen | Sichtbar |
|---|---|---|
| Deine Zahlen, Pässe am Gerät | Gerät (Pass-Block `tafelrunde-rang`) | immer |
| Freundeskreis | verschlüsselter Freundes-Zettel, vom Gerät des Freundes behauptet | nach Einschalten (Standard aus) |
| Klasse | Server liest den Spielraum; nur Partien mit mindestens zwei Mitgliedern | Schalter `tafelrunde-rangliste` **und** „Rangliste anzeigen“ der Leitung |
| Für alle (Top 50) | Server liest den Spielraum; mindestens zwei Menschen | Schalter `tafelrunde-rangliste-offen` **und** Zustimmung je Pass |

Grenzen: Die eigenen Zahlen und die Freundesliste entstehen nur, wenn das Gerät bis zum Ende der Partie dabei ist. Klasse und öffentliche Liste zählen auch früh Gegangene, sobald jemand vom Tisch meldet, bevor der Raum neu startet oder geschlossen wird. Zwei Geräte derselben Person zählen als zwei Mitspieler. Turnierpartien zählen in den Serverlisten nicht.

Vor dem Einschalten offen: Datenschutztext (Klasse, öffentliche Liste, Freundes-Zettel) und für die öffentliche Liste ein Weg zum Melden.

## 3D-Wettstreit

Knopf „3D“ neben den Tempo-Knöpfen (Standard 2D, die Wahl merkt sich das Gerät unter `brett-und-blatt:tafelrunde-3d`). `src/ui/Arena.tsx` wählt 2D oder 3D; `src/ui/three/` (`Arena3d.tsx`, `models.ts`, `camera.ts`) lädt three.js erst beim ersten Einschalten. Beide Ansichten spielen dasselbe Filmprotokoll (`filmStateAt`). Die Figuren sind aus Grundkörpern gebaut (Form = Spielart, Kopfschmuck = Zunft, Farben aus `look.ts`), Balken, Sterne, Ausrüstung und Namen bleiben HTML. Gezeichnet wird nur, wenn sich der Film bewegt. Ohne WebGL fehlt der Knopf; scheitert das Zeichnen, bleibt 2D. Geplant und gekauft wird weiter in 2D.

## Offene Etappen

Die geplanten Etappen sind gebaut. Offen ist die Balance mit Menschen.

## Bekannte Grenzen

- Die Anzeige der Planungszeit zählt ab dem Erscheinen der Runde auf diesem Gerät; maßgeblich ist die Spielleitung.
- Das Wappen ist aus dem Figuren-Code gezeichnet; ein gemaltes kann es später ersetzen.
