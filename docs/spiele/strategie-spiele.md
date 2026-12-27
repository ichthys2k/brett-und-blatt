# Farbenland (RTS) und Schneeball-Arena (MOBA)

Stand 21.12.2026. Auftrag von Cornelius (21.12., abends): beide Spiele komplett und spielbar, Team gegen Team, gewaltfrei. Lückenanalyse: https://claude.ai/artifact/HNypU16oCvsGCUQyjLvADV. Oberfläche nach [`strategie-ui.md`](strategie-ui.md), Jugendschutz nach [`../jugendschutz.md`](../jugendschutz.md).

## Entscheidungen (Cornelius, 21.12.2026)

1. **RTS „Farbenland“:** Helfer sammeln, bauen Farbmühlen und färben Felder ein; nach 12 Minuten zählt die Fläche des Teams.
2. **MOBA „Schneeball-Arena“:** 3 gegen 3, zwei Wege, etwa 8 Minuten, sechs Heldinnen und Helden mit je vier Fähigkeiten; Bots füllen freie Plätze.
3. Reihenfolge: zuerst das RTS, dann das MOBA.
4. Beide Spiele kommen gleich in die Bibliothek (kein `draft`).
5. Offene Räume mit Fremden sind erlaubt; Verständigung nur über feste Zeichen und Sätze, nur im eigenen Team.

## Leitplanken

- **Nass statt besiegt:** Ein Treffer senkt die *Trockenheit*. Bei null ist eine Figur nass: Sie läuft nach Hause, trocknet und spielt weiter. Es gibt keine Waffen, keinen Schaden, keine Toten; `HUD_VIOLENCE_WORDS` gilt für jeden Text.
- **Nur Teamwerte:** Ergebnis ist die Teamfläche bzw. die Fahnen des Teams und der eigene Beitrag ohne Vergleich. Nie eine Liste einzelner Menschen.
- **Geheimnisse:** Der Host schickt jedem Team nur, was es sieht. Ausnahme ist der Stand für die Übergabe der Raumleitung (`sync`), den die Oberfläche nie anzeigt.
- **Thema Brett & Blatt:** Die Teams heißen *Brett* (Blau, Karo) und *Blatt* (Orange, Blatt). Figuren sind lebendig gewordene Schachfiguren, Spielkarten und Würfel. Eigene Figuren, keine Vorlagen aus anderen Spielen.

## Aufbau

| Paket | Inhalt |
|---|---|
| `packages/strategie/light` | Karte, Flussfelder, Gruppenbewegung, Sicht, Rahmen fürs Netz, Zwischenbilder (`ActorBook`), Aufstellung, Zeichen; Vertrag `StratGame` |
| `packages/strategie/ui` | Runde und Netz (`useMatch`), Aufstellung vor der Runde, Eingabe mit Maus, Finger und Controller (`InputLayer`, `PadControls`) |
| `packages/strategie/stage` | gemeinsame Bühne: Kamera, Boden mit Farbe und Nebel, instanzierte Figuren, Balken, Zielhilfen |
| `packages/hud` | neue Bausteine: Fähigkeitenleiste, Produktion, Vorratsleiste, Alarme, Karte mit Kamerarahmen, Boden, Nebel und Zeichen |
| `packages/worlds/farbenland` | RTS: Regeln, Karten, Bot, HUD, Ansicht |
| `packages/worlds/schneeball-arena` | MOBA: Regeln, Heldinnen und Helden, Bots, HUD, Ansicht |

### Netz

Nur der Host rechnet (20 Schritte je Sekunde, Zeitgeber statt Bildschleife). Gäste schicken Befehle; der Host prüft sie und schickt jedem 8 bis 10 Rahmen je Sekunde mit 12 Byte je sichtbarer Figur. Ohne direkte Verbindung gehen die Rahmen reihum über den Raum, höchstens 7 je Sekunde. Alle 4 s geht ein kompakter Stand an alle, damit die nächste Raumleitung weiterspielen kann.

## Farbenland

Karte 64 × 64 m, punktsymmetrisch, drei Landschaften. Je Team 1 bis 3 Menschen, die *gemeinsam* befehlen, sonst der Bot (drei Stufen). Runde 6 oder 12 Minuten; wer 20 s lang 70 % der Fläche hält, gewinnt vorher.

**Vorräte:** Farbe (aus Farbblumen und Mühlen) und Holz (aus Bäumen), dazu Plätze (Hütten).

