# Plan: Bahn planen und bauen wie in Captain of Industry

Stand: 31.12.2026. Noch nichts davon ist umgebaut. Der Plan ist so geschrieben, dass ihn ein Agent ohne Vorwissen paketweise abarbeiten kann.

## Genehmigt am 31.12.2026

Der Auftraggeber hat diesen Plan zum Bauen freigegeben. Wo weiter unten etwas anderes oder noch „offen“ steht, gilt dieser Abschnitt.

- Neue Gleise kosten Material, alte bleiben gratis.
- Das Gelände bleibt verändert, wenn man die Strecke abbaut.
- Vorerst keine Weichen und Signale: B9 wird nicht gebaut.
- B5 erst nach Gelände G7.
- Die Materialbestellung baut nur B6 (nicht noch einmal in Träger P9).
- Neue Speicherfassungen, Datenschutztexte und das Umstellen bestehender Stände werden weiterhin einzeln gefragt, sobald das Paket ansteht.

## 0. Vor dem Start lesen

- Repo-Regeln: `CLAUDE.md` (deutsch: Kommentare, Doku, Commits, Oberfläche; Bezeichner englisch). Befehle immer mit `corepack pnpm …`.
- Arbeit nur auf eigenem Zweig, nie direkt auf `main`; je Paket ein PR.
- Technik der Bahn: `docs/spiele/bahnplanung.md`. Gemeinsame Stadt: `docs/spiele/stadtwelt.md`. Fabrik: `docs/spiele/fabrik.md`. Gelände: `docs/spiele/gelaende-vertrag.md`.
- Die Bahn im Spiel: `#/welt/mutschelbach?fabrik=1&bahn=1` (braucht zwei Bauplätze mit je einem Lager).

## 1. Ziel

Man plant eine Strecke in wenigen Handgriffen: Anfang und Ende antippen, das Spiel schlägt den Verlauf vor, man passt ihn an. Die Planung steht zuerst als durchsichtige Strecke in der Welt. Dämme, Einschnitte und Rampen werden als Geländeaufträge von Arbeitern und Tieren ausgeführt. Das Material wird geliefert, erst dann liegt das Gleis und der Zug fährt.

## 2. Vergleich: Captain of Industry und unser Stand

| Thema | Captain of Industry | Bei uns heute |
|---|---|---|
| Verlegen | Werkzeug sucht selbst den besten Weg bis zum Zeiger, rastet an vorhandenen Gleisen ein | Jeder Punkt wird von Hand gesetzt; Einrasten nur neben Lagern (`dockAt`) |
| Bögen | 16 Richtungen, Halbmesser 14, 22 oder 30 Felder, Mindestbogen umschaltbar | Freie Richtung, Halbmesser fest 40 m (`RADIUS`) |
| Steigung | 1:8, 1:16 oder 1:24, größte Steigung umschaltbar | 4 %, mit Zahnstange 15 %; Höhe je Punkt in 0,5-m-Schritten |
| Höhe | Heben und Senken per Taste, Stützen bis Höhe 5 | Damm, Mauer, Brücke je Abschnitt |
| Gelände | Eigene Aufträge „Ebnen/Abbauen/Aufschütten“, die Bagger und Laster ausführen | Damm und Einschnitt sofort und kostenlos, nur als Bild darübergelegt (`earthwork`), der Boden bleibt |
| Planen ohne Bauen | Planungsmodus | Keiner: „Gleis bauen“ baut sofort |
| Material | Bauten bekommen Material angeliefert | Keines. `surveyTrack` rechnet den Preis (`cost`), niemand bezahlt ihn |
| Netz | Weichen, Signale, Bahnhöfe aus Modulen | Höchstens 4 einzelne Strecken von Lager zu Lager, keine Weichen |

