# Fabrik aus der Figurensicht bauen

Stand: 31.12.2026. Nur Plan, noch nichts davon ist gebaut. Zeilenangaben und Dateinamen vor dem Arbeiten prüfen.

## Genehmigt am 31.12.2026

Der Auftraggeber hat diesen Plan zum Bauen freigegeben. Wo weiter unten etwas anderes oder noch „offen“ steht, gilt dieser Abschnitt.

- „Bauen“ startet in der Figurensicht, mit Knopf „Von oben“.
- Die Bahn mit der Figur abzustecken kommt später (Paket 6).
- Das Losbauen ohne sichtbaren Platz kommt aus Überall E1: Die Figurensicht legt neue Plätze nicht über „Ansehen“ an, sondern übernimmt E1.
- `HillBuild.tsx`: Paket 4 erst nach Überall E1 und Oberfläche P2 bis P4.

## Ziel

In der Fabrik in Mutschelbach (`#/welt/mutschelbach?fabrik=1`) baut man wie in Satisfactory direkt mit der Figur: in der Ich-Ansicht und in der Ansicht hinter der Figur (Wechsel per Kamera-Zoom). Man läuft weiter herum, zielt mit einem Fadenkreuz, sieht eine Vorschau und setzt. Die heutige Bauansicht von oben bleibt zusätzlich erhalten.

„Alles“ heißt, was man heute in der Fabrik baut: Häuser, Bänder und Linien, Abreißen, Ebnen, Halde, Wassergraben, Bauplätze, Bahn. Zäune und Äcker gibt es bisher nur auf der Probewiese `#/graben` und gehören nicht dazu.

## Heutiger Stand

Aus der Figurensicht geht heute nur: „Bauplatz hier anlegen“, Siedlung und Großprojekt ansehen, „Gleise verlegen“ starten. „Bauen“ (Taste N, Controller LT) schaltet auf eine Kamera von oben, die Figur ruht.

| Datei | Inhalt |
| --- | --- |
| `apps/web/src/console/fabrikGelaende/useFactoryShell.tsx` | Fabrik als Gast der Welt, „Bauen“, Baumodus; genutzt von `FactoryWorld.tsx` und `../stadtwelt/CityWorld.tsx` |
| `…/fabrikGelaende/WorldBuild.tsx` | Baumodus von oben (Fenster mit `aria-modal`, die Welt ruht) |
| `…/fabrikGelaende/HillBuild.tsx` | `useHillBuild`: alle Werkzeuge; `use(cell)` führt jedes Werkzeug auf einem Feld aus |
| `…/fabrikGelaende/HillStage.tsx` | `HillCamera` (von oben), `Pointer` (Zeiger-Eingabe **und** Vorschau), `hitGround` |
| `…/fabrikGelaende/FactoryInWorld.tsx`, `buildSlot.ts` | Zeichnen in der Welt; Übergabe von der Oberfläche an die Zeichenfläche |
| `…/fabrikGelaende/worldSolids.ts` | Körper und Höhen der Häuser |
| `apps/web/src/console/echazwerk/bauer.ts` | Die „Hand“: Zeiger, Vorschau, `tippe(feld)`; ohne DOM, gut testbar |
| `…/echazwerk/steuerung.ts`, `bedienung.ts` | Tasten und Controller der Bauansicht |
| `…/bahn/useRail.tsx`, `RailLayer.tsx`, `RailPanel.tsx` | Bahn abstecken, nur von oben |
| `packages/worlds/mutschelbach/src/ui/WorldStage.tsx`, `ui/stage/types.ts` | Welt; die Fabrik hängt als Eigenschaft `werk` darin |
| `packages/worlds/mutschelbach/src/ui/stage/frame/{camera,input}.ts` | Kamera (Ich-Ansicht bei Zoom 0) und Eingaben |
| `…/ui/stage/DigLayer.tsx` | Vorbild: zielt beim Graben schon mit gefangener Maus aus der Figurensicht |
| `packages/welt3d/src/input/{WorldInputManager,mausFang}.ts` | Eingaben und gefangene Maus |