| Figur | Rolle |
|---|---|
| Bauer | sammelt, baut, repariert |
| Läufer | schnell, sieht weit, zieht eine dünne Farbspur |
| Pinselbube | färbt breit, färbt Gebäude um |
| Springer | wirft Wasserbälle, springt über Hindernisse |
| Turmwagen | langsam, standfest, große Farbfläche, Wasserschwall |
| Dame | eine je Team: trocknet Freunde in der Nähe, Farbregen |

| Gebäude | Zweck |
|---|---|
| Haus | Start, Abgabe, trocknet; stellt Bauern und Läufer; nicht umfärbbar |
| Hütte | mehr Plätze |
| Farbmühle | färbt ihr Umland, bringt Farbe, Abgabe |
| Werkstatt | Pinselbube, Springer |
| Brunnen | hält Gegner mit Wasser fern, trocknet Freunde |
| Burg | Turmwagen, Dame, drei Verbesserungen |

Eigener Boden macht schneller, fremder langsamer. Fremde Gebäude werden *umgefärbt* statt abgerissen und wechseln dann das Team.

## Schneeball-Arena

Zwei Karten (siehe unten). Die erste: ein verschneiter Marktplatz mit zwei Wegen (Kastanienweg, Eisweg) und einem Wäldchen dazwischen. Je Weg stehen zwei Schneemänner pro Team, dahinter die große Teamfahne. Ist ein Schneemann geschmolzen, weht dort die Fahne des anderen Teams. Wer die große Fahne holt, gewinnt; nach 8 Minuten zählen die Fahnen des Teams, bei Gleichstand die Schneekraft.

| Held | Rolle | Idee |
|---|---|---|
| Rosa Rössel | Flink | Schachpferd, Rösselsprung |
| Bruno Turm | Schutz | Rochade, Mauer |
| Dame Herzeline | Hilfe | trocknet mit Herzkarten |
| Till Joker | Schabernack | Tarnung, Kartentrick, Konfetti |
| Wanda Würfel | Glück | Würfe mit Augenzahl |
| Erna Ente | Weite | Wasserwellen, Eisrutsche |
| Lotte Läufer | Flink | Läufer aus dem Schach: schräge Sprünge, Langer Zug über den halben Platz |
| Kalle Kreisel | Schutz | kommt in Schwung, Schneewirbel zieht alle zur Mitte |
| Klara Klingel | Tempo | Glocke vom Früchte-Spiel: Takt, Bananenschale, fünf Früchte |
| Balduin Backofen | Hilfe | Mutscheln zum Trocknen, Ofentür gegen Würfe |
| Nachtwächterin Nele | Späher | Laternen, Blendlicht, „Hört, ihr Leut“ |
| Poldi Pokerface | Schabernack | Bluff, Schneemann-Pose, Ass im Ärmel, All-in |
| König Kunibert | Anführer | Schachkönig: Bäuerchen in der Nähe werfen schneller; Vorwärts!, Hofstaat, Thronpause, Krönung zum Riesen |
| Schäferin Frieda | Hilfe | Wölfe und Schafe: Schaf schicken (versperrt), Pfiff, Wollknäuel, die ganze Herde |
| Meta Mühle | Aufbau | Spiel Mühle: Schneefässer werfen von selbst, drei in einer Reihe sind eine Mühle; Fass rücken, Mehlstaub, Zwickmühle |
| Dora Domino | Falle | Steinreihen, die nacheinander umfallen (jeder weitere macht nasser); Doppelsechs, Anstupsen, Kettenreaktion |
| Molli Maulwurf | Flink | spürt Versteckte; Abtauchen, Stolperhügel, Gang mit zwei Löchern fürs Team, Überall Hügel |
| Benno Bauklotz | Baumeister | wirft vom Klötzeturm weiter; Klotzrutsche, Schneeschaufel (räumt Mauern und Fallen), Schneeburg |
| Minna Minigolf | Weite | Bälle über Bande machen nasser; Windmühlenschlag, Rampe zum Hüpfen, Hole-in-one |
| Mika Mikado | Weite | ruhige Hand; Stäbchen, die liegen bleiben und bremsen, Aufsammeln, Wackelfrei, Alle 41 |
| Konrad Kugel | Schutz | wachsende Rollkugel als Deckung (eigene Kugel, nicht die der Gassenkarte); Anrollen, Loslassen, Draufklettern, Lawine |
| Zenzi Zurück | Störer | würfelt bei jedem Wurf (Sechs: sofort noch einmal); Zurücksetzen, Vorrücken, Sicheres Feld, Alles auf Anfang |
| Funkel | Hilfe | kleiner Drache, rutschige Stellen bremsen ihn nicht; Warmer Hauch, Schmelzen, Eierschale, Großes Niesen |
| Gretel Greif | Retterin | flattert über Hecken; Huckepack, Flügelschlag (Bälle zurück), Sturzflug, Rundflug |
| Memo Merkur | Trickser | zweimal dieselbe Figur ist ein Pärchen; Pärchen, Aufgedeckt, Gemerkt (nie die große Fähigkeit), Alles umgedreht (nur Anzeige) |
| Vera Vierfarb | Trickser | Farbe wechselt je Wurf; Zieh zwei, Aussetzen, Richtungswechsel, Farbwahl |

