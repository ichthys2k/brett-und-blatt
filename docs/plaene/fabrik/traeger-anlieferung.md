# Plan: Baustoffe werden von Trägern und Lasttieren zur Baustelle gebracht

Stand: 31.12.2026. Noch nichts gebaut. Dieser Plan ist so geschrieben, dass ihn jemand ohne Vorwissen abarbeiten kann. Vorher lesen: [`CLAUDE.md`](../../../CLAUDE.md) (Regeln, Werkzeuge) und [`docs/spiele/fabrik.md`](../../spiele/fabrik.md) (Abschnitte „Baukosten“, „Verkehr“, „Fabrik in der offenen Welt“). Nachbarplan mit derselben Arbeiter-Logik: [`gelaende-auftraege.md`](gelaende-auftraege.md).

## Genehmigt am 31.12.2026

Der Auftraggeber hat diesen Plan zum Bauen freigegeben. Wo weiter unten etwas anderes oder noch „offen“ steht, gilt dieser Abschnitt.

- Lasttier-Stufen: zuerst 1, 3, 4 und 6 (Träger, Esel, Esel mit Anhänger, Ochsenkarren). Riesenameise und Kippkäfer sind gestrichen.
- Arbeiter hängen nicht an einem Bauplatz: 2 Träger und 2 Tiere je 128-m-Umkreis, mehr mit Lagerhäusern (ersetzt „je Bauplatz“ in O2).
- Arbeitsorte sind Punkte der Welt, nicht Plätze. Das wird in P1 gemeinsam mit Gelände G1 festgelegt.
- Was man im Beutel hat, liegt sofort auf der Baustelle.
- Anlieferung zuerst in eigenen Fabriken erproben, Städte später.
- Baustellen werden auch während der Abwesenheit fertig, wenn alles da ist. Erdarbeiten vorerst nicht.
- Das Baulager zeigt sich nur, wenn dort etwas liegt, als Stapel ohne Bezug zur Platzkante (ersetzt Festlegung 7).
- P9 schließt nur die Arbeiter an Geländeaufträge und Großprojekte an. Boden, Haufen und Ziele baut Gelände G5, die Materialbestellung der Bahn baut allein Bahn B6.
- `openWork` liefert das Feld `material` (kommt aus Gelände G1).
- Neue Speicherfassungen, Datenschutztexte und das Umstellen bestehender Stände werden weiterhin einzeln gefragt, sobald das Paket ansteht.

## 1. Ziel

Wer in der Fabrik im Gelände ein Gebäude setzt, das Baustoffe kostet, bekommt zuerst eine **Baustelle**. Träger und Lasttiere holen die Baustoffe aus Baulager und Lagern und bringen sie hin, sichtbar auf dem Boden. Erst wenn alles da ist, steht das Gebäude. Vorbild: Captain of Industry. Dasselbe Arbeiter-System führt später auch die Geländeaufträge (Graben, Aufschütten) und den Bahnbau.

## 2. Heutiger Stand

| Was | Wo |
|---|---|
| Preise, Bezahlen beim Bauen (Baulager `site.stock` → Beutel → Lager, sofort) | `packages/fabrik-gelaende/src/shared/cost.ts` (`priceOf`, `lacking`, `charge`, `refund`, `withdraw`) |
| Gemeinsame Züge (Mehrspieler, deterministisch) | `packages/fabrik-gelaende/src/shared/factory.ts` (`applyMove`, `advanceTo`, `putFactory`, `openFactory`), `moves.ts` |
| Alleinspiel baut an `applyMove` vorbei | `apps/web/src/console/fabrikGelaende/runner.ts` (`build`, `paid`, `turn`) |
| Platz, Bauprüfung, gesperrte Felder, Ebnen | `packages/fabrik-gelaende/src/hill.ts` (`plot`, `foresee`, `build`, `settle`) |
| Alle Plätze, Linien | `packages/fabrik-gelaende/src/works.ts` |
| Spielstand (Zusatzeinträge wie `projekte`, `vorrat`, `erbauer`) | `packages/fabrik-gelaende/src/save.ts` |
| Vorbild für „Baustelle außerhalb des Rechenkerns“ | `packages/fabrik-gelaende/src/projects.ts`, `projectWork.ts` (Großprojekte) |
| Öffentliche Stadt: nur Eigenes nutzen | `shared/city.ts` (`touchesOthers`), `shares.ts`, `shared/chronicle.ts` (Protokoll) |
| Träger, Esel, Ochsenwagen als Bild | `apps/web/src/console/fabrikGelaende/carriers.ts`, `carrierScene.ts` |
| Fahrzeugwerte (Träger 5 Waren, Esel 10) | `packages/fabrik/src/lines.ts` (`VEHICLE_LOADS`) |

