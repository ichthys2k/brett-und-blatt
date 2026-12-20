# Grafschaft

*Taktisches Legespiel für 2–5 Spieler: Reihum wählt jeder ein Sechseck-Plättchen vom Jahrmarkt und vergrößert die gemeinsame Grafschaft. Geheime Aufträge von Narrenhof-Höflingen und blühende Dörfer mit bunter Nachbarschaft bringen Ruhm und Punkte.*

> **Eigene Fassung** statt eines Carcassonne-Nachbaus (W-039, Paket C). Von Cornelius am 7.11.2026 freigegeben. Die Spielbalance und Hofaufträge stammen aus der [Bot-Probe](grafschaft-probe.md).

| Steckbrief | |
|---|---|
| Spieler | 2–5 |
| Modi | Solo gegen Bots, Hot-Seat, online |
| Muster | reihum, offene Auslage, geheime Aufträge |
| Ordner | `packages/games/grafschaft` |

## Regeln

- **Plättchen:** 60 sechseckige Landschaftsplättchen:
  - 14 × **Wald** (4 mit Fluss, 4 mit Weg)
  - 12 × **Wiese** (3 mit Fluss, 4 mit Weg)
  - 12 × **Feld** (3 mit Mühle, 4 mit Weg)
  - 8 × **Teich** (4 mit Fluss)
  - 6 × **Berg** (2 mit Weg)
  - 8 × **Dorf** (4 mit Weg)
- **Start:** In der Mitte liegt ein festes Startplättchen (Burg Eichenhain mit Fluss und Weg).
- **Jahrmarkt:** Fünf Plättchen liegen immer offen auf dem Jahrmarkt aus.
- **Zug:** Wer am Zug ist:
  1. Wählt ein Plättchen vom Jahrmarkt.
  2. Legt es an ein beliebiges passendes freies Nachbarfeld der gemeinsamen Karte an (Kanten müssen nicht zueinander passen; jedes Sechseck passt an jeden Nachbarn).
  3. Füllt den leeren Jahrmarktsplatz sofort vom verdeckten Nachziehstapel auf.
- **Dorf-Vielfalt (Sofortpunkte):**
  - Wer ein Dorf-Plättchen legt, erhält sofort **1 Punkt für jede verschiedene Landschaftsart** in dessen direkter Nachbarschaft (Wald, Wiese, Feld, Teich, Berg, Dorf – bis zu 6 Punkte bei voller Vielfalt).
- **Hofaufträge:**
  - Jeder Spieler hält 3 geheime Aufträge von Höflingen des Narrenhofs (z. B. „Die Gans: 3 Teiche zusammen“, „Der Müller: Mühle am Fluss“, „Der Bär: 4 Wälder zusammen“).
  - Sobald eine geforderte Struktur auf dem Brett entsteht (egal durch welchen Spieler), ist der Auftrag erfüllt: Der Spieler deckt ihn auf, erhält die Punkte (2–5 Punkte) und zieht sofort einen neuen geheimen Auftrag vom Stapel nach.
- **Spielende:**
  - Sobald der Nachziehstapel und die Jahrmarktsauslage leer sind (60 Züge gesamt; bei 4 Spielern genau 15 Züge pro Spieler).
  - Wer die meisten Punkte aus Dorf-Vielfalt und Hofaufträgen gesammelt hat, gewinnt die Grafschaft. Bei Gleichstand gewinnt, wer mehr Aufträge erfüllt hat.

## Optionen

- `deckSize`: `60` (Standard, ca. 15 Minuten), `40` (schnelle Runde für zwischendurch).
- `quests`: `geheim` (Standard) oder `offen` (drei gemeinsame Hofaufträge für alle am Tisch).

## Bot „Landvogt“

- **Leicht:** Wählt ein zufälliges Plättchen vom Jahrmarkt und legt es an eine zufällige gültige Stelle.
- **Mittel:** Maximiert die sofortige Dorf-Vielfalt und legt Plättchen an, die eigene Hofaufträge direkt erfüllen.
- **Schwer:** Bewertet Züge mehrdimensional: prüft Teilschritte für offene Aufträge (Verbindungen zu Teichen, Wegen, Wäldern), blockiert gegnerische Vorlagen und optimiert Dorf-Positionen.

