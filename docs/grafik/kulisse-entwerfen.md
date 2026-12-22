# Kulissen für den 3D-Tisch entwerfen und tauschen

Stand: 12.12.2026, Vorhaben #1498. Eine **Kulisse** ist die Umgebung um den 3D-Tisch: Boden, Bauten, Licht, Himmel, kleine Effekte. Sie kennt keine Spielregeln. Brett, Figuren und Karten zeichnet weiterhin der Tisch-Baukasten (`TableView`).

## Wie ein Spiel zu seiner Kulisse kommt

1. **Tischart:** `tableKindOf(spec)` (`packages/tisch3d/src/kulissen/tischart.ts`) leitet aus der ersten Tischbeschreibung eines Spiels seine Art ab:

   | Tischart | erkannt an | Beispiele |
   |---|---|---|
   | `kampf` | Zonen `arena`/`hero` | Drachenspiel |
   | `karten` | Kartenzonen (`hand`, `seat-hand`, `pile`, `stock`, `row`, `trick`, `chips`, `bell`) | Mau-Mau, Skat, Uno, Poker, Obstglocke |
   | `wuerfel` | `cup` oder `dice` | Nicht ärgern!, Mäxle, Kniffel |
   | `gestell` | `rack` | Vier in einer Reihe |
   | `lege` | `bench` | Scrabble, Domino, Grafschaft, Klostergarten |
   | `plaetze` | mindestens zwei aus der Mitte gerückte Raster | Schiffe versenken, Tiefflug |
   | `stern` | Punktbrett mit Form `hex` | Sternhalma |
   | `brett` | Raster oder Punktbrett mit Platte | Dame, Reversi, Go, Mühle, Tic-Tac-Toe |
   | `ohne` | sonst | Quiz-, Wort- und Ratespiele |

   Die Reihenfolge der Regeln zählt (von oben nach unten). `apps/web/test/kulissen.test.ts` hält die erwartete Art der bekannten Spiele fest.