## Entscheidungen

1. „Bauen“ startet künftig in der Figurensicht. Ein Knopf „Von oben“ führt in die heutige Ansicht, dort führt „Zur Figur“ zurück.
2. Reichweite 30 m ab der Figur. Dahinter: „Zu weit weg, geh näher ran.“
3. Fadenkreuz in der Ich-Ansicht in der Bildmitte, hinter der Figur etwas darüber (NDC y = 0,2), damit die Figur nichts verdeckt.
4. Setzen erst per Klick oder Knopf, nie durch Umsehen. Der Klick, der die Maus fängt, baut nicht.
5. Belegung:

| Aktion | Maus und Tastatur | Controller | Touch |
| --- | --- | --- | --- |
| Setzen bzw. Werkzeug benutzen | Linksklick, F | RT | Knopf „Setzen“ |
| Abbrechen | Rechtsklick | B | Knopf „Abbrechen“ |
| Abreißen am Ziel | Entf, oder Werkzeug 5 und Klick | LT | Werkzeug „Abreißen“ und „Setzen“ |
| Werkzeug wechseln | 1 bis 6 | LB, RB | Werkzeugzeile |
| Gebäude wählen | Q | Y | Katalog-Knopf |
| Rückgängig, wiederholen | Strg+Z, Strg+Y | Knopf in der Leiste | Knopf |
| Fertig | N, Knopf | B, wenn nichts angefangen und nichts in der Hand ist | Knopf |

Q und E dienen nirgends zum Drehen.

6. Regeln, wer bauen und abreißen darf (`runner.locked`, Rechte in der gemeinsamen Stadt), und gespeicherte Stände bleiben unverändert. Jede Änderung läuft weiter über den `Runner`.

Offene Fragen an den Auftraggeber:

- Soll „Bauen“ wirklich in der Figurensicht starten, oder von oben mit einem Knopf zur Figur? (Plan: Figur.)
- Gehört das Abstecken der Bahn zur ersten Lieferung, oder reicht es später? (Plan: später, Paket 6.)

## Nicht anfassen

- Speicherformat und Regeln: `packages/fabrik`, `packages/fabrik-gelaende`, `useFactorySave.ts`, `persist.ts`. Keine Änderung an `CITY_RULES` nötig; wer meint, eine zu brauchen, hält an.
- Die Bauansicht von oben bleibt bedienbar wie bisher.
- Aussehen und Texte der Bauleiste (`BuildBar.tsx`, `sticker.tsx`, `hillFactory.css`, der Rückgabeblock `signs`/`tools` in `HillBuild.tsx`) gehören zum Plan „Oberfläche und Gebäudebeschreibungen“. Eigene Stile kommen in eine neue Datei `figurBau.css` mit Präfix `fab-`.
- Keine VR-Änderung. Kein `window.confirm`.

## Arbeitspakete

Gemeinsame Prüfbefehle für jedes Paket:

```
corepack pnpm install
corepack pnpm typecheck
corepack pnpm exec vitest run apps/web/test/fabrik apps/web/test/echazwerk packages/worlds/mutschelbach
corepack pnpm check        # vor dem Hochladen
```

Im Browser: `corepack pnpm --filter @brett-und-blatt/web dev`, dann `http://localhost:5173/#/welt/mutschelbach?fabrik=1`. Ansehen am Rechner, in 844 × 390 und 815 × 312 (Touch). Arbeit auf eigenem Zweig mit PR, nach `main` nur auf Freigabe.

### Paket 1: Zielen als reine Funktion (günstiges Modell reicht)

