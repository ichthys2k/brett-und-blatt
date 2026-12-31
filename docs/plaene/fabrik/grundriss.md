# Plan: Überall bauen (Grundriss der Fabrik)

Stand 31.12.2026. Nur Plan, noch nichts gebaut. Geschrieben so, dass man ihn ohne Vorwissen abarbeiten kann. Zuerst lesen: `CLAUDE.md`, die [README dieser Pläne](README.md), in [`fabrik.md`](../../spiele/fabrik.md) die Abschnitte „Fabrik in der offenen Welt“ und „Eigene Bauplätze überall“, dazu [`stadtwelt.md`](../../spiele/stadtwelt.md).

## Genehmigt am 31.12.2026

Der Auftraggeber hat diesen Plan zum Bauen freigegeben. Wo weiter unten etwas anderes oder noch „offen“ steht, gilt dieser Abschnitt.

- Plätze entstehen unsichtbar beim ersten Bauteil.
- Öffentliche Stadt: höchstens 6 Plätze je Person (Startwert).
- Bauen und Beliefern aus Lagern bis 128 m (E5).
- Vorerst keine Häuser im 8-m-Streifen zwischen zwei Plätzen.
- Plätze und bearbeitbare Geländekacheln dürfen sich nicht überschneiden: Wer von E1 und Gelände G2 als Zweiter zusammengeführt wird, prüft in beide Richtungen.
- Neue Speicherfassungen, Datenschutztexte und das Umstellen bestehender Stände werden weiterhin einzeln gefragt, sobald das Paket ansteht.

## Ziel

Die offene Welt ist flexibel bebaubar. Man wählt ein Bauwerkzeug, tippt irgendwo hin und baut. Von Bauplätzen merkt man nichts: keine Rückfrage, keine gelben Rahmen, keine Grenze nach acht Plätzen, und ein Band läuft einfach weiter.

## Warum es heute Grenzen gibt

| Grenze | Grund | Muss sie sein? |
|---|---|---|
| Man baut nur auf „Bauplätzen“ | Der Rechenkern kennt keine offene Welt. Er rechnet je Ort ein festes Raster von 1-m-Feldern (`Site` in `packages/fabrik/src/site.ts`). | Die Raster ja, dass man sie sieht und anlegen muss nein. |
| Höchstens acht eigene Plätze (`MAX_PLOTS`) | Vorsichtiger Startwert für die Größe des Spielstands. Ein voller Platz sind rund 33.000 Zeichen, acht zusammen mit dem Rest rund 340.000. Die gemeinsame Stadt verträgt 16 Millionen (`CITY_MAX_CHARS`), eine Probe mit zehn Plätzen und 30 Geräten lief ohne Abbrüche. | Nein. Die echte Grenze sind Zeichnen und Speicher auf schwachen Geräten; die muss gemessen werden. |
| Ein Platz ist 56 m breit in einer 64-m-Kachel | Ringsum 4 m Rand, damit das festgeschriebene Gelände eines Platzes an die Landschaft anschließt. | Für Häuser vorerst ja. Bänder können darüber (E4). |
| Bänder, Rohre und Wasserkraft enden am Platzrand | Zwischen zwei Rastern kennt der Kern nur Linien von Lager zu Lager. | Nein, aber es ist der größte Umbau. |
| Manche Kacheln gehen gar nicht | Weltende, zu hoher Berg, nur Wasser (`areaAt` in `packages/fabrik-gelaende/src/area.ts`). | Ja, technisch. Bleibt. |

## Heutiger Stand im Code

| Was | Wo |
|---|---|
| Was eine Kachel hergibt | `packages/fabrik-gelaende/src/area.ts` (`areaAt`, `AREA_SIDE`) |
| Platz anlegen, speichern, `MAX_PLOTS`, Erbauer | `packages/fabrik-gelaende/src/plots.ts` |
| Alle Plätze, Linien, `foreseeFound`, `found` | `packages/fabrik-gelaende/src/works.ts` |
| Einziger Weg zum neuen Platz (Zug `found`) | `packages/fabrik-gelaende/src/shared/tools.ts` (`foundingMove`) |
| Züge prüfen (`isArea` hängt an `MAX_PLOTS`) | `packages/fabrik-gelaende/src/shared/moves.ts` |
| Rückfrage „Bauplatz anlegen“ | `apps/web/src/console/fabrikGelaende/Found.tsx`, `HillBuild.tsx` (`askNew`, `onOutside`) |
| Gelbe Rahmen, was in der Nähe ist | `apps/web/src/console/fabrikGelaende/FactoryInWorld.tsx` (`Borders`, `hereAt`) |
| Zeichnen nur nahe (250 m) | `apps/web/src/console/fabrikGelaende/areaScenes.ts` |
| Linien und Fahrzeuge im Kern | `packages/fabrik/src/lines.ts` (`VEHICLE_LOADS`) |

