# Sammelfieber – Spielplan (`#1690`, Vorhaben `#1611`)

Stand: 24.12.2026, Stufe „lebendige Insel“ (Erstfassung 17.12.2026, freigegeben mit #1722). Direkt aufrufbar unter `#/welt/sammelfieber` bzw. `#/welt/sammelfieber/<code>`; `?spielart=teams` oder `?spielart=miteinander` wählt die Spielart vor.

Ein kleines **Echtzeit-Teamspiel**, strikt gewaltfrei. Die Figuren laufen ohne Physik-Engine auf echtem Höhengelände; nur die Riesen-Teigkugel nutzt die rollende Kugel aus `@brett-und-blatt/physik3d/roll`.

## 1. Spielablauf

- **Drei Minuten** (`ROUND_DURATION_MS`), 1–8 Spielende. Vor dem Start wählt man auf der Startkarte (später im Weltmenü, Abschnitt „Spiel“) Spielart und Insel. Allein beginnt die Runde mit dem ersten Schritt, online drückt die Tischleitung „Los!“.
- **Spielarten:** „Miteinander“ (ein Korb in der Mitte, gemeinsamer Vorrat, Sterne) und „Zwei Teams“ (Kirsche mit rundem, Blaubeere mit eckigem Platz, je ein Karren; Farbe ist nie das einzige Merkmal). Teams werden gleichmäßig aufgeteilt, Bots füllen auf, jede Person darf die Seite wechseln.
- **Inseln** (`src/islands.ts`): Bachtal (Bach mit Strömung und zwei Brücken), Felsenhöhe (hohe Hügel, Türme, Schiebetore), Winterinsel (viel Eis). Jede Insel ist eine halbe Anlage, die um 180° gedreht gespiegelt wird (fair für zwei Teams); der Seed dreht und spiegelt das Ganze.
- **Sammeln:** 40 feste Mutscheln, goldene zählen 3. Stücke im Umkreis von 1,7 m fliegen zu; höchstens vier trägt man, sichtbar auf dem Rücken. Volle Hände geben 2 Punkte dazu, Lieferungen innerhalb von 22 s je einen mehr (höchstens 3). Stücke wachsen nach 14 s nach.
- **Riesen-Teigkugeln** (zwei): dagegenlaufen und in den Korb rollen. Allein 2,4 m/s, zu zweit 4,2 m/s. Unberührt rollen sie nach 16 s heim.
- **Ereignisse:** Mutschelregen bei 0:45 und 2:02 (je 12 Stücke), wandernder Korb von 1:18 bis 1:54 (nur „Miteinander“), goldener Endspurt in den letzten 30 s (alles doppelt).
- **Sterne** (nur „Miteinander“): 60, 120, 200 Punkte für eine Person (`STAR_THRESHOLDS`), mit mehr Menschen mehr (`starThresholds`). Bots zählen dafür höchstens so viel wie die Menschen. In „Zwei Teams“ steht am Ende nur die Teamsumme; eine Rangliste einzelner Kinder gibt es nicht.
- **Bestwert** je Gerät unter `sammelfieber-2` (nur „Miteinander“). Der alte Schlüssel `sammelfieber-runde` bleibt unverändert liegen, weil die Punkte nicht vergleichbar sind.

## 2. Aufbau

| Datei | Inhalt |
|---|---|
| `src/meta.ts` | `WorldInfo` (`id: sammelfieber`, `genre: adventure`, Kameras `topdown`, `third`, `vrDiorama`, freigegeben) |
| `src/islands.ts` | Die drei Inseln als Daten |
| `src/field.ts` | Feld aus Seed und Insel: Höhen (`terrainHeight`, `groundHeightAt`), Wasser, Brücken, Hindernisse, Sammelplätze, Anlagen; Kollisionskreise |
| `src/ball.ts` | Riesen-Teigkugel auf `physik3d/roll` |
| `src/world.ts` | `WorldModule`-Simulation: Bewegung, Hüpfen, Einsammeln, Abliefern, Nachwachsen, Rundenende, **Bots**, `applySammelEvent`, `buildSammelContext` |
| `src/net.ts` | Prüfung der Netz-Ereignisse und des Host-Snapshots, Plausibilitätsgrenzen, `parseWorldRoomInput` |
| `src/ui/boden.ts` | Stoffe für Boden und Wasser: Bodenkarte aus Abständen (Weg, Ufer, Schatten) und nahtlose Kachel (Halme, Kiesel, Körner), beides auf dem Gerät gerechnet |
| `src/ui/Landschaft.tsx` | Gelände, Grasbüschel, Wasser und Kenney-Landschaft (`packages/kenney3d`, nur Umgebung) |
| `src/ui/Sammelsachen.tsx` | Mutscheln, Körbe, Kugeln, Ringe, Regen, Pfeil und die Effekte aus `welt3d/effekte` (`Erlebnis`) |
| `src/ui/WorldStage.tsx` | Lazy-Bühne (R3F, `WorldInputManager`, `WorldTouchControls`, `WorldCameraRig`, `AvatarRig3D`, `MeshHostTransport`) und Oberfläche (`SammelWorldView`) |
| `test/inseln.test.ts` | Inseln, Ereignisse, Teams, Teigkugel, neue Netz-Ereignisse |
| `test/sammelfieber.test.ts` | `worldContractChecks` (1, 3 und 8 Spieler, mit und ohne Bots) plus Regel-, Bot- und Netz-Tests |

Die Weltlogik kommt ohne `three`, DOM und Rapier aus (Boden ist ein Höhenfeld, Hindernisse sind Kreise). Sie läuft im Festzeitschritt (`advanceFixedLoop`, 60 Hz) im `useFrame` der Bühne; React sieht nur das HUD (4 Hz).

### Bots

Bots (`b0`, `b1` …) sind Teil des Spielstands und entscheiden zustandslos und deterministisch (`botDirection`): nächstes freies Sammelstück ansteuern (jedes Stück nur von einem Bot gleichzeitig), mit vollem Korb, weit entferntem Rest oder knapper Zeit zum Korb laufen, Bäumen seitlich ausweichen. Im Solo-Modus stellt das HUD 0 bis 7 Bots ein (Standard 1, damit die Zeichenaufrufe unter `PERF_BUDGET` bleiben). **Online-Bots (#1713):** Im Online-Raum simuliert nur der Host die Bots (Auswahl „Bots“ nur beim Host; Änderung = neue Runde für alle). Siehe „Bots im Online-Raum“ unten. Seit H5 (#1808) geht ein Auftrag eines Menschen vor (`SammelPlayerState.order`): „Zum Korb“ bis zum Korb, „Sammeln am Punkt“ nur im Umkreis von 6 m um den Punkt.

### Mehrspieler über WorldNet

Jede Figur wird nur auf ihrem eigenen Gerät simuliert; Posen laufen über den Kanal `pose` (20 Hz, Rückfall 10 Hz). Gemeinsam sind nur wenige Ereignisse: `pickup` (Sammelstück weg), `deliver` (Punkte in den Vorrat), `finish`, `reset` (neue Runde, nur der Host), dazu seit 24.12.2026 `setup` (Spielart, Insel, Teams), `start` und `goal` (Kugel im Korb), alle nur vom Host, und `seite` (jede Person nur für sich). Die Teigkugeln rechnet der Host; sie reisen mit der Bot-Meldung `bots`, Gäste rechnen dazwischen selbst weiter. Greifen zwei gleichzeitig nach demselben Stück, behält es die kleinere Mitglieds-Kennung, der andere verliert es aus dem Korb (`applySammelEvent`). Nachzügler holen Uhr, Vorrat und Sammelstücke per Host-Snapshot (`snapshotFromState`/`mergeSammelSnapshot`). Das Gelände ist in allen Geräten gleich, weil der Seed aus dem Raumcode kommt (`raum-<code>`).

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

## 5. Offen

- Eigene Klänge und Musik: erst nach Auswahl durch Cornelius; bis dahin nur vorhandene Klänge (die Tonhöhe steigt beim Sammeln).
- VR: weiterhin nur der Tischblick `vrDiorama`, ohne HUD.
- Feinabstimmung der Sternschwellen und der Bot-Stärke nach echten Runden mit Kindern.
