# Gruppenstand im Aufbauspiel

Masterplan B6 (#2577). Zwei bis acht Personen teilen auf Einladung einen Stand auf dem Server. Der Schalter `aufbau-gruppen` ist in Produktion aus, eine Oberfläche gibt es noch nicht (D5).

| Datei | Inhalt |
|---|---|
| `packages/werkort/src/group.ts` | Rechte und Ablauf, ohne Anbieterbindung |
| `apps/server/src/gruppe.ts` | Durable Object `WorkGroup`: Speicher, Wecker, Zurückspulen |
| `apps/server/src/index.ts` | `POST /gruppen` (anlegen), `POST /gruppen/<Kennung>` (`{ key, action, … }`) |
| `apps/server/scripts/gruppe.mjs` | Probe mit zwei Geräten gegen einen laufenden Server |

## Wer darf was

| Aktion | Wer |
|---|---|
| Ansehen und laden (`view`, `siteLoad`) | alle in der Gruppe |
| Eigenen Werkort sichern, freigeben, löschen (`siteSave`, `siteOpen`, `siteDelete`) | nur die Person selbst |
| Gemeinsamen Werkort `gemeinsam` sichern | alle in der Gruppe |
| Fremden Werkort sichern | nur, wenn die Person die anderen mitbauen lässt (Vorgabe: nein) |
| Einladen, herausnehmen, Leitung abgeben (`invite`, `uninvite`, `remove`, `lead`) | Leitung |
| Umbenennen, verlassen (`rename`, `leave`) | jede Person für sich |

- **Ausweis:** Jedes Mitglied hat einen Schlüssel aus mindestens 128 Bit. Der Server speichert nur den Prüfwert. Ohne passenden Schlüssel antwortet er immer 404, auch wenn es die Gruppe gibt.
- **Einladung:** ein Link für alle, 24 Stunden gültig; ein neuer ersetzt den alten. Wird jemand herausgenommen oder wechselt die Leitung, gilt er nicht mehr.
- **Leitung:** Geht sie, übernimmt die Person, die am längsten dabei ist. Niemand kann die Gruppe für alle löschen; mit der letzten Person verschwindet sie.
- **Herausgenommen:** Der Werkort bleibt 30 Tage. In dieser Zeit kann die Person ihn holen oder löschen; wird sie neu eingeladen, geht es dort weiter. Wer selbst geht, löscht ihn sofort. Die App muss ihn vorher zum Mitnehmen anbieten.

## Sichern

- Geschickt wird nur Geändertes (`changedEntries`), dazu `base` (Revision, auf der es beruht) und `save` (zufällige Kennung der Sicherung). Geschrieben wird alles oder nichts.
- **Doppelt gesendet** zählt einmal: Kennt der Server `save` schon, antwortet er `repeated` und schreibt nichts.
- **Gleichzeitig gesichert:** Passt `base` nicht, antwortet er 409. Das Gerät lädt neu und führt seine Taten noch einmal aus.
- Der Server liest jeden Stand vor dem Schreiben mit `loadWorksite` und weist Beschädigtes und Neueres ab. Unbekannte Felder wirft er weg. Den Inhalt der Fabrik prüft er noch nicht (B8).
- Jede Geländekachel gibt es in der Gruppe nur einmal (`overlap`), Gruben und Waldgebiete zusammengezählt.
- Übernommene Echazwerk-Fabriken kommen nicht hinein (`adopted`).
- Der Werkort in der Gruppe bekommt eine neue Kennung; die des Geräts verlässt das Gerät nicht.
- `WORLD` in `apps/server/src/gruppe.ts` nennt die Fassungen von Landschaft und Gestein. Steigt eine in der App, muss sie dort mitsteigen.
- Ein Werkort fasst 4 Millionen Zeichen. Gemessen am lokalen Server mit 512 × 512 m und 5.041 veränderten Punkten (301 KB): erste Sicherung 39 ms, jede weitere 30 ms, Laden 22 ms.

## Vor dem Einschalten (D5)

- [ ] Datenschutz-Freigabe durch Cornelius ([Beschreibung](../datenschutz-aufbau-gruppen.md)), danach Text in `LegalTexts.tsx`
- [ ] „Pass überall löschen“ verlässt alle Gruppen (`passDelete.ts`)
- [ ] „Meine Daten herunterladen“ enthält Gruppen und Werkort
- [ ] Schlüssel der Gruppen im Pass, damit ein zweites Gerät dieselbe Person ist
- [ ] Mitnehmen des Werkorts vor dem Verlassen
- [ ] Mitbauen live statt nur beim Sichern