**Neue Figuren** (seit 25.12.2026) stehen je in einer Datei `packages/worlds/schneeball-arena/src/helden/<id>.ts` (Werte, Texte, Bot, Zeichen, Haken in die Regeln, Vertrag `helden/types.ts`). Dazu: Kennung hinten an `helden/ids.ts` anhängen (nie umsortieren, die Nummern gehen übers Netz), in `helden/index.ts` eintragen, eine 3D-Figur unter `packages/strategie/src/stage/heroes/<id>.ts` mit Eintrag in `figures.ts` und `types.ts`, und Tests in `test/regeln.test.ts`.

**Aufgestellte Dinge** (Schafe, Fässer, Dominosteine, Hügel, Löcher, Burg, Rampe, Stäbchen, Rollkugel) stehen in `ArenaState.things` (`src/things.ts`, Verhalten in `HeroModule.thing`): kein Ziel, nie nass, nur für das eigene Team oder in Sicht im Rahmen, je Figur gedeckelt (3 Schafe plus 5 der Herde, 4 Fässer, 10 Steine, 3 Hügel, 2 Löcher, 12 Stäbchen, je eine Burg, Rampe und Rollkugel), bei der Übergabe gesichert.

Kleine Helfer („Bäuerchen“) laufen in Wellen über die Wege. Erfahrung hebt die Stufe bis 8, Kekse kaufen Ausrüstung an der Bude (sechs Plätze).

### Karten (25.12.2026, #2547)

Karten sind Daten (`src/maps.ts`, `MapSpec`): Landschaft, Wege, Schneemänner, Lager, Boni, Fahnen, Ansichtsteile und höchstens ein Ereignis. Gewählt wird in der Aufstellung oder per Link `#/welt/schneeball-arena?karte=<id>`; die Wahl steht in `ArenaOptions.map`, fehlt sie, gilt der **Marktplatz**. Unbekannte Kennungen lehnt `validOptions` ab. `test/marktplatz-gold.test.ts` hält Bot-Runden vom Stand vor dem Umbau fest: Ändert sich dort ein Wert, spielt sich der Marktplatz anders.

**Ereignisse** (`src/events.ts`): Pause → angekündigt → läuft → Belohnung. Eine neue Art bringt nur ihre `EventRules` mit (und ihre Daten im Stand); Neben der großen Kugel nutzen das die Lawinenglocken; die Winterbäckerei hat keine festen Zeiten und läuft ohne Ereignis.

**Die große Kugel** (`karte=kugel`, `src/alley.ts`, `src/ball.ts`): eine breite Gasse, zwei Schneemänner je Team, links und rechts gespiegelt. Eine Riesen-Schneekugel erscheint in der Mitte (bei 8 Minuten angekündigt nach 1:45, dann 85 s nach jeder Ankunft wieder, je 15 s Vorwarnung). Wer in ihrer Nähe steht, rollt sie; mehr Figuren rollen schneller, stehen beide Teams dort, liegt sie still. Sie wächst beim Rollen, schiebt zur Seite und macht nass, was im Weg steht. Am vordersten Schneemann der anderen angekommen, wirft sie ihn um; ohne Schneemänner macht sie 45 % der Teamfahne nass. Wer Fahnen zurückliegt, hat eine etwas leichtere Kugel. Zahlen: `TUNE.ball` in `tuning.ts`, Zeiten in `maps.ts`.