## Entscheidungen

Vorgaben (stehen fest):

- Bestehende Fabriken laufen unverändert weiter.
- Eine Umstellung gespeicherter Stände und alles zum Datenschutz entscheidet der Auftraggeber einzeln.
- In der gemeinsamen Stadt kann eine Person nicht alles belegen.
- An den vier gemeinsamen Bergen ändert die Fabrik den Boden nicht (`keep`).
- Schwache Geräte (einfaches Tablet) bleiben spielbar.

Vorschläge dieses Plans (gelten, bis jemand widerspricht):

1. **Die Raster bleiben, man sieht sie nicht.** Ein einziges großes Raster wäre eine neue Speicherfassung mit Umrechnung aller Stände. Das lohnt nicht.
2. **Ein Platz entsteht erst mit dem ersten Bauteil,** das dort wirklich hinpasst. Antippen allein legt nichts an.
3. **Bis zu 48 eigene Plätze je Stand,** falls die Messung in E2 das trägt, sonst so viele, wie sie trägt.
4. **Öffentliche Stadt: höchstens 6 Plätze je Person.** Der Gründer steht dort schon im Stand (`PlotRecord.founder`). In Klasse und Freundeswelt gilt nur die Gesamtzahl: Dort merkt sich der Stand niemanden, und das soll so bleiben.
5. **Über den Rand führt ein „Übergabeband“:** an jeder Seite ein kleines Übergabelager, dazwischen eine Linie mit dem neuen Fahrzeug „Band“. Es sieht aus wie ein durchgehendes Band.

## Arbeitspakete

Modell: **stark** = Architektur oder Rechnen, das auf allen Geräten gleich sein muss; **günstig** = klar umrissene Umsetzung mit Tests.

| Nr. | Paket | Braucht | Modell | Art |
|---|---|---|---|---|
| E1 | Einfach losbauen | – | günstig | schnell |
| E2 | Messen: Wie viele Plätze gehen? | – | günstig | schnell |
| E3 | Grenze anheben, mit Anteil je Person | E2 | stark | schnell |
| E4 | Bänder über den Rand | E1, E3 | stark | großer Umbau |
| E5 | Bezahlen aus der Nachbarschaft | E1 | stark | mittel |

E1 und E2 gehen gleichzeitig.

### E1: Einfach losbauen

- **Gemeinsame Stadt:** Dort bleibt die Rückfrage, bis E3 den Anteil je Person prüft. Sonst belegt eine Person mit acht Tipps alle Plätze.
- **Vorgehen:**
  1. Neue reine Funktion in `packages/fabrik-gelaende/src/shared/tools.ts`: zu Kachel und gewünschtem Bauteil entweder `{ found, zug }` oder der Grund. Sie prüft **vor** dem Anlegen, ob das Bauteil auf dem neuen Platz hinpasst (Vorschau wie `Hill.foresee`, ohne den Stand zu ändern).
  2. In `HillBuild.tsx` gilt der Tipp neben einen Platz (`onOutside`) auch mit einem Bauwerkzeug in der Hand: erst `found`, dann der Bauzug, ohne Fenster. Mit „Schauen“ bleibt das Fenster mit den Vorkommen (`FoundDialog`), Titel „Was gibt es hier?“.
  3. Die Vorschau unter dem Zeiger (grün oder rot) auch auf freien Kacheln zeigen.
  4. Die gelben Rahmen (`Borders`) nur noch zeigen, solange ein Haus in der Hand ist, und nur den nicht bebaubaren Streifen andeuten, wo der Zeiger gerade ist.
  5. Die Liste „Plätze“ bleibt zum Hinspringen und heißt „Meine Orte“.
  6. Der Zug „Zurück“ nimmt das Bauteil weg; der leere Platz bleibt. Allein räumt das Laden leere selbst angelegte Plätze (kein Haus, kein Band, keine Linie, kein Projekt) weg (`withoutPlot` in `save.ts`). Gemeinsam bleibt es bei „Platz entfernen“ durch die Leitung.
