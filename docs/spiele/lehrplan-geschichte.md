# Geschichte-Lernpakete nach dem Bildungsplan Baden-Württemberg (Gymnasium und Sekundarstufe I, Klasse 7–11)

Stand: 19.12.2026, Themenplan zu Issue #2007 (zurückgestellt, nur Planung, noch kein Paket gebaut). Baut auf dem Lernen-Hub und den Regeln aus [Mathe-Lernpakete nach dem Bildungsplan BW](mathe-lehrplan-bw.md) auf; Lernarten siehe [Weitere Fächer, Abschnitt 3.7](lernen-weitere-faecher-recherche.md).

## 1. Quelle und Stand

- **Gymnasium G9, Geschichte, V3.0** („Überarbeitete Fassung vom 21. Mai 2026“, laut Kopf der Seite), abgerufen am 19.12.2026: `https://www.bildungsplaene-bw.de/,Lde/DE_BW_BILDUNGSPLAENE_GEN2X_BPBW_ALLG_GYM_G(V3.0)`. Gliederung: 3.1 Klassen 7/8, 3.2 Klassen 9/10, 3.3 Klasse 11, danach Kursstufe 12/13. Geprüft wurden nur die Kapitelüberschriften und Kurzinhalte; die Seite war nur zu etwa 83 % lesbar (letzte 20 000 Zeichen nicht gelesen, Kursstufe).
- **Sek I Geschichte (Gemeinsamer Bildungsplan)**: Kapitelüberschriften 3.2.0 bis 3.2.9 für Klassen 7/8/9 von `…/LS/BP2016BW/ALLG/SEK1/G/IK/7-8-9` (Seite ohne Fassungsangabe, Zwischenspeicher vom 13.12.2026). Ob es dafür eine V3.0 gibt, ließ sich **nicht** klären (die Adresse `…SEK1_G(V3.0)` lieferte einen Fehler). Klasse 10 und die Niveaus G/M/E dieses Plans wurden **nicht gegen die Quelle geprüft**.
- **Gültigkeit:** Die Seite „Inkrafttreten“ (`https://www.bildungsplaene-bw.de/32504784`) nennt für Physik und Mathe den 1.8.2026 mit Eintritt in Klasse 5, 6 oder 7 im Schuljahr 2026/27. Für Geschichte wurde diese Seite nicht eigens gelesen; **der Einstieg von V3.0 Geschichte ist daher vermutlich 2026/27 in Klasse 7, aufsteigend**, aber nicht gegen die Quelle geprüft. Wer in den Jahrgängen 8–10 noch nach der alten Fassung unterrichtet wird, hat leicht andere Kapitelzuschnitte.
- **Klasse 5/6:** Im G9-Gymnasium beginnt Geschichte laut V3.0 erst in Klasse 7/8 („Erste Begegnung mit dem Fach“). Pakete `gym5`/`gym6` entfallen daher. In der Sek I liegen Klasse 5/6 im Verbund (Sachfächer); dazu **keine Angabe geprüft**, deshalb kein `sek5`/`sek6`-Paket.
- Texte unten sind in eigenen Worten aus den Kapitelüberschriften und allgemeinem Wissen. Die Unterteilung auf einzelne Klassen (7 und 8, 9 und 10) ist **nicht amtlich** (der Plan nennt Doppelklassen) und eine Annahme, die vor dem Bau gegen ein Stoffverteilungsbeispiel zu prüfen ist. Keine Verlagstexte übernommen, keine Seitenzahlen.

## 2. Regeln für die Pakete

Wie bei Mathe (Abschnitt 3 dort), mit diesen Änderungen:

