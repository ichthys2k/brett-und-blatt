# Der große Preis (#2297)

Quizshow für die Klasse: eine Tafel aus Kategorien und Punktwerten, 2 bis 4 Teams. Spiel-id `grosser-preis`, Code in `packages/games/grosser-preis`.

## Etappen

1. **Gerät am Beamer (umgesetzt).** Die Leitung bedient, geantwortet wird mündlich, läuft ohne Netz.
2. **Handys (umgesetzt).** Kinder treten über normale Räume bei; das Lehrergerät ist der Leitungsplatz und sieht allein die Lösungen. Teams, Buzzer, Antworten tippen, wählen oder schätzen; die Punkte richten sich nach dem Anteil des Teams.
3. **Battle Royale.** Leben, Ausscheiden, Fragen laufen von selbst.
4. **Eigene Tafeln** mit Editor und JSON-Import.
5. **Medien** (Ton und Video) und Reihenfolge-Fragen.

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

## Fragen

- Quelle: eigener Lernstoff (Lernart `choice`, mindestens 15) oder das Kompendium des Wissensrads.
- Kategorien mit mindestens fünf Fragen werden Spalten (bei Paketen: Kategorie bzw. Unterstapel). Reicht das nicht, füllen „Gemischt“-Spalten auf.
- Der Wert folgt der Stufe 1–5; ohne Stufe entscheidet der Zufall.
- Fragen, die auf Auswahlantworten zeigen („Welches dieser …“) oder Antippen im Bild verlangen, fallen weg.
- Die Option `lern` fasst 14 000 Zeichen. `arrangeForBoard` stellt vor dem Kürzen reihum Fragen aus bis zu sechs Kategorien nach vorn. Kategorie und Stufe standen schon im Format.

## Offen

- Battle Royale, eigene Tafeln, Medien und Reihenfolge-Fragen (Etappen 3 bis 5).
- Später Beitretende bekommen keinen Platz in der laufenden Partie.
- Im 3D-Tischmodus gibt es kein Eingabefeld zum Tippen.
- Die Team-Marken in der Lobby nutzen die allgemeinen Farben und Zeichen; bei Team Rot und Team Gelb passen sie nicht zum Namen.
- Noch nicht mit echten Geräten und voller Klassenstärke erprobt.
- Wappen malen (Auftrag `grosser-preis` in `scripts/grafik/manifeste/wappen.json`), dann die Ausnahme in `tests/repo.test.ts` streichen.
- Klänge aus Cornelius’ früherer Fassung (falls im Klang-Repo unter `grosser-preis/`) erst nach seiner Auswahl übernehmen; vorerst nutzt das Spiel Klänge aus dem Katalog.
