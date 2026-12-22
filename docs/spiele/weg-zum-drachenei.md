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

Spielbar als Entwurf unter `#/neu/dragon-egg` (Spiel `packages/games/dragon-egg`, noch nicht in Bibliothek und Lobby).

- **Bühne** (`packages/buehne2d/src/react/`): Gegenüber mit Zettel und Grummel-Balken, Bären mit Mut-Balken; Zahlen, Funken, Wackeln; Tipp auf die Bühne überspringt die Wiedergabe. Hochkant stehen die Gegenüber oben, die Gruppe unten.
- **Darstellung:** Papier oder 3D, jederzeit umschaltbar, je Gerät gemerkt; three.js wird erst für 3D geladen, ohne WebGL bleibt es beim Papiertheater. Bei reduzierter Bewegung wird nichts abgespielt, die Zeile unter der Bühne sagt, was die Gegenüber getan haben.
- **Koop:** Die Hände aller liegen offen, dazu Mut, Tatendrang, Honig und „fertig“ bzw. „setzt aus“. An einem Gerät wechselt man über den Namen.
- **Bedienung:** Karte wählen, bei Bedarf das Ziel; Escape bzw. B bricht ab.
- **Offen:** Online erst, wenn `draft` entfällt (Server, VR-Katalog); Klänge, Wappen, Belohnungswahl und Lauf folgen ab E3.
