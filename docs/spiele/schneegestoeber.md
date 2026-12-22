# Schneegestöber (Arbeitstitel)

Gewaltfreies Battle Royale mit Schneebällen als eigenes Spiel in der 3D-Welt (#2204). Stand: **S0** (Regelkern als reine Logik) in `packages/worlds/schneegestoeber`; noch ohne Oberfläche, Route und Bibliothekseintrag.

## Ziel

Aus dem Luftschiff abspringen, Ausrüstung suchen, mit Schneebällen werfen, dem Sturm ausweichen, sich im Squad helfen. Zufall (Route, Zone, Funde, Ballon-Abwürfe) macht jede Runde anders. Allein, zu zweit oder zu viert, bis 32 Plätze, freie Plätze spielen Bots. Kein Bauen (nur der Schneewall-Bausatz).

## Jugendschutz-Linie

- Schneebälle statt Waffen; wer keine Wärme mehr hat, ist **eingeschneit** und kann aufgetaut werden. Kein Schaden, kein Blut, keine Verletzung.
- Fremde sehen nur Zeichen und feste Sätze, nie Freitext oder Sprache (`docs/jugendschutz.md`). Zeig-Zeichen im Regelkern sind vier feste Arten, gehen nur ans eigene Squad und sind ratenbegrenzt.
- Keine Abschussliste: Es wird nirgends festgehalten, wer wen getroffen hat. Das Ergebnis nennt den Platz je Squad und je Figur nur eigene Werte (Treffer, aufgetaut).
- In Oberflächentexten keine Wörter wie Waffe, Munition, Kampf, Angriff.
- „Würfe treffen Figuren“ und „Ausscheiden“ gelten nach Cornelius' Entscheidung vom 22.12.2026 für diesen Modus. Der Wurf-Baustein `welt3d/light/throwable.ts` (Ziele sind sonst Dinge) liefert hier nur die Flugbahn.
- Vor der Freischaltung mit Fremden geht jede Kommunikationsfunktion durch die Prüfliste in `docs/jugendschutz.md`.

## Karte

Eigene Insel **Kaltenau** mit eigenen Formen, Orten und Namen; kein fremdes Kartenbild dient als Vorlage. Bis dahin die frei erfundene Graukarte `GRAUKARTE_1KM` (1 × 1 km, acht Orte der Klassen `hot`, `town`, `village`, Kästen als Deckung, fünf Lagerfeuer).

## Regeln (Zahlen in `src/tuning.ts`)

| Bereich | Regel |
|---|---|
| Ablauf | Warten 5 s, Flug 30 s, Spiel, Ende. Feste Schritte zu 50 ms, Zufall nur über den Seed-Rng der Engine. |
| Absprung | Luftschiff auf zufälliger Geraden; Gleitweite höchstens 600 m und höchstens ein Viertel der Kantenlänge (1 km: 250 m), 25 m/s; am Ende springt jede Figur von selbst. |
| Sturm | Warten/Zuziehen in s: 120/90, 80/70, 70/60, 60/50, 45/45, 30/40; Durchmesser 0,6 / 0,35 / 0,175 / 0,075 / 0,025 / 0 der Kantenlänge; neuer Kreis zufällig im alten. Außerhalb geht eine Wärmestufe je 24 / 18 / 13 / 9 / 7 / 5 s verloren (Kleidung hilft nicht). Sturm ab Ende des Flugs, ganz zu nach 12 min 40 s. |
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

## Schnittstelle

`createRound(Optionen)`, `stepRound(Stand, Eingaben)`, `viewFor(Stand, Squad)`, `roundResult(Stand)`, `createBots(Stand)`, `botInputs(Stand, Bots)`, `playBotRound(Stand)`. Der Vertrag `StratGame` aus `packages/strategie` passt noch nicht (zwei feste Teams); die Anbindung ans Netz folgt in einer späteren Etappe.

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

## Etappen

S0–S2 sind nach Issue #2204 beschlossen; die Gliederung ab S3 ist ein Vorschlag, jede Etappe bekommt ein eigenes Issue.

| Etappe | Inhalt | Stand |
|---|---|---|
| S0 | Regelkern als reine Logik mit Bots, Tests und Bot-Runden | umgesetzt |
| S1 | Graukarte 1 × 1 km in 3D, Würfe treffen Figuren, Sturm sichtbar, HUD aus Bausteinen, bis 16 Plätze | offen |
| S2 | Luftschiff, Absprung, Gleitflug, Zeigen in 3D, Auswahlrad, Eule | offen |
| S3 | Ausrüstung mit Grafik und Klang (Sprung der Feder, Glöckchen-Köder) | Vorschlag |
| S4 | Online: Raumleitung rechnet, jedes Squad bekommt seine Sicht, Wiedereinstieg | Vorschlag |
| S5 | Squads in der Party, Auftauen und Rückkehr in 3D, Zuschauen nach dem Ausscheiden | Vorschlag |
| S6 | Insel Kaltenau: Gelände, Orte, Namen | Vorschlag |
| S7 | Touch, Controller und Leistung auf Handys | Vorschlag |
| S8 | Jugendschutz-Prüfung für Fremde, Namen und Zeichen | Vorschlag |
| S9 | Fahrzeuge (Schlitten) und größere Karte | Vorschlag |
| S10 | Feinschliff, Balance mit Spieltests, Freischaltung in der Bibliothek | Vorschlag |

## Offen aus S0

- `TODO S1`: Glöckchen-Köder ohne Wirkung; die Sprungfeder ist nur ein kurzer Schub.
- Bots nutzen Sprungfeder, Wandbausatz, Ballonschleuder gezielt und Zeig-Zeichen noch nicht.
- Ohne Menschen landen Bot-Squads nur an Orten; Wegfindung ist einfaches Ausweichen an Kästen.