- Abhängig von: nichts.
- Dateien: neu `fabrikGelaende/figurZiel.ts`, neu `apps/web/test/fabrikFigurZiel.test.ts`; `hitGround` aus `HillStage.tsx` dorthin verschieben (dort wieder exportieren); `heightOfType` in `worldSolids.ts` exportieren.
- Vorgehen: `aimAt(works, origin, dir, feet, reach)` liefert `{ area, cell, x, y }`, `{ outside: {x, z} }` oder `{ far: true }`. Erst Strahl gegen die Quader der Häuser auf allen Plätzen (Maße wie in `worldSolids.ts`), dann gegen den Boden, das Nähere zählt. Reichweite waagrecht ab `feet`.
- Fertig, wenn Tests zeigen: Haus verdeckt den Boden dahinter, Ziel außerhalb aller Plätze, zu weit, Blick in den Himmel (`null`).

### Paket 2: Bänder mit Vorschau bis zum Ziel (günstiges Modell reicht)

- Abhängig von: nichts.
- Dateien: `echazwerk/bauer.ts`, Test in `apps/web/test/echazwerk.test.ts` oder neue Datei.
- Vorgehen: Methode `ziele(feld)`: setzt den Zeiger; ist eine Bahn angefangen (`entwurf`, Werkzeug `bahn` oder `schnell`), wird der Entwurf der kürzeste Weg vom Anfang dorthin (`shortestPath`); ohne Weg bleibt er. Ein `tippe` auf das Ende baut dann wie heute. `schritt`, Ziehen und `tippe` nicht ändern.
- Fertig, wenn: Anfang tippen, zielen, Ende tippen baut das Band; die alten Tests bleiben grün.

### Paket 3: Die Welt kennt „Figur baut“ (starkes Modell, `WorldStage.tsx` ist groß und heikel)

- Abhängig von: nichts.
- Dateien: `ui/stage/types.ts` (`werk.baut?: boolean`), `ui/WorldStage.tsx`, gegebenenfalls `ui/stage/frame/input.ts`.
- Vorgehen, solange `werk.baut` gilt:
  - „Benutzen“ tut nichts (`useKey`), also auch nicht Klick, F, RT.
  - Ortstafel (`panel`), Reiseknopf (`werk.travel`) und der Touch-Knopf „Benutzen“ (auch im `TouchCluster`) sind ausgeblendet.
  - `padContext` gibt `true`, damit LT nicht zugleich schüttet.
  - `onHudAction('bag')` wird übergangen (Y gehört dem Gebäudekatalog).
  - `DigLayer` bekommt `paused`.
  - Laufen, Springen, Zoom, Karte und Menü bleiben.
- Fertig, wenn: mit fest eingeschaltetem `baut` löst kein Klick etwas in der Welt aus, Laufen und Zoomen gehen; ohne die Eigenschaft ist alles wie vorher.

### Paket 4: Figurenbauen zusammensetzen (starkes Modell)

- Abhängig von: 1, 2, 3.
- Dateien: neu `fabrikGelaende/FigurBau.tsx`, `FigurZeiger.tsx`, `figurBau.css`; geändert `useFactoryShell.tsx`, `buildSlot.ts`, `FactoryInWorld.tsx`, `FactoryWorld.tsx`, `../stadtwelt/CityWorld.tsx`, `../graben/DigWorld.tsx` (nur `baut` durchreichen), `WorldBuild.tsx` (Knopf „Zur Figur“), `HillStage.tsx` (`Pointer` mit `passiv`: nur Vorschau, keine Zeiger-Ereignisse), `HillBuild.tsx` (oberhalb des Rückgabeblocks), `echazwerk/steuerung.ts` (Option `aus` für `useSteuerung`).
- Vorgehen:
  - `useFactoryShell`: Zustand „von oben“ oder „Figur“. In der Figurensicht meldet es `building: false` (die Welt ruht nicht) und `baut: true`; Fenster (Linien, Siedlung …) zählen weiter als `building`.
  - `useHillBuild(…, { figur: true })`: `useSteuerung` aus, kein `focus()` auf Karten nach `use` (sonst drückt die Leertaste den Knopf), dazu zurückgeben: `hand = { use, cancel, demolish(cell), cycle(±1) }`.
  - `FigurBau`: wie `WorldBuild`, aber ohne `role="dialog"`/`aria-modal`; die Fläche lässt Zeiger-Ereignisse durch, nur Knöpfe nehmen sie an. Fadenkreuz, Touch-Knöpfe rechts über der Daumengruppe, eine Zeile Tastenhilfe.
  - `FigurZeiger` (in der Zeichenfläche): je Bild `aimAt` mit dem Fadenkreuz-Punkt, `hand.ziele(cell)`, bei anderem Platz `onArea`. Bei „außerhalb“ und Werkzeug „Ansehen“ führt Setzen zu `onOutside` (neuer Bauplatz).
  - Maus: nur zählen, wenn die Maus schon beim Drücken gefangen war. Öffnet sich ein Fenster (`topModal()`), Maus freigeben und nicht bauen.
  - Controller: Flanken selbst abfragen (`useDirectGamepad`); beim Start gedrückte Tasten erst nach dem Loslassen zählen, sonst reißt das LT, mit dem man startet, gleich ab.
  - Gebäudekatalog: Q bzw. Y klickt das Element mit `data-katalog`; das bringt der Oberflächen-Plan mit. Fehlt es, Werkzeug „Haus“ wählen.
