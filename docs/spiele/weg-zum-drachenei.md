# Der Weg zum Drachenei (Karten-Abenteuer, #2184)

Eigenes Deckbau-Abenteuer in der Welt des Drachenspiels. Analyse, Probebegegnung und Figurenentwürfe: https://claude.ai/artifact/Qz7xoutBCkMZYCXshttJAS (nur für Cornelius sichtbar).

## Entschieden (22.12.2026)

- **Rahmen:** König Nobel ruft zum Turnier; man wandert zum Drachenei. Gewaltfrei: eigener **Mut**, **Gelassenheit** fängt ab, Gegenüber haben **Grummel**; wer lacht, zieht mit.
- **Darstellung:** Papiertheater (2D), jederzeit auf 3D umschaltbar. Je Figur zwei Bauarten mit denselben Bewegungen und Stimmungen.
- **Echtes Ausscheiden:** Ist der Mut aufgebraucht, endet der Lauf. Sammelbuch und freigeschaltete Karten bleiben.
- **Koop von Anfang an:** 2 bis 4, auch allein spielbar. Keine Rangliste.
- **Bauweise:** eigener Regelkern (`packages/abenteuer`), dünnes Spiel unter `packages/games`, Bühne in `packages/buehne2d`.

## Koop (Vorschlag für E1)

- Jede Person hat eigenen Helden, Deck, Mut, Tatendrang und Belohnungen.
- Alle spielen gleichzeitig; die Runde endet, wenn alle „fertig“ sind. Gegenüber handeln danach.
- Grummel und Zahl der Gegenüber wachsen mit der Spielerzahl.
- Den Weg wählt die Mehrheit, bei Gleichstand entscheidet der Zufall des Laufs.
- Wessen Mut leer ist, sitzt bis zum Ende der Begegnung aus; gewinnen die anderen, geht es mit wenig Mut weiter, sonst nicht. Verloren ist der Lauf, wenn alle leer sind.
- Aussetzen und weiterspielen ist von Cornelius bestätigt (22.12.2026).

## Etappen

E0 Figuren (Bär, Grummelpilz, Nörgelkrähe) · E1 Regelkern mit Koop und Bot · E2 Bühne mit Umschalter, Hand, Effekten, Controller · E3 erster Akt als Entwurf · E4 Balance · E5 mehr Helden und Akte · E6 Lernmodus und Wochenweg.

## Regeln

Keine Namen, Karten, Zahlen, Bilder oder Texte aus dem Vorbild. Neue Klänge nur nach Auswahl durch Cornelius.

## E1: Regeln der Begegnung

Regelkern in `packages/abenteuer` (ohne Oberfläche, ohne Server); Zahlen sind ein erster Stand und mit dem Bot abgestimmt.

