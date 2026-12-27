# Online-Protokoll für eigene Clients

Stand 13.11.2026 · Protokollversion **2** · [Issue #334](https://github.com/ichthys2k/brett-und-blatt/issues/334)

Der Spieleserver von Brett & Blatt ist offen: Neben der Web-App dürfen auch eigene Programme Räume anlegen und mitspielen, etwa eine Quest-App, ein Kommandozeilen-Client oder ein Mod. Das ist kostenlos, braucht keine Anmeldung und geschieht ohne Gewähr.

**Das Wichtigste vorweg:** Ein Client muss **keine Spielregeln kennen**. Der Server leitet jede Partie selbst. Er schickt jedem Platz seine eigene Sicht (`view`) und die Liste der Züge, die dieser Platz gerade machen darf (`legalMoves`). Ein Client zeigt die Sicht an, wählt einen Zug aus der Liste und schickt ihn unverändert zurück. Bots laufen auf dem Server, verdeckte Karten bleiben dort.

- **Nachrichtenformat als JSON-Schema:** [`protokoll.schema.json`](protokoll.schema.json). Es ist aus [`packages/online/src/protocol.ts`](../packages/online/src/protocol.ts) erzeugt und maßgeblich; diese Seite erklärt den Ablauf.
- **Server:** `https://brett-und-blatt.lipponer.workers.dev`. Lokal startet ihn `corepack pnpm --filter @brett-und-blatt/server dev` (http://127.0.0.1:8787).
- **Beispiel:** der Text-Client [`apps/cli`](../apps/cli/src), siehe [unten](#vorlage-der-text-client). Auch [`apps/server/scripts/smoke.mjs`](../apps/server/scripts/smoke.mjs) spielt als fremder Client eine Partie gegen einen Bot.

## Zugang

| Wer | Wie | Bemerkung |
| --- | --- | --- |
| Webseite | Der Browser schickt `Origin`. | Nur eingetragene Seiten (`ALLOWED_ORIGINS`). Eine weitere Webseite bitte als Issue anfragen. |
| Programm ohne Webseite | **kein** `Origin`, dafür `?client=<name>` an jeder Adresse | `<name>`: 3 bis 40 Zeichen aus `a–z`, `0–9` und `-`, nicht mit `-` am Anfang oder Ende, z. B. `mein-quest-client`. |

- Die Kennung ist **öffentlich und kein Geheimnis**. Sie dient nur der Ratenbegrenzung. Bitte einen Namen wählen, der den eigenen Client erkennbar macht.
- Ein vorhandener, nicht eingetragener `Origin` wird immer abgelehnt, auch mit Kennung.
- **Ratenbegrenzung** je Verbindung: für Programme höchstens 40 Nachrichten am Stück, danach 8 je Sekunde; für Webseiten (seit 18.12.2026) 120 am Stück, danach 30 je Sekunde. Darüber verwirft der Server Nachrichten und meldet höchstens einmal je Sekunde `{ "type": "error", "code": "tooFast" }`.
- **Bremse je Anschluss** (seit #321, für alle Clients): Raumcodes, die es nicht gibt (Abfrage oder WebSocket), höchstens 15 je Minute, 120 je Stunde und 300 je Tag; neue Räume höchstens 40 je Minute und 240 je Stunde. Gezählt wird je IPv4-Adresse bzw. je IPv6-/56-Netz (bis Dezember 2026: /64). Darüber antwortet der Server mit `429` und `Retry-After` (Sekunden) – dann auch für Codes, die es gibt. Ein Client sollte so lange warten und die Antwort nicht als „Raum gibt es nicht“ deuten.
- **Regeln wie in der Web-App:** kein freier Text. Gesellschaft gibt es nur über die festen Listen `REACTIONS` (Emoji) und `PHRASES` (Schnellnachrichten). Namen werden gekürzt und geprüft (höchstens 16 Zeichen), Avatare müssen aus `AVATARS` stammen, sonst gilt der erste. Nachrichten haben höchstens 16 000 Zeichen.

## Ablauf

### 1. Raum anlegen oder Code bekommen

```http
POST /rooms?client=mein-client
Content-Type: application/json

{ "isPublic": false }
```

Für Echtzeit-Welten (Vorhaben #1640) kann ein privater Raum mit `{ "isPublic": false, "world": true }` als Welt-Raum angelegt werden; er fasst bis zu 64 statt 40 Mitglieder (`MAX_WORLD_MEMBERS`). Ohne das Feld bleibt alles wie bisher.

Antwort `201` mit `{ "code": "🐻🦊🌈🚀" }`, bei privaten Räumen dazu `invite`, der Einladungsschlüssel (siehe „Anklopfen“). Ein Raumcode besteht aus vier Emoji (`ROOM_EMOJIS` in `packages/online/src/codes.ts`) und muss in Adressen URL-kodiert werden.

- `GET /rooms/<Code>?client=…` ohne WebSocket antwortet mit `{ "exists": true | false }`; bei einem Tisch, der für eine Klasse geöffnet wurde, dazu `gameId`, sobald ein Spiel gewählt ist.
- `GET /rooms/open?client=…` liefert die öffentlichen offenen Räume (`OpenRoomListing[]`).
- `GET /brett?client=…` ohne WebSocket liefert die Zahl der Zettel am Schwarzen Brett (`{ "count": 3 }`, seit #1027). Das Brett selbst (WebSocket) bleibt der Web-App vorbehalten.
- `PUT /sicherung/<Kennung>?client=…` schreibt einen im Gerät verschlüsselten Pass-Block (`{ "data": …, "rev": … }`, Antwort `200` mit neuem `rev` oder `409` mit dem Stand des Servers; seit #1028 für das Plasma-Widget). Lesen per `GET` bleibt der Web-App vorbehalten; Programme lesen über einen Konflikt (Stand, den es nie gibt).

### 2. Verbinden und anmelden

WebSocket auf `wss://…/rooms/<Code>?client=mein-client`. Die erste Nachricht ist immer `hello`:

```json
{ "type": "hello", "protocol": 2, "token": "zufällige-kennung-mindestens-16-zeichen", "name": "Ada", "avatar": "🦊" }
```

- `avatar` muss mitkommen. Ein Bild außerhalb der Liste `AVATARS` (`packages/online/src/avatars.ts`) ersetzt der Server durch das erste.
- `frame` (optional, auch in `setName`) ist die Kennung des Avatar-Rahmens (#572): Kleinbuchstaben, Ziffern und Bindestrich, 1 bis 20 Zeichen (`^[a-z0-9-]{1,20}$`). Ungültige oder zu lange Werte verwirft der Server stillschweigend (die Nachricht bleibt gültig); er prüft nur die Form, nicht ob der Rahmen verdient ist. Er steht danach in `MemberInfo.frame` und `PublicSeat.frame`; fehlt er, zeigt ein Client den Avatar ohne Rahmen. Stufe und Titel werden nie übertragen.
- `figure` (optional, auch in `setName`) ist die Spielfigur des Passes (#1587) als kurze Beschreibung, höchstens 400 Zeichen, z. B. `haut:2;haare:zoepfe.2;…;raum:1` (Aufbau in `packages/engine/src/player-figure.ts`). Der Server nimmt sie nur in Normalform und nur mit `raum:1` (im Raum zeigen) oder `bild:figur` (die Person hat die Figur als Profilbild gewählt; Clients zeigen sie dann statt des Tiers) an, sonst verwirft er sie stillschweigend; sie steht danach in `MemberInfo.figure`. Clients zeichnen daraus selbst, als 2D-Bild oder 3D-Klötzchen-Figur.
- `token` ist die **geheime Kennung dieses Geräts** (16 bis 100 Zeichen, zufällig erzeugen und sicher aufbewahren). Wer mit demselben Token wiederkommt, bekommt seinen Platz zurück (Wiedereinstieg). Das Token nie anzeigen oder weitergeben.
- Antwort: `{ "type": "welcome", "protocol": 2, "you": "m1", "serverNow": … }`, danach sofort eine `room`-Nachricht. Das erste Mitglied leitet den Raum (`hostId`).
- Ein Tisch-Bildschirm ohne Platz meldet sich stattdessen mit `{ "type": "display", "protocol": 2 }` an und bekommt nur die Zuschauersicht. In einem privaten Raum braucht er den Einladungsschlüssel (`invite`) oder das `token` eines Mitglieds; sonst klopft er an und sieht bis zur Antwort der Raumleitung nichts.
  Mit `token` eines Mitglieds (`{ "type": "display", "protocol": 2, "token": "…" }`, Beamer-Fenster der Raumleitung, #1399) meldet `welcome` zusätzlich `leader`; solange dieses Mitglied die Raumleitung ist, darf der Bildschirm in der Lobby `placeMember`, `unseat`, `setTeam`, `shuffleTeams`, `setSeat`, `setSeatCount`, `fillSeats`, `countdown` und `start` senden. Er bleibt Nicht-Mitglied und sieht in der Partie nur die Zuschauersicht. `countdown` setzt `RoomMessage.startsAt` (Serverzeit des geplanten Starts). Höchstens drei Bildschirme je Raum; ist das voll, verdrängt ein Bildschirm mit Mitglieds-`token` den ältesten ohne. Wird das Mitglied entfernt, schließt der Server auch seine Bildschirme, und mit seinem `token` kommt keiner mehr herein (`kicked`).

### 3. Lobby

Der Server schickt nach jeder Änderung die ganze `room`-Nachricht: Phase, Mitglieder und `lobby` mit Spiel, Optionen, Zeit und Plätzen. Wichtige Nachrichten des Clients:

| Nachricht | Wer | Wirkung |
| --- | --- | --- |
| `{ "type": "setGame", "gameId": "tic-tac-toe" }` | Raumleitung | Spiel wählen; die ids stehen in `packages/games/*/src/meta.ts`. Ein Spiel mit Freitext (`freeText` im Steckbrief) stellt den Tisch auf privat; meldet der Raum `noOwnTexts: "always"`, lehnt er es ab |
| `{ "type": "setCustomCardCatalog", "catalog": { "checksum": "…", "combatCards": {}, "courtCards": {}, "quartettCards": {} } }` | Raumleitung | Eigenes Kartenset für Drachenspiel, Narrenhof oder Quartett (#270), `null` nimmt es zurück. Der Server übernimmt nur Werte und Darstellung in festen Grenzen (`sanitizeCustomCardCatalog`), nie Effekte. Nur an privaten Tischen, sonst Fehler `notAllowed` |
| `{ "type": "setSeat", "index": 1, "seat": { "bot": "easy" } }` | Raumleitung | Platz mit einem Bot (`easy`, `medium`, `hard`) oder `"open"` besetzen; optional `"botId"` für einen wählbaren Bot des Spiels (z. B. `"mst-wolf"` im Poker, `"stockfish"` im Schach). Unbekannte Kennungen werden zum Standard-Bot; der Platz erscheint dann in `lobby.seats` und `game.seats` mit `botId` und dem Namen des Bots |
| `{ "type": "takeSeat", "index": 0 }` / `{ "type": "leaveSeat" }` | alle | sich setzen oder aufstehen; `takeSeat` auf den Platz, auf dem man schon sitzt, ist kein Fehler |
| `{ "type": "setOption", "id": "…", "value": "…" }`, `setTime`, `setSeatCount` | Raumleitung | Einstellungen. Eigene Texte, eigener Lernstoff (`lern`, `pack`) und getippte Antworten gehen nur an privaten Tischen, sonst Fehler `notAllowed`. Mitgelieferter Lernstoff geht überall: als Wert der Lernstoff-Option (`lern`, `stoff`, `fragen`) ein Verweis `{"thema":"<key aus inhalte/themen.json>","k":"<Lernart>","b":2}` (`b`: 1 = Zeichnungen, 2 = auch Bilddateien, sonst weglassen; `m`: 1 = Emoji). Der Server lädt den Stoff und antwortet mit `room`, sonst mit `error`; bis dahin lehnt er `start` ab |
| `{ "type": "setRounds", "rounds": 3 }` | Raumleitung | Rundenserie mit 1, 3 oder 5 Runden (#2358, `lobby.rounds`); wirkt nur bei Spielen, die das anbieten. `start` mit `rotate: true` (bzw. „Nochmal“ in der Abstimmung) beginnt nach einer beendeten Runde die nächste, die Plätze rücken um eins weiter; `toLobby` beendet die Serie |
| `{ "type": "start" }` | Raumleitung | Partie beginnen |

**Wer beitritt, sitzt sofort.** In der Lobby gewöhnlicher Spielräume (auch Tischrunden der Stadt und der Klassenstadt sowie Räume, die eine Party startet) setzt der Server ein neues Mitglied auf den ersten freien Menschenplatz; wählt die Raumleitung das Spiel erst später (`setGame`), setzt er alle verbundenen Mitglieder ohne Platz in Beitrittsreihenfolge, auch die Raumleitung. Die Platzzahl wächst dabei nicht. Ein Client braucht also kein `takeSeat` mehr, darf es aber weiter senden; er prüft am besten in `room.lobby.seats`, ob er schon sitzt. Nicht von selbst gesetzt wird: beim Wiederkommen; wer aufgestanden ist (`leaveSeat`) oder von der Raumleitung vom Platz genommen oder ersetzt wurde, bis er wieder sitzt; in Turnier- und Serienpartien (feste Plätze), Welten (auch die Klassenstadt), 3D-Runden, Taverne, Dorf, laufenden Partien und als Tisch-Bildschirm. Leitungsplatz-Spiele setzen Neue wie bisher selbst.

Die übrigen Nachrichten (Teams, Rechte, Rauswurf, Anfragen ums Mitspielen) stehen im Schema unter `ClientMessage`.

### 4. Partie

In der Partie schickt der Server nach jeder Änderung eine `game`-Nachricht (`GameMessage`). Die wichtigsten Felder:

| Feld | Bedeutung |
| --- | --- |
| `version` | zählt jede Änderung; ein Zug nennt die Version, die der Client zuletzt gesehen hat |
| `yourSeat` | eigener Platz (0, 1, …) oder `null` als Zuschauer |
| `view` | die eigene Sicht, je Spiel verschieden (siehe unten) |
| `legalMoves` | die Züge, die der eigene Platz **jetzt** machen darf; leer, wenn er nichts tun darf. Bei Eins! kann hier ein `jumpIn` stehen, obwohl der Platz nicht in `current` steht (Dazwischenlegen) |
| `moveLabels` | kurze deutsche Texte zu `legalMoves` in derselben Reihenfolge, etwa „Kreuz auf Mitte“; nur bei Spielen mit Zugtexten und nur, wenn es Züge gibt |
| `figureTexts` | Beschreibung je Zeichnung der Sicht (`figur:…` → Text), für Clients, die nicht zeichnen; nur wenn die Sicht Zeichnungen enthält (#2216) |
| `systemDue` | bis wann die Spielleitung wartet (Serverzeit, wie `serverNow`), etwa die Planungszeit der Tafelrunde; nur bei Spielen, die diese Frist nicht geheim halten |
| `current` | wer gerade am Zug ist |
| `paused` | `true`, solange die Raumleitung angehalten hat; `legalMoves` ist dann leer (#2346) |
| `lead` | nur an die Raumleitung eines privaten Raums: was sie gerade darf (siehe „Leitung“) |
| `review` | nach dem Ende bei Fragespielen: die zusammengefasste Nachlese, ohne Plätze und Namen (siehe „Leitung“) |
| `tally` | nur in einer Rundenserie: `{ rounds, round, wins, done, champions }`; `wins` (Rundensiege) und `champions` (Gesamtsieger, erst bei `done`) nach den Plätzen in `seats` (#2358) |
| `clocks`, `serverNow` | Uhrenstände; der Client zählt zur Anzeige selbst weiter, der Server entscheidet |
| `events` | was seit der letzten Nachricht passiert ist, schon für diesen Platz gefiltert (für Klänge und Animationen) |
| `result` | Ergebnis, sobald die Partie zu Ende ist |
| `replay` | nach dem Ende Seed und Zugliste zum Nachspielen (nicht bei geheimen Optionen wie eigenem Lernstoff) |

Ein Zug:

```json
{ "type": "move", "version": 7, "move": { "type": "place", "cell": 4 } }
```

`move` ist **ein Eintrag aus `legalMoves`, unverändert** und als JSON höchstens 2 000 Zeichen lang (sonst `badMessage`). Ist die Version veraltet, antwortet der Server mit `error`/`staleMove`, bei einem unerlaubten Zug mit `illegalMove`. Danach auf die nächste `game`-Nachricht warten. Weitere Nachrichten: `resign` (aufgeben), `takeBack` und `answerTakeBack` (Zurücknehmen mit Zustimmung, nur bei offenen Spielen), `react` und `say` (Emoji und Schnellnachrichten; `react` darf ein optionales `clip` tragen, die Kennung einer Figuren-Reaktion wie `winken` – nur Kleinbuchstaben, Ziffern und `-`, höchstens 24 Zeichen, sonst wird es verworfen; der Server reicht es im `signal` mit weiter, das Emoji bleibt Pflicht), `encounter` (Begegnung zweier Figuren mit Zustimmung, siehe unten), `toLobby` (Raumleitung) und `ping` (der Server antwortet mit `pong` und seiner Uhrzeit).

**Getippte Antworten (#2216):** Steht in `legalMoves` ein Zug `{"type":"typed"|"quizTyped","text":"?"}`, schickt der Client ihn mit der eigenen Antwort als `text` (höchstens 40 Zeichen, `?` gibt auf). Bei „Mit Fragen“ (`quiz-…`) darf auch außer der Reihe geantwortet werden: Die offene Frage steht in `view.quiz.current[yourSeat]`, der Zug ist `{"type":"quizAnswer","option":0}` bzw. `quizTyped`.

**Zugtexte:** Bei Tic-Tac-Toe, Vier in einer Reihe, Schach, Vierer-Schach, Dame, Mühle, Reversi, Gomoku, Go, Mau-Mau, Eins! und Skat steht neben `legalMoves` die Liste `moveLabels` (#335). Ein Client kann sie einfach als Auswahl zeigen, etwa „Springer g1–f3“, „Weiß setzt auf d6, Mühle, nimmt b2“ oder „Herz Bube spielen, Pik wünschen“. Die Texte sind je Liste eindeutig und entstehen nur aus der eigenen Sicht, verraten also nichts Verdecktes. Zurück an den Server geht immer der Eintrag aus `legalMoves`, nie der Text.

**Sicht und Züge je Spiel:** `view` und die Einträge von `legalMoves` sind je Spiel eigenes JSON. Wer mehr als die Zugtexte braucht, findet die Typen im Spielordner: `packages/games/<id>/src/rules.ts`, zum Beispiel bei Tic-Tac-Toe:

```ts
interface TicTacToeMove { type: 'place'; cell: number } // Felder 0–8 zeilenweise
```

Ein Client kann aber jedes Spiel auch ohne dieses Wissen spielen, indem er die Einträge von `legalMoves` (oder ihre `moveLabels`) als Liste zur Wahl stellt.

### Zeiger am Spieltisch (optional)

Wer in der laufenden Partie sitzt, darf melden, worauf er gerade zeigt oder was er greift: `{ "type": "tableFocus", "zone": "brett", "at": 12 }`; `{ "type": "tableFocus", "zone": null, "at": null }` räumt den Zeiger weg. `zone` passt auf `^[a-z0-9-]{1,32}$`, `at` ist eine ganze Zahl von 0 bis 999 oder `null`; für die eigene verdeckte Hand (`"zone": "hand"`) setzt der Server `at` immer auf `null`. Alle anderen (auch Zuschauende und Tisch-Bildschirme) bekommen `{ "type": "tableFocus", "seat": 0, "zone": "brett", "at": 12 }`. In öffentlichen Räumen reicht der Server keine Zeiger weiter. Nichts wird gespeichert, höchstens 8 je Sekunde und Person, darüber sowie von Nicht-Sitzenden wird still verworfen. Ein Zeiger gilt beim Empfänger etwa 3 s. Die Nachricht darf übergangen werden.

Zonen und Stellen sind die der Tischbeschreibung der Web-App (`packages/games/<id>/src/tisch.ts`), in einer für alle Plätze gleichen Zählung (`shared` dort, Umrechnung `packages/engine/src/table/focus.ts`). Kartenwerte gehen nie mit.

### VR-Treffpunkt (optional, #351)

Brillen können sich gegenseitig als Figur sehen. Kopf und Hände laufen **direkt zwischen den Geräten** über einen WebRTC-Datenkanal; der Raum vermittelt nur.

| Nachricht | Richtung | Bedeutung |
| --- | --- | --- |
| `{ "type": "xr", "on": true }` | Client → Server | Diese Verbindung ist eine Brille. In `room.members` steht danach `"xr": true`. |
| `{ "type": "encounter", "op": "ask" \| "yes" \| "no", "peer": "<Mitglied>", "kind": "<Art>" }` | Client → Server | Begegnung (#1585): `ask` fragt `peer` (Arten `high_five`, `verbeugen`; Kennung nur `a-z0-9_-`, höchstens 24 Zeichen); `yes`/`no` antwortet auf die Anfrage von `peer` (nur der Empfänger darf, höchstens eine offene Anfrage je Absender und je Empfänger, Frist 10 s, ein Absender höchstens alle 5 s). Ungültiges oder Unpassendes wird mit `notAllowed` abgewiesen; Stummgeschaltete und ausgeblendete Personen (Taverne) bekommen nichts, ohne dass der Absender einen Unterschied merkt. |
| `{ "type": "encounter", "event": "request" \| "start" \| "declined" \| "expired", "from"?, "with"?, "kind", "atMs"? }` | Server → Client | `request` nur an den Empfänger (`from` = Absender); `start` an beide (`from`, `with`, `atMs` = Serverzeit), beide Figuren spielen den Partner-Clip; `declined` nur an den Absender, ohne zu nennen, wer; `expired` an den Absender nach Fristablauf. Zustand nur im Arbeitsspeicher des Raums. Ältere Clients dürfen die Nachricht übergehen. |
| `{ "type": "rtc", "to": "<Mitglied>", "signal": … }` | Client → Server → Client | Vermittlung zwischen zwei Brillen: `signal` ist `{ "kind": "offer" \| "answer", "sdp": … }`, `{ "kind": "ice", "candidate": …, "sdpMid": …, "sdpMLineIndex": … }` oder `{ "kind": "bye" }`. Beim Empfänger kommt `{ "type": "rtc", "from": …, "signal": … }` an. |
| `{ "type": "pose", "head": [x, y, z, qx, qy, qz, qw] }` | Client → Server → Client | Rückfall ohne direkte Verbindung: nur der Kopf, höchstens zweimal je Sekunde weitergereicht. |

- Der Raum reicht `rtc` und `pose` nur zwischen Verbindungen mit `xr` weiter, nie an Web-Clients. Er speichert nichts davon.
- Er begrenzt auf 120 Vermittlungen je Minute und eine Pose je 500 ms.
- Die Brille mit der kleineren Mitglieds-Kennung macht das Angebot.
- Den Datenkanal nennt die VR-App `pose`, ungeordnet und ohne Wiederholung. Jedes Paket ist JSON `{ "h": [7 Zahlen], "l": … | null, "r": … | null }`.
- Koordinaten in Metern und als Quaternion, im **eigenen Tischsystem**: Der eigene Platz liegt vorn (+z), die Tischmitte bei `(0, 0.74, -0.55)`. Der Empfänger dreht um die Tischmitte auf den Platz des Absenders.
- `GET /rtc/ice` liefert die ICE-Server, gleiche Zugangsregel wie `/rooms`: immer STUN von Cloudflare, mit eingerichtetem Schlüssel zusätzlich TURN.

### Öffentliche Stadt Mutschelbach (optional, D2 #2161)

`GET /mutschelbach` (Zugang wie `/rooms`) zeigt den Füllstand der sieben öffentlichen Instanzen: `{ "instances": [{ "code": "🐶🐶🍎🍎", "number": 1, "count": 12, "capacity": 64 }, …], "capacity": 64 }`; `POST /mutschelbach` nennt die erste mit freiem Platz (legt sie bei Bedarf an): `{ "code": "…", "number": 1, "count": 13, "capacity": 64 }`, bei vollem Haus 503 `{ "error": "full" }`. Die Raumcodes sind reserviert (zwei Paare gleicher Emojis, nie vier gleiche), zufällige Raumcodes meiden sie, ebenso die der Tavernen und des früheren Dorfs. Der Raum ist ein öffentlicher Welt-Raum mit `RoomMessage.dorf: true` (Name aus der Vorzeit des Dorfs): höchstens 32 Mitglieder, keine Sprache (`voiceOff: "public"`), keine Leitungsrechte über Fremde, `reportMember` wie in der Taverne. Das frühere `GET`/`POST /dorf` gibt es nicht mehr; das Dorf hat nur noch private Räume.

### Öffentliche Taverne (optional, #916)

`POST /taverne` (Zugang wie `/rooms`) nennt die erste öffentliche Taverne mit freiem Platz: `{ "code": "🐶🐶🐶🐶", "number": 1 }`. Die Raumcodes der Tavernen sind reserviert (vier gleiche Emojis, höchstens neun Tavernen). Ohne eingerichteten TURN-Server antwortet der Server mit 503 und `{ "error": "noTurn" }`, bei vollem Haus mit `{ "error": "full" }`.

Eine Taverne ist ein öffentlicher Raum mit besonderen Regeln:

- `room.tavern` ist `true`. Clients mit VR-Treffpunkt verbinden sich dann **nur über TURN** (`iceTransportPolicy: "relay"`).
- Höchstens 16 Personen. Sprachchat gibt es nicht (`voiceOff: "public"`).
- Seit 19.12.2026 gilt der gewählte Name wie in jedem Raum (vorher vergab die Taverne Fantasienamen).
- Niemand leitet: `kick`, `renameMember`, `setNamesLocked` und `setPublic` werden mit `notAllowed` abgelehnt.
- `{ "type": "reportMember", "member": "<id>" }` meldet eine Person. Nach zwei verschiedenen Meldenden steht bei ihr `"hiddenUntil": <ms seit 1970>` in `room.members` (zehn Minuten). Bis dahin verteilt der Raum ihre Reaktionen und Schnellnachrichten nicht mehr. Clients blenden ihre Figur aus und bauen keine Verbindung zu ihr auf. Außerhalb einer Taverne wird `reportMember` abgelehnt.

### Alle an die Plätze (optional, #916)

`{ "type": "gather" }` darf nur die Raumleitung eines privaten Raums schicken (Lehrkraft in der Klassen-Taverne), höchstens einmal je 5 Sekunden. Alle bekommen `{ "type": "gather", "from": "<id>" }`. Die VR-App setzt dann alle an ihren Platz am Spieltisch zurück. Clients ohne 3D-Tisch übergehen die Nachricht. In öffentlichen Räumen und Tavernen wird sie abgelehnt.

### Einladung in die Party (optional)

`{ "type": "partyInvite", "member": "<id>", "party": "<Party-Code>" }` lädt eine Person in die eigene Party ein. Der Raum nimmt das nur in **privaten** Welt-Räumen der Stadt (`hub: "mutschelbach"`) an, nie öffentlich und nie in Klassenräumen (Klassenstadt, Tisch einer Klasse); beide müssen in der Welt sein. Wo es geht, steht `partyInvites: true` in der `room`-Nachricht. Nur die eingeladene Person bekommt `{ "type": "partyInvite", "from": "<id>", "party": "<Code>", "ttlMs": 180000 }`. Eine Antwort gibt es nicht: Ablehnen und Liegenlassen bleiben still. Grenzen je Person: 10 s Abstand, 5 Einladungen in 10 Minuten, dieselbe Person erst nach Ablauf der letzten (`tooFast`, sonst `notAllowed`). Wurde die einladende Person von der eingeladenen gemeldet oder ist sie ausgeblendet worden, entfällt die Einladung ohne Fehlermeldung. Clients dürfen die Nachricht übergehen.

### Leitung und Nachlese (optional, #2346)

In Fragespielen (Turmbau, Buzzer, Staffel, Einer gegen alle, Bibel-Quiz, Schätzen, Zeitband, „Mit Fragen“) darf die Raumleitung eines privaten Raums die laufende Partie führen:

```json
{ "type": "lead", "command": { "kind": "pause" } }
```

`kind` ist `pause`, `resume`, `more` (30 Sekunden bzw. beim Turm mehr Ticks), `skip` (Frage überspringen), `reveal` (sofort auflösen) oder `judge` mit `seat` und `ok` (getippte Antwort gelten lassen bzw. streichen). Alle anderen bekommen `error`/`notAllowed`, ebenso in öffentlichen Räumen, Tavernen und Turnierpartien. Die Raumleitung bekommt in `game.lead` `{ paused, more, skip, reveal, answers }`; `answers` nennt die schon aufgelösten getippten Antworten samt Lösung. Clients ohne diese Felder spielen unverändert weiter.

`game.review` ist nach dem Ende eine Liste `{ question, answer, image?, wrong, skipped, total }` (höchstens acht), gezählt nur über Menschen.

### Party-Name (optional, #1971)

Legt die Web-App einen privaten Raum aus einer Party heraus an, schickt sie `POST /rooms` mit `partyName` (Name der Party-Leitung; Partys haben keinen eigenen Namen). Der Raum säubert ihn wie einen Spitznamen (`cleanPersonName`: Steuerzeichen raus, höchstens 16 Zeichen, Filter für unpassende Wörter, keine langen Ziffernfolgen); bleibt nichts übrig oder ist der Raum öffentlich, wird er verworfen. `RoomMessage.partyName` trägt ihn dann an alle Clients, der Beamer zeigt „Party von …“. Ohne Party fehlt das Feld.

### „Ruhe bitte“ (Klassenstadt)

In der Klassenstadt darf nur die Klassenleitung `{ "type": "setQuiet", "on": true|false }` schicken. Solange sie an ist, verwirft der Server Schnellsätze, Emotes, Gesten, Zeichensignale und Chat der anderen; `RoomMessage.klassenstadt` trägt dann `quiet: true`. In allen anderen Räumen wird die Nachricht abgelehnt.

Das frühere Klassendorf (18.12. bis 26.12.2026) ist abgeschafft: Gespeicherte Räume davon weisen jedes `hello` mit `notAllowed` („Das Klassendorf gibt es nicht mehr.“) ab.

### Anklopfen (optional, #1120)

Ob jemand anklopfen muss, **entscheidet der Server**. In einem **privaten** Raum mit Raumleitung wartet jedes neue Gerät, das nur den Raumcode kennt: Es bekommt `{ "type": "knock", "state": "waiting" }` und sonst nichts vom Raum. Alle Mitglieder sehen es in `RoomMessage.knocks` (`id`, `name`, `avatar`, bei einem Tisch-Bildschirm `display: true`). Die Raumleitung antwortet mit `{ "type": "answerKnock", "id": "<id>", "ok": true|false }`: Mit `ok: true` geht es weiter wie nach einem gewöhnlichen `hello` (`welcome`, `room` …), mit `false` kommt `{ "type": "knock", "state": "denied" }` und der Server schließt die Verbindung. Ohne Antwort nach zwei Minuten kommt `state: "timeout"`. Höchstens fünf dürfen gleichzeitig anklopfen, darunter höchstens zwei Tisch-Bildschirme; wer abgelehnt wurde, soll nicht von selbst neu verbinden.

Ohne Anklopfen kommt herein:

- wer schon Mitglied war (gleiches `token`), und wer einen leeren Raum als Erster betritt;
- wer den **Einladungsschlüssel** mitschickt: `hello.invite` bzw. `display.invite`. Der Schlüssel (16 Zeichen `a–z0–9`) steht als `invite` in der Antwort auf `POST /rooms` und in `RoomMessage.invite`, solange Neue sonst anklopfen müssten. Links der Web-App tragen ihn als `#/raum/<Code>?einladung=<Schlüssel>`. Entfernt die Raumleitung jemanden, gilt ein neuer Schlüssel;
- wer zu dem Kreis gehört, für den der private Raum angelegt wurde: Party (`POST /rooms` mit `party`; Nachweis `hello.party: { "code": "<Party-Code>", "key": "<eigener Party-Schlüssel>" }`), Klasse (`classCode`) oder Verein (`orgCode`; beide prüft der Server am `token`), und die Gruppe eines Treffers vom Schwarzen Brett.

In öffentlichen Räumen, der Taverne, der Stadt, der Klassenstadt (nur Mitglieder der Klasse) und in Turnierpartien klopft niemand an. `"knock": true` in `hello` heißt nur „ich klopfe an, auch wenn ich eine Einladung habe“; Weglassen erspart das Anklopfen nicht.

### Sprachchat (optional, #352)

Nur in **privaten Räumen** und nur, wenn die Raumleitung ihn erlaubt hat (`room.lobby.voice`, Standard: aus). Die Stimme läuft wie der VR-Treffpunkt direkt zwischen den Geräten (WebRTC); der Raum vermittelt nur, über dieselben `rtc`-Nachrichten.

| Nachricht | Bedeutung |
| --- | --- |
| `{ "type": "voice", "on": true }` | Mitsprechen. In `room.members` steht danach `"voice": true`. Zwischen allen mit `voice` oder `xr` reicht der Raum `rtc` weiter. |
| `{ "type": "voice", "on": false }` | Aussteigen. |
| `{ "type": "setVoice", "allowed": true }` | Nur die Raumleitung, in der Klassenstadt nur die Klassenleitung: Sprachchat erlauben oder abschalten. Abschalten beendet ihn für alle und hebt alle Stummschaltungen auf. |
| `{ "type": "reportVoice", "member": "<id>" }` | Eine Person melden: Sie ist für alle stumm (`"voiceMuted": true` in `room.members`, `voice` entfällt), bis die Raumleitung (Klassenstadt: die Klassenleitung) sie freigibt. Melden kann nur, wer selbst mitspricht; das Ziel muss ebenfalls mitsprechen. Der Raum merkt sich nur, wer stumm ist. |
| `{ "type": "releaseVoice", "member": "<id>" }` | Nur die Raumleitung, in der Klassenstadt nur die Klassenleitung: Die gemeldete Person darf wieder mitsprechen. Ohne `member` (nur Klassenstadt) endet die Pause nach einer Meldung sofort. |
| `{ "type": "reportVoice" }` | Ohne `member` (ältere Clients): Der Raum beendet den Sprachchat für alle und lässt ihn bis zur nächsten Partie nicht mehr zu, in Welt-Räumen 15 Minuten lang (`room.voiceOffUntil`: Serverzeit, zu der er von selbst wieder geht). |
| `room.noOwnTexts` | Eigene Texte, getippte Antworten und eigener Lernstoff gehen hier nicht: `"public"` (öffentlicher Tisch; die Raumleitung kann ihn privat stellen) oder `"always"` (unter Fremden, etwa an Tischen der Stadt). Fehlt das Feld, gehen sie. |
| `room.officialLearn` | Optionen, deren Lernstoff der Server selbst aus mitgelieferten Paketen eingesetzt hat, z. B. `["lern"]`. Sie hindern den Tisch nicht daran, öffentlich zu sein. Fehlt ohne solchen Stoff. |
| `room.voiceOff` | `"public"` (öffentlicher Raum), `"closed"` (von der Raumleitung nicht erlaubt) oder `"reported"` (ohne Person gemeldet). Fehlt das Feld, kann man mitsprechen, außer man ist selbst `voiceMuted`. Clients sollten unbekannte Werte wie „aus“ behandeln. |

- Ein Client schickt seine Tonspur nur an andere Mitglieder mit `voice` und spielt nur deren Ton ab.
- Die Brillen der VR-App teilen sich mit dem Treffpunkt eine Verbindung je Paar: Datenkanal `pose` (ausgehandelt, Kennung 0) und Tonspur.
- Neu verhandelt wird nach „perfect negotiation“; die größere Mitglieds-Kennung ist die höfliche Seite.
- Gemeinsamer Browser-Code: `packages/rtc` (`RtcMesh`, `VoiceChat`).

### Echtzeit-Welten (optional, #1616)

Clients in einer gemeinsamen 3D-Welt (Handy, Web/Desktop oder VR) melden sich im Raum mit `{ "type": "world", "on": true }` an (`"world": true` in `room.members`). Zwischen allen `world`-Verbindungen vermittelt der Raum `rtc` (wie beim VR-Treffpunkt) für die beiden WebRTC-Kanäle `pose` (ungeordnet, Kennung 0, 15–20 Hz) und `ereignis` (verlässlich, Kennung 1). Öffentliche Räume und Tavernen erzwingen im Client `iceTransportPolicy: "relay"` (TURN-only). Für Netze ohne direkte P2P-Verbindung stellt der Raum zusätzlich gedrosselte WebSocket-Nachrichten bereit:

| Nachricht | Bedeutung |
| --- | --- |
| `{ "type": "world", "on": true \| false }` | Teilnahme an der Echtzeit-Welt im Raum an- oder abmelden. Mit `"bau": 2` sagt der Client, dass er Brennofen und Backofen kennt; war einmal ein solcher Client in der Welt, lehnt der Spieleserver ältere ab (Fehler `protocol`, bitte neu laden). Ebenso als Feld `bau` beim Sichern von Welt-Speicherplätzen: Was so gesichert wurde, können ältere weder lesen noch überschreiben (409). |
| `{ "type": "worldPose", "packet": "<json>" }` | Gedrosselter WebSocket-Rückfall für Spieler-Posen (höchstens 10 Hz / alle 100 ms, bis `WORLD_POSE_MAX = 256` Zeichen); der Server sendet `{ "type": "worldPose", "from": "<id>", "packet": "…" }` an alle anderen `world`-Verbindungen. |
| `{ "type": "worldEvent", "payload": "<json>", "to"?: "<id>" }` | Gedrosselter WebSocket-Rückfall für verlässliche Welt-Ereignisse und Schnappschüsse (höchstens 10/s, bis `WORLD_EVENT_MAX = 8000` Zeichen); der Server sendet `{ "type": "worldEvent", "from": "<id>", "payload": "…" }` an den Ziel-Peer oder alle anderen `world`-Verbindungen. Zurücksetzen (`reset`), Baurecht (`setRights`) und Sprungziele (`checkpoints`) nimmt er nur in privaten Welten und nur von der Raumleitung an, freie Zeichenketten darin bis 64 Zeichen; öffentliche Welten haben keine Leitung (Ausnahme: Sammelfieber und Gipfelhüpfer beginnen damit die nächste Runde und melden die Strecke). In Stadt und Taverne verwirft er alle Ereignisse der Leitung. |
| `{ "type": "worldMode", "want": "friedlich" \| "ueberleben" }` | Spielmodus vorschlagen (#2230), nicht in Taverne, Dorf und Tisch-Räumen und nur, wer in der Welt ist. Allein gilt er sofort, sonst beginnt eine Abstimmung (45 s, eigene Stimme = Ja). Gewechselt wird bei mehr als der Hälfte der Anwesenden; bei Gleichstand oder Ablauf bleibt der Modus, danach 30 s Pause (öffentliche Welten: 120 s, nach einem Wechsel 30 s). Eine öffentliche Welt wird friedlich, sobald niemand mehr in ihr ist. Die Leitung einer Klasse stellt mit `friedlich` jederzeit sofort zurück. |
| `{ "type": "worldModeVote", "yes": true \| false }` | Stimme zur offenen Abstimmung (änderbar, solange sie läuft). |
| `room.worldMode` `{ mode, ballot?: { want, by, yes, no, of, until } }` | Stand für alle: fehlt = friedlich. `ballot` enthält nur Zahlen, nie wer wie gestimmt hat; `until` in Serverzeit. Das Ereignis `reset` (neue Welt) stellt auf friedlich. |
| `room.worldGen` `3` | Nur bei tiefen Welten (64 Blöcke hoch, Generator-Version 3): Der Server verwirft dort `delta`, `bau` und `reset` ohne `v` ≥ 5, damit ein älterer Client nicht auf falschem Gelände baut. Die Raumleitung meldet eine mitgebrachte tiefe Welt mit `{ type: 'welt', gen: 3, seed, v: 5 }`; der Server reicht das nicht weiter. |
| Welt-Ereignis `{ "type": "mobs", "l": [[nr, art, x, y, z, gier, zustand], …], "by" }` | Lage der Klötzchen-Wesen, nur von dem Gerät, das die Welt rechnet (Raumleitung, sonst kleinste Kennung in der Welt), höchstens 32 Einträge und 6 Nachrichten je Sekunde (eigenes Kontingent), nie in Taverne, Dorf und Tisch-Räumen. |
| `{ "type": "worldItemSpawn", "items": [{ "item", "count", "pos": [x,y,z], "src": "mine"\|"find"\|"drop" }] }` | Weltgegenstände (Item-System A1, #2038): Beute melden, die der Absender gerade abgebaut oder gefunden hat (höchstens 8 je Nachricht, `item` kurze Kennung, `count` 1–99, Lage höchstens 12 Blöcke von der letzten Pose, höchstens 2 je Sekunde, Spitze 12). Erbeuter und Kreis setzt der Server. `drop` (selbst abgelegt) nur in privaten Räumen. |
| `{ "type": "worldItemPickup", "id": "<id>", "op": "<4–32 Zeichen>" }` | Einen Gegenstand aufheben (höchstens 5 Blöcke entfernt). Dieselbe `op` bucht nichts doppelt; ein neuer Versuch braucht eine neue `op`. |
| `{ "type": "worldItems", "now", "full"?, "appear"?: [Item], "gone"?: [{ id, why, by? }], "result"?: { op, ok, … } }` | Server an Welten-Teilnehmer: Anfangsstand (`full`, in Teilen zu 40), Erscheinen (gleiche `id` = Menge geändert), Verschwinden (`picked`, `expired`, `evicted`, `reset`) und nur an den Absender die Antwort `result` (`ok` mit `item`, `count`; sonst `why`: `gone`, `locked`, `notYours`, `far`, `tooFast`). Stufen: 0,5 s Sperre, Erbeuter, ab `ownerUntil` der Kreis, ab `partyUntil` in öffentlichen Welten Dritte; Verfall `expiresAt` nach 5 min. Alle Zeiten in Serverzeit. Plan: `docs/spiele/item-system.md`. |
| `{ "type": "worldChest", "op": "<4–32 Zeichen>", "action": { "act": "put"\|"take"\|"split"\|"role"\|"config"\|"ack"\|"sync", … } }` | Kreiskiste (Item-System B, #2040), nur in geschlossenen Welt-Räumen (privater Raum, Party, Klasse; nie öffentlich, nie im Dorf). `put` `{item, count}` einlegen (der Client hat die Menge schon aus dem Beutel genommen), `take` `{slot, count}` entnehmen, `split` `{slot}` gleichmäßig auf alle Anwesenden aufteilen (nur Leitung), `role` `{member, role: "put"\|"take"}` und `config` `{locked?, defaultRole?, dropbox?, takeLimitPerHour?, newcomerPutOnly?}` (nur Leitung), `ack` `{grant}` Anteil gutgeschrieben, `sync` Stand erneut. Dieselbe `op` bucht nichts doppelt. Nie Freitext. |
| `{ "type": "worldOfen", "op": "<4–32 Zeichen>", "action": { "act": "add"\|"cancel"\|"collect"\|"up"\|"down"\|"seed"\|"sync"\|"ack", … } }` | Öfen und Werkbankstufen (#1802), nur in Welt-Räumen. `add` `{pos, r, n}` Auftrag einreihen (Zutaten hat der Client schon aus dem Beutel genommen; `op` ist zugleich die Auftragskennung), `cancel` `{pos, job}`, `collect` `{pos}` Fertiges abholen, `up` `{pos, to}` und `down` `{pos}` Werkbank aus- bzw. zurückbauen, `seed` `{oefen, werkbaenke}` Stand der mitgebrachten Welt (nur Leitung, einmal), `ack` `{grant}`, `sync`. Dieselbe `op` bucht nichts doppelt. Clients senden die Nachricht erst, nachdem der Server selbst `worldOfen` geschickt hat. |
| `{ "type": "worldChest", "now", "view"?, "result"?, "grants"? }` | Server: `view` = Stand (18 Plätze, Einstellungen, Rollen, Verlauf aus festen Bausteinen, eigene Rechte `you`) an alle Anwesenden bei jeder Änderung; `result` nur an den Absender (`ok` mit `item`, `count` bei `take`; sonst `why`: `locked`, `role`, `dropbox`, `newcomer`, `limit`, `full`, `empty`, `missing`, `notHost`, `tooFew`, `tooFast`, `notThere`); `grants` = offene Anteile aus dem Aufteilen (gutschreiben, mit `ack` bestätigen). Plan: `docs/spiele/item-system.md`. |
| `{ "type": "worldOfen", "view"?, "result"?, "grants"? }` | Server: `view` = `{seeded, oefen, werkbaenke}` an alle beim Beitritt und bei jeder Änderung (Aufträge mit `left` = Restzeit in ms, keine Uhrzeiten; die Zeit misst der Server); `result` nur an den Absender (`ok`, sonst `why`: `full`, `missing`, `done`, `empty`, `notReady`, `forbidden`, `tooFast`, `seeded`); `grants` = `{op, stacks}` zum Gutschreiben, mit `ack` bestätigen. |
| `{ "type": "worldTrade", "op": "<4–32 Zeichen>", "action": { "act": "invite"\|"accept"\|"decline"\|"offer"\|"withdraw"\|"confirm"\|"cancel"\|"ack"\|"sync", … } }` | Tauschfenster unter Freunden (Item-System C, #2041), nur in geschlossenen Welt-Räumen (privater Raum, Party, Klasse; nie öffentlich, nie im Dorf) und nur mit Schalter `welten-tausch` (sonst Antwort `why: "off"`). `invite` `{to}` (Gegenüber höchstens 5 Blöcke entfernt), `accept`/`decline`, `offer`/`withdraw` `{item, count}` (Menge hat der Client vorher aus dem Beutel genommen bzw. bekommt sie als Anteil zurück; nur im Bearbeiten-Schritt), `confirm` (erst „Bereit“, nach Änderungsstopp im Prüfschritt endgültig; jede Änderung setzt beide Bestätigungen zurück), `cancel`, `ack` `{grant}` Anteil gutgeschrieben, `sync`. Dieselbe `op` bucht nichts doppelt. Nie Freitext. |
| `{ "type": "worldTrade", "now", "view"?, "result"?, "grants"? }` | Server: `view` = Stand für den Empfänger (laufender Tausch mit Stufe `invite`/`edit`/`review`, beiden Angeboten und Bestätigungen, Rest des Tageslimits `left`, Verlauf aus festen Bausteinen); `result` nur an den Absender (`ok`, bei Abschluss `done`; sonst `why`: `off`, `busy`, `far`, `self`, `notThere`, `noTrade`, `stage`, `full`, `missing`, `tooFast`, `dayLimit`, `empty`); `grants` = Anteile (Rückgabe der Ablage bei Abbruch, Weggehen, Verbindungsverlust oder Ablauf, oder das Tauschgut), gutschreiben und mit `ack` bestätigen. Weggehen über 8 Blöcke beendet den Tausch. Plan: `docs/spiele/item-system.md`. |

### 5. Fehler und Verbindungsabbruch

- `{ "type": "error", "code": …, "message": … }`. `code` ist einer von `badMessage`, `protocol`, `notAllowed`, `roomFull`, `badName`, `notReady`, `staleMove`, `illegalMove`, `tooLate` oder `tooFast`; `message` ist ein deutscher Text für Menschen.
- Bricht die Verbindung ab, bleibt der Platz frei. Nach 20 Sekunden gilt er als abwesend; bei Zeitablauf bekommt der Platz einmal je Partie 10 Sekunden Extrazeit (Ereignis `extraTime`), danach zieht ein Bot. Mit demselben `token` neu verbinden und `hello` schicken.
- Räume ohne Verbindung werden nach 24 Stunden gelöscht, Fernpartien (ab 12 Stunden Zugzeit oder Option `correspondence`) nach 3 Tagen. Ein Tisch, an den 24 Stunden lang niemand dazukommt (höchstens ein Mitglied, noch keine Partie, keine Welt), wird auch bei offener Verbindung entfernt.

Nicht Teil des offenen Protokolls, sondern nur für die eigene Web-App: das Löschen eines Passes (Turnier-Nachricht `forgetMe`, Serien-Aktion `forgetMe`, Anträge `withdraw`, Sicherungen als leerer Vermerk mit Antwort `410 deleted`), siehe [`loeschkonzept.md`](loeschkonzept.md).

## Figurenzauber (verdeckte Rollen)

Nur in privaten Räumen, angelegt mit `POST /rooms` und `{ "isPublic": false, "figurenzauber": true }` (`RoomMessage.figurenzauber`). Client: `figur` (`action`) und `figurPose` (`round`, `p`, `yaw`, `a?`); Server: `figur` (`view`, `result`, `effect`, `cue`, `said`, `correct`) und `figurPose` (`from`, …). Jedes Mitglied sieht nur die eigene Rolle; Welt-, Sprach- und RTC-Nachrichten werden dort abgelehnt. Feste Sätze und Gesten: `figur` mit `{ "act": "say", "say": <Nummer aus FZ_SAYINGS> }`; der Server schickt `said` (`from`, `say`) nur an Figuren in 16 m Umkreis mit freier Sicht, in einer Runde nur unter Lebenden, höchstens ein Satz je 1,5 s und 8 je 30 s; `{ "act": "quiet", "on": true }` (Raumleitung) schaltet sie aus. Karte wählen (Raumleitung, zwischen den Runden): `{ "act": "map", "map": "schule" }`; auf der Schule dazu `power` und `sneak`. Felder und Ablauf: `packages/worlds/figurenzauber/README.md`.

## Runde am Tisch (Mutschelbach)

- **Öffentliche Stadt:** `POST /rooms` mit `{ "table": true, "tableAt": { "stadt": 2, "ort": "tisch-brett-1" } }` legt eine Tischrunde an, die zu diesem Tisch gehört. `stadt` ist die Nummer der Instanz (1 bis 7), `ort` passt auf `^tisch-[a-z]+-\d$`. Ohne `table: true` oder mit ungültigen Werten wird `tableAt` übergangen. Der Eintrag in der offenen Liste (`/rooms/open`) trägt dann `table`.
- **Klassenstadt:** Tischrunden sind private Räume und stehen nie in der offenen Liste. Ein angemeldetes Mitglied meldet sie im Raum der Klassenstadt mit `{ "type": "tableRound", "ort": "tisch-brett-1", "code": "…", "gameId": "chess" }` und räumt den Tisch mit `"code": null` (ohne `gameId`). Alle bekommen `RoomMessage.tables` (`ort` → `{ code, gameId }`), höchstens 16 Tische. In anderen Räumen und von Tisch-Bildschirmen wird die Nachricht abgelehnt.
- **Zuschauen:** als Tisch-Bildschirm (`display`). Öffentliche Tischrunden lassen 64 zu, alle anderen Räume 3.

## Vorlage: der Text-Client

[`apps/cli`](../apps/cli/src) ist ein vollständiger Client in gut 500 Zeilen Node ohne Abhängigkeiten und ohne Code aus den Spielmodulen (#336). Er kennt keine einzige Spielregel und spielt trotzdem jedes Spiel: Er zeigt die Sicht als gekürztes JSON, die erlaubten Züge als nummerierte Liste mit den Zugtexten und schickt den gewählten Eintrag zurück.

```bash
node apps/cli/src/main.mjs neu --spiel tic-tac-toe --bot leicht --start
```

```bash
node apps/cli/src/main.mjs 🐻🦊🌈🚀 --name Ada --platz 2
```

Der erste Befehl legt einen Raum an, wählt das Spiel, besetzt die übrigen Plätze mit Bots und beginnt. Der zweite tritt einem Raum per Code bei und setzt sich auf Platz 2. `--server http://127.0.0.1:8787` wählt den lokalen Server, `hilfe` zeigt die Befehle während des Spiels, `--auto` spielt ohne Eingabe. Die Gerätekennung liegt in `~/.config/brett-und-blatt/cli.json`; wer den Client neu startet, sitzt wieder auf seinem Platz.

Aufbau, zum Übertragen in eine andere Sprache:

| Datei | Inhalt |
| --- | --- |
| [`connection.mjs`](../apps/cli/src/connection.mjs) | Raum anlegen (`POST /rooms`), WebSocket mit `?client=`, `hello`, Herzschlag mit `ping`, nach einem Abbruch mit demselben Token neu verbinden |
| [`play.mjs`](../apps/cli/src/play.mjs) | Lobby einrichten (`setGame`, `setSeat`, `takeSeat`, `start`), auf `game` reagieren, Zug aus `legalMoves` mit der zuletzt gesehenen `version` schicken |
| [`format.mjs`](../apps/cli/src/format.mjs) | Textausgabe: Raum, Sicht, Zugliste, Ergebnis |
| [`main.mjs`](../apps/cli/src/main.mjs) | Befehlszeile, Gerätekennung, Tastatur |

Der Prüfstein [`apps/cli/test/partie.mjs`](../apps/cli/test/partie.mjs) spielt mit dem Client Tic-Tac-Toe und Mau-Mau gegen Server-Bots und trennt dabei einmal die Verbindung; die CI führt ihn bei jedem Push gegen den lokalen Spieleserver aus. Der Client steht wie alles im Repo unter AGPL-3.0: Wer ihn kopiert und anpasst, gibt seinen Client unter derselben Lizenz weiter; wer nur das Protokoll nachbaut, ist frei (siehe [Lizenz](#lizenz)).

## Versionen

- `protocol` in `hello` nennt die Version des Clients. Der Server versteht alle Versionen von `MIN_PROTOCOL_VERSION` bis `PROTOCOL_VERSION`, sonst antwortet er mit `error`/`protocol`.
- **Neue Felder und neue Nachrichtentypen** erhöhen die Version nicht. Clients sollen unbekannte Felder und unbekannte `type`-Werte still übergehen.
- **Änderungen, die alte Clients brechen**, erhöhen `PROTOCOL_VERSION`. Die alte Version bleibt eine Übergangszeit lang erlaubt (Richtwert: drei Monate) und wird hier unter „Änderungen“ beschrieben.
- Das Schema `protokoll.schema.json` erzeugt `node scripts/protokoll-schema.mjs`; ein Test (`tests/protokoll-schema.test.ts`) lässt die CI scheitern, wenn es nicht mehr zum Code passt.

## Änderungen

| Datum | Version | Änderung |
| --- | --- | --- |
| 23.12.2026 | 1 | Rundenserie (#2358): Nachricht `setRounds`, Felder `LobbySettings.rounds` und `GameMessage.tally` |
| 23.12.2026 | 1 | Leitung und Nachlese (#2346): Nachricht `lead`, Felder `GameMessage.lead`, `paused`, `review` |
| 22.12.2026 | 1 | Tiefe Welten (#2230): Feld `RoomMessage.worldGen` (`3`), `RoomMessage.worldFlat` (`true`: hier steht schon etwas aus einer flachen Welt, der Raum wird nur durch Zurücksetzen tief), Welt-Ereignis `reset` mit `gen: 3`; Bau-Ereignisse brauchen dort `v` ≥ 5 |
| 22.12.2026 | 1 | Spielmodus der Welten (#2230): Nachrichten `worldMode` und `worldModeVote`, Feld `RoomMessage.worldMode`, Welt-Ereignis `mobs` |
| 23.12.2026 | 1 | Spielmodus und Klötzchen-Wesen auch in öffentlichen Welten (keine neuen Felder) |
| 13.11.2026 | 1 | Protokoll offengelegt: Zugang ohne `Origin` mit `?client=…`, Ratenbegrenzung, Fehlercode `tooFast` |
| 13.11.2026 | 1 | Neues Feld `GameMessage.moveLabels` mit Zugtexten für elf Spiele (#335) |
| 13.11.2026 | 1 | Text-Client `apps/cli` als Vorlage (#336); `avatar` in `hello` ist Pflicht (war es schon, jetzt dokumentiert) |
| 13.11.2026 | 1 | VR-Treffpunkt (#351): Nachrichten `xr`, `rtc`, `pose`, Feld `MemberInfo.xr`, Endpunkt `GET /rtc/ice` |
| 13.11.2026 | 1 | Sprachchat (#352): Nachrichten `voice`, `reportVoice`, Felder `MemberInfo.voice`, `RoomMessage.voiceOff` |
| 29.11.2026 | 2 | `GameMessage.legalMoves` kommt ab Version 2 ohne Verratenes: bei „Fix gefunden!“ steht in jedem Zug `symbol: -1`, der Client wählt selbst. Clients mit `protocol: 1` bekommen die Liste wie bisher; Version 1 gilt bis mindestens 28.2.2027 (`MIN_PROTOCOL_VERSION`). |
| 20.11.2026 | 1 | Neues optionales Feld `frame` (Avatar-Rahmen) in `hello`, `setName`, `MemberInfo`, `PublicSeat` (#572) |
| 14.12.2026 | 1 | Neues optionales Feld `figure` (Spielfigur) in `hello`, `setName`, `MemberInfo` (#1587) |
| 19.12.2026 | 1 | Party-Name am Beamer (#1971): Feld `RoomMessage.partyName`, `POST /rooms` mit `partyName` |
| 18.12.2026 | 1 | Klassendorf (D5 #1906): Nachrichten `setQuiet` und `closeVillage`, Feld `RoomMessage.klassendorf`, `POST /rooms` mit `klassendorf` |
| 18.12.2026 | 1 | `GameMessage.legalMoves` kommt auch mit `protocol: 1` ohne Verratenes (sonst ließen sich Lösungen mit einer alten Versionsnummer abholen); `replay` fehlt bei Partien mit geheimen Optionen (Lernstoff), weil es den Stoff samt Lösungen enthielte. |
| 28.11.2026 | 1 | Alle an die Plätze (#916): Nachricht `gather` (Raumleitung, private Räume) |
| 28.11.2026 | 1 | Öffentliche Taverne (#916): Endpunkt `POST /taverne`, Nachricht `reportMember`, Felder `RoomMessage.tavern`, `MemberInfo.hiddenUntil` |
| 2.12.2026 | 1 | Anklopfen (#1120): Feld `knock` in `hello`, Nachrichten `answerKnock` und `knock`, Feld `RoomMessage.knocks` |
| 20.11.2026 | 1 | Sprachchat (#352): Die Raumleitung muss ihn erlauben (`setVoice`, `LobbySettings.voice`, `voiceOff: "closed"`); `reportVoice` mit `member` schaltet eine Person stumm (`MemberInfo.voiceMuted`), `releaseVoice` gibt sie frei. **Verhalten geändert:** ohne `setVoice` ist der Sprachchat aus |
| 16.12.2026 | 2 | Echtzeit-Welten `WorldNet` (#1616): optionale Nachrichten `world`, `worldPose`, `worldEvent`, Feld `MemberInfo.world` (WebSocket-Rückfall ≤ 10 Hz neben WebRTC `RtcMesh`) |
| 25.12.2026 | 2 | Figurenzauber: optionale Nachrichten `figur` und `figurPose`, `RoomMessage.figurenzauber` (keine Versionsänderung) |
| 26.12.2026 | 2 | Figurenzauber Schule: optionale Aktionen `map`, `power`, `sneak`, neue Sichtfelder `dark`, `powerAt`, `glowing`, `you.sneakAt`, `cue` mit `noise` (keine Versionsänderung) |
| 26.12.2026 | 2 | Figurenzauber: neue Aktionen `say` und `quiet`, neues optionales Feld `said` und `view.quiet` (keine Versionsänderung) |
| 19.12.2026 | 2 | Tauschfenster (Item-System C, #2041): optionale Nachrichten `worldTrade` (Client und Server; keine Versionsänderung, ältere Clients dürfen sie übergehen)
| 19.12.2026 | 2 | Kreiskiste (Item-System B, #2040): optionale Nachrichten `worldChest` (Client und Server; keine Versionsänderung, ältere Clients dürfen sie übergehen) |
| 25.12.2026 | 2 | Öfen und Werkbankstufen (#1802): optionale Nachrichten `worldOfen` (Client und Server; keine Versionsänderung, ältere Clients dürfen sie übergehen) |
| 19.12.2026 | 2 | Weltgegenstände (Item-System A1, #2038): optionale Nachrichten `worldItemSpawn`, `worldItemPickup` und `worldItems` (neue Nachrichten, keine Versionsänderung; ältere Clients dürfen `worldItems` übergehen) |
| 22.12.2026 | 1 | Neues Feld `GameMessage.systemDue` mit der Frist der Spielleitung (Tafelrunde) |
| 22.12.2026 | 1 | Neues Feld `GameMessage.figureTexts` mit Beschreibungen der Zeichnungen (#2216) |
| 22.12.2026 | 2 | Zeiger am Spieltisch: optionale Nachricht `tableFocus` (Client und Server; keine Versionsänderung, ältere Clients dürfen sie übergehen) |
| 23.12.2026 | 2 | „Wer beitritt, sitzt sofort“: Der Server besetzt in der Lobby freie Plätze selbst; `takeSeat` auf den eigenen Platz ist kein Fehler (keine neuen Felder) |
| 24.12.2026 | 2 | Einladung in die Party: optionale Nachricht `partyInvite` (Client und Server; keine Versionsänderung, ältere Clients dürfen sie übergehen) |
| 25.12.2026 | 2 | Freitext-Spiele, getippte Antworten, eigener Lernstoff und eigene Karten nur an privaten Tischen: optionales Feld `RoomMessage.noOwnTexts`; `setPublic`, `setOption`, `setCustomCardCatalog` und `setGame` antworten sonst mit `notAllowed` |
| 25.12.2026 | 2 | Mitgelieferter Lernstoff auch an öffentlichen Tischen: `setOption` nimmt für Lernstoff einen Verweis auf ein Thema an; optionales Feld `RoomMessage.officialLearn` |
| 25.12.2026 | 2 | Der Server entscheidet über das Anklopfen (**Verhalten geändert**): In privaten Räumen klopft jedes neue Gerät ohne Nachweis an, auch Tisch-Bildschirme. Neue optionale Felder `hello.invite`, `hello.party`, `display.invite`, `RoomMessage.invite`, `knocks[].display`; `POST /rooms` nimmt `classCode` und `orgCode` an und nennt `invite` |
| 25.12.2026 | 2 | Sprachpause in Welt-Räumen (**Verhalten geändert**): `reportVoice` ohne `member` gilt dort 15 Minuten; optionales Feld `RoomMessage.voiceOffUntil`, `releaseVoice` ohne `member`; in der Klassenstadt entscheidet nur die Klassenleitung über den Sprachchat |
| 25.12.2026 | 2 | Öffentliche Welten ohne Leitung (**Verhalten geändert**): `reset`, `setRights` und `checkpoints` werden dort verworfen |
| 26.12.2026 | 1 | Klassendorf abgeschafft: `closeVillage`, `RoomMessage.klassendorf` und `POST /rooms` mit `klassendorf` entfallen; `setQuiet` gilt nur noch in der Klassenstadt |

## Lizenz

Der Server-Code steht unter AGPL-3.0. Ein eigener Client, der nur über dieses Protokoll mit dem Server spricht und keinen Code aus diesem Repo übernimmt, ist davon nicht betroffen und kann unter jeder Lizenz stehen. Wer Code aus dem Repo übernimmt, etwa `packages/online` oder die Spielmodule, muss die AGPL-3.0 einhalten.
| 5.12.2026 | 1 | Bremse je Anschluss (#321): `GET /rooms/<Code>` braucht `Origin` oder `?client=`; vertippte Raumcodes und neue Räume zählen, darüber `429` mit `Retry-After` |
| 22.12.2026 | 2 | Runde am Tisch: `POST /rooms` mit `tableAt`, Feld `table` im Eintrag der offenen Liste, Nachricht `tableRound` und Feld `RoomMessage.tables` (Klassenstadt); öffentliche Tischrunden lassen 64 statt 8 Tisch-Bildschirme zu |
