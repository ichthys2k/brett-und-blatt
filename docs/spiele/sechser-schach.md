# Sechser-Schach

| Steckbrief | |
|---|---|
| Spieler | 6 (Plätze mit Menschen oder Bots) |
| Dauer | 20–60 Minuten |
| Modi | Solo gegen Bots, Hot-Seat, online, gemischt |
| Muster | offen, Zug um Zug |
| Bausteine | eigenes Sechseck-Sternbrett (SVG, 235 Felder), Lupe |
| Aufwand | Regeln M, Oberfläche M, Bot M |
| Etappe | 22.12.2026 gebaut, wartet auf Cornelius' Prüfung |

Vorlage ist ein Prototyp von Cornelius (einzelne HTML-Datei). **Brett, Aufstellung und Zugweise sind genau seine**, auch die Eigenheiten; Cornelius hat sich ausdrücklich für „Brett wie in der Vorlage“ entschieden. `test/vorlage.json` hält Felder, Grundstellung, Startzüge und Umwandlungsfelder des Prototyps fest, der Test vergleicht sie.

## Brett (wie in der Vorlage)

- **235 Sechsecke** (Spitze oben): Kern mit Radius 5 (91 Felder) und sechs Arme zu 3 × 8 Feldern.
- **Bekannte Eigenheiten, gewollt:** Die Arme stehen versetzt (Windrad), die Bauern damit schräg; beide Läufer einer Farbe stehen auf derselben Feldfarbe; schon in der Grundstellung gibt es Schläge. Je Platz 52 Startzüge.
- **Figuren** je Platz: Turm, Springer, Läufer, Dame, König, Läufer, Springer, Turm in der äußeren Reihe, davor 8 Bauern; die innere Armreihe ist leer.

## Zugweise (wie in der Vorlage)

- Zugvektoren nach Gliński: Turm über die 6 Kanten, Läufer über die 6 Ecken (2,−1 …), Dame beides, König je ein Schritt, Springer 12 Sprünge. Ein Strahl endet am Brettrand, auch an den Lücken zwischen den Armen.
- **Bauern** ziehen ein Feld „vorwärts“ (je Platz um 60° gedreht), vom Start (Reihe 2 des eigenen Arms) auch zwei, und schlagen auf drei schräge Felder.
- **Umwandlung** immer zur Dame: im gegenüberliegenden Arm oder am fernen Rand. Keine Rochade, kein en passant.

## Regeln darüber hinaus (nach dem Vierer-Schach)

- Matt und Patt werden erst festgestellt, wenn die Farbe am Zug ist. Vorher kann ein Dritter den König schlagen.
- Ausgeschiedene Farben verschwinden vom Brett. Erlaubte Züge lassen den eigenen König nie angegriffen (beim Königsschlag zählen die Figuren der geschlagenen Farbe nicht mehr; der Prototyp zählte sie noch).
- **Punkte:** Bauer 1, Springer 3, Läufer 5, Turm 5, Dame 9 (umgewandelt 1), König 20; Matt 20 für die Farbe, die Schach gibt (bei mehreren die zuletzt gezogene); Patt 20 für die pattgesetzte Farbe selbst.
- **Jeder gegen jeden:** Wer als Letzter übrig ist, gewinnt; an der Rundengrenze die meisten Punkte unter den Verbliebenen (Gleichstand teilt).
- **Teams** (Plätze 0/2/4 gegen 1/3/5, kein Schlagen unter Partnern): Sieg, wenn alle drei gegnerischen Könige weg sind; an der Rundengrenze die höhere Punktsumme, sonst unentschieden.
- **Aufgeben/Zeitablauf** wie beim Vierer-Schach: Jeder gegen jeden scheidet nur diese Farbe aus (nie Sieger), im Teammodus verliert das ganze Team.

## Optionen

| Option | Werte | Standard |
|---|---|---|
| Spielart | Jeder gegen jeden, Teams | Jeder gegen jeden |
| Rundengrenze | 20, 30, ohne | 30 |

„Ohne“ endet nach 50 Runden ohne Schlagen und Bauernzug, spätestens nach 200 Runden, nach Punkten.

## Zeitlimits

Wie beim Vierer-Schach: aus, 30 s je Zug + 60 s Bank, Schachuhr 5 Minuten + 3 s.

## Spielmodell

`SixChessState` mit `board` (235 Einträge `{ s, t, m?, pr? }` oder `null`), Zug `{ t: 'm', f, to }` oder `{ t: 'resign', p, time? }`. Feldnamen für Zugtexte: Buchstabe für q, Zahl für r (z. B. „Springer f3–g5“). Keine Geheimnisse.

## Bot „Weitblick“

`src/bot.ts`: Faustregeln (Material, hängende Figuren, Schach/Matt, Mitte, Entwicklung) und auf mittel/schwer eine flache Vorausschau, in der jeder Gegner seinen lohnendsten Schlag macht (der direkt folgende die für den Bot schlimmste von wenigen Antworten). Eine Brettkopie mit Zurücknehmen, kein MCTS. Leicht: viel Zufall, aber keine offensichtlich verschenkten Figuren.

## Oberfläche

`src/ui/index.tsx`: Brett als SVG, um Vielfache von 60° so gedreht, dass die eigene Armee möglichst unten steht. Sechs Farben mit Formzeichen (Rot ●, Blau ▲, Grün ■, Gelb ★, Lila ◆, Türkis ✚). Figurenbilder und Figurenwahl kommen vom Vierer-Schach. Antippen/A: Figur, dann Ziel; markiert sind letzter Zug, Ziele, Schläge und Könige im Schach. Lupe bei kleinen Feldern.

## Offene Punkte

- **3D-Tisch** (`src/tisch.ts`, Web-3D und VR): Sternbrett aus Sechseckfeldern auf einer Sechseckplatte, eigene Armee vorn, Ziele grün. Die Figuren sind die einfachen Grundkörper des Tisch-Baukastens.
- Chronik, Rückblick und Vorziehen wie beim Vierer-Schach fehlen.