- **Bär:** 40 Mut, 3 Tatendrang je Runde, 5 Handkarten (höchstens 10), Start mit 10 Karten. Ungenutzter Tatendrang wird zu **Honig** (höchstens 3); manche Karten geben Honig aus.
- **Runde:** Gegenüber kündigen an, was sie tun. Alle spielen gleichzeitig in beliebiger Reihenfolge und sagen „fertig“; dann verfallen die Handkarten, die Gegenüber handeln, neue Runde. Gelassenheit hält bis zum Beginn der nächsten eigenen Runde.
- **Ziele:** Jede Ankündigung nennt die Person, die sie trifft („→ Platz 2“), oder gilt allen. Ausgelost wird so, dass niemand zweimal drankommt, bevor alle anderen dran waren. Ist die Person inzwischen ausgeschieden, rückt der nächste Platz nach.
- **Status:** gerührt (verliert die Hälfte mehr Grummel), abgelenkt (wirkt ein Viertel schwächer), Kichern (verliert vor dem Handeln so viel Grummel, dann eins weniger), Schwung (+n auf jede Wirkung gegen Grummel bzw. Mut, hält die Begegnung).
- **Koop:** Handkarten aller liegen offen, Ziehfolge nie. Karten wie „Breiter Rücken“, „Ringelreihen“, „Honigbrot reichen“ und „Mutmach-Brummen“ helfen anderen. Wer 0 Mut hat, setzt aus; gewinnen die anderen, geht es mit 8 Mut weiter. Verloren ist erst, wenn alle leer sind (oder nach 40 Runden).
- **Gegenüber:** Grummelpilz (34) und Nörgelkrähe (28), je Spielerzahl 2 bis 5 Stück; Grummel und Lärm (Mut-Verlust) wachsen mit der Gruppe (`GROUPS` in `opponents.ts`).
- **Belohnung:** drei verschiedene Karten zur Wahl, Startkarten ausgenommen.
- **Bot-Messung** (1000 Begegnungen je Spielerzahl, gieriger Bot, nur Startdeck, voller Mut): 93 bis 96 % gewonnen, etwa 6 Runden, im Mittel 11 bis 14 Mut übrig. Für den Lauf (E3/E4) braucht es also Erholung oder sanftere erste Begegnungen.

## E2: Die Begegnung am Bildschirm

Spielbar unter `#/neu/dragon-egg` (Spiel `packages/games/dragon-egg`; Bibliothek und Lobby seit der Freigabe, siehe unten).

- **Bühne** (`packages/buehne2d/src/react/`): Gegenüber mit Zettel und Grummel-Balken, Bären mit Mut-Balken; Zahlen, Funken, Wackeln; Tipp auf die Bühne überspringt die Wiedergabe. Hochkant stehen die Gegenüber oben, die Gruppe unten.
- **Darstellung:** Papier oder 3D, jederzeit umschaltbar, je Gerät gemerkt; three.js wird erst für 3D geladen, ohne WebGL bleibt es beim Papiertheater. Bei reduzierter Bewegung wird nichts abgespielt, die Zeile unter der Bühne sagt, was die Gegenüber getan haben.
- **Koop:** Die Hände aller liegen offen, dazu Mut, Tatendrang, Honig und „fertig“ bzw. „setzt aus“. An einem Gerät wechselt man über den Namen.
- **Bedienung:** Karte wählen, bei Bedarf das Ziel; Escape bzw. B bricht ab.
- **Damals offen:** Klänge, Wappen, Belohnungswahl und Lauf (ab E3).

## E3 (Teil 1): Der Lauf

Reine Regeln in `packages/abenteuer` (`run.ts`, `map.ts`, `events.ts`, `items.ts`, Zahlen in `balance.ts`); eine Oberfläche dafür gibt es noch nicht. Der Stand ist JSON mit eigenem Zufallszustand und Regelnummer (`RUN_RULES_VERSION`); `loadRun` lehnt andere Stände ab.