Esel und Träger gibt es heute nur auf **Linien** von Lager zu Lager. Baustellen und freie Arbeiter gibt es nicht.

## 3. Festlegungen

1. **Kein Umbau am Rechenkern** `packages/fabrik`. Baustellen und Fuhren liegen als eigene Schicht in `packages/fabrik-gelaende` (wie die Großprojekte). `KERNEL_VERSION` bleibt.
2. **Alles ganzzahlig und im Takt** (20 Takte je Sekunde), keine Uhr, kein Zufall, keine Wurzeln oder Winkel. Geräte und Server rechnen mit und müssen gleich herauskommen.
3. Nur Gebäude mit Preis werden Baustellen. Kostenloses (Bahnen, Wellen, Gräben, Weichen, Lager, Ziel, Holzplatz) steht wie heute sofort. So kann man sich nie festbauen.
4. Die Baustelle **sperrt ihre Felder** (in `Hill.plot()` und `foresee` wie die Halden über `blocked`). Geebnet und in den Kern gesetzt wird erst beim Fertigwerden (`Hill.build`).
5. **Die Regel hängt am Spielstand**, nicht an der Adresse: neuer Eintrag `anlieferung: '1'` im gesicherten Stand. Ohne ihn bleibt alles wie heute. Zum Ausprobieren setzt `?anlieferung=1` den Eintrag nur beim Anlegen eines eigenen neuen Stands. Bestehende Stände werden nicht umgestellt, ohne dass der Auftraggeber zustimmt.
6. Fuhren holen aus denselben Quellen, aus denen bezahlt wird. Solange es nur den eigenen Bauplatz gibt: dessen Baulager und Lager. Kommt Paket E5 aus [`grundriss.md`](grundriss.md) (Bezahlen aus Lagern bis 128 m, auch über Platzränder), gilt dieselbe Reichweite für die Fuhren; `Ort.area` ist dafür schon vorgesehen, die Weglänge wird dann in Weltkoordinaten gerechnet. Weiter Entferntes kommt wie heute über Linien.
7. Das Baulager bekommt eine sichtbare Stelle (Mitte der unteren Kante der Baufläche, berechnet, nicht gespeichert). Dort holen die Träger ab, was in `site.stock` liegt.
8. Die Tierart ist nur Darstellung: eine Tabelle in der Web-App, die Regeln kennen nur „Träger“ (5 Waren) und „Lasttier“ (10 Waren). So lässt sich das Tier jederzeit tauschen.

### Datenmodell (Vorschlag)

```ts
// packages/fabrik-gelaende/src/baustellen.ts
interface Baustelle { id: number; type: number; at: number; ware: number; recipe?: number; da: number[] /* je Ware */; owner: string /* leer außer öffentlich */ }

// packages/fabrik-gelaende/src/fuhren.ts
type Ort = { area: number; i: number; j: number };          // Rasterpunkt aus packages/gelaende (2 m)
type Last = { ware: number } | { material: MaterialId };    // Menge in Einheiten: 25 = 1 Ware
interface Auftrag { id: number; art: 'tragen' | 'arbeiten'; von: Ort; nach: Ort; last: Last; menge: number; prio: number }
interface Arbeiter { id: number; art: 'traeger' | 'lasttier'; area: number; auftrag: number | null; ab: number; an: number; laedt: number /* Menge unterwegs */ }
```

Achtung: `(tx, tz)` heißt im Code schon die 64-m-Kachel, deshalb `(i, j)`. Erde hat keine Fabrikware, darum `material`.

**Zuteiler** (reine Funktion, einmal je Sekunde in `advanceTo` und im Alleinspiel): freie Arbeiter in Reihenfolge ihrer Nummer nehmen den offenen Auftrag mit höchster Priorität, dann kleinster Nummer. Weg in Feldern `max(dx,dy) + min(dx,dy) / 2` (abgerundet), Takte je Feld: 12 (Startwert), dazu Ladezeit aus `VEHICLE_LOADS`. Die Ware verlässt die Quelle beim Abholen und zählt bis zur Ankunft bei der Fuhre. **Immer gilt: Quelle + unterwegs + Baustelle = gleich viel.**