- **Dateien:** `shared/tools.ts`, `HillBuild.tsx`, `HillStage.tsx`, `Found.tsx`, `FactoryInWorld.tsx`, `persist.ts`; Test neu in `apps/web/test/fabrikUeberall.test.ts`.
- **Prüfen:** `corepack pnpm exec vitest run apps/web/test/fabrikUeberall.test.ts apps/web/test/fabrikPlaetze.test.ts apps/web/test/fabrikSpeicher.test.ts`, dann `corepack pnpm check`; im Browser `#/welt/mutschelbach?fabrik=1` mit Maus, Finger und Controller, auch 815 × 312.
- **Fertig, wenn:**
  - [ ] Ein Haus lässt sich mit einem Tipp auf eine freie Kachel setzen.
  - [ ] Passt es nicht, entsteht kein Platz und der Grund steht da.
  - [ ] Ein Stand von vorher lädt mit denselben Häusern, Linien und Vorräten.

### E2: Messen

- **Vorgehen:** Einen Testaufbau mit 8, 24, 48 und 64 bebauten Plätzen erzeugen (Muster: `fullHill` in `hill.ts`, `apps/web/test/fabrikMessung.test.ts`). Messen: Zeichen des Stands, Laden, ein Takt, Sichern; im Browser Bilder je Sekunde und Speicher bei dicht nebeneinander liegenden Plätzen (bis 250 m Sicht sind das bis zu rund 50 sichtbare). Zahlen in diese Datei schreiben.
- **Dateien:** neuer Test `apps/web/test/fabrikViele.test.ts`, Probeadresse wie `#/fabrik-messung`.
- **Fertig, wenn:** Für jede Stufe stehen Zahlen da, auf einem echten schwachen Tablet oder ausdrücklich als „am Rechner gemessen“ gekennzeichnet.

#### Ergebnis E2 (31.12.2026, am Rechner gemessen)

**Kein Tablet, keine Grafikkarte:** Chromium zeichnete in Software (SwiftShader), der Rechner war dabei mit Last 28 bis 46 auf 16 Kernen belegt. Zeichen, Zeichenaufrufe, Dreiecke und Netzdaten gelten unabhängig vom Gerät (die Aufrufe und Dreiecke für diese Fenstergröße). Zeiten sind nur grobe Anhaltswerte. **Bilder je Sekunde sind noch nicht gemessen** (hier 0,4 bis 3, schon bei 8 Plätzen).

Aufbau: je Platz 12 Mutschelketten (108 Häuser, rund 1.260 Bahnfelder), angelaufen, dicht um die Kachel 24/−6; Hang und Talplatz leer. Nochmal messen: `FABRIK_VIELE=1 corepack pnpm exec vitest run apps/web/test/fabrikViele.test.ts --disable-console-intercept` (ohne die Variable nur 8 und 24) und im Browser `#/fabrik-messung?plaetze=8` (bis 64).

Stand und Rechnen, je zwei Läufe in Node (Vitest) und ein Lauf je Stufe im Browser (8 mehrere):

| Plätze | Häuser | Zeichen Fabrik | Zeichen Werkort | Laden Node / Browser | Takt im Mittel Node / Browser | Sichern Node / Browser |
|---|---|---|---|---|---|---|
| 8 | 864 | 285.359 | 410.132 | 260–340 / 100–290 ms | 1,1–2,2 / 0,3–0,7 ms | 33–98 / 22–61 ms |
| 24 | 2.592 | 747.983 | 1.098.070 | 660–680 / 680 ms | 2,2–2,5 / 3,7 ms | 150–170 / 130 ms |
| 48 | 5.184 | 1.436.269 | 2.108.348 | 1.300–1.800 / 720 ms | 3,8–5,8 / 3,0 ms | 390–470 / 180 ms |
| 64 | 6.912 | 1.900.902 | 2.800.875 | 1.500–2.300 / 1.040 ms | 5,4–7,3 / 3,7 ms | 330–460 / 230 ms |

Sichern heißt: Einträge bauen (`storeWorks` in einen leeren Werkort, `saveWorksite`), ohne das Schreiben in IndexedDB. Über 8 Plätzen liest das Spiel den Stand als beschädigt; dort lädt die Messung mit denselben Schritten ohne die Grenze (`loadUnlimited` in `apps/web/src/console/fabrikMessung/many.ts`).

Zeichnen im Fenster 1280 × 800, Bauansicht (46 m Abstand) / weit (170 m), samt schlichtem Boden, ohne Bäume, Stadt, Figur und Anzeige:

