# Zehn Stufen (Phase-10-artig) – Recherche und Plan

*Rommé-Kartenspiel für 2–6 Spieler: Jeder arbeitet sich über zehn Stufen nach oben. Jede Stufe verlangt eine bestimmte Auslage (Drillinge, Folgen, Karten einer Farbe …). Wer zuerst die zehnte Stufe schafft, gewinnt.*

> **Name:** „Phase 10“ ist eine Marke von Mattel (erfunden 1982 von Kenneth R. Johnson, zuerst bei Fundex, seit 2010 bei Mattel). Wie bei Eins!, Würfelblock, Kartenblitz und Tiefflug bekommt das Spiel einen **eigenen Namen**. Name **„Zehn Stufen“**, id `ten-stages` (von Cornelius gewählt 22.11.2026). Spielregeln sind nicht urheberrechtlich geschützt; Name, Kartengestaltung und Anleitungstext schon. Die Grundidee stammt aus dem viel älteren **Contract Rummy** (Shanghai-Rommé, Kontrakt-Rommé, seit den 1930er Jahren), bei dem jede Runde eine feste Auslage verlangt.

| Steckbrief | |
|---|---|
| Spieler | 2–6 (Original 2–6; Hot-Seat und online bis 6) |
| Dauer | 45–90 min für zehn Stufen; Kurzfassung (5 Stufen) etwa 20–30 min |
| Modi | Solo gegen Bots, Hot-Seat, online |
| Muster | verdeckt (Handkarten, Nachziehstapel), Zug um Zug, mehrere Hände bis zum Sieg |
| Bausteine | eigene Zahlenkarten 1–12 in vier Farben mit Form, **Auslage-Kern** `src/melds.ts` (Satz/Folge/Farbe), Bauplatz, `RoundSummary` |
| Aufwand | Regeln M, Oberfläche L, Bot M |
| Ordner | `packages/games/ten-stages` |
| Etappe | umgesetzt 22.11.2026 (#700), Stand in Abschnitt 6 |

## 1. Recherche: das Original

### Material

- **108 Karten:** 96 Zahlenkarten 1–12 in vier Farben (je Farbe jede Zahl zweimal), **8 Joker** („Wild“), **4 Aussetzen** („Skip“). Dazu Merkkarten mit der Stufenliste.
- Ein Geber wird bestimmt, jeder bekommt **10 Karten** verdeckt. Rest ist der Nachziehstapel, die oberste Karte beginnt den Ablagestapel. Der Geberposten wandert jede Hand weiter.

### Die zehn Phasen des Originals

| Phase | Verlangt |
|---|---|
| 1 | 2 Drillinge |
| 2 | 1 Drilling + 1 Viererfolge |
| 3 | 1 Vierling + 1 Viererfolge |
| 4 | 1 Siebenerfolge |
| 5 | 1 Achterfolge |
| 6 | 1 Neunerfolge |
| 7 | 2 Vierlinge |
| 8 | 7 Karten einer Farbe |
| 9 | 1 Fünfling + 1 Zwilling |
| 10 | 1 Fünfling + 1 Drilling |

„Drilling“ = Satz gleicher Zahlen (Farbe egal); „Folge“ = aufsteigende Zahlen (Farbe egal, kein Umlauf 12→1); „Farbe“ = beliebige Zahlen einer Farbe.

### Zugablauf

1. **Ziehen:** eine Karte vom Nachziehstapel **oder** die oberste Ablagekarte. Ein abgelegtes Aussetzen darf nicht aufgenommen werden.
2. **Auslegen (einmal je Hand):** die *ganze* aktuelle Phase auf einmal offen vor sich auslegen. Man darf mehr Karten als verlangt auslegen (z. B. Folge länger als nötig, Satz größer).
3. **Anlegen („Hit“):** erst *nachdem* die eigene Phase in dieser Hand liegt, ab dem nächsten Zug (Quellen uneinig, ob schon im selben Zug) passende Karten an eigene **und fremde** Auslagen anlegen – beliebig viele, an beliebig viele Auslagen.
4. **Abwerfen:** eine Karte auf den Ablagestapel; damit endet der Zug.

### Joker und Aussetzen

- **Joker** ersetzt jede Zahl und jede Farbe. Liegt er einmal, darf er **nicht zurückgetauscht** werden. Eine Phase darf auch überwiegend aus Jokern bestehen; viele Hausregeln verlangen mindestens eine echte Karte je Gruppe.
- **Aussetzen** wird abgeworfen; der nächste Spieler (Masters: ein frei gewählter Spieler) setzt seinen nächsten Zug aus. Liegt ein Aussetzen als erste Ablagekarte, setzt der erste Spieler aus. Hausregel: niemand darf zweimal hintereinander ausgesetzt werden, solange andere noch nicht dran waren.
- Ist der erste offene Ablagestein ein Joker, darf der erste Spieler ihn nehmen.

### Ende der Hand und Wertung

- Die Hand endet, sobald jemand **„rausgeht“**: alle Handkarten los (durch Anlegen und den letzten Abwurf). Wer rausgeht, muss seine Phase gelegt haben.
- Wer seine Phase in dieser Hand gelegt hat, steigt eine Stufe auf; wer nicht, versucht dieselbe Phase in der nächsten Hand erneut.
- **Strafpunkte** für alle Karten, die noch auf der Hand sind: 1–9 je **5**, 10–12 je **10**, Aussetzen **15**, Joker **25** (Mattels neueres Blatt nennt die Joker nicht; ältere Fundex-Anleitungen und fast alle Sekundärquellen: 25).
- **Sieg:** Wer zuerst Phase 10 abschließt. Schaffen das mehrere in derselben Hand, gewinnt, wer **weniger Punkte** hat; bei erneutem Gleichstand Stichhand nur mit Phase 10.

### Strittige Punkte (Quellenvergleich)

| Frage | Varianten in den Quellen | Vorschlag Standard |
|---|---|---|
| Anlegen im selben Zug wie Auslegen? | erlaubt (Mattel) / erst nächster Zug (manche Fundex-Ausgaben) | erlaubt, Option |
| Joker-Wert | 25 / nicht genannt | 25 |
| Gruppe nur aus Jokern? | erlaubt / mind. eine echte Karte | mind. eine echte Karte je Gruppe, Option |
| Aussetzen gegen wen? | Nächster (Original) / frei wählbar (Masters) | frei wählbar, Option |
| Rausgehen durch Anlegen ohne Abwurf? | nein, letzter Zug ist Abwurf / ja | ja (ohne Pflichtabwurf), Option |
| Folgen mit Umlauf 12→1? | nein | nein |

## 2. Recherche: Ausgaben und Varianten

### Offizielle Ausgaben

- **Masters Edition** (Fundex/Mattel, „Masters Classic“): Nach dem Austeilen wählt jeder, welche *noch offene* Phase er versucht (beliebige Reihenfolge; jeder hakt auf eigenen Phasenkarten ab). Nur **2 Aussetzen**, Aussetzen trifft einen frei gewählten Spieler. **„Save“/Merkkarte:** einmal je Hand darf man statt abzuwerfen eine Karte verdeckt auf einen eigenen Merkplatz legen (das beendet den Zug) und sie später statt des Ziehens wieder aufnehmen (Quellen uneinig, ob höchstens eine Karte gleichzeitig dort liegt). Dauer 60–90 min.
- **Phase 10 Twist:** Spielbrett mit Figuren; jede geschaffte Phase rückt eine Figur vor. Felder zeigen die zu spielende Phase; **Twist-Felder** erlauben, eine Phase vom Twist-Stapel zu ziehen oder auf ein Nachbarfeld auszuweichen. Neue Phasentypen, u. a. **Farbfolgen** und **neun Karten einer Farbe**. Quellen widersprechen sich bei Details (Rückschritt bei Misserfolg, doppelte Bewegung).
- **Phase 10 Würfelspiel (Dice):** 10 Würfel (Zahlen und Joker), bis zu drei Würfe mit Halten wie beim Würfelblock. Phasen wie im Kartenspiel, u. a. mit Farbanforderungen; Punkte nach Augensumme der verwendeten Würfel, Joker 0. Misslungene Phase wird im nächsten Zug wiederholt.
- **Phase 10 Strategy / Brettspiel:** Brett mit Phasenleiste, Phase wird über Würfel oder Felder bestimmt; deutsche Regeln auf spielregeln.de. Wenig belastbare Quellen.
- **Phase 10 Junior / Kids:** Tiere, Gegenstände und Farben statt Zahlen; jeder hat **12 Phasenplättchen**, gewonnen hat, wer zuerst 10 davon umdreht; jede Phase verlangt **vier passende Karten** (gleiches Symbol, gleiche Farbe …).
- **40th Anniversary (2022):** Originalregeln, neue Gestaltung.

### Bekannte Varianten (u. a. pagat.com „Phase 10 Variations“ und „10 Phases“)

- **Zehn feste Hände:** Es werden genau zehn Hände gespielt, alle steigen jede Hand auf; wer die Phase nicht schafft, bekommt Strafpunkte (z. B. 50) – feste Spieldauer.
- **Kurzspiel:** nur die geraden oder nur die ungeraden Phasen (5 Stufen).
- **Beliebige Reihenfolge / angesagte Phasen:** wie Masters; Variante „angesagt“: erst beim Auslegen sagt man, welche Phase es ist.
- **Super-Joker / Super-Aussetzen:** je eine Karte mit Zusatzwirkung (Super-Aussetzen lässt den Getroffenen zwei Züge aussetzen; Super-Joker darf getauscht werden).
- **Joker als Aussetzen:** ein Joker darf auch als Aussetzen abgeworfen werden.
- **Farbige Joker (Mixed-up Masters):** Joker gelten nur in ihrer Farbe.
- **Weitere Phasentypen** aus Twist, Masters und Hausregeln: **gerade/ungerade Karten** (z. B. 8 gerade), **Farbfolge** (Folge in einer Farbe), **Summenphasen** (Karten mit Summe ≥ 50), **Zwillinge** (3 Paare), **Farbe + Satz** (Drilling einer Farbe).
- **Zufällige Phasenliste:** Jede Partie zieht zehn Phasen aus einem großen Katalog, geordnet nach Schwierigkeit.
- **Partnerspiel:** zu viert in zwei Paaren; Partner dürfen an die Auslage des anderen anlegen, gewonnen hat das Paar, dessen beide Spieler Phase 10 schaffen.

## 3. Vorschlag für Brett & Blatt

### Eigene Fassung (Kernregel)

Das Projekt baut keine Verlagsspiele nach (eigene Namen, eigene Kernregel, `offene-plaene.md`). Vorschlag:

1. **Eigener Name und eigene Gestaltung:** Zahlenkarten 1–12 in den vier Projektfarben (Form + Farbe, lesbar ohne Farbsehen), Joker als „Leiter“-Symbol, Aussetzen als „Pause“-Symbol.
2. **Eigene Stufenlisten statt der einen Originalliste:** Das Spiel arbeitet mit einem **Katalog von Auslage-Bausteinen** (Satz n, Folge n, Farbe n, Farbfolge n, gerade/ungerade n, Paare). Daraus entstehen benannte Leitern:
   - **„Familienleiter“** (Standard): zehn eigene Stufen mit sanftem Anstieg, nicht deckungsgleich mit dem Original (z. B. 1: Drilling + Paar + Paar, 2: Viererfolge + Drilling, …, 10: Fünfling + Farbfolge 4). Wird beim Bau mit dem Bot durchgemessen, sodass jede Stufe im Mittel etwas schwerer ist (Prüfstand meldet die Erfolgsquote je Stufe).
   - **„Kurze Leiter“**: 5 Stufen.
   - **„Bunte Leiter“**: mit Farbfolgen und gerade/ungerade.
   - **„Zufallsleiter“**: zehn Stufen je Partie aus dem Katalog, nach gemessener Schwierigkeit sortiert (Seed-Rng, also online reproduzierbar).
   - **„Klassische Zehn“**: die zehn Phasen des Originals als wählbare Leiter (entschieden 22.11.2026); Standard bleibt die Familienleiter.
3. **Wahlstufe** (Masters-Idee, nur als Option; Standard ist die feste Reihenfolge, entschieden 22.11.2026): Nach dem Austeilen wählt jeder eine noch offene Stufe.
4. **Merkplatz** (Option): einmal je Hand eine Karte zurücklegen statt abwerfen.

### Optionen in der Lobby

| Option | Werte | Standard |
|---|---|---|
| `ladder` | `family`, `short`, `colorful`, `random`, `classic` | `family` |
| `order` | `fixed` (Reihenfolge), `choose` (Wahlstufe) | `fixed` |
| `length` | `toFinish` (bis jemand fertig ist), `tenHands` (feste zehn Hände, Strafpunkte bei Misserfolg) | `toFinish` |
| `skipTarget` | `next`, `choose` | `choose` |
| `hitSameTurn` | an/aus | an |
| `realCardPerGroup` | an/aus | an |
| `saveSlot` | an/aus | aus |
| `skipCount` | 2 / 4 | 4 |
| `jokerAsSkip` | an/aus | aus |

`when` blendet abhängige Optionen aus (z. B. `skipTarget` nur bei Aussetzen > 0). Zeitlimits: Vorgaben wie bei Eins! (je Zug 30/60 s, Zeitablauf = Nachziehen und höchste Karte abwerfen).

### Spielmodell (`src/rules.ts`; Entwurf – umgesetzt siehe Abschnitt 6)

```ts
type Color = 0 | 1 | 2 | 3;
type Card = { id: number; kind: 'num'; value: number; color: Color } | { id: number; kind: 'joker' } | { id: number; kind: 'skip' };
type GroupKind = 'set' | 'run' | 'color' | 'colorRun' | 'parity' | 'pairs';
interface Requirement { kind: GroupKind; size: number; parity?: 'even' | 'odd' }
interface Meld { id: number; owner: number; req: Requirement; cards: { cardId: number; as?: { value?: number; color?: Color } }[] }
interface StageState {
  seats: number; options: …;
  deck: (Card | null)[];        // in der Sicht genullt
  discard: Card[];               // nur oberste Karte zählt für Züge
  hands: (Card[] | null)[];      // fremde Hände in der Sicht genullt (Anzahl bleibt sichtbar)
  stage: number[];               // erreichte Stufe je Platz (Index in die Leiter)
  chosen: (number | null)[];     // Wahlstufe dieser Hand
  laid: boolean[];               // Stufe in dieser Hand gelegt
  melds: Meld[];
  saved: (Card | null)[];        // Merkplatz, für andere verdeckt (nur „belegt“)
  skipped: number[];             // ausstehende Aussetzer je Platz
  turn: number; step: 'choose' | 'draw' | 'play'; dealer: number; hand: number;
  scores: number[]; history: HandSummary[]; ladder: Requirement[][]; rng: RngState | null;
}
```

**Züge:** `choose { stage }`, `drawDeck`, `drawDiscard`, `takeSaved`, `lay { groups: { req, cardIds, as? }[] }`, `hit { meldId, cardId, as? }`, `discard { cardId, skipTarget? }`, `save { cardId }`.

**Kern-Logik als reine, getestete Funktionen** (`src/melds.ts`), wiederverwendbar für späteres Rommé/Canasta:
- `fits(req, cards)`: ob Karten (mit Jokern) eine Gruppe bilden; bei Folgen ermittelt sie die Joker-Werte eindeutig (bei Mehrdeutigkeit wird die höchste Lage gewählt oder `as` vom Zug übernommen).
- `canExtend(meld, card)`: Anlegen an Sätze, beide Enden von Folgen (bis 1 bzw. 12), Farben.
- `solveStage(hand, requirements)`: Backtracking über höchstens 11 Karten; findet eine gültige Auslage oder meldet die fehlenden Karten (für Bot und Tipp).

**`legalMoves` und Zahl der Züge:** Auslagen können kombinatorisch viele sein. `legalMoves` liefert nur **kanonische** Auslagen: gleiche Karten (Farbe egal bei Satz/Folge) werden zusammengefasst, Joker werden in fester Reihenfolge eingesetzt, je Stufe höchstens eine Auslage je Wertekombination; `applyMove` akzeptiert jede gültige Auslage (Vertragsprüfung mit unerlaubten Proben). Die Oberfläche baut die Auslage selbst zusammen und prüft mit `fits`. **Zugtexte** (`src/describe.ts`): „Drilling 7 und Viererfolge 3–6 auslegen“, „Gelbe 9 an Folge von Anna anlegen“, „Aussetzen gegen Ben abwerfen“ – eindeutig je Zugliste.

**Geheimnisse:** `playerView` nullt Nachziehstapel, fremde Hände (nur Anzahl) und fremden Merkplatz (nur „belegt“) sowie `rng`. `sampleHidden` verteilt die unbekannten Karten (Gesamtblatt minus Sichtbares) zufällig auf Stapel, fremde Hände und Merkplätze – exakt, weil alles Unbekannte aus demselben Restblatt stammt.

**Ergebnis:** `result` nach der entscheidenden Hand: Rangfolge nach Stufe, dann nach Punkten (weniger ist besser); bei `tenHands` nur nach Punkten. Handabrechnung mit `RoundSummary` (wie Tiefflug, Würfelblock).

### Bot (`src/bots.ts`)

- **Leicht:** zieht vom Stapel, legt sofort aus, wenn `solveStage` gelingt, wirft die Karte ab, die am wenigsten zur Stufe beiträgt (Zufall bei Gleichstand), legt an, was passt.
- **Mittel:** Bewertungsfunktion „Abstand zur Stufe“ (fehlende Karten bei bester Teilauslage, Joker zählen voll); nimmt die Ablagekarte nur, wenn sie den Abstand verringert; wirft keine Karten ab, die der nächste Spieler sichtbar sammelt (aus dessen Ablage-Aufnahmen und Auslage geschätzt); Aussetzen gegen den Spieler, der am nächsten am Rausgehen oder am höchsten auf der Leiter ist.
- **Schwer:** zusätzlich Bestimmung über `sampleHidden` (einige Dutzend Ziehungen, wie bei Eins!) für Abwurf- und Aufnahme-Entscheidungen; hält Joker zurück, solange das Rausgehen nicht droht; zögert das Auslegen nicht hinaus, wenn ein Mitspieler kurz vor dem Rausgehen steht; Wahlstufe: wählt die Stufe mit dem kleinsten Abstand, bei Gleichstand die schwerste.
- Tipp-Knopf = schwerer Bot (1,5 s). Schrittweite in `apps/server/src/bots.ts` messen.

### Oberfläche (`src/ui/`)

- **Tisch:** `SeatRing` ab 3 Plätzen (`seatsAround`), Mitte mit Nachziehstapel, Ablage und (bei Wahlstufe) Stufenwahl. Jeder Sitz zeigt Kartenzahl, Stufe als kleine **Leiter** mit Sprosse, Aussetz-Marke, Merkplatz-Symbol.
- **Auslagen:** je Spieler eine Zeile mit seinen Gruppen (Satz als Stapel, Folge als gefächerte Reihe, Joker mit kleinem „wirkt als 7“). Bei wenig Platz werden fremde Auslagen eingeklappt und über `CardInspect` vergrößert.
- **Hand:** `CardFan` mit Sortierknöpfen (nach Zahl / nach Farbe) und frei ziehbarer Ordnung (`usePointerDrag`). Die eigene Stufe steht über der Hand als Schablone mit Fächern („Drilling ☐☐☐ · Viererfolge ☐☐☐☐“); Karten werden hineingezogen oder angetippt und füllen das nächste passende Fach. Knopf „Auslegen“ erst aktiv, wenn `fits` alle Fächer erfüllt; Knopf „Vorschlag“ füllt die Schablone mit `solveStage`.
- **Anlegen:** Karte antippen → passende Auslagen leuchten auf (`canExtend`), bei Folgen Wahl des Endes.
- **Steuerkreuz + A** (Pflicht, `controllerGrades.json`): Fokus wandert Hand → Schablone → Auslagen → Stapel; A legt die Karte ins fokussierte Ziel. Aktionsknöpfe tragen `bub-game-button`.
- **Klänge:** vorhandene Kartenklänge (ziehen, legen, mischen); „Stufe geschafft“ und „Rausgehen“ aus dem Katalog, neue nur nach Cornelius' Auswahl.
- CSS-Präfix `zst-`.

### Hot-Seat und Online

- Hot-Seat mit Übergabe-Schirm wie bei Eins! (verdeckte Hände).
- Online: Eintrag in `apps/server/src/games.ts` und `apps/server/package.json`; VR-App: `apps/xr/src/catalog.ts` mit Spieltafel-Zeilen; Spiel-Label `spiel: Zehn Stufen`.

### Tests

- `test/ten-stages.test.ts` mit `gameContractChecks` (ausgeführt).
- `test/melds.test.ts`: Sätze, Folgen mit Jokern an allen Stellen, keine Folge über 12, Farben, Farbfolgen, gerade/ungerade, Mindestens-eine-echte-Karte, Anlegen an beiden Enden, kein Rücktausch von Jokern.
- `test/regeln.test.ts`: Aussetzen (nicht aufnehmbar, erste Ablagekarte, Ziel wählbar), Anlegen erst nach eigener Auslage, Rausgehen, Wertung (5/10/15/25), Gleichstand bei Stufe 10, Wahlstufe, Merkplatz, zehn feste Hände.
- Prüfstand: Erfolgsquote je Stufe der Leitern (zum Abstimmen der Familienleiter), Bot-Stufen gegeneinander, Zeit je Bot-Zug.
- Rauchtest, `controller-audit`, Konsolen-Gesamtprobe.

## 4. Schritte

| Schritt | Inhalt | Aufwand |
|---|---|---|
| S1 | Auslage-Kern `melds.ts` mit Tests (`fits`, `canExtend`, `solveStage`) | M |
| S2 | Regeln, Sicht, `sampleHidden`, Zugtexte, Vertragsprüfungen; Leitern als Daten | M |
| S3 | Bots (leicht/mittel/schwer), Prüfstand mit Stufen-Erfolgsquote, Familienleiter abstimmen | M |
| S4 | Oberfläche: Tisch, Hand mit Schablone, Auslagen, Anlegen, Handabrechnung, Handy-Hochformat | L |
| S5 | Optionen Wahlstufe, Merkplatz, zehn feste Hände, Zufallsleiter | S |
| S6 | Server, VR-Katalog, Controller-Eignung, Klänge, Wappen/Bot-Porträt nach Stilbibel | S |
| Später | Partnerspiel zu viert; eigenes Würfelspiel mit Stufen (Bausteine aus Würfelblock); Junior-Fassung mit Bildkarten (Inhaltspakete); Leiter-Brett (Twist-Idee) | – |

## 5. Entscheidungen und offene Fragen

Entschieden von Cornelius am 22.11.2026:
1. Name **„Zehn Stufen“**, id `ten-stages`.
2. Die Originalliste gibt es als Leiter **„Klassische Zehn“**, daneben die eigenen Leitern; Standard ist die Familienleiter.
3. Standard ist die **feste Reihenfolge**; die Wahlstufe bleibt Option.

Umfang (22.11.2026, „Kannst du es einbauen?“): S1–S5 in einem Zug, S6 bis auf Wappen, Bot-Porträt und eigene Klänge.

## 6. Stand der Umsetzung (22.11.2026, #700)

Spiel `packages/games/ten-stages`, online eingetragen (`apps/server/src/games.ts`, `apps/server/package.json`), VR-Spieltafel (`apps/xr/src/catalog.ts`), Rubrik Kartenspiele (`apps/web/src/lib/rubriken.ts`), Controller-Eignung `direct` (`controllerGrades.json`).

**Dateien:** `src/cards.ts` (108 Karten mit festen ids: 0–95 Zahlen, 96–103 Joker, 104–107 Aussetzen; Strafpunkte, Namen, Sortierung), `src/melds.ts` (Auslage-Kern: `fits`, `checkStage`, `hitEnds`, `applyHit`, `analyzeStage` – wiederverwendbar für Rommé), `src/ladders.ts` (Leitern, Zufallsleiter), `src/rules.ts`, `src/describe.ts`, `src/bots.ts` (Bot „Leiterwirt“), `src/ui/` (CSS-Präfix `zst-`), `test/ten-stages.test.ts`.

**Umgesetzte Optionen:** `ladder` (family, classic, short, colorful, random), `order` (fixed, choose), `length` (finish, hands; nur bei fester Reihenfolge), `skipTarget` (choose, next), `saveSlot` (off, on).

**Feste Regeln statt weiterer Optionen** (hält die Vertragsprüfungen schlank; bei Bedarf später als Option):
- Anlegen ist schon im Zug des Auslegens erlaubt; Rausgehen auch durch Anlegen ohne Abwurf.
- Jede Gruppe braucht mindestens eine echte Karte; 4 Aussetzen; Joker sind nie Aussetzen.
- Bei Folgen kommen übrige Joker nach oben (sonst so weit es geht); angelegt wird an beiden Enden.
- Der Stapel wird je Hand **höchstens einmal** neu gemischt; wird er ein zweites Mal leer, endet die Hand ohne Gewinner (alle, die ausgelegt haben, steigen trotzdem auf).
- Eine Partie „bis jemand oben ist“ endet spätestens nach dreimal so vielen Händen wie Stufen; dann gewinnt, wer am höchsten steht.
- Gleichstand nach Stufen **und** Punkten: geteilter Sieg (keine Stichhand).
- Eine Karte auf dem Merkplatz zählt am Ende der Hand als Strafkarte, auch für den, der rausgegangen ist. Aussetzen können nicht gemerkt werden.
- Wer schon ein Aussetzen vor sich hat, kann nicht noch einmal getroffen werden.

**Familienleiter (endgültig):** 1 Fünferfolge · 2 Drilling + 2 Zwillinge · 3 5 gerade + Zwilling · 4 Sechserfolge + Zwilling · 5 6 einer Farbe + Zwilling · 6 Vierling + Drilling · 7 Farbfolge 4 + Drilling · 8 Achterfolge · 9 Farbfolge 5 + Zwilling · 10 Fünfling + Viererfolge. **Bunte Leiter:** 5 gerade · 5 ungerade + Zwilling · 6 einer Farbe · Farbfolge 4 + Zwilling · 4 gerade + 4 ungerade · 7 einer Farbe · Farbfolge 5 + Drilling · 8 gerade · Farbfolge 6 + Zwilling · 9 einer Farbe. **Kurze Leiter:** Fünferfolge · Drilling + 2 Zwillinge · 6 einer Farbe · Vierling + Viererfolge · Fünfling + Drilling.

**Messung mit schweren Bots** (je 6 Partien): zu zweit 10–11 Hände, zu viert etwa 15, zu sechst 16–21; Erfolgsquote je Stufe zu viert in der Familienleiter von 0,69 (Stufe 1) bis 0,40 (Stufe 10), in „Klassische Zehn“ 0,83 bis 0,59. Ein Bot-Zug dauert etwa 1 ms; kein Eintrag in `BOT_STEP_MS` nötig.

**Bot:** Abweichend vom Plan ohne Stichproben-Suche: Er rechnet mit `analyzeStage`, wie viele Karten fehlen, nimmt die Ablage nur, wenn sie näher an die Stufe bringt, legt echte Karten vor Jokern an, wirft Aussetzen sofort gegen den Führenden ab; „schwer“ wirft keine Karten ab, die andere schon anlegen könnten. Wahlstufe: die Stufe mit den wenigsten fehlenden Karten, bei Gleichstand die schwerere.

**Oberfläche:** Plätze als Kacheln mit kleiner Leiter (geschaffte Sprossen gelb, laufende umrandet), Auslagen nach Besitzer, Stapel/Ablage/Merkplatz in der Mitte, darunter der eigene Bereich mit **Bauplatz** (je Anforderung ein Fach; Karte antippen, dann Fach oder zweites Antippen; „Vorschlag“ füllt die Fächer mit der Auslage des Bots), Hand mit Sortierung nach Zahl oder Farbe, Aktionen „abwerfen“, „Merken“, Aussetzen-Ziel. Anlegen: Karte wählen, passende Auslagen leuchten; bei Jokern an Folgen ◀/▶ für das Ende. Alles sind Knöpfe, deshalb mit Steuerkreuz und A spielbar. Handabrechnung mit `RoundSummary`.

**Noch offen:**
- Wappen (Ausnahme in `tests/repo.test.ts`, `WITHOUT_CREST`) und eigenes Bot-Porträt (vorläufig „Kartenmischer“ in `apps/web/src/lib/botPortraits.ts`) – brauchen das private Grafik-Repo und Cornelius' Auswahl.
- Eigene Klänge (vorläufig Kartenklänge aus dem Katalog: ziehen, legen, Paar, Ansage, Austeilen, Mischen).
- Sitzring (`seatsAround`/`SeatRing`) wie bei den anderen Kartenspielen; Ziehen per Drag & Drop.
- Partnerspiel, Würfel- und Junior-Fassung (siehe Schritte „Später“).

## Quellen

- Wikipedia „Phase 10“ (Entstehung, Contract Rummy, Masters): https://en.wikipedia.org/wiki/Phase_10
- Mattel-Anleitungen: https://service.mattel.com/instruction_sheets/HHR41-Eng.pdf, https://service.mattel.com//instruction_sheets/GKD74-Eng.pdf
- pagat.com: https://www.pagat.com/invented/phase10_vars.html, https://www.pagat.com/invented/10_phases.html
- Masters-Regeln: https://www.kenjohnsonspeaks.com/wp-content/uploads/2019/01/Phase-10-Masters-Edition.pdf, https://ultraboardgames.com/phase-10/masters.php
- Twist: https://www.boardgamecapital.com/phase-10-twist-rules.htm; Würfel: https://howdoyouplayit.com/rules-for-phase-10-dice-game/; Junior: http://ludorium.at/SPIELE/ravensburger/phase_10_junior_e1.htm
- Deutsche Übersicht: https://dadslife.de/phase-10/, spielregeln.de
- Hinweis: Die Seiten selbst waren aus der Cloud-Umgebung nicht abrufbar; die Angaben stammen aus Suchauszügen und sind an den strittigen Stellen oben gekennzeichnet.
