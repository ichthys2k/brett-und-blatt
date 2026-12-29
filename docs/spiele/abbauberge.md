# Gemeinsame Abbauberge

Masterplan B7 (#2577). Vier Berge rund um die Stadt, an denen alle zusammen graben. Der Server führt den Boden. Der Schalter `abbauberge` ist seit 28.12.2026 freigegeben. Gegraben wird unter `#/welt/mutschelbach?abbauberg=<Kennung>` (`schieferberg`, `kalkberg`, `steinberg`, `erzberg`) mit dem festen Stand des Passes, also mit demselben Beutel und Werkzeug wie am eigenen Grabplatz. Dorthin führt beim Graben der Menüpunkt „Zum gemeinsamen Berg“, zurück „Zu deinem Grabplatz“. Wer allein gräbt und an einen Berg kommt, wird nicht verbunden, sondern auf das Menü hingewiesen; sonst sähen andere Löcher ohne die, die sie graben. Der frühere Teststand `abbauberg-probe` bleibt unbenutzt liegen.

| Datei | Inhalt |
|---|---|
| `packages/abbauberg/src/hill.ts` | Umriss, Sohle und Schichten: was sich wo abtragen lässt |
| `packages/abbauberg/src/mine.ts` | `SharedMine`: Graben, Tempo, Nachwachsen, Zurücksetzen, Speichern (Server) |
| `packages/abbauberg/src/remote.ts` | `RemoteMine`: der Berg auf dem Gerät als Höhenfeld für Bühne und Physik |
| `packages/abbauberg/src/wire.ts` | Nachrichten |
| `packages/werkort/src/credit.ts` | `creditDug`: Gutschrift in den Beutel |
| `packages/worlds/mutschelbach/src/abbauberge.ts` | Umriss, Name, Sohle und Gestein der vier Berge |
| `packages/graben/src/shared.ts`, `work.ts` | `DigWork.share` und `credit`: mit derselben Bedienung wie am eigenen Hang am Berg graben |
| `apps/web/src/lib/mineLink.ts` | Verbindung, Neuverbinden; Schlüssel und Löschen des Kontos in `minePurge.ts` |
| `apps/web/src/console/graben/useMines.ts` | öffnet den nächsten Berg (ab 200 m, zu ab 300 m) |
| `apps/server/src/abbauberg.ts` | Durable Object `MineSite`, eines je Berg |
| `apps/server/scripts/abbauberg.mjs` | Probe mit mehreren Geräten gegen einen laufenden Server |

## Regeln

- **Berg:** ein Stück der Landschaft, kein eigener Hügel. Ein Umriss legt die Fläche fest, die Sohle die tiefste Höhe. Vom Umriss fällt die leere Grube mit 1,5 m je Meter ab, damit am Rand keine Wand stehen bleibt. Unter 60 cm Oberboden liegt bis zur Sohle ein einziges Gestein; nur am Schieferberg reicht es fast bis ans Gras.

| Berg | Stelle | Gestein | Waren |
|---|---|---|---|
| Schieferberg | Kante der Terrasse westlich von Ohmenhausen | Ölschiefer | 0,8 Mio. |
| Kalkberg | Sporn des Albtraufs südöstlich von Pfullingen, vom Tal bis auf die Hochebene | Kalkstein | 2,7 Mio. |
| Steinberg | der ganze Felsrücken nördlich des Neckars | Kalkstein | 2,8 Mio. |
| Erzberg | Osthang der Hochalb zwischen Hochalbweg und Schlittenbahn | Bohnerz | 0,8 Mio. |

- **Neue Landschaft:** Die Umrisse gelten für `NEUE_LANDSCHAFT`. In der alten gibt es den Albtrauf am Kalkberg nicht, dort ist er leer.
- **Gruppen:** Kein Gebiet einer Gruppe darf eine Kachel eines Abbaubergs berühren (`checkRegion`, `SHARED_MINE_REGIONS`).
- **Form und Gestein** zählen getrennt, weil an den Bergen gegraben wird. Neues Gestein (`MINE_VERSION`) lässt alles Abgebaute stehen: Gespeichert sind nur Höhen und Loses. Neu und voll legt der Server die Berge nur an, wenn sich Umriss, Sohle oder Randneigung (`MINE_SHAPE_VERSION`, Umriss auch von selbst über die Kacheln) oder die Höhen in einem Berggebiet ändern (`MINE_WORLD` in `abbauberge.ts`, zählt getrennt von `HEIGHT_VERSION`); die Konten bleiben. Das vorher mit Cornelius klären.
- **Schieferberg:** Der Schiefer liegt gleich unter 20 cm Grasnarbe, bis 2 m Tiefe verwittert (`weathered`): 20 cm dünne Platten, 10 cm Erde im Wechsel, ohne eigenen Stoff. Darunter fester Schiefer. Im Gras schaut er in Flecken heraus (`durchschimmern.ts`). Im Tal bleibt er unter rund 4,60 m Erde und Lehm.
- **Grabelimit:** nur das Tempo des besten Werkzeugs (`MINE_MAX_POWER`, 4 Stiche je Sekunde, 2 Sekunden Vorrat). Kein Tagesmaß.
- **Abraum** nimmt man mit. Am Berg wird nichts geschüttet. Loses rutscht nach wie in der eigenen Grube.
- **Nachwachsen:** Ist nur noch ein Zwanzigstel da, wächst der Berg in stündlichen Schritten binnen zwei Wochen wieder voll. Bei dieser Größe kommt das selten vor: Gruben bleiben lange sichtbar.
- **Zurücksetzen:** `betreiber.md`, „Abbauberg“. Beutel bleiben, wie sie sind.

- **Man sieht sich:** Wer am Berg gräbt, ist in einem der öffentlichen Räume der Stadt (`useCityRoom.ts`, dieselben wie beim gewöhnlichen Besuch), mit Namen, Gesten, Melden und Ausblenden. Ohne Raum (voll, offline) gräbt man allein sichtbar weiter. Die Grabbewegung der anderen wird nicht übertragen. Wer die Stadt ohne Berg besucht, sieht die Gruben nicht.
- **Alle finden etwas:** Je Berg gibt es sechs Startplätze nebeneinander (`MINE_STARTS`), rund um jeden liegen mindestens 8.000 Einheiten in Reichweite. Ist das Ziel leer oder zu weit weg, gräbt die Figur an der nächsten Stelle in Reichweite, an der noch etwas liegt (`DigWork.digAim`).

## Sichere Gutschrift

- Je Gerät und Berg führt der Server ein **Konto**: Seriennummer, Nummer des letzten Stichs und die Summe je Stoff, die je gegraben wurde. Er schreibt Boden und Konten in einem Vorgang und antwortet erst danach.
- Das Gerät merkt sich im Werkort, wie viel davon schon im Beutel ist, und bucht nur den Unterschied (`creditDug`). Beides steht im selben Speichervorgang. Damit kommt nach Abbruch, doppeltem Senden oder Absturz jede Einheit genau einmal an.
- Fehlt eine Antwort, meldet sich das Gerät neu (`hallo`) und wiederholt den einen offenen Stich mit derselben Nummer.
- **Zurückgespult** (`rewind.ts`) beginnen alle mit einem neuen Konto; was schon im Beutel ist, bleibt.
- **Schlüssel:** Je Pass und Berg ein eigener, errechnet aus einer zufälligen Kennung nur für die Berge (`mineOwner` in `worksiteStore.ts`, `mineKey`); die Kennung verlässt das Gerät nicht, der Server legt nur den Prüfwert ab. „Neu anfangen“ wechselt sie, sonst käme alles je Gegrabene noch einmal in den neuen Beutel. Ein Konto verfällt 90 Tage nach dem letzten Stich und lässt sich mit `POST /abbauberge/<Kennung>` (`{ action: 'forget', key }`) jederzeit löschen; das tun „Neu anfangen“ und das Entfernen des Passes vom Gerät (beim nächsten Start). Ohne Netz bleibt der Wunsch auf dem Gerät vorgemerkt und wird beim nächsten Start nachgeholt (`apps/web/src/lib/minePurge.ts`).
- Auf dem Weg ist immer nur ein Stich, er nennt den freien Platz im Beutel. Als Tat (Klang, Quests) zählt erst die Gutschrift. Nur das Fenster, das den Werkort sichert, verbindet sich.
- Der Beutel liegt auf dem Gerät und ist damit nicht fälschungssicher. Der Server schützt den Berg, nicht den Beutel.

## Ablauf am Server

`GET /abbauberge/<Kennung>` öffnet einen WebSocket. Stiche werden alle 250 ms gesammelt gerechnet und einmal geschrieben. Gemessen am lokalen Server mit sechs grabenden Geräten: Antwort nach rund 250 ms. Beim Ankommen schickt der Server den ganzen Berg: unberührt 51 bis 141 KB, halb umgegraben 97 bis 261 KB. Eine Runde rechnet dann 10 bis 20 ms. Auf dem echten Server ist das nicht gemessen.

## Stand und Offenes

- [x] Freigabe durch Cornelius (28.12.2026, [Beschreibung](../datenschutz-aufbau-gruppen.md#gemeinsame-abbauberge)), Text in `LegalTexts.tsx`
- [x] Graben am Berg, Bäume und Felsen verschwinden, wo der Boden weg ist
- [x] Berge auf der Karte und als Ziele der Schnellreise (`BERGORTE` in `geo/reiseziele.ts`, Ankunft außerhalb der Gebiete)
- [x] Zwei Geräte mit Abbrüchen und doppelten Stichen am lokalen Server (`apps/web/test/bergAmServer.test.ts`, läuft in der CI)
- [x] Mit dem festen Stand dort graben, Weg im Menü; mit dem Pass verschwinden auch seine Konten
- [ ] Bildrate am Berg auf einem schwachen Gerät messen
- [x] Lage und Namen bestätigt (Cornelius, 28.12.2026)
