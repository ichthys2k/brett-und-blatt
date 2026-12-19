# Brett & Blatt – Hinweise für KI-Agenten

Diese Datei ist für Agenten außer Claude Code gedacht (Google Antigravity/Gemini, Codex, Cursor u. a.). **Die ausführliche Übergabe steht in [`CLAUDE.md`](CLAUDE.md) – lies sie vor jeder Aufgabe ganz.** Sie gilt für alle Agenten gleich, auch wenn sie nach Claude benannt ist. Hier stehen nur die Kernregeln und Wegweiser; bei Widersprüchen gilt `CLAUDE.md`. Neue Regeln und Technik-Erkenntnisse gehören nach `CLAUDE.md`, **neuer Stand gehört in die Chronik [`docs/CHRONIK.md`](docs/CHRONIK.md)** (nicht hierher), damit es je Sache nur eine Quelle gibt.

Freie Spielesammlung im Browser (Karten- und Brettspiele für Handy und Desktop): allein gegen Bots, zu mehreren an einem Gerät, online. Live unter https://spiele.lipponer.de, Spieleserver auf Cloudflare unter https://brett-und-blatt.lipponer.workers.dev. Lizenz AGPL-3.0, Inhalte CC BY-SA 4.0.

## Kernregeln

- **Questsystem (#1648):** Quests lesen nur Ereignisse, nie den Spielzustand; Zähler wachsen nur; keine Serien, kein Verfall, keine Strafen und kein Zufall bei Belohnungen (`packages/quests`, Plan `docs/spiele/quests.md`).
- **HUD und Inventar der Welten (#1802):** Eine Welt beschreibt ihr HUD als `HudSpec` in `src/hud.ts` und führt `hudContractChecks` aus; Behälter ändert nur `applyIntent` (`@brett-und-blatt/hud/light`), nichts geht verloren, keine Kaufmechanik; das Inventar reist als Pass-Block `inventar`; Leiste, Fenster, Meldungen und Fadenkreuz kommen aus den React-Bausteinen von `@brett-und-blatt/hud`, nicht aus eigenen Klassen der Welt (`docs/spiele/hud-inventar.md`). Seit H2 (#1805) kommen auch Touch-Zonen (`HudRoot.onPlaced`), Daumenknöpfe (`TouchCluster`), Reaktionen (`RadialMenu`, `WorldInfo.hud`) und Controller-Tasten (`useHudPad`) aus dem HUD; die Layout-Einstellung liegt je Gerät (`brett-und-blatt:hud-layout`), „Zeiger ein/aus“ der Konsole auf R3. Seit H3 (#1806) kommen VR-Tafeln, Handfächer und Zielrahmen aus `@brett-und-blatt/hud/xr` (kein kopffestes Element, HUD je Auge höchstens 8 Zeichenaufrufe und 2 000 Dreiecke); Messung `node scripts/welt-vr-messung.mjs` nach `corepack pnpm build`. Seit H4 (#1807) kommen Herstellen (`RecipeBook`, Warteschlange `runCraftQueue`) und Befehle (`CommandCard`, `HudSpec.commandCards`) aus dem HUD; gemeinsame Behälter (`authority: 'host'`) ändert nur die Raumleitung über `hostReceive`, Gäste schicken Umschläge, die `validateIntentFromPeer` prüft (nie `consume`/`grant` vom Gast). Seit H5 (#1808) kommen Auswahl, Kontrollgruppen, Rahmen und Lasso (`HudSpec.selection`, `SelectionPanel`, `SelectionLayer`) und die Minikarte (`Minimap`) aus dem HUD; Texte bleiben gewaltfrei (`hudContractChecks` prüft das), Vorlagen je Genre in `packages/hud/test/profile.ts`. Seit G1 (#1966) haben Welten keine eigene Kopfzeile mehr: Menü und Zurück über `WorldMenu` oben links (`HudSpec.menu` mit `back` und `layout`, HUD 11), Party und Mitspieler im `PeopleBand` oben rechts; Seit G3 (#1968) gibt es keine Ranglisten unter Kindern mehr: `RunTrack` (Laufleiste) und `ResultCard` (Ergebniskarte, Teamsumme) zeigen nur eigene Zeit, Sterne und Bestzeit (je Gerät unter `brett-und-blatt:bestzeiten`), Entwicklerwerte nur mit `?technik=1`; seit G4 (#1969) `InfoCard` (Infokarte mit Sperrgründen in Worten), Zustandsbalken in Stufen am Werkzeug (`Hotbar.held`), Minikarte und Ortsanzeige auch in Brezelbach 3D und Klötzchenland, Reaktionen dort nur über das Radialmenü; seit G5 (#1970) `QuestChip` (aktive Quest in der Zielzone, Auswahl in der Web-App, `apps/web/src/lib/questChip.ts`) und `CollectionBook` (Sammelbuch aus dem Weltmenü, Merkliste je Gerät unter `brett-und-blatt:sammelbuch`); Zonen je Genre in `docs/spiele/hud-genres.md`.
- **Sprache:** Cornelius schreibt Deutsch – antworte Deutsch. Bezeichner im Code englisch; Kommentare, Doku, Commit-Nachrichten und UI-Texte deutsch.
- **Rückfragen an Cornelius** (seit 22.11.2026): Offene Fragen, die Cornelius beantworten soll, immer im Chat als anklickbare Auswahl stellen (Werkzeug für Rückfragen mit Antwortmöglichkeiten), auf Deutsch – nicht als bloßen Fließtext am Ende einer Antwort.
- **Erst Vorschlag, dann Änderung:** Bei allem, was über eine kleine, klar beauftragte Änderung hinausgeht, zuerst den Plan bzw. Vorschlag zeigen und auf Zustimmung warten.
- **Eigener Zweig – selbstständig; `main` – nur auf „deploy“:** Arbeite immer auf einem eigenen Zweig. Den eigenen Arbeitszweig committest und lädst du ohne einzelne Anweisung hoch und öffnest einen PR mit `Refs #…` (nicht `Fixes #…`, damit das Issue erst nach Cornelius' Prüfung geschlossen wird). Kein Force-Push, keine fremden Zweige verändern. **Mergen oder pushen nach `main` nur auf Cornelius' ausdrückliches Wort „deploy“.**
- **Jeder Push auf `main` veröffentlicht sofort:** Die CI (`.github/workflows/ci.yml`) prüft nur, was die Änderung betreffen kann (`scripts/ci-umfang.mjs`; im PR schon grüne Stände auf `main` gar nicht mehr), veröffentlicht dann den Spieleserver auf Cloudflare und danach die Web-App über GitHub Pages.
- **Vor dem Hochladen:** `corepack pnpm check` (Typprüfung, alle Tests, Build) muss grün sein, und die Änderung im Browser ansehen (`corepack pnpm --filter @brett-und-blatt/web dev`, http://localhost:5173).
- **Offenes Protokoll (#334):** Nach jeder Änderung an `packages/online/src/protocol.ts` das Schema mit `node scripts/protokoll-schema.mjs` neu erzeugen (sonst scheitert `tests/protokoll-schema.test.ts`); Ablauf für fremde Clients in `docs/protokoll.md`.
- **Ein Spiel gilt erst als fertig,** wenn seine Tests die Vertragsprüfungen wirklich ausführen (`for (const check of gameContractChecks(gameModule)) it(check.name, check.run)`), `corepack pnpm rauchtest` (Browser) und `PRUEFSTAND=1 PRUEFSTAND_SPIELE=<id> corepack pnpm pruefstand` grün sind und man es selbst im Browser gegen den Bot gespielt hat. Unfertige Spiele bekommen `draft: true` im Steckbrief und bleiben so von Startseite und Server fern; fertige, aber nicht angebotene Spiele `unlisted: true` (nur Direktlink, #759). CSS-Klassen immer mit eigenem Spielpräfix.
- **Commit-Adresse:** `855814+ichthys2k@users.noreply.github.com` (vorher mit `git config user.email` prüfen). In der Cloud setzt die Umgebung „Default“ `GIT_AUTHOR_*`/`GIT_COMMITTER_*` (Name `Cornelius Lipponer`); in anderen Umgebungen vor dem ersten Commit `git config user.name`/`user.email` setzen; die CI lässt Commits mit anderer Autor- oder Committer-Adresse scheitern (`scripts/commit-adresse-pruefen.sh`).
- **GitHub ist die einzige gemeinsame Quelle:** Repo-Ordner nicht per Synology Drive o. Ä. synchronisieren; jeder Arbeitsgang beginnt mit `git pull` und endet mit Commit und Push des Arbeitszweigs (nach `main` nur auf „deploy“). Aufgaben und Ideen liegen als GitHub Issues; neue Ideen stehen auf `status: Idee`, nur Cornelius setzt sie auf `status: Ready`. Zu Beginn jeder Sitzung die Issues mit `status: Ready` und `status: Review` abrufen (`gh issue list --label "status: Ready"`) und kurz nennen. Agenten bearbeiten nur Ready-Issues und reservieren sie vorab durch Kommentar mit Konto und Zweig (🔒); keine Assignees oder Labels für die Reservierung verwenden.
- **Freigabepflichtige Schulfunktionen (#1359):** Was für Schulen eine Datenschutz-Freigabe braucht (Daten je Kind, KI über den Plattform-Schlüssel, Fotos, Schulzuordnung …), kommt hinter einen Schalter aus `packages/online/src/features.ts`: Server prüft mit `featureOn`, Oberfläche mit `useFeature`. In Produktion ist `FREIGABEN` in `apps/server/wrangler.jsonc` nur auf freigegebene Schalter gesetzt (derzeit `briefkasten-pass`, von Cornelius am 14.12.2026 freigegeben, #1715, `stillarbeit-mikrofon`, freigegeben am 19.12.2026, #1771, `welten-speichern`, freigegeben am 19.12.2026, #1850, und `stillarbeit-klassentiere`, freigegeben am 19.12.2026, #1771); alles Übrige ist aus; einschalten nur dort und nur auf Cornelius' Wort (`docs/betreiber.md`).
- **Soziale Funktionen (Lobby, Dorf, Taverne; #1865):** Fremde sehen die selbst gewählten Namen (Fantasienamen seit 19.12.2026 gestrichen) und nur feste Bausteine (Schnellsätze, Emotes, Gesten), nie Freitext oder Sprache; Sprache und Freitext nur in geschlossenen Kreisen hinter `FREIGABEN`. Neue Kommunikation zuerst durch die Prüfliste in `docs/jugendschutz.md`.
- **Keine Geheimnisse ins Repo** (`.env`, Tokens, Zugangsdaten). Nichts außerhalb dieses Repos anfassen, was nicht zur Aufgabe gehört.
- **Klänge:** Die MP3s liegen im **privaten** Repo `ichthys2k/brett-und-blatt-klaenge` (ElevenLabs-Lizenz) und dürfen nie ins öffentliche Repo kopiert werden. Nur die CI holt sie per Secret. Lokal läuft alles auch ohne – fehlende Klänge sind dann nur ein Hinweis. Neue Klänge nur nach Auswahl durch Cornelius – Werkzeuge im Klang-Repo (`tools/erzeugen.mjs`, `stimme.mjs`, `hoerprobe.mjs`, `uebernehmen.mjs`), Stand in `docs/spiele/klaenge-alle-spiele.md`. Dateinamen dort mit Unterstrichen, Katalognamen mit Bindestrichen, Sprachausrufe `ruf-…`; in Worktrees `KLAENGE_DIR=$HOME/code/brett-und-blatt-klaenge` setzen.
- **Abhängigkeiten:** pnpm 12 nur über corepack (`corepack pnpm …`, `pnpm` ist nicht im PATH). pnpm hat eine Wartefrist für neue Paketversionen – **keine `minimumReleaseAgeExclude`-Ausnahmen**, sondern ältere Versionen wählen. Neue Fremdbibliotheken in `THIRD_PARTY.md` eintragen.
- **Originale der gemalten Bilder nur im privaten Repo:** Jedes generierte Bild wird in **maximaler Original-Auflösung** archiviert, ausschließlich im privaten Repo `ichthys2k/brett-und-blatt-grafik` (`../brett-und-blatt-grafik/originale/<Zielordner>/<name>.png`); ins öffentliche Repo kommt nur die WebP-Fassung, nie ein Ordner `original/` oder ein PNG über 1 MB. `scripts/grafik/uebernehmen.mjs` legt das Original ab und bricht ohne das private Repo ab. Bilder erzeugen nach [`.agent/workflows/grafik-erzeugen.md`](.agent/workflows/grafik-erzeugen.md) (mit Gemini nur das Flash-Modell, je Motiv eine Variante; **lokal am Desktop mit ComfyUI bevorzugt die Base-Variante + Stil-LoRA `bub-stil`**, `docs/grafik/comfyui-flux2-klein-base-4b-stil-lora.json`, #1421) und der Stilbibel [`docs/grafik/STILBIBEL.md`](docs/grafik/STILBIBEL.md).

## Arbeitsablauf mit GitHub Issues

Ausführlich mit allen Befehlen: [`.agent/workflows/issue-bearbeiten.md`](.agent/workflows/issue-bearbeiten.md). Kurzfassung:

1. **Sitzungsbeginn:** `git pull`, dann `gh issue list --label "status: Ready"` und `--label "status: Review"` – Cornelius kurz nennen, was ansteht.
2. **Nur `status: Ready` bearbeiten** (setzt allein Cornelius), nach Priorität `prio: hoch` → `mittel` → `niedrig`. Vorher die Kommentare prüfen: Ein 🔒 ohne späteres 🔓 heißt „vergeben“.
3. **Reservieren:** eigener Zweig `<agent>/<kurzname>` von `origin/main`, Kommentar `🔒 Übernehme ich: <Agent/Konto>, Zweig <zweig> — <Datum Uhrzeit UTC>`, Status auf `status: In progress`.
4. **Umsetzen** nach „Fertig, wenn“ im Issue; Tests, `corepack pnpm check`, bei Spielen Rauchtest und Prüfstand, Blick im Browser.
5. **Hochladen:** eigenen Zweig pushen, PR mit `Refs #<Nr>` (nicht `Fixes`). **Nie selbst nach `main`** – das geschieht nur auf Cornelius' Wort „deploy“.
6. **Übergabe:** im Issue zusammenfassen, wie man prüft, Status auf `status: Review`. Schließen (`status: Done`) tut Cornelius.

Neue Wünsche und Fehler als Issue mit `status: Idee`, Typ (`wunsch`/`fehler`), `bereich: …` und ggf. `spiel: <Name>` anlegen; Größeres als Eltern-Issue `vorhaben` mit Unter-Issues je Schritt.

## Wichtige Befehle

```sh
corepack pnpm install
corepack pnpm check                                   # Typprüfung + Tests + Build
corepack pnpm exec vitest run packages/games/<id>     # Tests eines Spiels
corepack pnpm neues-spiel <id> "<Name>"               # neues Spiel aus der Vorlage
corepack pnpm --filter @brett-und-blatt/web dev       # Web-App, http://localhost:5173
corepack pnpm --filter @brett-und-blatt/server dev    # Spieleserver, http://127.0.0.1:8787
corepack pnpm --filter @brett-und-blatt/xr dev        # VR-App (#339), http://localhost:5175/?server=http://127.0.0.1:8787
node scripts/xr/modell-uebernehmen.mjs <glb> --name … --lizenz CC0-1.0 …   # VR-Modelle: Fremdmodelle nur CC0, eigene auch CC BY-SA 4.0 (#907, #1457)
node scripts/3d/uebernehmen.mjs --satz … --name … --variante … --titel …   # 3D-Spielfiguren: CC BY-SA 4.0 (eigene) / CC0 (fremde), Originale ins private Repo (#1457)
node apps/server/scripts/smoke.mjs                    # Rauchtest gegen den lokalen Server
node apps/cli/test/partie.mjs                         # Text-Client spielt gegen den lokalen Server (#336)
eval "$(apps/snes/werkzeuge/werkzeugkette.sh)" && make -C apps/snes   # SNES-ROM (#516), prüfen: corepack pnpm exec vitest run apps/snes
corepack pnpm rauchtest                               # nach dem Build: jedes Spiel im Browser starten
PRUEFSTAND=1 corepack pnpm pruefstand                 # gründlicher Prüfstand (PRUEFSTAND_SPIELE=<id> für einzelne)
node scripts/bildschirmfotos.mjs                     # Bildschirmfotos und Micro-Trailer der Spiele nach dist/ (#717, #720, läuft in der CI vor dem Deploy)
node scripts/platz-messen.mjs                         # misst Spielfeld- und Porträtgrößen in fünf Bildschirmgrößen (#483)
node scripts/controller-audit.mjs [ids]               # Controller-Eignung je Spiel messen (#608)
node scripts/controller-probe.mjs && node scripts/konsole-probe.mjs   # Controller- und Konsolen-Probe (laufen in der CI)
node scripts/konsole-gesamtprobe.mjs   # alle Reiter in vier Größen, Controller und Finger (CI)
node scripts/konsole-gesamtprobe.mjs --partie [ids]   # jede Partie ebenso (#677; CI mit --stichprobe)
```

Karten, Plättchen oder Porträts groß zeigen nur über den Baustein `CardInspect` (`packages/ui`, #418; Einzelheiten in `CLAUDE.md` unter „Technik in Kürze“), keine eigenen Zoom-Fenster.

Lernstoff-Texte in Spielen immer mit `math(text)` bzw. `<MathText />` aus `packages/ui` ausgeben, damit LaTeX-Formeln (`\(\frac{3}{4}\)`) gesetzt werden; in `aria-label`, SVG- und Canvas-Text `mathToPlain(text)` aus der Engine (#1181).

Lernstoff wird nach Fach, Klasse und Thema geordnet (#1186): Schlagwörter `fach::`, `klasse::`, `niveau::g|m|e` oder Stapelnamen wie `Mathe 6::01 Brüche`; Logik in `packages/ui/src/packs/learnTopics.ts`.

Die Konsolen-Oberfläche (#607, `apps/web/src/console/`) ist seit dem Vorhaben #664 die einzige Darstellung; „Klassisch“ ist entfernt. Logik gehört in gemeinsame Module unter `lib/`, nicht in Bildschirme; Plan und Styleguide unter `docs/spiele/konsole*.md`. Menüseiten der Konsole bestehen nur aus den Bausteinen in `packages/ui/src/konsole/` (Schauseite `#/bausteine`, Vorhaben #635); fehlt einer, wird er dort ergänzt. Jede Menü-Route braucht einen Konsolen-Bildschirm (`tests/konsole-routen.test.ts`); Rückfragen über `askConfirm`/`askAlert`/`askText` statt `window.confirm`; Meldungen im Stapel `console/Notices.tsx`. Aktionsknöpfe eines Spiels tragen `bub-game-button` (`-primary`, `-danger`, `-icon`), eigene Fenster `bub-game-panel` (Styleguide Abschnitt 15). Ein neues Spiel muss mit Steuerkreuz und A spielbar sein und bekommt seine Zeile in `apps/web/src/lib/controllerGrades.json` (`node scripts/controller-audit.mjs <id>`). Sobald ein Spiel nicht mehr `draft` ist, gehört es mit Zeitpunkt in `apps/web/src/lib/releaseDates.json` (Reiter „Neueste Spiele“).

Neue Spielordner findet ein laufender Dev-Server erst nach einem Neustart. Mehrspieler-Spiele (ab 2 Plätzen) zusätzlich in `apps/server/src/games.ts` und `apps/server/package.json` eintragen.

## Wo was steht

- [`CLAUDE.md`](CLAUDE.md) – Übergabe: Regeln, Werkzeuge, Technik, Rechnerwechsel.
- [`docs/CHRONIK.md`](docs/CHRONIK.md) – Chronik: was wann umgesetzt wurde, mit Dateipfaden (früher „Stand“, „Nächste Schritte“ und „Rückblick“ in `CLAUDE.md`). Neuer Stand gehört hierher.
- [`PLANUNG.md`](PLANUNG.md) – Wegweiser: fertige Filter-Links (Ansichten), Projekt-Board, Archiv #72; die Aufgabenliste selbst sind [GitHub Issues](https://github.com/ichthys2k/brett-und-blatt/issues).
- [`docs/spiele/offene-plaene.md`](docs/spiele/offene-plaene.md) – Übergabe: offene Pläne mit nächstem Auftrag (zuerst Marktplatz-Probe nur mit Bots, Paket C wartet auf Ja), Fehler, Konzepte.
- [`docs/KONZEPT.md`](docs/KONZEPT.md) – Entscheidungen, Spielmodul-Schnittstelle, Muster, Fahrplan.
- [`docs/spiele/`](docs/spiele/README.md) – ein Plan pro Spiel (Regeln, Optionen, Bot, Oberfläche, Umsetzungsstand), Übersicht im README.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) – wie ein neues Spiel angelegt wird.
- [`docs/grafik/STILBIBEL.md`](docs/grafik/STILBIBEL.md) – Stil, Verbote und Regeln für gemalte Bilder; Ablauf zum Erzeugen in [`.agent/workflows/grafik-erzeugen.md`](.agent/workflows/grafik-erzeugen.md), Bestand in [`docs/grafik/BESTAND.md`](docs/grafik/BESTAND.md).
- Code: `apps/web` (React-App), `apps/xr` (VR-App, `docs/vr.md`), `apps/cli` (Text-Client), `apps/erweiterung` (Browser-Erweiterung Brezelbach, `apps/erweiterung/README.md`), `apps/plasma` (KDE-Plasma-Widget Brezelbach, `apps/plasma/README.md`), `apps/snes` (SNES-ROM, `docs/spiele/snes.md`), `apps/server` (Cloudflare-Worker), `packages/engine`, `packages/online`, `packages/rtc` (WebRTC: VR-Treffpunkt, Sprachchat), `packages/ui`, `packages/games/<id>` (Ordnername = Spiel-`id`), `content/` (Inhalte als Anki-Text `*.txt`, Leser in `packages/engine/src/anki/contentPacks.ts`, #792; Mathe-Vorlagen unter `content/mathe/` mit Beispielen über `MATHE_SCHREIBEN=1 … tests/mathe-inhalte.test.ts`, #1126; neue Mathe-Pakete je Thema unter `content/mathe/<stufe>/<nn>-<thema>/` nach `docs/spiele/mathe-lehrplan-bw.md`, geprüft von `tests/mathe-pakete.test.ts`, #1189). Bilder in Aufgabenvorlagen nur über das Feld „Bild“ mit dem Katalog in `packages/engine/src/math/figures.ts` (#1190).

## Zum Abschluss einer Aufgabe

Wenn sich am Stand etwas ändert, die Chronik `docs/CHRONIK.md` (neuer Stand gehört in die Chronik, nicht nach `CLAUDE.md`) und den Plan des Spiels in `docs/spiele/` nachtragen – mit auf dem Arbeitszweig, damit es im PR sichtbar ist.