- **Ablage:** `content/geschichte/<stufe>/<nn>-<thema>/` mit `<stufe>` = `gym7` … `gym11`, `sek7` … `sek10` (Fachkürzel `geschichte`; Paketname also `geschichte/gym7/01-ägypten`, in Dateinamen ohne Umlaute: `01-aegypten`). Je Notiztyp eine Datei (`fragen.txt`, `ereignisse.txt`, `begriffe.txt`, `paare.txt`, `profile.txt`).
- **Schlagwörter:** `fach::geschichte`, `klasse::<n>` und Niveau: Gymnasium `niveau::e`, Sek I `niveau::g` und/oder `niveau::m`. Die Hub-Gruppierung nach Fach, Klasse und Niveau kommt aus `packages/ui/src/packs/learnTopics.ts`.
- **Stapel:** `Brett & Blatt::Geschichte::<Thema>`. **guid:** `bub:geschichte:<stufe>-<nn>:<art>-<kennung>`.
- **Lernarten** (`packages/engine/src/anki/learnItems.ts`): `event` (Ereignis mit Jahr, trägt Zeitstrahl und Zeitband), `choice` (Quizfrage), `pair` (z. B. Person und Leistung, Begriff und Erklärung), `term` (Begriff mit Hinweisen), `profile` (Steckbrief einer Person oder Epoche), `cloze` (Lückentext zu Quellen oder Zusammenhängen), `estimate` (Schätzfrage, z. B. Dauer, Einwohnerzahl, Jahreszahl).
- Jahreszahlen vor Freigabe prüfen (Wikipedia/Wikidata als Quelle, Bilder von Commons nur gemeinfrei, je Datei prüfen). Quellenarbeit und historische Karten brauchen Bildfelder und sind ein späterer Ausbau.

## 3. Bestand

| Datei | Inhalt | Nutzen für den Plan |
|---|---|---|
| `content/kompendium/geschichte.txt` | Quizfragen (`choice`), Stapel „Kompendium::Geschichte“, ohne Klassenschlagwörter | Fragen nach Thema und Klasse einsortieren, die passenden mit `klasse::`/`niveau::e` versehen oder in Themenpakete kopieren (neue guid beim Verschieben vermeiden: lieber nur Schlagwörter ergänzen) |
| `content/klassenspiele/zeitstrahl.txt` | gut 140 Ereignisse mit Jahr (`event`), Stapel „Zeitstrahl“ | Basis für die Ereignispakete; nach Epoche aufteilen oder Reihen ergänzen |
| `content/kompendium/orte.txt` | Orte (eher Erdkunde, teils historische Stätten) | nur einzelne Fragen zu Ägypten, Rom, Mittelalter |

## 4. Themenplan Gymnasium G9 (Niveau E)

