# Der große Preis (#2297)

Quizshow für die Klasse: eine Tafel aus Kategorien und Punktwerten, 2 bis 4 Teams. Spiel-id `grosser-preis`, Code in `packages/games/grosser-preis`.

## Etappen

1. **Gerät am Beamer (umgesetzt).** Die Leitung bedient, geantwortet wird mündlich, läuft ohne Netz.
2. **Handys (umgesetzt).** Kinder treten über normale Räume bei; das Lehrergerät ist der Leitungsplatz und sieht allein die Lösungen. Teams, Buzzer, Antworten tippen, wählen oder schätzen; die Punkte richten sich nach dem Anteil des Teams.
3. **Battle Royale (umgesetzt, „Etappe 2b“).** Leben, Ausscheiden, Fragen laufen von selbst.
4. **Eigene Tafeln (umgesetzt, „Etappe 3“)** mit Editor, Teilen und JSON-Import.
5. **Reihenfolge-Fragen (umgesetzt, „Etappe 4“).**
6. **Bild, Ton und Video in eigenen Tafeln (umgesetzt, „Etappe 5“)**, nur am Gerät der Leitung.
7. **Aktionsfelder (umgesetzt, „Etappe 5“).**

## Etappe 1

- Das Team an der Reihe nennt ein Feld; Frage groß, „Lösung zeigen“, Punkte an ein Team, mehrere (zu gleichen Teilen, gerundet) oder niemanden; danach ist das nächste Team dran. „Abbrechen“ lässt Feld und Reihe unverändert.
- „Korrigieren“: ±10 je Team (auch unter null) und das Team an der Reihe setzen. „Beenden“ jederzeit. Siegerehrung nach Teams mit geteilten Plätzen.
- Joker-Felder (0 bis 3, Standard 2, höchstens eines je Kategorie): keine Frage, die Punkte gehen an das Team an der Reihe.
- Keine Zeitboni, keine Minuspunkte für falsche Antworten.

## Plätze und Teams

- Platz 0 ist die Leitung (`LEADER`). Nur ihre Sicht enthält Lösungen, fremde Antworten, ungeöffnete Fragen und Joker.
- Online ist die Leitung fest die Raumleitung (`GameInfo.hostSeat`, `packages/online/src/room.ts`): Sie sitzt immer auf Platz 1 des Raums, kann nicht aufstehen oder umgesetzt werden, keinem Team angehören und nicht durch ein anderes Mitglied ersetzt werden (keine Weitergabe der Raumleitung, auch nicht, wenn das Gerät kurz fehlt). Solche Räume sind nie öffentlich, haben keine Computerspieler in der Lobby, und die Partie wird nicht zum Nachspielen gespeichert (`GameInfo.noReplay`).
- Plätze 1 bis 39 sind die Kinder. Wer in die Lobby kommt, bekommt sofort einen Platz und ein Team (Teamwahl wie in anderen Team-Spielen, 2 bis 4 über die Option „Teams“, `GameInfo.teams.countOption`). Wer erst nach dem Start beitritt, sieht nur zu.
- Ohne Mitspieler-Plätze (Gerät am Beamer) läuft alles wie in Etappe 1.
- Die Spielleitung übernimmt fehlende Kinder nicht mit einem Bot (`GameModule.waitsForHuman`).

## Etappe 2: Fragen an die Handys

Nach dem Öffnen eines Felds wählt die Leitung je Frage: mündlich (wie Etappe 1), Auswahl (auch wahr/falsch), Tippen, Schätzen (nur bei Zahlen als Lösung) oder Buzzer. Die vier Handy-Arten gibt es nur mit Mitspielern.