Bots stellen sich auf der eigenen Seite hinter die Kugel und warten in Unterzahl; leichte Bots lassen eine Figur auf dem Weg.

| Kugel, Bot-Runden | Anzahl | Brett / Blatt / gleich | Kugel kommt an (je Runde, von erschienenen) |
|---|---|---|---|
| 8 min, schwer | 300 | 139 / 142 / 19 | 1,4 von 2,2 |
| 8 min, mittel | 200 | 92 / 94 / 14 | 1,3 von 2,1 |
| 8 min, leicht | 200 | 97 / 89 / 14 | 1,0 von 1,8 |
| 5 min, schwer | 100 | 53 / 41 / 6 | 1,2 von 2,0 |
| 12 min, schwer | 100 | 47 / 49 / 4 | 2,0 von 2,7 |

**Seitenunterschied:** Solange die Bots auf der Gasse angekündigten Kreisen auswichen, gewann Blatt etwa 60 zu 40 (gepaart gemessen, jede Aufstellung einmal je Seite, auch ohne Kugel). Ohne dieses Ausweichen ist es ausgeglichen; die eigentliche Ursache ist offen. Auf der Gasse weichen Bots deshalb nur fliegenden Würfen aus. Der Marktplatz liegt im selben Versuch bei 198 / 202.

### Winterbäckerei und Lawinenglocken (26.12.2026, #2579)

Beide Karten haben die Wege, Schneemänner, Lager und Häuser des Marktplatzes (so bleibt keine Seite bevorzugt), aber einen eigenen Innenhof (`src/yards.ts`, `buildYard` in `arena.ts`). Sonst gelten dieselben Regeln; Zahlen stehen in `TUNE.bakery` und `TUNE.bells`.

**Winterbäckerei** (`karte=baeckerei`, `src/bakery.ts`): Nasse Helfer verlieren manchmal (Schlitten immer) eine Zutat, ein Waldlager zwei. Zutaten liegen 45 s, sind für alle auf der Karte zu sehen und werden im Vorbeilaufen aufgehoben (höchstens fünf je Figur, Zahl über der Figur, Stapel auf dem Rücken). Abgeliefert wird im Umkreis des eigenen Ofens; wer nass wird, verliert alles an Ort und Stelle. Mit 20 Zutaten läuft auf jedem Weg ein Riesen-Mutschelmann los (er beachtet nur Schneemänner und Fahne, ist aufzuhalten wie ein großer Helfer und zerbröselt nach 70 s); danach braucht dasselbe Team je 12 mehr. Bots sammeln, liefern ab drei Zutaten ab, halten den Riesen der anderen auf und begleiten den eigenen.

**Lawinenglocken** (`karte=glocken`, `src/bells.ts`): Zwei Glocken mitten auf den beiden Wegen. Bei 8 Minuten angekündigt nach 1:45 (12 s Vorwarnung), dann 80 s nach jeder Lawine wieder. Wer allein von seinem Team in der Nähe steht, übernimmt eine Glocke (3 s, zu mehreren schneller); sie bleibt bei dem Team, bis die anderen sie holen. Der Balken ist gemeinsam: beide Glocken 5 % je Sekunde, eine allein 2 %, je eine 1,2 % je Team. Ist er voll, rollt auf jedem Weg je Team eine Lawine, so groß wie sein Anteil (auch das andere Team bekommt also seine). Lawinen schieben, bremsen und machen nass und brechen am vordersten Schneemann der anderen (höchstens 40 % von ihm, an der Fahne 15 %). Bots teilen sich auf die Glocken auf und weichen Lawinen aus (nicht auf „leicht“).

| Bot-Runden | Anzahl | Brett / Blatt | Belohnungen je Runde (beide Teams zusammen) |
|---|---|---|---|
| Bäckerei, 8 min, schwer | 200 | 107 / 93 | 2,3 Riesen-Bäckereien |
| Bäckerei, 8 min, leicht | 150 | 72 / 78 | 1,9 |
| Bäckerei, 5 / 12 min, schwer | je 80 | 45 / 35, 51 / 29 | 1,9 / 3,5 |
| Glocken, 8 min, schwer | 200 | 97 / 103 | 2,8 Lawinen |
| Glocken, 8 min, mittel | 150 | 70 / 80 | 2,8 |
| Glocken, 5 / 12 min, schwer | je 80 | 42 / 38, 39 / 41 | 2,1 / 3,5 |