**Bestellungen** (für Bahn, Großprojekte und andere, die nur Material brauchen): `bestelle(ziel: Ort, waren: Record<WareKey, number>) → id`, `geliefert(id) → Record<WareKey, number>`, `ziehZurueck(id)` (Geliefertes und Unterwegs gehen ins Baulager). Eine Baustelle ist selbst eine solche Bestellung; sie wird also einmal gebaut (P1/P2). Der Bahnplan ([`bahn.md`](bahn.md), Paket B6) liefert die Liste aus `Survey.cost` (`rail`, `sleeper`, `gravel`, `iron-gear`, `ashlar`) und das Endlager als Lieferort.

**Schnittstelle zum Geländeplan:** Der Geländeplan liefert `openWork(order, field) → { kind: 'dig' | 'dump', i, j, material?, units }[]` in fester Reihenfolge. `dig` ist ein Auftrag `arbeiten` (Arbeiter verweilt am Punkt, der Stich läuft als vorhandener `TerrainCommand`, der Aushub liegt als Haufen am Feldrand und ist danach Quelle). `dump` heißt: erst `tragen` zum Punkt, dann `arbeiten`. Arbeiter, Wege und Zuteilung gehören diesem Plan, die Geländeaufträge dem anderen.

## 3a. Stufen der Lasttiere (Vorschlag)

Wunsch des Auftraggebers: mehrere Stufen, etwa ein Esel, der später einen Anhänger bekommt. Alle Werte sind Startwerte; Traglast in Waren je Fuhre.

| Nr. | Stufe | Traglast | Tempo Wiese / Weg | frei durch |
|---|---|---|---|---|
| 1 | Träger mit Kiepe | 5 | mittel / mittel | von Anfang an |
| 2 | Packziege | 7 | mittel / mittel, klettert | Holz |
| 3 | Esel | 10 | mittel / schnell | Bretter |
| 4 | Esel mit Anhänger | 20 | langsam / schnell | Bretter, Zahnräder |
| 5 | Maultier mit Planwagen | 28 | langsam / schnell | Zahnräder, Schotterweg |
| 6 | Ochsenkarren | 40 | sehr langsam / langsam | Quader, Zahnräder |
| 9 | Doppelgespann mit zwei Wagen | 60 | nur auf Wegen | Pflasterstraße |
| 10 | Elefant | 80 | langsam / mittel | Handel mit Fernländern |

Die Stufen sind eine Tabelle in `packages/fabrik-gelaende/src/fuhren.ts` (Traglast, Takte je Feld auf Wiese und Weg, Ladezeit, Preis); nie umsortieren, Nummern stehen im Spielstand. Das ersetzt Festlegung 8 (nur zwei Arten) und gehört von Anfang an in P1. Freischalten und Aufwerten ist ein neues Paket **P10** (braucht P4 und P5, stark): neuer Zug `{k:'upgrade'}` (Rechte in `shared/city.ts`, Eintrag in `shared/chronicle.ts`), Preis über `cost.ts`, Figuren je Stufe wie in P7. **Entschieden:** Erste Lieferung sind die Stufen 1, 3, 4 und 6 (Träger, Esel, Esel mit Anhänger, Ochsenkarren). Riesenameise und Kippkäfer sind gestrichen. Die Nummern 2, 5, 7, 8, 9 und 10 werden in der Tabelle freigehalten. Stufen, die Wege oder Gelände brauchen (5, 9), hängen an `RoadNet` bzw. den Geländeaufträgen. Nutzen Linien später dieselben Tiere, werden sie in `VEHICLE_LOADS` nur **hinten angehängt** (dann im Kern, mit Versionsregel). Figuren je Fuhre aus höchstens einem zusätzlichen Zeichenaufruf je Art.

## 4. Offene Fragen (für den Auftraggeber)

| | Frage | Vorschlag |
|---|---|---|
| O1 | **Entschieden (31.12.2026):** zuerst die Stufen 1, 3, 4 und 6 | 2, 5, 9, 10 bleiben Ideen für später |
| O2 | Wie viele Arbeiter je Bauplatz? | 2 Träger und 2 Lasttiere; später je Stapelplatz oder Lagerhaus ein Lasttier mehr (kein neues Gebäude nötig) |
| O3 | Was passiert mit dem Beutel des Kindes? | Was man selbst dabeihat, liegt beim Setzen sofort auf der Baustelle; nur der Rest wird gebracht |
| O4 | Gilt die Anlieferung auch in Klassenstädten und der öffentlichen Stadt? | Erst in eigenen Fabriken und privaten Welten erproben, dann Städte |
| O5 | Darf ein bestehender Stand umgestellt werden? Fertige Gebäude bleiben dabei stehen. | Erst fragen, wenn die Probe gefällt |
| O6 | Geht es während der Abwesenheit weiter? | Ja: Beim Wiederkommen (mehr als 1 Minute weg) wird jede Baustelle fertig, für die alles da ist, ohne die Wege nachzurechnen |