- **Auswahl und Tippen:** jedes Kind antwortet einmal. Punkte je Team: Wert × richtige Mitglieder / Mitglieder, gerundet. Kein Tempobonus, keine Minuspunkte. Getippt wird mit der gemeinsamen Prüfung und den Eingabewerkzeugen der Lernschicht (Option „Tippfehler“).
- **Schätzen:** je Team zählt der mittlere Wert (Median) der Schätzungen; das nächste Team bekommt den vollen Wert, Gleichstand alle.
- **Buzzer:** ein Eintrag je Team in Reihenfolge des Eintreffens; „Richtig“ gibt die Punkte, „Falsch“ sperrt das Team für diese Frage.
- **Leitung:** kann vor „Punkte übernehmen“ jede Antwort als richtig oder falsch werten und je Team ±10 ändern.
- **Zeit:** Option „Antwortzeit am Handy“ (10, 20, 30, 45 s oder ohne; Standard 20 s, beim Tippen länger, beim Schätzen das 1,5-Fache). Haben alle geantwortet oder ist die Zeit um, wird ausgewertet (Systemzug).
- **Sichtbarkeit:** Handys und Tisch-Bildschirm bekommen weder Lösung noch fremde Antworten. Nach dem Auswerten sieht jedes Kind die eigene Antwort. Ein getippter Text erscheint nur dann an der Wand und bei den anderen, wenn die Leitung ihn einzeln freigibt (ohne Namen) – und das geht nur mit dem Freigabe-Schalter `grosser-preis-freitext` (in Produktion aus). Der Server setzt dafür beim Start die verborgene Option `freitext` (`GameModule.featureOptions`). Schätzzahlen darf die Leitung immer zeigen. Je Kind wird nichts gespeichert.

## Battle Royale

Option „Modus“ (Quizshow | Battle Royale), Option „Leben“ (1, 3, 5; Standard 3). Braucht mindestens zwei Mitspieler-Plätze, sonst läuft die Quizshow. Keine Teams (`teams.when`), Kategorien und Joker entfallen.

- **Ablauf:** Die Leitung startet. Frage mit Antwortzeit (ohne Frist gilt 20 s; haben alle geantwortet, wird sofort ausgewertet) → Auflösung für 7 s (`REVEAL_MS`, Systemzug `next`) → nächste Frage. Die Leitung kann früher auswerten, weiterschalten und jederzeit beenden; die Lösung kann sie vorab aufklappen.
- **Fragen:** höchstens 40 (`ROYALE_QUESTIONS`) aus derselben Quelle, zufällig gezogen und nach Stufe aufsteigend. Antwortart (`royaleModeOf`): Aufgaben mit Tipp-Werkzeug tippen, Zahlen als Lösung schätzen, sonst Auswahl, ohne Auswahlantworten tippen.
- **Leben:** falsch oder keine Antwort kostet eines. Beim Schätzen verliert, wer nicht antwortet, und unter den übrigen die am weitesten entfernte Gruppe; liegen alle gleich weit, verliert von ihnen keiner. Verlören alle Verbliebenen ihr letztes Leben, verliert keiner.
- **Ende:** höchstens eine Person übrig oder keine Frage mehr. Es gewinnen die mit den meisten Leben (Gleichstand geteilt). Die Siegerehrung zeigt nur die Gewinner, keine Reihenfolge der anderen.
- **Ausgeschiedene** sehen weiter zu und haben keine Züge.
- **Sichtbarkeit:** wie in der Quizshow; kommende Fragen kennt nur die Leitung. Getippte Antworten kommen hier nie an die Wand. Keine Tempowertung, je Kind wird nichts gespeichert.

## Eigene Tafeln

Lehrkräfte bauen Tafeln unter `#/tafeln` („Eigene Tafeln“; erreichbar aus der Einrichtung des Spiels, der Lobby und „Meine Pakete“). Code: `packages/games/grosser-preis/src/boards.ts` (Format, Grenzen, Import), `boardStore.ts` (Speicher), `ui/BoardPicker.tsx` (Auswahl), `apps/web/src/console/boards/ConsolePrizeBoards.tsx` (Seite), `apps/web/src/lib/prizeBoardCode.ts` (Code zum Kopieren).