| Paket | Thema | Stoff (kurz) | Lernarten | Bestand |
|---|---|---|---|---|
| `geschichte/gym7/01-orientierung-zeit` | Orientierung in der Zeit, erste Begegnung mit dem Fach | Epochen, Zeitstrahl, v. Chr./n. Chr., Jahrhunderte, Quellen und Darstellungen | event, term, cloze | Zeitstrahl teilweise |
| `geschichte/gym7/02-aegypten` | Ägypten als frühe Hochkultur | Nil, Pharao, Gesellschaft, Götter, Schrift, Pyramiden; Vergleich mit der Steinzeit | choice, pair, term, event | Kompendium (Pyramiden) |
| `geschichte/gym7/03-griechenland` | Griechische Polis und Demokratie | Polis, Athen und Sparta, athenische Demokratie, Kolonisation, Olympia | choice, pair, event, profile | Kompendium einzelne |
| `geschichte/gym7/04-rom` | Rom vom Stadtstaat zum Weltreich | Republik, Kaiser, Provinzen, Alltag, Römer in Südwestdeutschland (Limes) | choice, event, term, pair | Kompendium einzelne, Zeitstrahl |
| `geschichte/gym7/05-spaetantike-frankenreich` | Spätantike bis Frühmittelalter | Christentum, Islam, Völkerwanderung, Frankenreich, Karl der Große | choice, event, pair, profile | Zeitstrahl teilweise |
| `geschichte/gym8/01-mittelalter-lebenswelten` | Leben im Mittelalter | Dorf, Burg, Kloster, Stadt, Grundherrschaft, Lehnswesen, Stände | choice, term, pair, cloze | wenig |
| `geschichte/gym8/02-mittelalter-herrschaft-fremde` | Herrschaft und Begegnung mit Fremden | Kaiser und Papst, Kreuzzüge, Handel, Hanse, Juden und Muslime im Kontakt | choice, event, term | wenig |
| `geschichte/gym8/03-wende-zur-neuzeit` | Renaissance, Reformation, Expansion | Humanismus, Buchdruck, Luther, Kolumbus, Eroberung Amerikas, Osmanisches Reich | choice, event, profile, pair | Kompendium (Kolumbus) |
| `geschichte/gym8/04-franzoesische-revolution` | Französische Revolution | Ursachen, Ständegesellschaft, 1789, Menschenrechte, Terror, Napoleon (Einstieg) | choice, event, term, profile | Zeitstrahl teilweise |
| `geschichte/gym9/01-europa-nach-der-revolution` | Europa nach 1789 | Napoleon und Südwesten, Wiener Kongress, Restauration, Revolution 1848/49, Nationalstaaten | choice, event, pair, term | wenig |
| `geschichte/gym9/02-industrialisierter-nationalstaat` | Industrialisierung und Kaiserreich | Dampfmaschine, Fabrik, soziale Frage, Arbeiterbewegung, Reichsgründung 1871 | choice, event, term, pair | Zeitstrahl teilweise |
| `geschichte/gym9/03-imperialismus-erster-weltkrieg` | Imperialismus und Erster Weltkrieg | Kolonien (Beispiel Afrika), Bündnisse, Kriegsausbruch, Stellungskrieg, Ende der Monarchien | choice, event, term, estimate | Zeitstrahl teilweise |
| `geschichte/gym10/01-zwischenkriegszeit` | Zwischenkriegszeit und Weimarer Republik | Versailles, Inflation, Weimarer Verfassung, Krisenjahre, Vergleich mit Frankreich | choice, event, term, cloze | Zeitstrahl teilweise |
| `geschichte/gym10/02-ns-zweiter-weltkrieg` | Nationalsozialismus und Zweiter Weltkrieg | Machtübernahme, Gleichschaltung, Alltag, Verfolgung und Holocaust, Kriegsverlauf, Verantwortung | choice, event, term | Zeitstrahl teilweise; **sensibel**, siehe Offene Fachfragen |
| `geschichte/gym10/03-brd-ddr-einheit` | Nachkriegszeit, BRD und DDR | Besatzungszonen, Kalter Krieg, Mauer, Systemvergleich, Friedliche Revolution 1989, Einheit, Anfänge der EU | choice, event, pair, estimate | Kompendium (Mauerfall, Adenauer), Zeitstrahl |
| `geschichte/gym11/01-ehemalige-imperien` | Fremde Räume? Ehemalige Imperien (Klasse 11, optional) | Imperium und Nationalstaat; Russland, China, Osmanisches Reich und Türkei; Vergleich mit der EU | choice, term, event, profile | keiner |

Dazu ein **Übergangspaket je Epoche** für den Zeitstrahl (`ereignisse.txt` je Epoche, `event`), damit das Spiel „Zeitstrahl“ nach Klasse filtern kann.

## 5. Themenplan Sekundarstufe I (Niveau G und M)

Nach den Kapitelüberschriften des Sek-I-Plans für 7/8/9. **Nicht gegen die Quelle geprüft:** Aufteilung auf Klassen, Klasse 10 und welche Inhalte nur auf Niveau M oder E gelten. Als Arbeitshypothese: Schwerpunkt auf Sachverhalten, Begriffen, wenigen Jahreszahlen (`niveau::g`), mehr Zusammenhänge und Ursachen/Folgen für `niveau::m`. Der Stoff der Gymnasialpakete wird mitbenutzt (gleiche Themen, Schlagwort `niveau::e`).