Bis zur Antwort gelten die Vorschläge; O4 und O5 nicht ohne Antwort umsetzen.

## 5. Arbeitspakete

Ein Zweig, möglichst ein PR nach P5, danach je Paket. „günstig“ = kleines Modell reicht, „stark“ = starkes Modell nötig (Determinismus, Spielstand, Mehrspieler).

Prüfbefehl für alle Pakete (**F**):

```
corepack pnpm typecheck
corepack pnpm exec vitest run packages/fabrik-gelaende apps/web/test/fabrik
```

| Paket | braucht | Modell |
|---|---|---|
| P1 Zuteiler | – | stark |
| P2 Baustellen | P1 | stark |
| P3 Spielstand | P2 | stark |
| P4 Alleinspiel und Zurück | P3 | stark |
| P5 Bild und Anzeige | P2 | günstig |
| P6 Städte und private Welten | P3, O4 | stark |
| P7 Lasttier-Figuren (Stufen 1, 3, 4, 6) | P5 | günstig |
| P10 Stufen freischalten | P4, P5 | stark |
| P8 Starthilfe, Texte, Doku | P4, P5 | günstig |
| P9 Anschluss Gelände, Bahn, Großprojekte | P4, Geländeplan | stark |

**P1 Zuteiler.** Neu: `src/fuhren.ts`, `test/fuhren.test.ts`. Reine Funktionen ohne `Hill`: Aufträge, Arbeiter, `verteile(tick, quellen, ziele)`. Fertig, wenn Tests zeigen: feste Reihenfolge; Mengenbilanz über 10 000 Takte mit zufälligen Aufträgen; gleiches Ergebnis, egal ob in 1er- oder 500er-Schritten gerechnet; Abbrechen eines Auftrags gibt die Last an die Quelle zurück.

**P2 Baustellen.** Neu: `src/baustellen.ts`. Ändern: `hill.ts` (Felder sperren, `Hill.baustellen`), `shared/factory.ts` (Zug `house` legt bei Stand mit `anlieferung` und Preis > 0 eine Baustelle an; `demolish` bricht sie ab und legt Geliefertes ins Baulager; `advanceTo` ruft den Zuteiler; fertige Baustelle → `hill.build`). Geht `hill.build` dann nicht, bleibt die Baustelle mit Grund stehen. Fertig, wenn: Haus setzen, warten, Haus steht und Vorrat ist genau um den Preis kleiner; ohne Vorrat wartet die Baustelle; zwei Geräte (zwei `SharedFactory`, gleiche Züge) haben dieselbe `factoryChecksum`; die Prüfsumme enthält Baustellen und Fuhren; ohne Eintrag `anlieferung` ändern sich bestehende Tests nicht.

**P3 Spielstand.** Ändern: `save.ts` (Einträge `anlieferung`, `baustellen`, `fuhren`; Unlesbares darf den Stand nie unladbar machen), Nachholen bei Abwesenheit (O6), `plotsOf`/`withoutPlot` beachten (Platznummern rücken auf). Prüfen, ob eine ältere App die neuen Einträge beim Sichern verlöre; wenn ja, muss sie den Stand als `newer` ablehnen. Fertig, wenn: Sichern und Laden mitten in einer Fuhre ergibt dieselbe Prüfsumme wie ohne Unterbrechung; alte Test-Stände laden unverändert.

**P4 Alleinspiel und Zurück.** Ändern: `runner.ts` (nutzt dieselbe Funktion wie `applyMove`, rechnet den Zuteiler in `advance`), `soloFactory.ts`, `?anlieferung=1` beim Anlegen. „Zurück“ auf eine offene Baustelle bricht sie ab, „Vor“ legt sie neu an; „Beutel abladen“ und O3. Fertig, wenn ein Test in `apps/web/test/fabrikAnlieferung.test.ts` Setzen, Abbrechen, Zurück, Vor und Fertigwerden mit Mengenbilanz zeigt.

