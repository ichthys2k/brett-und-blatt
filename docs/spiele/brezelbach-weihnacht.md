# Brezelbach: Weihnachtsbäckerei (Saison-Plan)

Auftrag von Cornelius (27.11.2026): Im Dezember bis Mitte Januar ist sechs Wochen lang **Weihnachtssaison**, die Backstube wird zur **Weihnachtsbäckerei**, und alles Weihnachtliche kommt hinein, **wie beim Original Cookie Clicker**. Dieser Plan ist das Ergebnis der Recherche; er ändert nichts am Spiel, bevor Cornelius ihn freigibt. Zum Spiel selbst: [`brezelbach.md`](brezelbach.md).

## Stand der Umsetzung (27.11.2026)

Gebaut und, bis auf W8 und W9, veröffentlicht sind **W1 bis W9** (Einträge in [`docs/CHRONIK.md`](../CHRONIK.md)). Offen ist **W10 (Musik)**, bis Cornelius Stücke aus den [Suno-Aufträgen](brezelbach-weihnacht-musik.md) ausgewählt und im Klang-Repo unter `musik/` abgelegt hat.

| Phase | Inhalt | Issue | Stand |
|---|---|---|---|
| W1 | Saison-Rahmen (1. Advent bis Dreikönig), Schalter Pass und Klasse | #886 | live |
| W2 | Weihnachtsoptik (Kulisse, Dorf, Schneehaube und Lichterkette als Ebenen, Brezel mit Mütze) | #887 | live |
| W3 | Adventskalender, Nikolaustag, Neujahrsbrezel | #888 | live |
| W4 | Weihnachtsgebäck (8 Sorten, +1 % je Sorte), Album, Stempel | #889 | live |
| W5 | Nikolaus von Brezelbach (8 Stufen, zusammen +24 %) | #890 | live |
| W6 | Stern von Bethlehem (fliegt über die Kopfzeile, auch in der Partie), Krippenfiguren-Fund | #891 | live |
| W7 | Weihnachtsaufträge des Ausrufers, Wintersprüche, Klänge | #892 | live |
| W8 | Weihnachtsgeschichte im Dorf: Etappen, 13 Krippenfiguren (+1 % je Figur), Schalter „nur Weihnachtsgeschichte“ | #893 | gemergt, CI läuft |
| W9 | Schneezauber über die ganze Seite, Schneehaube, Schalter „Schnee“ | #894 | gemergt, CI läuft |
| W10 | Weihnachtsmusik: Playlist „Weihnachtsbäckerei“, nur Saison und Brezelbach-Seite | #895 | Anbindung fertig (leere Playlist spielt nichts), wartet auf die Stücke im Klang-Repo |

**Vor dem 1. Advent testen**
- `?saison=weihnacht` an der Adresse schaltet nur die Optik der Saison ein (Weihnachtsbäckerei, Schnee, Stern, Aufträge, Sprüche); `?saison=aus` hebt es auf. Das Datum bleibt echt, darum fehlen Adventskalender, Feste, Gebäck, Nikolaus und Weihnachtsgeschichte.
- `?datum=JJJJ-MM-TT` (z. B. `https://spiele.lipponer.de/?datum=2026-12-24#/brezelbach`) lässt die Uhr des Browser-Tabs an diesem Tag weiterlaufen (Uhrzeit echt), damit läuft die ganze Saison nach dem Kalender: Etappen der Geschichte, Türchen, Feste, Schneehöhe, Gebäck und Nikolaus lassen sich kaufen. Unten links steht „Testdatum …“; `?datum=aus` hebt es auf. Wichtige Tage: 29.11.2026 (1. Advent), 6.12. (Nikolaus), 24.12. (Heiligabend), 31.12. (Neujahrsbrezel), 6.1.2027 (Dreikönig).
- **Im privaten Fenster testen und nicht online spielen:** Der Stand im Browser wird mit dem Testdatum geschrieben (geöffnete Türchen, Käufe), und der Server kennt die echte Zeit. Code in `apps/web/src/lib/testDate.ts`.

