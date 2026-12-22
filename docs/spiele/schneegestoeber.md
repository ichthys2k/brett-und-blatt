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

Sie sehen nur die Sicht ihres Squads (`SquadView`): gemeinsam an einem erreichbaren Ort landen, sammeln, rechtzeitig in die Zone gehen, Bälle formen, mit Vorhalt werfen, fangen oder ausweichen, auftauen, Mützen einlösen. Die Stufen unterscheiden sich in Reaktionszeit, Streuung, Wurfweite und Fang- bzw. Ausweichquote.

Auf Karten mit Höhen suchen sie ihren Weg auf einem 20-m-Raster (`src/nav.ts`, A* mit Laufzeit als Kosten): Steilhänge sind gesperrt, Wege günstiger. `welt3d/src/nav` passt dafür nicht, es rechnet mit ganzzahligen Höhenstufen und ohne Steigungskosten. Einen Gleitschirm nutzen sie, wenn er sie ihrem Ziel deutlich näher bringt.

## Darstellung und Leistung

`src/gelaende.ts` (rein) und `src/ui/Terrain.tsx`: Kacheln in einem Viererbaum, 800 m in der Ferne bis 50 m vor den Füßen, alle mit 20 × 20 Feldern (Gitterweite 40 bis 2,5 m). Die groben Kacheln stehen von Anfang an und sind zugleich das Übersichtsnetz für Flug und Ferne; geteilt wird erst, wenn alle vier Kinder fertig sind, darum entstehen keine Löcher. Anders als in Mutschelbach (feste 64-m-Kacheln) bleibt so die Zahl der Zeichenaufrufe klein. Farben nach Höhe, Steigung, Wald, Wegen und Orten; bis zu 1100 Tannen um die Kamera als ein Satz Kegel (nur Schmuck, keine Deckung). Sichtweiten in `SICHT`. Das Bild der Minikarte entsteht beim Start aus dem Höhenfeld.

Gemessen am 22.12.2026 mit `renderer.info` (`__schneegestoeber.leistung()`), 1280 × 720, Rechner ohne Grafikkarte; Richtwert der Quest: 100 Aufrufe, 150 000 Dreiecke.

| Lage | Zeichenaufrufe | Dreiecke |
|---|---|---|
| An Bord des Luftschiffs | 70–81 | 58 000–71 000 |
| Gleitflug mit anderen Figuren im Bild | 95 | 93 000 |
| Im Tal | 71 | 54 000 |
| Im Tal vor der Talmühle mit mehreren Figuren im Bild (höchster Wert, **über dem Richtwert**) | 116 | 57 000 |
| Ruine Hohenurach, Blick ins Tal | 85 | 76 000 |
| An der Kante (Rutschenfelsen) | 64 | 50 000 |
| Handy hochkant, Tal / Flug | 49 / 56 | 29 000 / 48 000 |

Bilder je Sekunde sind damit nicht gemessen; echte Handys und eine Brille stehen aus.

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

`node scripts/schneegestoeber-runden.mjs 30 mittel uracher-kessel` (16 Plätze, 90 Runden) und `… 4 mittel uracher-kessel 32` (ganze Karte, 12 Runden), 22.12.2026:

| Kennzahl | 16 Plätze, 2 × 2 km | 32 Plätze, 6 × 5 km |
|---|---|---|
| Dauer allein / zu zweit / zu viert (Mittel) | 13,8 / 14,6 / 13,9 min | 17,3 / 17,3 / 17,3 min |
| Kürzeste / längste Runde | 6,1 / 15,4 min | 17,2 / 17,3 min |
| Genau ein Sieger-Squad | 90 von 90 | 12 von 12 |
| Ausscheiden durch den Sturm | 17 % | 39 % |
| Rückkehren je Ausscheiden | 1,2 % | 1,1 % |
| Siegquote `hot` / `town` / `village` / frei | 12,0 / 10,2 / 10,7 / 9,9 % | 5,3 / 2,6 / 5,4 / 11,1 % |
| Figuren, die über 20 s auf der Stelle liefen | 48 von 1440 (zusammen 464 s) | 7 von 384 (37 s) |

Zum Vergleich: Auf der Graukarte liefen in 36 Runden 156 Figuren zusammen 4579 s auf der Stelle; dort gibt es keine Wegsuche.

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

- Eine von 90 Bot-Runden (Squads zu viert, nur vier Squads) endete schon nach 6,1 Minuten; Ziel sind 8 bis 18.
- Auf der ganzen Karte laufen alle Runden bis zum Ende des Sturms, und 39 % scheiden durch ihn aus: Die Wege sind zu Fuß sehr weit. Die Aufstellung bietet höchstens 16 Plätze, also immer den Ausschnitt.
- Rückkehren am Lagerfeuer sind selten, weil die Feuer weit auseinanderliegen.
- Wasserfall und Höhlen sind bisher nur Orte mit Namen; Ruine und Häuser sind schlichte Kästen.
- Bäume geben in den Regeln keine Deckung, sehen aber so aus.
- Mit vielen Figuren in einem Ort liegt die Zahl der Zeichenaufrufe über dem Richtwert (116 statt 100); Figuren und Schilder zusammenfassen oder früher ausblenden.
- Online mit der neuen Karte nur in Tests geprüft (Rahmengröße, Übergabe), nicht mit zwei Browsern.

## Offene Punkte nach S2

- Noch nicht mit mehreren Menschen an echten Geräten gespielt; die Online-Probe lief mit zwei Browsern auf einem Rechner (privat und offen, samt Übergabe).
- Gäste sagen nichts voraus: Ihre Figur folgt dem Rahmen der Raumleitung, ohne direkte Verbindung spürbar verzögert.
- Die Figuren haben keine Wurf- oder Auftau-Bewegung; Glöckchen und Sprungfeder keinen eigenen Klang.
- Allein gibt es nach dem Ausscheiden niemanden zum Mitfliegen; die Karte bietet „Neue Runde“ oder „Zur Aufstellung“.
- Am Handy hochkant zeigt die Leiste nur drei Plätze, der Rest liegt im Beutel.
- Keine VR-Ansicht; Leistung auf echten Handys nicht gemessen.
- Bots nutzen Sprungfeder, Wandbausatz, Ballonschleuder und Zeig-Zeichen nicht gezielt; auf der Graukarte ist Wegfindung einfaches Ausweichen.
