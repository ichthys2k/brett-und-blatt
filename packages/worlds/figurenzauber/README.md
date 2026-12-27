# Figurenzauber

Verdeckte Rollen in 3D, gewaltfrei: Verwandler verzaubern zu Holzfiguren, Wächter enttarnen sie mit der Laterne, Gäste
sammeln Siegel und öffnen das Tor. Spielbar unter `#/figurenzauber` (nur per Direktlink, noch nicht in Bibliothek oder Portalen)
auf den Karten „Burg Lichtenstein“ (Standard) und „Schule“. Regeln, Karte und Offenes: `docs/spiele/figurenzauber.md`.

## Aufbau

- `src/round.ts`: reine Rundenlogik (Zustand ist JSON), `src/map.ts`: Kartentyp, `src/burg/`: Burg (`map.ts` Kästen und Auslöser,
  `decor.ts` Kenney-Teile, Export `./burg-decor`), `src/schule/` ebenso (Export `./schule-decor`), `src/testmap.ts`: graue Testkarte für Tests, `src/maps.ts`: `mapById`,
  `src/geometry.ts`: Sicht und Abstand in 3D, `src/bot.ts`: Computerspieler (nur aus der eigenen Sicht), `src/nav.ts`: deren Wegpunktnetz, `src/types.ts`: Sichten und Aktionen.
- Client: `apps/web/src/console/figurenzauber/` (Bühne, HUD als `hud.ts`, reine Hilfen in `logic.ts`); Tore fahren mit
  `physik3d/mechanism`, gedrückt aus dem Stand des Servers.
- Server: `packages/online/src/worldRound.ts`, eingehängt in `room.ts`. Geheime Rollen bleiben im Raumzustand.

## Schnittstelle für den Client

Raum anlegen: `POST /rooms` mit `{ "isPublic": false, "figurenzauber": true }` (ohne `world` und `hub`), dann wie üblich
`hello`. `room.figurenzauber` ist gesetzt. Es gibt keine Welt-, Sprach- oder RTC-Nachrichten; alles läuft über den Server.

Vom Client:

- `{ type: 'figur', action }` mit `enter`, `quit`, `start`/`stop` (Raumleitung), `touch|card|lantern` (`target`),
  `pickup`, `seal` (`seal`), `escape`, `guess` (`targets`), `addBot` (`level`) und `removeBot` (`bot`) (Raumleitung, zwischen den
  Runden), `power`, `sneak` (Verwandler), `map` (`map`, Raumleitung, zwischen den Runden), `say` (`say`: Nummer aus `FZ_SAYINGS`, feste Sätze und Gesten) und `quiet` (`on`, Raumleitung). Computerspieler stehen in `view.bots`, ihre Posen kommen als `figurPose` ohne `a`.
- `{ type: 'figurPose', round, p: [x, y, z], yaw, a? }`: Fußpunkt, höchstens 10 je Sekunde, `round` aus der Sicht.
  Auch im Stand etwa einmal je Sekunde senden.

Vom Server:

- `{ type: 'figur', now, view? | result? | effect? | cue? | said? | correct? }`. `said` (`from`, `say`): Satz oder Geste einer Figur in 16 m
  Umkreis mit freier Sicht (in einer Runde nur unter Lebenden). `cue` (`FzCue`): etwas nur Gehörtes (`spell`,
  `lantern`, `noise` mit Art `noise`) mit gerundetem Ort `at`, ohne wer. `view` (`FzView`) ersetzt den ganzen Stand;
  zu Rundenbeginn (neue `view.round`) die eigene Figur nach `view.you.pos` setzen. Bei `correct` dorthin zurück.
- `{ type: 'figurPose', from, p, yaw, a? }`: nur lebende Figuren. Verwandelte stehen laut `view.players`.

Kollision, Leitern und Bewegung rechnet der Client mit `mapById(view.map)` (`solids`, `barriers`, `ladders`, `doors`,
`exit.gate`, `winches`); ein Tor
oder eine Tür ist offen, wenn die Kennung in `view.doors` steht bzw. (Zeittor) `now % (open + closed) < open`, das Ausgangstor
bei `view.gateOpen` (Burg: nach allen Siegeln und solange beide Winden besetzt sind, `view.winches`).

## Entscheidungen

- Zwei Verwandler kennen einander (`view.you.allies`) und können sich nicht gegenseitig verzaubern (`target`).
- Siegel und Tor: Gäste und Wächter, nie Verwandler.
- Raten: Nach dem Ergebnis bleiben 10 s, in denen Verwandelte tippen; dann werden die Rollen aufgedeckt.
- Während der Runde dürfen Verwandelte und Zuschauer nur `figur`, `ping`, `leave` (Leitung auch `kick`) senden.
- Testbetrieb ab zwei Mitspielenden: nur mit `FIGUR_TEST=1` in `apps/server/.dev.vars`.

## Offen

- Der Server hat keine Physik: Er prüft Tempo und Kartengrenzen, nicht ob jemand durch Wände läuft.
- Geisterfunken, VR, Klänge und feste Sätze/Gesten fehlen.
- Controller nur über die Belegungsprüfung, noch nicht mit Gerät ausprobiert.
