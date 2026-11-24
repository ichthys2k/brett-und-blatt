# Mitmachen bei Brett & Blatt

Schön, dass du mitmachen willst! Hier steht, wie du das Projekt startest, wie es aufgebaut ist und wie du ein neues Spiel hinzufügst. Hintergründe und Entscheidungen stehen im [Konzept](docs/KONZEPT.md), die Pläne der einzelnen Spiele unter [docs/spiele](docs/spiele/README.md).

## Loslegen

Du brauchst Node.js 22 oder neuer und pnpm. pnpm bekommst du z. B. über `corepack enable` (wird mit Node.js geliefert) oder über die Paketverwaltung deines Systems.

```bash
pnpm install     # Abhängigkeiten installieren
pnpm dev         # Web-App starten: http://localhost:5173
pnpm test        # alle Tests, inklusive der Prüfungen für jedes Spiel
pnpm typecheck   # TypeScript-Typprüfung
pnpm check       # alles zusammen: Typprüfung, Tests, Build
```

## Aufbau

```
apps/web/              Web-App (React, Vite, Tailwind, PWA)
apps/server/           Spieleserver: dünner Cloudflare-Adapter (Worker + Durable Object pro Raum)
packages/engine/       Spielmodul-Schnittstelle, Zufall, Spielleitung, Uhren, allgemeine Bots, Prüfungen
packages/online/       Online-Spielleitung ohne Anbieterbindung (Raum, Nachrichtenformat, Raumcodes, OnlineSession)
packages/ui/           Baukasten für die Oberfläche (Gitterbrett, Netzbrett, Spielerleiste mit Uhr-Ring, Karten)
packages/games/<id>/   ein Ordner pro Spiel
content/               Inhaltspakete als Anki-Text (*.txt), z. B. Paare (CC BY-SA 4.0)
docs/                  Konzept und Spielpläne
```

Ein Spiel besteht aus:

