# Brezelbach: Weihnachtsbäckerei (Saison-Plan)

Auftrag von Cornelius (27.11.2026): Im Dezember bis Mitte Januar ist sechs Wochen lang **Weihnachtssaison**, die Backstube wird zur **Weihnachtsbäckerei**, und alles Weihnachtliche kommt hinein, **wie beim Original Cookie Clicker**. Dieser Plan ist das Ergebnis der Recherche; er ändert nichts am Spiel, bevor Cornelius ihn freigibt. Zum Spiel selbst: [`brezelbach.md`](brezelbach.md).

## 1. Was Cookie Clicker macht (Recherche)

Quellen: Wiki zu [Christmas Season](https://cookieclicker.wiki.gg/wiki/Christmas_Season), [Santa](https://cookieclicker.wiki.gg/wiki/Santa), [Seasons](https://cookieclicker.wiki.gg/wiki/Seasons) und [Seasonal upgrade guide](https://cookieclicker.wiki.gg/wiki/Seasonal_upgrade_guide). Die Wikis widersprechen sich bei einzelnen Zahlen; hier zählt das Prinzip, nicht der Wert.

- **Jahreszeiten-Events nach Kalender:** Es gibt mehrere (Valentinstag, Halloween, Ostern, „Business Day“, Weihnachten). Sie starten und enden **automatisch nach dem Datum** (nach UTC), außer ein Spieler schaltet sie über den „Season Switcher“ von Hand um.
- **Weihnachten bringt zwei Dinge:** **Rentiere**, die hin und wieder über den Bildschirm hüpfen (Anklicken gibt Plätzchen und lässt manchmal ein Weihnachtsgebäck als Aufwertung fallen), und den **Weihnachtsmann** (ein Zusatzfenster, in dem er in vielen Stufen wächst; die Stufen kosten Plätzchen, jede gibt einen kleinen Bonus, die Endstufe einen großen).
- **Sammeln:** Sieben Weihnachtsgebäck-Aufwertungen (Baum, Schneemann, Stechpalme …) und Erfolge (Rentiere angeklickt, Weihnachtsmann in Endform). Wer in der Zeit nicht spielt, bekommt es im nächsten Jahr wieder; ein Teil geht beim Neuanfang verloren und kommt mit der Saison zurück.
- **Optik:** Schnee, festliche Hintergründe, Weihnachtsmusik und -texte, solange die Saison läuft.

## 2. Was zu Brezelbach passt (und was nicht)

| Cookie Clicker | Brezelbach |
|---|---|
| Rentiere hüpfen über den Bildschirm | **Rentierpost**: ab und zu fliegt ein Rentier mit einem Brezelsack über Seite und Partie; Antippen bringt Festbrezeln. Kein Zeitdruck: es kommt wieder. |
| Weihnachtsmann wächst in 15 Stufen | **Nikolaus von Brezelbach** mit 8 Stufen, gekauft mit Brezeln, jede Stufe gibt dauerhaft ein wenig mehr Ertrag. |
| 7 Weihnachtsgebäck-Aufwertungen | **8 Sorten Weihnachtsgebäck** der Weihnachtsbäckerei (Lebkuchen, Spekulatius, Zimtstern, Vanillekipferl, Stollen, Printe, Bratapfel-Brezel, Lebkuchenherz), als Sammlung und Album-Kapitel; **verlieren kann man nichts**. |
| Erfolge | Stempel „Weihnachtsbäcker 2026“ (je Jahr). |
| Wiederkehr im nächsten Jahr | Die Sammlung bleibt; die Saison kommt jedes Jahr wieder. |
| Wrinkler, Zuckerklumpen, Glücksspiel | **nicht übernommen** (Kinderregeln: kein Druck, keine Verluste, kein Glücksspiel). |

Dazu aus dem deutschen Brauch: **Adventskalender** (24 Türchen), **Nikolaustag** am 6. Dezember und die **Neujahrsbrezel** zu Silvester (die Brezel ist ein Glücksbringer, das passt wie nichts anderes).

## 3. Zeitraum

**Entscheidung von Cornelius (27.11.2026): vom 1. Advent bis Dreikönig (6. Januar).** Der 1. Advent ist der vierte Sonntag vor dem 25. Dezember und wandert zwischen 27. November und 3. Dezember (2026: Sonntag, 29. November); die Saison dauert damit je nach Jahr 35 bis 41 Tage, also etwa fünf bis sechs Wochen. Datum nach der Uhr des Geräts (Ortszeit, kein Server). Eine reine Funktion `eventFor(date)` liefert `'weihnacht'` oder `null`; sie ist als Rahmen für **weitere Events** (Ostern, Erntedank/Oktoberfest, Fasching) angelegt, gebaut wird nur Weihnachten. Zum Ausprobieren: Adresszusatz `?saison=weihnacht` (nur zum Testen, nicht gespeichert).

Wichtige Tage innerhalb der Saison: 1. Advent (Start), 1. Dezember (Türchen 1), 6. Dezember (Nikolaus: Sonderbrezeln), 24. Dezember (letztes Türchen, Bescherung), 31. Dezember und 1. Januar (Neujahrsbrezel, Brezelfest), 6. Januar (Dreikönig, Dreikönigsbrot als Gebäck, letzter Tag der Saison).

## 4. Die Bestandteile

### 4.1 Optik: die Backstube wird zur Weihnachtsbäckerei
- **Backstube** (Kulisse der Seite): Weihnachtsfassung mit Tannenzweigen, Lichterketten, Lebkuchenhaus und Teig zum Ausstechen (1 Bild).
- **Dorfbild:** winterliche Landschaft mit Lichtern und Schnee; für die Gebäude **eine Schneehaube und eine Lichterkette als Ebenen** über den vorhandenen 14 Gebäudebildern (2 kleine Bilder), statt 14 neue Gebäude zu malen. Die Stadtränder (Stadtrecht) bekommen Schnee durch eine Überblendung.
- **Schneefall** über der Szene (ruhig, bei „weniger Bewegung“ aus), **Brezel mit Zipfelmütze** in Kopfzeile und Partie (1 Bild), festliche Farben der Seite (nur Akzente).
- Alle Kosten: mit Gemini **nur Flash und eine Variante je Motiv**, Auswahl durch Cornelius.

### 4.2 Spiel
- **Nikolaus von Brezelbach:** ein Abschnitt auf der Seite mit einer Figur, die in 8 Stufen wächst (Mütze, Mantel, Sack, Schlitten, Rentiere …). Die Stufen kosten Brezeln (wachsender Preis, im Verhältnis zum Ertrag), jede gibt **dauerhaft** +2 % Ertrag auf alle Gebäude, die Endstufe +10 % (in der Saison zählt ein weiteres Mal +10 %). Auf jeder Stufe ein kurzer Satz des Nikolaus.
- **Rentierpost:** ein Rentier erscheint in der Saison nach einigen Minuten Spielzeit und hüpft über die Seite und, kleiner und ruhiger, über die Kopfzeile (auch in der Partie); Antippen gibt 10 Minuten Produktion (mindestens 5 Brezeln je Minute), gezählt auf die Tagesration; nach dem Antippen oder einem Tag ist es weg, ein neues kommt später. Mit Wahrscheinlichkeit lässt es ein Weihnachtsgebäck fallen.
- **Weihnachtsgebäck (8 Sorten):** jede Sorte als Aufwertung für Brezeln (Preis nach Ertrag), +1 % Ertrag; Sammlung bleibt, auch nach der Saison; als Kapitel „Weihnachtsbäckerei“ im Sammelalbum des Passes (Bilder der Gebäcke).
- **Adventskalender:** 24 Türchen vom 1. bis 24. Dezember, je Tag eines: kleine Festbrezeln oder ein Gebäck; **verpasste Türchen lassen sich bis zum Saisonende nachholen** (kein Druck, keine Serie).
- **Nikolaustag und Neujahrsbrezel:** am 6. Dezember und zu Silvester ein Fest wie das Brezelfest des Stadtrechts (alle Zünfte feiern einen Zunfttag) mit Text des Ausrufers.
- **Stempel:** „Weihnachtsbäcker <Jahr>“ für Nikolaus Endstufe, alle Gebäcke, alle 24 Türchen, 10 Rentiere; im Pass bei den Stempeln.
- **Der Ausrufer** bekommt in der Saison eigene Weihnachtsaufträge (Texte als Daten), die Bewohner bekommen Wintersprüche.

### 4.3 Töne
Klänge zuerst aus dem Katalog (Glocken: `ansage-glocke`, Münze, Heroldsruf). **Weihnachtsmusik: ja, eigene Stücke, die Cornelius aussucht** (Entscheidung 27.11.2026): Sie liegen im Klang-Repo (`musik/`) und in einer eigenen Playlist „Weihnachtsbäckerei“, die **nur in der Saison und nur auf der Seite von Brezelbach** läuft (sonst bleibt es dabei, dass Brezelbach standardmäßig keinen Soundtrack spielt) und über die gewohnten Lautstärke-Einstellungen abschaltbar ist. Bis Cornelius Stücke ausgewählt hat, bleibt sie leer.

## 5. Technik

- **Saison-Rahmen** in `packages/brezelbach/src/seasons.ts`: `eventFor(date)`, `adventStart(year)`, `eventDay(date)` (Tag der Saison), `doorFor(date)` (Türchen 1–24); rein und getestet; Überschreibung für Tests über die Adresse (`?saison=`), nie gespeichert.
- **Daten je Kassenbuch** (nur wachsend, wie überall in Brezelbach): `xmas?: Record<Jahr, { santa: number /*Stufe, Maximum*/; treats: string[] /*Vereinigung*/; doors: string[] /*Tage, Vereinigung*/; reindeer: number /*Maximum*/ }>`; nur die letzten Jahre; Abgleich wie `kept`/`herald`. Die Sammlung (`treats`) ist **jahresübergreifend** (nicht je Jahr), Stufe und Rentiere je Jahr.
- **Ertrag:** `buildingRate` bekommt zwei Faktoren (Nikolaus, Gebäck) in der gleichen Weise wie Verbesserungen; Zunfttage und Stadtrecht bleiben unberührt; Amortisationstest wie bei den Verbesserungen (nicht schneller als das 5-Fache der Gebäude).
- **Oberfläche:** Themenwahl der Seite über `data-season` (Kulisse, Dorfbild, Schnee, Kopfzeilen-Brezel), `Rentierpost` als eigene Komponente (nutzt die Technik von `LiveStock`: wenig Zeichnen, `requestAnimationFrame`), Nikolaus-Abschnitt und Türchen als `Kns…`-Bausteine; alle Menütexte deutsch; nichts davon stört in der Partie (das Rentier ist klein, in der Leiste, nie über dem Spielfeld).
- **Klassen:** Der Schalter der Leitung für Brezelbach (#856) gilt auch für die Saison; dazu eine eigene Einstellung **„Jahreszeiten-Events“** (Standard an) im Pass und bei der Leitung, damit niemand Weihnachten sehen muss; die Texte bleiben kulturell gehalten (Nikolaus, Lebkuchen, Winter), ohne religiöse Aussagen.
- **Prüfung:** Tests der Funktionen mit festen Daten (1.12., 24.12., 11.1., 12.1.), der Datenhaltung und des Abgleichs; Browser im Saisonmodus und außerhalb (ohne Saison muss alles wie bisher aussehen); Konsolen-Gesamtprobe und Partie-Probe vor jedem Merge (Ziele ab 44 px).

## 6. Bilder und Umfang

| Bild | Anzahl |
|---|---|
| Backstube Weihnacht, Dorflandschaft Weihnacht | 2 |
| Schneehaube, Lichterkette (Ebenen für die Gebäude) | 2 |
| Weihnachtsgebäck (8 Sorten, freigestellt) | 8 |
| Nikolaus (8 Stufen, ein Satz Teilbilder oder 4 Stufenbilder) | 4–8 |
| Rentier mit Sack, Brezel mit Zipfelmütze | 2 |
| **Summe** | **18–22** (jeweils eine Variante mit Flash) |

**Entscheidung (Cornelius, 27.11.2026): Schneehaube und Lichterkette als Ebenen** über den vorhandenen Gebäudebildern, keine 14 neuen Fassungen.

## 7. Phasen (je ein Issue, jeweils eigener PR)

1. **W1 Saison-Rahmen:** Kalender, Test-Überschreibung, Einstellung „Jahreszeiten-Events“ (Pass und Klasse), `data-season`, Schnee.
2. **W2 Weihnachtsoptik:** Bilder (Backstube, Dorf, Ebenen, Zipfelmütze), Auswahl durch Cornelius.
3. **W3 Adventskalender, Nikolaustag, Neujahrsbrezel:** klein, trägt die Saison sofort.
4. **W4 Weihnachtsgebäck und Album:** 8 Sorten, Sammlung, Ertrag, Album-Kapitel, Stempel.
5. **W5 Nikolaus von Brezelbach:** Stufen, Figur, Texte.
6. **W6 Rentierpost:** Rentier, Belohnung, Gebäck-Fund, auch in der Partie.
7. **W7 Ausrufer und Töne:** Weihnachtsaufträge, Wintersprüche, Klänge aus dem Katalog.

**Zeit und Entscheidung (Cornelius, 27.11.2026): alles bis zum Saisonstart** (W1 bis W7). Der 1. Advent 2026 ist der 29. November, also in zwei Tagen; die Phasen laufen deshalb in Reihenfolge von W1 an, jede Phase wird einzeln geprüft und veröffentlicht. Ist eine Phase zum Start noch nicht fertig, kommt sie **während der Saison** nach.

## 8. Risiken

- **Zu viel auf einmal:** ein Adventskalender plus Rentiere plus Nikolaus sind drei Sammelsysteme; Gegenmittel: Reihenfolge nach Abschnitt 7, jedes Teil allein sinnvoll.
- **Druck:** Türchen, Rentier und Stufen dürfen nicht „verfallen“ lassen; nichts geht verloren, alles lässt sich nachholen oder kommt wieder.
- **Gleichgewicht:** Nikolaus und Gebäck erhöhen den Ertrag dauerhaft, zusammen höchstens etwa +40 %; die Stadtrecht-Schwellen bleiben darüber ansprechbar (nach dem Probelauf nachstellen).
- **Datum:** Gerätedatum und Zeitzone; falsche Geräteuhren verschieben die Saison nur für dieses Gerät, ohne Schaden.
- **Ablenkung im Unterricht:** abgedeckt durch den Klassen-Schalter und die Einstellung „Jahreszeiten-Events“.