### Schneeriese (27.12.2026, #2706)

`karte=riese`, `src/snowgiant.ts`: Wege, Schneemänner und Häuser des Marktplatzes, eigener Innenhof (`buildGiantYard` in `src/yards.ts`). Zahlen stehen in `TUNE.snowGiant`, Zeiten in `maps.ts`.

- **Feuerschalen:** Als Ereignis flammen zwei Schalen oben und unten im Hof auf (bei 8 Minuten angekündigt nach 1:35, dann 85 s nach jedem Riesen wieder). Eine Figur allein im Umkreis zündet eine Schale für ihr Team (2,5 s). Eine verlassene Schale brennt weiter und erlischt erst nach einigen Sekunden.
- **Mantel:** Brennen beide für dasselbe Team, kann eine Figur ihn in der Mitte nehmen (1,5 s, niemand vom anderen Team daneben; mit Rückstand schneller). Allein schafft man beide Schalen und den Mantel nicht rechtzeitig.
- **Riese:** 40 s groß, für alle sichtbar, eigene Trockenheit (nach Rundenlänge, mit Rückstand mehr). Statt der Heldenfähigkeiten: **Riesenball** (rollt geradeaus, schiebt zur Seite) und **Riesenstampfer** (Kreis mit kurzer Vorwarnung, macht langsamer). Er lässt sich nicht festhalten, verschrecken oder wegschieben, Bremsen und Trocknen wirken nur zum Teil; an Schneemännern und Fahne wirken seine Würfe zu 40 %. Heimlaufen und Brunos Platztausch gehen mit ihm nicht.
- **Gegenwehr:** Wird er nass, fällt nur der Mantel: Die Figur bleibt an Ort und Stelle, wieder normal und mindestens zu 60 % trocken. Die anderen bekommen Kekse und Erfahrung. Nach der Zeit schmilzt er von selbst.
- **Bots:** teilen sich auf die Schalen auf, holen den Mantel, führen den Riesen (Ziel, Fähigkeiten), begleiten ihn und gehen gemeinsam gegen den anderen vor.

| Bot-Runden | Anzahl | Brett / Blatt | Riesen je Runde | vom anderen Team aufgehalten | ein Ziel erreicht |
|---|---|---|---|---|---|
| 8 min, schwer | 300 | 146 / 154 | 2,1 | 52 % | 91 % |
| 8 min, leicht | 300 | 140 / 160 | 1,7 | 22 % | 87 % |
| 5 min, schwer | 300 | 144 / 156 | 1,6 | 51 % | 93 % |
| 12 min, schwer | 300 | 143 / 156 | 2,8 | 45 % | 91 % |

„Ein Ziel erreicht“: Der Riese kam bis zu einem Schneemann oder zur Fahne der anderen. Er zählt viel: Das Team mit dem ersten Riesen gewinnt je nach Stufe in 73 bis 87 % der Runden. Ein Teil davon ist Auswahl (wer beide Schalen hält, liegt meist schon vorn); auch mit fast wirkungslosen Würfen auf Schneemänner waren es 70 %.

## Stand (22.12.2026)

Beide Spiele sind fertig spielbar unter `#/welt/farbenland` und `#/welt/schneeball-arena`, allein gegen Bots und online (bis drei Menschen je Team, privat oder als offene Runde), mit Maus und Tastatur, Finger (hoch und quer) und Controller.

**Ausgewogenheit (Bot-Runden):**

