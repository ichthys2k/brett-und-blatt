# Sammelfieber – Spielplan (`#1690`, Vorhaben `#1611`)

Stand: 17.12.2026 (umgesetzt in `packages/worlds/sammelfieber/`, `draft: true`: nicht in der Bibliothek, bis Cornelius die Welt freigibt). Direkt aufrufbar unter `#/welt/sammelfieber` bzw. `#/welt/sammelfieber/<code>`.

Vierte Welt neben Gipfelhüpfer, Brezelbach 3D und Klötzchenland. Sie soll zeigen, dass die Welten-Engine (`docs/spiele/welten-engine.md`) mehr als die drei Pilotgenres trägt: ein kleines **Echtzeit-Teamspiel** ohne eigene Physik-Engine, nur aus Bausteinen von `welt3d`.

## 1. Spielablauf

- **Drei Minuten** (`ROUND_DURATION_MS`), 1–8 Spielende, alle im selben Team.
- Auf der quadratischen Wiesen-Insel (Kantenlänge 34) liegen 24 Sammelstücke: Brezeln (Wert 1) und goldene Brezeln (jede sechste, Wert 3). Jede Figur trägt höchstens **vier** Stücke (`CARRY_CAP`).
- Wer in den Kreis um den **Korb** in der Mitte läuft, liefert alles Getragene ab; die Punkte gehen in den **gemeinsamen Vorrat**.
- Eingesammelte Stücke wachsen nach 14 s am selben Platz nach (`ITEM_RESPAWN_MS`).
- Nach Ablauf der Zeit gibt es 1, 2 oder 3 Sterne für 30, 60 bzw. 90 Punkte (`STAR_THRESHOLDS`). Kinderregeln: kein Verlust, keine Gegner, kein Wettbewerb gegeneinander.
- Mit der Leertaste bzw. dem Sprungknopf hüpft die Figur (rein kosmetisch, Höhe etwa 1,1); E bzw. der Aktionsknopf winkt.

## 2. Aufbau

| Datei | Inhalt |
|---|---|
| `src/meta.ts` | `WorldInfo` (`id: sammelfieber`, `genre: adventure`, Kameras `topdown`, `third`, `vrDiorama`, `draft: true`) |
| `src/field.ts` | Gelände rein aus dem Seed: Hindernisse (Bäume `voxelTree`, Felsen `voxelRock`), Sammelplätze, Deko, Boden aus vier `voxelPlatform`-Platten; Kollisionskreise |
| `src/world.ts` | `WorldModule`-Simulation: Bewegung, Hüpfen, Einsammeln, Abliefern, Nachwachsen, Rundenende, **Bots**, `applySammelEvent`, `buildSammelContext` |
| `src/net.ts` | Prüfung der Netz-Ereignisse und des Host-Snapshots, Plausibilitätsgrenzen, `parseWorldRoomInput` |
| `src/ui/WorldStage.tsx` | Lazy-Bühne (R3F, `WorldInputManager`, `WorldTouchControls`, `WorldCameraRig`, `AvatarRig3D`, `MeshHostTransport`) und Oberfläche (`SammelWorldView`) |
| `test/sammelfieber.test.ts` | `worldContractChecks` (1, 3 und 8 Spieler, mit und ohne Bots) plus Regel-, Bot- und Netz-Tests |

Die Weltlogik kommt ohne `three`, DOM und Rapier aus (Boden ist flach, Hindernisse sind Kreise). Sie läuft im Festzeitschritt (`advanceFixedLoop`, 60 Hz) im `useFrame` der Bühne; React sieht nur das HUD (4 Hz).

### Bots