**Abweichungen vom Plan unten**
- **Rentierpost** nicht gebaut: Der Stern von Bethlehem ersetzt sie als fliegendes Ereignis (Auftrag von Cornelius); das Rentier als weltliche Zugabe bleibt eine Möglichkeit.
- **Nikolaus:** Der Saisonanteil der Endstufe („in der Saison ein weiteres Mal +10 %“) fehlt; die Endstufe gibt immer 10 %, weil eine zeitabhängige Rechnung `production`, `tick` und die Live-Anzeige zugleich verändert hätte. Der Nikolaus ist ein alter Bär im Gewand des heiligen Nikolaus.
- **Stempel „Weihnachtsbäcker <Jahr>“:** als einmalige Stempel umgesetzt (Plätzchenfreund, Weihnachtsbäcker, Alle Türchen, Festtagsbäcker), weil die Stempelliste statisch ist.
- **Adventskalender:** je Türchen nur Festbrezeln (kein Gebäck als Türchen-Inhalt).
- **Weihnachtsgeschichte:** erscheint als Szenenbild im Abschnitt der Seite; der **Stall als Bauwerk im sichtbaren Dorf** ist seit 28.11.2026 gebaut (leer im Advent, mit Krippe ab Heiligabend, Maria und Josef auf dem Weg, später die Könige; `VillageScene.tsx`).
- **Schneezauber:** der Funkenschweif des Sterns fehlt; die Eisblumen sind weiche Eisschimmer in den Ecken.
- **Gesamtbonus** der dauerhaften Erträge: Gebäck 8 % + Nikolaus 24 % + Krippe 13 % = höchstens 45 % (der Plan sah etwa 40 % für Nikolaus und Gebäck vor); nach einem Probelauf gegebenenfalls die Stadtrecht-Schwellen nachstellen.
- **Bilder:** 8 Gebäck, 8 Nikolaus, 1 Stern, 18 Krippe (5 Szenen, 13 Figuren) und 5 Optik-Bilder; einzelne Motive wurden einmal neu erzeugt (offen gelegt in `docs/CHRONIK.md` und `THIRD_PARTY.md`).

**Noch offen:** W10 (Musik), ein Probelauf der Erträge mit echten Pässen, Prüfung der Bilder und Texte durch Cornelius, die Zeitpunkte der Saison 2027 (der 1. Advent wird für jedes Jahr berechnet).

## 1. Was Cookie Clicker macht (Recherche)