| Plätze | davon gezeichnet | Zeichenaufrufe | Dreiecke | Netzdaten | Speicher (JS) |
|---|---|---|---|---|---|
| 8 | 8 | 88 / 98 | 146.000 / 176.000 | 11 MB | 120–160 MB |
| 24 | 24 | 150 / 202 | 354.000 / 464.000 | 34 MB | 170 / 190 MB |
| 48 | 47 | 230 / 290 | 606.000 / 739.000 | 67 MB | 240 / 220 MB |
| 64 | 57 | 261 / 320 | 722.000 / 851.000 | 81 MB | 280 / 260 MB |

Speicher vor dem Aufbau: rund 100 MB. In 815 × 312 sind es bei 8 Plätzen 116 / 135 Aufrufe und 160.000 / 179.000 Dreiecke.

Was daraus für E3 folgt:

- **Zeichnen:** Schon 8 volle, dichte Plätze liegen über den Zielen der Messseite für Tablet und Handy (80 Aufrufe, 100.000 Dreiecke). Wie viel davon auf den Boden entfällt, ist nicht getrennt gemessen. Ob 48 gehen, lässt sich ohne Tablet nicht sagen.
- **Server-Nachholen:** `MAX_PLANT_CHARS` (1 Million) ist zwischen 24 und 48 vollen Plätzen überschritten (hochgerechnet ab etwa 33).
- **Stocken:** Sichern und Laden laufen am Stück. Ab 48 Plätzen sind es selbst am Rechner einige Zehntelsekunden je Sicherung, und gesichert wird nach Umbauten bis zu alle 2 Sekunden.
- **Stand:** Auch 64 Plätze bleiben weit unter `CITY_MAX_CHARS` (16 Millionen).

### E3: Grenze anheben

- **Vorgehen:**
  1. `MAX_PLOTS` auf den gemessenen Wert; `PLOTS_FULL`-Texte mitziehen.
  2. **Alte Programmfassungen schützen:** Heute liest `readPlots` mehr als acht Plätze als beschädigt. Mit mehr als acht Plätzen schreibt `saveFactory` deshalb eine höhere Formatnummer, damit ältere Fassungen „neuere Version“ melden und nicht schreiben. Stände mit höchstens acht Plätzen bleiben Zeichen für Zeichen gleich. Vorher mit einem Test zeigen, was eine alte Fassung tut.
  3. Öffentliche Stadt: höchstens 6 Plätze je `founder`, geprüft in `shared/city.ts` am Server und auf jedem Gerät. `CITY_RULES` in `stadt.ts` erhöhen.
  4. `areaScenes.ts`: höchstens so viele Plätze voll zeichnen, wie E2 trägt (die nächsten zuerst), fernere weglassen.
  5. `MAX_PLANT_CHARS` in `packages/werkort/src/absence.ts` (1 Million) gegen den größten Stand prüfen.
- **Dateien:** `plots.ts`, `works.ts`, `shared/moves.ts`, `shared/city.ts`, `stadt.ts`, `packages/fabrik/src/save.ts`, `areaScenes.ts`, `packages/werkort/src/absence.ts`, Tests; `docs/spiele/fabrik.md`, `docs/spiele/stadtwelt.md`.
- **Prüfen:** `corepack pnpm exec vitest run packages/fabrik packages/fabrik-gelaende packages/werkort apps/web/test/fabrik apps/server`, `corepack pnpm check`.
- **Fertig, wenn:**
  - [ ] Ein neunter Platz lässt sich anlegen, sichern und wieder laden.
  - [ ] Alte Vergleichsstände laden bitgleich.
  - [ ] Öffentlich wird der siebte Platz einer Person abgelehnt, auf allen Geräten gleich.

### E4: Bänder über den Rand

Erst eine Probe ohne Oberfläche, dann entscheiden.