- **Wegkarte:** zehn Reihen mit zwei bis vier Feldern, darüber der Wächter; Wege kreuzen sich nie. Felder: Begegnung, Märchen, Lagerfeuer, Händlerin (mindestens eine), Prüfung, Schatz (Reihe 6), Wächter; Reihe 10 ist immer Lagerfeuer. Die Mehrheit wählt, bei Gleichstand das Los.
- **Nach einer Begegnung:** 6 Mut zurück, Knappen (22 / 27 / 32 je nach Abschnitt, Prüfung 50 und ein Andenken), in 30 % ein Vorrat, je Person eine von drei Karten oder keine. Start mit 30 Knappen.
- **Lagerfeuer:** 35 % des höchsten Muts zurück oder eine Karte verbessern (`Name+`).
- **Händlerin:** drei Karten (45, seltene 75), ein Andenken (110), zwei Vorräte (30), einmal eine Karte ablegen (60).
- **Schatz:** 25 Knappen und eines von zwei Andenken.
- **Inhalt:** 41 Bärenkarten, 11 Andenken, 6 Vorräte (höchstens 3, kosten keinen Tatendrang), 6 Märchen; Gegenüber Grummelpilz, Nörgelkrähe, Brummigel, Meckerfrosch, Zickige Ziege, Morgenmuffel-Dachs, Knauserhörnchen, Prüfung Besserwisser-Uhu, Wächter Gähndrache. Neuer Status **müde** (ein Tatendrang weniger in der nächsten Runde). Das Aussehen steht je Gegenüber in `opponents.ts` (`look`) als Vorlage zum Zeichnen.
- **Scheitern:** Sind in einer Begegnung alle ohne Mut, ist der Lauf verloren; sonst kommen Ausgeschiedene mit 8 Mut zurück.
- **Bot-Messung** (2500 ganze Akte je Spielerzahl, gieriger Bot): allein 54 %, zu zweit 54 %, zu dritt 49 %, zu viert 55 % gewonnen. Menschen, die planen und sich absprechen, sollten besser abschneiden. Viele verlorene Läufe enden beim Wächter oder spät im Akt.

## E3 (Teil 2): Der Lauf am Bildschirm

Unter `#/neu/dragon-egg` ist ein ganzer Akt spielbar.

- **Stationen:** Wegkarte (unten der Anfang, oben der Wächter; „Weg“ zeigt sie auch unterwegs), Begegnung mit Vorräten, Beute, Schatz, Lagerfeuer mit Kartenwahl, Händlerin, Märchen, Ende. „Deck“ zeigt Karten, Andenken und Vorräte; jede Karte lässt sich groß ansehen (lange drücken, Rechtsklick, Taste `i`).
- **Ende einer Begegnung:** Die Wiedergabe läuft zu Ende, erst dann erscheint die Beute.
- **Koop an einem Gerät:** Alle wählen nacheinander; nach einer Entscheidung springt die Ansicht zur nächsten Person, über den Namen wechselt man selbst. Die Wegkarte zeigt die Stimmen.
- **Figuren:** alle Gegenüber in beiden Bauarten und drei Stimmungen; der Gähndrache füllt die Bühne.
- **Speichern:** Ein Lauf allein liegt je Pass unter `brett-und-blatt:dragon-egg:lauf` und reist als Pass-Block `drachenei` mit. „Spiel starten“ setzt ihn fort; unter „Lokale Partie einstellen“ kann man „Neu beginnen“ wählen (ersetzt wird erst nach dem ersten Schritt). Ein beendeter Lauf wird gelöscht. Gespeichert wird aus der Sicht: Beim Fortsetzen über den Speicher wird die Ziehfolge neu gemischt. Läufe zu mehreren bleiben nur in der „laufenden Partie“ der Plattform.
- **Damals offen:** Online und VR, Klänge, Wappen, Sammelbuch und freischaltbare Karten.

## Freigabe mit Online-Koop (22.12.2026)

Das Spiel steht in der Bibliothek (Karten- & Stichspiele) und lässt sich online zu zweit bis zu viert spielen.

- **Lobby:** Die Raumleitung stellt die Platzzahl ein; freie Plätze fallen beim Start weg. Bedenkzeit ist standardmäßig aus („Gemütlich“). „Normal“ und „Schnell“ geben 90 bzw. 45 Sekunden je Zug; bei Zeitablauf wird die harmloseste Wahl getroffen, nach zweimal in Folge spielt der Bot, bis die Person wieder selbst zieht.
- **Verbindung weg:** Nach 20 Sekunden übernimmt der Bot den Platz; wer zurückkommt, spielt weiter. Neu laden mitten im Kampf führt an dieselbe Stelle.
- **Gespeicherter Lauf:** Fortsetzen gibt es nur allein an diesem Gerät; Online-Läufe leben im Raum.
- **VR:** die Spieltafel zeigt Gegenüber, Mut und Hand, die Züge stehen als Knöpfe; davor stehen seit 23.12.2026 die gezeichneten Figuren als kleine Aufsteller (`apps/xr/src/scene/EggFigures.tsx`).
- **Wappen:** aus den eigenen Figuren gezeichnet (Quelle `scripts/grafik/wappen-quellen/dragon-egg.svg`), noch kein gemaltes Bild wie bei den anderen Spielen.
- **Offen:** Klänge und eigene Musik, gemaltes Wappen, Sammelbuch und freischaltbare Karten, Balance zu viert, 3D-Tisch.