Quellen: Wiki zu [Christmas Season](https://cookieclicker.wiki.gg/wiki/Christmas_Season), [Santa](https://cookieclicker.wiki.gg/wiki/Santa), [Seasons](https://cookieclicker.wiki.gg/wiki/Seasons) und [Seasonal upgrade guide](https://cookieclicker.wiki.gg/wiki/Seasonal_upgrade_guide). Die Wikis widersprechen sich bei einzelnen Zahlen; hier zählt das Prinzip, nicht der Wert.

- **Jahreszeiten-Events nach Kalender:** Es gibt mehrere (Valentinstag, Halloween, Ostern, „Business Day“, Weihnachten). Sie starten und enden **automatisch nach dem Datum** (nach UTC), außer ein Spieler schaltet sie über den „Season Switcher“ von Hand um.
- **Weihnachten bringt zwei Dinge:** **Rentiere**, die hin und wieder über den Bildschirm hüpfen (Anklicken gibt Plätzchen und lässt manchmal ein Weihnachtsgebäck als Aufwertung fallen), und den **Weihnachtsmann** (ein Zusatzfenster, in dem er in vielen Stufen wächst; die Stufen kosten Plätzchen, jede gibt einen kleinen Bonus, die Endstufe einen großen).
- **Sammeln:** Sieben Weihnachtsgebäck-Aufwertungen (Baum, Schneemann, Stechpalme …) und Erfolge (Rentiere angeklickt, Weihnachtsmann in Endform). Wer in der Zeit nicht spielt, bekommt es im nächsten Jahr wieder; ein Teil geht beim Neuanfang verloren und kommt mit der Saison zurück.
- **Optik:** Schnee, festliche Hintergründe, Weihnachtsmusik und -texte, solange die Saison läuft.

## 2. Was zu Brezelbach passt (und was nicht)

| Cookie Clicker | Brezelbach |
|---|---|
| Rentiere hüpfen über den Bildschirm | **Stern von Bethlehem** (siehe 4.4): ab und zu zieht ein Stern über Seite, Kopfzeile und Partie; Antippen bringt Festbrezeln. Kein Zeitdruck: er kommt wieder. (Rentier als weltliche Zugabe möglich.) |
| Weihnachtsmann wächst in 15 Stufen | **Nikolaus von Brezelbach** mit 8 Stufen, gekauft mit Brezeln, jede Stufe gibt dauerhaft ein wenig mehr Ertrag. |
| 7 Weihnachtsgebäck-Aufwertungen | **Krippenfiguren** (12–14 Teile, die Sammlung füllt die Krippe) und **8 Sorten Weihnachtsgebäck** der Weihnachtsbäckerei (Lebkuchen, Spekulatius, Zimtstern, Vanillekipferl, Stollen, Printe, Bratapfel-Brezel, Lebkuchenherz), als Sammlung und Album-Kapitel; **verlieren kann man nichts**. |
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
- **Stern von Bethlehem (statt Rentierpost, siehe 4.4):** ein Stern erscheint in der Saison nach einigen Minuten Spielzeit und hüpft über die Seite und, kleiner und ruhiger, über die Kopfzeile (auch in der Partie); Antippen gibt 10 Minuten Produktion (mindestens 5 Brezeln je Minute), gezählt auf die Tagesration; nach dem Antippen oder einem Tag ist es weg, ein neues kommt später. Mit Wahrscheinlichkeit lässt es ein Weihnachtsgebäck fallen.
- **Weihnachtsgebäck (8 Sorten):** jede Sorte als Aufwertung für Brezeln (Preis nach Ertrag), +1 % Ertrag; Sammlung bleibt, auch nach der Saison; als Kapitel „Weihnachtsbäckerei“ im Sammelalbum des Passes (Bilder der Gebäcke).
- **Adventskalender:** 24 Türchen vom 1. bis 24. Dezember, je Tag eines: kleine Festbrezeln oder ein Gebäck; **verpasste Türchen lassen sich bis zum Saisonende nachholen** (kein Druck, keine Serie).
- **Nikolaustag und Neujahrsbrezel:** am 6. Dezember und zu Silvester ein Fest wie das Brezelfest des Stadtrechts (alle Zünfte feiern einen Zunfttag) mit Text des Ausrufers.
- **Stempel:** „Weihnachtsbäcker <Jahr>“ für Nikolaus Endstufe, alle Gebäcke, alle 24 Türchen, 10 Rentiere; im Pass bei den Stempeln.
- **Der Ausrufer** bekommt in der Saison eigene Weihnachtsaufträge (Texte als Daten), die Bewohner bekommen Wintersprüche.

### 4.3 Töne
Klänge zuerst aus dem Katalog (Glocken: `ansage-glocke`, Münze, Heroldsruf). **Weihnachtsmusik: ja, eigene Stücke, die Cornelius aussucht** (Entscheidung 27.11.2026): Sie liegen im Klang-Repo (`musik/`) und in einer eigenen Playlist „Weihnachtsbäckerei“, die **nur in der Saison und nur auf der Seite von Brezelbach** läuft (sonst bleibt es dabei, dass Brezelbach standardmäßig keinen Soundtrack spielt) und über die gewohnten Lautstärke-Einstellungen abschaltbar ist. Bis Cornelius Stücke ausgewählt hat, bleibt sie leer.

### 4.4 Die Weihnachtsgeschichte im Dorf (Erweiterung vom 27.11.2026)

Auf Wunsch von Cornelius hat die Saison **dezidiert christliche Bezüge**: Die Weihnachtsgeschichte (Lukas 2, Matthäus 2) wird im Dorf Schritt für Schritt erzählt, rein nach dem Kalender, und alle Figuren kommen vor.

- **Der Stall mit der Krippe** steht als eigener Bildteil im Dorf (am Dorfrand, im Vordergrund der Landschaft) und füllt sich im Lauf der Saison, ohne dass man etwas tun muss:
  - **1. Advent:** Der Stall steht leer, der Stern über ihm ist noch dunkel; **Maria und Josef** sind auf der Herbergssuche und wandern von Tag zu Tag näher an den Stall heran (Etappen auf der Straße).
  - **Adventssonntage:** je eine Kerze mehr am Adventskranz im Dorf (vier Kerzen).
  - **24. Dezember (Heiligabend):** Maria und Josef sind im Stall, **das Jesuskind liegt in der Krippe**, Ochs und Esel stehen dabei; die **Engel** erscheinen am Himmel, die **Hirten** mit ihren Schafen kommen auf das Feld („Fürchtet euch nicht“).
  - **25. und 26. Dezember:** Weihnachtsfest; der Stern steht hell über dem Stall.
  - **27. Dezember bis 6. Januar:** Die **Heiligen Drei Könige** (Caspar, Melchior, Balthasar) ziehen mit dem Stern von weit her heran, jeden Tag ein Stück weiter, und kommen **am 6. Januar (Dreikönig)** an der Krippe an (Gold, Weihrauch, Myrrhe); Feier mit Sternsingern.
- Die **Gebäude des Dorfs** und die Backstube tragen den Schmuck der Zeit (Schneehaube, Lichterkette, Tannengrün, Sterne an den Fenstern); der **Stall** ist ein besonderer, nicht kaufbarer Bau, den es nur in der Saison gibt.
- **Alle Weihnachtsfiguren kommen vor**, in der Krippe oder im Dorf: Maria, Josef, das Jesuskind, Ochs und Esel, Hirten und Schafe, Engel, die drei Könige mit Kamelen, der Stern von Bethlehem; dazu aus dem Brauchtum der Nikolaus (6. Dezember). Wo eine Figur nicht als Bild auftritt, gibt es einen Text des Ausrufers oder ein Türchen des Adventskalenders dazu.
- **Der Stern von Bethlehem** ersetzt die **Rentierpost** als fliegendes Ereignis: In der Saison zieht ab und zu ein **Stern** (Sternschnuppe mit langem Schweif) über die Seite und die Kopfzeile, auch in der Partie; Antippen gibt Festbrezeln und lässt manchmal eine Krippenfigur finden. Die Rentierpost bleibt als **weltliche Zugabe** möglich, ist aber nicht mehr der Kern.
- **Krippenfiguren statt (nur) Gebäck:** Die Sammlung wird zur **Krippe** mit Figuren (Maria, Josef, Kind, Ochs, Esel, 3 Hirten, 3 Könige, Engel; 12 bis 14 Teile), jede Figur ein kleines Bild und eine Aufwertung (+1 % Ertrag, bleibt für immer); die Sammlung zeigt die Krippe, die sich füllt. Das **Weihnachtsgebäck** (acht Sorten) bleibt als weltliche Sammlung daneben.
- **Ton der Bilder:** ehrfürchtig, im selben gemalten Stil wie die anderen Bilder, aber als **geschnitzte Krippenfiguren aus Holz** (schlichte Gesichter, warmes Licht) statt als Fabeltiere im Gewand; keine Verzerrung, keine Witzfigur. Die Geschichte wird nach den Evangelien erzählt, ohne Neudeutung.
- **Weltlich und christlich nebeneinander:** Alle weltlichen Bestandteile (Schnee, Weihnachtsbäckerei, Nikolaus, Gebäck, Adventskalender, Rentier, Lieder) funktionieren auch **ohne** die Weihnachtsgeschichte. Wer sie nicht sehen will (Pass-Einstellung), bekommt die weltliche Saison; die Leitung einer Klasse kann alle Jahreszeiten-Events oder nur die Weihnachtsgeschichte abschalten.

### 4.5 Schneezauber über die ganze Seite

Der Schnee fällt in der Saison **auf der ganzen Webseite**, nicht nur bei Brezelbach: ein einziges, leises Zeichenfeld über allem (nie über Fenstern und Eingaben, nie anklickbar), das kaum Rechenzeit braucht.

- **Drei Tiefen** (Parallax): kleine, langsame, helle Flocken hinten; größere, weichere vorn, leicht unscharf. Jede Flocke dreht sich ein wenig und schwankt.
- **Wind:** Windstöße wehen die Flocken über die Seite, bei Mausbewegung und beim Rollen leicht mit; ruhig, nie hektisch.
- **Schnee auf den Kanten:** Auf Kacheln, Reitern und Fenstern liegt eine feine **Schneehaube** (reines CSS), die über die Saison etwas wächst (am 1. Advent kaum, zu Weihnachten dick, zu Dreikönig wieder weniger); dazu **Eisblumen** in den Ecken des Bildschirms und ein sanfter, kühler Schimmer.
- **Funkeln:** Ab und zu glitzert eine Flocke; der Stern zieht einen Funkenschweif.
- **Sparsam:** höchstens etwa 120 Flocken, auf dem Handy und in der **Partie** deutlich weniger (etwa ein Drittel), 30 Bilder je Sekunde, pausiert hinter dem Tab und bei „weniger Bewegung“ (dann nur die ruhige Schneehaube ohne Bewegung); eigener Schalter „Schnee“ in den Jahreszeiten-Einstellungen.
- **Technik:** ein `<canvas>` in `App.tsx` (nur in der Saison eingehängt, per `useSeasonEvent`), `requestAnimationFrame` mit Zeitschritt, Flocken als wenige Zahlenfelder (keine Objekte je Bild); die Schneehaube als CSS-Klasse am Wurzelelement (`data-season`), die Stile der Bausteine ändern nur Rand und Schatten.

### 4.6 Musik: Aufträge für die Lieder

Cornelius hat wieder Suno-Guthaben und schreibt eigene Weihnachtslieder, christlich und weltlich, mit Gesang und instrumental. **Eigene Texte und Stücke** (CC BY-SA 4.0 wie die anderen Stücke) ersparen Fragen zu fremden Liedern. Der Auftragszettel mit Stilangaben und Textentwürfen steht in [`brezelbach-weihnacht-musik.md`](brezelbach-weihnacht-musik.md); gespielt wird nur in der Saison auf der Brezelbach-Seite, sonst nichts.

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
| Stall mit Krippe und Hirtenfeld (Dorfteil), Herbergssuche-Etappen, Adventskranz | 4–5 |
| Krippenfiguren (Maria, Josef, Kind, Ochs, Esel, 3 Hirten, 3 Könige, Engel, Stern) | 12–14 |
| **Summe** | **35–42** (jeweils eine Variante mit Flash; die Bilder kommen in Gruppen zur Auswahl) |

**Entscheidung (Cornelius, 27.11.2026): Schneehaube und Lichterkette als Ebenen** über den vorhandenen Gebäudebildern, keine 14 neuen Fassungen.

## 7. Phasen (je ein Issue, jeweils eigener PR)

1. **W1 Saison-Rahmen:** Kalender, Test-Überschreibung, Einstellung „Jahreszeiten-Events“ (Pass und Klasse), `data-season`, Schnee.
2. **W2 Weihnachtsoptik:** Bilder (Backstube, Dorf, Ebenen, Zipfelmütze), Auswahl durch Cornelius.
3. **W3 Adventskalender, Nikolaustag, Neujahrsbrezel:** klein, trägt die Saison sofort.
4. **W4 Weihnachtsgebäck und Album:** 8 Sorten, Sammlung, Ertrag, Album-Kapitel, Stempel.
5. **W5 Nikolaus von Brezelbach:** Stufen, Figur, Texte.
6. **W6 Stern von Bethlehem:** fliegender Stern, Belohnung, Fund einer Krippenfigur, auch in der Partie (Rentier als weltliche Zugabe).
7. **W7 Ausrufer und Töne:** Weihnachtsaufträge, Wintersprüche, Klänge aus dem Katalog.
8. **W8 Weihnachtsgeschichte im Dorf:** Stall und Krippe, Herbergssuche, Heiligabend, Hirten und Engel, die Könige auf dem Weg bis Dreikönig, Krippenfiguren als Sammlung (siehe 4.4).
9. **W9 Schneezauber über die ganze Seite:** Zeichenfeld mit Wind und Tiefe, Schneehaube auf den Kanten, Eisblumen, sparsam (siehe 4.5).
10. **W10 Musik-Auftrag:** Playlist und Anbindung für die Lieder von Cornelius (siehe `brezelbach-weihnacht-musik.md`); bis zur Auswahl leer.

**Zeit und Entscheidung (Cornelius, 27.11.2026): alles bis zum Saisonstart** (W1 bis W7). Der 1. Advent 2026 ist der 29. November, also in zwei Tagen; die Phasen laufen deshalb in Reihenfolge von W1 an, jede Phase wird einzeln geprüft und veröffentlicht. Ist eine Phase zum Start noch nicht fertig, kommt sie **während der Saison** nach.

## 8. Risiken

- **Zu viel auf einmal:** ein Adventskalender plus Rentiere plus Nikolaus sind drei Sammelsysteme; Gegenmittel: Reihenfolge nach Abschnitt 7, jedes Teil allein sinnvoll.
- **Druck:** Türchen, Rentier und Stufen dürfen nicht „verfallen“ lassen; nichts geht verloren, alles lässt sich nachholen oder kommt wieder.
- **Gleichgewicht:** Nikolaus und Gebäck erhöhen den Ertrag dauerhaft, zusammen höchstens etwa +40 %; die Stadtrecht-Schwellen bleiben darüber ansprechbar (nach dem Probelauf nachstellen).
- **Datum:** Gerätedatum und Zeitzone; falsche Geräteuhren verschieben die Saison nur für dieses Gerät, ohne Schaden.
- **Ablenkung im Unterricht:** abgedeckt durch den Klassen-Schalter und die Einstellung „Jahreszeiten-Events“.
