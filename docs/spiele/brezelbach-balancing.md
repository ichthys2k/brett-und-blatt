# Brezelbach: Fortschritt und Balancing auf ein Jahr

Stand: 17.12.2026. Nur Analyse und Vorschlag, am Spiel ist nichts geändert. Rechnung und Simulation: `packages/brezelbach/test/balancing.sim.test.ts`, Änderungsvorschlag als Patch: `docs/spiele/brezelbach-balancing/soll.patch`.

## 1. Kurzfassung

- **Heute ist Brezelbach in 5 bis 7 Wochen „durch“**, nicht in einem Jahr: Wer täglich einmal vorbeischaut und 30 bis 60 Minuten spielt, erreicht die Residenzstadt (Stadtrecht 4) nach 28 bis 33 Tagen und hat alle Entdeckungen nach 35 bis 51 Tagen. Nur die Sauerteig-Stufen der Gebäude brauchen heute schon rund 16 Monate.
- **Die Spielzeit steuert die Brezeln kaum.** Eine Partie schreibt nur so viele Brezeln gut, wie die Öfen in der gespielten Backzeit gebacken hätten (30 Minuten Backzeit = 30 Minuten Produktion). Dagegen backen die Öfen mit Angestellten ohne dich bis zu 48 Stunden voll. Das Wachstum kommt also vom täglichen Vorbeischauen und vom Kaufen, nicht vom Spielen. Spielzeit wirkt vor allem über das **Wissen** (1 je Minute Backzeit) und das Füttern des Sauerteigs.
- **Hebel für ein Jahr:** (1) die Erträge ab dem 4. Gebäude auf 0,25 % senken, (2) Wissen-Preise ×1,5 und die Schreibstube deckeln, (3) den Sauerteig von 20 auf 16 Stunden, (4) den Laden von Brezeln auf ein eigenes Backzeit-Konto umstellen. Stadtrecht-Schwellen, Tagesration (3 Stunden), Gebäudepreise und Verbesserungen bleiben.
- **Ergebnis der Simulation mit den neuen Zahlen:** Residenzstadt nach 274 / 316 / 392 Tagen bei 60 / 45 / 30 Minuten pro Tag, alle Entdeckungen nach 287 / 316 / 438 Tagen, alle Gebäudestufen nach 390 Tagen. Wer täglich die volle Tagesration (3 Stunden) ausschöpft, braucht immer noch 173 Tage bis zur Residenzstadt und 390 Tage bis alles gemaxt ist.

## 2. Wie Fortschritt heute funktioniert

| System | Wie es wächst | Quelle |
|---|---|---|
| **Brezeln** (Hauptwährung) | 14 Gebäude, Preis ×1,12 je weiteres Stück; je Gebäude 6 Verbesserungen (×2 bei 1, 10, 25, 50, 100, 150 Stück), dazu Synergien, Klick-, Dorf-Verbesserungen, Stempelbuch (108 Verbesserungen) | `buildings.ts`, `upgrades.ts` |
| **Stadtrecht** | Aufstieg bei 1e9 / 1e11 / 1e13 / 1e15 Brezeln im Abschnitt; setzt Gebäude und Vorrat zurück, bringt +25 % Ertrag je Stufe und Siegel; danach Jubiläen ab 1e16 ohne Ende | `rights.ts` |
| **Backzeit** | Partie bringt 5 bis 20 Minuten × Ergebnis (1 / 0,6 / 0,3) × Gegner (0,7 bis 1,4) × 0,8 je Wiederholung, höchstens 3 Stunden am Tag; gutgeschrieben als Produktion dieser Zeit | `reward.ts` |
| **Wissen** | 1 je Minute Backzeit, 50 je Siegel, Schreibstube: 1 je Stunde und Kloster (ohne Obergrenze); bezahlt 29 Entdeckungen (26 einmalige für zusammen 8.160 Wissen, 3 wiederholbare ×1,4) | `tree.ts`, `state.ts` |
| **Öfen ohne dich** | 15 Minuten voll, dann 75, 50, 25 %; Angestellte (Entdeckungen oben „Holz für die Öfen“, 40 bis 1.100 Wissen) verlängern die volle Phase bis 48 Stunden | `away.ts` |
| **Sauerteig** | ein Ansatz reift 20 Stunden (Füttern: −4 Stunden am Tag), jeder siebte zählt doppelt; Gebäudestufe n kostet n Ansätze, 10 Stufen × 14 Gebäude = 770 Ansätze | `sourdough.ts` |
| **Laden der Spielfigur** | 52 Teile in drei Stufen zu 60 / 180 / 600 Minuten Backzeit, bezahlt in Brezeln: Minuten × aktuelle Produktion (zusammen 9.540 Minuten) | `player-figure-shop.ts`, `shopCost` |
| **Ehrengaben, Stempel, Pokale** | hängen an Zählern (Partien, Siege, Stempel), keine Währung | `NEED`, `CrestProgress` |
| **Feste, Gebäck, Hof, goldene Brezel, Zunfttage** | Zusatzfaktoren auf den Ertrag; in der Simulation nicht enthalten, also Mehrertrag obendrauf | `festivals.ts`, `golden.ts`, `guildDays.ts` |