- Fertig, wenn: mit Maus, Touch und Controller je ein Haus und ein Band gesetzt, etwas abgerissen und rückgängig gemacht wurde, in Ich-Ansicht und hinter der Figur; „Von oben“ und zurück behält Werkzeug und Fabrik; `runner.locked` sperrt wie bisher; neu laden zeigt dieselbe Fabrik.

### Paket 5: Leistung und kleine Displays (günstiges Modell reicht zum Messen, starkes zum Beheben)

- Abhängig von: 4.
- Vorgehen: Zielstrahl höchstens 15-mal je Sekunde, keine neuen Objekte je Bild; Bildrate mit und ohne Bauen vergleichen, auf einem schwachen Tablet. Bei 815 × 312 darf nichts die Bildmitte und die Daumenknöpfe verdecken. Die Touch-Zonen der Welt und die Werkzeugzeile dürfen sich nicht überlappen (Abstimmung mit dem Oberflächen-Plan).
- Fertig, wenn: Bildrate beim Bauen höchstens 5 % unter der ohne Bauen, Bildschirmfotos in den drei Größen.
- Stand 31.12.2026: Messskript `scripts/fabrik-figur-messung.mjs`; Zielrate (höchstens 15 je Sekunde) und Handy quer (815 × 312, 844 × 390) erledigt. Offen: die Bildrate auf einem schwachen Tablet (ohne Grafikkarte lag Bauen je nach Werkzeug bis 35 % darunter, nur ein Vergleichswert). Zahlen: `docs/chronik/2026-12-31-fabrik-figurensicht-5.md`.

### Paket 6: Bahn aus der Figurensicht (starkes Modell, später)

- Abhängig von: 4.
- Dateien: `bahn/useRail.tsx`, `RailPanel.tsx`, `RailLayer.tsx`, `railStore.ts`.
- Vorgehen: zweiter Weg neben `PlanCamera`: „Punkt hier setzen“ nimmt das Bodenziel unter dem Fadenkreuz und ruft dasselbe wie `store.tap`. Punkte, Preis und Speicherung bleiben. Reichweite großzügiger (100 m).
- Fertig, wenn: eine Strecke ganz zu Fuß abgesteckt und gebaut wird und gleich aussieht wie von oben abgesteckt.
- Stand 1.1.2027: gebaut. „Gleise verlegen“ beginnt von oben, „Zur Figur“ wechselt. Offen: echte Geräte und echter Controller. Näheres: `docs/chronik/2027-01-01-fabrik-figurensicht-6.md`.

## Reihenfolge

1, 2 und 3 unabhängig voneinander, dann 4, dann 5. Paket 6 zuletzt. Paket 4 und der Oberflächen-Plan berühren beide `HillBuild.tsx`: nacheinander mergen, nicht gleichzeitig.
