# Eine gemeinsame Welt je Stadt

Schritte F4 und F5 im Masterplan (#2577). Entschieden von Cornelius am 29.12.2026: Statt vieler Gruppen gibt es je Stadt einen Stand, an dem alle graben und bauen. **Stand: Protokoll (`packages/werkort/src/journal.ts`) und Rücknahme am Boden (`packages/graben/src/chronicle.ts`) sind gebaut; kein Server benutzt sie bisher. Nichts davon ist eingeschaltet.** Der freigegebene Datenschutztext gilt nur für Gruppen bis acht; vor dem Einschalten braucht es sein Ja zum neuen Wortlaut.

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
2. Den Stand sichert der Server. Einmal je Minute spielt er die Handgriffe seit der letzten Sicherung nach und speichert sein Ergebnis. Geräte vergleichen nur den Fingerabdruck.
3. Rechte prüfen dieselben Regeln, die auch das Gerät anwendet. Ein verändertes Gerät kann sich damit nur selbst täuschen.

**Gemessen (29.12.2026, Rechner in der Cloud, nicht Cloudflare):** Eine Minute mit 30 Kindern, die alle ohne Pause graben, und der Beispielfabrik nachzuspielen dauert 230 bis 350 ms, laden 15 ms, sichern 10 bis 20 ms. Ohne Testumgebung in Node belegen Programm, Gelände der ganzen Welt und Beispielfabrik zusammen rund 30 MB (gemessen nach dem Aufräumen des Speichers; Spitzen dazwischen nicht gemessen), der Start dauert rund 2 s. Ein Durable Object hat 128 MB. Das passt also voraussichtlich, muss aber in der Laufzeit des Servers (workerd) noch nachgemessen werden.

## Protokoll und Rückgängig

- **Mitschreiben** tut nur der Server; der Stand der Geräte hängt nicht davon ab.
- **Eintrag:** Person, Zeit, Feld (32 × 32 m), geänderte Stellen mit Wert davor und danach. Handgriffe einer Person im selben Feld binnen einer Minute werden ein Eintrag, auch wenn andere anderswo dazwischenkommen; hat jemand inzwischen dieselbe Stelle geändert, beginnt ein neuer. 30 Kinder, die eine Minute graben, ergeben so rund 30 Einträge statt 7.200.
- **Ablage:** Im Speicher steht nur die letzte Minute (`Journal.take`), Älteres liegt zeilenweise in der Datenbank des Raums und wird zusammen mit dem Stand gesichert.
- **Rücknahme** geht als Handgriff `restore` durch die gemeinsame Reihe. Er gilt nur vom Absender `leitung`, den allein der Server setzt.
- **Bleibt außen vor:** Unter einem Bau wird nichts zurückgesetzt. Gefällte Bäume wachsen von selbst nach. Beutel ändern sich nicht: Wer Erde mitgenommen hat, behält sie.
- **Zurücknehmen** nach Person, Zeitraum und Feldern. Zurück geht nur, was noch so dasteht, wie die Person es hinterlassen hat. Hat danach jemand anders dort gebaut, bleibt dessen Arbeit; die Leitung sieht, wie viele Stellen das sind, bevor sie bestätigt.
- Die Rücknahme steht selbst im Protokoll und lässt sich zurücknehmen.
- **Frist:** 30 Tage, wie an der Baustelle der Stadt, höchstens 20.000 Einträge.
- **Rutschen** zählt zu dem Stich, der es ausgelöst hat.
- **Ganze Stadt zurück:** Dafür gibt es schon das Zurückspulen durch den Betreiber (`apps/server/src/rewind.ts`, bis 30 Tage). Die Baustelle legt zusätzlich eigene Sicherungen an; ob die Stadtwelt sie braucht, zeigt die Größe des Stands.

## Schritte

- [x] Protokoll und Rücknahme als reine Regeln, mit Zufallsproben
- [x] Speicher und Zeit in Node gemessen
- [ ] Dasselbe im Durable Object am lokalen Server messen (nach dem Umzug der Fabrikregeln in ein eigenes Paket, F2)
- [x] Graben schreibt ins Protokoll; Rücknahme als Handgriff in der Reihe
- [ ] Werkbank, Ofen und Fabrik schreiben ins Protokoll (nach F2)
- [ ] Server spielt nach und sichert selbst; Größengrenze je Platz statt 4 Millionen Zeichen für alles
- [ ] Zugang über Klasse, öffentliche Stadt und private Welt, hinter eigenem Schalter (aus)
- [ ] Abreißregel der öffentlichen Stadt (braucht den Erbauer je Bauteil aus F2)
- [ ] Ansicht für die Leitung: wer, wann, wo; Vorschau, Zurücknehmen, Bausperre
- [ ] Last mit 30 Geräten am lokalen Server
- [ ] Datenschutztext vorlegen, Prüfliste `docs/jugendschutz.md`
- [ ] Bestehende Gruppenstände: Cornelius fragen, vorher weder löschen noch umziehen
