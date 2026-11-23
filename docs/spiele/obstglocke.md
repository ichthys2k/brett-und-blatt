# Obstglocke (Halli-Galli-artig, eigene Fassung)

*Issue [#773](https://github.com/ichthys2k/brett-und-blatt/issues/773). Reaktionsspiel für 2–6 Spieler ab etwa 6 Jahren. Reihum deckt jeder eine Karte mit Obst auf. Liegt von einer Sorte genau die Zielzahl offen, haut man auf die Glocke. Wer zuerst läutet, bekommt alle offenen Karten. Wer falsch läutet, zahlt.*

> **Name und Herkunft:** eigene Fassung in der Art von „Halli Galli“ (Haim Shafir, 1990, Amigo; „Halli Galli“ ist eine Marke). Nach der Regel des Projekts gibt es keinen Nachbau eines Verlagsspiels: Name, Kartenbild, Sorten und Glocke sind eigen, dazu eine eigene Kernregel (wechselnde Zielzahl, siehe unten). Übernommen ist nur die Mechanik: reihum aufdecken, gleichzeitig läuten, wenn eine Summe stimmt. Name **„Obstglocke“** (von Cornelius gewählt 23.11.2026), id `fruit-bell`, Klassenpräfix `og-`. Recherche 23.11.2026.

| Steckbrief | |
|---|---|
| Spieler | 2–6 (Standard 4), Bots füllen auf |
| Dauer | 5–15 Minuten |
| Modi | Allein gegen Bots, geteilter Bildschirm am Tablet (2–4, jeder mit eigener Glocke), online |
| Muster | gleichzeitig (Echtzeit) mit reihum laufendem Aufdecken; verdeckt sind nur die Nachziehstapel |
| Bausteine | vorhanden: Echtzeit-Muster aus Kartenblitz und Fix gefunden! (`stillValid`/`tooLate`, Bot-`delayMs`, `humanSeats` für den geteilten Bildschirm, `locked`-Sperre), `systemDelayMs` (Taktgeber wie Enten-Rallye), `SeatRing`, `CardInspect`; neu: Obstkarte (SVG), Glocke als großer Knopf mit Anschlag-Animation |
| Aufwand | Regeln S, Oberfläche M, Bot S |
| Ordner | `packages/games/fruit-bell` |
| Anlegen | `corepack pnpm neues-spiel fruit-bell "Obstglocke"`, danach `corepack pnpm install`; bis zur Freigabe `draft: true` |

## Recherche: Regeln des Vorbilds

Aus Händler- und Verlagsangaben und Spieleverzeichnissen (Quellen unten). Die Regelhefte selbst (Amigo-PDF, Regelseiten) waren aus der Cloud-Sitzung nicht erreichbar. Was hier mit *(prüfen)* markiert ist, kommt aus dem allgemeinen Kenntnisstand und muss beim Bau gegen eine Anleitung abgeglichen werden.

- **Material:** 56 Karten und eine Glocke. Jede Karte zeigt eine von vier Obstsorten in der Anzahl 1 bis 5 (Erdbeeren, Bananen, Limetten, Pflaumen). Je Sorte 14 Karten, üblich verteilt als 5 × eins, 3 × zwei, 3 × drei, 2 × vier, 1 × fünf *(prüfen)*.
- **Austeilen:** Alle Karten werden verdeckt gleichmäßig verteilt. Jeder hält seinen Stapel verdeckt.
- **Aufdecken:** Reihum (im Uhrzeigersinn) deckt jeder die oberste Karte seines Stapels auf und legt sie offen auf seinen eigenen Ablagestapel. Sichtbar ist von jedem Spieler nur die oberste offene Karte.
- **Läuten:** Liegen auf allen sichtbaren Karten zusammen **genau fünf** Früchte einer Sorte, darf jeder sofort auf die Glocke schlagen. Wer zuerst läutet, bekommt **alle offenen Karten** und schiebt sie unter seinen verdeckten Stapel. Dann geht das Aufdecken weiter.
- **Falsch geläutet:** Wer läutet, obwohl keine Sorte genau fünf hat, gibt **jedem Mitspieler eine Karte**.
- **Keine Karten mehr:** Je nach Ausgabe scheidet man sofort aus, oder man spielt weiter (darf läuten), bis auch der eigene offene Stapel weg ist.
- **Ende:** Wer zuletzt noch Karten hat, gewinnt. Bei Zeitbegrenzung gewinnen die meisten Karten.
- **Ableger:** *Twist* läutet zusätzlich bei fünf Karten gleicher Farbe; *Junior* (auch „Circus“) läutet bei zwei Clowns gleicher Farbe, 2–4 Spieler; *Extreme* (2010) und *Party* sind weitere Ausgaben.

**Was das Spiel ausmacht:** Es gibt keine Entscheidung beim Aufdecken. Der Reiz liegt in Kopfrechnen unter Zeitdruck, im Mitzählen über mehrere Karten und in der Angst vor dem Fehlalarm. Am echten Tisch kommt noch die Hektik der Hand an der Glocke dazu. Diese Hektik muss digital über Klang, Anschlag-Animation und eine klare Sieger-Anzeige entstehen.

## Regeln von Obstglocke

### Grundspiel

- **Karten:** 4 Sorten aus dem Markt (Arbeitsvorschlag: 🍎 Äpfel, 🍐 Birnen, 🍇 Trauben, 🥕 Möhren; eigene SVG-Zeichnung im Tavernen-Stil, je Sorte eigene Form und Farbe, damit Farbenblinde sie unterscheiden). Je Sorte 14 Karten mit 1–5 Stück in der oben genannten Verteilung, zusammen 56. Bei 5–6 Spielern dasselbe Deck, der Rest bei ungleicher Teilung geht reihum an die ersten Plätze.
- **Ablauf** wie oben: reihum aufdecken, alle läuten gleichzeitig.
- **Zielzahl:** Standard 5.
- **Treffer:** Wer richtig läutet, bekommt alle offenen Karten unter seinen Stapel.
- **Fehlalarm** (Option „Strafe“):
  - *Karte an jeden* (wie im Vorbild, Standard ab 8 Jahren).
  - *Eine Karte in die Mitte* (milder): Sie geht an den nächsten richtigen Läuter.
  - *Sperre* (Kinder): Man darf nicht läuten, bis die nächste Karte liegt (Muster `locked` aus Fix gefunden!). Kein Kartenverlust.
- **Leer:** Wer nichts mehr aufdecken kann, wird beim Aufdecken übersprungen. Er darf aber weiter läuten, solange seine offene Karte noch liegt (die freundlichere Ausgabe). Geht diese Karte weg, scheidet er aus.
- **Ende:** Es bleibt einer mit Karten übrig, oder die Spieldauer ist erreicht (Option). Dann gewinnen die meisten Karten.
- **Stillstand:** Haben alle übrigen Spieler keinen verdeckten Stapel mehr, werden die offenen Stapel (ohne die oberste Karte) gemischt und gehen an ihre Besitzer zurück.

### Eigene Kernregel: die Obstglocke läutet nicht immer bei fünf

Damit es kein Nachbau ist, aber das Grundspiel trotzdem zuerst kommt:

- **Option „Zielzahl“:** *fest 5* (Standard, entspricht dem Vorbild) oder *Marktschild*. Beim Marktschild steht in der Mitte ein Schild mit der aktuellen Zielzahl (4–9). Nach jedem richtigen Läuten wird ein neues Schild aufgedeckt (Seed-Rng). Bei Zielzahlen über 5 braucht man mehr Karten und zählt länger. Das ist das eigene Spielgefühl. Zugleich ist es eine Kopfrechenübung für die Mathe-Ecke (Kl. 1–3).
- **Option „Marktschreier“ (Erweiterung, eigene Idee):** Unter den Karten sind 4 Sonderkarten.
  - *Ausverkauft!* streicht eine Sorte für diese Runde. Ihre Früchte zählen nicht.
  - *Doppelt!* verdoppelt eine Sorte.
  Die Sonderkarte bleibt sichtbar, bis jemand läutet. Erst ab Stufe „Profi“, nicht im Grundspiel.
- **Option „Paarglocke“ (für die Kleinsten):** Man läutet, wenn zwei sichtbare Karten genau gleich sind (gleiche Sorte, gleiche Anzahl). Das ist kein Zählen, nur Vergleichen. Junior-Gedanke, aber eigene Regel, keine Clowns.

### Optionen (Übersicht)

| Option | Werte | Standard |
|---|---|---|
| Aufdecken | *Im Takt* (automatisch), *Selbst* (jeder tippt, Zeitlimit) | Im Takt |
| Tempo (nur „Im Takt“) | gemütlich 2,5 s · normal 1,6 s · flott 1,0 s je Karte | normal |
| Zielzahl | fest 5 · Marktschild | fest 5 |
| Strafe | Karte an jeden · Karte in die Mitte · Sperre | Karte an jeden |
| Spieldauer | bis einer übrig · 100 Karten aufgedeckt · 200 Karten aufgedeckt | 100 Karten |
| Marktschreier | aus · an | aus |
| Paarglocke | aus · an (ersetzt das Zählen) | aus |

Die Spieldauer wird in **aufgedeckten Karten** gemessen, nicht in Sekunden. So bleibt der Zustand reines JSON ohne Uhr. Eine Partie „bis einer übrig“ kann lange dauern, das Vorbild ist berüchtigt dafür. Deshalb ist die Kartenbegrenzung der Standard.

## Spielmodell

- **Muster:** `simultaneous`. `currentPlayers` liefert alle Plätze, die läuten dürfen, also nicht gesperrt und noch nicht ausgeschieden.
- **Züge:**
  - `{ type: 'ring', seen: number }`. `seen` ist der Zähler der zuletzt gesehenen Aufdeck-Aktion (`flips`).
  - `{ type: 'flip' }`, nur in „Selbst“ und nur für den Platz, der dran ist.
  - `{ type: 'ready' }` zwischen Durchgängen, falls eine Serie gespielt wird.
- **Aufdecken im Takt:** ein Systemzug über `GameModule.systemDelayMs(state)`, wie die Strömung der Enten-Rallye. Die Spielleitung deckt alle *n* ms für den nächsten Platz auf, auch für Menschen. Damit hängt die Partie nie an einem trödelnden Spieler, online ist es fair, und Kinder müssen nur aufpassen. Nach einem Läuten gibt es eine Pause von etwa 1,2 s, damit alle sehen, wer gewonnen hat.
- **Aufdecken „Selbst“:** Der Platz, der dran ist, hat zusätzlich `flip`. Ein Zeitlimit (vorhandene Uhren) zieht nach 4 s automatisch auf.
- **Gleichzeitiges Läuten, wer war zuerst?**
  - Online entscheidet die Reihenfolge am Server, wie bei Kartenblitz. Der erste gültige `ring` gewinnt. Ein zweiter `ring` mit demselben `seen` ist nach dem Treffer nicht mehr gültig. `stillValid` meldet `tooLate` („Zu spät – jemand war schneller.“), das kostet **keine** Strafe.
  - **Gnadenfenster:** Ein `ring` mit `seen = flips − 1` wird gegen den Stand *vor* der letzten Karte geprüft (der Zustand merkt sich dafür `prevHit: boolean`). Wer im letzten Moment richtig gesehen hat, wird nicht bestraft, nur weil gerade eine neue Karte kam. War der alte Stand richtig, gilt der Treffer. War er falsch und der neue richtig, gilt der Treffer auch. Älter als eine Karte heißt `tooLate`.
- **Zustand:** je Platz `down: Card[]` (verdeckt) und `up: Card[]` (offen, oberste sichtbar), dazu `turn`, `flips`, `target`, `prevHit`, `locked: SeatId[]`, `pot` (Strafkarten in der Mitte), `out: SeatId[]`, `rng`.
- **Sicht:** `privateViews: false` (geteilter Bildschirm). Offen sind die obersten offenen Karten, Stapelgrößen, Zielzahl und Sperren. Verdeckt sind die Reihenfolge der verdeckten Stapel und `rng` (wird genullt). `sampleHidden` mischt die fehlenden Karten neu auf die verdeckten Stapel, gemäß den bekannten Größen.
- **Zugtexte** (`src/describe.ts`): „Glocke läuten“, „Karte aufdecken“, „Bereit“.
- **Ergebnis:** Rangfolge nach Ausscheiden (später ausgeschieden = besser) bzw. nach Kartenzahl.

## Bot „Krämer“ (Plan: „Marktfrau“)

Rein reaktiv. `delayMs` liefert die Reaktionszeit, gemessen ab der Karte, die den Treffer erzeugt hat:

| Stufe | Reaktion | Fehler |
|---|---|---|
| leicht | 1,6–2,6 s | übersieht 20 % der Treffer, Fehlalarm bei 4 oder 6 in 5 % der Fälle |
| mittel | 0,9–1,5 s | übersieht 5 %, Fehlalarm 2 % |
| schwer | 0,55–0,9 s | kein Fehlalarm |

Bei Zielzahl über 5 oder vielen Plätzen wächst die Zeit (etwa +120 ms je sichtbarer Karte über 3), weil er länger zählen muss. Das hält Menschen im Spiel. Wichtig: Ein geparkter Bot-Zug mit veraltetem `seen` darf nach einer neuen Karte nicht als Fehlalarm zählen. Die Gnadenregel und `tooLate` decken das ab. Beim Bau prüfen, wie die Session geparkte Züge bei Zustandswechsel neu anfragt (`session.ts`, `delayMs`).

Tipp-Knopf: hier sinnlos. Im Spiel zeigt die Hilfe stattdessen nur „Zähl die 🍎“ als Lernhilfe, auf Stufe „gemütlich“ abschaltbar.

## Oberfläche

- **Tisch:** `SeatRing` mit 2–6 Plätzen. An jedem Platz der verdeckte Stapel (Größe als Zahl) und die oberste offene Karte groß. In der Mitte die **Glocke** (SVG, goldene Marktglocke am Holzgalgen), daneben das Marktschild mit der Zielzahl.
- **Läuten:** Die ganze Glocke ist Trefferfläche (mindestens 30 % der kurzen Seite). Taste Leertaste oder Enter, am Controller **A**. Bei „Selbst“ deckt die Taste ↓ bzw. das Steuerkreuz auf; der Fokus liegt immer auf der Glocke. Das erfüllt die Pflicht „mit Steuerkreuz und A spielbar“; Zeile in `controllerGrades.json`.
- **Rückmeldung:**
  - Treffer: Glocke schwingt, eine Hand mit der Farbe des Läuters erscheint, die offenen Karten fliegen zu seinem Stapel, und die gezählte Sorte leuchtet auf allen Karten kurz auf. Daraus lernt man, *warum* es richtig war.
  - Fehlalarm: Glocke scheppert dumpf, die gezählte Lage wird eingeblendet („🍎 4 – knapp daneben“), Strafkarten fliegen.
- **Neue Karte:** kurzes Umklappen (≤ 200 ms), damit das Tempo spürbar bleibt, aber nichts verdeckt.
- **Geteilter Bildschirm (2–4 an einem Tablet):** wie Fix gefunden!/Kartenblitz über `humanSeats`. Jeder Mensch hat in seiner Ecke eine **eigene Glocke**, gedreht zur Tischkante; die Karten liegen in der Mitte. Mehrfingerbedienung über `pointerId`. Am echten Tisch ist das das schönste Erlebnis und sehr wichtig für die Familie.
- **Großansicht:** Karten über `CardInspect`; im laufenden Spiel kaum gebraucht, aber für die Anleitung.
- **Barrierefreiheit:** Sorten durch Form *und* Farbe unterscheidbar. Option „ruhige Karten“ ordnet die Früchte immer im gleichen Raster an (Würfelbild), sonst verstreut. Das Würfelbild ist Standard für Kinder. Bildschirmleser: Zugtext der Glocke und eine Ansage der neuen Karte („Mia: drei Birnen“) über `aria-live`.
- **Klänge** (Auswahl durch Cornelius, `gameUi.sounds`): Glocke richtig, Fehlalarm (dumpf), Karte umdrehen (`karte-ziehen`), Karten einsammeln (`mischen`), Sieg. Für die Glocke braucht es einen neuen Klang. Playlist „Spielabend“.

## Hot-Seat und Online

- **Hot-Seat:** nur als geteilter Bildschirm (wie Kartenblitz). Reihum-Weitergeben passt nicht zu einem Reaktionsspiel.
- **Online:** Eintrag in `apps/server/src/games.ts` und `apps/server/package.json`. Ein eigener Systemzug-Takt braucht keine neue Engine-Funktion, `systemDelayMs` gibt es. Die Latenz ist der Schwachpunkt: Bei 80 ms gegen 30 ms Ping gewinnt der Schnellere öfter. Bei Kartenblitz ist das hingenommen; hier fällt es stärker auf. Erste Fassung: Server-Reihenfolge mit Gnadenfenster. Später, falls es stört, könnte der Server die Ankunftszeit gegen die Sendezeit der Karte je Verbindung ausgleichen. Dafür wäre eine Protokoll-Erweiterung nötig (eigenes Issue, nicht im ersten Schritt).
- **VR-App:** Eintrag in `apps/xr/src/catalog.ts`. Ohne eigenen 3D-Tisch erscheint das Spiel auf der Spieltafel; eine echte Glocke zum Draufhauen wäre ein schöner späterer Ausbau.
- **Klassen-Modus:** eher nein; eine Glocke für 30 ist Chaos. Höchstens 6.

## Etappen

1. **M1 – Regeln:** Deck, Aufdecken im Takt, Läuten, die drei Strafen, Ausscheiden, Ende nach Kartenzahl. Tests und `gameContractChecks`.
2. **M2 – Oberfläche:** Tisch mit `SeatRing`, Glocke, Karten-SVG, Animationen, Tastatur und Controller.
3. **M3 – Bot und Online:** „Marktfrau“ mit `delayMs`, Server-Eintrag, Zugtexte, VR-Katalog, Gnadenfenster, `tooLate`.
4. **M4 – Geteilter Bildschirm** mit Glocken je Ecke.
5. **M5 – eigene Kernregel:** Marktschild und Paarglocke, danach Marktschreier.
6. **M6 – Feinschliff:** Klänge nach Auswahl, Wappen und gemaltes Kartenbild nach Stilbibel (#306), Bildschirmfotos.

## Tests

- **Deck:** 56 Karten, je Sorte 14, Anzahlen wie festgelegt.
- **Treffer-Erkennung:** genau Zielzahl → Treffer; 4 oder 6 → kein Treffer; mehrere Sorten gleichzeitig; Marktschreier „Ausverkauft“ und „Doppelt“.
- **Wettlauf:** zwei `ring` mit demselben `seen`, nur der erste gewinnt, der zweite bekommt `tooLate` ohne Strafe. Gnadenfenster mit `seen = flips − 1` richtig und falsch.
- **Strafen:** Karte an jeden, auch wenn man weniger Karten hat als Mitspieler; Topf; Sperre bis zur nächsten Karte; alle gesperrt → alle frei.
- **Ausscheiden:** leerer Stapel wird übersprungen; ausscheiden, wenn die offene Karte weg ist; Ende bei einem Übrigen und nach Kartenzahl; Stillstandsregel.
- **Takt:** `systemDelayMs` liefert das Tempo, nach einem Treffer die Pause.
- `gameContractChecks` (Geheimnis: nur Stapelreihenfolge verdeckt, `sampleHidden`), Prüfstand mit allen Optionen, Bot gegen Zufall (Zufall läutet ständig falsch und verliert), Rauchtest, `controller-audit`.

## Offene Punkte (Cornelius)

- Obstsorten bzw. Motiv: Markt (Äpfel, Birnen, Trauben, Möhren) oder ganz anders (Tiere, Bibel-Paket wie bei Fix gefunden!).
- ✅ Standard-Strafe: „Karte an jeden“ (Cornelius, 23.11.2026); „Sperre“ bleibt Option für Kinder.
- Soll die eigene Kernregel (Marktschild) der Standard werden oder Option bleiben?
- Glockenklang aussuchen (neuer Klang nötig).

## Umsetzung (23.11.2026)

Gebaut sind M1–M5 ohne „Marktschreier“ und ohne „Aufdecken: Selbst“, also immer im Takt. Abweichungen vom Plan:

- **Takt und Läuten:** `currentPlayers` nennt die Plätze nur bei einem Treffer; Läuten ohne Treffer geht über den Selbstaufruf (`SELF_CALL_MOVE_TYPES` in der Engine, wie „Mau!“). Dadurch fragt die Spielleitung Bots nur bei einem Treffer, und ihre Bedenkpause ist die Reaktionszeit. Ein „Übersehen“ ist eine lange Pause, die die nächste Karte überholt. Darum läutet der Bot nie falsch.
- **Gnadenfenster** wie geplant über `epoch`, `lastChange` und `prevHit`.
- **Spieldauer** „bis einer übrig“ hat eine Notbremse von 600 Karten (`MAX_FLIPS`), sonst liefe eine Partie ohne Läuten endlos.
- **Strafe:** Eine Strafkarte kommt zuerst vom verdeckten Stapel, sonst von unten aus dem offenen. Ein Läuter ohne Karten zahlt nichts.
- **Oberfläche:** Statt `SeatRing` eine eigene Reihe der Plätze mit oberster Karte, darunter die Glocke. Am Tablet liegen die Glocken oben gedreht und unten. Die Früchte stehen wie Würfelaugen. Die letzte Meldung gilt bis zur nächsten Karte (`last.epoch`).
- **Bot:** „Krämer“ (Porträt aus dem Marktplatz) statt „Marktfrau“, bis ein eigenes Porträt gemalt ist.
- **Klänge vorläufig:** Treffer `ansage-glocke`, Fehlalarm `kein-paar`, Karte `karte-umdrehen`, Stillstand `mischen`.
- **Offen:** Wappen (`WITHOUT_CREST`), eigenes Bot-Porträt, Klangauswahl, „Marktschreier“, „Aufdecken: Selbst“, Ausgleich der Latenz online.

## Quellen

- Händlerangaben zu Material und Regeln: [Kaufland](https://www.kaufland.de/product/4149729/), [ebook.de (Ausgabe Shafir)](https://www.ebook.de/de/product/1327498/haim_shafir_halli_galli.html), [Rossmann](https://www.rossmann.de/de/baby-und-spielzeug-amigo-halli-galli-kartenspiel/p/4007396017007), [Völkner (Twist)](https://www.voelkner.de/products/9025089/AMI02304-Halli-Galli-Twist-Reaktionsspiel-ab-7-Jahren.html)
- Verzeichnisse: [Board Game Directory](https://boardgame-directory.vercel.app/games/2944), [BoardGameGeek (Ausgaben)](https://boardgamegeek.com/boardgameversion/61654), [Board Game Bliss (Junior/Circus)](https://boardgamebliss.com/products/halli-galli-junior)
- Regelheft des Verlags (aus der Sitzung nicht erreichbar, beim Bau lesen): [Amigo-Regel 01700](https://blog.amigo-spiele.de/content/ap/rule/01700-NL-AmigoRule.pdf)
