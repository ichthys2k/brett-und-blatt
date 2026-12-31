# Fabrik: aufgeräumte Bau-Oberfläche und erklärte Gebäude

Plan, noch nichts umgebaut. Geschrieben so, dass ihn eine KI ohne Vorwissen abarbeiten kann. Vorher `CLAUDE.md` lesen (Sprache: Code englisch; Kommentare, Doku und Oberfläche deutsch; `corepack pnpm …`).

## Genehmigt am 31.12.2026

Der Auftraggeber hat diesen Plan zum Bauen freigegeben. Wo weiter unten etwas anderes oder noch „offen“ steht, gilt dieser Abschnitt.

- Der Katalog schließt nach der Wahl eines Hauses.
- Die acht Gruppen werden erst nach einem Test mit Kindern zu fünf zusammengelegt.
- Statuslampe über stehenden Häusern (P6): ja, aber zuletzt und nur, wenn die Messung passt.
- `HillBuild.tsx` nacheinander zusammenführen: Überall E1, dann P2 bis P4, dann Figurensicht 4, dann Träger P5.

## Ziel

Auf Tablet und Handy bleibt beim Bauen der größte Teil des Bildschirms Spielfläche. Zu jedem Haus und jedem Werkzeug steht in kurzen Worten: Was macht es, was braucht es, was stellt es her, was kostet es. Spielende sind auch jüngere Kinder.

## Heutiger Stand

Adressen: Probe ohne Server `#/fabrik-gelaende` (gleiche Bauleiste), in der offenen Welt `#/welt/mutschelbach?fabrik=1`.

Gemessen in der Probe (Anteil des Bildschirms, den Bedienelemente verdecken; Raster aus `elementFromPoint` alle 12 px):

| Größe | Ansehen | Werkzeug „Haus“ |
|---|---|---|
| 1180 × 820 (Tablet quer) | 12 % | 29 % |
| 820 × 1180 (Tablet hoch) | 7 % | 25 % |
| 815 × 312 (Handy quer) | 24 % | 46 % |
| 390 × 844 (Handy hoch) | 20 % | 66 % |

In der offenen Welt kommt die Karte der Starthilfe oben dazu (nicht mitgemessen).

Befunde:

1. Die Häuserliste bleibt beim Setzen offen und liegt mitten über dem Bauplatz.
2. Bis 420 px Höhe blendet `hillFactory.css` die Zeile `.hfa-rezept` aus. Gerade auf dem Handy quer gibt es also gar keine Beschreibung.
3. Die Zeile zeigt nur „rein wird zu raus“: keine Rate, keine Kraft, nicht, wofür das Erzeugnis gebraucht wird. Werkzeuge und Werkstätten haben keine Erklärung.
4. Oben stehen dauerhaft bis zu vier Textkästen (Meldung, Stand, Siedlung, Großprojekt) und der Vorrat.
5. Handy hoch: Gruppennamen und Bilder der Gruppenknöpfe überschneiden sich.

Dateien (alle in `apps/web/src/console/fabrikGelaende/`):

- `BuildBar.tsx`: `HOUSE_GROUPS` (8 Gruppen), `DOES` (Sätze für Häuser ohne Rezept), `HousePicker`, `PriceLine`, `ToolRow`.
- `HillBuild.tsx`: `useHillBuild`; der Rückgabeblock (`signs`, `tools`) ordnet alles an.
- `WorldBuild.tsx` (Rahmen in der Welt), `hillFactory.css`, `sticker.tsx` (Bilder), `Supply.tsx`, `Soil.tsx`, `RecipeRow.tsx`, `Transport.tsx`, `Settlement.tsx`, `Found.tsx`.
- Daten: `packages/fabrik/src/catalog.ts` (`BUILDINGS`, `RECIPES`, `WARES`; 20 Takte je Sekunde, 1200 je Minute), `packages/fabrik/src/fold.ts` (`loadOf`: Kraftbedarf), `packages/fabrik-gelaende/src/shared/cost.ts` (`priceOf`: Preis im Gelände).