Quellen: Entwicklertagebuch 45 (https://coigame.com/Blog/cd-45), Änderungen 0.7.0 (https://coigame.com/Changelog/0.7.0), Tagebuch 51 (https://coigame.com/Blog/cd-51), Tastenbelegung (https://coigame.com/Wiki/11/Key-bindings), Ebnen (https://coigame.com/Wiki/806/Terrain-leveling).
Nicht belegt: wie genau Gleisstücke im Original beliefert und gebaut werden und was der Planungsmodus im Einzelnen tut. Paket B4 und B6 sind unsere eigene Auslegung.

## 3. Stand im Code

| Datei | Inhalt |
|---|---|
| `packages/bahn/src/track.ts` | `Track` (Eingabe, Format 1, ganze cm), `validTrack` |
| `packages/bahn/src/geometry.ts` | `alignment`: Geraden und Bögen, ohne Winkelfunktionen |
| `packages/bahn/src/survey.ts` | `surveyTrack(track, {field, blocked})`: Meldungen, `targets` (neue Höhe je Rasterpunkt), `walled`, `earth`, `cost` |
| `packages/bahn/src/rules.ts`, `travel.ts` | Grenzen, Preise je 10 m, Fahrzeiten |
| `packages/fabrik-gelaende/src/rails.ts` | `Rail {track, from, to, line}`, `MAX_RAILS = 4`, `MAX_SHARED_POINTS = 40` |
| `packages/fabrik-gelaende/src/works.ts` | `saveRail`, `addRail`, `removeLine` |
| `packages/fabrik-gelaende/src/shared/{moves,factory,city,chronicle}.ts` | Zug `rail` in der gemeinsamen Stadt, Rechte, Zurücknehmen |
| `apps/web/src/console/bahn/` | `RailPanel` (Bedienfeld), `railModel` (`planRail`, `earthwork`), `railStore`, `RailLayer`, `railScene`, `railGuide` (Hilfesätze) |
| `apps/web/test/bahnFabrik.test.ts`, `bahnGruppe.test.ts`, `packages/bahn/test/` | Tests |

Waren für den Preis (`rail`, `sleeper`, `gravel`, `iron-gear`, `ashlar`) gibt es schon im Katalog (`packages/fabrik/src/catalog.ts`).

## 4. Entscheidungen

Fest:
- Strecken trassiert man selbst. Ein Vorschlag ist nur ein Entwurf, gebaut wird erst nach Bestätigung.
- Verkehr kostet kein Geld. (Baumaterial ist Ware, kein Geld.)
- Passt etwas nicht, kommt eine Meldung, keine stille Korrektur.

Offen (vor dem jeweiligen Paket klären; in Klammern die Empfehlung, mit der gebaut werden kann):
1. Kostet das Gleis Material? Betrifft B6. (Ja, für neue Strecken; alte bleiben kostenlos.)
2. Bleibt das Gelände verändert, wenn man die Strecke abbaut? Betrifft B5, B7. (Ja, wie in Captain of Industry.)
3. Weichen, gemeinsame Gleise, Signale? Betrifft B9. (Vorerst nein: Der Fabrikkern rechnet je Linie eine feste Fahrzeit und kennt keine Begegnungen.)

## 5. Nicht anfassen

- Gespeicherte Strecken: `brett-und-blatt:bahn:solo` je Gerät und der Eintrag `gleise` im Stand der gemeinsamen Stadt. Nichts umrechnen, löschen oder nachträglich bezahlen lassen. Neue Daten in neue, optionale Felder; `readRails` liest Altes unverändert.
- `Track`-Format 1: nur optionale Felder ergänzen.
- `packages/gelaende`: Stoffnummern und Formate (gehört zum Gelände-Plan).
- Ändert sich, wie die gemeinsame Stadt rechnet: `CITY_RULES` in `packages/fabrik-gelaende/src/stadt.ts` erhöhen. Ändert sich eine Regel des Fabrikkerns: auch `packages/fabrik/src/testing/oracle.ts` und `KERNEL_VERSION`.
- Rechnen bleibt auf allen Geräten gleich: ganze Zahlen, keine Winkelfunktionen, kein `Math.random`.
- Bedienung muss mit Finger, Maus, Tastatur und Controller gehen (gewöhnliche Knöpfe, mindestens 44 px).

## 6. Prüfen (für jedes Paket)

```
corepack pnpm install
corepack pnpm exec vitest run packages/bahn packages/fabrik-gelaende apps/web/test/bahnFabrik.test.ts apps/web/test/bahnGruppe.test.ts
corepack pnpm check
corepack pnpm --filter @brett-und-blatt/web dev   # #/welt/mutschelbach?fabrik=1&bahn=1
```

Im Browser ansehen: 390 × 844, 815 × 312 und 1280 × 800.

## 7. Schnittstellen zu den anderen Plänen

- **Geländeaufträge (Höhen, Rampen):** Plan `docs/plaene/fabrik/gelaende-auftraege.md`. Die Bahn baut kein eigenes Erdbauformat. Geplant ist in `packages/gelaende/src/order.ts` (noch nicht im Code): `TerrainOrder {id, origin: 'manual'|'rail'|'site', ref?, by, prio, paused, targets: {i,j,cm}[], walled: {i,j}[]}`. `targets` und `walled` aus `surveyTrack` gehen direkt hinein, Böschungen eingeschlossen; die Sollfläche muss rutschfest sein (`checkOrder`). `orderProgress(order, field)` liefert `{cutLeft, fillLeft, blocked, done}` in Einheiten (25 = 1 Ware), Toleranz 5 cm; `done` wird beim ersten Erreichen festgehalten, danach hält die Bahn die Punkte (`holds`). Aushub füllt zuerst den eigenen Damm. Gespeichert im Werkort; in der Stadt als Zug, den der Server mitrechnet. Vor dem Bauen den Stand im Code prüfen.
- **Anlieferung von Baustoffen:** Die Bahn liefert die Materialliste (`Survey.cost`) und den Lieferort (die Endlager). Gebraucht wird: Bestellung anlegen, gelieferte Menge je Ware abfragen, zurückziehen.
- **Lager und Linien, Fabrik-Oberfläche, Figurensicht:** Berührungen in `apps/web/src/console/fabrikGelaende/` (Werkzeug „Bahn“ dort meint Förderbänder) und in `works.ts`. Vor dem Ändern gemeinsamer Dateien `main` holen.

## 8. Arbeitspakete

Modell: **günstig** = klar umrissen, ein günstiges Modell reicht. **stark** = Entwurf, Rechenkern oder Server, starkes Modell.

Reihenfolge: B1 → B2; B3 und B4 unabhängig davon; B5 nach B4 und den Geländeaufträgen; B6 nach B4 und der Anlieferung; B7 nach B5 und B6; B8 nach B7; B9 nur nach Entscheidung 3.

### B1 Streckenvorschlag (stark)
- **Dateien:** neu `packages/bahn/src/suggest.ts`, `index.ts`, Test `packages/bahn/test/suggest.test.ts`.
- **Vorgehen:** `suggestTrack(site, start, end, {maxGrade, radius, maxPoints})` → `Track | null`. Suche (z. B. A* über ein grobes Raster von 8 bis 16 m mit 16 Richtungen, Kosten aus Länge, Erdmenge, Brücke; gesperrte Punkte meiden), danach auf wenige Knickpunkte ausdünnen und Höhen gleichmäßig verteilen. Deterministisch.
- **Fertig, wenn:** Für ebenes Land, Hang, Haus im Weg und Wasser hat `surveyTrack` des Vorschlags keine Meldungen; ohne Lösung kommt `null`; höchstens `MAX_SHARED_POINTS` Punkte; 500 m auf dem Testfeld unter 1 s.

### B2 „Ziel antippen“ in der Bedienung (günstig, nach B1)
- **Dateien:** `railStore.ts`, `RailPanel.tsx`, `railGuide.ts`.
- **Vorgehen:** Sind Anfang und Ende an zwei Lagern gesetzt, Knopf „Weg vorschlagen“; er ersetzt die Pflöcke (`store.replace`). Danach ändern wie bisher. Rechnet es spürbar lang, in einen Web-Worker.
- **Fertig, wenn:** Zwei Antipper, „Weg vorschlagen“, „Gleis bauen“ ergeben einen fahrenden Zug; Test in `bahnFabrik.test.ts`.

### B3 Bogen, Steigung, Einrasten (günstig)
- **Dateien:** `railModel.ts`, `railStore.ts`, `RailPanel.tsx`, `rail.css`.
- **Vorgehen:** Unter „Mehr“: Halbmesser 40/60/90 m je Strecke, größte Steigung 2/3/4 % (strenger prüfen als `TRACK_RULES.rail.grade`, nie lockerer; wirkt nur auf Meldungen und Vorschlag). Pflöcke rasten an Enden vorhandener Strecken ein. Tasten: Heben/Senken auch per E/Q nur, wenn die Welt die Tasten beim Abstecken nicht braucht.
- **Fertig, wenn:** Wahl ändert Verlauf bzw. Meldungen; alte Strecken zeigen sich unverändert.

### B4 Planung als eigener Zustand, „Geisterstrecke“ (stark für die Stadt, sonst günstig)
- **Dateien:** `rails.ts` (neu `RailPlan {track, from, to}` und `readRailPlans`), `railStore.ts` (Schlüssel `brett-und-blatt:bahnplan:<scope>`), `railScene.ts` (durchsichtig), `RailLayer.tsx`, `RailPanel.tsx`.
- **Vorgehen:** „Planung speichern“ legt die Strecke ab, ohne Linie und Gelände. Liste mit „Ändern“, „Verwerfen“, „Bauen“. `Rail` selbst bleibt, wie es ist. Zuerst nur allein; in der Stadt folgt B8.
- **Fertig, wenn:** Eine Planung übersteht das Neuladen, kein Zug fährt darauf, alte Speicherstände laden unverändert.

### B5 Erdbau als Geländeauftrag (stark, nach B4 und den Geländeaufträgen)
- **Dateien:** `railModel.ts`, `RailPanel.tsx`, `RailLayer.tsx`, Anschluss an das Paket des Gelände-Plans.
- **Vorgehen:** „Bauen“ einer Planung legt einen `TerrainOrder` mit `origin: 'rail'`, `ref` = Kennung der Planung, `targets` und `walled` an. Anzeige „Erde: x von y“ aus `orderProgress`. Erst bei `done` wird aus der Planung ein `Rail`, und die Bahn hält die Punkte (`holds`). „Verwerfen“ zieht den Auftrag zurück. `earthwork` bleibt nur für Strecken, die vor diesem Paket gebaut wurden (an fehlendem Feld erkennbar).
- **Fertig, wenn:** Der Boden ändert sich sichtbar nach und nach, das Gleis erscheint erst danach, alte Strecken sehen aus wie zuvor.

### B6 Materialliste und Anlieferung (stark, nach B4 und Anlieferung; Entscheidung 1)
- **Dateien:** `RailPanel.tsx`, `rails.ts`, `shared/factory.ts`, Anschluss an den Anlieferungs-Plan.
- **Vorgehen:** Vor dem Bauen die Liste aus `Survey.cost` zeigen (mit `warename`); geliefert wird in Fuhren an ein Endlager; Gleis erst bei voller Lieferung. Unbekannte Warenschlüssel sind ein Testfehler.
- **Fertig, wenn:** Ohne Material bleibt die Strecke Planung und sagt, was fehlt; mit Material wird sie gebaut und das Lager ist um genau die Menge leerer.

### B7 Abbauen (günstig, nach B5 und B6; Entscheidung 2)
- **Vorgehen:** „Abbauen“ gibt das gelieferte Material ins Endlager zurück (nur was tatsächlich bezahlt wurde; passt es nicht hinein, vorher sagen), Gelände bleibt.
- **Fertig, wenn:** Bauen und Abbauen lässt die Warenmenge unverändert, auch mehrfach (Test); alte, kostenlose Strecken geben nichts zurück.

### B8 Gemeinsame Stadt (stark, nach B7)
- **Dateien:** `shared/{moves,factory,city,chronicle}.ts`, `stadt.ts`, `bahnGruppe.test.ts`.
- **Vorgehen:** Neue Züge für Planen, Verwerfen, Bauen. Der Server rechnet Preis, Erdbau und Fahrzeit selbst aus `track` (heute kommt `travel` vom Gerät: nicht übernehmen). Rechte und Zurücknehmen wie bei `rail`. `CITY_RULES` erhöhen.
- **Offene Lücke (aus B7), gehört zu B8:** `shared/chronicle.ts` baut ein zurückgenommenes Gleis nur aus Strecke, Lagern, Ware und Fahrzeit neu, ohne Zusatzfelder; `Rail.delivered` ginge dabei verloren. Heute trägt kein Gleis einer Stadt das Feld. Bringt Träger P6 Material für Gleise in Städte, muss die Lücke **vorher** geschlossen sein. Befund als Test in `apps/web/test/bahnAltstand.test.ts`. **Geschlossen am 31.12.2026**, ebenso rechnet die Stadt die Fahrzeit selbst; der Rest folgte nach der Entscheidung „Planen, auch öffentlich“ (nächster Punkt).
- **Fertig, wenn:** Zwei Geräte sehen dieselbe Planung und denselben Baufortschritt; ein manipuliertes Gerät kann weder Preis noch Fahrzeit ändern; Zurücknehmen stellt Waren und Gleis her.

- **Rest gebaut am 31.12.2026, ausgeschaltet** (Schalter `stadt-gleisplan`, Chronik `2026-12-31-fabrik-bahn-b8b.md`, Regeln in `docs/spiele/stadtwelt.md`). **Nicht dabei:** wirklich gegrabener Boden. Die Stadt vermisst den Erdbau (geht die Strecke, wie viele Quader), zu sehen ist er aber weiter nur als Erdprofil über dem Gelände wie bisher. In Städten arbeitet noch niemand Geländeaufträge ab, und offenes Land geht dort nicht auf (`docs/spiele/stadtwelt.md`, „Geländeaufträge“).

- **Private Welten dazu** (31.12.2026, Entscheidung „Gilt überall“, Chronik `2026-12-31-fabrik-bahn-b8c.md`): derselbe Schalter, Regeln wie in der Klassenstadt.

#### Datenschutz: Vorschlag, noch nicht freigegeben

Vor dem Einschalten von `stadt-gleisplan` in `docs/datenschutz-stadtwelt.md` und wortgleich in `LegalTexts.tsx`, nach dem Satz „Die Kennung am Auftrag wird gelöscht, …“:

> „Planst du in der Stadt ein Gleis, speichert der Spieleserver die Strecke, bis das Gleis liegt oder die Planung verworfen ist. Die anderen sehen die Planung, aber nicht, von wem sie ist. In der **öffentlichen Stadt** merkt sich der Server dazu deine Kennung, damit nur du und der Betreiber sie bauen oder verwerfen können und die Träger nur dein Material holen. In der Klassenstadt steht an der Planung keine Kennung, und alle dürfen sie bauen oder verwerfen. Die Kennung an der Planung wird gelöscht, sobald das Gleis liegt oder die Planung verworfen ist, spätestens zusammen mit deinem Beutel; dann verschwindet auch die offene Planung. Wer ein Gleis geplant, gebaut oder verworfen hat und wann, steht wie alles andere rund 30 Tage im Protokoll.“

| Was je Person | Wo | Wie lange | Wer sieht es |
|---|---|---|---|
| Öffentlich: Kennung (8 Zeichen) an der offenen Planung, dazu Strecke, die beiden Lager, Ware und Bestellnummer | Stand der Stadt, Eintrag `gleisplaene` (`CityWork`, EU) | bis das Gleis liegt, die Planung verworfen oder der Beutel gelöscht ist, also spätestens 90 Tage nach dem letzten Besuch | in der App niemand; Besucher bekommen den Eintrag gar nicht. Die Geräte derer, die mitbauen, rechnen ihn mit (wie die Kennung am Bauwerk), der Betreiber könnte ihn technisch einsehen |
| Klasse: nichts an der Planung, nur Strecke, Lager, Ware und Bestellnummer | wie oben | bis das Gleis liegt oder die Planung verworfen ist | alle, die mitbauen, ohne Person |
| Protokoll zu Planen, Bauen und Verwerfen: Kennung, Uhrzeit, Feld (32 × 32 m), Strecke, Ware; beim Zurücknehmen und Abbauen auch das gelieferte Material | Tabelle `protokoll` (`CityWork`, EU) | rund 30 Tage, auch nach dem Löschen des Beutels oder dem Verlassen der Klasse | Klasse: Leitung und Mitleitung (nur wer, wie viele Stellen, wann zuletzt, welcher Ort); öffentlich: Betreiber |
| Der Zug selbst mit Kennung und Gerätenummer | Reihe der Handgriffe (`reihe`) | bis zur nächsten Sicherung, meist etwa eine Minute | die Geräte derer, die mitbauen |
| Gelöschtes in Sicherungen des Anbieters | Cloudflare | höchstens 30 weitere Tage | niemand in der App |

Am fertigen Gleis steht keine Kennung. Wem es gehört, folgt wie bisher aus dem Lager am Anfang.

Ebenso vor dem Einschalten in `docs/datenschutz-freundeswelt.md` und wortgleich in `LegalTexts.tsx`, nach dem Satz „Damit niemand auf Dauer etwas kaputt machen kann, …“:

> „Plant ihr in der privaten Welt ein Gleis, speichert der Spieleserver die Strecke, bis das Gleis liegt oder die Planung verworfen ist. An der Planung steht keine Kennung, und alle in der Welt dürfen sie bauen oder verwerfen. Wer ein Gleis geplant, gebaut oder verworfen hat und wann, steht wie alles andere rund 30 Tage im Protokoll.“

### B9 Verlängern und Abzweigen (stark, erst nach Entscheidung 3)
Nicht beginnen, bevor entschieden ist. Ohne Kernänderung möglich wäre nur: eine vorhandene Strecke am Ende verlängern (als neue Fassung derselben Strecke).

### Zu jedem Paket, das man beim Spielen merkt
Text unter `content/neuigkeiten/` (Format in der README dort), Absatz in `docs/spiele/bahnplanung.md`, Chronikdatei unter `docs/chronik/`. Neue Hilfesätze in `railGuide.ts` zusätzlich in die Satzliste in `bahnplanung.md` (sie werden eingesprochen).