## 3. Wie schnell geht es heute? (Simulation)

Annahmen: einmal täglich Besuch, Backzeit des Tages gutgeschrieben, Sauerteig gefüttert, danach kauft der Spieler immer das Beste nach Amortisation (Preis ÷ Mehrertrag), forscht zuerst die Holz-Kette, steigt auf, sobald es geht, und verteilt Sauerteig auf das stärkste Gebäude. Keine Klicks, goldenen Brezeln, Zunfttage und Feste. Tag, an dem der Meilenstein erreicht ist:

| Spielweise | Stadt 1 | Stadt 2 | Stadt 3 | Residenzstadt | alle Entdeckungen¹ | alle Sauerteig-Stufen |
|---|---:|---:|---:|---:|---:|---:|
| 30 Min/Tag | 7 | 15 | 24 | **33** | 51 | 486 |
| 45 Min/Tag | 7 | 14 | 22 | **31** | 38 | 486 |
| 60 Min/Tag | 6 | 13 | 21 | **28** | 35 | 486 |
| 180 Min/Tag (volle Ration) | 5 | 10 | 16 | **22** | ca. 27 | 485 |
| alle 3 Tage 120 Min | 15 | 30 | 51 | **72** | 84 | 555 |

¹ alle einmaligen Entdeckungen ohne die zwei, die Klicken oder Zunfttage verlangen (`click-master`, `guild-day-plus`).

Zahlen zum Gefühl: In den ersten fünf Tagen sind schon über 30 Millionen Brezeln gebacken, die Produktion verdoppelt sich in den ersten Wochen etwa täglich. Danach kommen Jubiläen ohne Ende, aber nichts Neues mehr.

**Drei Beobachtungen, die das Balancing bestimmen:**

1. **Wissen ist praktisch unbegrenzt.** Die Schreibstube forscht je Kloster, und mit steigender Produktion stehen hunderte Klöster. Nach 1.100 Tagen sind 7 Millionen Wissen erspielt, gebraucht werden 8.160. Deshalb sind alle Entdeckungen nach etwa 40 Tagen gemacht.
2. **Die Spielzeit selbst bringt wenig Brezeln.** 30 Minuten Backzeit sind rund 2 % von 24 Stunden Backen mit Angestellten; auch die volle Ration (3 Stunden) ist nur +12 %. Spielen wirkt über Wissen und Sauerteig, das tägliche Vorbeischauen über die Brezeln.
3. **Der Laden ist faktisch geschenkt.** Er kostet „Minuten der aktuellen Produktion“. Das gesamte Sortiment (9.540 Minuten = 159 Produktionsstunden) entspricht rund 7 Tagen Backen im Leerlauf. Direkt nach einem Aufstieg ist die Produktion klein, dann kostet es fast nichts.

## 4. Vorschlag: neue Zahlen (Soll)

**Ziel:** etwa ein Jahr bei 30 bis 60 Minuten täglicher Backzeit, ohne Serien, Verfall, Zufall oder Bezahlschranke. Alle Maßnahmen sind feste Zahlen; wer unregelmäßig spielt, kommt später ans Ziel, verliert aber nichts.

### 4.1 Gebäude (Brezeln pro Sekunde je Stück)

Nur die Erträge ab dem 4. Gebäude sinken auf das 0,0025-fache. Preise, Preisanstieg ×1,12, Verbesserungen und Synergien bleiben, ihre Preise hängen am Grundpreis. Die ersten drei Gebäude bleiben unverändert, damit die ersten Wochen sich anfühlen wie heute.

