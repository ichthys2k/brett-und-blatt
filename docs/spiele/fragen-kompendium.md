# Fragen-Kompendium für Klasse 3–7

Stand: 1.12.2026, Recherche auf Wunsch von Cornelius. Vorhaben [#1094](https://github.com/ichthys2k/brett-und-blatt/issues/1094) mit K1–K6 (#1088–#1093); Entscheidungen in Abschnitt 7, Etappen in Abschnitt 8.

> Wunsch von Cornelius (Wortlaut): „Ich möchte ein riesiges Kompendium verschiedener Fragen aus verschiedenen Kategorien finden. Die Fragen können sich auch mit Trivial Pursuit doppeln, sodass der Fragenpool gleich groß ist. Außerdem sollen die Fragen auch alle Anki-Karten sein. Recherchiere verschiedene Kategorien an Fragetypen, die man stellen könnte. Die Zielgruppe sollten Dritt- bis Siebtklässler sein.“

**Lesart:** „Trivial Pursuit“ meint unser Wissensrad (`knowledge-wheel`). Ein gemeinsamer Pool speist Wissensrad, Schatzleiter und den Lernen-Hub, statt dass jedes Spiel eigene Fragen sammelt. Fragen aus dem Hasbro-Original werden nach der Regel in `wissensrad.md` nie übernommen, auch nicht umformuliert.

## 1. Ausgangslage im Repo

| Katalog | Datei | Fragen | Felder |
|---|---|---|---|
| Wissensrad | `content/wissensrad/fragen.txt` | 120 (20 je Kategorie) | Notiztyp „Quizfrage“, `Schwierigkeit` 1–3, `Kategorie` (6 Schlüssel) |
| Bibel (Bibel-Quiz und Schatzleiter) | `content/bibelquiz/fragen.txt` | 168 | dieselben; `Stufe` 1–5 (19/39/42/35/33) für die Schatzleiter, `Schwierigkeit` 1–3 (43/78/47) |
| Schätzen, Zeitstrahl, Mehrheit | `content/klassenspiele/*.txt` | 60 / 101 / 35 | eigene Notiztypen (Schätzfrage, Ereignis) |
| Paare, Quartett, Wortspiele | `content/paare`, `quartett`, `wortspiele` | je 27–94 | Paar, Quartettkarte, Begriff |

- Alle Kataloge sind schon **Anki-Textdateien** (#792). Der Notiztyp „Brett & Blatt: Quizfrage“ (`BUB_QUIZ_FIELDS` in `packages/engine/src/anki/gameNotetypes.ts`) hat genau die Felder, die beide Quizspiele brauchen: `Frage`, `Richtig`, `Falsch 1–3`, `Erklärung`, `Quelle`, `Bild`, `Stufe` (1–5), `Schwierigkeit` (1–3), `Kategorie`. **Ein gemeinsamer Pool braucht also kein neues Format.**
- Wissensrad-Plan: Ziel 900 Fragen (150 je Kategorie, je ein Drittel leicht, mittel, schwer), von Claude geschrieben, Cornelius prüft Stichproben (Entscheidung 23.11.2026). Zielgruppe dort „ab etwa 10 Jahren“.
- Die Schatzleiter braucht 15 Fragen je Leiter, 3 je Stufe, also viele Fragen in den Stufen 4–5.

## 2. Kategorien für Klasse 3–7

Grundlage: der Perspektivrahmen Sachunterricht der GDSU (fünf Perspektiven: Natur, Technik, Raum, Gesellschaft, Geschichte; dazu Querthemen Mobilität, Nachhaltigkeit, Gesundheit, Medien), die KMK-Bildungsstandards Deutsch und Mathematik für Klasse 4 (Fassung 2022) und die üblichen Fächer der Klassen 5–7 (Erdkunde, Geschichte, Biologie, Physik/NaWi, Deutsch, Englisch, Religion/Ethik, Musik, Kunst, Sport). Die Lehrpläne unterscheiden sich je Land und Schulform; die Themen unten kommen in den meisten vor. Bei der Ausarbeitung gegen einen konkreten Lehrplan prüfen, z. B. LehrplanPLUS Bayern.

Die sechs Wissensrad-Kategorien tragen gut. Jede bekommt Themen als Anki-Unterschlagwort:

| Kategorie (Schlüssel) | Klasse 3–4 | Klasse 5–7 |
|---|---|---|
| **Länder & Orte** (`orte`) | Heimat, Bundesländer, große Flüsse und Städte, Himmelsrichtungen, Karte und Kompass, Kontinente und Ozeane | Europa und Hauptstädte, Gebirge, Klimazonen, Wüste und Regenwald, Wahrzeichen, Flaggen, Gradnetz |
| **Geschichte** (`geschichte`) | Früher und heute, Ritter und Burgen, Dinosaurier und Steinzeit, Heimatgeschichte | Steinzeit, Ägypten, Griechen, Römer, Germanen, Mittelalter (Stadt, Kloster, Lehnswesen), Entdecker, ab Klasse 7 Reformation und Frühe Neuzeit |
| **Natur & Technik** (`natur`) | Haus-, Wald-, Bauernhof- und Meerestiere, Pflanzen, Körper und Gesundheit, Wetter, Wasser, Magnet, Strom, Licht, Schall, Fahrzeuge | Wirbeltiere und Klassen, Zelle, Ökosystem Wald und See, Sonnensystem, Stoffe und Aggregatzustände, Energie, einfache Maschinen, Erfindungen, Umwelt |
| **Kunst & Sprache** (`kunst`) | Wortarten, Rechtschreibung, Märchen, Kinderbücher, Reime, Musikinstrumente, Farben | Satzglieder, Redewendungen, Sagen und Mythen (griechische Sagen in Klasse 6), Fabeln, englische Wörter, Komponisten, Maler, Baustile |
| **Sport & Spiel** (`sport`) | Sportarten, Ballspiele, Spielplatz, Brett- und Kartenspiele | Regeln, Olympische Spiele, Sportgeräte, Fair Play, Spiele aus aller Welt (Verweis auf eigene Spiele der Sammlung) |
| **Alltag & Unterhaltung** (`alltag`) | Verkehr und Fahrradprüfung, Geld und Einkaufen, Uhr und Kalender, Feste und Bräuche, Berufe, Ernährung | Religionen und Feiertage, Kinderrechte und Demokratie, Medien und Sicherheit im Netz, Nachhaltigkeit im Alltag |

**Mögliche Zusatzpakete** (eigene Kategorie, wählbar wie das Bibel-Paket): Mathe-Knobeln (Kopfrechnen, Formen, Größen; passt zu `content/paare`), Englisch, Bibel (vorhanden), Tiere (für die Jüngsten).

**Ausschließen:** Popkultur und Prominente (veraltet schnell, Rechte an Namen und Bildern), Rekorde und Amtsinhaber, Gewalt und Kriegsdetails in den unteren Stufen (siehe Regeln in `wissensrad.md`).

## 3. Fragetypen

| Typ | Beispiel | Notiztyp heute | Spiele heute |
|---|---|---|---|
| **Auswahl aus vier** | „Welcher Fluss fließt durch Köln?“ | Quizfrage | Wissensrad, Schatzleiter, Bibel-Quiz, Quiz-Hülle |
| **Wahr oder falsch** | „Wale sind Fische.“ | Quizfrage mit zwei Antworten (fehlt) | – |
| **Bildfrage** | Flagge, Tier, Wahrzeichen, Instrument zeigen | Quizfrage mit `Bild` | alle Quizfrage-Spiele (Bilder aus Wikimedia Commons, Lizenz je Bild) |
| **Emoji-Rätsel** | 🍎🌳🧒 → Wer bin ich? | Quizfrage mit Emoji in `Bild` | Schatzleiter (Bibel) |
| **Schätzfrage** | „Wie viele Knochen hat ein Erwachsener?“ | Schätzfrage | Schätzen |
| **Reihenfolge / Zeitstrahl** | Römer vor oder nach Ägyptern? | Ereignis | Zeitstrahl |
| **Zuordnung** | Land ↔ Hauptstadt, Tier ↔ Junges | Paar | Paare (Memory) |
| **Was gehört nicht dazu?** | Adler, Spatz, Fledermaus, Amsel | Quizfrage (die Lösung ist der Außenseiter) | wie Auswahl |
| **Lückentext** | „Der Rhein mündet in die …“ | Anki-Cloze | nur Karteikasten |
| **Hörfrage** | Tierstimme, Instrument | – (Klänge im privaten Repo, ElevenLabs-Lizenz) | – |

**Für den gemeinsamen Pool zählt vor allem die Auswahl aus vier.** Wahr/falsch, Außenseiter, Bild- und Emoji-Fragen lassen sich darin abbilden und laufen in beiden Spielen ohne neuen Code. Schätz-, Reihenfolge- und Zuordnungsfragen haben eigene Notiztypen und Spiele. Sie wachsen mit, gehören aber nicht in Wissensrad und Schatzleiter.

## 4. Quellen und Lizenzen

Alle Inhalte stehen unter CC BY-SA 4.0. Quellen müssen dazu passen.

| Quelle | Lizenz | Umfang | Eignung |
|---|---|---|---|
| **Eigene Fragen (Claude)** | eigene, CC BY-SA 4.0 | beliebig | Bisheriger Weg (Wissensrad, Bibel). Volle Kontrolle über Ton, Alter und Ausgewogenheit. Kostet Zeit, Fakten müssen geprüft werden (Beleg in `Quelle`). |
| **Wikidata** | CC0 | Millionen Fakten | Ideal für Fragen nach Schema: Hauptstadt, Kontinent, Fluss, Tierklasse, Erfinder, Flagge. Falsche Antworten aus derselben Klasse. Risiko: unbekannte Einträge. Abhilfe: nur Einträge mit Klexikon-Artikel bzw. vielen Sprachversionen. Ein fertiger offener Datensatz mit Kinderfragen aus Wikidata wurde nicht gefunden; ein Generator müsste selbst gebaut werden. |
| **Klexikon** (ZUM) | CC BY-SA | etwa 3.500–5.000 Artikel für 5–15 Jahre | Kein Fragenkatalog, aber der beste **Altersfilter und Beleg**: Was im Klexikon steht, passt zur Zielgruppe. Fragen daraus nennen den Artikel in `Quelle`. Auch MiniKlexikon für Klasse 3. |
| **Open Trivia DB** | CC BY-SA 4.0 | 21.735 Fragen, davon 5.299 geprüft (Abfrage 1.12.2026), 24 Kategorien | Englisch, stark US- und Popkultur-lastig (Filme, Spiele, Anime). Übersetzen und anpassen ist erlaubt (Bearbeitung, Namensnennung, gleiche Lizenz). Brauchbar wohl nur ein kleiner Teil aus Geography, Science & Nature, Animals, History, Mythology. Nur mit Herkunftsangabe je Frage. |
| Wikipedia | CC BY-SA | – | Beleg wie bisher; für Klasse 3–5 oft zu schwer formuliert. |
| Quizbücher, Hasbro-Karten, Ratgeberseiten (studyflix, ahaslides, familie.de) | urheberrechtlich geschützt | – | **Nicht übernehmen.** Einzelne Fakten sind frei, Wortlaut und Auswahl einer Sammlung nicht (Sammelwerk bzw. Datenbankherstellerrecht, §§ 4, 87a UrhG). |
| LearningApps, Wordwall, Kahoot | Lizenz je Ersteller, meist keine | – | Nicht als Quelle nutzen. |

## 5. Lösungsvorschläge

### A – Alles selbst schreiben (bisheriger Weg, nur größer)

Claude schreibt die Fragen in Paketen je Kategorie und Thema, mit Klexikon- oder Wikipedia-Beleg. Cornelius prüft Stichproben.
- **Plus:** gleichmäßige Qualität, kindgerechter Ton, keine Lizenzfragen, jede Frage mit Erklärung.
- **Minus:** langsam. Die Fakten müssen einzeln geprüft werden; bei Tausenden Fragen ist das die eigentliche Arbeit.
- **Größe:** realistisch 1.500–3.000.

### B – Generator aus Wikidata, gefiltert über Klexikon

Ein Skript (`scripts/fragen/wikidata.mjs`) fragt Wikidata nach festen Mustern ab und schreibt Anki-Notizen mit fester guid (`bub:kompendium:wd-<Q-Nummer>-<muster>`). Es nimmt nur Einträge mit Klexikon-Artikel, die Stufe ergibt sich aus der Bekanntheit.
- **Plus:** Tausende Fragen, nachprüfbar (Q-Nummer als Quelle), leicht zu erneuern.
- **Minus:** Nur Fakten nach Schema, gleichförmig („Wie heißt die Hauptstadt von …“), keine Erklärungen ohne Nachbearbeitung. Geschichte, Sprache und Alltag lassen sich kaum erzeugen. Braucht Netzzugriff auf query.wikidata.org.
- **Größe:** 3.000–10.000, stark auf Orte und Natur.

### C – Mischung (Empfehlung)

- **Gerüst aus Wikidata** für Orte, Natur, Erfinder und Flaggen (B, mit KI-Nachbearbeitung der Erklärungen).
- **Selbst geschrieben** für Geschichte, Kunst & Sprache, Sport & Spiel, Alltag und alle Fragen der Stufen 4–5 (A).
- **Open Trivia DB** nur gezielt als Ideenquelle für einzelne Themen, übersetzt und mit Herkunft. Optional; kann auch ganz entfallen.
- **Bildfragen** (Flaggen, Tiere, Wahrzeichen) als eigener Schub, Bilder über `scripts/grafik` bzw. Commons mit Lizenzliste.
- **Größe:** Ausbau in Wellen: 1.500 → 3.000 → 6.000.

### D – Lehrplan zuerst

Wie C, aber geordnet nach Fach und Klassenstufe (Deutsch, Mathe, Sachunterricht, Erdkunde, Geschichte, Biologie …) statt nach den sechs Wissensrad-Kategorien. Das Wissensrad bekommt seine Kategorien über eine Zuordnungstabelle Fach → Kategorie.
- **Plus:** Lehrkräfte finden Stoff für ihre Klasse, passt zum Lernen-Hub und zu den Klassenpaketen.
- **Minus:** Manche Fächer (Mathe, Grammatik) passen schlecht ins Wissensrad. Mehr Planungsaufwand, die Lehrpläne unterscheiden sich je Land.

## 6. Aufbau des Pools (für alle Vorschläge gleich)

- **Eine Datei je Kategorie** unter `content/kompendium/<kategorie>.txt`, Notiztyp „Brett & Blatt: Quizfrage“, Stapel `Brett & Blatt::Kompendium::<Kategorie>`. Ein Lesepaket fasst sie zusammen. Wissensrad und Schatzleiter bekommen das Kompendium als Paket neben „Standard“ bzw. „Bibel“; die heutigen 120 Wissensrad-Fragen ziehen mit gleicher guid um.
- **Zwei Achsen der Schwierigkeit:** `Stufe` 1–5 (Schatzleiter) und `Schwierigkeit` 1–3 (Wissensrad) gibt es schon. Daraus abgeleitet: Stufe 1–2 → leicht, 3 → mittel, 4–5 → schwer. Dazu **Klassenstufe** als Anki-Schlagwort `klasse::3` … `klasse::7` („ab Klasse“), weil Schwierigkeit und Alter nicht dasselbe sind.
- **Schlagwörter** hierarchisch: `thema::orte::europa`, `fach::erdkunde`, `typ::bild`, `quelle::wikidata`/`quelle::opentdb`. Anki-Nutzer können so filtern, der Lernen-Hub später auch.
- **Prüfungen** (`tests/inhalte-anki.test.ts` erweitern): vier verschiedene Antworten, Erklärung vorhanden, Quelle als URL, guid eindeutig, Verteilung je Kategorie und Stufe innerhalb von Grenzen, keine doppelten Fragen (normalisierter Text).
- **Herkunft:** Fragen aus Open Trivia DB tragen die Herkunft in `Quelle`; der Lizenzhinweis kommt in `THIRD_PARTY.md` bzw. die Inhaltsnachweise.

## 7. Entscheidungen (Cornelius, 1.12.2026)

1. **Weg C (Mischung):** Wikidata-Generator für Orte, Natur und Flaggen; selbst geschrieben für Geschichte, Kunst & Sprache, Sport & Spiel, Alltag und alle Fragen der Stufen 4–5; Klexikon als Altersfilter und Beleg. Damit gilt die Ordnung nach den **sechs Wissensrad-Kategorien**, Fächer nur als Schlagwort `fach::…`.
2. **Erste Welle: 1.500 Fragen**, 250 je Kategorie über alle fünf Stufen. Danach Ausbau auf 3.000 und 6.000.
3. **Open Trivia DB systematisch:** alle kindgerechten Fragen aus Geography, Science & Nature, Animals, History und Mythology prüfen, übersetzen und anpassen; Popkultur-Kategorien bleiben draußen. Jede übernommene Frage trägt `quelle::opentdb` und die Herkunft in `Quelle`, Lizenzhinweis in den Inhaltsnachweisen.
4. **Zielgruppe ab Klasse 3:** Schlagwort `klasse::3` … `klasse::7` je Frage; Wissensrad und Schatzleiter bekommen eine Option „Klassenstufe“, die danach filtert. Das Wissensrad sinkt damit von „ab etwa 10“ auf „ab 8“.

## 8. Etappen

1. **K1 Gerüst (#1088) – umgesetzt (1.12.2026, Zweig `gemini/kompendium-k1`):** `content/kompendium/{orte,geschichte,natur,kunst,sport,alltag}.txt`, Leser/Schreiber in `contentPacks.ts`, `GET /kompendium/fragen` im Server und `kompendium/fragen.json` in der Web-App, Prüfungen in `tests/inhalte-anki.test.ts`, Umzug der 120 Wissensrad-Fragen mit gleicher guid (`content/wissensrad/fragen.txt` entfernt), Zählskript `scripts/kompendium/zaehlen.mjs`.
2. **K2 Wikidata-Generator (#1089) – umgesetzt (1.12.2026, Zweig `gemini/kompendium-k2`):** Skript `scripts/kompendium/wikidata.mjs` mit 14 Mustern in `scripts/kompendium/wikidata-muster.mjs`, Klexikon-Altersfilter, Cache außerhalb des Repos, Offline-Unit-Tests `tests/kompendium-wikidata.test.ts`; **401 neue Fragen** (Orte 215, Natur 152, Geschichte 34; Gesamtstand 521).
3. **K3 Open Trivia DB (#1090) – umgesetzt (1.12.2026, Zweig `gemini/kompendium-k3`):** Abrufskript `scripts/kompendium/opentdb.mjs` mit Cache außerhalb des Repos (`/tmp/kompendium-cache/opentdb`), 1.262 geprüfte Fragen aus den fünf Kategorien abgerufen, 322 kindgerecht übersetzt und ins Kompendium übernommen, 940 mit Begründung verworfen; Lizenznachweis (CC BY-SA 4.0) in `THIRD_PARTY.md` und `apps/web/src/components/LegalTexts.tsx`.
4. **K4 Eigene Fragen (#1091) – umgesetzt (1.12.2026, Zweig `gemini/kompendium-k4`):** **895 neue eigene Fragen** auf Basis von K1 + K2 + K3 (828 Fragen nach 15 bereinigten K2/K3-Dubletten) → **1.723 Fragen gesamt** (`orte` 393, `natur` 330, `geschichte` 250, `kunst` 250, `sport` 250, `alltag` 250; jede der 30 Kategorie×Stufe-Zellen ≥ 50).
5. **K5 Spiele (#1092) – umgesetzt (1.12.2026, Zweig `gemini/kompendium-k5`):** `grade` in `CompendiumQuestionData`/`WheelQuestion`/`LadderQuestion`, Paket „Allgemeinwissen“ (`kompendium`) in der Schatzleiter (neben „Bibel“), Option `klasse` (Alle Klassen, Klasse 3–7) mit Auffüllen in Wissensrad und Schatzleiter, Altersangabe im Wissensrad auf ab 8 Jahren / Klasse 3.
6. **K6 Bildfragen (#1093) – umgesetzt (1.12.2026, Zweig `gemini/kompendium-k6`):** 132 echte Wikimedia-Commons-Bilder als WebP unter `content/kompendium/bilder/` (3,9 MB gesamt, alle < 97 KB) mit `lizenzen.json`, Übernahme-Skript `scripts/kompendium/bild-uebernehmen.mjs`, Lizenztest `tests/kompendium-bilder.test.ts`, Bildanzeige mit `CardInspect` in Wissensrad und Schatzleiter sowie 132 Bildfragen (`typ::bild`) → **1.855 Fragen gesamt**.

## 9. Stand K2 (Wikidata-Generator, #1089)

- **Werkzeug:** `scripts/kompendium/wikidata.mjs` (`--help`, `--cache <Ordner>` Standard `/tmp/kompendium-cache/wikidata`, `--refresh`, `--dry-run`, `--muster`, `--stichprobe <n>`). Die 14 Muster liegen als reine Daten-/Transformationsfunktionen in `scripts/kompendium/wikidata-muster.mjs`; jedes Muster hat einen Offline-Unit-Test mit eingefrorener Beispielantwort in `tests/kompendium-wikidata.test.ts`.
- **Klexikon-Altersfilter & Schutz:** Alle 3.564 kanonischen Klexikon-Artikel werden über die MediaWiki-API von `klexikon.zum.de` zwischengespeichert und filtern die Wikidata-Treffer (mit Klexikon-URL als `Quelle`). Bestehende manuelle Fragen und Notizen mit Marker-Tag `geprueft` werden nie überschrieben; Dubletten (normalisierter Fragetext) und Fragen, deren Antwort schon wörtlich im Fragetext vorkommt, werden ausgelassen.
- **Muster und Zahlen (401 neue Fragen, Gesamtstand 521):**
  - **Länder & Orte (`orte`, +215 → 235):** `hauptstadt` (65), `haupt-land` (40), `kontinent` (35), `bl-haupt` (13), `stadt-bl` (30), `stadt-fluss` (20), `berg` (12).
  - **Natur & Technik (`natur`, +152 → 172):** `tierklasse` (100, mit Kladistik-Bereinigung `Vogel` vor `Reptil`), `elem-sym` (15), `sym-elem` (14), `planet-pos` (7), `mond-planet` (16).
  - **Geschichte (`geschichte`, +34 → 54):** `bauwerk` (14), `erfinder` (20, nur eindeutige Einzelerfinder in Wikidata).
- **Grenzen:** Der Schwerpunkt liegt naturgemäß auf stabilen Fakten der Stufen 1–3 in `orte` und `natur` (keine Einwohnerzahlen, Rekorde oder Amtsinhaber). Fragen für `kunst`, `sport`, `alltag` sowie anspruchsvollere Stufen 4–5 folgen in K3 (Open Trivia DB) und K4 (eigene Fragen).

## 10. Stand K3 (Open Trivia DB, 1.12.2026, #1090)

- **Abruf:** `scripts/kompendium/opentdb.mjs --fetch` lädt alle geprüften Fragen der fünf freigegebenen Kategorien (22 Geography, 17 Science & Nature, 27 Animals, 23 History, 20 Mythology; Typ `multiple` und `boolean`) mit Sitzungs-Token und Rate-Limit-Pause in einen Zwischenspeicher außerhalb des Repos (`/tmp/kompendium-cache/opentdb`; Rohdaten nie im Repo).
- **Zahlen:** **1.262 eindeutige Fragen** abgerufen → **322 übernommen** und übersetzt (Kompendium wächst von 120 auf **442 Fragen**), **940 verworfen** (Einzelprotokoll in `protocol.md`/`protocol.json` im Zwischenspeicher):
  - Geography (22): 383 abgerufen, 103 übernommen, 280 verworfen
  - Science & Nature (17): 299 abgerufen, 73 übernommen, 226 verworfen
  - Animals (27): 99 abgerufen, 42 übernommen, 57 verworfen
  - History (23): 410 abgerufen, 68 übernommen, 342 verworfen
  - Mythology (20): 71 abgerufen, 36 übernommen, 35 verworfen
- **Zielkategorien im Kompendium (+322 neu):** `orte` +105 (125), `natur` +108 (128), `geschichte` +62 (82), `kunst` +39 (59), `alltag` +7 (27), `sport` +1 (21). Stufen: St. 1: 75, St. 2: 91, St. 3: 149, St. 4: 97, St. 5: 30; Klassen: Kl. 3: 68, Kl. 4: 74, Kl. 5: 121, Kl. 6: 139, Kl. 7: 40.
- **Auswahlkriterien & Anpassungen:** Nur Faktenfragen für Klasse 3–7 mit eigener kindgerechter Erklärung (1–2 Sätze) und eigenem Beleg (Klexikon oder deutsche Wikipedia) in `Quelle`. Deterministische `guid` `bub:kompendium:otdb-<8-stelliger SHA-256-Hash der englischen Originalfrage>`, Schlagwort `quelle::opentdb`. Da Wissensrad/Schatzleiter und `tests/inhalte-anki.test.ts` derzeit vier verschiedene Antworten erwarten, wurden ausgewählte `boolean`-Fragen als vollwertige Vierfach-Auswahlfragen (`typ::auswahl`) umformuliert.
- **Verworfene (940):** v. a. weniger passend für Kl. 3–7 / Auswahlkontingent (315), zu speziell / Oberstufen- und Detailwissen (199+), US-spezifische Fragen (143), Kriegs-, Militär- oder Gewaltdetails (103), Dubletten zu bestehenden Kompendium-Fragen (29) oder innerhalb OpenTDB (43+), Popkultur/Marken/veraltende Fakten (26+), englische Wortspiele/Sammelbegriffe sowie 6 sachlich fehlerhafte oder irreführende OpenTDB-Einträge (u. a. UN-Mitgliederzahl 195 statt 193, „keine Wüste in Europa“, 23 statt 46 Chromosomen, 32 Zähne ohne Weisheitszähne, Ribosomen als DNA-Synthese).
- **Lizenznachweis (CC BY-SA 4.0):** eingetragen in `THIRD_PARTY.md` („Open Trivia Database (opentdb.com), CC BY-SA 4.0, übersetzt und bearbeitet“) sowie im Impressum der Web-App (`apps/web/src/components/LegalTexts.tsx`).

## 11. Stand K4 (Eigene Fragen bis 1.500+, 1.12.2026, #1091)

- **Zusammenführung K1 + K2 + K3:** 828 Fragen nach Bereinigung von 15 Dubletten zwischen K2 und K3 in `orte.txt`.
- **Ergänzt (+895 eigene Fragen, `guid` `bub:kompendium:<kategorie>-<nnn>`, `quelle::eigen`):**
  - **Länder & Orte (`orte`, +68 → 393):** St. 4 (+23 → 50), St. 5 (+45 → 50); 8 `typ::aussenseiter`, 4 `typ::emoji`.
  - **Natur & Technik (`natur`, +50 → 330):** St. 1 (+8 → 50), St. 5 (+42 → 50); 6 `typ::aussenseiter`, 4 `typ::emoji`.
  - **Geschichte (`geschichte`, +134 → 250):** exakt 50 je Stufe 1–5, Kl. 3–7: 40/50/60/55/45; 15 `typ::aussenseiter`, 8 `typ::emoji`.
  - **Kunst & Sprache (`kunst`, +191 → 250):** exakt 50 je Stufe 1–5, Kl. 3–7: 42/48/58/56/46; 20 `typ::aussenseiter`, 10 `typ::emoji`.
  - **Sport & Spiel (`sport`, +229 → 250):** exakt 50 je Stufe 1–5, Kl. 3–7: 40/50/60/55/45; 25 `typ::aussenseiter`, 12 `typ::emoji`.
  - **Alltag & Unterhaltung (`alltag`, +223 → 250):** exakt 50 je Stufe 1–5, Kl. 3–7: 40/50/60/55/45; 25 `typ::aussenseiter`, 12 `typ::emoji`.
- **Gesamtbestand nach Welle 1 (K1–K4): 1.723 Fragen** (`eigen` 1.015, `wikidata` 401, `opentdb` 307), jede Kategorie ≥ 250, jede der 30 Kategorie×Stufe-Zellen ≥ 50, alle Themen je Kategorie ≤ 15 %, 0 normalisierte Dubletten über alle sechs Dateien.

## 12. Stand Antwortlänge (2.12.2026, #1102)

- **Messung** (`node scripts/kompendium/zaehlen.mjs`, letzter Block): Anteil der Fragen, in denen die richtige Antwort strikt die längste ist. Vorher: Natur & Technik 47 %, Alltag 32 %, Geschichte 32 %, Sport 31 %, Kunst 29 %, Länder & Orte 19 % (gesamt 31 %, Zufall wäre 25 %). **Nachher: alle Kategorien höchstens 29 %, gesamt 25 %.**
- **Ursache in Natur & Technik:** nicht eigene Fragen, sondern vor allem die Wikidata-Schablonen. 66 der 100 Fragen „Zu welcher Tiergruppe zählt man …?“ hatten „Säugetier“ (9 Zeichen) als längste Antwort gegen Ablenker wie „Fisch“ oder „Insekt“; dazu Elemente, Planeten, Monde. Die eigenen Fragen sind in Natur & Technik weiter bei 47 % (Kategorie insgesamt 26 %).
- **Generator:** `balanceWrongByLength` in `scripts/kompendium/wikidata-muster.mjs` ersetzt, wenn die richtige Antwort länger ist als jede falsche, die kürzeste falsche durch eine gleich lange oder längere aus einem Pool, der nie richtig sein kann (Tierklassen: `ANIMAL_EXTRA_GROUPS` = Spinnentier, Krebstier, Weichtier; sonst die übrigen Antworten desselben Musters). `makeQuestion` nimmt dafür den Parameter `pool`; angeschlossen sind `tierklasse`, `elem-sym`, `sym-elem`, `planet-pos`, `mond-planet`, `bauwerk`, `erfinder`.
- **Bestand:** `node scripts/kompendium/laenge-angleichen.mjs [--schreiben]` wendet denselben Helfer auf die vorhandenen Wikidata-Fragen an (87 Fragen), ohne Netz. Dazu 28 Fragen in Alltag, Geschichte und Sport von Hand (längerer, weiterhin eindeutig falscher Ablenker). **Geändert wurden nur die Spalten „Falsch 1–3“**; Kennung, richtige Antwort, Erklärung, Quelle, Stufe und Tags blieben gleich (im PR belegt).
- **Test** (`tests/inhalte-anki.test.ts`, „Kompendium: Antwortlänge“): je Kategorie höchstens 33 %.
- **Nicht umgesetzt:** Die zweite Regel aus dem Issue („keine Antwort kürzer als ein Drittel der längsten“) würde 66 völlig unauffällige Fragen treffen (z. B. „Finnland“ neben „Bosnien und Herzegowina“) und ist deshalb kein Test. Bei den selbst geschriebenen Fragen in Natur & Technik (47 %) und den übersetzten (38 %) liegt der Anteil weiter über dem Zufall; die Kategorie insgesamt liegt darunter.

## 13. Stand Länder & Orte, Stufe 3–5 (2.12.2026, #1103)

- **Vorher/nachher** (Fragen je Stufe in Länder & Orte): 164 / 127 / 63 / 62 / 52 → **164 / 127 / 93 / 105 / 106** (468 → 595). Stufe 3–5 haben je mindestens 90.
- **127 neue eigene Fragen** (`bub:kompendium:orte-069` bis `orte-195`, Tags `quelle::eigen`, `fach::erdkunde`, Beleg je Frage auf de.wikipedia.org, alle 125 Links erreichbar): Hauptstädte der übrigen Kontinente und weniger bekannter Länder, Landeshauptstädte Österreichs, Gewässer, Meere und Kanäle, Gebirge, Klimazonen und Gradnetz, Inseln und Halbinseln, Städte und Wahrzeichen, Deutschland (Flüsse, Seen, Bundesländer).
- **Dubletten:** 143 Entwürfe, 52 verworfen, weil dieselbe Frage oder dieselbe Hauptstadt schon als Wikidata-Frage in Stufe 1–2 stand (z. B. alle Landeshauptstädte, die großen Hauptstädte). Stufe 5 wurde deshalb mit selteneren Hauptstädten und schwereren Themen aufgefüllt.
- **Nicht umgesetzt:** der optionale Ausbau von Natur & Technik (+20 in Stufe 4, +30 in Stufe 5). Natur & Technik hat 59 / 50 Fragen in Stufe 4 / 5; die Schatzleiter braucht drei je Stufe, das genügt. Stufe 3 (111) ist unverändert.
- **Wikidata-Generator** nicht erweitert: Das Netz zu `query.wikidata.org` wurde nicht geprüft; der Weg über eigene Fragen genügte für das Ziel. Neue schwere Muster wären ein eigener Schritt.

## 14. Sonderkategorien Star Trek & Star Wars (2.12.2026)

- **Umfang:** Zwei eigenständige Kompendium-Dateien `content/kompendium/star-trek.txt` und `content/kompendium/star-wars.txt` mit je **400 eigenen deutschen Fragen** (`bub:kompendium:star-trek-001` … `400`, `bub:kompendium:star-wars-001` … `400`; `quelle::eigen`, `typ::auswahl`), exakt **80 je Stufe 1–5** (`Schwierigkeit` 1–3 automatisch abgeleitet).
- **Kanon-Abgrenzung:**
  - **Star Trek:** alle Kanon-Serien und Kinofilme (TOS, TAS, TNG, DS9, VOY, ENT, DIS, PIC, SNW, LD, PRO, Filme I–XIII inkl. Kelvin-Zeitlinie).
  - **Star Wars:** aktueller Kanon (Episoden I–IX, Rogue One, Solo sowie The Clone Wars, Rebels, The Mandalorian, Andor, Ahsoka, Obi-Wan Kenobi, The Bad Batch, Das Buch von Boba Fett, The Acolyte, Skeleton Crew).
- **Themenverteilung:** je Kategorie 6 Themen-Tags (`figuren`, `schiffe`, `orte`, `spezies`, `handlung`, `hintergrund`):
  - Star Trek: `figuren` 80, `schiffe` 70, `handlung` 68, `spezies` 62, `orte` 60, `hintergrund` 60.
  - Star Wars: `figuren` 73, `handlung` 72, `schiffe` 66, `orte` 64, `spezies` 63, `hintergrund` 62.
- **Qualität & Lizenzen:** Alle Fragen und Erklärungen wurden vollständig selbst auf Deutsch formuliert (CC BY-SA 4.0; keine Text- oder Bildübernahmen aus Memory Alpha CC BY-NC 4.0). Alle 380 bzw. 383 eindeutigen Quellen-URLs (Memory Alpha de, Jedipedia, Wookieepedia, Wikipedia) wurden mit `node scripts/kompendium/sonder-pruefen.mjs --links` per MediaWiki-API geprüft. Antwortlängen-Anteil (#1102): Star Trek 19 %, Star Wars 17 % (Ziel ≤ 30 %).
- **Einbindung:** `COMPENDIUM_SPECIAL_CATEGORIES` in `packages/engine/src/anki/contentPacks.ts` (getrennt vom 6-Kategorien-Allgemeinwissen); direkt wählbare Pakete in **Die Schatzleiter** (`star-trek`, `star-wars`), Server-Endpunkte `GET /kompendium/star-trek` und `/kompendium/star-wars`, Offline-JSON sowie automatischer `.txt`/`.apkg`-Export im Lernen-Hub.

## Quellen der Recherche

- Open Trivia DB: [API](https://opentdb.com/api_config.php), Zählung über `api_count_global.php` (1.12.2026); Lizenz CC BY-SA 4.0 laut [Public APIs](https://publicapis.dev/resource/open-trivia/357d1629-fc30-450c-8d6d-469b35d6a163)
- Klexikon: [Wikipedia](https://www.wikipedia.com/wiki/Klexikon), [Meta-Wiki](https://meta.wikimedia.org/wiki/Klexikon), [Friedrich Verlag](https://www.friedrich-verlag.de/friedrich-plus/schule-paedagogik/digitale-schule/digital-unterrichten/wissensdatenbank-fur-kinder-wie-gut-ist-klexikon-23775), [Liste der Kinder-Wikis](https://meta.wikimedia.org/wiki/List_of_wikis_for_children)
- Perspektivrahmen Sachunterricht: [Kerncurriculum Niedersachsen](https://ltdata1.informatik.uni-hamburg.de/HCDS/EDU/pdfs/SU_0901_NI_GrS.pdf), [Leitfaden Schleswig-Holstein](https://fachportal.lernnetz.de/files/Fachanforderungen%20und%20Leitf%C3%A4den/Grundschule_Primarstufe/Leitf%C3%A4den%20barrierearm/Leitfaden_Sachunterricht_GS_barrierearm%5B15003%5D.pdf), [Klinkhardt](https://www.klinkhardt.de/newsite/media/20130314_9783781519923Inh.pdf)
- KMK-Bildungsstandards Primarbereich: [KMK](https://www.kmk.org/bildungsministerkonferenz/vertiefende-bildungsinhalte/bildungswege-und-schulabschluesse/grundschule-primarbereich.html), [IQB Mathematik](https://www.iqb.hu-berlin.de/vera/wissrahmen/vera/wissrahmen/kompetenzen/Mathe_primar.pdf)
- Lehrpläne 5–7: [LehrplanPLUS Bayern Biologie 5](https://www.lehrplanplus.bayern.de/jgs/5/fach/biologie), [Bildungsserver Saarland](https://www.saarland.de/mbk/DE/portale/bildungsserver/schulen-und-bildungswege/lehrplaene/lehrplaene.allgemeinbildende/gymnasium.lehrplaene)
- Wikidata und Fragengeneratoren: [Scharpf u. a. 2022](https://arxiv.org/abs/2211.08361)
- Datenbankschutz: [Uni Bremen](https://www.uni-bremen.de/urheberrecht/wissensplattform/9-schutz-von-datenbanken), [§ 4 UrhG](https://www.gesetze-im-internet.de/urhg/__4.html)
- LearningApps: [Rechtliches](https://learningapps.org/rechtliches.php)
- Fragetypen: [Moodle](https://docs.moodle.org/de/Fragetypen), [ILIAS (KIT)](https://www.zml.kit.edu/downloads/ILIAS_Fragetypen.pdf)
- Trivial Pursuit Familien-Edition (Kinder- und Erwachsenenkarten getrennt): [Hasbro](https://consumercare.hasbro.com/en-gb/product/trivial-pursuit-family-edition-game/4E0AB870-BF38-4813-B916-AF2297E66BBA)
