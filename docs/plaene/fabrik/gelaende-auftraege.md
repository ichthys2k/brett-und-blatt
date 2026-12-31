# Plan: Abbau und Gelände in Auftrag geben

Stand 31.12.2026. Nur Plan, noch nichts gebaut. Geschrieben so, dass man ihn ohne Vorwissen abarbeiten kann. Zuerst lesen: `CLAUDE.md`, [`gelaende-vertrag.md`](../../spiele/gelaende-vertrag.md), [`graben.md`](../../spiele/graben.md), [`werkort.md`](../../spiele/werkort.md), [`stadtwelt.md`](../../spiele/stadtwelt.md).

## Genehmigt am 31.12.2026

Der Auftraggeber hat diesen Plan zum Bauen freigegeben. Wo weiter unten etwas anderes oder noch „offen“ steht, gilt dieser Abschnitt.

- Erdarbeiten laufen vorerst nur, solange jemand da ist.
- Abbau an den vier gemeinsamen Bergen in Auftrag geben: erst später.
- Aufträge dürfen gestreute Wildbäume fällen, Stadtbäume nie.
- Kein Tagesmaß in der öffentlichen Stadt, vorerst nur Obergrenzen je Auftrag und Stadt.
- G1 wird gemeinsam mit Träger P1 entworfen (Arbeitsorte sind Punkte der Welt) und liefert `blocked` bei `orderProgress` und `material` bei `openWork`.
- G5 baut Boden, Haufen und Ziele; Träger P9 schließt nur die Arbeiter an.
- G3 speichert die Erdhaufen gleich mit, damit es bei einer neuen Speicherfassung bleibt.
- G7 kommt vor Bahn B5, weil Bahnhöfe auf Fabrikplätzen liegen.
- Neue Speicherfassungen, Datenschutztexte und das Umstellen bestehender Stände werden weiterhin einzeln gefragt, sobald das Paket ansteht.

## Ziel

Wie in Captain of Industry: Man plant in der offenen Welt Flächen, Höhen und Rampen und gibt Abbau oder Aufschüttung in Auftrag. Arbeiter und Lasttiere führen den Auftrag aus und schaffen das Material weg. Das geht überall, wo man heute bauen darf, auch ohne eigene Grube von Hand. Dämme, Einschnitte und Rampen der Bahn entstehen mit demselben Auftrag.

Nicht Teil dieses Plans: Figuren, Wege, Zuteilung der Fuhren (Plan „Arbeiter und Lasttiere“) und die Gleisplanung (Plan „Bahn“). Beide bauen auf dem Auftragsformat unten auf.