| Paket | Thema | Kapitel Sek I | Lernarten | Bestand |
|---|---|---|---|---|
| `geschichte/sek7/01-orientierung-zeit` | Orientierung in der Zeit | 3.2.0 | event, term | Zeitstrahl teilweise |
| `geschichte/sek7/02-mittelalter` | Europa im Mittelalter: Agrargesellschaft, Begegnung mit dem Fremden | 3.2.1 | choice, term, pair | wenig |
| `geschichte/sek8/01-wende-zur-neuzeit` | Wende zur Neuzeit | 3.2.2 | choice, event, profile | Kompendium (Kolumbus) |
| `geschichte/sek8/02-franzoesische-revolution` | Französische Revolution | 3.2.3 | choice, event, term | Zeitstrahl teilweise |
| `geschichte/sek8/03-europa-nach-der-revolution` | Bürgertum, Nationalstaat, Verfassung | 3.2.4 | choice, event, term | wenig |
| `geschichte/sek9/01-industrialisierung` | Der industrialisierte Nationalstaat | 3.2.5 | choice, event, pair | Zeitstrahl teilweise |
| `geschichte/sek9/02-imperialismus-erster-weltkrieg` | Imperialismus und Erster Weltkrieg | 3.2.6 | choice, event, term | Zeitstrahl teilweise |
| `geschichte/sek9/03-zwischenkriegszeit` | Europa in der Zwischenkriegszeit | 3.2.7 | choice, event, term | Zeitstrahl teilweise |
| `geschichte/sek9/04-ns-zweiter-weltkrieg` | Nationalsozialismus und Zweiter Weltkrieg | 3.2.8 | choice, event, term | wie gym10, sensibel |
| `geschichte/sek9/05-brd-ddr` | BRD und DDR | 3.2.9 | choice, event, pair | Kompendium, Zeitstrahl |
| `geschichte/sek10/…` | Wiederholung und Vertiefung; Plan für Klasse 10 fehlt | nicht geprüft | – | – |

Die Antike (Ägypten bis Rom) taucht im Sek-I-Plan 7/8/9 laut Kapitelliste nicht auf; sie liegt dort vermutlich im Verbund 5/6 (nicht geprüft). Antikepakete bleiben deshalb vorerst `gym7`.

## 6. Reihenfolge und Aufwand (Vorschlag)

1. Vorhandenes einordnen: Schlagwörter `fach::geschichte`/`klasse::` an Kompendium und Zeitstrahl, ohne neue Inhalte (klein, bringt Hub-Gruppierung).
2. Ereignispakete je Epoche (event) aus dem Zeitstrahl.
3. Quizpakete `gym7`–`gym10` mit je rund 25 Fragen, Begriffen und Paaren.
4. Sek-I-Pakete als Schlagwortvariante derselben Fragen, wo Niveau passt.
5. Quellen- und Kartenarbeit (`cloze` mit Quellenauszug gemeinfrei, Bildfelder) später.

## Offene Fachfragen

- Gilt V3.0 Geschichte (21.5.2026) für Sek I ebenfalls, und wann tritt es für Geschichte in Kraft (Seite „Inkrafttreten“ wurde nicht für Geschichte gelesen)?
- Stimmen Klasse 7/8 und 9/10 als Verteilung der Doppelklassen? Welche Themen liegen im ersten, welche im zweiten Jahr? (Stoffverteilung einer Schule oder eines Verlags nur zur Orientierung, nichts kopieren.)
- Beginn der Sek I Geschichte: nur ab Klasse 7, oder gibt es Anteile in 5/6 (Verbund)? Wo liegt die Antike?
- Lehrplan Klasse 10 Sek I: Themen und Niveaus G/M/E fehlen.
- Wie weit gehen Fragen zum Nationalsozialismus und Holocaust (Ton, keine Punkte-Quizspiele um Opferzahlen, Rücksprache mit Cornelius und Jugendschutz-Prüfliste `docs/jugendschutz.md`)?
- Sollen Jahreszahlen als `event` mit Rang oder Jahr gespeichert werden, und wie werden v. Chr. und ungefähre Daten (um 3000 v. Chr.) dargestellt?
- Klasse 11 (Ehemalige Imperien) bleibt optional, weil sie über die Anforderung gym5–gym10 hinausgeht; die Kursstufe 12/13 ist nicht eingeplant.
- Wikipedia/Wikidata als Datenquelle (CC BY-SA bzw. CC0): Übernahme mit Quellenvermerk in `THIRD_PARTY.md` klären, bevor Fakten systematisch daraus gezogen werden.