Bots (`b0`, `b1` …) sind Teil des Spielstands und entscheiden zustandslos und deterministisch (`botDirection`): nächstes freies Sammelstück ansteuern (jedes Stück nur von einem Bot gleichzeitig), mit vollem Korb, weit entferntem Rest oder knapper Zeit zum Korb laufen, Bäumen seitlich ausweichen. Im Solo-Modus stellt das HUD 0 bis 7 Bots ein (Standard 1, damit die Zeichenaufrufe unter `PERF_BUDGET` bleiben). **Online-Bots (#1713):** Im Online-Raum simuliert nur der Host die Bots (Auswahl „Bots“ nur beim Host; Änderung = neue Runde für alle). Siehe „Bots im Online-Raum“ unten. Seit H5 (#1808) geht ein Auftrag eines Menschen vor (`SammelPlayerState.order`): „Zum Korb“ bis zum Korb, „Sammeln am Punkt“ nur im Umkreis von 6 m um den Punkt.

### Mehrspieler über WorldNet

Jede Figur wird nur auf ihrem eigenen Gerät simuliert; Posen laufen über den Kanal `pose` (20 Hz, Rückfall 10 Hz). Gemeinsam sind nur wenige Ereignisse: `pickup` (Sammelstück weg), `deliver` (Punkte in den Vorrat), `finish`, `reset` (neue Runde, nur der Host). Greifen zwei gleichzeitig nach demselben Stück, behält es die kleinere Mitglieds-Kennung, der andere verliert es aus dem Korb (`applySammelEvent`). Nachzügler holen Uhr, Vorrat und Sammelstücke per Host-Snapshot (`snapshotFromState`/`mergeSammelSnapshot`). Das Gelände ist in allen Geräten gleich, weil der Seed aus dem Raumcode kommt (`raum-<code>`).

### Bots im Online-Raum (#1713)

- Der Host führt `b0 …` im eigenen Spielstand; ihre Treffer gehen als `pickup`/`deliver` mit Bot-Kennung an alle (nur vom Host angenommen, `isAcceptableSammelEvent`).
- Ihre Posen schickt der Host als Ereignis `bots` (`[Nummer, x, z, Blick, vx, vz, Korb]` je Bot) alle 250 ms: Die Posenleitung trägt je Absender nur eine Figur, und der Raum lässt höchstens 10 Ereignisse/s durch. Gäste schreiben mit der letzten Geschwindigkeit fort (höchstens 600 ms) und ziehen die Anzeige sanft nach (`stepBotGhost`).
- **Host-Wechsel:** Der neue Host übernimmt die Bots an der zuletzt gesehenen Stelle (ohne getragene Stücke; die sind bis zum Nachwachsen weg), der abgelöste gibt sie ab. Wer als Erster Host wird, startet so viele Bots, wie seine Auswahl zeigt; nach einer Übernahme zeigt die Auswahl die weitergeführte Zahl. Kehrt ein früherer Host zurück, startet er neue Bots am Korb.
- Menschen gewinnen gegen Bots um dasselbe Stück.
- Probe: `node scripts/welt-net-probe.mjs --nur sammelfieber` (Host, Handy-Gast, Nachzügler; Bots laufen beim Gast, Vorrat steigt, Host schließt, Bots laufen weiter), ohne `--nur` mit allen Szenarien. Browser über `RAUCHTEST_CHROMIUM`.

## 3. Steuerung

| Plattform | Bewegen | Hüpfen / Aktion | Kamera | Befehlen (H5 #1808) |
|---|---|---|---|---|
| Desktop | `WASD` oder Pfeile, Umschalt = schneller | `Leertaste` Sprung, `X` Hecht, `F` Winken, `G` Reaktionen | `V`, `R` oder Rechtsklick (im Laufen) | `C` Modus; Rahmen ziehen, Klick wählt, Rechtsklick schickt zum Sammelpunkt; `Q` frei sammeln, `E` zum Korb, `H` bei mir, `T` alle, `N` in der Nähe; `1`–`4` Gruppe rufen, Umschalt + `1`–`4` merken; `M` Karte |
| Handy | linker Touch-Stick | Daumenknöpfe Sprung, Hecht, Kamera (im Befehlen ohne Kamera) | Knopf „Kamera“ | Modusknopf; Lasso zeichnen, Antippen wählt, Antippen auf Boden schickt; Befehlskarte; Gruppenknöpfe und „Merken“; Minikarte öffnet die große Karte |
| Gamepad | linker Stick | `A` Sprung, `X` Hecht, `RT` Winken, `Y` Reaktionen | `LT` bzw. `B` (im Laufen) | `LB` Modus; Steuerkreuz hoch alle, runter bei mir, rechts nächste Gruppe; `RB` in der Nähe, `Y` frei sammeln, `B` zum Korb; Select Karte |
| VR | `vrDiorama`: stabiler Tischblick auf die Insel (kein Mitfahren der Kamera) | – | – | noch kein HUD in VR |

Das HUD kommt aus `@brett-und-blatt/hud` (`src/hud.ts`, `SAMMEL_HUD`, Spezifikation `hud-inventar.md` 7.4): Statusleisten Vorrat (bis zum nächsten Stern) und Korb, Ereignisband mit fester Zeile für Zeit und Sterne, Minikarte (Brezeln, Korb, du, Helfer, Mitspieler, Sammelpunkt), im Befehlen Auswahlfeld mit vier Kontrollgruppen und Befehlskarte. Aufträge an Bots (`world.ts`: `SammelOrder`, `applyBotOrders`, `ORDER_AREA`) gehen online als Ereignis `command` an den Host, der die Bots simuliert (#1713); die Bot-Meldung trägt den Auftrag zurück. Alles bleibt gewaltfrei: Helfer sammeln und bringen, niemand kämpft.

Eintrag in `apps/web/src/lib/controllerGrades.json` (`direct`, wie die anderen Welten). `releaseDates.json` kommt erst, wenn `draft` entfällt.

## 4. Prüfung

- `corepack pnpm exec vitest run packages/worlds/sammelfieber`
- `corepack pnpm --filter @brett-und-blatt/web build`, danach `RAUCHTEST_CHROMIUM=/usr/bin/chromium node scripts/welt-rauchtest.mjs sammelfieber` (Desktop und Handy, Laufen, Hüpfen, Befehlen, Kameras, `PERF_BUDGET`).

## 5. Offen für die Freigabe

- Freigegeben am 17.12.2026 (#1722): `draft` entfernt, Zeitpunkt in `releaseDates.json`, Portal-Zeile in `apps/xr/src/world-portal.ts`, Test angepasst.
- Klänge/Musik sind bewusst nicht Teil dieser Stufe.
