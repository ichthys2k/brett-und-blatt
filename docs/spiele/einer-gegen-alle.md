# Einer gegen die Klasse (`einer-gegen-alle`)

Stand 18.12.2026, Refs #1768. Klassenspiel nach einer Idee aus der Lehrerwelt: Ein Kind (am Beamer oder Tisch-Bildschirm) spielt gegen alle anderen Handys. **Eigener Code, eigene Regeln, keine fremden Inhalte** – das Vorbild liefert nur die Idee („Klasse fragen“, gemeinsamer Topf, Aufholrunde). Statt WebRTC läuft es über den Spieleserver (Raum bis 40 Plätze).

## Steckbrief

2–40 Plätze (Platz 1 Herausforderer, alle übrigen die Klasse; online bis 40 Geräte, am gemeinsamen Gerät sind 2–8 sinnvoll), Muster gleichzeitig und verdeckt, Modi allein (Computerspieler), Hot-Seat, online. Lernstoff über `GameInfo.learn` (Lernart `choice`, mindestens 12 Fragen, `LearnPicker`); ohne eigenen Stoff kommen die Fragen aus dem Kompendium des Wissensrads (wie Button Quiz). Kein Freitext, nur feste Antworten – unbedenklich für den Jugendschutz (`docs/jugendschutz.md`).

## Regeln

- Jede Runde: eine Frage mit vier Antworten.
- **Klasse** antwortet zuerst, gleichzeitig und verdeckt (jeder Platz gibt genau einen Zug ab). Wer nicht rechtzeitig antwortet, zählt als falsch. Wenn alle abgegeben haben (oder die Zeit abläuft), ist der Herausforderer dran.
- **Herausforderer** antwortet danach und sieht die Klassenwahl nicht, außer er nutzt den Joker „Klasse fragen“.
- **Joker** (je Platz einmal je Partie, beide dürfen in derselben Runde vorkommen): „Klasse fragen“ zeigt, wie sich die Klasse auf die vier Antworten verteilt (nur Zahlen, keine Namen); „50:50“ streicht zwei falsche Antworten.
- **Wertung** (n = Zahl der Klassen-Plätze, c = richtige Klassenantworten):
  - Klasse: je richtige Antwort +1 in den gemeinsamen Topf; in der **Aufholrunde** (die eigene Antwort der Runde davor war falsch) zählt die richtige Antwort **doppelt**. Niemand scheidet aus.
  - Herausforderer: richtig = n + (n − c) Punkte (also die Klassengröße plus 1 je falsche Klassenantwort), falsch = 0. Jeder Joker halbiert den Grundwert n (aufgerundet).
  - Begründung: Haben alle Plätze dieselbe Trefferquote p, ist der Erwartungswert beider Seiten je Runde n·p·(2 − p) – also ausgewogen. Joker kosten Punkte, weil sie Wissen liefern.
- Nach der Auflösung (Standard 9 s, oder Herausforderer tippt „Weiter“) folgt die nächste Frage. Wer nach 5/10/15 Runden mehr Punkte hat, **Klasse oder Herausforderer**, gewinnt; sonst Unentschieden. Es gibt keine Rangliste einzelner Kinder: Jeder sieht nur die eigene Antwort und die Klasse als Verteilung.
- Optionen: Runden (5/10/15), Antwortzeit (15–60 s oder ohne), Herausforderer fest (Platz 1) oder wechselnd (reihum; Ergebnis dann je Seite, Sieger sind die, die nie Herausforderer waren, bzw. alle, wenn alle dran waren), Weiter automatisch oder durch den Herausforderer, Lernstoff.

## Technik

`packages/games/einer-gegen-alle`:

- `src/rules.ts`: Phasen `class` → `challenger` → `reveal` → `finished`; Zeiten als Systemzug (`systemDelayMs`/`systemTimerKey`, wie `round-game.ts`). Die Sicht (`playerView`) verbirgt die Lösung (`correct = -1`), die zwei 50:50-Kandidaten (`fifty`), fremde Antworten (`answers` nur der eigene Platz), die Antwort des Herausforderers und die Verteilung bis zur Auflösung bzw. bis zum Joker, fremde Aufholrunden und fremde Lernstände. `sampleHidden` klont die Sicht.
- `src/tisch.ts`: Frage als Schild, Antworten und Joker als Knöpfe (`moveButtons`); VR-Katalog und `apps/xr/src/tables.ts`.
- Computerspieler „Klassenfuchs“ (`classBot`) in allen Rollen: Trefferquote 45/65/85 % bei Kompendium-Fragen (Lösung aus dem Katalog), bei eigenem Stoff raten sie; der Herausforderer-Bot nutzt Joker und folgt ohne Wissen der Klassenmehrheit.
- Oberfläche `src/ui/index.tsx`, CSS-Präfix `egk-`: große Antwortknöpfe (Handy), Verteilungsbalken und Auswertung nach der Auflösung (Beamer), `RoundWall` mit QR-Code als Tafel. Mit Steuerkreuz und A spielbar (`controllerGrades.json`: direkt).
- Eingetragen in `apps/server/src/games.ts` (+ `package.json`), VR-Katalog, `rubriken.ts`, `controllerGrades.json`, `releaseDates.json`. **`MAX_SEATS` in `packages/online/src/protocol.ts` von 30 auf 40 erhöht**, damit der Raum 40 Geräte fasst (für alle anderen Spiele gelten weiter deren eigene Grenzen).

## Messwerte (lokaler Server)

Eine Partie mit 40 Geräten (1 + 39 Klasse, 5 Runden, nachgebaute Browser über das Protokoll) läuft durch: je Gerät rund 2,2 MB Datenverkehr in der Partie, größte Sicht etwa 2 KB. Keine Lösung und keine fremde Klassenantwort in einer Sicht.

## Offen

- Wappen (vorläufig `WITHOUT_CREST` in `tests/repo.test.ts`; Motiv im Manifest `scripts/grafik/manifeste/wappen.json`).
- Klänge nur aus dem Quiz-Satz; Vorleser (#1432) wie beim Button Quiz.
- Probe in einer echten Klasse (Hot-Seat und online).