| Gebäude | Grundpreis | Ertrag Ist | Ertrag Soll | Amortisation Ist | Amortisation Soll |
|---|---:|---:|---:|---:|---:|
| Teigschüssel | 10 | 0,1 | 0,1 | 100 s | 100 s |
| Backofen | 120 | 0,8 | 0,8 | 150 s | 150 s |
| Brezelstube | 1.500 | 5 | 5 | 300 s | 300 s |
| Mühle am Bach | 15.000 | 30 | 0,075 | 500 s | 2,3 Tage |
| Salzsiederei | 200.000 | 250 | 0,625 | 800 s | 3,7 Tage |
| Bienenhaus | 2,5 Mio | 1.500 | 3,75 | 28 Min | 7,7 Tage |
| Marktstand | 30 Mio | 12.000 | 30 | 42 Min | 11,6 Tage |
| Taverne | 400 Mio | 80.000 | 200 | 83 Min | 23 Tage |
| Kloster | 4 Mrd | 600.000 | 1.500 | 1,9 Std | 31 Tage |
| Brücke | 50 Mrd | 4 Mio | 10.000 | 3,5 Std | 58 Tage |
| Jahrmarkt | 600 Mrd | 30 Mio | 75.000 | 5,6 Std | 93 Tage |
| Burgküche | 8 Bio | 200 Mio | 500.000 | 11 Std | 185 Tage |
| Drachenofen | 80 Bio | 1,5 Mrd | 3,75 Mio | 15 Std | 247 Tage |
| Königliche Hofbäckerei | 1 Brd | 10 Mrd | 25 Mio | 28 Std | 463 Tage |

(Amortisation = Grundpreis ÷ Ertrag des ersten Stücks, ohne Verbesserungen. Die späten Gebäude sind für die Jubiläen gedacht.)

### 4.2 Verbesserungen

Unverändert: 84 Gebäude-Verbesserungen (Preis = Grundpreis × 5 / 50 / 500 / 5.000 / 100.000 / 2.000.000), 6 Synergien, 6 Klick-, 6 Dorf- und 6 Stempelbuch-Verbesserungen. Weil sie am Grundpreis hängen und ihr Mehrertrag relativ zum Gebäude gilt, laufen sie mit den neuen Erträgen mit; die Simulation bestätigt den Takt. Prüfen nach der Umsetzung: Dorf-Verbesserungen hängen an den im Abschnitt gebackenen Brezeln (1e4 bis 1e14) und kommen dadurch etwas später.

### 4.3 Wissen und Entdeckungen

| Stellschraube | Ist | Soll |
|---|---|---|
| Preis aller Entdeckungen | 8.160 für die 26 einmaligen | ×1,5 = 12.240 (z. B. Holz-Kette 40 … 1.100 → 60 … 1.650) |
| Schreibstube | 1 Wissen je Stunde und Kloster, unbegrenzt viele Klöster | 0,25 je Stunde, höchstens 2 Klöster (12 Wissen am Tag, mit „Fleißige Schreibstube“ 24) |
| Wissen je Minute Backzeit, je Siegel | 1 / 50 | unverändert |

Damit liefern 45 Minuten Spielen rund 55 bis 70 Wissen am Tag. Die Tore (Stadtrecht 1 bis 4 für die letzten Öfen) sorgen dafür, dass Wissen nicht allein zum Maxen reicht.

### 4.4 Sauerteig

Reifezeit 20 → **16 Stunden**. Damit sind alle 770 Ansätze nach rund 390 Tagen verteilt (heute 486), unabhängig von der Spielzeit; Voraussetzung ist ein Besuch alle ein bis zwei Tage (der Topf fasst drei Ansätze).

### 4.5 Laden der Spielfigur (Design, nicht simuliert)

Heute wird in Brezeln bezahlt, was an der aktuellen Produktion hängt, und ist deshalb fast kostenlos (Beobachtung 3). Vorschlag: ein eigenes **Backzeit-Konto**, das nur durch Spielen, Hausaufträge, Quests und den Ausrufer wächst (Minuten, nur wachsender Zähler je Gerät wie bisher, Summe beim Abgleich) und nie durch Leerlauf. Der Laden zieht Minuten vom Konto ab; die Brezeln bleiben unberührt. Preise: 100 / 300 / 1.000 Minuten (heute 60 / 180 / 600), zusammen 15.900 Minuten, also bei 45 Minuten am Tag rund 350 Tage. Die Wertmarke aus Sternen (1 Stern = 6,7 Minuten) bleibt im Verhältnis, nur die Sterne je Stufe steigen auf 15 / 45 / 150.

### 4.6 Quests (Q2) und andere Quellen von Backzeit

- Quests zahlen Backzeit in Minuten (1 bis 60). Weil das Konto und das Wissen **minutenweise** wachsen, zählen Quest-Minuten wie Spielzeit. Das Jahresziel gilt für die Summe, also für 45 Minuten **inklusive** Quests.
- Vorschlag für das Budget: im Schnitt höchstens **10 Minuten am Tag** aus Quests, Ausrufer und Hausaufträgen (rund ein Fünftel). Mehr verkürzt das Jahr um ungefähr denselben Anteil.
- Quests, die ein **Laden-Teil** statt Minuten auszahlen, brauchen kein Budget (das Teil ist ein Einzelgewinn); höchstens ein solches Teil je Woche und Welt, damit der Laden nicht umgangen wird.
- Brezeln aus Quests sind wertlos (die Wirtschaft ist Leerlauf-getrieben). Besser: Minuten, Teile, Stempel.

