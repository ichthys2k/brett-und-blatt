# Button Quiz

Stand 14.12.2026. Quizspiel für 2–8 Plätze (allein gegen Computerspieler, am selben Gerät, online). Wunsch Cornelius im Projekt-Thread vom 14.12.2026.

## Regeln

- Eine Frage mit vier Antworten erscheint für alle. Wer die Antwort weiß, drückt den Buzzer (am gemeinsamen Gerät hat jeder Mensch einen eigenen Knopf). Wer zuerst drückt, antwortet; online entscheidet die Reihenfolge der Ankunft beim Server.
- Richtig: +10 Punkte. Falsch oder keine Antwort in 10 s: −10 (Option „halbe Minuspunkte“: −5). Die falsche Antwort scheidet aus, der Platz ist bei dieser Frage gesperrt, die anderen dürfen erneut buzzern.
- Drückt niemand in der Buzzer-Zeit (10/20/30 s) oder liegen alle falsch, wird ohne Punkte aufgelöst. Nach der Auflösung (6 s, Platz 1 kann früher „Weiter“ tippen) folgt die nächste Frage. Die meisten Punkte nach 10/15/25 Fragen gewinnen.
- Stoff: eigener Lernstoff der Art `choice` (mindestens 12 Fragen, Auswahl über `LearnPicker`) oder das Kompendium des Wissensrads.

## Technik

`packages/games/button-quiz`: `rules.ts` (Phasen `ask` → `answer` → `reveal`, Zeiten als Systemzug über `systemDelayMs`/`systemTimerKey` wie in `round-game.ts`; die Sicht blendet die Lösung bis zur Auflösung aus, sonst sehen alle dasselbe, `privateViews: false`, darum zeigt die Oberfläche am Gerät mehrerer Menschen über `humanSeats` je einen Buzzer). Computerspieler (`Klingelfuchs`) buzzern nach stufenabhängiger Bedenkzeit und kennen die Lösung nur bei Kompendium-Fragen (wie der Bibelkenner); bei eigenem Stoff raten sie. Lernstand je Platz über `GameUi.learning`.

## Offen

- Wappen (Eintrag in `scripts/grafik/manifeste/wappen.json`, vorläufig `WITHOUT_CREST` in `tests/repo.test.ts`), Probe mit echten Mitspielern online.
- Vorleser (#1432): Fragen vorlesen, sobald der Vorleser für Lernstoff steht.

## Klänge (Auswahl Cornelius, 14.12.2026)

Buzzer `los-pfiff`, richtig `quiz-richtig`, falsch `quiz-falsch`, Zeit läuft ab `countdown-tick` (neu im Katalog, `countdown_tick.mp3` aus `effekte/`; Ereignis `timeUp` bei beiden Zeitabläufen).