- **Aufbau:** Titel, Schlagwörter, höchstens 6 Kategorien mit je höchstens 8 Feldern, Werte 20, 40, 60, 80, 100 (auch doppelt). Je Feld Frage, Lösung, bis zu drei falsche Antworten (für die Auswahl am Handy), Zusatz – oder Joker. Änderungen werden sofort gespeichert; spielbar ist eine Tafel, wenn jede Kategorie Namen und Felder hat und jede Frage eine Lösung.
- **Spielen:** Die Wahl geht als verborgene Option `tafel` in die Partie. Sie ersetzt Lernstoff, Kompendium, „Kategorien“ und „Joker-Felder“. Battle Royale nimmt die Fragen der Tafel ohne Joker (Wert = Stufe); ist keine davon am Handy beantwortbar, läuft die Quizshow.
- **Geheimnis:** Online kennt nur der Server die Tafel; die Clients bekommen Titel und Größe (`OptionSpec.redact`).
- **Größe:** Der Optionswert fasst 14 000 Zeichen (wie `lern`; eine Raum-Nachricht fasst 16 000). Das Limit ist nicht angehoben; der Editor zeigt den Verbrauch und sagt, wenn gekürzt werden muss.
- **Speicher:** `brett-und-blatt:preis-tafeln`, je Pass, nur auf diesem Gerät (`DEVICE_ONLY_KEYS`: auch „Pass schicken“ nimmt sie nicht mit), höchstens 50.
- **Teilen:** JSON-Datei oder Code `1t~…` (gzip, Base64url) zum Kopieren; beides enthält die Lösungen. Kein Server.
- **Import** (Datei bis 512 KB, Code oder eingefügtes JSON), Format der früheren App `{ title, tags, categories: [{ name, isMinigameOnly?, questions: [{ points, type, question, answer, options?, correctOptionIndex?, … }] }] }`; die eigene Ausgabe nutzt dasselbe. Es zählt nur Text. Minispiele werden zu Aktionsfeldern (unbekannte werden übersprungen), Reihenfolge-Fragen in fremdem Aufbau übersprungen, Bild- und Ton-Adressen weggelassen (nichts wird geladen), andere Punktskalen auf 20–100 gebracht; der Prüfbericht nennt alles vor dem Übernehmen. `settings`, `whoCanAnswer` und `requireHostRelease` werden ignoriert; `customText` wird Frage (ohne `question`) oder Zusatz.

## Reihenfolge-Fragen

Frageform „Reihenfolge legen“ als gemeinsamer Baustein: 3 bis 6 Teile (je höchstens 60, zusammen 200 Zeichen, mit Formeln) in die richtige Reihenfolge bringen.

- **Baustein:** reine Logik in `packages/engine/src/order.ts` (Prüfen, Mischen aus dem Seed-Rng, Abgabe, Werkzeug `reihenfolge([…])`), Oberfläche `packages/ui/src/answerTools/reihenfolge/`: Teile nacheinander antippen (nochmal antippen nimmt heraus), „Abgeben“. Kein Ziehen; Finger, Maus, Tastatur, Steuerkreuz und A.
- **Geheimnis:** Das Werkzeug trägt nur die gemischten Teile. Die Lösung `A → B → C` steht in der Frage als Antwort und damit wie jede Lösung nur im Stand und bei der Leitung; die Abgabe trägt eine Prüfsumme der gelegten Reihenfolge. Richtig ist nur die ganze Reihenfolge.
- **Tafel-Editor:** je Feld die Art „Reihenfolge“, die Teile in richtiger Reihenfolge eintragen. In Datei und Code: `type: "order"`, `order: […]`.
- **Spielen:** Die gemischten Teile stehen an der Wand. Die Leitung wertet mündlich oder lässt „Reihenfolge“ (am Handy legen), „Auswahl“ (vier Reihenfolgen) oder Buzzer antworten. Battle Royale legt am Handy. Antwortzeit doppelt.
- **Lernschicht:** Eine Quizfrage, deren Feld „Richtig“ `reihenfolge(Ei; Raupe; Puppe)` enthält, wird zur Auswahlfrage mit diesem Werkzeug (`learnItemsOf`); damit geht sie in Quizspielen und in der Quiz-Hülle „Mit Fragen“, beim Wählen als vier Reihenfolgen.
- **Import der früheren App:** Deren Aufbau für Reihenfolge-Fragen ist nicht bekannt; übernommen wird nur das eigene Feld `order`, alles andere meldet der Prüfbericht.

## Bild, Ton und Video

Entscheidung von Cornelius (23.12.2026): nur am Beamer-Gerät. Die Dateien verlassen das Gerät nicht: kein Upload, nichts über den Spieleserver, keine externen Adressen oder Einbettungen.

