# Lehrerwerkstatt

Werkzeuge für Lehrkräfte rund um den eigenen Lernstoff: Stoff überblicken und ordnen, Material zusammenstellen, Stunden aufbauen und vorführen (#2247). Inspiration für den Arbeitsblatt-Editor war unter anderem Tutory: ein Blatt aus Bausteinen, Lösungsblatt auf Knopfdruck, mehrere Fassungen.

## Etappen

1. **Blatt-Editor** (dieser Stand): Arbeitsblätter aus Lernstoff, Vorschau, Druck bzw. PDF.
2. **Überblick:** alle Lernstoffe einer Lehrkraft nach Fach, Klasse und Thema, mit Blättern und Spielen dazu.
3. **Import** von Word- und PDF-Dateien als Lernstoff bzw. Bausteine.
4. **Vorführen:** Blatt, Rechenverfahren, Kurven und andere Werkzeuge am Beamer.
5. **Stundenplaner:** eine Unterrichtsstunde aus Blättern, Werkzeugen und Spielen aufbauen.
6. **Digitales Blatt:** dasselbe Blatt am Gerät bearbeiten.

Nicht in Etappe 1: KI, Import, Word-Export, Teilen mit anderen.

## Stand Etappe 1

Lernen-Hub, Unterreiter **Blätter** (`#/lernstoff/blaetter`, ein geöffnetes Blatt unter `?blatt=<Kennung>`).

- **Format und Rechnung** in `packages/engine/src/anki/worksheet.ts` (reine Logik): `Worksheet` (Version 1, JSON) mit den Bausteinen Überschrift, Text, Merkkasten, Schreibfläche (Linien, Karo, Häuschen), Seitenumbruch und Aufgabe. Übungsformen: Rechenaufgaben aus Vorlagen, Auswahl, Lückentext, Zuordnen, Schätzen, offene Fragen zu Begriffen; angeboten werden nur die, für die das Thema Stoff hat.
- Ein Aufgaben-Baustein hält eine **Kopie** seiner Lerneinträge: Das Blatt bleibt gleich, auch wenn sich das Paket ändert oder fehlt.
- `renderWorksheet` ist allein durch den Startwert des Blatts bestimmt. Fassung B rechnet Vorlagen mit anderen Zahlen und mischt Auswahl und Zuordnung anders; beim Zuordnen kommt jede Antwort nur einmal vor.
- **Oberfläche:** `apps/web/src/console/learn/Worksheets.tsx` (Liste und Editor), `WorksheetExerciseDialog.tsx`, `WorksheetPages.tsx` (dieselben Seiten für Vorschau und Druck über `PrintLayer`).
- **Speicher:** `brett-und-blatt:arbeitsblaetter` je Pass (`apps/web/src/lib/worksheetStore.ts`), Pass-Block `arbeitsblaetter`; je Blatt gilt der jüngere Stand, Löschmarken wandern mit.

### Grenzen

- Höchstens 100 Blätter, je Blatt 40 Bausteine und 40 KB, je Aufgabe 30 Einträge.
- Der Server nimmt je Pass-Block 64 KiB an (verschlüsselt). Passt nicht alles hinein, reisen die zuletzt bearbeiteten Blätter; die Liste kennzeichnet die übrigen mit „nur auf diesem Gerät“.
- Bilddateien und Töne aus Anki-Paketen kommen nicht aufs Blatt (nur erzeugte Bilder `figur:…` und Emoji).
- PDF entsteht über das Druckfenster des Browsers.
- Die Vorschau zeigt den Inhalt, nicht die Seitenumbrüche von A4.

## KI später

Die KI bedient den Editor über dieselben Befehle wie die Oberfläche: `applyWorksheetCommand(blatt, befehl)` mit `addBlock`, `updateBlock`, `moveBlock`, `removeBlock` und `setMeta`. Befehle sind reines JSON; ungültige ändern nichts, und `sanitizeWorksheet` begrenzt alle Größen. So bleibt jeder Vorschlag nachvollziehbar und von Hand änderbar.
