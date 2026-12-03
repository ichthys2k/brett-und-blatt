# Mathe-Lernpakete nach dem Bildungsplan Baden-Württemberg (Klasse 1–7)

Stand: 3.12.2026, Recherche und Issues auf Wunsch von Cornelius. Baut auf [Mathe im Lernen-Hub](mathe-lernen.md) (Vorhaben #1126, Pakete M6 #1132) auf.

> „Ich möchte gerne eine große Anzahl an Lernpaketen im Fach Mathe erstellen. Dazu möchte ich alle Lernstoffe der ganzen Grundschule abfragen, unter Berücksichtigung des Lehrplans für Baden-Württemberg. Außerdem möchte ich auch Klasse 5, 6 und 7 abfragen, sowohl für Hauptschulniveau als auch Realschulniveau und Gymnasialniveau. Recherchiere ausführlich, was diese Stoffe sein könnten, und schreibe dann einen großen Haufen an Issues zu jedem Thema, das ich dann an eine andere KI wie Gemini weitergeben kann.“

## 1. Recherche

Die ausführlichen Themenlisten stehen in drei Dateien. Je Thema nennen sie Leitidee, Stelle im Bildungsplan, Inhalte, Aufgabenformen, typische Schülerfehler (für Falschantworten) und ob es sich als erzeugte Aufgabe, als feste Frage oder nur mit Bild eignet:

| Datei | Schulart, Klassen | Gültige Planfassung 2026/27 | Themen |
|---|---|---|---|
| [`mathe-lehrplan-bw/grundschule.md`](mathe-lehrplan-bw/grundschule.md) | Grundschule, Klasse 1–4 | Bildungsplan 2016 in der Fassung V2 vom 29.2.2024, seit 2026/27 in allen vier Klassen | 15 + 15 + 14 + 14 |
| [`mathe-lehrplan-bw/sek1-gm.md`](mathe-lehrplan-bw/sek1-gm.md) | Haupt-/Werkrealschule, Realschule, Gemeinschaftsschule (Niveau G und M), Klasse 5–7 | Gemeinsamer Bildungsplan Sek I, Fassung V2 vom 29.2.2024 | 14 + 13 + 13 |
| [`mathe-lehrplan-bw/gymnasium.md`](mathe-lehrplan-bw/gymnasium.md) | Gymnasium G9 (Niveau E), Klasse 5–7 | Bildungsplan Gymnasium V3.0 vom 21.5.2026 (G9), seit 1.8.2026 | 14 + 14 + 14 |

**Wichtig:**
- Die Pläne nennen nur Doppelklassen (1/2, 3/4, 5/6) bzw. 7/8/9. Die Aufteilung auf einzelne Klassen stammt aus Stoffverteilungsplänen und Inhaltsverzeichnissen der Verlage. Sie ist nicht amtlich, Schulen dürfen anders verteilen.
- Das Gymnasium ist früher dran: negative Zahlen in Klasse 5 (M: Klasse 7), Kreis, Trapez und antiproportionale Zuordnungen in 5/6 (G/M: 7–9).
- Im G9 liegen binomische Formeln, Wurzeln, Gleichungssysteme, lineare Funktionen und Strahlensätze in Klasse 8. Ältere Materialien für „Klasse 7 BW“ aus der G8-Zeit passen deshalb nicht.
- Der Landesbildungsserver schule-bw.de ist seit November 2026 abgeschaltet. Die amtlichen Beispielcurricula ließen sich nicht mehr einsehen.
- Die Texte sind in eigenen Worten geschrieben. Schulbücher dienten nur für Reihenfolge und Zuordnung. **Vor dem Einsatz fachlich prüfen.**

## 2. Aufteilung in Issues

- **Vorhaben** (Eltern-Issue) mit zwei Grundlagen-Issues und zehn Klassen-Vorhaben. Die Klassen-Vorhaben sind Grundschule 1–4, Haupt-/Realschule 5–7 (G/M) und Gymnasium 5–7 (E).
- Unter jedem Klassen-Vorhaben steht **ein Issue je Thema**: Es liefert ein Lernpaket mit Aufgabenvorlagen, Merkkästen, Quizfragen, Fachbegriffen, Paaren und, wo es passt, Schätzfragen. Jedes Issue enthält den Abschnitt aus der Recherche, damit eine andere KI (z. B. Gemini) es ohne weiteren Kontext bearbeiten kann.
- **Haupt-/Realschule und Gymnasium sind getrennte Pakete**: Dasselbe Thema steht dort oft in verschiedenen Klassen. Für die Gemeinschaftsschule deckt das Gymnasialpaket das Niveau E ab.
- Nicht als eigenes Issue: Sek I 6.13 (nur E in 5/6; steckt in den Gymnasialpaketen 6.10/6.11 und für G/M in 7.12) und Sek I 7.14 (Ausblick Klasse 8).

## 3. Regeln für die Pakete

Gelten für jedes Themen-Issue. Vorbild sind die bestehenden Pakete unter `content/mathe/` (#1132).

**Ablage:** ein Ordner je Thema, `content/mathe/<stufe>/<nn>-<kurzname>/`.
- `<stufe>`: `gs1` … `gs4` (Grundschule), `sek5` … `sek7` (Haupt-/Realschule, G/M), `gym5` … `gym7` (Gymnasium, E).
- `<nn>`: Themennummer aus der Recherche, zweistellig.
- Im Ordner je Notiztyp eine Datei: `vorlagen.txt` (Brett & Blatt: Aufgabenvorlage), `merkkaesten.txt` (Brett & Blatt: Merkkasten), `fragen.txt` (Brett & Blatt: Quizfrage), `begriffe.txt` (Brett & Blatt: Begriff), `paare.txt` (Einfach), `schaetzen.txt` (Brett & Blatt: Schätzfrage). Kopf und Spalten wie in den gleichnamigen Dateien unter `content/mathe/`.
- Beispiel: `content/mathe/gs3/05-schriftliche-addition/vorlagen.txt`.

**Kopfzeile `#bub paket`:**
- `"id"`: eindeutig, z. B. `"gs3-05-vorlagen"`.
- `"name"`: z. B. `"Mathe Klasse 3 – Schriftliche Addition (Aufgabenvorlagen)"`.
- `"license"`: `"CC-BY-SA-4.0"`.
- `"hinweis"`: `"Von <Agent> erstellt (<Datum>, #<Issue>) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."`

**Stapel:** `Brett & Blatt::Mathe::<Thema>`, z. B. `Brett & Blatt::Mathe::Schriftliche Addition`. Das Thema erscheint im Hub so. Behandeln Haupt-/Realschule und Gymnasium ein Thema in derselben Klasse, sollte der Name gleich sein. Dann führt der Hub beide Pakete als ein Thema mit den Niveaus G, M und E.

**guids:** `bub:mathe:<stufe>-<nn>:<art>-<kennung>`, z. B. `bub:mathe:gs3-05:v-ohne-uebertrag`.
- `<art>`: `v` Vorlage, `mk` Merkkasten, `f` Frage, `b` Begriff, `p` Paar, `s` Schätzfrage.
- Eine geänderte Notiz behält ihre guid, eine neue bekommt eine neue.

**Schlagwörter** (Spalte Tags, mit Leerzeichen getrennt):
- `fach::mathe` und `klasse::<n>` immer.
- Haupt-/Realschule: zusätzlich `niveau::g` und/oder `niveau::m` je Notiz, nach den Grenzen in `sek1-gm.md`, Abschnitt 3.
- Gymnasium: zusätzlich `niveau::e`.
- Grundschule: kein Niveau.
- Liegt ein Thema je nach Buch in zwei Klassen, beide Klassen-Schlagwörter setzen.

**Inhalt je Thema (Richtwerte):**
- Aufgabenvorlagen: mindestens 8, wo das Thema als erzeugte Aufgabe taugt ([V] bzw. 🎲 bzw. Z in der Recherche).
  - Die Schwierigkeit staffelt das Feld **Stufe** (1–5).
  - Im Feld **Fehler** stehen typische Schülerfehler als `kennung = Ausdruck`.
- Merkkästen: 3–6, die Lücken liegen auf Fachbegriffen und Kernaussagen.
- Quizfragen: mindestens 12. Die Falschantworten sind typische Fehler, keine Zufallszahlen.
- Fachbegriffe: 5–10, wo das Thema Fachwörter hat. Für die Grundschule gilt die Wortliste im Anhang des Plans (siehe `grundschule.md`).
- Paare: mindestens 10, z. B. Aufgabe ↔ Ergebnis, Begriff ↔ Beispiel, Bruch ↔ Dezimalzahl.
- Schätzfragen: nur bei Größen, Sachrechnen und Fermi-Aufgaben.
- Themen, die ein Bild brauchen (Uhr, Münzen, Diagramm, Würfelgebäude, Konstruktion), bekommen vorerst nur feste Fragen, Begriffe und Paare ohne Bild. Bildideen kommen in einen Kommentar am Issue. Erzeugte Bilder folgen mit dem Grundlagen-Issue „Aufgabenvorlagen mit erzeugten Bildern“.

**Vorlagen-Syntax:** Kopf von `packages/engine/src/math/template.ts`.
- Variablen: `a: 1..9`, `d: 0,1..0,9 schritt 0,1`, `p: 10|20|25`, `s = a + b`.
- Bedingungen: `a + b < n`, `ggT(a; n) = 1`.
- Funktionen: `ggT`, `kgV`, `min`, `max`, `abs`, `ganz`, `rund`.
- Formate: `bruch`, `gemischt`, `dezimal`, `prozent`; mit `!` (z. B. `bruch!`) nur in dieser Schreibweise.
- Fehlerkennungen stehen in `packages/engine/src/math/errors.ts` (`ERROR_RULES`). Neue Kennungen dort mit Anzeigenamen ergänzen.

**Formeln:** in `\(…\)` (KaTeX), z. B. `\(\frac{3}{4}\)`. In Vorlagen geht auch `{a}/{b}`.

**Prüfen:**
1. Die Beispiele eintragen: `MATHE_SCHREIBEN=1 corepack pnpm exec vitest run tests/mathe-inhalte.test.ts`.
2. Danach müssen grün sein: `corepack pnpm exec vitest run tests/mathe-inhalte.test.ts tests/inhalte-anki.test.ts packages/ui/test/learn-topics.test.ts` und `corepack pnpm check`.
3. Im Browser unter Lernen → Stoffe nachsehen: Erscheint das Thema bei Mathe in der richtigen Klasse?

**Urheberrecht:** eigene Worte, keine Aufgaben, Merkkästen oder Bilder aus Schulbüchern. Lizenz CC BY-SA 4.0.

## 4. Issues

Vorhaben und Klassen-Vorhaben: siehe Abschnitt 5 (nach dem Anlegen eingetragen).
