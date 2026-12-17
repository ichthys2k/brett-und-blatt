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

Bots (`b0`, `b1` …) sind Teil des Spielstands und entscheiden zustandslos und deterministisch (`botDirection`): nächstes freies Sammelstück ansteuern (jedes Stück nur von einem Bot gleichzeitig), mit vollem Korb, weit entferntem Rest oder knapper Zeit zum Korb laufen, Bäumen seitlich ausweichen. Im Solo-Modus stellt das HUD 0 bis 7 Bots ein (Standard 1, damit die Zeichenaufrufe unter `PERF_BUDGET` bleiben). **Online-Bots (#1713):** Im Online-Raum simuliert nur der Host die Bots (Auswahl „Bots“ nur beim Host; Änderung = neue Runde für alle). Siehe „Bots im Online-Raum“ unten.

### Mehrspieler über WorldNet

Jede Figur wird nur auf ihrem eigenen Gerät simuliert; Posen laufen über den Kanal `pose` (20 Hz, Rückfall 10 Hz). Gemeinsam sind nur wenige Ereignisse: `pickup` (Sammelstück weg), `deliver` (Punkte in den Vorrat), `finish`, `reset` (neue Runde, nur der Host). Greifen zwei gleichzeitig nach demselben Stück, behält es die kleinere Mitglieds-Kennung, der andere verliert es aus dem Korb (`applySammelEvent`). Nachzügler holen Uhr, Vorrat und Sammelstücke per Host-Snapshot (`snapshotFromState`/`mergeSammelSnapshot`). Das Gelände ist in allen Geräten gleich, weil der Seed aus dem Raumcode kommt (`raum-<code>`).

### Bots im Online-Raum (#1713)

- Der Host führt `b0 …` im eigenen Spielstand; ihre Treffer gehen als `pickup`/`deliver` mit Bot-Kennung an alle (nur vom Host angenommen, `isAcceptableSammelEvent`).
- Ihre Posen schickt der Host als Ereignis `bots` (`[Nummer, x, z, Blick, vx, vz, Korb]` je Bot) alle 250 ms: Die Posenleitung trägt je Absender nur eine Figur, und der Raum lässt höchstens 10 Ereignisse/s durch. Gäste schreiben mit der letzten Geschwindigkeit fort (höchstens 600 ms) und ziehen die Anzeige sanft nach (`stepBotGhost`).
- **Host-Wechsel:** Der neue Host übernimmt die Bots an der zuletzt gesehenen Stelle (ohne getragene Stücke; die sind bis zum Nachwachsen weg), der abgelöste gibt sie ab. Wer als Erster Host wird, startet so viele Bots, wie seine Auswahl zeigt; nach einer Übernahme zeigt die Auswahl die weitergeführte Zahl. Kehrt ein früherer Host zurück, startet er neue Bots am Korb.
- Menschen gewinnen gegen Bots um dasselbe Stück.
- Probe: `node scripts/welt-net-probe.mjs --nur sammelfieber` (Host, Handy-Gast, Nachzügler; Bots laufen beim Gast, Vorrat steigt, Host schließt, Bots laufen weiter), ohne `--nur` mit allen Szenarien. Browser über `RAUCHTEST_CHROMIUM`.

## 3. Steuerung

| Plattform | Bewegen | Hüpfen / Aktion | Kamera |
|---|---|---|---|
| Desktop | `WASD` oder Pfeile, Umschalt = schneller | `Leertaste` / `E` (Winken) | `1`/`2`/`3` oder `V`, rechte Maustaste dreht in der 3D-Verfolgersicht |
| Handy | linker Touch-Stick | Knöpfe Sprung, Winken, Kamera (je mindestens 56 px) | Knopf „Kamera“ |
| Gamepad | linker Stick | `A` Sprung, `X` Winken, `B` Kamera | – |
| VR | `vrDiorama`: stabiler Tischblick auf die Insel (kein Mitfahren der Kamera) | – | – |

Eintrag in `apps/web/src/lib/controllerGrades.json` (`direct`, wie die anderen Welten). `releaseDates.json` kommt erst, wenn `draft` entfällt.

## 4. Prüfung

- `corepack pnpm exec vitest run packages/worlds/sammelfieber`
- `corepack pnpm --filter @brett-und-blatt/web build`, danach `RAUCHTEST_CHROMIUM=/usr/bin/chromium node scripts/welt-rauchtest.mjs sammelfieber` (Desktop und Handy, Laufen, Hüpfen, Kameras, `PERF_BUDGET`).

## 5. Offen für die Freigabe

- Cornelius gibt frei: `draft` in `src/meta.ts` entfernen, Zeitpunkt in `apps/web/src/lib/releaseDates.json`, Test `apps/web/test/welten-route.test.ts` (Liste der freigegebenen Welten) anpassen, Zeile in `apps/xr/src/world-portal.ts` ergänzen.
- Klänge/Musik sind bewusst nicht Teil dieser Stufe.
