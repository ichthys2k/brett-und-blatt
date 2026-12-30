# Gruppenstand im Aufbauspiel

> **Nur noch zum Nachlesen.** Die Gruppen sind seit 30.12.2026 auf Wunsch von Cornelius gelöscht, Server und Oberfläche entfernt; an ihre Stelle trat die gemeinsame Stadt ([stadtwelt.md](stadtwelt.md)). Sie nutzt die Verbindung aus `packages/werkort/src/live` weiter.

Masterplan B6 und B8 (#2577). Zwei bis acht Personen teilen auf Einladung einen Stand auf dem Server. Der Schalter `aufbau-gruppen` ist an (29.12.2026), zuerst nur über einen Link. Die Oberfläche liegt unverlinkt unter `#/aufbau-gruppen`, gebaut wird unter `#/welt/mutschelbach?gruppe=<Kennung>` (D5).

| Datei | Inhalt |
|---|---|
| `packages/werkort/src/group.ts` | Rechte und Ablauf, ohne Anbieterbindung |
| `packages/werkort/src/absence.ts` | Fabriken nachholen, rein und ohne Uhr |
| `apps/server/src/gruppe.ts` | Durable Object `WorkGroup`: Speicher, Wecker, Zurückspulen |
| `apps/server/src/index.ts` | `POST /gruppen` (anlegen), `POST /gruppen/<Kennung>` (`{ key, action, … }`) |
| `apps/web/src/lib/workGroups.ts` | Gruppen eines Passes: anlegen, beitreten, verlassen; Pass-Block `aufbau-gruppen` |
| `packages/werkort/src/live/` | gemeinsame Reihe: Server (`queue.ts`, `room.ts`) und Gerät (`replica.ts`) |
| `packages/graben/src/live.ts` | Graben, Fällen und Werkstatt als Handgriffe in dieser Reihe |
| `apps/web/src/lib/groupLive.ts` | Verbindung, Laden und Sichern |
| `apps/web/src/console/gruppen/` | Seite der Gruppen, Anschluss an die Welt, Treffpunkt |
| `apps/server/src/kreisgruppen.ts` | Gruppen in Klassen und privaten Lobbys: `POST /gruppen/kreis` (`{ circle, code, token, action }`) |
| `apps/server/scripts/gruppe.mjs` | Probe mit zwei Geräten gegen einen laufenden Server |

## Wer darf was

| Aktion | Wer |
|---|---|
| Raum in der Stadt erfragen oder nennen (`meet`) | alle in der Gruppe |
| Ansehen und laden (`view`, `siteLoad`) | alle in der Gruppe |
| Eigenen Werkort sichern, freigeben, löschen (`siteSave`, `siteOpen`, `siteDelete`) | nur die Person selbst |
| Gemeinsamen Werkort `gemeinsam` sichern | alle in der Gruppe |
| Fremden Werkort sichern | nur, wenn die Person die anderen mitbauen lässt (Vorgabe: nein) |
| Einladen, herausnehmen, Leitung abgeben (`invite`, `uninvite`, `remove`, `lead`) | Leitung |
| Beitritt ohne Link erlauben (`door`) | Leitung |
| Umbenennen, verlassen (`rename`, `leave`) | jede Person für sich |

- **Ausweis:** Jedes Mitglied hat einen Schlüssel aus mindestens 128 Bit. Der Server speichert nur den Prüfwert. Ohne passenden Schlüssel antwortet er immer 404, auch wenn es die Gruppe gibt.
- **Einladung:** ein Link für alle, 24 Stunden gültig; ein neuer ersetzt den alten. Wird jemand herausgenommen oder wechselt die Leitung, gilt er nicht mehr.
- **Klasse und private Lobby:** Sie merken sich nur die Kennungen ihrer Gruppen (höchstens 24) und prüfen, ob das Gerät dazugehört. Alle dort sehen die Namen und kommen ohne Link hinein, solange `door` offen ist; das Herausnehmen schließt sie. In öffentlichen Räumen gibt es das nicht. Vorerst zeigen Klasse und Lobby den Abschnitt nur auf Geräten, die `#/aufbau-gruppen` schon einmal geöffnet haben (`groupsKnownHere`); für alle sichtbar erst auf Cornelius' Wort.
- **Leitung:** Geht sie, übernimmt die Person, die am längsten dabei ist. Niemand kann die Gruppe für alle löschen; mit der letzten Person verschwindet sie.
- **Herausgenommen:** Der Werkort bleibt 30 Tage. In dieser Zeit kann die Person ihn holen oder löschen; wird sie neu eingeladen, geht es dort weiter. Wer selbst geht, löscht ihn sofort.

## Sichern

- Geschickt wird nur Geändertes (`changedEntries`), dazu `base` (Revision, auf der es beruht) und `save` (zufällige Kennung der Sicherung). Geschrieben wird alles oder nichts.
- **Doppelt gesendet** zählt einmal: Kennt der Server `save` schon, antwortet er `repeated` und schreibt nichts.
- **Gleichzeitig gesichert:** Passt `base` nicht, antwortet er 409. Das Gerät lädt neu und führt seine Taten noch einmal aus.
- Der Server liest jeden Stand vor dem Schreiben mit `loadWorksite` und weist Beschädigtes und Neueres ab. Unbekannte Felder wirft er weg. Den Inhalt der Fabrik prüft er dabei nicht (das kostete bei jeder Sicherung bis zu 0,1 s); eine unlesbare Fabrik bleibt liegen und wird nicht nachgeholt.
- Jede Geländekachel gibt es in der Gruppe nur einmal (`overlap`), Gruben und Waldgebiete zusammengezählt.
- Übernommene Echazwerk-Fabriken kommen nicht hinein (`adopted`).
- Der Werkort in der Gruppe bekommt eine neue Kennung; die des Geräts verlässt das Gerät nicht.
- `WORLD` in `apps/server/src/gruppe.ts` nennt die Fassungen von Landschaft und Gestein. Steigt eine in der App, muss sie dort mitsteigen.
- Ein Werkort fasst 4 Millionen Zeichen. Gemessen am lokalen Server mit 512 × 512 m und 5.041 veränderten Punkten (301 KB): erste Sicherung 39 ms, jede weitere 30 ms, Laden 22 ms.

## Nachholen (B8)

In der Gruppe führt der Server die Uhr. Lädt jemand einen Werkort (`siteLoad`), dessen Fabrik seit mindestens 5 Minuten steht, rechnet der Server sie bis jetzt weiter, sichert das Ergebnis als neue Revision und antwortet mit `absence` (`from`, `until`, `estimated`).

- **Nur beim Laden**, nie im Wecker: Eine Gruppe, die niemand besucht, kostet nichts.
- **Kürzere Lücken** rechnet das Gerät. So verliert niemand seine Sicherung (409), nur weil jemand zuschaut. Wer spielt, muss deshalb öfter als alle 5 Minuten sichern.
- **Uhrzeit:** `computedUntil` wird beim Sichern auf die Zeit zwischen dem gespeicherten Wert und jetzt begrenzt. Das Gerät zählt vom geladenen Wert aus weiter und verlässt sich nicht auf die eigene Uhr.
- **Höchstens 30 Tage**, wie am Gerät; der Rest verfällt.
- **Rechenbudget:** 10 Millionen Einheiten (gerechnete Takte mal Größe). Bei Cloudflare steht die Uhr still, solange gerechnet wird, eine Zeitgrenze griffe also nie. Nebenbei kommt so immer dasselbe Ergebnis heraus. Volle Orte bleiben genau, nur sehr wilde Fabriken werden zum Teil geschätzt. Farmen mit wenigen Tieren misst der Kern auch ohne Budget zu Ende: Mit 160 solchen Farmen in der wilden Fabrik wurden es 26 Millionen Einheiten, die Rechenzeit blieb bei rund 1 s.
- **Ausweg:** Scheitert ein Aufruf am Rechnen, lädt das Gerät mit `catchUp: false` den Stand, wie er liegt. Dasselbe gilt immer für Herausgenommene, ihr Werkort ruht.
- **Orte:** `plantSites` in `apps/server/src/gruppe.ts` sagt je Fabrik, auf welchen Orten sie steht. Bisher kennt er nur `heimat` mit `WORK_SITES`. Bekommt die Fabrik im Gelände (D4) eigene Orte, gehören sie dorthin, sonst holt der Server nichts nach.
- Steigt `KERNEL_VERSION` oder `CATALOG_VERSION`, muss der Server mit; ein Gerät mit alter App kann nachgeholte Stände dann erst nach dem Neuladen lesen.

### Gemessen

Lokaler Server (`gruppe.mjs`, 8 Stunden Abwesenheit). Wie lange jemand weg war, ändert die Rechenzeit kaum.

| Fabrik | Größe | Laden ohne | mit Nachholen | geschriebene Einträge |
|---|---|---|---|---|
| ein voller Ort (600 Maschinen) | 152 KB | 20 ms | 155 bis 214 ms | 62 |
| vier volle Orte | 606 KB | 40 bis 48 ms | 527 bis 664 ms | 242 |
| wilde Fabrik, vier Orte | 503 KB | 32 bis 60 ms | 727 bis 758 ms | 243 |

Mit 80 MB Speicher für den Rechenkern lief auch die wilde Fabrik durch, brauchte dann aber 2 s. Ein Durable Object hat 128 MB. Auf dem echten Server ist nichts gemessen.

### Kosten bei Cloudflare

Hochgerechnet mit zweimal Nachholen je Kind und Tag und doppelter Rechenzeit als Reserve. Im Tarif (5 $ im Monat) stecken 30 Mio. CPU-ms, 50 Mio. geschriebene Zeilen und 400.000 GB-s ([Preise](https://developers.cloudflare.com/workers/platform/pricing/), Stand 28.12.2026). Ob Rechenzeit in Durable Objects als CPU-ms zählt, sagt die Seite nicht; hier ist sie mitgezählt. Der Tarif gilt für das ganze Konto, der übrige Verbrauch ist nicht abgezogen.

| Kinder | alle mit einem vollen Ort | alle mit vier wilden Orten |
|---|---|---|
| 100 | 1,8 Mio. ms, 0,4 Mio. Zeilen: enthalten | 9 Mio. ms, 1,5 Mio. Zeilen: enthalten |
| 1.000 | 18 Mio. ms, 3,7 Mio. Zeilen: enthalten | 90 Mio. ms, 15 Mio. Zeilen: rund 1 $ mehr |
| 10.000 | 180 Mio. ms, 37 Mio. Zeilen: rund 3 $ mehr | 900 Mio. ms, 146 Mio. Zeilen: rund 113 $ mehr |

Teurer als das Nachholen kann das **Sichern beim Spielen** werden: Jede Sicherung einer laufenden Fabrik schreibt etwa ebenso viele Zeilen. Bei 1.000 Kindern mit je 10 Stunden im Monat und einem vollen Ort sind es bei einer Sicherung je Minute 37 Mio. Zeilen (enthalten), alle 30 Sekunden 74 Mio. (rund 24 $ mehr). D5 sichert deshalb höchstens einmal je Minute und beim Verlassen.

## Gleichzeitig bauen (D5)

Alle in der Gruppe bauen am Werkort `gemeinsam`. Eigene Werkorte in der Gruppe kennt der Server, die App nutzt sie nicht: Zwei am Albtrauf überlappen sich.

- **Eine Reihe:** `GET /gruppen/<Kennung>/runde` (WebSocket). Jeder Handgriff geht zum Server, bekommt dort Nummer und Takt (50 ms) und kommt an alle zurück; erst dann ändert er etwas, auch beim eigenen Gerät. Der Server rechnet nichts.
- **Alle rechnen dasselbe.** In einem Handgriff zählt nur, was darin steht: ganze Zentimeter und die Uhrzeit der Reihe, keine Uhr des Geräts, kein Zufall, kein `Math.hypot`, keine Winkel. Wer eine Regel in `packages/graben` ändert, hält sich daran.
- **Fassung:** Nur Geräte mit derselben Veröffentlichung (`bub-build`) spielen zusammen, die anderen sehen „Bitte neu laden“.
- **Sichern:** höchstens einmal je Minute und beim Verlassen. Der Server trägt es einem Gerät auf, alle vergleichen den Fingerabdruck. Wer abweicht, lädt den Stand neu.
- **Beutel und Werkzeug** hat jede Person für sich (`Worksite.hands`). Wer geht, nimmt sie mit. Bei Herausgenommenen bleiben sie 30 Tage liegen und stehen in „Meine Daten herunterladen“.
- **Treffpunkt:** Damit sich die Gruppe sieht, merkt sich der Server einen privaten Raum der Stadt (`meet`), nur im Arbeitsspeicher und nur, solange jemand baut.
- **Fabrik** (`apps/web/src/console/gruppen/groupSite.ts`): Ihre Züge (`packages/fabrik-gelaende/src/shared/`) stehen in derselben Reihe wie das Graben, eine lange Pause holen alle an derselben Stelle nach. Die Höhen einer neuen Fabrik rechnet genau ein Gerät: bei neuen Gruppen, wer den ersten Stand anlegt, bei älteren, wer als Erster sichert; danach laden alle diesen Stand. Zu sehen und zu bauen ist sie wie allein (`fabrikGelaende/useFactoryShell.tsx`); die Bedienung liest nur und schickt jeden Umbau als Zug (`gruppen/groupRunner.ts`). Abgelehnte eigene Züge nennen den Grund, „Zurück“ nimmt nur Eigenes zurück. Bauen kostet Material: zuerst aus dem gemeinsamen Baulager, dann aus dem Beutel dessen, der baut (`fabrik.md`, „Baukosten“).
- **Noch nicht in Gruppen:** gemeinsame Abbauberge, „Neu anfangen“.
- Prüfung: `GRUPPEN_SERVER=http://127.0.0.1:8787 corepack pnpm exec vitest run apps/web/test/groupLive.test.ts` gegen den lokalen Spieleserver, auch in der CI. Mit `&technik=1` an der Adresse der Welt liefert `gruppenstand()` in der Konsole den gerechneten Stand.

## Vor dem Einschalten (D5)

- [x] Datenschutz-Freigabe durch Cornelius ([Beschreibung](../datenschutz-aufbau-gruppen.md), 29.12.2026, zuerst nur über einen Link)
- [x] Text in `LegalTexts.tsx`, Schalter in `apps/server/wrangler.jsonc`
- [x] „Pass überall löschen“ verlässt alle Gruppen (`passDelete.ts`)
- [x] „Meine Daten herunterladen“ enthält Gruppen und Werkort
- [x] Schlüssel der Gruppen im Pass, damit ein zweites Gerät dieselbe Person ist
- [x] Oberfläche: anlegen, einladen, verlassen
- [x] Klassen und private Lobbys zeigen ihre Gruppen, Beitritt ohne Link; je Gruppe höchstens acht (Cornelius, 29.12.2026)
- [x] Mitbauen live statt nur beim Sichern
- [x] Höchstens eine Sicherung je Minute, dazu eine beim Verlassen
- [ ] Rechenzeit auf dem echten Server an einer eigenen Gruppe ansehen