## Befunde der Bot-Probe

In 1000 simulierten Partien (Bericht in [`grafschaft-probe.md`](grafschaft-probe.md)):
- **Faire Chancen:** Alle 4 Startplätze liegen zwischen 21,5 % und 25,7 % Siegquote (fair: 25 %).
- **Können entscheidet:** Ein planender Bot schlägt Zufallsspieler in 97,6 % der Partien.
- **Spannung:** Durchschnittlich 4,2 Punkte Abstand zwischen Platz 1 und 2.

## Umsetzungsstand (November 2026)

- Vollständiges Spielmodul in `packages/games/grafschaft`:
  - Spiellogik in `src/rules.ts` (axiale Sechseckkoordinaten `(q, r)`, 20 Hofaufträge, Dorf-Vielfalt 1–6 Punkte, Nachbarschafts- und Zusammenhangs-Prüfungen).
  - Taktik-Bot „Landvogt“ in `src/bots.ts` mit drei Stufen (`easy`, `medium`, `hard`).
  - Responsive Benutzeroberfläche in `src/ui/` mit dynamischer SVG-Bounding-Box, Kachelvorschau auf dem Jahrmarkt, anlegbaren Geister-Sechsecken, Auftragsanzeige und voller Tavernen-Look-Unterstützung (`:root[data-look='tavern']`).
  - Klänge angebunden: `plaettchen-setzen` beim Anlegen, `stein-setzen` bei Dorf-Wertung, `paar` bei Auftragserfüllung.
  - Mehrspieler-Registrierung in `apps/server/src/games.ts` und `apps/server/package.json`.
  - Verifikation: `corepack pnpm typecheck`, `corepack pnpm exec vitest run packages/games/grafschaft` (15/15 inkl. Vertragsprüfung), `PRUEFSTAND=1 PRUEFSTAND_SPIELE=grafschaft corepack pnpm pruefstand` (36 Partien, 8/8 Siege gegen Zufall), und Browser-Rauchtests (`scripts/rauchtest.mjs`) im Standard-, Tavernen- und Dunkelmodus grün.

## 3D mit dem Kenney Hexagon Kit (#1851, 20.12.2026)

Im 3D-Modus der Web-App (Knopf „3D“ in der Partie, `packages/tisch3d`) liegen echte Sechseckplättchen aus dem Kenney Hexagon Kit (CC0, `packages/kenney3d`, Kit `hexagon-kit`) auf dem Tisch. Die Spielregeln bleiben unberührt, nur `src/tisch.ts` hängt jedem Plättchen über das neue Feld `model` Modellteile an; die Zuordnung steht rein und getestet in `src/modelle.ts`:

| Plättchen | Modell |
|---|---|
| Wald | `grass-forest` |
| Wiese | `grass`, bei etwa jeder fünften Koordinate mit `unit-tree` |
| Feld | `building-farm`, mit Mühle `building-mill` |
| Teich | `water`, `water-rocks`, `water-island` (je Koordinate fest) |
| Berg | `stone-mountain` |
| Dorf | `building-village` |
| Startplättchen Burg Eichenhain | `building-castle` |
| Fluss | `river-*` (bringt Gras mit), Wald- und Wiesenflüsse mit `unit-tree` daneben |
| Weg | Grund (`grass`, bei Feld `dirt`, bei Berg `stone`) plus `path-*`, Wald mit `unit-tree` daneben |

Fluss und Weg haben keine feste Richtung im Spiel; die Teile werden nach den sechs Nachbarn gewählt und in 60°-Schritten gedreht (`riverPieceFor`, `roadPieceFor`). Als Anschluss zählen Nachbarn mit Fluss, Teiche (Flüsse münden hinein) und das Startplättchen. Marktplättchen haben noch keine Nachbarn und zeigen `river-start` bzw. `path-start`. Dörfer mit Weg zeigen den Weg nicht. Der Besitzer bleibt als farbiger Rand der Grundplatte sichtbar. Die VR-App und die 2D-Oberfläche nutzen weiter Farbe und Emoji (VR könnte `model` später lesen).