## E5 (Teil 1): Vier Helden (22.12.2026)

Vor dem ersten Schritt wählt jede Person ihren Helden (Phase `heroes`, gleichzeitig; doppelt ist erlaubt). Daten in `heroes.ts`, Karten des Bären in `cards.ts`, die der anderen in `heroCards.ts`, Figuren in `packages/buehne2d`. Der Vorrat heißt im Stand bei allen `honey`; Name und Regel stehen beim Helden.

| Held | Mut | Vorrat (höchstens) | füllt sich durch |
|---|---|---|---|
| Bär | 40 | Honig (3) | ungenutzten Tatendrang |
| Fuchs | 34 | Schläue (4) | Karten, die Gegenübern Kichern, „gerührt“ oder „abgelenkt“ anhängen |
| Hase | 32 | Anlauf (5) | jede Karte; verfällt am Rundenende |
| Biber | 40 | Holz (4) | jede Haltung |

Karten, die den Vorrat ausgeben, füllen ihn nicht. **Bot-Messung** (ganzer Akt, gieriger Bot): allein Bär 55 %, Fuchs 63 %, Hase 59 %, Biber 51 %; gemischte Gruppen 48 bis 69 %. Mit Menschen noch nicht erprobt.


## E5 (Teil 2): Zweiter Akt (22.12.2026)

Nach dem Gähndrachen kullert das Ei den Berg hinauf: neue Wegkarte, voller Mut, je Person ein Andenken und eine seltene Karte zur Wahl. Neue Gegenüber (`FIGHTS_ACT2`): Schmollschnecke, Zetergans, Maulender Maulwurf, Jammerschaf, Prüfung Angeberpfau, Wächter Trotzküken. Dazu drei Märchen (Echohöhle, Drachen im Baum, müde Bäckerin). `BALANCE.act2` regelt Grummel und Lärm je Spielerzahl.

Gespeicherte Läufe: Regelnummer 2 für neue Läufe (`act`, `acts`). Läufe der Fassung 1 bleiben lesbar, haben weiter einen Akt und werden nicht umgeschrieben.

**Bot-Messung** (300 ganze Läufe je Spielerzahl, gieriger Bot, gemischte Helden): allein 49 %, zu zweit 44 %, zu dritt 53 %, zu viert etwa 60 % gewonnen (nur Bären: 34 bis 47 %); den zweiten Akt erreichen 50 bis 70 %. Mit Menschen noch nicht erprobt.

## Sammelbuch (22.12.2026)

Zeigt getroffene Gegenüber (lachend, sobald sie mitgezogen sind), je Held die schon besessenen Karten, Andenken und Siege. Es wird nur gesammelt, nichts freigeschaltet. Stand nur auf dem Gerät unter `brett-und-blatt:dragon-egg:buch` (nur Kennungen), kein Abgleich mit dem Server; ein Pass-Block wäre neue Daten auf dem Server und braucht Cornelius' Wort. Erreichbar in der Einrichtung, unterwegs („Buch“) und am Ende eines Laufs.

## Verbindung zum Drachenspiel (23.12.2026)