### 4.7 Was bewusst bleibt

Tagesration 3 Stunden, Stadtrecht-Schwellen, alle Bonuswerte der Stufen, Preise der Gebäude, Synergien, Zunfttage, goldene Brezel, Feste. Keine neue Mechanik, die an Serien, Tageszwang oder Zufall hängt.

## 5. Ergebnis mit den neuen Zahlen (Simulation)

Gleiche Annahmen wie in Abschnitt 3, Zahlen aus dem Patch `soll.patch` (Abschnitte 4.1 bis 4.4; der Laden ist nicht Teil der Simulation).

| Spielweise | Stadt 1 | Stadt 2 | Stadt 3 | Residenzstadt | alle Entdeckungen¹ | alle Sauerteig-Stufen |
|---|---:|---:|---:|---:|---:|---:|
| 30 Min/Tag | 16 | 80 | 205 | **392** | 438 | 390 |
| 45 Min/Tag | 14 | 65 | 170 | **316** | 316 | 390 |
| 60 Min/Tag | 13 | 57 | 150 | **274** | 287 | 390 |
| 180 Min/Tag (volle Ration) | 8 | 30 | 84 | **173** | 173 | 389 |
| alle 3 Tage 120 Min | 27 | 114 | 297 | **570** | 570 | 492 |

**Gemaxt (alles zusammen) ist damit nach 390 bis 440 Tagen bei 30 bis 60 Minuten**, nach rund 13 Monaten bei der Mitte (45 Minuten). Der Laden (4.5) liegt mit ungefähr 350 Tagen bei 45 Minuten im selben Bereich. Wer die Ration voll ausnutzt, ist nach dem Sauerteig (390 Tage) fertig; das ist die untere Grenze für alle, die täglich kommen.

Die ersten zehn Tage ändern sich kaum (Tag 5: Soll 28 Mio, Ist 95 Mio Brezeln insgesamt; die erste Million ist in beiden bis Tag 5 erreicht). Das erste Stadtrecht kommt in etwa zwei Wochen (Ist: eine).

## 6. Risiken und offene Fragen

1. **Bestehende Spielstände.** Wer schon im Mittelspiel ist, verliert durch den Abschlag auf die Gebäude ab Stufe 4 den größten Teil seiner Produktion. Optionen: (a) Abschlag erst im nächsten Abschnitt (nach dem nächsten Aufstieg), (b) Stand pauschal in Backzeit-Konto und Wissen umrechnen, (c) hinnehmen, da das Spiel erst seit Ende November läuft. Meine Empfehlung: (a), weil nichts verloren geht.
2. **Zeitpunkt.** Nicht vor der Klassenstunde am Dienstag, 22.12.2026, ausrollen; eine Änderung der Erträge mitten im Turnier wäre unglücklich.
3. **Nicht simuliert:** Klicken (bringt zusätzlich bis zu 15 % der Produktion je Klick), goldene Brezel, Zunfttage, Feste, Gebäck, Hof; sie verkürzen den Weg etwas. Die Verhältnisse stimmen, die genauen Tage sind eine Obergrenze für einen eher ruhigen Spieler. Nach der Umsetzung mit echten Probeläufen nachmessen.
4. **Die zwei Aktivitäts-Tore** (10.000 Klicks, jede Zunft einen Zunfttag) sind in der Simulation nicht erfüllbar; sie dürften einige Tage dazukommen.
5. **Sauerteig** hängt heute am täglichen Vorbeischauen (Füttern, Topf fasst drei). Das ist keine Serie (nichts verfällt), verlängert das Ziel bei seltenen Besuchen aber auf 490 Tage (alle 3 Tage). Wenn das zu streng wirkt: Topf auf 4 Ansätze.
6. **Jubiläen** (Stadtrecht 5 und höher) laufen weiter; ab Tag 400 bleibt dann nur noch die endlose Leiter. Falls gewünscht, ein zusätzliches Ziel (z. B. Titel der Stufe) als eigenes Vorhaben.

## 7. Umsetzung (nur nach Freigabe, als Issues mit `status: Idee`)

1. Erträge, Wissen, Schreibstube, Sauerteig nach `soll.patch` (kleiner Eingriff, Tests `tree.test.ts`, `sourdough.test.ts`, `rights.test.ts` und `packages/brezelbach/test/sim.ts` nachziehen).
2. Backzeit-Konto und Laden umstellen (Spielstand, Abgleich, `shopCost`, Oberfläche, Wertmarken).
3. Umgang mit bestehenden Ständen (Abschnitt 6.1), danach Probelauf mit Cornelius' Familie.
4. Questplan Q2: Budget und Auszahlung in Minuten oder Laden-Teil festschreiben (`questContractChecks`).

