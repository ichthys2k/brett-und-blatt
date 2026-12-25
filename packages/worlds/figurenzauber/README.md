# Figurenzauber

Verdeckte Rollen in 3D, gewaltfrei: Verwandler verzaubern zu Holzfiguren, Wächter enttarnen sie mit der Laterne, Gäste
sammeln Siegel und öffnen das Tor. Stand: Schritt 1 von 3 (Regeln und Server). Es folgen der 3D-Client mit der grauen
Testkarte, dann die Karte „Burg Lichtenstein“ mit Touch und Controller. Noch nicht in Bibliothek oder Portalen.

## Aufbau

- `src/round.ts`: reine Rundenlogik (Zustand ist JSON), `src/map.ts`: Kartentyp, `src/testmap.ts`: Testkarte,
  `src/geometry.ts`: Sicht und Abstand in 3D, `src/types.ts`: Sichten und Aktionen.
- Server: `packages/online/src/worldRound.ts`, eingehängt in `room.ts`. Geheime Rollen bleiben im Raumzustand.

## Schnittstelle für den Client

Raum anlegen: `POST /rooms` mit `{ "isPublic": false, "figurenzauber": true }` (ohne `world` und `hub`), dann wie üblich
`hello`. `room.figurenzauber` ist gesetzt. Es gibt keine Welt-, Sprach- oder RTC-Nachrichten; alles läuft über den Server.

Vom Client:

- `{ type: 'figur', action }` mit `enter`, `quit`, `start`/`stop` (Raumleitung), `touch|card|lantern` (`target`),
  `pickup`, `seal` (`seal`), `escape`, `guess` (`targets`).
- `{ type: 'figurPose', round, p: [x, y, z], yaw, a? }`: Fußpunkt, höchstens 10 je Sekunde, `round` aus der Sicht.
  Auch im Stand etwa einmal je Sekunde senden.

Vom Server:

- `{ type: 'figur', now, view? | result? | effect? | correct? }`. `view` (`FzView`) ersetzt den ganzen Stand;
  zu Rundenbeginn (neue `view.round`) die eigene Figur nach `view.you.pos` setzen. Bei `correct` dorthin zurück.
- `{ type: 'figurPose', from, p, yaw, a? }`: nur lebende Figuren. Verwandelte stehen laut `view.players`.

Kollision, Leitern und Bewegung rechnet der Client mit `TEST_MAP` (`solids`, `ladders`, `doors`, `exit.gate`); ein Tor
oder eine Tür ist offen, wenn die Kennung in `view.doors` steht bzw. (Zeittor) `now % (open + closed) < open`, das Ausgangstor
bei `view.gateOpen`.

## Entscheidungen

- Verwandler kennen einander nicht; ihr Zauber wirkt auch auf den anderen (eine Ablehnung verriete die Rolle).
- Siegel und Tor: Gäste und Wächter, nie Verwandler.
- Raten: Nach dem Ergebnis bleiben 10 s, in denen Verwandelte tippen; dann werden die Rollen aufgedeckt.
- Während der Runde dürfen Verwandelte und Zuschauer nur `figur`, `ping`, `leave` (Leitung auch `kick`) senden.
- Testbetrieb ab zwei Mitspielenden: nur mit `FIGUR_TEST=1` in `apps/server/.dev.vars`.

## Offen

- Der Server hat keine Physik: Er prüft Tempo und Kartengrenzen, nicht ob jemand durch Wände läuft.
- Bots und Geisterfunken fehlen.