**P5 Bild und Anzeige.** Neu: `apps/web/src/console/fabrikGelaende/buildScene.ts` (Gerüst, Stapel wächst mit dem Gelieferten; alles instanziert, höchstens 3 zusätzliche Zeichenaufrufe). Ändern: `carriers.ts` (Arbeiter aus den Fuhren, wartende am Baulager; gemeinsame Obergrenze `MOST_CARRIERS` bleibt), `HillBuild.tsx` (Karte beim Antippen: „Holz 6 von 10“, Grund, falls nichts kommt, z. B. „Es fehlt Kalkstein im Lager“, Knöpfe „Zuerst bauen“ und „Abbrechen“; „Zuerst bauen“ ist ein neuer Zug `{k:'rush'}` in `moves.ts` und `factory.ts`, mit Rechten in `city.ts`). Wenig Text, Ziele ab 44 px, mit Steuerkreuz und A bedienbar. Fertig, wenn im Browser gesehen (auch 815 × 312) und `corepack pnpm build && node scripts/konsole-gesamtprobe.mjs` grün.

**P6 Städte und private Welten.** Ändern: `shared/city.ts` (öffentlich: nur eigene Baustelle abbrechen; Fuhren nehmen nur den Anteil und die Lager der Person, die gebaut hat, über `shares.during`), `shared/chronicle.ts` (Baustelle ins Protokoll, Leitung kann zurücknehmen), `stadt.ts` (`CITY_RULES` erhöhen). Neue Angaben je Person decken die Datenschutztexte evtl. nicht: vor dem Einschalten `docs/datenschutz-stadtwelt.md` vergleichen und fragen. Prüfen: F, `corepack pnpm exec vitest run apps/server`, lokaler Server (`corepack pnpm --filter @brett-und-blatt/server dev`) und `STADT_SERVER=http://127.0.0.1:8787 corepack pnpm exec vitest run apps/web/test/cityLive.test.ts` (wird ohne Variable still übersprungen).

**P7 Lasttier-Figuren.** Ändern: `carrierScene.ts`: Tabelle „Lasttier → Körper“, neue Körperfunktion aus `Koerper.quader` wie `donkey()`, laufende Beine wie bei den anderen. Nicht für Linien-Esel ändern. Fertig, wenn Bildschirmfoto von nah und von oben.

**P8 Starthilfe, Texte, Doku.** `guide.ts`/`useFactoryGuide.tsx`: Schritte zählen erst, wenn das Gebäude steht; ein neuer Satz „Die Träger bringen jetzt alles hin.“ Geänderte Sätze brauchen neue Vorlese-Aufnahmen (nicht selbst erzeugen, Liste melden). Doku `docs/spiele/fabrik.md`, Neuigkeit unter `content/neuigkeiten/`, Chronik unter `docs/chronik/`. Danach `corepack pnpm check`.

**P9 Anschluss.** Aufträge `arbeiten` und Haufen als Quelle für die Geländeaufträge; Bestellungen der Bahn (Paket B6 in `bahn.md`); Großprojekte als Ziel (ersetzt nicht den Knopf „Aus dem Vorrat bringen“). Jeder Anschluss eigener PR, Abstimmung über die Typen aus Abschnitt 3.

**Satzvorschlag für `docs/datenschutz-stadtwelt.md` (vor dem Einschalten von `stadt-anlieferung`, noch nicht freigegeben):** „Solange eine Baustelle in der öffentlichen Stadt offen ist, merkt sich die Stadt, wer sie gesetzt hat: Nur diese Person und die Leitung können sie abbrechen, und die Träger holen nur ihr Material. Löschst du deinen Beutel, verschwinden deine offenen Baustellen.“

## 6. Nicht anfassen

- `packages/fabrik` (Kern, `src/testing/oracle.ts`, `KERNEL_VERSION`), Reihenfolge von `VEHICLE_LOADS`.
- Gespeicherte Stände und Bauten von Kindern: nie umstellen oder löschen ohne ausdrückliches Ja.
- Freigabe-Schalter (`apps/server/wrangler.jsonc`), Datenschutztexte.
- Echazwerk-Spielstufen und Tüftelwerkstatt (`apps/web/src/console/echazwerk/`, nur `Koerper` mitbenutzen).
- Plätze in `DigArea.jobs` (stehen in Spielständen).

## 7. Risiken

- **Mehrspieler läuft auseinander**, wenn irgendwo mit Kommazahlen oder Gerätezeit verteilt wird. Die Prüfsummen-Tests aus P1 und P2 sind Pflicht.
- **Schwache Geräte** (Fire-Tablet): keine Wegsuche in der ersten Fassung, Figuren instanziert, Zuteiler nur einmal je Sekunde. Figuren gehen darum vorerst geradeaus, auch durch Häuser; Wege über Straßen (`RoadNet` in `packages/bahn`) sind eine spätere Stufe.
- **Spielfluss:** Warten darf Kinder nicht ausbremsen. Startwerte so wählen, dass ein kleines Haus in unter 30 Sekunden steht; mit Kindern erproben (nicht geschehen).
