# Werkort: Stand im Gelände

Masterplan B5 (#2577). Speichert, was ein Spieler im Gelände hat: Gruben, Fabrik und Beutel. Der Stand bleibt auf dem Gerät. Das Graben unter `#/welt/mutschelbach?graben=1` schreibt hinein; mit der Fabrik daneben unter `?aufbau=1` (unverlinkt). Die früheren Teststände `?graben=probe`, `?fabrik=1` und `?abbauberg=…` haben eigene Stände, die dabei niemand liest oder ändert. Der feste Stand beginnt leer (Cornelius, 29.12.2026).

| Datei | Inhalt |
|---|---|
| `packages/werkort/src/worksite.ts` | Aufbau: `Worksite` mit `pits`, `plants`, `bag` |
| `packages/werkort/src/bag.ts` | Beutel |
| `packages/werkort/src/credit.ts` | Gutschrift aus gemeinsamen Abbaubergen |
| `packages/werkort/src/save.ts` | Speicherformat |
| `packages/werkort/src/adopt.ts` | Übernahme einer alten Fabrik, reine Logik |
| `apps/web/src/lib/worksiteStore.ts` | Ablage in IndexedDB `brett-und-blatt-werkort-<BUILT_RESET>` |
| `apps/web/src/lib/worksiteHub.ts` | ein Stand für Graben und Fabrik: eine Ablage, eine Fenstersperre, jeder Teil ändert nur Eigenes |
| `apps/web/src/console/echazwerk/uebernahme.ts` | alte Plätze auflisten und übernehmen |

## Regeln

- **Einmaliger Neuanfang (1.1.2027):** `BUILT_RESET` (`packages/werkort/src/reset.ts`) leert alles Gebaute der offenen Welt einmal, auf Geräten beim Start, in Städten, Bergen und Baustelle beim nächsten Zugriff. Nur auf Cornelius' Auftrag erhöhen.
- **Ein Werkort je Pass.** Die Kennung liegt unter `brett-und-blatt:werkort` und verlässt das Gerät nie. Wird der Pass entfernt, löscht der nächste Start den Werkort.
- **Ganz oder gar nicht:** Boden und Beutel werden in einem Vorgang geschrieben. Bricht er ab, gilt der vorige Satz. Geschrieben werden nur geänderte Einträge.
- **Nie überschreiben, was man nicht kennt:** Gesichert wird nur, wenn der gespeicherte Kopf noch der zuletzt gelesene ist. Ein zweites Fenster bekommt `foreign`, neuere und beschädigte Stände bleiben liegen. Wer den Werkort spielt, sollte ihn zusätzlich mit einer Fenstersperre halten wie das Echazwerk (`alleinAmStand`), sonst merkt das zweite Fenster es erst beim Sichern.
- **Beutel:** Stoffe zählen in Einheiten (25 = 1 Ware), Waren nach der Nummer im Fabrikkatalog. Wie viel hineinpasst, regelt D1.
- **Gruben:** Je Geländekachel ein Eintrag für den festgeschriebenen Boden und einer für veränderte Säulen, dazu die Warteschlange des Rutschens. Der Stempel bleibt der vom Erschließen; wer weitergräbt, erhöht nur `revision`. Gemeinsame Abbauberge gehören nicht in den Werkort.
- **Gutschrift:** `credits` merkt je Abbauberg, wie viel vom Konto am Server schon im Beutel liegt ([Regeln](abbauberge.md)). Gebucht wird nur mit `creditDug`.
- **Fabrik:** Die Einträge aus `saveFactory` liegen unverändert unter `fabrik:<kennung>:`. `heimat` ist die Fabrik der Kapitel, daneben stehen übernommene mit eigenem Bestand. Format und Fassungen gehören dem Rechenkern, gelesen wird nur über `loadFactory`. Der Rechenkern darf darin eine Abschrift der Höhen ablegen; maßgeblich bleibt immer das Gelände aus `gebiet:`. `anchors` sagt, wo die Ecke einer Baufläche liegt; ohne Eintrag hat der Ort noch keinen Platz.
- **Werkzeug und Wald (Fassung 2):** `werkzeug` hält die Stufen und Setzlinge. Je Waldgebiet gibt es `wald:<kennung>:kopf`, `:baeume` (der Wald beim Erschließen) und `:stand` (was davon abweicht).
- **Werkbank und Ofen (Fassung 4):** `werkplaetze` hält je Stelle Art, Feld, Drehung und beim Ofen Füllung und Beginn der laufenden Schmelze. Eine Stelle belegt die vier Ecken ihres Rasterfelds (`cornersOf`), dort ändert niemand den Boden.
- **Beutel je Person (Fassung 7):** In einer Gruppe hält `person:<kennung>` Beutel und Werkzeug je Mitglied (`Worksite.hands`).
- **Abgelegte Waren (Fassung 8):** `haufen` hält je Stapel Ort in Dezimetern, Ware, Menge und Uhrzeit (`packages/werkort/src/heaps.ts`). Wem er gehört, steht nicht dabei. In der öffentlichen Stadt bleibt vorerst nichts liegen (`LiveDigWork.heapRule = 'gone'`): Liegenlassen nur für die Person selbst (`'own'`, höchstens 12 je Person) bräuchte ihre Kennung am Stapel, und die deckt der freigegebene Text in `docs/datenschutz-stadtwelt.md` nicht. Ältere Stände laden ohne Stapel.
- **Geländeaufträge (Fassung 9):** `auftraege` hält je Auftrag eine Zeile (`packages/werkort/src/orders.ts`, Sollpunkte als Reihen gepackt), `erdhaufen` je Rasterpunkt und Stoff die Menge in Einheiten (`changeSoil`). Erdhaufen verfallen nicht. Beim bloßen Ansehen (`shownEntries`) fehlt, wer den Auftrag gab. Stücke im offenen Land ([Höhenvertrag](gelaende-vertrag.md)) dürfen Säulen auch an den Nähten haben, ebenso Bauplätze (`fabrik-…`); fehlt der Nachbar inzwischen, bleibt der Stand trotzdem lesbar. Die neue Fassung gilt für alle Stände ab dem nächsten Sichern (von Cornelius am 31.12.2026 entschieden); eine ältere App meldet „neuer“ und überschreibt nichts.
- **Arbeiterzahl (Fassung 10):** Ein Auftrag kann als elftes Feld seiner Zeile festhalten, wie viele Arbeiter höchstens zugleich an ihm arbeiten (`workers`, 1 bis 8). Nur ein Stand mit so einem Auftrag heißt Fassung 10, alle anderen bleiben Zeichen für Zeichen Fassung 9 (von Cornelius am 1.1.2027 entschieden).
- **Format:** Änderungen erhöhen `WORKSITE_FORMAT`, ältere Stände bleiben lesbar. Fassung 1 kennt kein Werkzeug und keinen Wald und wird ohne beides gelesen, bis Fassung 3 gibt es weder Werkbank noch Ofen.

## Alte Echazwerk-Stände

- Platz 1 bis 3 und die Spielstufen werden nur gelesen. Die Übernahme legt eine Kopie an; der alte Platz bleibt, wie er ist, und läuft für sich weiter.
- Übernommen wird nur auf Wunsch, jeder Platz einmal.
- **Außerhalb der Kapitel** (Planungsentscheidung, nicht von Cornelius bestätigt): Waren, Bestand und Stufe einer übernommenen Fabrik zählen weder für Kapitel noch für Großwerke und wandern nicht in Beutel, Gruppenstand oder andere Fabriken.
- `id` nennt den alten Platz, `origin.level` den Eintrag `stufe` im Wortlaut.
- Die Stände der Stufen 1, 3, 4, 5 und 6 aus `apps/web/test/fixtures/` prüft `apps/web/test/worksiteStore.test.ts`.
