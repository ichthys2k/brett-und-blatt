# Aufträge der Leute

Masterplan Z4 (#2577), von Cornelius am 28.12.2026 freigegeben. Leute im Aufbauspiel möchten etwas gebaut haben: einen Brunnen, einen Teich, eine Stufe im Hang. Stand 29.12.2026: **42 Aufträge als Daten samt Prüfregeln und Texten**, 24 davon in der Grabeprobe zu sehen, elf davon nur mit eigener Fabrik (Abschnitt „Im Spiel“).

Im Code heißen sie „Anliegen“ (`packages/anliegen`), weil es in `packages/quests` und `mutschelbach/src/auftraege.ts` schon Aufträge gibt.

## Was es schon gab und was hier neu ist

| Vorhanden | Worum es dort geht | Abgrenzung |
|---|---|---|
| Aufträge der Stadt (`packages/quests`, 24 und 6 auf der Hochalb) | Lernfrage mit Handgriff an einer festen Stelle: laden, sortieren, suchen, messen | keine Lernfrage hier, dafür wird gegraben und gebaut |
| Tüftelrätsel (`packages/tueftelraetsel`, 31) | eine kaputte Anlage, gerechnet im Fabrikkern: Bänder, Mühlen, Kraft | hier zählt nur das Gelände, nie eine Produktion |
| Einstieg mit Mats | vom ersten Loch bis zum Eisenwerkzeug | beginnt danach |
| Großprojekte (Z5) und Lernquests (Konzept) | Mühlkanal, Stauweiher, Weg zum Lichtenstein; Marktplatz ausrechnen, Römerleitung | die Themen sind hier ausgelassen |

## Paket `packages/anliegen`

| Datei | Inhalt |
|---|---|
| `src/types.ts` | Aufbau eines Auftrags: wer fragt, vier Sätze, Platz mit Gefälle, Liste der Bedingungen |
| `src/kapitel/kapitel-1.ts` … `kapitel-8.ts` | die Aufträge, 4 bis 6 je Kapitel des Techbaums |
| `src/check.ts` | `checkJob`: Stand je Bedingung und die Stellen, an denen es noch fehlt |
| `src/place.ts`, `src/find.ts` | Platz in der Welt (Ecke und Drehung) lesen und passende Plätze suchen |
| `src/text.ts` | die Liste zum Abhaken, aus den Daten gerechnet |
| `src/testing/solve.ts` | Testspieler: gräbt mit den echten Befehlen und dem echten Rutschen, bis alles stimmt |

## Prüfregeln

`checkJob(job, spot, scene)` liest nur: Höhen und obersten Stoff (`HeightField`), die festgeschriebene Höhe von früher, Bäume und die gebrachten Waren. Wie jemand baut, ist frei. Gemerkt werden muss später nur, welcher Auftrag wo liegt, was gebracht wurde und was fertig ist.

| Regel | Gilt, wenn |
|---|---|
| `flat` | alle Punkte höchstens `slack` auseinanderliegen; die Höhe ist frei |
| `pit`, `mound` | genug zusammenhängende Punkte so viel tiefer oder höher liegen als früher |
| `flow` | eine Rinne überall tief genug ist, nie steigt und seitlich ein Ufer hat |
| `pool` | Wasser tief genug stehen bleibt, bevor es am tiefsten Rand hinausläuft; mit `lining` ist der ganze Grund aus Lehm |
| `way` | es irgendeinen Weg gibt, der je Schritt höchstens `step` steigt; das Ziel selbst abzugraben zählt nicht |
| `cover` | überall dieser Stoff obenauf liegt (unberührter Boden zählt als Erde) |
| `trees` | genug Bäume oder Setzlinge dort wachsen |
| `goods` | die Waren gebracht sind |

- Wasser wird nicht simuliert. `flow` sucht einen Lauf, der nie steigt; ob das Wasser im Bild genau diesen nimmt, entscheidet später die Anzeige.
- Ein Weg ist mindestens einen Rasterpunkt breit, also 2 m.

## Regeln für die Aufträge

- Nichts wird gesperrt, nichts läuft ab, bezahlt wird nicht. Der Dank ist der Satz am Ende und das, was danach dort steht (`leaves`).
- Jeder Auftrag verändert das Gelände oder pflanzt; bloßes Liefern gibt es nicht.
- Waren gibt es spätestens im Kapitel des Auftrags. Fleisch nehmen drei Aufträge ab (offene Frage aus L2).
- Alle Sätze sind zum Vorlesen: ohne Ziffern, kurze Sätze. Zahlen stehen nur in der Liste. Es fragen nur Figuren, die schon eine Stimme haben (`tests/anliegen-stimmen.test.ts`).

## Geprüft

- Jeder Auftrag ist am Anfang ungelöst und geht auf einem Übungsplatz mit seinem Gefälle auf (`packages/anliegen/test`).
- Für alle 42 zusammen findet sich östlich der Stadt (640 × 768 m) je ein eigener Platz abseits von Bauten, Wegen, Wasser und Rohstofflagern, und dort gehen sie mit dem echten Gestein auf (`packages/worlds/mutschelbach/test/anliegen.test.ts`). Die Plätze sind nicht festgelegt, das geschieht mit D4.
- Mit Kindern ist nichts erprobt.

**Dauer.** Grobe Schätzung für jemanden, der sofort das Richtige tut (Annahmen in `report` im Test). Zusammen sind das rund 5 Stunden; der Plan nennt 7 bis 18. Dafür müssten Kinder im Mittel anderthalb- bis dreieinhalbmal so lange brauchen. Das zeigt erst der Kindertest; mehr Menge sollte die Lücke nicht füllen.

| Kapitel | Auftrag | Bewegte Erde (Waren) | Gebrachte Waren | Minuten |
|---|---|---|---|---|
| 1 | Platz für die erste Hütte | 11 | 10 | 5 |
| 1 | Der Brunnen | 13 | 12 | 5 |
| 1 | Trockene Füße | 4 |  | 4 |
| 1 | Der Regen soll ums Haus | 16 |  | 5 |
| 1 | Schatten für die Bank | 0 | 8 | 6 |
| 2 | Der Ententeich | 19 |  | 5 |
| 2 | Die Tenne | 28 |  | 6 |
| 2 | Die Sandkuhle | 25 |  | 5 |
| 2 | Der Karrenweg | 8 |  | 4 |
| 2 | Pfannkuchen für alle | 13 | 30 | 6 |
| 2 | Bäume gegen den Wind | 0 |  | 7 |
| 3 | Zwei Stufen für Kräuter | 26 |  | 5 |
| 3 | Der Waschplatz | 26 | 12 | 6 |
| 3 | Ein Steg über den Graben | 31 | 24 | 7 |
| 3 | Der Weg zum Markt | 5 | 24 | 5 |
| 3 | Die Schafwäsche | 28 | 16 | 6 |
| 3 | Ein Wald für Specht Pauli | 0 | 12 | 8 |
| 4 | Der Damm am Bach | 36 |  | 6 |
| 4 | Der Keller vom Gasthof | 48 | 40 | 8 |
| 4 | Fester Stand für den Kran | 37 | 46 | 8 |
| 4 | Der Löschteich | 44 | 16 | 7 |
| 4 | Der Weg zur Aussicht | 9 | 36 | 6 |
| 5 | Das Festessen der Zünfte | 36 | 54 | 8 |
| 5 | Die Glockengrube | 40 | 28 | 7 |
| 5 | Wasser für die Gerberin | 61 | 20 | 8 |
| 5 | Das Haus aus Glas | 30 | 40 | 7 |
| 5 | Die Räucherkammer | 36 | 52 | 8 |
| 5 | Die Bühne auf dem Hügel | 59 | 4 | 7 |
| 6 | Der Schulhof | 79 | 10 | 8 |
| 6 | Klares Wasser | 43 | 12 | 7 |
| 6 | Der Lesegarten | 7 | 28 | 9 |
| 6 | Neues für die Leute am Hang | 7 | 30 | 5 |
| 6 | Die große Sonnenuhr | 32 | 18 | 6 |
| 7 | Der Aussichtshügel | 139 | 8 | 11 |
| 7 | Drei Stufen für neue Häuser | 56 | 56 | 9 |
| 7 | Zwei Rinnen, ein Becken | 62 | 24 | 8 |
| 7 | Der neue Stadtpark | 36 |  | 10 |
| 7 | Die sanfte Rampe | 4 | 42 | 6 |
| 8 | Der Bahnsteig | 86 | 40 | 10 |
| 8 | Der Lokschuppen | 104 | 88 | 12 |
| 8 | Durst wie eine Lok | 59 | 32 | 8 |
| 8 | Das große Bahnfest | 60 | 106 | 13 |

Neu ausgeben: `ANLIEGEN_TABELLE=1 corepack pnpm exec vitest run packages/anliegen --disable-console-intercept`.

## Im Spiel (Stand 30.12.2026)

Zu sehen in der Grabeprobe `#/welt/mutschelbach?graben=1`, zum Lesen und Hören. Alle 42 Aufträge haben einen Platz. Wo Waren aus der Fabrik verlangt werden, erscheinen sie nur mit eigener Fabrik (seit den zusätzlichen Werkstätten aus PR 3102 sind alle Waren herstellbar). Die ersten liegen am Ostrand der Stadt, die großen der späteren Kapitel im Werkfeld weiter östlich (eigenes Grabgebiet `werkfeld`, ältere Stände bekommen es beim Öffnen dazu).

- **Plätze:** `DigArea.jobs` in `packages/worlds/mutschelbach/src/grabgebiete.ts`. Sie stehen in Spielständen und werden nicht mehr verschoben; neue kommen dazu. `test/auftragsplaetze.test.ts` prüft, dass jeder Platz frei liegt und wirklich Arbeit macht.
- **Neue Stadt (Testschalter `stadt=neu`):** Acht Aufträge reichen in die Stadt, auf den Glockenlauf-Platz oder in die neue Feldflur. Wer dort noch nicht angefangen hat, findet sie am eigenen Werkort außerhalb (`stadtNeu/anliegen.ts`): „Ein Steg über den Graben“, „Die große Sonnenuhr“ und „Pfannkuchen für alle“ östlich vor der Mauer, „Das Haus aus Glas“ nördlich vom Glockenlauf, „Zwei Stufen für Kräuter“ am Steilhang, „Der Waschplatz“, „Die Schafwäsche“ und „Die Sandkuhle“ beim Sandlager im Süden. In gemeinsamen Städten rechnet der Server mit beiden Plätzen (`jobsElsewhere` in `stadtBoden.ts`): Geräte mit dem Schalter zeigen den neuen, alle anderen den alten, und fertig wird ein Auftrag an jedem von beiden. Den Boden hält ein fertiger Auftrag dort nur am alten Platz; beim Start der neuen Stadt für alle wird der neue der einzige.
- **Wann:** erst mit dem ersten Eisenwerkzeug, also nach Mats' letztem Schritt (`jobsOpen`). Vorher gibt es weder Figuren noch Kartenzeichen. Wer schon einen Auftrag begonnen hat, behält sie.
- **Ablauf:** Am Platz steht, wer fragt. Pfosten zeigen die Ecken, Pfeile, wo zu graben (orange) und aufzuschütten (blau) ist. Holz und Setzlinge gibt man in Teilen ab. „Fertig!“ gibt es, sobald alles stimmt.
- **Fertig bleibt fertig:** Das Bauwerk hält seinen Boden wie die Werkbank; dort wird nicht mehr gegraben, gefällt oder gepflanzt.
- **Regeln** in `packages/graben/src/jobs.ts` und `work.ts`, Anzeige in `ui/Anliegen.tsx` und `ui/stage/JobsLayer.tsx`. Gesichert im Werkort-Eintrag `anliegen` (Fassung 5). Erledigtes meldet sich als Tat `helped:<id>` für spätere Quests.

## Offen

- Eigene Modelle zu `leaves`: Die Bauwerke sind vorerst aus einfachen Formen gebaut.
- 168 Sätze einsprechen. Die Liste schreibt `ANLIEGEN_STIMMEN=<Datei> corepack pnpm exec vitest run tests/anliegen-stimmen.test.ts`, erst nach der letzten Textänderung.
- Mit Kindern nicht erprobt.
