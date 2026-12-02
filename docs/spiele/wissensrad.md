# Wissensrad

*Issue [#762](https://github.com/ichthys2k/brett-und-blatt/issues/762). Quiz-Brettspiel für 2–6 Spieler oder Teams ab 8 Jahren (Klasse 3). Wer auf dem Rad würfelt, beantwortet Fragen aus sechs Wissensgebieten, sammelt an den sechs Speichenenden je ein Stück seines Rades und gewinnt mit der Schlussfrage in der Nabe.*

> **Name und Herkunft:** eigene Fassung in der Art von „Trivial Pursuit“ (Chris Haney und Scott Abbott, 1979/1981, heute Hasbro). Nach der Regel des Projekts gibt es keinen Nachbau eines Verlagsspiels: Name, Brettbild, Farben, Kategorien und **alle Fragen** sind eigen; die Mechanik (Rad mit Speichen, Würfeln, Kategoriefelder, Stücke sammeln, Schlussfrage in der Mitte) ist übernommen. Fragen des Originals werden nie übernommen, auch nicht umformuliert. Arbeitstitel „Wissensrad“, id `knowledge-wheel`, Klassenpräfix `wr-`. Recherche und erste Entscheidungen von Cornelius am 23.11.2026.

| Steckbrief | |
|---|---|
| Spieler | 2–6 (Plätze), jeder Platz kann ein Team sein |
| Dauer | 20–60 Minuten je nach Option |
| Modi | Solo gegen Bots, Hot-Seat, online |
| Muster | Zug um Zug; während der Frage verdeckt (Lösung erst nach der Antwort), optional gleichzeitiges Mitraten |
| Bausteine | `NetBoard` (Rad als Graph), `Die3D`, Fragenkatalog wie Bibel-Quiz (`prepare`, Server-Route), `CardInspect` für die Fragekarte, `SeatRing` |
| Aufwand | Regeln M, Oberfläche M–L, Bot S, **Fragen L** |
| Ordner | `packages/games/knowledge-wheel` |
| Anlegen | `corepack pnpm neues-spiel knowledge-wheel "Wissensrad"`, danach `corepack pnpm install`; bis zur Freigabe `draft: true` |

## Recherche: Regeln des Vorbilds

Aus Wikipedia, Regelseiten und Anleitungen verschiedener Ausgaben (Quellen unten). Die Ausgaben unterscheiden sich in Einzelheiten.

- **Brett:** sechseckige Nabe in der Mitte, sechs Speichen, ein Außenring. An jedem Speichenende ein Kategorie-Hauptfeld. Übliche Aufteilung: 42 Ringfelder (6 Hauptfelder + 6 × 6 Felder dazwischen), 6 × 5 Speichenfelder, die Nabe – zusammen 73. Auf dem Ring 12 Felder „Nochmal würfeln“ (zwei je Abschnitt).
- **Kategorien** (klassisch, je mit Farbe): Erdkunde, Unterhaltung, Geschichte, Kunst & Literatur, Natur & Wissenschaft, Sport & Freizeit.
- **Zug:** ein Würfel, genau so weit ziehen. Richtung frei, an Kreuzungen (Nabe, Hauptfelder) abbiegen erlaubt, innerhalb eines Zuges nicht umkehren. Start in der Nabe.
- **Frage:** Ein Mitspieler liest eine Frage aus der Farbe des Zielfelds vor. Richtig → nochmal würfeln. Falsch → der Nächste ist dran.
- **Stücke:** Richtig auf einem Hauptfeld → Stück dieser Farbe (nur einmal je Farbe).
- **Nabe:** Wer ohne alle Stücke in der Nabe landet, wählt die Kategorie frei. Mit allen sechs muss man die Nabe genau erreichen; dann wählen die Mitspieler die Kategorie der Schlussfrage. Richtig → Sieg; falsch → im nächsten Zug wieder hinaus und neu anlaufen.
- **Abweichungen je Ausgabe:** Abkürzungsfelder, Joker auf dem Würfel (beliebiges Hauptfeld), manche Bretter ohne „Nochmal würfeln“; Familienausgaben mit getrennten Karten für Kinder.

## Regeln von Wissensrad

- **Brett:** eigenes Rad mit 73 Feldern wie oben, aber eigenes Bild (Wagenrad bzw. Mühlrad im Stil der Taverne, siehe Stilbibel). Die Nabe heißt „Nabe“, die Hauptfelder „Ecken“.
- **Kategorien (eigene Farben aus der Stilbibel):** Länder & Orte, Geschichte, Natur & Technik, Kunst & Sprache, Sport & Spiel, Alltag & Unterhaltung.
- **Zug:** würfeln, Ziel wählen (die Oberfläche hebt alle erreichbaren Felder hervor), Frage der Feldfarbe beantworten. „Nochmal würfeln“ ohne Frage. Richtig → nochmal; falsch → nächster Platz.
- **Ecken, Nabe, Schlussfrage** wie beim Vorbild. Die Kategorie der Schlussfrage wählen im Online-Spiel die anderen Plätze per Abstimmung (Gleichstand: Zufall aus dem Seed), gegen Bots wählt der Bot die schwächste Kategorie des Gegners.
- **Antworten (Entscheidung Cornelius 23.11.2026):** Standard sind **4 Antwortmöglichkeiten**, das Spiel prüft selbst (Bots, online, Steuerkreuz). Für Runden an einem Gerät gibt es den Modus **„Offen wie am Tisch“**: Frage zeigen, laut antworten, Lösung aufdecken, die Mitspieler bestätigen richtig/falsch (bei einem Bot im Spiel nicht wählbar).

## Optionen

| Option | Werte | Standard |
|---|---|---|
| Stücke zum Sieg (`wedges`) | 3, 6 | 6 |
| Schlussfrage (`finale`) | an, aus (sechs Stücke + Nabe genügt) | an |
| Antworten (`answerMode`) | 4 Möglichkeiten, offen wie am Tisch | 4 Möglichkeiten |
| Schwierigkeit (`difficulty`) | Leicht, Gemischt, Schwer, Steigend mit der Zahl der Stücke | Gemischt |
| Klassenstufe (`klasse`) | Alle Klassen, Klasse 3–7 (nur Fragen mit `grade ≤ gewählt`, Auffüllen aus höheren Klassen falls nötig) | Alle Klassen |
| Mitraten (`guessAlong`) | an, aus – die anderen raten verdeckt mit und sammeln Bonuspunkte für die Rangfolge | aus |
| Fragenpaket (`pack`, verborgen) | Standardkatalog oder Lernpaket (später, siehe unten) | Standard |
| Bedenkzeit | über `timePresets`: frei, 30 s, 15 s je Frage | frei |

## Fragenkatalog

- **Quelle (Entscheidung Cornelius 23.11.2026):** Claude schreibt die Fragen selbst, Lizenz CC BY-SA 4.0 wie alle Inhalte; Cornelius prüft Stichproben. Ziel zum Start: **150 Fragen je Kategorie (900)**, je ein Drittel leicht, mittel, schwer.
- **Format** in `content/wissensrad/fragen.json` (Vorbild `content/bibelquiz/fragen.json`): `id`, `category`, `difficulty` (1–3), `question`, `options` (vier, `options[0]` richtig, die Oberfläche mischt deterministisch), `answer` (Kurzform für den offenen Modus), `info` (ein, zwei Sätze Hintergrund), optional `source` (Beleg-Link, etwa Wikipedia).
- **Regeln für Fragen:** eindeutige, nachprüfbare Fakten; keine Fragen, deren Antwort schnell veraltet (Rekorde, Amtsinhaber, „aktuell“), oder nur mit Jahreszahl („seit 2026“); deutschsprachiger Blick, aber nicht nur Deutschland; keine Fragen zu Verlagsspielen oder Marken, die nach Werbung klingen; falsche Antworten plausibel, nicht albern. Jede Frage bekommt beim Schreiben einen Beleg; `tests/` prüft Format, Eindeutigkeit der `id`, keine doppelten Fragen, vier verschiedene Optionen.
- **Auslieferung** wie beim Bibel-Quiz: Server-Route `GET /wissensrad/fragen` mit `version`, Web-App über `GameModule.prepare`, Rückfall auf die mitgelieferte Datei (PWA), nicht im JS-Bundle (`tests/repo.test.ts`).
- **Später:** Themenpakete aus vorhandenen Katalogen (Bibel-Quiz als Kategorie „Bibel“, Zeitstrahl für Geschichte) und Lernpakete der Klassen (#101) als eigener Satz von sechs Kategorien, damit Lehrkräfte Wissensrad mit Schulstoff füllen können.

## Spielmodell

- **Brett** als feste Daten: Knoten mit Art (`hub`, `corner`, `spoke`, `ring`, `again`), Kategorie und Nachbarn. Erreichbare Ziele per Tiefensuche über genau `n` Schritte ohne Umkehren (Vorgänger merken); unterschiedliche Wege zum selben Ziel zählen als ein Zug.
- **Phasen:** `roll` → `move` (Zielfeld wählen) → `question` (Antwort bzw. im offenen Modus `reveal` und `judge`) → `finaleVote` (Schlusskategorie) → wieder `roll` oder nächster Platz.
- **Züge:** `{ t: 'roll' }`, `{ t: 'move', to }`, `{ t: 'answer', option }`, `{ t: 'reveal' }`, `{ t: 'judge', correct }`, `{ t: 'vote', category }`, beim Mitraten `{ t: 'guess', option }` gleichzeitig für die anderen Plätze.
- **Zufall:** Würfel und Fragenreihenfolge aus dem Seed-Rng; je Kategorie ein gemischter Stapel aus Frage-ids, gezogene werden nicht wiederholt, leere Stapel neu gemischt.
- **Geheimnisse:** `playerView` zeigt nur die aktuelle Frage mit gemischten Optionen, **nicht** die Lösung (bis zur Auflösung) und **nicht** die Stapel; `rng` genullt. `solutionOf` für Bot und `sampleHidden` wie beim Bibel-Quiz. Im Speicher des Browsers bleibt der Katalog sichtbar (wie beim Bibel-Quiz bekannt und hingenommen).
- **Zugtexte** (`describe.ts`): „Auf Feld 12 (Geschichte)“, „Antwort B: Rom“, „Würfeln“ usw.

## Bot

- Je Stufe und Kategorie eine Trefferquote (leicht ~45 %, mittel ~65 %, schwer ~85 %, schwere Fragen jeweils weniger), je Bot ein kleiner Zufallsbonus für eine „Lieblingskategorie“ aus dem Seed, damit Bots verschieden wirken. Falsche Antworten wählt er zufällig unter den falschen Optionen.
- **Ziehen:** Bewertung jedes Ziels: Ecke mit fehlendem Stück hoch, „Nochmal würfeln“ mittel, starke Kategorie leicht bevorzugt, mit allen Stücken Abstand zur Nabe verkürzen.
- Kurze Bedenkzeit vor der Antwort wie bei anderen Quiz-Bots (#367).

## Oberfläche

- **Rad** als SVG im Größen-Container, Felder in Kategoriefarben mit zusätzlichem Symbol je Kategorie (Farbe allein reicht nicht, Barrierefreiheit). Erreichbare Felder nach dem Wurf hervorgehoben, Steuerkreuz springt zwischen ihnen.
- **Fragekarte** als Fenster `bub-game-panel` über dem Brett: Kategorie, Schwierigkeit, Frage, vier Knöpfe (A–D), danach Auflösung mit `info`. Im Hochformat nimmt die Karte die untere Hälfte ein, das Rad bleibt sichtbar.
- **Spielerräder** (gesammelte Stücke) im Spielerchip bzw. am `SeatRing`.
- Klänge: Würfel, richtig, falsch, Stück gewonnen, Sieg (aus dem vorhandenen Katalog; neue nur nach Auswahl durch Cornelius).
- Controller: Steuerkreuz + A für Wurf, Ziel und Antwort; Zeile in `controllerGrades.json`.

## Hot-Seat und Online

- Hot-Seat: kein Übergabe-Bildschirm nötig (keine geheime Hand); im offenen Modus bestätigen die Mitspieler am Gerät.
- Online: im Server eintragen (`onlineGames`, `package.json`), VR-Katalog `apps/xr/src/catalog.ts` (Spieltafel genügt anfangs). Mitraten läuft gleichzeitig, Auflösung für alle gemeinsam.
- Teams: ein Platz = ein Team, Name frei; für Klassen am Beamer (Tisch-Bildschirm) gut geeignet.

## Tests

- `gameContractChecks` (inklusive Geheimnis-Prüfung und Zugtexte), Rauchtest, Prüfstand.
- Eigene Tests: Erreichbarkeit auf dem Rad (Umkehrverbot, Abbiegen an Nabe und Ecken, genaues Erreichen der Nabe), Stücke nur einmal je Farbe, Schlussfrage-Abstimmung, Stapel ohne Wiederholung, Lösung nie in der Sicht vor der Auflösung.
- Katalogtest für `content/wissensrad/fragen.json` (siehe oben).

## Etappen

1. **W1 Regeln und Brett:** Modul, Rad-Graph, Phasen, Bot, Tests; dazu 20 Probefragen je Kategorie für Ton und Schwierigkeit, Cornelius prüft.
2. **W2 Oberfläche:** Rad, Fragekarte, Spielerräder, Controller, Hoch- und Querformat.
3. **W3 Katalog:** auf 150 Fragen je Kategorie, Server-Route, `prepare`, PWA.
4. **W4 Online und Feinschliff:** Server, Mitraten, offener Modus, Klänge, Bildschirmfotos, Wappen und gemaltes Brett nach Stilbibel.
5. **Später:** Themenpakete, Lernpakete der Klassen, Teams am Tisch-Bildschirm.

### Stand W1 (23.11.2026)

- **Modul** `packages/games/knowledge-wheel` (noch `draft: true`, testbar über `#/neu/knowledge-wheel`): Rad als Graph in `src/board.ts` (73 Felder, `reachable` ohne Umkehren, `distance` für den Bot), Katalogspeicher in `src/questions.ts`, Regeln in `src/rules.ts` (Phasen `roll`, `move`, `pick`, `vote`, `question`, `done`), Bot „Rätselfreund“ in `src/bots.ts`, Zugtexte in `src/describe.ts`, schlichte Oberfläche in `src/ui/` (Rad als SVG, Würfel, Fragekarte, Auflösung mit Erklärung und Wikipedia-Link, Stücke je Platz).
- **Abweichungen vom Plan:** Spielerzahl 1–6 (allein heißt: vor dem Rundenlimit die Schlussfrage schaffen). Statt einer eigenen Auflösungsphase steht die letzte Antwort in `last`, bis die nächste Frage kommt – das spart einen Zug je Frage. Gezogen wird per Zufall unter den noch nicht gestellten Fragen der Kategorie, es gibt keine gemischten Stapel im Spielstand. Optionen in W1: Stücke (3/6), Schlussfrage (an/aus), Schwierigkeit (gemischt, leicht, schwer, steigend), Rundenlimit (15/25/40, danach gewinnt, wer die meisten Stücke hat). Mitraten und der offene Modus folgen in W4.
- **Zeitablauf:** Bei einer Frage zählt er als „keine Antwort“ (`option: -1`, erlaubt über `isLegal`, aber nicht in `legalMoves`).
- **Probefragen:** 120 in `content/wissensrad/fragen.json` (20 je Kategorie, je etwa ein Drittel leicht, mittel, schwer; jede mit Erklärung und Wikipedia-Beleg). Die Web-App liefert die Datei über `apps/web/kataloge.ts`; die Server-Route `/wissensrad/fragen` kommt mit W3. Für die Tests setzt `tests/katalog.ts` den Katalog.
- **Prüfungen:** eigene Regel- und Bot-Tests plus Vertragsprüfungen (1, 2 und 6 Plätze), Prüfstand 96 Partien ohne Fehler, Rauchtest grün.

### Stand W2 (23.11.2026)

- **Aufbau** (`src/ui/index.tsx`, `styles.css`): Größen-Container `wr-root`. Quer stehen Rad und Spalte nebeneinander, hoch das Rad oben (über `FitBox`) und die Spalte unten. Während einer Frage bekommt die Karte bis zu zwei Drittel der Höhe, die Spielerliste tritt zurück. So bleibt die Frage am Handy ohne Scrollen sichtbar.
- **Rad:** Jedes Feld trägt das Symbol seiner Kategorie (Farbe allein reicht nicht), die Nabe zeigt alle sechs Farben. Erreichbare Felder pulsieren mit einem Ring, der Tipp ist gestrichelt. Die Figuren sind kleine Spielerräder mit den gesammelten Stücken und gleiten zum Ziel (ohne Bewegung bei `prefers-reduced-motion`).
- **Spalte:** Den Würfel kann man antippen. Die Fragekarte hat Antworten in zwei Spalten (schmal untereinander). Die Auflösung ist knapp: richtige Antwort ✓, gewählte falsche ✗, Erklärung mit Link. Dazu die Spielerräder mit Stand und eine aufklappbare Legende der Kategorien.
- **Controller:** Nach dem Würfeln springt der Fokus auf das erste Ziel, bei einer Frage auf die erste Antwort, sonst auf den Würfel. `controller-audit`: `direct` mit 6 Drücken, eingetragen in `apps/web/src/lib/controllerGrades.json`.
- **Bot-Porträt:** vorläufig die Eule des Bibelkenners, mit Namen „Rätselfreund“ (`apps/web/src/lib/botPortraits.ts`); ein eigenes Porträt folgt in W4.

### Stand W4 (2.12.2026, #1107): aus dem Entwurf in die Bibliothek, online spielbar

- **Freigabe:** `draft` entfällt (`packages/games/knowledge-wheel/src/meta.ts`), Zeitpunkt in `apps/web/src/lib/releaseDates.json` (Reiter „Neueste Spiele“), Eintrag im VR-Katalog (`apps/xr/src/catalog.ts`). Ab 8 Jahren, Klasse 3–7; der Standardkatalog ist das Fragen-Kompendium (`docs/spiele/fragen-kompendium.md`), Option „Klassenstufe“.
- **Online:** `knowledgeWheel` in `onlineGames` (`apps/server/src/games.ts`) und als Abhängigkeit in `apps/server/package.json`. Den Fragenkatalog setzt `apps/server/src/kompendium.ts` beim Laden direkt (`setQuestionCatalog(parseQuestionCatalog(…))`, wie `bibelquiz.ts`), damit `setup` und der Bot im Raum dieselben Fragen kennen; die Web-App holt ihn weiter über `GET /kompendium/fragen`.
- **Noch offen aus W4:** gemaltes Brett und Wappen (Gemini-Kosten, nur auf Cornelius' Wunsch), eigene Klänge (nur nach Auswahl), „Mitraten“, „Offen wie am Tisch“, eigenes Bot-Porträt (bis dahin die Eule des Bibelkenners).

## Entscheidungen (Cornelius, 23.11.2026)

- **Name:** „Wissensrad“ (id `knowledge-wheel`, Präfix `wr-`).
- **Kategorien:** Länder & Orte, Geschichte, Natur & Technik, Kunst & Sprache, Sport & Spiel, Alltag & Unterhaltung.
- **Extras:** zunächst ohne Abkürzungsfelder und ohne Joker auf dem Würfel; nur „Nochmal würfeln“. Später als Option denkbar.
- **Falsche Schlussfrage:** wie im Vorbild hinaus aus der Nabe und neu anlaufen; sie muss wieder genau erreicht werden.

## Quellen der Recherche

- [Trivial Pursuit – Wikipedia](https://en.wikipedia.org/wiki/Trivial_Pursuit)
- [Official Trivial Pursuit Rules](https://officialgamerules.org/game-rules/trivial-pursuit/)
- [Trivial Pursuit Rules (PDF)](https://fgbradleys.com/wp-content/uploads/rules/Trivial_Pursuit_Rules.pdf)
- [rulespal.com – Regelheft](https://rulespal.com/trivial-pursuit/rulebook)
- [Family Edition Anleitung (PDF)](https://cdn.shopify.com/s/files/1/1144/4282/files/Trivial_Pursuit_Family_Edition_Game_Instructions_PDF.pdf)
