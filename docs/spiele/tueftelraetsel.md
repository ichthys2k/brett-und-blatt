# Tüftelrätsel für die offene Welt

Knifflige Stellen im Aufbauspiel werden kleine Rätsel nach dem Vorbild der Tüftelwerkstatt: eine kaputte oder halbfertige
Anlage auf abgestecktem Platz. Paket B10 und Z2 des Masterplans. Stand 30.12.2026: **31 Rätsel als Daten**, spielbar auf der Seite
`#/tueftel` (aus dem Menü beim Graben in Mutschelbach). Beim Graben hat außerdem jedes Rätsel eine Tafel in Mutschelbach (`tueftelOrte.ts`); dort führt die Karte am Bildschirm zum Rätsel und „Zurück zum Platz“ wieder davor.

## Paket `packages/tueftelraetsel`

| Datei | Inhalt |
|---|---|
| `src/types.ts` | Aufbau eines Rätsels: Platz, Höhen, feste und kaputte Teile, verfügbare Teile, Ziel, zwei Hilfen, Musterlösungen |
| `src/raetsel/kapitel-1.ts` … `kapitel-8.ts` | die Rätsel, 3 bis 5 je Kapitel des Techbaums |
| `src/play.ts` | spielen: `startRiddle`, `act`, `undo` (kostenlos), `runRiddle`; das benutzt später auch die Welt |
| `src/check.ts` | `checkRiddle`: die automatische Prüfung |

Gerechnet wird mit dem unveränderten Fabrikkern (`packages/fabrik`). Ändern sich dessen Regeln, zeigt der Test jedes Rätsel,
das nicht mehr aufgeht: `corepack pnpm exec vitest run packages/tueftelraetsel`.

`checkRiddle` verlangt: Ausgangslage baubar und ungelöst, mindestens zwei Musterlösungen, die das Ziel drei Zeitfenster
hintereinander erreichen, nur Gebäude und Waren des Kapitels, und alles zurücknehmbar. Ob jeder Handgriff nötig ist, prüft
es nicht.

## Regeln der Rätsel

- Ein Rätsel sperrt nichts. Man kann weggehen oder daneben selbst bauen.
- Teile liegen bereit, es kostet kein Material. Feste Gebäude bleiben stehen.
- Zwei Hilfestufen, alle Sätze (`title`, `place`, `task`, `hints`, `done`) sind zum Vorlesen geschrieben.
- Neue Rätsel kommen in die Datei ihres Kapitels. Eine Kreuzung steht als drei Handgriffe da (davor, Brückenfeld, danach).

## Abweichungen vom Konzept

- „Die stehende Mühle“ ist Kapitel 3 statt 2, weil es Wassergraben und Wasserrad erst dort gibt.
- „Wasser für die Alb“ heißt „Kraft für die Alb“ (Kapitel 5): Der Kern hebt kein Wasser, die Stangenkunst trägt Kraft hinauf.

## Offen für den Einbau in die Welt

- Anzeige „Wo ist es eng?“ (heute in der Tüftelwerkstatt, `bottleneck.ts`), eigene Aufnahmen (heute liest der Vorleser).
- Die Seite (`apps/web/src/console/tueftel/`) merkt sich je Pass nur, welche Rätsel gelöst sind (`brett-und-blatt:tueftel`).
- Graben im Rätsel setzt Höhen direkt; das Rutschen der Erde rechnet der Kern nicht.
- Beim Handelsposten muss die Oberfläche die Ware wählen lassen.
- Kein Bahnrätsel: Das braucht `packages/bahn` in der Welt (D7).
- Mit Kindern nicht erprobt. Die Dauer von 10 bis 30 Minuten je Rätsel ist geschätzt.
