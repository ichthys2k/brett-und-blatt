# Der große Preis (#2297)

Quizshow für die Klasse: eine Tafel aus Kategorien und Punktwerten, 2 bis 4 Teams. Spiel-id `grosser-preis`, Code in `packages/games/grosser-preis`.

## Etappen

1. **Gerät am Beamer (umgesetzt).** Die Leitung bedient, geantwortet wird mündlich, läuft ohne Netz.
2. **Handys.** Kinder treten über normale Räume bei; das Lehrergerät ist der Leitungsplatz und sieht allein die Lösungen. Teams, Buzzer, Antworten tippen, wählen oder schätzen; die Punkte richten sich nach dem Anteil des Teams.
3. **Battle Royale.** Leben, Ausscheiden, Fragen laufen von selbst.
4. **Eigene Tafeln** mit Editor und JSON-Import.
5. **Medien** (Ton und Video) und Reihenfolge-Fragen.

## Etappe 1

- Das Team an der Reihe nennt ein Feld; Frage groß, „Lösung zeigen“, Punkte an ein Team, mehrere (zu gleichen Teilen, gerundet) oder niemanden; danach ist das nächste Team dran. „Abbrechen“ lässt Feld und Reihe unverändert.
- „Korrigieren“: ±10 je Team (auch unter null) und das Team an der Reihe setzen. „Beenden“ jederzeit. Siegerehrung nach Teams mit geteilten Plätzen.
- Joker-Felder (0 bis 3, Standard 2, höchstens eines je Kategorie): keine Frage, die Punkte gehen an das Team an der Reihe.
- Keine Zeitboni, keine Minuspunkte für falsche Antworten.

## Plätze und Teams

- Platz 0 ist die Leitung (`LEADER`). Nur er hat Züge; nur seine Sicht enthält Lösungen, ungeöffnete Fragen und Joker.
- Plätze 1 bis 39 gehören reihum zu den Teams (`PrizeState.seatTeams`, die Leitung hat `null`). In Etappe 1 sehen sie nur mit. Etappe 2 kann die Zuordnung aus der Lobby füllen und diesen Plätzen Züge geben (`currentPlayers`, `legalMoves`), ohne den Aufbau zu ändern; `playerView` lässt für sie schon heute alles Geheime weg.
- Teams und Punkte (`scores`) hängen nicht an Plätzen: Am Beamer spielt man ganz ohne Mitspieler-Plätze. Ohne solche Plätze ist das Plattform-Ergebnis ein Unentschieden mit Grund (niemand bekommt Sieg oder Niederlage in den Pass), die Ehrung zeigt die Teams (`GameUi.ceremony`).
- Online sitzt die Leitung auf Platz 1 des Raums; wer diesen Platz nimmt, sieht die Lösungen.

## Fragen

- Quelle: eigener Lernstoff (Lernart `choice`, mindestens 15) oder das Kompendium des Wissensrads.
- Kategorien mit mindestens fünf Fragen werden Spalten (bei Paketen: Kategorie bzw. Unterstapel). Reicht das nicht, füllen „Gemischt“-Spalten auf.
- Der Wert folgt der Stufe 1–5; ohne Stufe entscheidet der Zufall.
- Fragen, die auf Auswahlantworten zeigen („Welches dieser …“) oder Antippen im Bild verlangen, fallen weg.
- Die Option `lern` fasst 14 000 Zeichen. `arrangeForBoard` stellt vor dem Kürzen reihum Fragen aus bis zu sechs Kategorien nach vorn. Kategorie und Stufe standen schon im Format.

## Offen

- Wappen malen (Auftrag `grosser-preis` in `scripts/grafik/manifeste/wappen.json`), dann die Ausnahme in `tests/repo.test.ts` streichen.
- Klänge aus Cornelius’ früherer Fassung (falls im Klang-Repo unter `grosser-preis/`) erst nach seiner Auswahl übernehmen; vorerst nutzt das Spiel Klänge aus dem Katalog.