**Simulation selbst ausführen:** `BALANCING_SIM=1 corepack pnpm exec vitest run packages/brezelbach/test/balancing.sim.test.ts --disable-console-intercept` (ohne Patch: Ist). Mit `git apply docs/spiele/brezelbach-balancing/soll.patch` vorher: Soll. Mit `BALANCING_ONLY=regelmaessig-45min BALANCING_DAYS=600` nur ein Szenario; die Datei liegt als CSV in `/tmp` (`BALANCING_OUT`). Ohne `BALANCING_SIM=1` ist der Test übersprungen.

## 8. Varianten im Vergleich (17.12.2026, nachgemessen)

Gleiche Simulation wie oben (Besuch täglich, 45 Minuten, alles andere wie in Abschnitt 3). Jede Variante enthält Sauerteig 16 Stunden und die gedeckelte Schreibstube; sie unterscheiden sich in der Bremse für Brezeln und im Preis des Wissens. „Käufe“ ist der Durchschnitt je Tag zwischen Tag 100 und 300: ein Maß dafür, wie viel im Leerlauf passiert (Ist: 23).

| Variante | Erträge ab Gebäude 4 | Wissen-Preise | Residenzstadt (30 / 45 / 60 Min) | alle Entdeckungen (30 / 45 / 60 Min) | alle Sauerteig-Stufen | Käufe je Tag |
|---|---|---|---|---|---|---:|
| **Ist** | ×1 | ×1 | 33 / 31 / 28 | 51 / 38 / 35 | 486 | 23 |
| **A Harte Bremse** (Abschnitt 4) | ×0,0025 | ×1,5 | 392 / 316 / 274 | 438 / 316 / 287 | 390 | 5 |
| **B Mild** | ×0,05 | ×3 | 150 / 122 / 108 | über 500 / über 500 / 487 | 390 | 22 |
| **C Mittel** | ×0,01 | ×2,5 | 278 / 225 / 195 | über 500 / über 450 / 411 | 390 | 9 |
| **D Nur Inhalt** | ×1 | ×3 | 41 / 38 / 35 | über 500 / über 500 / 479 | 390 | 29 |

(„über 500“: nach 500 simulierten Tagen noch nicht fertig, es fehlen die letzten Entdeckungen „Eigenes Holzlager“ und „Hofholzmeister“.)

**A Harte Bremse.** Vorteile: genau das Jahr, alle Teile laufen im Gleichschritt, auch Vielspieler (3 Stunden täglich) brauchen 173 Tage bis zur Residenzstadt. Nachteile: Das Spiel fühlt sich nicht mehr wie ein Idle-Spiel an (5 Käufe am Tag, Amortisation ab Gebäude 4 in Tagen bis Monaten), bestehende Stände verlieren den größten Teil ihrer Produktion, Zahlen kriechen.

**B Mild.** Vorteile: bleibt ein Idle-Spiel (22 Käufe am Tag, heute 23), Zahlen wachsen sichtbar; Brezeln sind aber kein Hemmnis mehr, das Jahr hängt an Wissen, Laden und Sauerteig. Nachteile: Residenzstadt schon nach 3 bis 5 Monaten, danach nur Jubiläen; die letzten Entdeckungen dauern bei 30 und 45 Minuten über 500 Tage (Wissen ×3 ist zu streng, ×2 träfe das Jahr besser); die späten Gebäude werden kaum noch gebraucht.

**C Mittel.** Vorteile: Kompromiss, Residenzstadt nach 6 bis 9 Monaten, 9 Käufe am Tag, bestehende Stände verlieren weniger. Nachteile: weder richtig Idle noch richtig langsam; die Zahl 0,01 ist nicht begründbar, nur gemessen; bei 30 bis 45 Minuten bleibt die Entdeckungsleiste länger als ein Jahr.

**D Nur Inhalt.** Vorteile: Erträge, Preise und das Idle-Gefühl bleiben wie heute, bestehende Stände ändern sich nicht; das Jahr kommt allein über Wissen, Sauerteig und den Laden-Umbau (Backzeit-Konto). Nachteile: Residenzstadt und Brezeln-Rekorde sind nach 5 Wochen erreicht; „gemaxt“ gilt dann nur für die Sammelziele (Entdeckungen, Stufen, Laden), nicht für den Aufstieg; das Wissen ×3 dehnt sich bei 30 bis 45 Minuten über 500 Tage.