- **Probe:** Zwei Plätze nebeneinander, an den zugewandten Rändern je ein Übergabelager, dazwischen eine Linie mit neuem Fahrzeug `belt` (ans **Ende** von `VEHICLE_LOADS`, nie einsortieren). Messen, ob der Durchsatz an ein gewöhnliches Band heranreicht (Fahrzeiten werden auf ganze Sekunden gerundet, höchstens 12 Fahrzeuge je Linie). Reicht er nicht, braucht der Kern eine eigene Übergabe im Takt; dann vor dem Weiterbauen diesen Abschnitt neu schreiben.
- **Vorgehen danach:** Zieht man ein Band über den Rand, entstehen beide Übergaben und die Linie von selbst; „Zurück“ nimmt alle drei. Gezeichnet wird ein durchgehendes Band über den Streifen. Liegt drüben noch kein Platz, legt E1 ihn mit an.
- **Bleibt am Platz:** Wasserkraft, Wellen, Träger und die Reichweite von Lagern. Das sagt ein Hinweis, wenn man es über den Rand versucht.
- **Dateien:** `packages/fabrik/src/catalog.ts`, `lines.ts`, `traffic.ts`, `src/testing/oracle.ts` (`KERNEL_VERSION` erhöhen), `packages/fabrik-gelaende/src/works.ts`, `shared/moves.ts`, `CITY_RULES`, `HillBuild.tsx`, `apps/web/src/console/fabrikGelaende/belts.ts`.
- **Prüfen:** `corepack pnpm exec vitest run packages/fabrik packages/fabrik-gelaende apps/web/test/fabrik`, `corepack pnpm check`.
- **Fertig, wenn:**
  - [ ] Ein Band vom einen Platz in den Ofen auf dem Nachbarplatz liefert, auch nach Neuladen und beim Nachholen.
  - [ ] Stände ohne Übergaben bleiben unverändert.

### E5: Bezahlen aus der Nachbarschaft

Heute bezahlt ein Bauteil aus Baulager, Beutel und den Lagern **desselben** Platzes (`charge` und `lacking` in `shared/cost.ts`). Ein eben angelegter Platz hat nichts davon: Zehn Meter neben dem vollen Lager heißt es „Es fehlen Bretter“. Bei unsichtbaren Plätzen versteht das niemand.

- **Vorgehen:** Lager und Baulager aller Plätze im Umkreis von 128 m zählen mit, der eigene Platz zuerst, dann die nächsten; bei gleichem Abstand die kleinere `site.id`. Abstand in ganzen Metern ohne Wurzel (größter Abstand der Kachelecken). Öffentlich weiter nur der eigene Anteil (`shares.ts`). `CITY_RULES` erhöhen.
- **Dateien:** `shared/cost.ts`, `shared/factory.ts`, `shared/city.ts`, `apps/web/src/console/fabrikGelaende/runner.ts`, `Supply.tsx` (Vorrat zeigt die Nachbarschaft), Tests.
- **Prüfen:** `corepack pnpm exec vitest run packages/fabrik-gelaende apps/web/test/fabrik`.
- **Fertig, wenn:** Ein Haus auf einem neuen Platz lässt sich aus dem Lager nebenan bezahlen, die Warenmenge stimmt, zwei Geräte haben dieselbe Prüfsumme.

## Schnittstellen für die anderen Pläne

- **Neuer Platz** entsteht nur über `foundingMove` → `Works.found`. Keine eigene Abkürzung.
- **Die Zahl der Plätze** steht nur in `MAX_PLOTS`. Nirgends 8 fest eintragen, nirgends über alle Kacheln der Welt laufen.
- **Gehört die Kachel schon einem Platz?** `taken(...)` bzw. `works.foreseeFound(tx, tz)`.
- **Platznummern** sind Positionen in `works.hills` und rücken beim Entfernen auf. Dauerhaft verweisen nur mit `site.id` (`areaSiteId(tx, tz)`).
- **Versionsnummern** (`KERNEL_VERSION`, `CATALOG_VERSION`, Speicherformat, `CITY_RULES`) vergibt, wer zuerst zusammenführt; der Nächste nimmt die folgende.

## Nicht anfassen

- `areaSiteId`, `PLACE_WORDS` (nur anhängen), Reihenfolge von `VEHICLE_LOADS`, Stoffnummern.
- Hang und Talplatz (`HANG_SITE`, `TAL_SITE`) und ihre Kennungen.
- Festgeschriebene Höhen und Vorkommen bestehender Plätze.
- Die vier Abbauberge und `DIG_TILES`.
- Freigabeschalter in `apps/server/wrangler.jsonc`.

## Offene Fragen an den Auftraggeber

| Frage | Empfehlung |
|---|---|
| Unsichtbare Plätze, die beim ersten Bauteil entstehen? | Ja. |
| 6 Plätze je Person in der öffentlichen Stadt? | Ja, als Startwert. |
| Dürfen Stände mit mehr als acht Plätzen eine neue Formatnummer bekommen (E3)? Bestehende Stände ändern sich nicht. | Ja. Ohne sie könnte ein altes, noch nicht neu geladenes Programm den Stand für beschädigt halten. |
| Darf man aus Lagern bis 128 m Entfernung bauen (E5)? | Ja. |
| Häuser auch auf dem 8-m-Streifen zwischen zwei Plätzen? | Vorerst nein; erst nach E4 sehen, ob er noch stört. |