- **Editor:** je Feld (nicht beim Joker) eine Datei wählen, ansehen, entfernen: Bild (jpg, png, webp, gif), Ton (mp3, ogg, wav, m4a) oder Video (mp4, webm). Bilder werden auf höchstens 1600 px verkleinert und neu kodiert (ohne Metadaten; bewegte GIFs werden zum Standbild), Quelle höchstens 25 MB; Ton höchstens 10 MB, Video höchstens 50 MB. Ton und Video muss der Browser abspielen können.
- **Ablage:** IndexedDB `brett-und-blatt-preis-medien`, je Pass ein Dateibuch (`brett-und-blatt:preis-medien`, `SCOPED_KEYS` und `DEVICE_ONLY_KEYS`; „Pass schicken“ nimmt nichts mit). Entfernte Pässe und Gäste: Buch vorgemerkt, beim nächsten Start gelöscht. Dateien ohne Feld werden beim Schließen des Feld-Fensters, beim Löschen von Feld, Kategorie oder Tafel und beim Öffnen der Seite (älter als ein Tag) entfernt. Voller Speicher wird gemeldet.
- **Im Stand** steht je Feld nur eine zufällige Kennung (`media`), bei „Stelle im Bild zeigen“ dazu `spot` (nur mündlich). Die Markierung liegt beim Bild in der Ablage.
- **Spiel:** Wer die Datei hat, zeigt sie beim offenen Feld (auch ein zweites Fenster desselben Browsers als Tisch-Bildschirm); Ton und Video nur auf Knopfdruck mit Anhalten, Von vorn und ±5 s, beim Verlassen stumm, Hintergrundmusik solange leise. Alle anderen zeigen „Bild/Ton läuft am Gerät der Leitung“. Die Markierung erscheint mit der Lösung.
- **Handys:** Auswahl, Tippen, Schätzen und Buzzer bleiben bei Feldern mit Datei möglich (die Kinder schauen an die Wand); „Stelle im Bild zeigen“ nur mündlich oder Buzzer. Battle Royale lässt Felder mit Datei weg.
- **Teilen:** Datei und Code enthalten weder Medien noch Kennungen; das Teilen-Fenster sagt es.

Code: `src/media.ts` (Grenzen), `src/mediaStore.ts` (Ablage), `src/ui/BoardMedia.tsx`, `apps/web/src/console/boards/MediaField.tsx`.

## Aktionsfelder

Ein Feld ohne Frage: ein kleines Spiel für alle Teams, ganz ohne Handys (nach den „Minispielen“ der früheren App). Keine neuen Handy-Formen, keine Serverdaten außerhalb des Spielstands, kein Schalter.

- **Eingebaut (16):** Flaschen-Flip, Pantomime-Sprint, Kartenhaus-Statik, Schere-Stein-Papier-Staffel, Montagsmaler, Wörterkette, Kopfrechen-Duell, ABC-Liste, Papierflieger-Weitwurf, Rückwärts buchstabieren, Blindes Zeichnen (Augen zu statt Augenbinde), Wer bin ich? (Zettel über dem Kopf statt an der Stirn), Stille Post extrem, Lippenlesen, Stadt-Land-Fluss, Galgenmännchen. Weggelassen: „Der längste Atem“ (Luft anhalten bis zum Abbruch), „Bibel-Quiz“ (eigene Rätsel nötig; eigenes Spiel) und die Handy-Minispiele ab Nummer 101. Nummern wie in der früheren App.
- **Eigene Aktion:** Titel (60), Beschreibung (300), Zeit (bis 10 min) oder Stoppuhr.
- **Ablauf:** Titel, Material und Regeln groß; „Start“, „Pause“, „Uhr neu“; am Ende `zeit-um` aus dem Klang-Katalog. Strichliste je Team (+/−), Stoppuhr mit „Zeit stoppen“ je Team. Punkte an ein, mehrere (zu gleichen Teilen) oder kein Team, danach ist das nächste Team dran. „Abbrechen“ lässt das Feld offen und verwirft Uhr und Striche.
- **Uhr im Stand:** nur Restzeit (bzw. gelaufene Zeit) beim letzten Start oder Anhalten; jedes Gerät zählt selbst ab dem Empfang. Das Gerät der Leitung meldet das Ablaufen (`timeUp`). Nach Neuladen läuft die Uhr vom letzten Stand an.
- **Kopfrechnen:** je Stufe (leicht, mittel, schwer) 20 Aufgaben aus der Mathe-Engine, beim Aufbau aus dem Seed-Rng; die Wand sieht nur die gezeigte Aufgabe, die Lösung nur die Leitung (zugeklappt).
- **Begriffe** (`src/actionWords.ts`, Auswahl ohne Marken und fremde Figuren): nicht im Spielstand, nur in der Oberfläche der Leitung, zugeklappt, eines nach dem anderen.
- **Zeichnen:** an der echten Tafel; keine Zeichenfläche.
- **Zufällige Tafeln:** Option „Aktionsfelder“ 0–3 (Standard 0), höchstens eines je Kategorie, nie auf einem Joker.
- **Battle Royale:** Aktionsfelder fallen weg.
- **Datei und Import:** `type: "action"` mit `minigameId` oder `action: { title, description, time }`. Kataloge der früheren App: Felder mit bekannter `minigameId` werden Aktionsfelder, unbekannte meldet der Prüfbericht.