**Empfehlung:** C als Ausgangspunkt, mit Wissen-Preisen ×2 statt ×2,5 und dem Backzeit-Konto im Laden. Das hält das Jahr, lässt noch mehr Käufe zu als A und trifft bestehende Stände weniger hart. Wer den Idle-Charakter am wichtigsten findet, nimmt D und stellt die Jahres-Idee ganz auf Sammelziele um. Alle Zahlen sind Obergrenzen für einen ruhigen Spieler (Klicks, goldene Brezeln, Zunfttage und Feste fehlen in der Simulation).

## 9. Variante E: der Weg von Cookie Clicker (17.12.2026)

**Idee:** Die Kurve bleibt so steil wie heute. Die Länge kommt wie im Original aus drei Bremsen, die nicht an der Produktion drehen: Der Aufstieg bringt mit jeder Runde weniger (Kubikwurzel), Sauerteig reift in Echtzeit, und das Wissen kommt nur aus Spielzeit.

**Recherche zum Original** (Cookie-Clicker-Wiki, [Prestige](https://cookieclicker.wiki.gg/wiki/Prestige), [Ascension guide](https://cookieclicker.wiki.gg/wiki/Ascension_guide)): Prestige = Kubikwurzel aller je gebackenen Kekse in Billionen, je Stufe +1 % Ertrag (additiv). Erster Aufstieg üblich bei 365 Prestige (rund 49 Trillionen Kekse), alle 129 Himmels-Verbesserungen nach etwa 23 Aufstiegen. Zuckerklumpen (etwa einer am Tag) sind der Echtzeit-Taktgeber: 500 Klumpen rund 1 Jahr, alle Gebäude auf Stufe 10 über 2 Jahre. Durchschnittliche aktive Spielzeit laut RAWG etwa 52 Stunden.

**Simuliert** (Patch nicht im Repo, Umschalter in der Simulation über `B_PS=1e9 B_PP=1`, dazu Wissen ×1,5, Schreibstube gedeckelt, Sauerteig 16 h; der Spieler steigt auf, sobald sich seine Siegel verdoppeln würden):

- Siegel = ⌊∛(in früheren Abschnitten gebackene Brezeln ÷ 10⁹)⌋, je Siegel +1 % auf alle Gebäude (ersetzt die festen +25 % je Stufe und die Siegel-für-Wissen-Regel).
- Aufsteigen geht jederzeit, sobald mindestens ein neues Siegel wartet. Die Stufen des Stadtrechts werden zu Meilensteinen der Siegel: Städtchen ab 10, Stadt ab 1.000, Reichsstadt ab 30.000, Residenzstadt ab 200.000.

| Spielweise | Städtchen | Stadt | Reichsstadt | Residenzstadt | alle Entdeckungen | alle Sauerteig-Stufen | Käufe je Tag (Tag 100–300) |
|---|---:|---:|---:|---:|---:|---:|---:|
| 30 Min/Tag | 40 | 93 | 162 | 423 | 448 | 390 | |
| 45 Min/Tag | 28 | 76 | 135 | 353 | 324 | 390 | 72 |
| 60 Min/Tag | 33 | 79 | 132 | 232 | 254 | 390 | |
| 180 Min/Tag | 20 | 47 | 69 | 152 | 93 | 389 | |

Die Produktion steigt in den ersten vier Monaten bis etwa 10¹⁷ Brezeln je Sekunde und wächst danach langsamer (Preise ×1,12 bei hohen Stückzahlen, Kubikwurzel): ein steiler Anfang mit langem, ruhigerem Ende wie im Original. Alles gemaxt ist bei 45 bis 60 Minuten nach rund 13 Monaten (Sauerteig), bei 30 Minuten nach rund 15 Monaten.

**Vorteile:** Idle-Gefühl bleibt (Zahlen explodieren, rund 70 Käufe am Tag statt heute 23), nah am Vorbild, bestehende Stände verlieren nichts (ihre Siegel ergeben sich aus dem bisher Gebackenen). **Nachteile:** größter Umbau, Aufsteigen wird eine Abwägung, Vielspieler sind nach 5 Monaten in der Residenzstadt (das Jahr hält dann der Sauerteig), Zahlennamen reichen heute nur bis Billiarde.

## 10. Mechaniken, damit es sich ähnlich anfühlt

| Mechanik | Heute | Vorschlag für E | Wirkung aufs Spielgefühl |
|---|---|---|---|
| Gebäude und Preise | 14 Gebäude, ×1,12 | unverändert | Anfang bleibt wie heute |
| Gebäude-Verbesserungen | ×2 bei 1 … 150 Stück | weitere Stufen alle 50 Stück (200, 250, …), wie im Original | auch im langen Ende neue Kaufziele |
| Neue Gebäude im Spätspiel | keine | 1 bis 2 Gebäude, die erst ab Reichsstadt erscheinen (wie „You“ und „Cortex baker“) | frischer Schub nach Monat 4, wenn die Kurve abflacht |
| Stadtrecht | 4 feste Stufen, +25 % | Siegel nach Kubikwurzel, +1 % je Siegel, Stufen als Siegel-Meilensteine, Anzeige „Aufstieg bringt jetzt X Siegel“ und Hinweis „lohnt sich, wenn sich deine Siegel verdoppeln“ | viele kurze Runden statt vier langer, jeder Aufstieg fühlt sich stark an |
| Himmels-Verbesserungen | Entdeckungsbaum mit Wissen | Baum bleibt bei Wissen (Spielzeit); Ehrenplätze und Grundausstattung kosten zusätzlich Siegel als Schwelle, nicht als Ausgabe | Spielzeit bleibt der Taktgeber für den Baum |
| Milch und Kätzchen | Salzglanz aus Stempeln | weitere Stempel für Siegel-Meilensteine und Stückzahlen | Sammeln steigert den Ertrag, wie im Original |
| Zuckerklumpen | Sauerteig 20 h, 10 Stufen | 16 h, sonst gleich; keine Zufallsarten | der Jahrestakt, unabhängig vom Können |
| Goldene Brezel, Zunfttage, Feste | vorhanden | unverändert | kurze Spitzen für aktive Spieler |
| Ertrag offline | Öfen kühlen ab, Angestellte bis 48 h | unverändert (im Original erst über den Himmelsbaum) | tägliches Vorbeischauen lohnt sich, ohne Pflicht |
| Laden der Figur | Minuten × aktuelle Produktion | Backzeit-Konto (Abschnitt 4.5) | Kleidung bleibt an Spielzeit gebunden |
| Zahlen | bis Billiarde benannt | Namen bis mindestens Quintillion (10³⁰) in `format.ts` | große Zahlen lesbar |

**Bewusst nicht übernommen:** Zorn-Kekse, Wrinkler, Börse, Zufallsarten von Klumpen und Zauber mit Fehlschlag (Zufall und Verlust, gegen die Kinderregeln), Erfolge mit Wahrscheinlichkeit 1 : 500.000.

**Nächster Schritt nach Freigabe:** Variante E als Vorhaben mit Unter-Issues (Siegel und Aufstieg, Stufen als Meilensteine, Verbesserungen über 150, Spätspiel-Gebäude, Zahlennamen, Backzeit-Konto, Wissen und Sauerteig), danach Probelauf und Nachmessen mit der Simulation.

## 11. Verzahnung mit den Welten und der 3D-Engine (Entwurf, 17.12.2026)

Grundlage: `docs/spiele/welten-engine.md` (W0–W9, Server-Räume bis 64), `docs/spiele/brezelbach-3d.md` (Insel, Baukasse, lesende Brücke zu `packages/brezelbach`), Questplan Q5. Leitlinie: **Die Welten zeigen und belohnen den Fortschritt, sie sind aber nie Pflicht.** Alles, was es in 3D gibt, muss auch ohne 3D erreichbar sein (schwache Geräte, Barrierefreiheit).

| Idee | Richtung | Mechanik | Dark-Pattern-Schutz |
|---|---|---|---|
| **Siegel-Meilensteine bauen die Insel aus** | 2D → 3D | Städtchen: Stadtmauer und größere Insel; Stadt: Marktplatz mit Brunnen; Reichsstadt: Hafen; Residenzstadt: Schloss (Texte stehen schon in `rights.ts`). Gebäude-Zahl und Sauerteig-Stufen werden als Ausbaustufen der Häuser sichtbar. | rein lesend, wie die vorhandene Brücke |
| **Spätspiel-Gebäude als Weltentor** | 2D → 3D | Die neuen Gebäude 15 und 16 aus Variante E (ab Reichsstadt) öffnen je ein neues Gebiet in der Welt, z. B. eine Klötzchenland-Gegend oder eine Gipfelhüpfer-Strecke. | Gebiet ist Bonus, das Gebäude wirkt auch in 2D |
| **Welten bringen Backzeit** | 3D → 2D | Eine abgeschlossene Welt-Runde (Level geschafft, Sammelfieber-Runde, 5 Minuten aktives Bauen) zählt wie eine Partie: Backzeit, Wissen, Laden-Konto, Füttern des Sauerteigs. | gleiche Tagesration, Wiederholungsfaktor 0,8 |
| **Zünfte und Zunfttage** | 3D → 2D | Welten werden Paten von Zünften wie heute die Spiele: Schürfen im Klötzchenland → Müller und Salzsieder, Bauen in Brezelbach 3D → Krämer, Gipfelhüpfer → Hof, Sammelfieber → Wirtsleute. | Zunfttage wie bisher begrenzt (2 bis 3 Stunden voraus) |
| **Zutaten aus den Welten** | 3D → 2D | Erz, Glas, Honig aus dem Klötzchenland als Zutaten nach dem Muster „Zutaten vom Hof“ (`bringHarvestFromHof`), je Tag gedeckelt, mit festem Bonus für eine Zunft. | kein Handel, kein Zufall, Deckel je Tag |
| **Goldene Brezel beim Spaziergang** | 3D | An festen, täglich wechselnden Stellen der Insel (Muster `todaysEggSpots`), zählt auf `goldenToday`. | feste Orte, kein Zufall, kein Verfall |
| **Bewohner und Ausrufer als Figuren** | 2D → 3D | Die Bewohner (`residents.ts`) laufen als `figur3d`-Figuren durchs Dorf; der Ausrufer steht am Brunnen und nennt den Auftrag des Tages (Quelle für Quests Q5). | Auftrag freiwillig, keine Serie |
| **Öfen sichtbar** | 2D → 3D | Schornsteine rauchen, solange die Öfen warm sind (Abkühlphasen aus `away.ts`); Sauerteig-Topf im Bäckerladen zeigt reife Ansätze. | nur Anzeige, keine Mahnung |
| **Figur und Laden** | beide | Teile aus dem Backzeit-Konto trägt die Figur in allen Welten; Siegel-Meilensteine bringen Ehrengaben (z. B. Bürgermeisterkette), die man nicht kaufen kann. | nichts zu kaufen, kein Handel |
| **Klassen-Dorf in der offenen Welt** | gemeinsam | In einem Klassen-Raum (bis 64) bauen alle an einem gemeinsamen Dorf; große Bauwerke (Brücke, Dom) schalten sich frei, wenn die Klasse zusammen genug Stempel und Bewohner hat (Werte der Klassenkarte, keine Brezelzahl, keine Rangliste). | kooperativ, kein Vergleich; Speicherung je Klasse ggf. hinter `FREIGABEN` (#1359) prüfen |
| **Welten-Quests (Q5)** | beide | Quests in den Welten zahlen nur in Minuten oder Laden-Teilen, im Budget von etwa 10 Minuten am Tag (Abschnitt 4.6). | Budget, Auswahl statt Zufall |

**Zusammenspiel mit Variante E:** Der Aufstieg bleibt die Kurve, die Welten werden der Ort, an dem man sie sieht, und eine zweite Quelle für Spielzeit. Die Jahres-Taktgeber (Wissen aus Spielzeit, Sauerteig in Echtzeit) bleiben unverändert, deshalb verschiebt mehr Weltzeit das Jahr nur so weit wie mehr Partien.

**Entschieden (Cornelius, 17.12.2026):**

- Die Insel in Brezelbach 3D wächst mit dem Stadtrecht (größeres Raster und mehr Bauplätze, `MAX_PLACED_ITEMS`).
- Gewertete Runde in Echtzeit-Welten: **beides**. Ein erreichtes Ziel (Level geschafft, Sammelfieber-Runde beendet, Bauauftrag erfüllt) zählt voll wie eine Partie (Backzeit nach Dauer, 5 bis 20 Minuten); freies Bauen oder Erkunden zählt je 5 Minuten aktiver Eingabe mit halber Backzeit. Leerlauf zählt nicht, die Tagesration gilt für alles.
- Das Klassen-Dorf darf ohne Datenschutz-Freigabe gespeichert werden (kein Schalter in `features.ts`); es enthält nur das gemeinsame Bauwerk und die Werte der Klassenkarte, keine Daten je Kind.

## 12. Messung der umgesetzten Variante E (17.12.2026, main)

Die Simulation (`packages/brezelbach/test/balancing.sim.test.ts`, mit `BALANCING_SIM=1`) läuft auf dem echten Code von main (Siegel nach Kubikwurzel, Wissen ×1,5, Schreibstube gedeckelt, Sauerteig 16 h; Aufstieg, sobald sich die Siegel verdoppeln). Tage bis zum Meilenstein, täglicher Besuch:

| Spielzeit/Tag | Städtchen | Stadt | Reichsstadt | Residenzstadt | alle Entdeckungen (ohne Aktivitätstor) | alle Sauerteig-Stufen |
|---|---|---|---|---|---|---|
| 30 Min | 30 | 80 | 147 | 408 | 423 | 390 |
| 45 Min | 35 | 73 | 138 | 261 | 307 | 390 |
| 60 Min | 33 | 68 | 106 | 236 | 242 | 390 |

Ergebnis: Bei 30 bis 45 Minuten täglich ist das Spiel nach rund einem Jahr voll ausgebaut. Wer 60 Minuten spielt, hat Stadtrechte und Entdeckungen schon um Tag 240 und wartet dann auf den Sauerteig (Tag 390). Das Spätspiel (E4) soll diese Lücke füllen.
