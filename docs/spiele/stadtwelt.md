# Eine gemeinsame Welt je Stadt

Schritte F4 und F5 im Masterplan (#2577). Entschieden von Cornelius am 29.12.2026: Statt vieler Gruppen gibt es je Stadt einen Stand, an dem alle graben und bauen. **Stand: Für den Boden sind Protokoll, Rücknahme und ein Server, der selbst mitrechnet, gebaut (Schalter `stadtwelt`, aus). Die Leitung einer Klasse sieht im Reiter „Leitung“ nach, nimmt zurück und sperrt. Fabrik, Baulager und das Bauen in der Oberfläche fehlen.** Der freigegebene Datenschutztext gilt nur für Gruppen bis acht; vor dem Einschalten braucht es sein Ja zum neuen Wortlaut.

## Wer darf was

| | Klassenstadt | Öffentliche Stadt (Experiment) | Private Welt mit Freunden |
|---|---|---|---|
| Bauen und graben | alle in der Klasse | alle, überall | alle Eingeladenen |
| Abreißen | alle, alles | nur, wer es gebaut hat | alle, alles |
| Material aus dem Baulager | alle, ein gemeinsamer Topf | nur, was man selbst abgeladen hat | alle, ein gemeinsamer Topf |
| Zurücknehmen | Lehrkraft und Mitleitung | Betreiber | Leitung |
| Bausperre auf Zeit | Lehrkraft und Mitleitung | Betreiber | Leitung |

Das Baulager hat Cornelius am 29.12.2026 für Klasse und öffentliche Stadt so entschieden; für die private Welt ist es wie in der Klasse angenommen. In der öffentlichen Stadt braucht das Lager deshalb einen Bestand je Person.

Offen (Cornelius): ob fremd Gegrabenes in der öffentlichen Stadt zugeschüttet werden darf, Tagesmaß in der öffentlichen Stadt.

## Der Server rechnet mit

Bei den Gruppen ordnet der Server nur die Handgriffe, ein Gerät rechnet und schickt den Stand. Unter Fremden reicht das nicht: Ein verändertes Gerät könnte einen beliebigen Stand hochladen. Deshalb:

1. Die gemeinsame Reihe (`packages/werkort/src/live/`) bleibt, die Geräte rechnen weiter selbst mit.
2. Der Server rechnet jeden Schlag mit (`CityRoom` in `packages/werkort/src/live/city.ts`, Boden: `packages/graben/src/city.ts`) und sichert etwa einmal je Minute sowie, sobald die Letzten gehen. Handgriffe schreibt er auf, bevor er sie verschickt; nach einem Absturz rechnet er sie nach. Geräte vergleichen nur den Fingerabdruck.
3. Rechte prüfen dieselben Regeln, die auch das Gerät anwendet. Ein verändertes Gerät kann sich damit nur selbst täuschen.

**Gemessen (29.12.2026, Rechner in der Cloud, nicht Cloudflare):** Eine Minute mit 30 Kindern, die alle ohne Pause graben, und der Beispielfabrik nachzuspielen dauert 230 bis 350 ms, laden 15 ms, sichern 10 bis 20 ms. Ohne Testumgebung in Node belegen Programm, Gelände der ganzen Welt und Beispielfabrik zusammen rund 30 MB (gemessen nach dem Aufräumen des Speichers; Spitzen dazwischen nicht gemessen), der Start dauert rund 2 s. Ein Durable Object hat 128 MB. 
**Am lokalen Server (workerd, 29.12.2026, nur Boden):** 30 Geräte mit je vier Handgriffen in der Sekunde, 40 Sekunden lang: Der eigene Handgriff war nach 0,1 s zurück (Median), nie später als 0,21 s, keine Verbindung ging verloren. Der Server brauchte rund 4 % eines Rechenkerns, jedes Gerät empfing rund 18 KB je Sekunde. Das Erzeugen der Welt beim ersten Besuch dauerte rund 2 s und hielt solange auch andere Räume im selben Prozess an; der Speicher des Prozesses wuchs dabei um rund 55 MB. Auf Cloudflare ist nichts davon gemessen.

## Anschluss

- **Adressen:** `/stadtwelt/offen` und `/stadtwelt/klasse/<Code>`, mit `/runde` als WebSocket; Durable Object `CityWork` (`apps/server/src/stadtwelt.ts`), Client `apps/web/src/lib/cityWork.ts` (noch nirgends benutzt).
- **Wer ist wer:** In der Klasse zählt die Mitgliedschaft, öffentlich ein zufälliger Schlüssel des Passes. Im Stand und im Protokoll steht nur ein Kürzel aus acht Zeichen; Namen holt der Server in der Klasse beim Nachsehen, öffentlich merkt er sich den selbst gewählten. Weil sich zu einem so kurzen Kürzel ein passender Schlüssel ausrechnen ließe, vergleicht er immer den ganzen Prüfwert.
- **Fassung:** `CITY_RULES` in `packages/worlds/mutschelbach/src/stadtBoden.ts` erhöhen, sobald sich am gemeinsamen Rechnen etwas ändert. Geräte mit einer anderen Fassung müssen neu laden.
- **Unveränderte Welt:** Der Server kennt keine Änderungen aus dem Welt-Editor. Die Geräte müssen den Boden deshalb aus der unveränderten Welt rechnen, sonst weichen sie ab, wo Editor-Bauten das Graben sperren.
- **Gesperrte** sehen weiter zu; ihre Handgriffe zählen, bewirken aber nichts.
- **Verlassen:** Wer aus der Klasse geht, verschwindet sofort samt Beutel; löst sich die Klasse auf, wird der ganze Stand gelöscht. Ein täglicher Wecker holt nach, was dabei scheiterte.

## Protokoll und Rückgängig

- **Mitschreiben** tut nur der Server; der Stand der Geräte hängt nicht davon ab.
- **Eintrag:** Person, Zeit, Feld (32 × 32 m), geänderte Stellen mit Wert davor und danach. Handgriffe einer Person im selben Feld binnen einer Minute werden ein Eintrag, auch wenn andere anderswo dazwischenkommen; hat jemand inzwischen dieselbe Stelle geändert, beginnt ein neuer. 30 Kinder, die eine Minute graben, ergeben so rund 30 Einträge statt 7.200.
- **Ablage:** Im Speicher steht nur die letzte Minute (`Journal.take`), Älteres liegt zeilenweise in der Datenbank des Raums und wird zusammen mit dem Stand gesichert.
- **Rücknahme** geht als Handgriff `restore` durch die gemeinsame Reihe. Er gilt nur vom Absender `leitung`, den allein der Server setzt.
- **Bleibt außen vor:** Unter einem Bau wird nichts zurückgesetzt. Gefällte Bäume wachsen von selbst nach. Beutel ändern sich nicht: Wer Erde mitgenommen hat, behält sie.
- **Zurücknehmen** nach Person, Zeitraum und Feldern. Zurück geht nur, was noch so dasteht, wie die Person es hinterlassen hat. Hat danach jemand anders dort gebaut, bleibt dessen Arbeit; die Leitung sieht, wie viele Stellen das sind, bevor sie bestätigt.
- Die Rücknahme steht selbst im Protokoll und lässt sich zurücknehmen.
- **Ansicht:** `apps/web/src/console/stadtwelt/CityLead.tsx`, Texte und Aufrufe in `apps/web/src/lib/cityLead.ts`. Als Ort steht dort der bekannte Ort, der dem am meisten geänderten Feld am nächsten liegt (`placeName`). Gesperrte stehen immer in der Liste. Nachsehen legt keine Stadt an.
- **Frist:** 30 Tage, wie an der Baustelle der Stadt, höchstens 20.000 Einträge.
- **Rutschen** zählt zu dem Stich, der es ausgelöst hat.
- **Ganze Stadt zurück:** Dafür gibt es schon das Zurückspulen durch den Betreiber (`apps/server/src/rewind.ts`, bis 30 Tage). Die Baustelle legt zusätzlich eigene Sicherungen an; ob die Stadtwelt sie braucht, zeigt die Größe des Stands.

## Schritte

- [x] Protokoll und Rücknahme als reine Regeln, mit Zufallsproben
- [x] Speicher und Zeit in Node gemessen
- [x] Boden im Durable Object am lokalen Server gemessen
- [ ] Dasselbe mit Fabrik (nach dem Umzug der Fabrikregeln in ein eigenes Paket, F2)
- [x] Graben schreibt ins Protokoll; Rücknahme als Handgriff in der Reihe
- [ ] Werkbank, Ofen und Fabrik schreiben ins Protokoll (nach F2)
- [x] Server rechnet mit, schreibt mit und sichert selbst; höchstens 16 Millionen Zeichen je Stadt
- [x] Zugang über Klasse und öffentliche Stadt, hinter dem Schalter `stadtwelt` (aus)
- [ ] Private Welt mit Freunden
- [ ] Abreißregel der öffentlichen Stadt (braucht den Erbauer je Bauteil aus F2)
- [x] Ansicht für die Leitung einer Klasse: wer, wann, wo; Vorschau, Zurücknehmen, Bausperre für einen Tag
- [ ] Dieselbe Ansicht für den Betreiber der öffentlichen Stadt (die Aufgaben selbst gehen schon über `/betreiber/stadtwelt`); Auswahl nach Gebiet
- [x] Last mit 30 Geräten am lokalen Server (Boden)
- [ ] Datenschutztext vorlegen, Prüfliste `docs/jugendschutz.md`
- [ ] Bestehende Gruppenstände: Cornelius fragen, vorher weder löschen noch umziehen
