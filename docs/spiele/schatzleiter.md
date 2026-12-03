# Die Schatzleiter (Recherche und Konzept)

Stand: 3.12.2026, Recherche-Auftrag von Cornelius (Issue #760). **S1 ist gebaut** (#764): Solo mit dem Bibel-Paket in `packages/games/treasure-ladder`. **Teams (#766) und Klassenmodus (#767) sind gebaut** (Issue #1141, Abschnitt „Gebaut: Spiel für viele“ unten); die übrigen Schritte stehen als Unter-Issues an.

> „Recherchiere das Spiel ‚Wer wird Millionär‘ im Hinblick auf eine mögliche Umsetzung in ‚Brett & Blatt‘. Wäre das möglich entweder als Solo- oder als Teamspiel?“

**Kurzantwort:** Ja, als Solo- und als Teamspiel. Die Regeln sind klein, das Bibel-Quiz liefert die meisten Bausteine. Die große Arbeit ist der Fragenkatalog. Gebaut wird eine **eigene Fassung** unter eigenem Namen und mit eigenem Aussehen, kein Nachbau der Sendung.

| Steckbrief | |
|---|---|
| Name | Die Schatzleiter (entschieden am 23.11.2026) |
| id (Vorschlag) | `treasure-ladder` |
| Spieler | 1 (Solo), 2–30 (Teams, Klasse) |
| Dauer | 10–20 Minuten |
| Modi | Solo, Hot-Seat, online |
| Muster | Solo reihum; Teams und Klasse gleichzeitig (`simultaneous`), verdeckte Eingabe (`hiddenInformation`, `privateViews`) |
| Rubrik | Quiz, neben Bibel-Quiz, Schätzmeister, Zeitstrahl |

## Vorbild: was „Wer wird Millionär“ ausmacht

- **Leiter:** 15 Multiple-Choice-Fragen mit je vier Antworten, immer schwerer. In der deutschen Fassung (RTL, seit 1999) reichen die Gewinnstufen von 50 € bis 1 Mio. €, Sicherheitsstufen bei 500 € und 16.000 €.
- **Fallen und Aussteigen:** Bei einer falschen Antwort fällt man auf die letzte Sicherheitsstufe. Vor jeder Antwort darf man aussteigen und behält den erreichten Betrag. Diese Abwägung ist der eigentliche Reiz des Spiels.
- **Joker:** 50:50, Publikum, Telefon. Seit 2007 gibt es wahlweise eine Risikovariante: ein vierter Joker (ein Gast aus dem Publikum), dafür nur die Sicherheitsstufe bei 500 €.
- **Ableger:** In der Auswahlrunde („schnellster Finger“) bringt man vier Antworten in die richtige Reihenfolge. Bei „Hot Seat“ (Australien) spielen sechs Kandidaten, und man darf eine Frage weitergeben. Dazu kommen Sonderausgaben mit Prominenten.

## Rechtliches: eine eigene Fassung

- **Geschützt:** Name, Logo, Erkennungsmelodie und Studio-Optik (blau-violette Antwortbalken, Leiter mit Euro-Beträgen) sind geschützt. Marke und Format gehören heute Sony Pictures Television (über 2waytraffic, ursprünglich Celador).
- **Frei:** Das Spielprinzip ist eine Gattung: Multiple-Choice-Leiter, Hilfen, Aussteigen. Bloße Formatideen sind in Deutschland nach bisheriger Rechtsprechung kaum urheberrechtlich geschützt. Das hier ist eine Einschätzung, keine Rechtsberatung.
- **Daher:**
  - eigener Name „Die Schatzleiter“;
  - Goldtaler statt Euro;
  - eigenes Aussehen im Stil der Taverne: Leiter oder Turm, Schatztruhe und Wirtin statt Moderator;
  - eigene Musik aus dem Klang-Repo, nichts, was an das Original-Thema anklingt;
  - **keine Fragen** aus Sendung, Büchern oder Apps übernehmen;
  - der Name der Sendung erscheint nicht im Spiel, auch nicht in `description` oder `howToPlay`.

## Regeln der Schatzleiter

- **Leiter:** 15 Stufen mit steigenden Goldtalern, z. B. 50, 100, 200, 300, **500**, 1000, 2000, 4000, 8000, **16000**, 32000, 64000, 125000, 500000, 1000000 (Sicherheitsstufen fett). Die Zahlen dürfen gern eigene werden, etwa 1 bis 15 Truhen.
- **Je Stufe** eine Frage mit vier Antworten in gemischter Reihenfolge, gemischt über den Seed-Zufall.
- **Züge:** `answer(0–3)`, `joker(art)`, `quit` (aussteigen und Stand sichern). Nach der Auflösung kommt `next`, wie beim Bibel-Quiz.
- **Joker (je Leiter einmal):**
  - **Halbe-Halbe:** Zwei falsche Antworten verschwinden, gewählt über den Seed-Zufall.
  - **Publikum:**
    - solo nachgebildet: Je leichter die Frage, desto eindeutiger die Mehrheit; bei schweren Fragen liegt die Mehrheit manchmal falsch;
    - mit mehreren Spielern stimmen die echten Mitspieler verdeckt ab.
  - **Ratgeber** (statt Telefon):
    - solo ein „Freund“ mit Sicherheitsangabe („Ich bin mir zu 70 % sicher: B“);
    - im Team oder in der Klasse ein gewählter Mitspieler aus einem anderen Team, der die Frage 30 s lang privat sieht.
  - **Risiko-Option:** ein vierter Joker (Wahl: zweiter Ratgeber oder „Frage tauschen“), dafür nur die erste Sicherheitsstufe. Gewählt wird zu Beginn, wie im Vorbild.
- **Ende:** falsche Antwort (Fall auf die Sicherheitsstufe), Aussteigen oder Stufe 15 geschafft. Das Ergebnis ist die erreichte Stufe in Goldtalern.

## Modi

### Solo (Grundform, zuerst bauen)

Ein Platz und eine Leiter, Publikum und Ratgeber nachgebildet. Der Rekord kommt in den Spielerpass. Am selben Gerät kann eine ganze Familie gemeinsam raten; das ist schon das einfachste Teamspiel.

### Team auf einer Leiter (Wahl von Cornelius)

- **Teams:** Mehrere Plätze bilden ein Team über den Baustein Teams (`info.teams`, `packages/engine/src/teams.ts`). Vorerst spielt genau ein Team, die übrigen Plätze sind Publikum, oder es gibt nur ein Team.
- **Antwort:** Jedes Mitglied legt einen Vorschlag; das Team sieht die Vorschläge, das Publikum nicht. Wer einloggt, regelt eine Option:
  - **Sprecher:** Ein Platz, im Wechsel oder fest, loggt ein.
  - **Mehrheit:** Bei Gleichstand entscheidet der Sprecher.
- **Aussteigen und Joker:** Das Team stimmt ab, bei Gleichstand entscheidet der Sprecher.

### Team gegen Team (Wahl von Cornelius)

- **Ablauf:** Zwei bis vier Teams bekommen dieselben Fragen gleichzeitig und antworten verdeckt (Team-intern wie oben). Die Auflösung kommt für alle gemeinsam.
- **Aussteigen:** Jedes Team entscheidet vor jeder Frage selbst, ob es aussteigt. Ein Team, das ausgestiegen ist, schaut weiter zu. Das hebt die Frage „weiter oder sichern?“ auf die Gruppe, weil man sieht, was das andere Team riskiert.
- **Joker:** Jedes Team hat seine eigenen. Der Publikumsjoker fragt die Mitglieder der anderen Teams, und die haben ein Interesse, falsch zu raten. Deshalb gilt im Duell eine Option: Publikum nachgebildet (Standard) oder echte Abstimmung der Zuschauer.
- **Sieg:** die meisten gesicherten Goldtaler; bei Gleichstand gewinnt, wer schneller geantwortet hat oder weniger Joker gebraucht hat.

### Klassenmodus bis 30 (Wahl von Cornelius)

- **Ablauf:** Jeder Platz spielt seine eigene Leiter, alle antworten gleichzeitig auf dieselbe Frage. Die Leitung (Platz 1 bzw. Lehrkraft) schaltet weiter, wie beim Bibel-Quiz.
- **Ausscheiden und Aussteigen:** Wer falsch liegt, fällt auf seine Sicherheitsstufe und schaut zu. Wer aussteigt, sichert seinen Stand.
- **Gemeinsame Joker:** Die Klasse hat 50:50 und Publikum für alle gemeinsam; die Lehrkraft oder eine Mehrheit löst sie aus. So bleibt es eine gemeinsame Runde.
- **Tafel:** Sie zeigt, wie viele noch auf der Leiter stehen, und nach der Auflösung die Verteilung der Antworten (keine Namen).
- **Passend zu:** Klassen, Lernpaketen und Turnier-Beamer.

### Später möglich

- **Heißer Stuhl reihum:** Jeder spielt seine Leiter, die anderen sind echtes Publikum.
- **Auswahlrunde:** Vier Antworten ordnen, wie beim Zeitstrahl. Wer am schnellsten richtig liegt, beginnt.

## Optionen (Vorschlag)

| Option | Werte | Standard |
|---|---|---|
| Modus (`mode`) | Solo/Familie, Team, Team gegen Team, Klasse | nach Platzzahl |
| Fragenpaket (`pack`) | Bibel (`bibel`), Allgemeinwissen (`kompendium`, #1092), Star Trek (`star-trek`), Star Wars (`star-wars`) | Bibel |
| Klassenstufe (`klasse`, `when: { pack: ['kompendium'] }`) | Alle Klassen, Klasse 3–7 (nur Fragen mit `grade ≤ gewählt`, Auffüllen über Nachbarstufen und ggf. höhere Klassen) | Alle Klassen |
| Joker-Satz (`variant`) | Klassisch (3 Joker, 2 Sicherheitsstufen), Risiko (4 Joker, 1 Sicherheitsstufe) | Klassisch |
| Länge (`length`) | 15 Stufen, kurz mit 10 Stufen | 15 |
| Bedenkzeit | über `timePresets`: ohne, 30 s, 60 s, nach Stufe steigend | ohne |
| Team-Entscheidung (`teamDecide`) | Sprecher, Mehrheit | Mehrheit (`when` Modus Team/Duell) |

## Spielmodell

- **Stand:** reines JSON, `stage`, `safe`, `lifelinesLeft`, `removed` (50:50), `audience` (Verteilung), `advice`, `phase` (`question | reveal | over`), je Team oder Platz eine eigene Leiter.
- **Fragen:** Sie werden beim Start je Stufe gezogen (Seed-Zufall). Ziel sind mindestens 3 Kandidaten je Stufe und Paket, damit „Frage tauschen“ geht.
- **Sicht:** Die Lösung ist bis zur Auflösung verborgen (`solutionOf` wie beim Bibel-Quiz), ebenso die Vorschläge fremder Teams und der Ratgeber-Text fremder Teams. `rng` wird genullt.
- **Katalog:** Er kommt über `prepare` vom Spieleserver, ersatzweise aus der App (`apps/web/kataloge.ts`). Er liegt im Browser und ist dort auslesbar, wie beim Bibel-Quiz vermerkt. Für ein Familien- und Klassenspiel genügt das. Ganz schützen ließe er sich nur, wenn der Server jede Antwort prüft (siehe `spiele-fuer-viele.md`).
- **Zugtexte (`describe.ts`):** „Antwort B: …“, „Joker Halbe-Halbe“, „Aussteigen mit 4000 Talern“.

## Fragenkatalog: die eigentliche Arbeit

- **Format:** wie `content/bibelquiz/fragen.json` (`options[0]` richtig, `info` Erklärung, Quelle oder Link), aber mit **feiner Schwierigkeit**: 5 Klassen (je Klasse 3 Stufen) statt 1–3.
- **Umfang:** Für Solo ohne häufige Wiederholung je Paket etwa 300 Fragen (60 je Klasse). Für den Anfang reichen ein Paket „Allgemein“ und eine umgestufte Fassung der 168 Bibel-Quiz-Fragen.
- **Quellen:**
  - selbst geschrieben unter CC BY-SA 4.0 und vor der Übernahme von Cornelius geprüft;
  - die Open Trivia Database (CC BY-SA 4.0, lizenzrechtlich verträglich), aber englisch: Übersetzen und Prüfen nötig, Herkunft je Frage angeben;
  - **Anki-Lernpakete** (#101): falsche Antworten aus anderen Karten desselben Stapels erzeugen, wie bei Paare finden und Bingo. So baut eine Lehrkraft eigene Leitern aus ihrem Stoff, Stufe nach Lernstand oder Reihenfolge im Stapel.
- **Später:** die Schwierigkeit aus echten Trefferquoten nachjustieren (anonyme Zählung, nur mit vorhandener Telemetrie-Zustimmung).

## Bots

- **Mitspieler-Bot** im Team oder Duell: Trefferquote je Klasse und Bot-Stufe (z. B. leicht 90 → 30 %, schwer 98 → 60 %). Er steigt aus, wenn er sich unsicher ist (Erwartungswert gegen Sicherheitsstufe).
- **Dasselbe Modell** bildet das Publikum und den Ratgeber im Solo nach.
- **Tipp-Knopf:** im Solo aus, sonst ist es zu leicht. Alternativ zählt er dort als Joker.

## Oberfläche

- **Aufbau:** Die Leiter steht als Turm daneben, am Handy im Hochformat als schmale Leiste oben. Die Frage steht groß, darunter vier Antwortknöpfe (`bub-game-button`) und eine Joker-Reihe. „Aussteigen“ ist ein eigener Knopf mit Rückfrage über `askConfirm`.
- **Konsole:** gut mit Steuerkreuz und A spielbar (4 Antworten, 3–4 Joker); eine Zeile in `controllerGrades.json`.
- **VR:** Spieltafel-Zeilen (`tafel-lines.ts`).
- **Klang:** Spannungsmusik, die mit der Stufe steigt, Einloggen, Richtig, Falsch, Sicherheitsstufe erreicht. Alles nur nach Auswahl durch Cornelius (`klaenge-alle-spiele.md`).
- **Großansicht:** Lange Fragen und Erklärungen bei Bedarf über `CardInspect`.

## Tests

- `gameContractChecks`, darunter Geheimnis-Prüfung: Lösung, fremde Teamvorschläge und Ratgeber verborgen; `sampleHidden` aus dem Katalog.
- Regeln:
  - Fall auf die Sicherheitsstufe, Aussteigen sichert den Stand;
  - Joker nur einmal; Halbe-Halbe entfernt nie die richtige Antwort;
  - Risiko-Option ändert die Sicherheitsstufen;
  - Teamabstimmung und Gleichstand;
  - Duell-Ende;
  - Klasse mit 30 Plätzen.
- Katalog: je Paket und Klasse genug Fragen, vier verschiedene Antworten, keine doppelten Fragen.
- Online-Spiel: Eintrag in `apps/server/src/games.ts`, `apps/xr/src/catalog.ts`; Rauchtest und Prüfstand.

## Aufwand und Reihenfolge (Vorschlag)

1. **Regeln, Solo und Oberfläche** mit dem umgestuften Bibel-Paket. Klein bis mittel.
2. **Paket „Allgemein“** mit etwa 300 Fragen. Groß, vor allem Schreib- und Prüfarbeit.
3. **Team auf einer Leiter und Team gegen Team.** Mittel; Teams-Baustein und gleichzeitige Eingabe sind vorhanden.
4. **Klassenmodus.** Klein, sobald 3 steht, Muster wie beim Bibel-Quiz.
5. **Anki-Pakete als Leitern.** Mittel.

## Entscheidungen (23.11.2026)

- **Stufen:** Goldtaler wie im Vorbild (50 … 1 000 000), Sicherheitsstufen bei 500 und 16 000; in der Risiko-Variante nur 500.
- **Paket „Allgemein“:** Ein Agent entwirft die Fragen in Portionen, jeweils mit Erklärung und Quelle. Cornelius gibt jede Portion frei, bevor sie ins Repo kommt.
- **Open Trivia Database:** Ausgewählte Fragen dürfen übersetzt werden. Sie werden für deutsche Spieler angepasst und geprüft, die Herkunft steht je Frage (Feld `source`, Hinweis in `THIRD_PARTY.md`).
- **Bibel-Paket:** Bibel-Quiz und Schatzleiter lesen gemeinsam `content/bibelquiz/fragen.json`. Die Datei bekommt eine feine Schwierigkeit 1–5 dazu, das Bibel-Quiz nutzt weiter seine Stufen 1–3.
- **Grafik:** später als eigenes Issue; zuerst spielbar mit Emoji und CSS.
- **Weiteres Vorgehen:** Vorhaben #760 mit den Unter-Issues S1 #764, S2 #765, S3 #766, S4 #767, S5 #768, S6 #769 (Grafik und Klänge), auf `status: Idee`; Cornelius gibt sie einzeln frei.

## Gebaut: Spiel für viele (3.12.2026, #1141, #766, #767)

Das Einzelspiel ist unverändert (`rules.ts`, alte Spielstände ohne Feld `mode` laufen weiter, `test/altstand.json` hält das fest). Das Spiel für viele steht in `packages/games/treasure-ladder/src/group.ts`; `module.ts` verteilt je nach Stand, `ui/group.tsx` zeichnet es. Der Spielart-Schalter ist die Option `mode`: **Auto** (ein Platz: Einzelspiel, sonst ein Team auf einer Leiter), **Duell** (`duel`), **Klasse** (`class`). Mit einem Platz gilt immer das Einzelspiel.

- **Teams:** Jede Leiter (`LadderLane`) gehört einem Team (Duell) oder einem Platz (Klasse); beim Team auf einer Leiter bilden alle Plätze das Team. Mitglieder schlagen vor (`ballots`): eine Antwort, einen Joker, Aussteigen oder `pass` (Enthalten). Option `teamDecide`: **Mehrheit** (alle schlagen vor, die meisten Stimmen gelten; bei Gleichstand gilt der Vorschlag des Sprechers, sonst wählt der Sprecher unter den gleich starken, `lane.tie`) oder **Sprecher** (alle anderen schlagen vor, danach loggt der Sprecher allein ein). Der Sprecher wechselt mit der Stufe reihum (`speakerOf`). Wer schon vorgeschlagen hat, kann nicht mehr ändern (sonst würden Bots endlos neu abstimmen). Haben alle `pass` gesagt oder läuft die Zeit ab, steigt das Team aus – wie im Einzelspiel.
- **Duell:** 2–4 Teams (Lobby-Teamwahl nur bei `mode=duel`, `info.teams.when`), eigene Leiter und eigene Joker je Team, dieselben Fragen gleichzeitig. Aufgelöst wird, wenn alle Teams, die noch dabei sind, eingeloggt haben; wer aussteigt (sofort) oder fällt, schaut zu. Fremde Vorschläge, `chosen` (bis zur Auflösung) und Joker-Ergebnisse sind in der Sicht verborgen (`groupView`), öffentlich bleiben „eingeloggt“, übrige Joker, Stufe und Taler. **Wertung:** meiste gesicherte Taler; bei Gleichstand weniger gebrauchte Joker, dann öfter zuerst eingeloggt (`firsts`); sonst teilen sich die Gleichen den Sieg. Niemand mit Talern: Unentschieden. „Frage tauschen“ (Risiko) entfällt im Duell und in der Klasse, weil dort alle dieselbe Frage haben.
- **Klasse:** bis 30 Plätze, jeder Platz eine eigene Leiter, alle antworten gleichzeitig; die gemeinsamen Joker (`shared`) löst nur Platz 1 aus, solange seine eigene Leiter noch offen ist; nur Platz 1 schaltet nach der Auflösung weiter. Die Sicht zeigt fremde Antworten nie, nach der Auflösung aber die **Verteilung ohne Namen** (`tally`). Zeitablauf: Aussteigen mit dem Erreichten.
- **Bots** (`bots.ts`): die Schatzsucherin spielt als Teammitglied (jeder Bot stimmt unabhängig, als Sprecher folgt er meist den Vorschlägen), als Team im Duell oder als Schüler.
- **Eigener Stoff:** `results` meldet je beantwortete Frage, wer richtig lag; die Sicht zeigt jedem Platz nur das Eigene (`groupLearningReport`) – so landen Antworten im Karteikasten wie beim Bibel-Quiz.
- **Oberfläche:** Teamliste mit Vorschlägen und Sprecher, Stimmen je Antwort, Stand der Teams bzw. der Klasse (auch am Tisch-Bildschirm, `BoardProps.display`), Verteilungs-Balken, Zugtexte „Vorschlag: …“ / „Einloggen: …“.
- **Anbindung:** Server (`apps/server/src/games.ts`, Katalog in `apps/server/src/schatzleiter.ts`), VR-Katalog und Tafel (`apps/xr`), Test `test/gruppe.test.ts` mit Vertragsprüfungen für 1, 2, 3, 7 und 30 Plätze.

**Offen:** Klassen-Auswertung (Aufgaben, Ergebnisse je Klasse im Lernen-Hub, H8 #798): Die Antworten der Klasse kommen bisher nur über `GameUi.learning` in den Karteikasten. Mehrheitsentscheid der Klasse über die Joker (heute entscheidet die Leitung). Echte Zuschauer als Publikum im Duell (Option „Publikum nachgebildet oder echt“).