2. **Grundfläche:** `tableFootprint(spec)` misst Bretter und alles daneben (Schalen, Becher, Gestell). Die Kulisse hält diesen Kreis frei. Tischart und Grundfläche gelten für die ganze Partie (`useBackdrop`), damit später auftauchende Vorräte die Umgebung nicht verschieben.
3. **Zuordnung:** `packages/tisch3d/src/kulissen/zuordnung.json`

   ```json
   {
     "tischarten": { "brett": "marktplatz", "stern": "marktplatz", "wuerfel": "wirtsstube", "karten": "wirtsstube" },
     "spiele": { "checkers": { "kulisse": "marktplatz", "optionen": { "ablagen": true } } }
   }
   ```

   Die Auswahl (`backdropFor`) geht so vor: eigene Wahl (später, #1498 K5) → Eintrag des Spiels → Standard der Tischart → `schlicht`. Eine Stufe zählt nur, wenn die Kulisse existiert, die Tischart kann und (in VR) auf den Tavernentisch passt.

**Alle Spiele einer Art umstellen:** die Zeile der Tischart in `zuordnung.json` ändern. **Ein Spiel abweichen lassen:** Eintrag unter `spiele` mit `kulisse` und optional `optionen`.

## Eine neue Kulisse bauen

1. Vorlage anlegen: `node scripts/3d/neue-kulisse.mjs <id> "<Name>" [tischart …]`, z. B. `node scripts/3d/neue-kulisse.mjs wirtsstube "Wirtsstube" wuerfel karten`. Das legt `packages/tisch3d/src/kulissen/<id>/` mit Komponente und Steckbrief an und trägt die Kulisse in `BACKDROPS` ein; zugeordnet wird sie noch nicht. Kennung klein, deutsch umschrieben, Bindestriche erlaubt.
2. Dev-Server neu starten und die Kulisse auf der **Schauseite `#/kulissen`** ansehen (unverlinkt): links die Kulissen, rechts Steckbrief, wo die Zuordnung sie einsetzt, und ein **Probetisch** mit Beispielspielen jeder Tischart (`BACKDROP_SAMPLE_GAMES` in `kulissen/beispiele.ts`) – echte Startaufstellungen, Züge sind erlaubt. Darunter die Kennzahlen der Szene (Zeichenaufrufe, Dreiecke, Punktlichter); ⚠️ zeigt ein überschrittenes Lichtbudget.
3. In der Komponente gestalten; der Steckbrief (Props `BackdropProps` aus `kulissen/types.ts`) und `index.ts` mit dem Steckbrief `Backdrop`:
   - `id`, `name`, `description`,
   - `kinds`: Tischarten, für die sie gebaut ist,
   - `vrMaxRadius`: nur setzen, wenn sie eine leichte VR-Fassung hat (`vr = true`: kein Himmel, kein Nebel, keine Schatten, keine globalen Lichter); größere Grundflächen fallen in VR auf `schlicht` zurück,
   - `camera(footprint)`: eigener Blick und Grenzen fürs Drehen und Zoomen (sonst rechnet die App den Ausschnitt),
   - `budget.pointLights`: Obergrenze für Handy und Quest.
4. Die Komponente
   - setzt im Web selbst Hintergrund, Nebel und Licht (die App zeichnet nichts mehr dazu),
   - richtet sich nach `footprint` (Podest in Brettgröße, Umgebung bei großen Brettern nach außen rücken, siehe `marketSpread`),
   - rechnet in Metern und beachtet `worldScale` und `yOffset` (3D-Schach: ×20),
   - nutzt die Bausteine in `kulissen/bausteine/`: `NightSkybox`, `EveningFireflies`, `TableBursts` (Funken und Staub zu Spielzügen), `scalePointLight`, `flickerIntensity`, `reducedMotion`,
   - nimmt Rücksicht auf `prefers-reduced-motion`.
5. In `zuordnung.json` einer Tischart oder einem Spiel zuordnen (die Vorlage hat sie schon in `BACKDROPS` eingetragen).
6. Requisiten (Häuser, Fässer …) nur über die lokale 3D-Pipeline (`docs/grafik/lokal-erzeugen-3d.md`) und `node scripts/3d/uebernehmen.mjs`, mit Herkunftseintrag; Originale ins private Grafik-Repo. Platzhalter aus Grundformen, bis ein Modell übernommen ist (wie `BuildingFallback` im Marktplatz).
7. Prüfen: `corepack pnpm exec vitest run packages/tisch3d apps/web/test/kulissen.test.ts tests/neue-kulisse.test.ts`, auf `#/kulissen` und in echten Partien mehrere Spiele der Tischart ansehen (am Element `.bub-3d-table` zeigt `data-backdrop`, welche Kulisse gewählt ist), bei VR-Fassung `apps/xr/test/leistung.mjs`, danach `corepack pnpm check` und `corepack pnpm rauchtest`.

## Vorhandene Kulissen

- **`marktplatz`** – Brezelbacher Marktplatz bei Abendlicht (#1482): Fachwerkhäuser, Laternen, Glühwürmchen, Nachthimmel, Rabe. Tischarten `brett` und `stern`; VR bis 0,34 m Radius. Optionen: `ablagen` (Ablagebretter links und rechts, Dame), `helligkeit` (Schach 2,1; Ablagen bei Dame und Schach).
- **`wirtsstube`** – Wirtsstube mit Rundtisch (#1498 K4): Kamin, Wagenrad-Leuchter, Tischkerze, Tresen, Vorratsregal, Tavernenkatze (antippbar). Tischarten `wuerfel` und `karten`; keine VR-Fassung, keine Optionen. Sie ist ein Beispiel für eine Kulisse ohne eigene Kamera.
- **`schlicht`** – runder Holztisch ohne Umgebung; Rückfall für alle Tischarten, in VR unsichtbar.

- **`wunderland`** – Miniatur-Wunderland nur aus Kenney-Teilen (20.12.2026): Ringstraße mit Autos, Eisenbahn mit Zug, Skyline, Berge, Bauernhof, Hafen mit Schiffen, Zeltplatz. Alle Tischarten außer „Ohne Tisch“; keine VR-Fassung, nicht zugeordnet – einschalten mit `?kulisse=wunderland` oder auf `#/kulissen`. Aufbau und Wege in `kulissen/wunderland/layout.ts` (1 u = 12 cm, Ursprung Tischmitte), Bewegung in `Wunderland.tsx`. Neue Modelle: zuerst ins Kenney-Repo, dann mit `node scripts/3d/kenney-uebernehmen.mjs <kit> <modelle…>` (nur die genannten, das Skript ergänzt das Manifest).
- **`landschaft`** – Miniatur-Landschaft mit echten Höhen (20.12.2026): Höhenraster aus Nature-Kit-Halbblöcken (Hügel, Täler, Berge mit Schneekappen), Fluss, Straße, Brücke, Wald, Windmühle, Burgturm; keine Fahrzeuge. Beginnt am Spielfeld und passt auf die runde Tischplatte (1 u = 5,5 cm). Nicht zugeordnet – einschalten mit `?kulisse=landschaft` oder auf `#/kulissen`. Daten in `kulissen/landschaft/gelaende.ts` (Berge in `BUMPS`, Fluss und Straße als Bögen `RIVER`/`ROAD_*`), Zeichnen in `Landschaft.tsx`.

## Kulisse als Datei (Probe)

`bauernhof` (22.12.2026) ist die erste Kulisse aus einer Datei: `kulissen/diorama/bauernhof.json` beschreibt Gelände, Flächen, Wege, Teich, Streuung, Reihen, Zäune, Gebäude, Tiere und Stimmung in „Weltmetern“ (1 m = 3 cm am Tisch); `diorama/doc.ts` rechnet daraus Netz und Kenney-Teile, `Diorama.tsx` und `Leben.tsx` zeichnen. Die Welt beginnt direkt am Brett, kippt in der Ferne weg und lässt sich nur im Bogen drehen (`maxAzimuth`, `followGame`). Nicht zugeordnet – einschalten mit `?kulisse=bauernhof` oder auf `#/kulissen`; keine VR-Fassung.

## Geplant (#1498)

Auswahl durch Spielerinnen und Spieler (K5). Weitere Kulissen (Schreibstube für Lege- und Wortspiele, Hafen für Spiele mit zwei Plätzen, Drachenhöhle für den Kampftisch): ihre Modelle liegen schon unter `figures/modelle/`, sind aber noch nicht im Katalog (`figures/catalog.ts`).

Zum Ausprobieren ohne Code gibt es den Kulissenmodus unter `#/kulissen/bauen` (Vorlagen, Draufsicht, Sichern als Datei). Eine dort gesicherte Datei hat dasselbe Format wie `bauernhof.json`.