| Runde | Anzahl | Ergebnis |
|---|---|---|
| Farbenland, schwer gegen schwer, 12 min | 75 | Seite Brett 50 %, 13 % enden vorher mit 70 % der Fläche |
| Farbenland, mittel gegen mittel | 210 | Seite Brett 55 % |
| Farbenland, schwer gegen mittel | 60 | schwer gewinnt 59 |
| Schneeball-Arena, schwer, 8 min | 320 | linke Seite 48 %, Ende im Mittel nach 7:10, jede Figur 41 bis 58 % |
| Schneeball-Arena mit zwölf Figuren (25.12.2026), schwer, je drei zufällige | 1600 | linke Seite 49 %, Ende im Mittel nach 7:04, jede Figur 39 bis 60 % |
| Schneeball-Arena mit sechzehn Figuren (25.12.2026), schwer, Marktplatz | 800 bis 1600 | linke Seite 49 %, die vier neuen 47 bis 54 %, alle 37 bis 65 % |
| dasselbe auf „Die große Kugel“ | 800 | die vier neuen 45 bis 59 %; die alten streuen dort schon ohne die neuen von 32 bis 64 % |
| Schneeball-Arena mit 21 Figuren (25.12.2026), schwer, Marktplatz | 1200 | linke Seite 48 %, die fünf neuen 43 bis 56 %, alle 41 bis 61 % |
| dasselbe auf „Die große Kugel“ | 1200 | die fünf neuen 47 bis 55 %; ältere außerhalb 40 bis 60 %: Balduin 63 %, Bruno 60 %, Lotte 35 %, Poldi 32 % |
| Schneeball-Arena, schwer gegen leicht | 40 | schwer gewinnt alle |
| Schneeball-Arena mit 26 Figuren, nachgestellt (26.12.2026), schwer, beide Karten | je 1600 | linke Seite 48 % bzw. 50 %, alle Figuren 40 bis 60 % (Messstreuung etwa ±5 Punkte) |

**Siegesanteil je Figur vor und nach dem Nachstellen (26.12.2026, Bots schwer, 8 Minuten, je 1600 Runden mit zufälligen Teams):**

| Figur | Marktplatz vorher | nachher | Kugel vorher | nachher |
|---|---|---|---|---|
| Rosa Rössel | 52 % | 51 % | 37 % | 40 % |
| Bruno Turm | 40 % | 46 % | 48 % | 55 % |
| Dame Herzeline | 47 % | 45 % | 58 % | 56 % |
| Till Joker | 54 % | 59 % | 47 % | 43 % |
| Wanda Würfel | 56 % | 54 % | 58 % | 48 % |
| Erna Ente | 61 % | 59 % | 68 % | 58 % |
| Lotte | 44 % | 55 % | 32 % | 41 % |
| Kalle | 43 % | 42 % | 44 % | 42 % |
| Klara | 45 % | 45 % | 45 % | 46 % |
| Balduin | 60 % | 52 % | 65 % | 57 % |
| Nele | 50 % | 51 % | 46 % | 47 % |
| Poldi | 39 % | 47 % | 35 % | 49 % |
| Kunibert | 52 % | 53 % | 42 % | 41 % |
| Frieda | 53 % | 45 % | 60 % | 57 % |
| Meta | 48 % | 47 % | 58 % | 57 % |
| Dora | 41 % | 47 % | 49 % | 47 % |
| Molli | 46 % | 48 % | 32 % | 41 % |
| Benno | 50 % | 51 % | 49 % | 47 % |
| Minna | 54 % | 51 % | 59 % | 55 % |
| Mika | 53 % | 47 % | 60 % | 56 % |
| Konrad | 44 % | 43 % | 44 % | 43 % |
| Zenzi | 44 % | 49 % | 37 % | 41 % |
| Funkel | 48 % | 49 % | 56 % | 58 % |
| Gretel | 61 % | 55 % | 52 % | 57 % |
| Memo | 58 % | 50 % | 59 % | 58 % |
| Vera | 56 % | 58 % | 60 % | 60 % |

Zahlen zum Drehen: `packages/worlds/farbenland/src/data.ts` und `packages/worlds/schneeball-arena/src/tuning.ts`. Rechenzeit je Schritt unter 0,5 ms, Rahmen höchstens etwa 5 KB, Übergabestand höchstens 5,4 KB.

**Prüfen:** `corepack pnpm exec vitest run packages/strategie packages/worlds/farbenland packages/worlds/schneeball-arena`; `node scripts/strategie-probe.mjs` spielt beide online mit zwei Browsern (privat und offen) samt Wechsel der Raumleitung. Im Browser hängen `window.__farbenland` und `window.__arena` (Stand, Befehle, `demo(sekunden)` für Vorschaubilder).

**Bekannte Grenzen:** Die eigene Figur läuft in der Vorhersage nur grob um die große Kugel herum, und Würfe fliegen durch die Kugel hindurch. Nach einem Wechsel der Raumleitung fehlen Würfe in der Luft, Schneemauern und spätere Glieder einer Befehlskette. Die Bildrate auf echten Handys ist noch nicht gemessen. Eine VR-Ansicht, Portale in Mutschelbach und eigene Musik fehlen. Klänge kommen aus dem vorhandenen Katalog.