| Datei | Inhalt |
|---|---|
| `src/meta.ts` | Steckbrief (Name, Emoji, Spielerzahl, Kurzanleitung „So geht's“) – für das Menü, wird sofort geladen |
| `src/rules.ts` | die Regeln als reine Funktionen |
| `src/bots.ts` | der Standard-Bot |
| `src/index.ts` | das Spielmodul (`gameModule`) – fügt alles zusammen |
| `src/ui/index.tsx` | die Oberfläche (`gameUi`) |
| `test/<id>.test.ts` | Regeltests und die allgemeinen Prüfungen |

Die Web-App findet neue Spiele automatisch. Der Ordnername muss dabei der `id` im Steckbrief entsprechen.

Für Online-Partien muss ein Spiel für mehrere Personen zusätzlich im Spieleserver eingetragen werden: in `apps/server/src/games.ts` (Liste `onlineGames`) und als Abhängigkeit in `apps/server/package.json`, danach `pnpm install`. Ein Test im Server-Paket schlägt fehl, solange das fehlt. Spiele für eine Person (wie Solitaire) laufen nur im Browser.

## Ein neues Spiel hinzufügen

```bash
pnpm neues-spiel muehle "Mühle"
pnpm install
```

Das legt eine Kopie der Vorlage Tic-Tac-Toe an. Die Kopie ist sofort spielbar und besteht alle Prüfungen, sobald sie wie oben im Spieleserver eingetragen ist. Danach ersetzt du Schritt für Schritt Regeln, Bot und Oberfläche. Die Vorlage [`packages/games/tic-tac-toe`](packages/games/tic-tac-toe) ist ausführlich kommentiert.

### Regeln für Spielmodule

- **Rein:** Regelfunktionen verändern ihre Eingaben nie und geben neue Spielstände zurück.
- **Wiederholbar:** Zufall nur über `Rng` aus dem Seed, nie `Math.random()`. Gleicher Seed und gleiche Züge müssen denselben Spielstand ergeben.
- **Reines JSON:** Spielstand, Züge und Sicht enthalten keine Klassen, Funktionen, `Map` oder `Set`.
- **Geheimnisse:** Was ein Spieler nicht sehen darf, blendet `playerView` aus. Spiele mit Geheimnissen brauchen `sampleHidden` für die Bots.
- **Unzählbare Züge:** Lässt sich ein Zug nicht sinnvoll aufzählen (z. B. eine ganze Flotte aufstellen), prüft `isLegal` ihn direkt; `legalMoves` liefert dann nur Beispiele.
- **Anleitung ist Pflicht:** `howToPlay` im Steckbrief erklärt die wichtigsten Regeln in wenigen kurzen Sätzen. Sie erscheint beim Einrichten und im Spiel hinter dem „?“-Knopf.
- **Bots sind Pflicht:** Jedes Spiel ist gegen den Computer spielbar. Der erste Bot in `bots` ist der Standard; die allgemeinen Bots (`generalBots()`) funktionieren mit jedem Spiel.
- **Prüfungen:** Jeder Spieltest führt die allgemeinen Prüfungen aus: `for (const check of gameContractChecks(gameModule)) it(check.name, check.run)` – der bloße Aufruf `gameContractChecks(gameModule)` prüft nichts. Sie spielen viele Zufalls- und Bot-Partien und prüfen dabei die Regeln oben, auch dass Sichten nichts Geheimes verraten. Vor dem Fertigmelden außerdem `corepack pnpm rauchtest` und `PRUEFSTAND=1 PRUEFSTAND_SPIELE=<id> corepack pnpm pruefstand`.
- **Menüseiten** (außerhalb eines Spiels) entstehen als Konsolen-Bildschirm aus den Bausteinen `Kns…` in `packages/ui/src/konsole/` (Schauseite `#/bausteine`), eingetragen in `apps/web/src/console/screens.tsx` und `console/consoleTabs.ts`; Rückfragen über `askConfirm` statt `window.confirm`. Regeln: [Styleguide](docs/spiele/konsole-styleguide.md).
- **Knöpfe und Fenster im Spiel** (#665): Aktionsknöpfe des Spiels tragen zusätzlich zur eigenen Klasse `bub-game-button` (Hauptaktion dazu `bub-game-primary`, heikle Aktion `bub-game-danger`, nur Zeichen `bub-game-icon`), eigene Fenster `bub-game-panel`; sie sehen dann aus wie die Bausteine der Konsole. Spielsteine, Felder und Karten bleiben ohne. Rückfragen im Spiel über `askConfirm`, Großansichten über `CardInspect`. Regeln: Styleguide, Abschnitt 15.
- **Controller:** Jede Aktion des Spiels ist mit Steuerkreuz und A erreichbar: Bedienelemente sind `<button>`, sonst `tabIndex={0}`, `role="button"`, `aria-label` und Enter/Leertaste (auch SVG-Elemente). Danach die Eignung messen und eintragen: `node scripts/controller-audit.mjs <id>` und die Zeile in `apps/web/src/lib/controllerGrades.json` ergänzen (`tests/konsole-eignung.test.ts` verlangt einen Eintrag je Spiel). Hintergrund: [Konsolen-Oberfläche](docs/spiele/konsole.md).
- **Erscheinungsdatum:** Sobald `draft: true` entfällt, das Spiel mit dem Zeitpunkt in `apps/web/src/lib/releaseDates.json` eintragen (ISO, z. B. `"2026-11-24T10:00:00Z"`); danach sortiert die Bibliothek unter „Neueste Spiele“ (`apps/web/test/releaseDates.test.ts` verlangt den Eintrag).
- **CSS:** Alle Klassen eines Spiels mit eigenem Präfix (z. B. `ff-` für Farbe & Form). Die CSS bleibt nach dem ersten Öffnen global aktiv; doppelte Klassen meldet `tests/repo.test.ts`.

### Klänge

Klänge sind freiwillig. Ein Spiel ordnet in `gameUi.sounds` seinen Ereignissen Klangnamen aus dem Katalog [`packages/ui/src/audio/catalog.json`](packages/ui/src/audio/catalog.json) zu:

```ts
sounds: {
  placed: 'stein-setzen',
  moved: (event) => (event.captured ? 'stein-schlagen' : 'stein-ziehen'),
},
```

Sieg, Niederlage und Zeit vertont die Plattform selbst. Die Klangdateien liegen nicht in diesem Repo (Lizenz von ElevenLabs, siehe Konzept); wer sie nicht hat, baut und spielt die App einfach ohne Ton. Neue Klänge trägt Cornelius im Katalog und im privaten Klang-Repo ein. Hintergrundmusik spielt die Plattform je Spielfamilie (`packages/ui/src/audio/music.json`); ein neues Spiel trägt man dort bei der passenden Playlist unter `games` ein, sonst läuft der „Spielabend“.

## Einen eigenen Client bauen

Der Spieleserver ist offen: Eigene Programme (eine VR-App, ein Kommandozeilen-Client, ein Mod) dürfen Räume anlegen und mitspielen, kostenlos und ohne Anmeldung. Der Server prüft jeden Zug und schickt jedem Platz seine Sicht und die erlaubten Züge; ein Client muss also keine Spielregeln kennen. Ablauf, Zugang (`?client=<name>` statt `Origin`) und Ratenbegrenzung stehen in [docs/protokoll.md](docs/protokoll.md), das Nachrichtenformat als JSON-Schema in [docs/protokoll.schema.json](docs/protokoll.schema.json). Wer `packages/online/src/protocol.ts` ändert, erzeugt das Schema mit `node scripts/protokoll-schema.mjs` neu.

Ein vollständiges, kleines Beispiel ist der Text-Client in [`apps/cli`](apps/cli/src) (Node, ohne Abhängigkeiten): `node apps/cli/src/main.mjs neu --spiel tic-tac-toe --bot leicht --start` legt einen Raum an und spielt über die nummerierte Zugliste. `node apps/cli/test/partie.mjs` spielt mit ihm ganze Partien gegen den lokalen Spieleserver; die CI tut das bei jedem Push.

## Konventionen

- Bezeichner im Code auf Englisch, Kommentare, Doku und Commit-Nachrichten auf Deutsch.
- Oberflächentexte stehen in `apps/web/src/i18n.ts`.
- Markennamen fremder Spiele nicht verwenden („Vier in einer Reihe“ statt des Markennamens).

## Lizenzen

Mit einem Beitrag stimmst du zu, dass Code unter der [AGPL-3.0](LICENSE) und Inhalte (Grafiken, Sounds, Kartensets, Wortlisten) unter CC BY-SA 4.0 veröffentlicht werden. Ausnahme sind die Soundeffekte aus dem privaten Klang-Repo (alle Rechte vorbehalten). Fremde Inhalte bitte nur mit verträglicher Lizenz und mit Quellenangabe.