Von Cornelius gewählt: „Kartenbilder und Länder“ (Vorschlag: https://claude.ai/artifact/5A23axyTr9N2ECagegkUQU). Jede Karte zeigt ein Bild aus dem Drachenspiel, jeder Akt ist das Land eines Hauses (`src/ui/art.ts`; eine neue Karte braucht dort einen Eintrag, der Test verlangt ihn). Die Figuren auf der Bühne bleiben gezeichnet. Offen: eigene Bilder für Karten, die sich ein Motiv teilen; weitere Länder; Verbindung der Sammelstände (ändert gespeicherte Stände, vorher fragen).

## Stile der Gegenüber (23.12.2026)

Cornelius fand die Gegenüber zu kindlich und wollte alle drei Entwürfe wählbar: sanft (`svg.ts`), kantig und wild (`buehne2d/src/stile/`). Ein neues Gegenüber braucht alle drei Zeichnungen (Test). In 3D stehen bei kantig/wild dieselben Körper wie bei sanft, mit strengerem Blick und dunkleren Farben (`toughen` in `three.ts`); in VR stehen die sanften Figuren.

## Dritter Akt: Gezeitenbucht (23.12.2026)

Von Cornelius gewählt: „Drittes Land: das Meer“. Fünf neue Gegenüber (Kneifkrabbe, Gereizte Qualle, Aufgeblasener Kugelfisch, Freche Möwe, Chaos-Krake), Prüfung Großmaul-Hai, Wächter Gezeitendrache. Land, Herr und Jungdrache nutzen die vorhandenen Meer-Bilder des Drachenspiels. Alte gespeicherte Läufe behalten ihre ein oder zwei Akte. **Bot-Messung** (200 Läufe je Spielerzahl, nur Bären): 40 bis 46 % ganze Läufe gewonnen; 42 bis 49 % erreichen den dritten Akt und gewinnen ihn dann fast immer. Der dritte Akt ist damit für den Bot eher eine Zugabe; mit Menschen noch nicht erprobt.


## Turm der Eule: Probe für Klasse 5 und 6 (23.12.2026)

Eigener Weg (Option `path=tower`), in dem das Rechnen selbst der Kampf ist. Regelkern `packages/abenteuer/src/tower.ts`.

- Vor dem Start wählt jede Person ihre Klasse (5 oder 6). Im Koop rechnet jede an ihrer eigenen Grummelzahl.
- Karten sind Rechnungen (abziehen, teilen, Schutz; auch mit Klammern und Punkt vor Strich). Das Ergebnis tippt man selbst, erst danach steht die Lösung da. Falsch: Karte weg, Zahl bleibt.
- „Eulenfeder“ zieht einen kleinen Betrag ab und liegt immer bereit, damit jede Zahl auf 0 zu bringen ist. 3 Tatendrang je Runde, keine Zeitnot.
- Vier Stockwerke: Teiler-Tapir (Teilen kostet nichts), Klammer-Chamäleon (Termkarten schützen), Bruch-Pelikan (wird bei Fehlern lauter), Rätseleule.
- Klasse 5 rechnet mit ganzen Zahlen, Klasse 6 mit Brüchen und Dezimalzahlen in Viertelschritten.
- Offen: Balance mit Menschen, Klassen 1–4 und 7–8, Aufladen durch Aufgaben im Drachenei-Weg, Freihandzeichnen, Speichern, Sammelbuch, Klänge.

### Klasse 1 bis 4 (23.12.2026)

Gleiche Spielweise, eigene Karten und Zahlen je Klasse: 1 nur Plus und Minus bis 20, 2 bis 100 mit erstem Teilen, 3 bis etwa 450, 4 bis etwa 2400. Bots gewinnen bei 60 / 80 / 95 % richtigem Rechnen in Klasse 1 zu 91 / 100 / 100 %, in Klasse 2 zu 61 / 99 / 100 %, in Klasse 3 zu 27 / 89 / 100 %, in Klasse 4 zu 11 / 67 / 99 %. Mit Kindern unerprobt.

### Klasse 7 und 8: Gleichungen (23.12.2026)

Statt der Grummelzahl trägt jedes Gegenüber eine Gleichung. Karten formen beide Seiten um (Zahl dazu oder weg, teilen, in Klasse 8 auch x sammeln), getippt wird die neue Zahl, gelöst ist, wenn x allein steht. Klasse 7: `ax + b = d` mit negativen Zahlen, Klasse 8 ab dem zweiten Stockwerk mit x auf beiden Seiten. Schutzkarten üben Vorzeichen, Prozent, Wurzeln und Klammern. Code: `packages/abenteuer/src/equation.ts`. Bots bei 60 / 80 / 95 % richtigem Rechnen: Klasse 7 gewinnt 77 / 99 / 100 %, Klasse 8 35 / 89 / 100 %. Offen: binomische Formeln und Gleichungssysteme (Klasse 8), Erprobung mit Kindern.

### Klasse 9 und 10 (24.12.2026)

Gleiche Spielregel, andere Umformungen. Klasse 9: `x² + 2px = r` wird mit „+ Ergänzung“ zum Quadrat, „√“ macht daraus `x + p = ±s`, eine Zahlkarte liefert die größere Lösung. Klasse 10: `k · b^(x+c) = m` mit Teilen, „log“ und gegebenenfalls einer Zahlkarte, Basen 2, 3 und 10 zum Kopfrechnen. Code: `packages/abenteuer/src/higher.ts`. Bots bei 60 / 80 / 95 % richtigem Rechnen: Klasse 9 gewinnt 81 / 100 / 100 %, Klasse 10 43 / 93 / 100 %. Offen: Parabeln als Bild, beide Lösungen abfragen.

### Klasse 11 bis 13 (24.12.2026)

Eigene Regeln, ohne Vorgabe aus dem Unterricht festgelegt. Klasse 11: Bei einer Parabel die Stelle mit waagrechter Tangente finden (Ableiten, Zahlkarte, Teilen). Klasse 12: ein bestimmtes Integral mit ganzzahliger Stammfunktion (Aufleiten, obere Grenze einsetzen, ab Stockwerk 2 auch den unteren Wert abziehen). Klasse 13: die Länge von k · (x|y|z) (Quadrate addieren, Wurzel, vervielfachen). Bots bei 60 % richtigem Rechnen gewinnen 88 / 95 / 92 %, bei 80 und 95 % immer. Offen: Extrema mit Grad 3, Flächen zwischen Graphen, Skalarprodukt und Geraden als eigene Gegenüber, Erprobung mit Schülern, ob die Stufen dem Kursplan entsprechen.

## Aufladen durch Aufgaben (23.12.2026)

Einstellung „Tatendrang: Durch Aufgaben laden“, nur für den Weg zum Drachenei (nicht für den Turm der Eule). Regel: 2 Tatendrang je Runde plus bis zu zwei Aufgaben (leicht +1, knifflig +2). Baustein: `packages/engine/src/recharge.ts`; Balance: `BALANCE.recharge` in `packages/abenteuer/src/balance.ts`. Gemessen mit Bots, die immer „knifflig“ wählen und dort 10 Punkte seltener treffen: 50 % / 70 % / 90 % Trefferquote → 17 % / 63 % / 91 % gewonnene Läufe allein, zu zweit 12 % / 65 % / 89 %.

### Zeichenaufgaben (23.12.2026)

Beim Aufladen gibt es als dritte Wahl eine Zeichenaufgabe (+2): Uhr, Rechteck, Winkel, Bruchkreis oder Säulen frei zeichnen, die Musterlösung ansehen und sich selbst bewerten. Die Zeichnung bleibt auf dem Gerät. Selbst bewertete Aufgaben zählen nicht zu den Lernergebnissen. Code: `packages/engine/src/drawing-tasks.ts`, `packages/games/dragon-egg/src/ui/DrawTask.tsx`. In VR gibt es keine Zeichenfläche.