Code: `src/actions.ts`, `src/actionWords.ts`, `src/ui/ActionStage.tsx`, Züge in `src/rules.ts`.

## Fragen

- Quelle: eigener Lernstoff (Lernart `choice`, mindestens 15) oder das Kompendium des Wissensrads.
- Kategorien mit mindestens fünf Fragen werden Spalten (bei Paketen: Kategorie bzw. Unterstapel). Reicht das nicht, füllen „Gemischt“-Spalten auf.
- Der Wert folgt der Stufe 1–5; ohne Stufe entscheidet der Zufall.
- Fragen, die auf Auswahlantworten zeigen („Welches dieser …“) oder Antippen im Bild verlangen, fallen weg.
- Die Option `lern` fasst 14 000 Zeichen. `arrangeForBoard` stellt vor dem Kürzen reihum Fragen aus bis zu sechs Kategorien nach vorn. Kategorie und Stufe standen schon im Format.

## Offen

- Aktionen: Am Beamer als einzigem Gerät sieht man die Begriffe an der Wand, wenn die Leitung sie öffnet; sie muss das Bild vorher dunkel schalten oder einfrieren.
- Aktionen: Im 3D-Tischmodus gibt es nur Striche und Punkte, keine Uhr, Stoppuhr, Begriffe oder neue Rechenaufgaben.
- Aktionen: nicht mit echten Klassen erprobt.
- Medien: Mit dem Löschen der Website-Daten oder wenn der Browser bei Platzmangel aufräumt, gehen die Dateien verloren; es gibt keine Sicherung und keine Übertragung auf ein anderes Gerät.
- Medien: Ob ein Bild die Lösung verrät (Beschriftung im Bild), prüft niemand; das sieht die Lehrkraft in der Vorschau.
- Medien: In der 3D-Ansicht steht nur ein Hinweis auf dem Schild.
- Medien: nicht in Safari/iOS erprobt.
- Reihenfolge: Die mitgelieferten Pakete enthalten noch keine solchen Fragen; Zeitleisten-Ereignisse (`eventSeries`) werden noch nicht dazu abgeleitet.
- Reihenfolge: In Anki selbst und in der Kartenvorschau steht `reihenfolge(…)` als Text auf der Rückseite; der Frage-Editor hat keine eigene Eingabe dafür.
- Reihenfolge: Gleichrangige Teile (zwei richtige Reihenfolgen) gibt es nicht.
- Reihenfolge: VR-App und Text-Client haben keine eigene Oberfläche (dort bleiben Auswahl bzw. Aufgeben).
- Eigene Tafeln: nicht mit einem echten JSON-Export der früheren App erprobt (nur mit erfundenen Daten nach der Formatbeschreibung).
- Eigene Tafeln: Wer am selben Gerät denselben Pass benutzt, kann sie samt Lösungen öffnen (ein Pass mit Schloss hilft).
- Battle Royale: Die Leitung kann eine getippte Antwort nicht nachträglich umwerten (die Leben gelten beim Auswerten).
- Battle Royale: Die Lobby blendet die Teamwahl aus, die Raumoption „Teams“ wirkt dort nicht.
- Später Beitretende bekommen keinen Platz in der laufenden Partie.
- Im 3D-Tischmodus gibt es kein Eingabefeld zum Tippen.
- Die Team-Marken in der Lobby nutzen die allgemeinen Farben und Zeichen; bei Team Rot und Team Gelb passen sie nicht zum Namen.
- Noch nicht mit echten Geräten und voller Klassenstärke erprobt.
- Wappen malen (Auftrag `grosser-preis` in `scripts/grafik/manifeste/wappen.json`), dann die Ausnahme in `tests/repo.test.ts` streichen.
- Klänge aus Cornelius’ früherer Fassung (falls im Klang-Repo unter `grosser-preis/`) erst nach seiner Auswahl übernehmen; vorerst nutzt das Spiel Klänge aus dem Katalog.