Vorbild (Spielidee, keine Vorlage für Texte oder Grafik): [Designations](https://coigame.com/Wiki/1000/Designations) im Wiki von Captain of Industry.

## Heutiger Stand

| Was | Wo | Kann | Fehlt |
|---|---|---|---|
| Höhenraster, Stoffe, Rutschen | `packages/gelaende` | 2-m-Raster, ganze cm, 25 Einheiten = 1 Ware; `DigSite` führt `TerrainCommand` (`dig`/`dump`) aus und rutscht nach | Gebiete sind feste Rechtecke aus 64-m-Kacheln, ihr Rand ist unveränderlich |
| Graben von Hand | `packages/graben` (`work.ts` `DigWork`, `live.ts` `LiveDigWork`) | Stich für Stich, Beutel, Stapel | nur in vier festen Gebieten (`worlds/mutschelbach/src/grabgebiete.ts`), keine Aufträge |
| Sperren | `digRefusal` in `worlds/mutschelbach/src/abbau.ts` | Bauten, Wege, Wasser, Steintreppe | |
| Fabrikplätze | `packages/fabrik-gelaende` (`hill.ts`) | eigener `DigSite` je Platz; Ebnen (höchstens 2 m), Gräben, Halden | kein Planen von Höhen und Rampen |
| Grube und Fabrik zusammen zeichnen | `apps/web/src/console/fabrikGelaende/ground.ts` (`composeGround`) | je Kachel genau ein Feld | |
| Erdmengen und Sollhöhen der Bahn | `packages/bahn/src/survey.ts` | `targets`, `walled`, Aushub, Auftrag | niemand trägt ab |
| Stand | `packages/werkort` (`save.ts`, `WORKSITE_FORMAT` 8) | Gruben, Beutel, Stapel | keine Aufträge |
| Gemeinsame Stadt | `packages/werkort/src/live/`, `graben/src/city.ts`, `fabrik-gelaende/src/cityWorld.ts`, `apps/server/src/stadtwelt.ts` | Server rechnet mit, Protokoll, Rücknahme | |

## Entscheidungen

Vorgaben (stehen fest):

- Die Arbeiter gibt es einmal, für Baustellen und Abbau (eigener Plan). Hier kein zweites Arbeitersystem.
- An den vier gemeinsamen Abbaubergen wird nichts geschüttet.
- Bestehende Regeln zu Schutz, Rücknahme und Rechten in Klassenstadt und öffentlicher Stadt bleiben.
- Datenschutz und alles, was gespeicherte Stände oder Bauten von Kindern ändert, entscheidet der Auftraggeber einzeln.

Vorschläge dieses Plans (gelten, bis jemand widerspricht):

1. **Die Sollhöhe je Rasterpunkt ist der Auftrag.** Rechteck, Rampe und Böschung sind nur Eingabehilfen, die Sollpunkte erzeugen. So passen Handplanung und Bahn in ein Format.
2. **Fortschritt wird aus dem Gelände gerechnet,** nicht gezählt. Von Hand mitgraben zählt damit von selbst.
3. **Nichts entsteht oder verschwindet.** Aushub geht zuerst in den Damm desselben Auftrags, dann in andere Aufschüttungen nach Vorrang, dann auf eine Kippe, dann ins Lager. Gibt es kein Ziel, ruht der Auftrag („Wohin mit der Erde?“). Fehlt Material zum Schütten, ruht er („Es fehlt Erde“).
4. **Kippe = Auftrag zum Aufschütten** mit Höchsthöhe. Kein eigener Baustein. Die Halden der Fabrik bleiben, wie sie sind.
5. **Alles ganzzahlig und im Takt** (1/20 s), ohne Zufall und ohne Winkelfunktionen: Der Server der gemeinsamen Stadt rechnet jeden Schritt mit und vergleicht Fingerabdrücke.

## Auftragsformat

Neu: `packages/gelaende/src/order.ts`, ausgeführt über `packages/gelaende/src/index.ts`. Rein, ohne three und DOM.

```ts
export interface OrderPoint { i: number; j: number; cm: Cm }   // Rasterpunkt (2 m) und Sollhöhe
export interface TerrainOrder {
  id: string;                        // Muster PART_ID: [a-z0-9-]{1,40}
  origin: 'manual' | 'rail' | 'site';
  ref: string;                       // z. B. Kennung des Gleises, sonst ''
  by: string;                        // Kürzel wie im Protokoll der Stadt, allein ''
  prio: 0 | 1 | 2;                   // 2 = zuerst
  paused: boolean;
  done: boolean;                     // beim ersten Erreichen gesetzt und bleibt
  dumpMaterials: readonly MaterialId[]; // womit geschüttet werden darf, leer = alles
  targets: readonly OrderPoint[];    // nach j, dann i geordnet, jede Stelle einmal
  walled: readonly { i: number; j: number }[]; // von einer Stützmauer gehalten
}
```

Funktionen:

| Funktion | Ergebnis |
|---|---|
| `checkOrder(order, ground, blocked)` | Liste der Mängel: gesperrter Punkt (Grund aus `digRefusal`), außerhalb des Gebiets, fester Rand, Sollfläche zu steil (rutscht wieder zu), zu viele Punkte, Überschneidung mit anderem Auftrag |
| `orderProgress(order, field)` | `{ cutLeft, fillLeft, points, pointsDone, done }` in Einheiten; ein Punkt ist fertig bei höchstens 5 cm Abweichung |
| `openWork(order, field)` | feste Reihenfolge offener Arbeit `{ kind: 'dig' \| 'dump', i, j, units }`: Abtrag vom höchsten Überstand, Auftrag vom tiefsten Loch, höchstens 25 Einheiten je Eintrag |
| `flat(rect, cm)`, `ramp(rect, fromCm, toCm, side)` | Sollpunkte für die Eingabehilfen |
| `withBatter(targets, field)` | ergänzt die Böschung ringsum, bis sie auf das Gelände trifft |

Rutschfest heißt: Zwischen zwei Nachbarn (acht Richtungen, `diagonalStep`) liegt höchstens die Böschung des Stoffs (`materialOf(...).looseStep`), außer beide stehen in `walled`. Damit bleibt jede Fläche auch begehbar (höchstens 141 cm je 2 m).

Grenzen (Startwerte): höchstens 4.096 Punkte je Auftrag, 32 offene Aufträge je Stadt. Gespeichert wird gepackt wie `packRuns`/`packGround` in `fabrik-gelaende/src/plots.ts`.

Für die Bahn: `survey.targets` → `targets`, `survey.walled` → `walled`, `origin: 'rail'`, `ref` = Gleis. Gebaut wird erst, wenn `done`; danach hält das Gleis die Punkte (`holds` in `DigSite`).

Für die Arbeiter: Sie lesen `openWork`, verweilen am Punkt und schicken je Stich einen vorhandenen `TerrainCommand`. Der Aushub (Stoff und Einheiten aus der Rückgabe von `apply`) kommt in einen Haufen am Rand des Auftrags; dieser Haufen ist die Quelle eines Fuhrauftrags. Zum Schütten bringen sie Stoff an den Punkt und schicken `dump`. Orte sind Rasterpunkte `(i, j)`; `(tx, tz)` meint im Code die 64-m-Kachel. Schüttgut wird als Stoffnummer in Einheiten geführt, nicht als Fabrikware (Erde hat keine).

## Arbeitspakete

Modell: **stark** = Architektur oder Rechnen, das auf allen Geräten gleich sein muss; **günstig** = klar umrissene Umsetzung mit Tests.

| Nr. | Paket | Braucht | Modell |
|---|---|---|---|
| G1 | Auftragsformat und reine Regeln | – | günstig, Gegenlesen stark |
| G2 | Boden überall: mitwachsendes Gebiet | – | stark |
| G3 | Aufträge im Werkort speichern | G1, Ja des Auftraggebers | günstig |
| G4 | Planen in der Oberfläche | G1, G2 | günstig |
| G5 | Abarbeiten mit Aushub und Kippe | G1, G2, Plan „Arbeiter“ | stark |
| G6 | Gemeinsame Stadt | G3, G5, Ja zum Datenschutz | stark |
| G7 | Fabrikplätze und Bahn anschließen | G2, G5, Plan „Bahn“ | stark |

G1 und G2 gehen gleichzeitig. Bahn und Arbeiter können nach G1 beginnen.

### G1: Format und Regeln

- **Dateien:** neu `packages/gelaende/src/order.ts`, `packages/gelaende/test/order.test.ts`; `src/index.ts`; Abschnitt „Geländeaufträge“ in `docs/spiele/gelaende-vertrag.md`.
- **Vorgehen:** Funktionen aus der Tabelle. Nur lesen über `HeightField`.
- **Prüfen:** `corepack pnpm exec vitest run packages/gelaende`, dann `corepack pnpm typecheck`.
- **Fertig, wenn:** Zufallsproben zeigen: Befehle nach `openWork` auf einem `DigSite` führen jeden gültigen Auftrag zu `done`, die Stoffmenge bleibt gleich, und dieselbe Eingabe gibt dieselbe Reihenfolge.

### G2: Boden überall

Heute entsteht eine Grube als festes Rechteck, ihr Rand bleibt stehen, und Gebiete dürfen sich nicht überschneiden. Zwei benachbarte Gebiete ließen also eine Wand stehen.

- **Vorgehen:** Ein Gebiet aus einzelnen Kacheln, das wachsen kann. Ein Punkt ist veränderlich, wenn alle Kacheln, die ihn und seine Nachbarn berühren, offen sind. Neue Kacheln werden beim Anlegen eines Auftrags festgeschrieben (`freezeGround`), mit einer Kachel Rand. Bestehende Gruben bleiben unverändert lesbar. Kacheln von Abbaubergen und Fabrikplätzen werden nicht geöffnet.
- **Dateien:** `packages/gelaende/src/layers.ts`, `site.ts`, Tests; `packages/graben/src/work.ts`; `packages/werkort/src/save.ts` (nur lesen prüfen, Format erst in G3).
- **Prüfen:** `corepack pnpm exec vitest run packages/gelaende packages/graben packages/werkort apps/web/test/worksiteStore.test.ts`.
- **Fertig, wenn:** Ein Graben über eine Kachelgrenze hat keine Stufe, alte Teststände laden bitgleich, eine Probe mit 64 offenen Kacheln läuft auf einem schwachen Tablet (messen, nicht schätzen).

### G3: Speichern

- **Vorher:** Ja des Auftraggebers (neue Fassung der Kinderstände).
- **Vorgehen:** Eintrag `auftraege`, `WORKSITE_FORMAT` um 1 erhöhen, `Worksite.orders`. Ältere Stände laden ohne Aufträge; ältere Programme sehen „neuer“ und überschreiben nichts.
- **Dateien:** `packages/werkort/src/worksite.ts`, `save.ts`, neu `orders.ts`, Tests; `docs/spiele/werkort.md`.
- **Prüfen:** `corepack pnpm exec vitest run packages/werkort apps/web/test/worksiteStore.test.ts`.
- **Fertig, wenn:** Speichern und Laden sind verlustfrei, und jede Vergleichsdatei in `apps/web/test/fixtures/` lädt wie vorher.

### G4: Planen

- **Bedienung:** Knopf „Gelände planen“. Ablauf: Form wählen (Ebene, Rampe, Kippe), zwei Ecken antippen, Höhe in 0,5-m-Schritten, Vorschau (rot = abtragen, blau = aufschütten, gestreift = geht nicht, mit Grund in Worten), Mengen in Waren, „In Auftrag geben“. Liste der Aufträge mit Fortschritt, Pause, Vorrang, Abbrechen. Abbrechen lässt den Boden, wie er gerade ist.
- **Muss gehen mit:** Finger, Maus und Controller (Steuerkreuz und A), Querformat 815 × 312, Ziele ab 44 px. Texte kurz, für Kinder ab etwa 8.
- **Dateien:** neu `apps/web/src/console/gelaendePlan/`; Zeichnen neu `packages/worlds/mutschelbach/src/ui/stage/OrderLayer.tsx` (höchstens zwei Zeichenaufrufe); Einstieg über HUD wie in `worlds/mutschelbach/src/graben.ts`. Hinter `?auftrag=1`, unverlinkt.
- **Prüfen:** `corepack pnpm check`; im Browser `#/welt/mutschelbach?graben=1&auftrag=1`; `corepack pnpm rauchtest`.
- **Fertig, wenn:** Eine Rampe auf eine 3 m höhere Fläche lässt sich mit nur dem Finger und mit nur dem Controller in Auftrag geben.

### G5: Abarbeiten

- **Vorgehen:** In `DigWork` je Takt: offene Arbeit anbieten, Stiche der Arbeiter als `TerrainCommand` anwenden, Aushub in Haufen je Stoff, Ziel nach Regel 3 wählen. Schutz wie beim Graben (`mayChange`). Gestreute Wildbäume auf der Fläche werden als erste Arbeit gefällt, Stadtbäume sperren.
- **Dateien:** `packages/graben/src/work.ts` (neue Datei `orders.ts` daneben, `work.ts` ist schon groß), `packages/werkort/src/heaps.ts` (heute nur Waren; Stoffhaufen ergänzen, gehört zur Fassung aus G3).
- **Prüfen:** `corepack pnpm exec vitest run packages/graben packages/werkort`.
- **Fertig, wenn:** Ein Testlauf ohne Bild schließt Einschnitt plus Damm ab, die Summe aus Boden, Haufen, Fuhren, Beutel und Lager ist in jedem Takt gleich, und Neuladen mitten im Auftrag ändert das Ergebnis nicht.

### G6: Gemeinsame Stadt

- **Vorher:** Ja zum ergänzten Datenschutztext (`docs/datenschutz-stadtwelt.md`), weil gespeichert wird, was jemand in Auftrag gibt.
- **Vorgehen:** Handgriffe `order`, `orderPause`, `orderCancel` in `graben/src/live.ts` mit strenger Prüfung in `isDigCommand`; Server rechnet in `graben/src/city.ts` mit; Änderungen der Arbeiter im Protokoll unter dem Kürzel der Person, die den Auftrag gab, damit „Zurücknehmen“ greift (eine Rücknahme bricht den Auftrag ab, sonst gräbt er wieder). Rechte: Klasse und Freundeswelt alle; öffentlich pausieren und abbrechen nur eigene, die Leitung alle. `CITY_RULES` in `fabrik-gelaende/src/stadt.ts` erhöhen.
- **Prüfen:** `corepack pnpm exec vitest run packages/graben packages/werkort apps/server`, `node apps/server/scripts/smoke.mjs` gegen den lokalen Server, Lastprobe mit 30 Geräten.
- **Fertig, wenn:** Zwei Geräte sehen denselben Fortschritt, auch nach Verbindungsabbruch; der Schlag am Server bleibt im Mittel unter 5 ms.

### G7: Fabrikplätze und Bahn

- **Vorgehen:** Eine Schnittstelle `OrderGround` (lesen, Befehl anwenden, gesperrt?) für Grube und `Hill`. Auf Fabrikplätzen danach die Höhen in den Kern übernehmen (`copyHeights` in `hill.ts`). Unter Gebautem, auf Halden und auf Plätzen mit `keep` bleibt der Boden. Mit dem Plan „Baugrenzen“ abstimmen.
- **Dateien:** `packages/fabrik-gelaende/src/hill.ts`, `works.ts`, `apps/web/src/console/fabrikGelaende/ground.ts`.
- **Prüfen:** `corepack pnpm exec vitest run packages/fabrik-gelaende apps/web/test/fabrikWelt.test.ts`.
- **Fertig, wenn:** Ein Bahndamm läuft ohne Stufe von freiem Gelände auf einen Fabrikplatz.

## Nicht anfassen

- Stoffnummern (`MaterialId`) nie umsortieren; `MINE_WORLD`, `MINE_SHAPE_VERSION` und die vier Abbauberge unverändert.
- Kennungen und Plätze bestehender Grabgebiete (`grabgebiete.ts`) und Aufträge der Leute (`packages/anliegen`).
- Höhen und Gestein der Welt (`HEIGHT_VERSION`, `HOME_STRATA.version`).
- Bestehende Kinderstände: nichts löschen, umschreiben oder still umwandeln.
- Freigabeschalter in `apps/server/wrangler.jsonc`.

## Offene Fragen an den Auftraggeber

| Frage | Empfehlung |
|---|---|
| Arbeiten die Arbeiter weiter, wenn niemand in der Welt ist? | Nein, in der ersten Fassung nur, solange jemand da ist. |
| Darf man an den vier gemeinsamen Bergen auch Abbau in Auftrag geben? | Erst später. Der Server führt dort je Gerät ein Konto, das wäre ein eigenes Paket. |
| Dürfen Aufträge gestreute Wildbäume selbst fällen? | Ja; Stadtbäume und Bäume an Orten nie. |
| Gibt es in der öffentlichen Stadt ein Tagesmaß für Aufträge? | Erst nur die Obergrenzen oben, nach einer Probe neu entscheiden. |
| Neue Fassung der Spielstände (G3) und Datenschutztext (G6) | Beides einzeln vorlegen, bevor gebaut wird. |
