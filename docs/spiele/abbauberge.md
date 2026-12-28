# Gemeinsame Abbauberge

Masterplan B7 (#2577). Vier Berge rund um die Stadt, an denen alle zusammen graben. Der Server führt den Boden. Der Schalter `abbauberge` ist in Produktion aus, eine Oberfläche gibt es noch nicht.

| Datei | Inhalt |
|---|---|
| `packages/abbauberg/src/hill.ts` | Form und Schichten des Hügels |
| `packages/abbauberg/src/mine.ts` | `SharedMine`: Graben, Tempo, Nachwachsen, Zurücksetzen, Speichern (Server) |
| `packages/abbauberg/src/remote.ts` | `RemoteMine`: der Berg auf dem Gerät als Höhenfeld für Bühne und Physik |
| `packages/abbauberg/src/wire.ts` | Nachrichten |
| `packages/werkort/src/credit.ts` | `creditDug`: Gutschrift in den Beutel |
| `packages/worlds/mutschelbach/src/abbauberge.ts` | Lage, Name und Gestein der vier Berge |
| `apps/server/src/abbauberg.ts` | Durable Object `MineSite`, eines je Berg |
| `apps/server/scripts/abbauberg.mjs` | Probe mit mehreren Geräten gegen einen laufenden Server |

## Regeln

- **Berg:** ein Hügel von 192 × 192 m mit rund 360.000 Waren, 60 cm Oberboden über einem Gestein. Er sitzt als Aufsatz auf der Landschaft; `HEIGHT_VERSION` bleibt gleich. Gegraben wird nur im Hügel, nie unter das Gelände darunter.
- **Lage:** Schieferberg westlich von Ohmenhausen, Kalkberg auf der Alb nordöstlich von Lichtenstein, Steinberg auf dem Felsrücken nördlich des Neckars, Erzberg am Osthang der Hochalb (die letzten beiden von Cornelius, 28.12.2026).
- **Lage, Namen und Gestein** sind bis zum Einschalten frei änderbar. Verlegt oder umgeformt (`MINE_VERSION`) oder mit neuer Landschaft (`HEIGHT_VERSION`) legt der Server den Berg neu und voll an; die Konten bleiben.
- **Grabelimit:** nur das Tempo des besten Werkzeugs (`MINE_MAX_POWER`, 4 Stiche je Sekunde, 2 Sekunden Vorrat). Kein Tagesmaß.
- **Abraum** nimmt man mit. Am Berg wird nichts geschüttet. Loses rutscht nach wie in der eigenen Grube.
- **Nachwachsen:** Ist nur noch ein Zwanzigstel da, wächst der Berg in stündlichen Schritten binnen zwei Wochen wieder voll.
- **Zurücksetzen:** `betreiber.md`, „Abbauberg“. Beutel bleiben, wie sie sind.

## Sichere Gutschrift

- Je Gerät und Berg führt der Server ein **Konto**: Seriennummer, Nummer des letzten Stichs und die Summe je Stoff, die je gegraben wurde. Er schreibt Boden und Konten in einem Vorgang und antwortet erst danach.
- Das Gerät merkt sich im Werkort, wie viel davon schon im Beutel ist, und bucht nur den Unterschied (`creditDug`). Beides steht im selben Speichervorgang. Damit kommt nach Abbruch, doppeltem Senden oder Absturz jede Einheit genau einmal an.
- Fehlt eine Antwort, meldet sich das Gerät neu (`hallo`) und wiederholt den einen offenen Stich mit derselben Nummer.
- **Zurückgespult** (`rewind.ts`) beginnen alle mit einem neuen Konto; was schon im Beutel ist, bleibt.
- **Schlüssel:** Je Werkort ein eigener, zufällig, nur auf dem Gerät. Der Server kennt nur den Prüfwert. Ein Konto verfällt 90 Tage nach dem letzten Stich und lässt sich mit `POST /abbauberge/<Kennung>` (`{ action: 'forget', key }`) jederzeit löschen.
- Der Beutel liegt auf dem Gerät und ist damit nicht fälschungssicher. Der Server schützt den Berg, nicht den Beutel.

## Ablauf am Server

`GET /abbauberge/<Kennung>` öffnet einen WebSocket. Stiche werden alle 250 ms gesammelt gerechnet und einmal geschrieben. Gemessen am lokalen Server mit sechs grabenden Geräten: Antwort nach rund 260 ms, 32 KB beim Ankommen.

## Vor dem Einschalten

- [ ] Freigabe durch Cornelius ([Beschreibung](../datenschutz-aufbau-gruppen.md#gemeinsame-abbauberge)), danach Text in `LegalTexts.tsx`
- [ ] Oberfläche: Hügel in Bühne und Karte, Graben, Schlüssel je Werkort sichern und mit dem Pass löschen
- [ ] Lage der Berge in der Welt ansehen; Kalkberg, Schieferberg und alle Namen bestätigen
