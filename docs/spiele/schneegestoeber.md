# Schneegestöber (Arbeitstitel)

Gewaltfreies Battle Royale mit Schneebällen als eigenes Spiel in der 3D-Welt (#2204). Stand: **S0 bis S2 und die erste Geländekarte „Uracher Kessel“ (S4/S5 in klein)** in `packages/worlds/schneegestoeber`: in 3D spielbar unter `#/welt/schneegestoeber`, allein mit Bots oder online mit bis zu 16 Plätzen. Als Experiment markiert (`meta.experiment`), also nicht unter den vorgestellten Welten.

## Ziel

Aus dem Luftschiff abspringen, Ausrüstung suchen, mit Schneebällen werfen, dem Sturm ausweichen, sich im Squad helfen. Zufall (Route, Zone, Funde, Ballon-Abwürfe) macht jede Runde anders. Allein, zu zweit oder zu viert, bis 32 Plätze, freie Plätze spielen Bots. Kein Bauen (nur der Schneewall-Bausatz).

## Jugendschutz-Linie

- Schneebälle statt Waffen; wer keine Wärme mehr hat, ist **eingeschneit** und kann aufgetaut werden. Kein Schaden, kein Blut, keine Verletzung.
- Fremde sehen nur Zeichen und feste Sätze, nie Freitext oder Sprache (`docs/jugendschutz.md`). Zeig-Zeichen im Regelkern sind vier feste Arten, gehen nur ans eigene Squad und sind ratenbegrenzt.
- Keine Abschussliste: Es wird nirgends festgehalten, wer wen getroffen hat. Das Ergebnis nennt den Platz je Squad und je Figur nur eigene Werte (Treffer, aufgetaut).
- In Oberflächentexten keine Wörter wie Waffe, Munition, Kampf, Angriff.
- „Würfe treffen Figuren“ und „Ausscheiden“ gelten nach Cornelius' Entscheidung vom 22.12.2026 für diesen Modus. Der Wurf-Baustein `welt3d/light/throwable.ts` (Ziele sind sonst Dinge) liefert hier nur die Flugbahn.
- Vor der Freischaltung mit Fremden geht jede Kommunikationsfunktion durch die Prüfliste in `docs/jugendschutz.md`.

## Karten

Eigenes Spiel mit eigenen Karten: Formen, Orte und Namen stammen aus keinem anderen Spiel. Die Aufstellung bietet zwei Karten, `src/karten/index.ts`:

- **Uracher Kessel** (Standard, `src/karten/urach.ts`): 6 × 5 km echte Landschaft rund um Bad Urach, siehe unten.
- **Graukarte** (`GRAUKARTE_1KM`): 1 × 1 km, flach, frei erfunden, acht Orte, fünf Lagerfeuer. Sie bleibt für Tests und kurze Runden.

### Uracher Kessel

| Thema | Stand |
|---|---|
| Lage | UTM32 Ost 526000–532000, Nord 5368500–5373500; Ursprung der Karte 529000 / 5371000, x nach Osten, z nach Süden |
| Datenquelle | **Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0** (DGM1, Stand 2017). Verändert: zugeschnitten, auf 10 m verkleinert, Höhen gestaucht. Der Hinweis steht auch in der Aufstellung und in `THIRD_PARTY.md` |
| Datei | `data/urach-10m.bin`, 600 × 500 Werte, Unterschiede gepackt mit gzip, 251 KB; erzeugt mit `node scripts/schneegestoeber-gelaende.mjs <5-m-Datei>`. Sie liegt nicht im Programmbündel: `src/ui/laden.ts` lädt sie beim Öffnen der Aufstellung, Tests und Skripte lesen sie von der Platte |
| Höhen | 409 bis 793 m über Meer, im Spiel auf **60 %** gestaucht (`HEIGHT_SCALE`): 0 bis 230 m. Abfrage bilinear (`src/relief.ts`). Der Spielstand enthält nur die Kennung des Höhenfelds |
| Orte | 18, frei gesetzt: 2 `hot` (Ruine Hohenurach, Sägewerk im Tal), 8 `town`, 8 `village`. Echte Namen nur für Bad Urach, Ruine Hohenurach, Uracher Wasserfall und Rutschenfelsen; alle übrigen sind neutral. Häuser sind Kästen und bilden nichts nach |
| Wege | 23 Linienzüge, aus dem Höhenfeld berechnet (`node scripts/schneegestoeber-wege.mjs`, Ergebnis `src/karten/urach-wege.ts`), keine fremden Wegedaten. Nach Änderungen an den Orten neu rechnen |
| Lagerfeuer | 13, nahe an den Wegen |
| Wald | Rund 36 700 Bäume an Hängen und Rändern der Hochfläche, Talboden und Orte frei, mindestens 7 m neben Wegen und 10 m neben Lagerfeuern (`woodAt`, `treesOf` in `src/map.ts`). Sie gehören zur Karte, nicht zum Spielstand: Jedes Gerät berechnet aus Kartenkennung und Höhenfeld dieselbe Liste (einmal je Karte, etwa 0,3 s). Stamm samt dichten Ästen ist ein Zylinder von 1 bis 1,4 m Radius und 6 bis 10 m Höhe |
| Ausschnitt | Bis 16 Plätze ein zufälliges Quadrat von 2 × 2 km mit mindestens vier Orten (`chooseArea`), darüber die ganze Karte. Route, Funde und Sturmkreise liegen im Ausschnitt, außerhalb stürmt es von Anfang an |

## Regeln (Zahlen in `src/tuning.ts`)

| Bereich | Regel |
|---|---|
| Ablauf | Warten 5 s, Flug 30 s, Spiel, Ende. Feste Schritte zu 50 ms, Zufall nur über den Seed-Rng der Engine. |
| Absprung | Luftschiff auf zufälliger Geraden; Gleitweite höchstens 600 m und höchstens ein Viertel der Kantenlänge (1 km: 250 m), 25 m/s; am Ende springt jede Figur von selbst. |
| Sturm | Warten/Zuziehen in s: 120/90, 80/70, 70/60, 60/50, 45/45, 30/40; Durchmesser 0,6 / 0,35 / 0,175 / 0,075 / 0,025 / 0 der Kantenlänge; neuer Kreis zufällig im alten. Außerhalb geht eine Wärmestufe je 24 / 18 / 13 / 9 / 7 / 5 s verloren (Kleidung hilft nicht). Sturm ab Ende des Flugs, ganz zu nach 12 min 40 s. |
| Gelände | Bergauf langsamer (`1 / (1 + 1,6 s + 6 s²)`), bergab bis 15 % schneller, auf Wegen 25 % schneller. Steiler als 42° (`MAX_SLOPE` 0,9) geht es nicht hinauf; wer dort steht, rutscht ab. Bälle zerplatzen am Hang, Geländerücken verdecken die Sicht. |
| Gleitflug | Endet auf Geländehöhe, auch früher, wenn ein Hang im Weg ist. Das Luftschiff fliegt 40 m über dem höchsten Punkt des Ausschnitts; je Meter über 80 m Bodenabstand reicht der Flug 1 m weiter (höchstens 1,6-fach). |
| Gleitschirm | Fund, nutzt sich nicht ab: Absprung nur, wenn 20 m voraus der Boden mindestens 7 m tiefer liegt; bis 300 m weit, 14 m/s, danach 25 s Pause. |
| Größere Karten | Sturmzeiten 1,15-fach bei 2 km, 1,3-fach darüber (`stormTimeFactor`). |
| Wärme | 3 Stufen; ein Treffer kostet eine. Kleidung (Schal, Mütze, Jacke) fängt 1–3 Treffer ab, je nach Seltenheit; getragen wird die beste. |
| Eingeschneit | Bei 0: langsam, kann nicht werfen. Auftauen durch ein Mitglied in 2 m, 5 s ohne Unterbrechung, dann Wärme 1. Nach 30 s ohne Hilfe ausgeschieden (im Sturm doppelt so schnell). Weitere Bälle gehen vorbei. Ist das ganze Squad eingeschneit, scheidet es sofort aus (allein also gleich). |
| Rückkehr | Nur in Sturmschritt 1–3 bleibt die Mütze liegen. Ein Mitglied hebt sie auf und hält 3 s am Lagerfeuer „Helfen“; Rückkehr im Gleitflug mit Wärme 2 und 3 Bällen. |
| Bäume | Deckung wie ein Kasten: Würfe bleiben hängen, die Sicht endet, niemand läuft hindurch; an einem Stamm gleitet man seitlich vorbei. |
| Bälle | Beutel höchstens 12, Start 3, Formen 1 s je Ball im Stehen. Flug als Bogen mit Flugzeit; Treffer als Kugel gegen Kapsel; Kästen geben Deckung; das eigene Squad wird nie getroffen. |
| Fangen | Fenster 0,35 s, Abklingzeit 1,5 s; nur Bälle von vorn (±72°) wandern in den Beutel. |
| Wurfgeräte | Hand (17 m/s, Pause 1 s), Schleuder (23, 1,1), Wurfarm (27, 0,95), Ballonschleuder (17, 2 s, 2 Bälle, 2 m Fläche). Je Seltenheitsstufe 6 % schneller. |
| Ballarten | Eisball 25 % schneller, Matschball bremst 3 s, Pulverball lässt 6 s eine Sichtschutzwolke (4 m) zurück. |
| Wärmen | Kakao +1 (3 s Ruhe), Suppe +2 (4,5 s), Wärmflasche +3 (6 s). |
| Weiteres | Regenschirm (hält nach vorn 2–5 Treffer ab, nicht gleichzeitig werfen), Schneeschuhe (+10 %), Sprungfeder (kurzer Schub), Schneewall-Bausatz (Deckung 3 m). |
| Funde | 4 Seltenheitsstufen; 30 / 22 / 12 je Ort (`hot` / `town` / `village`) und 45 lose je km²; bessere Stufen häufiger in `hot`. Leiste 6 Plätze, Aufheben in 2 m; Kleidung wird gleich angezogen. |
| Ballon | 1–2 Abwürfe je Runde zwischen Spielminute 2,5 und 7 im nächsten Kreis, 20 s Sinkzeit, vier Funde der Stufen 3–4. |
| Sieg | Letztes Squad mit einer warmen Figur. Gleichzeitiges Ausscheiden: Treffer und Hilfen, sonst Los. |
| Sicht | Eigenes Squad ganz; Fremde bis 250 m ohne Deckung oder Wolke dazwischen (nur Ort, Blick, Zustand, Schirm); Funde in 60 m; Sturm, Ballons und Route immer. Kein Zufallszustand, kein Startwert. |

## Bots

Sie sehen nur die Sicht ihres Squads (`SquadView`): an einem erreichbaren Ort landen (bei bis zu vier Squads jedes an einem anderen, notfalls auf freiem Feld an der Route), sammeln, rechtzeitig in die Zone gehen, Bälle formen, mit Vorhalt werfen, fangen oder ausweichen, auftauen, Mützen einlösen. Die Stufen unterscheiden sich in Reaktionszeit, Streuung, Wurfweite und Fang- bzw. Ausweichquote.

Auf Karten mit Höhen suchen sie ihren Weg auf einem 20-m-Raster (`src/nav.ts`, A* mit Laufzeit als Kosten): Steilhänge sind gesperrt, Wege günstiger. `welt3d/src/nav` passt dafür nicht, es rechnet mit ganzzahligen Höhenstufen und ohne Steigungskosten. Einen Gleitschirm nutzen sie, wenn er sie ihrem Ziel deutlich näher bringt. Bäume nutzen sie nicht gezielt; die Wegsuche kennt sie nicht, weil man an einem Stamm vorbeigleitet.

Damit sie nicht zwischen zwei Zielen hin und her laufen (so sahen die früher „festhängenden“ Figuren aus), gilt: Wer zum nächsten Kreis aufbricht, läuft bis auf 65 % seines Radius; Funde und Mützen, von denen es gleich zurück in die Zone ginge, bleiben liegen; zur Leitfigur schließen sie ab 25 m auf und bleiben bis 12 m dran; 1,5 m vor dem Ziel bleiben sie stehen.

## Darstellung und Leistung

`src/gelaende.ts` (rein) und `src/ui/Terrain.tsx`: Kacheln in einem Viererbaum, 800 m in der Ferne bis 50 m vor den Füßen, alle mit 20 × 20 Feldern (Gitterweite 40 bis 2,5 m). Die groben Kacheln stehen von Anfang an und sind zugleich das Übersichtsnetz für Flug und Ferne; geteilt wird, wenn eine Kachel näher ist als das 0,75-Fache ihrer Kantenlänge, und erst, wenn alle vier Kinder fertig sind; darum entstehen keine Löcher. Anders als in Mutschelbach (feste 64-m-Kacheln) bleibt so die Zahl der Zeichenaufrufe klein. Farben nach Höhe, Steigung, Wald, Wegen und Orten; die Bäume aus den Regeln bis 260 m um die Kamera (im Flug 320 m) als ein Satz Kegel, höchstens 1100. Die Tannen der flachen Graukarte bleiben reiner Schmuck. Sichtweiten in `SICHT`. Das Bild der Minikarte entsteht beim Start aus dem Höhenfeld.

Figuren kosten am meisten Zeichenaufrufe. Deshalb sind nur die fünf nächsten zur Kamera (die eigene immer) ausführliche Figuren (`FULL_RIGS`), alle übrigen vier Klötzchen aus gemeinsamen Netzen; Ringe, Schneemänner, Gleit- und Regenschirme, Treffer-Belag und der nächste Sturmkreis sind je ein Netz. Im Haut-Netz von `figur3d` kostet das Gesicht einen Zeichenaufruf statt sechs (gilt für alle Welten ohne Umriss).

Gemessen am 22.12.2026 mit `renderer.info` (`__schneegestoeber.leistung()`), Rechner ohne Grafikkarte; Richtwert der Quest: 100 Aufrufe, 150 000 Dreiecke. „16 Figuren“: alle vor die eigene gestellt, Sturm weit weg; „alles“ zusätzlich Funde, Mützen, Bälle, Wall, Wolke, Ballon, Zeichen, Glöckchen und Schneemänner.

| Lage (1280 × 720) | Aufrufe vorher | Aufrufe jetzt | Dreiecke jetzt |
|---|---|---|---|
| Talmühle, 16 Figuren | 188 | 73 | 45 000 |
| Bad Urach, 16 Figuren | 237 | 72 | 45 000 |
| Ruine Hohenurach, 16 Figuren | 235 | 75 | 54 000 |
| Dieselben drei mit „alles“ | – | 88–94 | 53 000–62 000 |
| An Bord des Luftschiffs | 70–81 | 71 | 72 000 |
| Gleitflug / kurz danach | 95 | 64 | 45 000 |
| Wald am Hang (Bäume als Deckung) | – | 67–69 | 53 000 |
| Handy hochkant (390 × 844), 16 Figuren | – | 55–60 (vor dem gröberen Gelände gemessen) | 25 000–37 000 |

Die Spalte „vorher“ stammt für die 16 Figuren vom Stand mit Bäumen, aber vor dem Bündeln; die Werte an Bord und im Gleitflug aus der ersten Messung der Karte (höchster Wert damals 116 an der Talmühle). Bilder je Sekunde sind nicht gemessen; echte Handys und eine Brille stehen aus.

## Schnittstelle

`createRound(Optionen)`, `stepRound(Stand, Eingaben)`, `viewFor(Stand, Squad)`, `roundResult(Stand)`, `createBots(Stand)`, `botInputs(Stand, Bots)`, `playBotRound(Stand)`, `RoundHost` (`src/net.ts`). Oberfläche in `src/ui/` (Einstieg `worldUi`), HUD als Daten in `src/hud.ts`.

## Netz

Eigene, schlanke Runde (`src/net.ts`, `src/ui/useRound.ts`) statt `useMatch`/`StratGame`: Die Strategie-Spiele setzen zwei feste Teams mit Teamwahl voraus, hier sind es bis zu 16 Squads ohne Teamwahl. Das Prinzip ist dasselbe.

- Nur die Raumleitung rechnet `stepRound` (20 Schritte je Sekunde). Gäste schicken gehaltene und einmalige Eingaben höchstens zehnmal je Sekunde; jede wird geprüft und wirkt nur auf die eigene Figur.
- Jedes Mitglied bekommt nur die Sicht seines Squads als gepackten Rahmen (unter 8000 Byte): direkt zehnmal je Sekunde, über den Raum-Server reihum sechs Rahmen je Sekunde für alle zusammen.
- Squads entstehen nach der Beitrittsreihenfolge; freie Plätze spielen Bots. Wer geht, wird von einem Bot übernommen; wer dazukommt, übernimmt eine Bot-Figur.
- Übergabe: Alle 5 s geht der Stand in Teilen an alle. Verlässt die Raumleitung den Raum, rechnet die nächste weiter (fliegende Bälle und Zeichen gehen verloren).

## Steuerung

| Handlung | Tastatur und Maus | Controller | Finger |
|---|---|---|---|
| Laufen, Umsehen | W A S D; rechte Taste ziehen oder Zeiger fangen, Q/E | linker, rechter Stick | Stick, Wischen |
| Werfen | Linksklick, F | RT | Werfen-Knopf |
| Fangen | R, Rechtsklick | X | Fangen-Knopf |
| Aufheben, Auftauen, Mütze einlösen | H | LT | Benutzen-Knopf, Knopf in der Meldung |
| Schneeball formen | T, Leistenplatz | Steuerkreuz hoch | Leistenplatz, Beutel |
| Zeigen | V, Leistenplatz | Steuerkreuz links | Beutel bzw. Karte antippen |
| Feste Sätze, Beutel, Karte | G, B, M | Steuerkreuz runter, Y, Select | Knöpfe |
| Absprung, Lenken | Leertaste, Lauftasten | A, linker Stick | Knopf in der Meldung oder Karte, Stick |

## Jugendschutz: Prüfliste

Siehe `docs/jugendschutz.md`, Abschnitt „Geprüft: Schneegestöber“.

## Prüfen

`corepack pnpm exec vitest run packages/worlds/schneegestoeber`. Im Browser: `window.__schneegestoeber.demo(Sekunden)` spult bei der Raumleitung vor (Bots spielen alle Figuren); `scripts/welten-bilder.mjs` nutzt das für das Vorschaubild.

## Kennzahlen der Bot-Runden

201 Runden mit 32 Figuren (je 67 allein, zu zweit, zu viert), Stufe mittel, Stand S0 (`node scripts/schneegestoeber-runden.mjs`, etwa 5 min):

| Kennzahl | Wert |
|---|---|
| Dauer allein / zu zweit / zu viert (Mittel) | 12,0 / 13,4 / 13,1 min |
| Kürzeste / längste Runde | 8,2 / 13,5 min |
| Genau ein Sieger-Squad | 201 von 201 |
| Ausscheiden durch den Sturm | 18 % |
| Rückkehren je Ausscheiden | 7 % |
| Siegquote je Squad nach Landeort (`hot` / `town` / `village`) | 5,8 / 5,9 / 4,9 % |

Damit keine Runde unter 8 Minuten endet, werfen die Bots absichtlich ungenau (Streuung 0,34 im Bogenmaß, erst ab 13 m bei „mittel“); mit genauen Bots waren Runden nach 6–8 Minuten vorbei. Die vorgegebenen Sturmzeiten bleiben. Viele Runden gehen jetzt bis zum Ende des Sturms; das ist mit Menschen neu zu messen. Im Test laufen nur 9 Runden (200 wären für die CI zu langsam).

### Uracher Kessel

`node scripts/schneegestoeber-runden.mjs 30 mittel uracher-kessel` (16 Plätze, 90 Runden) und `… 4 mittel uracher-kessel 32` (ganze Karte, 12 Runden), 22.12.2026 mit Bäumen:

| Kennzahl | 16 Plätze, 2 × 2 km | vorher | 32 Plätze, 6 × 5 km | vorher |
|---|---|---|---|---|
| Dauer allein / zu zweit / zu viert (Mittel) | 13,8 / 14,4 / 14,4 min | 13,8 / 14,6 / 13,9 | 17,3 / 17,3 / 17,3 min | 17,3 / 17,3 / 17,3 |
| Kürzeste / längste Runde | 10,3 / 15,4 min | 6,1 / 15,4 | 17,1 / 17,3 min | 17,2 / 17,3 |
| Genau ein Sieger-Squad | 90 von 90 | 90 von 90 | 12 von 12 | 12 von 12 |
| Ausscheiden durch den Sturm | 17 % | 17 % | 33 % | 39 % |
| Rückkehren je Ausscheiden | 0,5 % | 1,2 % | 0,8 % | 1,1 % |
| Siegquote `hot` / `town` / `village` / frei | 10,8 / 12,1 / 10,8 / 7,6 % | 12,0 / 10,2 / 10,7 / 9,9 | 5,3 / 8,0 / 4,5 / 2,4 % | 5,3 / 2,6 / 5,4 / 11,1 |
| Figuren, die über 20 s nicht vom Fleck kamen | 1 von 1440 (0,1 %), längstens 54 s | 48 (3,3 %) | 0 von 384 | 7 (1,8 %) |

Graukarte (201 Runden mit 32 Figuren) mit den neuen Bot-Regeln: 12,0 / 13,3 / 13,0 min, kürzeste 8,4, längste 13,5 min, 201 Sieger-Squads, niemand hängt fest, Rückkehren 8,3 %.

Die kurze Runde (6,1 min) entstand, weil die Route des Luftschiffs nur an ein oder zwei Orte reichte und alle vier Squads dort landeten.

## Etappen

S0–S2 sind nach Issue #2204 beschlossen; die Gliederung ab S3 ist ein Vorschlag, jede Etappe bekommt ein eigenes Issue.

| Etappe | Inhalt | Stand |
|---|---|---|
| S0 | Regelkern als reine Logik mit Bots, Tests und Bot-Runden | umgesetzt |
| S1 | Graukarte 1 × 1 km in 3D, Würfe treffen Figuren, Sturm sichtbar, HUD aus Bausteinen, bis 16 Plätze (auch online) | umgesetzt |
| S2 | Luftschiff, Absprung, Gleitflug, Zeigen in 3D, Auswahlrad, Eule, Glöckchen und Sprungfeder | umgesetzt |
| S3 | Ausrüstung mit Grafik und Klang (Sprung der Feder, Glöckchen-Köder) | Vorschlag |
| S4 | Online: Raumleitung rechnet, jedes Squad bekommt seine Sicht, Wiedereinstieg | Vorschlag |
| S5 | Squads in der Party, Auftauen und Rückkehr in 3D, Zuschauen nach dem Ausscheiden | Vorschlag |
| S6 | Geländekarte: „Uracher Kessel“ statt der Insel Kaltenau (Entscheidung 22.12.2026; im Auftrag „S4/S5 in klein“) | erste Fassung umgesetzt |
| S7 | Touch, Controller und Leistung auf Handys | Vorschlag |
| S8 | Jugendschutz-Prüfung für Fremde, Namen und Zeichen | Vorschlag |
| S9 | Fahrzeuge (Schlitten) und größere Karte | Vorschlag |
| S10 | Feinschliff, Balance mit Spieltests, Freischaltung in der Bibliothek | Vorschlag |

## Offene Punkte der Karte „Uracher Kessel“

- Auf der ganzen Karte laufen fast alle Runden bis zum Ende des Sturms, und ein Drittel scheidet durch ihn aus: Die Wege sind zu Fuß sehr weit. Die Aufstellung bietet höchstens 16 Plätze, also immer den Ausschnitt.
- Rückkehren am Lagerfeuer sind sehr selten, weil die Feuer weit auseinanderliegen.
- Wasserfall und Höhlen sind bisher nur Orte mit Namen; Ruine und Häuser sind schlichte Kästen.
- Figuren jenseits der fünf nächsten sind schlichte Klötzchen ohne Gehbewegung.
- Die Bäume kosten beim Öffnen einmal Rechenzeit (auf dem Messrechner 0,3 s); auf Handys nicht gemessen.
- Online mit der neuen Karte nur in Tests geprüft (Rahmengröße, Übergabe), nicht mit zwei Browsern.

## Offene Punkte nach S2

- Noch nicht mit mehreren Menschen an echten Geräten gespielt; die Online-Probe lief mit zwei Browsern auf einem Rechner (privat und offen, samt Übergabe).
- Gäste sagen nichts voraus: Ihre Figur folgt dem Rahmen der Raumleitung, ohne direkte Verbindung spürbar verzögert.
- Die Figuren haben keine Wurf- oder Auftau-Bewegung; Glöckchen und Sprungfeder keinen eigenen Klang.
- Allein gibt es nach dem Ausscheiden niemanden zum Mitfliegen; die Karte bietet „Neue Runde“ oder „Zur Aufstellung“.
- Am Handy hochkant zeigt die Leiste nur drei Plätze, der Rest liegt im Beutel.
- Keine VR-Ansicht; Leistung auf echten Handys nicht gemessen.
- Bots nutzen Sprungfeder, Wandbausatz, Ballonschleuder und Zeig-Zeichen nicht gezielt; auf der Graukarte ist Wegfindung einfaches Ausweichen.
