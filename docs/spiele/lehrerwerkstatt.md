# Lehrerwerkstatt

Werkzeuge für Lehrkräfte rund um den eigenen Lernstoff: Stoff überblicken und ordnen, Material zusammenstellen, Stunden aufbauen und vorführen (#2247). Inspiration für den Arbeitsblatt-Editor war unter anderem Tutory: ein Blatt aus Bausteinen, Lösungsblatt auf Knopfdruck, mehrere Fassungen.

## Etappen

1. **Blatt-Editor** (dieser Stand): Arbeitsblätter aus Lernstoff, Vorschau, Druck bzw. PDF.
2. **Überblick** (umgesetzt): alle Lernstoffe einer Lehrkraft nach Fach, Klasse und Thema, mit den Blättern dazu; Blätter nach Reihe und als Datei.
3. **Import** (umgesetzt): Word, PDF, Markdown und Text als prüfbarer Entwurf aus Bausteinen.
4. **Vorführen:** Blatt, Rechenverfahren, Kurven und andere Werkzeuge am Beamer.
5. **Stundenplaner:** eine Unterrichtsstunde aus Blättern, Werkzeugen und Spielen aufbauen.
6. **Digitales Blatt:** dasselbe Blatt am Gerät bearbeiten.

Nicht in Etappe 1: KI, Import (kam mit Etappe 3), Word-Export, Teilen mit anderen.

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

## Stand Etappe 2: Werkstatt-Überblick

Der Unterreiter **Blätter** hat zwei Ansichten: **Meine Blätter** und **Stoff und Aufgaben** (`#/lernstoff/blaetter?ansicht=stoff`).

- **Stoff und Aufgaben** (`apps/web/src/console/learn/WorksheetStuff.tsx`, Logik `apps/web/src/lib/worksheetOverview.ts`): alle Themen aus offiziellen Paketen, eigener Sammlung, Anki-Paketen und übernommenen Klassenpaketen; Filter Herkunft, Fach, Klasse, Niveau und Lernart; je Thema Anzahl, Lernarten und die Blätter, die es benutzen. Die Pakete werden erst beim Öffnen dieser Ansicht geholt.
- **Volltextsuche** über die Aufgaben selbst (Fragen, Antworten, Lückentexte, Erklärungen; alle Suchwörter müssen vorkommen). Ein Treffer lässt sich ansehen und auf ein neues oder vorhandenes Blatt legen: in den letzten Aufgaben-Baustein gleicher Übungsform, sonst als neuen (`singleItemForms`, `addItemCommand` in der Engine).
- **Ordnen:** Feld „Reihe“ je Blatt (optional im Format), die Liste gruppiert danach und lässt sich durchsuchen.
- **Datei:** „Als Datei sichern“ im Editor schreibt `.bubblatt` (JSON); „Einlesen“ legt daraus immer ein neues Blatt an, nur über `sanitizeWorksheet` (`readWorksheetFile`).

### Grenzen Etappe 2

- Schulbibliothek und noch nicht übernommene Klassenpakete erscheinen nicht.
- Bei Rechenvorlagen durchsucht die Suche die Vorlage (z. B. „{a} + {b}“), nicht die erzeugten Zahlen.
- „Benutzt auf“ erkennt Einträge an ihrer Kennung: Ein selbst abgetipptes Doppel zählt nicht.
- Eine ältere App-Fassung auf einem anderen Gerät verliert die Reihe, wenn sie das Blatt ändert.

## Stand Etappe 3: Import von Dokumenten

„Aus einem Dokument“ (Liste) bzw. „📥 Aus Dokument“ (Editor): `.docx`, `.pdf` mit Textebene, `.md`, `.txt`. Alles im Browser, ohne KI.

- **Ablauf:** Datei wählen, Entwurf prüfen (Bausteine abwählen, Art und Arbeitsauftrag ändern, einzelne Zeilen weglassen), auf ein neues oder vorhandenes Blatt legen (nur über `applyWorksheetCommand`).
- **Zerlegung** in `packages/engine/src/anki/docImport.ts` (reine Logik): Überschriften, Text, nummerierte Aufgaben (mit Teilaufgaben), Ankreuzfragen (☐, ☒, `[x]`, „(richtig)“), Lücken (`____`, `{{c1::…}}`), zweispaltige Tabellen als Paare.
- **Lösungen** nur aus dem Dokument: angekreuzt, Zeile „Lösung: …“, Anki-Lücke, Tabellenzeile. Aufgaben ohne Lösung werden offene Fragen bzw. Ankreuzfragen mit leerem `correct` (alle Möglichkeiten in `wrong`, Fassung A behält die Reihenfolge); das Lösungsblatt schreibt „(keine Musterlösung)“. Importierte Aufgaben haben 0 Punkte.
- **Lesen** in `apps/web/src/lib/documentImport.ts`: mammoth und pdf.js erst bei Gebrauch nachgeladen. Grenzen: 10 MB (Text 1 MB), 12 MB entpacktes XML, 30 PDF-Seiten, 60 Bausteine je Entwurf.

### Grenzen Etappe 3

- Bilder aus Dokumenten werden nicht übernommen (das Blatt-Format kennt keine Bilddateien); der Entwurf nennt die Anzahl.
- Formeln aus Word (Formeleditor) gehen verloren, Formeln in PDF werden zu losen Zeichen.
- PDF hat keine Struktur: Spalten, Tabellen, Kopf- und Fußzeilen können durcheinandergeraten; eingescannte PDFs gehen nicht (keine Texterkennung). `.doc` und `.odt` gehen nicht.
- Word-Listen, die nur über Formatvorlagen nummeriert sind, verlieren teils die Ebenen.
- Die Erkennung von Arbeitsaufträgen kennt deutsche Verben.
- Einzelne Aufgabenzeilen lassen sich nicht umschreiben, weder im Entwurf noch danach auf dem Blatt (nur weglassen).
- Eine ältere App-Fassung auf einem anderen Gerät verwirft Ankreuzfragen ohne Lösung.

## KI später

Die KI bedient den Editor über dieselben Befehle wie die Oberfläche: `applyWorksheetCommand(blatt, befehl)` mit `addBlock`, `updateBlock`, `moveBlock`, `removeBlock` und `setMeta`. Befehle sind reines JSON; ungültige ändern nichts, und `sanitizeWorksheet` begrenzt alle Größen. So bleibt jeder Vorschlag nachvollziehbar und von Hand änderbar.