## Vorbilder (Recherche)

| Spiel | Gut gelöst | Kritik |
|---|---|---|
| [Anno 117](https://news.ubisoft.com/en-us/article/2FfSSEUp1jtg9isC9NxowP/anno-117-pax-romana-accessibility-spotlight) | Radialmenüs mit wählbarer Größe, anheftbare Infofenster, fünf Textgrößen | gleichartige weiße Symbole, kleine Schrift, Zahlen unerklärt ([Forum](https://steamcommunity.com/app/3274580/discussions/0/604166319349331285/)) |
| [Anno 1800](https://pcgamer.com/anno-1800s-clean-easy-to-use-interface-masks-a-fiendishly-compulsive-city-builder) | die Welt zeigt beim Setzen, was passt (Häkchen, Reichweite) | Konsolen-Menüs teils verschachtelt ([Test](https://butwhytho.net/2023/03/review-anno-1800-console-edition/)) |
| [Factorio](https://factorio.com/blog/post/fff-397) | Nachschlagewerk mit Zutaten und „wird gebraucht für“, [gruppierte Tooltips](https://cf-www.factorio.com/blog/post/fff-318), [Warnsymbol am Objekt](https://wiki.factorio.com/Alerts) | für Kinder sehr dicht |
| [Satisfactory](https://satisfactory.wiki.gg/wiki/Indicator_Light) | Statuslampe am Gebäude in drei Farben, Teile je Minute, im Baumenü nur fehlende Kosten | Meinungen zu Radialmenüs geteilt |

Zu Touch-Bedienung bei rund 312 px Höhe fand sich keine Quelle; die Regeln unten sind eine Übertragung.

## Entscheidungen (Vorschlag)

1. **In Ruhe nur eine Werkzeugzeile** unten, oben eine Zeile für Meldungen und der zugeklappte Vorrat.
2. **Katalog nur auf Wunsch.** „Haus“ öffnet ihn, die Wahl schließt ihn. Beim Setzen bleibt ein kleines Kärtchen „Gewählt“ (Bild, Name, Preis, was fehlt, Knopf „Info“, Knopf „anderes Haus“).
3. **Lage des Katalogs:** quer als Spalte rechts (höchstens 40 % der Breite), hoch als Blatt unten (höchstens 50 % der Höhe), Liste rollt darin.
4. **Info-Karte je Haus**, immer in dieser Reihenfolge: Name · ein Satz · braucht → macht (Bild, Menge je Minute) · kostet · Kraft · Größe · „wird gebraucht für“ und „kommt von“ (antippbar).
5. **Fehlendes in Worten** („Dir fehlen 3 Bretter“), nie nur Farbe.
6. **Nur ein Blatt zugleich** (Katalog, Info, Karte eines stehenden Hauses).
7. Kein Radialmenü, keine Suche: die Gruppen reichen.
8. Ziele ab 44 px, Schrift ab 13 px, alles mit Steuerkreuz und A erreichbar.

Zielwerte: bei 815 × 312 und 390 × 844 höchstens **20 %** verdeckt beim Setzen, bei 1180 × 820 höchstens **15 %**.

## Offene Fragen (nur ansehen, nicht blockierend)

- Katalog nach der Wahl zu (Vorschlag) oder offen lassen, bis man aufs Feld tippt?
- Sollen die acht Gruppen zu fünf zusammengelegt werden? Vorschlag: erst nach einem Kindertest.
- Statuslampe über stehenden Häusern (Paket P6): gewünscht? Sie kostet Leistung auf schwachen Geräten.

## Abgrenzung zum Bauen aus der Figurensicht (`figurensicht.md`)

- Dieser Plan: `BuildBar.tsx`, `sticker.tsx`, `Supply/Soil/Transport/Settlement/Found.tsx`, neue Infodateien, `hillFactory.css`, in `HillBuild.tsx` **nur der Rückgabeblock**.
- Figurensicht: Kamera, Zielen, Vorschau, `HillStage.tsx`, `../echazwerk/BauZeiger.tsx`, `../echazwerk/steuerung.ts`, `WorldBuild.tsx`, in `HillBuild.tsx` die Logik (`choose`, `use`, `act`); eigene CSS-Datei.
- Der Knopf, der den Katalog öffnet, bekommt das Attribut **`data-katalog`** (die Figurensicht klickt ihn mit Q bzw. Y).
- In der Figurensicht darf die Werkzeugzeile die Touch-Zonen der Welt nicht überlappen.

## Nicht anfassen

- Keine Regeln, Preise, Rezepte oder Nummern in `packages/fabrik` und `packages/fabrik-gelaende` (sonst müssten `KERNEL_VERSION`, `CATALOG_VERSION` oder `CITY_RULES` steigen). Keine Speicherstände, kein Server.
- Die Namen in `data-knopf="…"` und `data-testid="hill-…"` bleiben: Die Starthilfe lässt Knöpfe darüber wackeln (Ende von `hillFactory.css`, `[data-schritt]`).
- `useHillBuild` setzt mit Tasten oder Controller den Fokus auf `.hfa-liste [aria-pressed="true"]`. Das muss weiter gehen.
- Keine neuen Zoom- oder Rückfragefenster: `askConfirm`/`askAlert`, `KnsDialog` aus `packages/ui`.
- Keine neuen 3D-Objekte oder Animationen ohne Messung (schwache Tablets).

## Arbeitspakete

Reihenfolge: P0 → P1 → P2 → P3 → P4 → P5; P6 nur nach Zustimmung. P1 kann neben P0 laufen.

### P0 Messprobe (günstiges Modell)
- Neu: `scripts/fabrik-ui-probe.mjs`. Playwright (Browser über `RAUCHTEST_CHROMIUM` wie in `scripts/schach-probe.mjs`), Seite `#/fabrik-gelaende` am laufenden Dev-Server, vier Größen mit `hasTouch`, Zustände „Ansehen“ und nach Klick auf `[data-knopf="haus"]`; je Zustand Bildschirmfoto und verdeckter Anteil (alles, was nicht `canvas` oder `.hill-flaeche` ist).
- Prüfen: `corepack pnpm --filter @brett-und-blatt/web dev`, dann `node scripts/fabrik-ui-probe.mjs`.
- Fertig: Ausgabe entspricht etwa der Tabelle oben.

### P1 Gebäudeinfos als Daten (günstiges Modell, Texte gegenlesen)
- Neu: `apps/web/src/console/fabrikGelaende/buildingInfo.ts`, `apps/web/test/fabrikInfo.test.ts`.
- `infoFor(type, recipe?)` liefert `{ name, sentence, inputs, outputs, cost, power, size, usedBy, madeBy }`. Rate je Minute = Menge × 1200 / `ticks`; bei Farmen (`herd`) „je Tier“ bzw. „je Feld“; `spoil` beachten (zweites Erzeugnis nur jedes vierte Mal); Kraft aus `type.load`, sonst 2 bei Rezepten mit Zutaten, Antriebe aus `type.drive.points`; `usedBy`/`madeBy` aus `RECIPES` ohne `retired`; Preis aus `priceOf`.
- `sentence`: ein handgeschriebener Satz (höchstens 90 Zeichen, Wortschatz Klasse 3) für **jeden** Schlüssel in `HOUSE_GROUPS`; die Sätze aus `DOES` übernehmen. Zum Nachprüfen, was ein Haus tut: `explain` in `packages/fabrik-gelaende/src/hill.ts`, `docs/spiele/fabrik.md`.
- Dazu `TOOL_HELP`: ein Satz je Werkzeug (Ansehen, Haus, Bahn, Ebnen, Abreißen, Linien, Graben, Halde, Siedlung, Großprojekt, Zurück, Plätze).
- Prüfen: `corepack pnpm exec vitest run apps/web/test/fabrikInfo`.
- Fertig: Test belegt, dass jeder Schlüssel einen Satz hat, und prüft Raten an Mühle (2 Korn → 1 Mehl in 4 s = 30 → 15 je Minute), Steinbruch und Schafgehege.

### P2 Info-Karte (günstiges Modell)
- Neu: `BuildingInfo.tsx`; Stil in `hillFactory.css`.
- Karte nach Entscheidung 4, als `KnsDialog`; Öffnen über Knopf „Info“ im Häuserbereich (vorerst neben der bisherigen Liste). „wird gebraucht für“ wechselt auf die Karte des anderen Hauses. Die Werkzeughilfe aus `TOOL_HELP` erscheint in der Meldungszeile, wenn man das Werkzeug wählt und nichts Wichtigeres anliegt (dafür nur den `??`-Ausdruck `text` in `HillBuild.tsx` ergänzen).
- Prüfen: `corepack pnpm check`; Probe aus P0; mit Tastatur öffnen und schließen.
- Fertig: Karte ist bei 815 × 312 vollständig lesbar (rollt), Esc und B schließen nur die Karte.

### P3 Katalog zum Aufklappen (starkes Modell)
- Dateien: `BuildBar.tsx`, Rückgabeblock in `HillBuild.tsx`, `hillFactory.css`.
- `HousePicker` wird Katalog (Entscheidungen 2, 3, 6) mit `open`-Zustand; neues Kärtchen „Gewählt“ mit `data-katalog` und `PriceLine`-Inhalt. Die Wahlzeilen (`.hfa-sorte`: Abraum, Rezept, Sortierweiche, Lagerware) wandern in den Katalog bzw. ins Kärtchen. Die Regel, die `.hfa-rezept` bei wenig Höhe ausblendet, entfällt.
- Controller und Tasten: beim Öffnen Fokus in die Liste, B/Esc schließt den Katalog, bevor das Werkzeug wechselt.
- Starthilfe: Bei geschlossenem Katalog wackelt `[data-katalog]`, wenn ein Schritt ein Haus darin meint.
- Prüfen: `corepack pnpm check`; Probe aus P0; einmal die ganze Starthilfe (Steinbruch bis Linie) mit Finger und nur mit Tasten.
- Fertig: Zielwerte erreicht, Gruppenknöpfe überschneiden sich nirgends, Starthilfe läuft durch.

### P4 Ruhiger oberer Rand (günstiges Modell)
- Dateien: Rückgabeblock in `HillBuild.tsx`, `Supply.tsx`, `hillFactory.css`.
- Meldung bleibt eine Zeile. Stand, Siedlung und Großprojekt werden kurze Plaketten (Bild + Zahl oder „!“ bei Stau, Halde voll, trockenem Rad); Antippen zeigt den bisherigen Text. `data-testid` und `data-platz` behalten (Probe und Starthilfe lesen sie).
- Prüfen: wie P3, dazu `corepack pnpm exec vitest run apps/web/test/fabrik`.
- Fertig: bei 815 × 312 oben höchstens eine Reihe.

### P5 Stehende Häuser erklären und Nachlese (günstiges Modell)
- Werkzeug „Ansehen“: Wird ein Haus angetippt, hat die Meldung einen Knopf „Info“ (Karte aus P2).
- `docs/spiele/fabrik.md` ergänzen; Chronik `docs/chronik/<Datum>-fabrik-oberflaeche.md`; Text für Spielende unter `content/neuigkeiten/` (Format in `content/neuigkeiten/README.md`); `CLAUDE.md` nur, wenn sich Technikregeln ändern.

### P6 Statuslampe über Häusern (starkes Modell, nur nach Zustimmung)
- Grün läuft, gelb wartet, rot steht; Farbe **und** Form. Quelle ist `trouble(b)` in `hill.ts`, Zeichnung in `scene.ts` als eine instanzierte Schicht. Vorher und nachher mit `#/benchmark` auf einem schwachen Gerät messen.
