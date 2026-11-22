# Flüsterwald

*Issue [#705](https://github.com/ichthys2k/brett-und-blatt/issues/705). Würfel- und Merkspiel für 2–6 Spieler ab etwa 7 Jahren. Die Königin des Narrenhofs hat 13 Dinge im Flüsterwald verloren. Unter jedem der 13 Bäume liegt eines davon. Wer unter die Bäume schaut, sich merkt, was wo liegt, und es als Erste oder Erster dreimal richtig im Schloss meldet, gewinnt.*

> **Name und Herkunft:** eigene Fassung in der Art von „Sagaland“ (Alex Randolph und Michel Matschoss, Ravensburger 1981, Spiel des Jahres 1982). Nach der Regel des Projekts gibt es keinen Nachbau eines Verlagsspiels: Name, Wegenetz, Gegenstände, Bilder und die Wendung „Wirbelwind“ sind eigen, die Mechanik (zwei Würfel, unter Bäume schauen, im Schloss melden) ist übernommen. Arbeitstitel „Flüsterwald“, id `whisper-wood`, Klassenpräfix `fw-`. Recherche und Entscheidungen von Cornelius am 22.11.2026.

| Steckbrief | |
|---|---|
| Spieler | 2–6 |
| Modi | Solo gegen Bots, Hot-Seat, online |
| Muster | Zug um Zug, verdeckt (jeder Platz weiß etwas anderes) |
| Bausteine | eigenes SVG-Wegenetz (Graph, Darstellung angelehnt an `NetBoard`), `Die3D`, Übergabe-Bildschirm (`privateViews`), Notizblock (#105) als Vorbild für den Merkzettel, `CardInspect` für die Gegenstände |
| Aufwand | Regeln M (Wege im Graphen), Oberfläche L (Brett, Blick unter den Baum), Bot M |
| Ordner | `packages/games/whisper-wood` |
| Anlegen | `corepack pnpm neues-spiel whisper-wood "Flüsterwald"`, danach `corepack pnpm install`; bis zur Freigabe `draft: true` im Steckbrief |

## Recherche: Regeln des Vorbilds

Die Seiten mit den Regeln waren aus der Cloud-Umgebung nicht abrufbar. Die Regeln unten sind aus Suchtreffern zusammengetragen (deutsche und englische Regelseiten, Rezensionen, eine Ravensburger-Anleitung der Disney-Fassung). Was unsicher ist, steht unter „Unsicher“.

- **Material:** 13 Bäume auf festen Baumfeldern, unter jedem ein Bild; 13 passende Karten als Stapel im Schloss, die oberste liegt offen (gesucht). Eine Figur je Spieler, Start im Dorf.
- **Ziehen:** zwei Würfel, für jeden Würfel wird getrennt gezogen. Jeder Teilzug geht nur in eine Richtung, dazwischen darf man die Richtung wechseln. Fremde Figuren werden übersprungen, zählen aber mit.
- **Schauen:** Wer genau auf einem Baumfeld landet, schaut heimlich unter diesen Baum.
- **Schlagen:** Wer genau auf eine fremde Figur trifft, schickt sie ins Dorf.
- **Pasch:** Man zieht normal oder zaubert und zieht dafür nicht. Die Zauber unterscheiden sich je Auflage: eigene Figur ins Schloss, auf ein beliebiges Baumfeld springen und schauen, fremde Figur ins Dorf, gesuchte Karte unter den Stapel.
- **Schloss:** Man muss das Schlüsselfeld genau erreichen und nennt dort einen Baum. Ist es richtig, bekommt man die Karte und die nächste wird aufgedeckt. Ist es falsch, geht es laut englischen Quellen zurück ins Dorf. Eine im Schloss wartende Figur muss ins Dorf, sobald eine andere ankommt.
- **Sieg:** Wer zuerst 3 Karten hat, gewinnt.
- **Unsicher:** ob man schon nach dem ersten Teilzug schauen darf, ob ein falscher Tipp wirklich ins Dorf führt und wo die Figur nach einem richtigen Tipp weiterzieht. Vor M1 mit einer Original-Anleitung abgleichen, wenn Cornelius eine hat. Die Regeln von Flüsterwald unten legen diese Punkte fest.

## Regeln von Flüsterwald

- **Setting:** Die Königin des Narrenhofs hat 13 Dinge verloren (zum Beispiel Krone, Schlüsselbund, Laute, Zauberstab, Kochlöffel, Brille, Glocke, Fernrohr, Schreibfeder, Laterne, Siegelring, Spieluhr, Honigtopf; Liste nach Bildern der Stilbibel festlegen). Fabeltiere aus dem Narrenhof laufen. Der Wald flüstert, also schaut man heimlich.
- **Brett:** eigenes Wegenetz mit etwa 60 Feldern: Dorf (Start, unten), Schloss mit Schlüsselfeld (Mitte oder oben), 13 Baumfelder an den Wegen, mehrere Abzweigungen und Schleifen, damit es viele Wege gibt. Die Bäume liegen nicht auf dem Laufweg, sondern neben ihrem Baumfeld.
- **Aufbau:** Die 13 Gegenstände werden aus dem Seed auf die 13 Bäume verteilt, die 13 Wunschkarten gemischt, die oberste liegt offen.
- **Zug:** Würfeln (beide Würfel). Dann für jeden Würfel einen Teilzug ziehen, Reihenfolge frei. Ein Teilzug geht genau so viele Felder weit und kehrt unterwegs nicht um. Figuren werden übersprungen, zählen aber mit. Ist für einen Würfel kein Teilzug möglich, verfällt er.
- **Schauen:** Endet ein Teilzug genau auf einem Baumfeld, schaut man heimlich unter diesen Baum. Die anderen sehen nur, *dass* geschaut wurde. Das gilt also nach jedem Teilzug: Mit einem Wurf kann man unter zwei Bäume schauen.
- **Schlagen:** Endet ein Teilzug genau auf einer fremden Figur, muss diese ins Dorf.
- **Pasch** (Entscheidung Cornelius 22.11.2026): normal ziehen **oder** einmal zaubern und dafür nicht ziehen:
  1. **Zum Schloss:** eigene Figur sofort aufs Schlüsselfeld; man darf im selben Zug melden.
  2. **Zum Baum:** auf ein beliebiges freies Baumfeld springen und dort schauen.
  3. **Karte wegzaubern:** die offene Wunschkarte unter den Stapel, die nächste wird aufgedeckt.
  Eine fremde Figur ins Dorf zu zaubern gibt es nicht.
- **Schloss:** Wer genau aufs Schlüsselfeld kommt (oder hinzaubert), meldet einen Baum für die offene Wunschkarte.
  - **Richtig:** Der Baum wird für alle aufgedeckt und bleibt offen stehen (er ist gefunden). Man bekommt die Karte, die nächste wird aufgedeckt. Die Figur bleibt im Schloss und zieht im nächsten Zug von dort los.
  - **Falsch:** Der genannte Baum wird nur der Meldenden gezeigt (sie weiß nun mehr), die Figur muss ins Dorf.
  - Ein Spieler darf auch aufs Schlüsselfeld ziehen, ohne zu melden; dann wartet er dort. Kommt ein anderer an, muss der Wartende ins Dorf.
- **Wirbelwind** (eigene Wendung, Option, Standard an): Nach jeder gewonnenen Karte fegt ein Wind durch den Wald, und zwei noch nicht gefundene Bäume tauschen sichtbar ihre Plätze. Alle sehen welche, aber nicht, was darunter liegt; das Wissen wandert mit. Das hält das Gedächtnis wach und gleicht den Vorsprung des Glücklichen etwas aus.
- **Sieg:** Wer zuerst 3 Karten hat (Option: 2–5), gewinnt. Ist der Stapel leer, bevor jemand die Zielzahl erreicht, gewinnt, wer die meisten Karten hat (Gleichstand möglich).

## Optionen (`OptionSpec`)

| Option | Werte | Standard |
|---|---|---|
| Karten zum Sieg | 2, 3, 4, 5 | 3 |
| Merkzettel | aus / an (zeigt alles Gesehene dauerhaft, für Kinder) | aus |
| Blick-Dauer | 2 s / 3 s / 5 s | 3 s |
| Wirbelwind | aus / an | an |
| Falscher Tipp | ins Dorf / stehen bleiben (milder) | ins Dorf |

Der Tipp-Knopf ist **aus** (`hints: false`), denn der Standard-Bot kennt das ganze eigene Wissen und würde das Merken verraten. Später denkbar: Tipp nur bei eingeschaltetem Merkzettel.

## Gedächtnis (Entscheidung Cornelius 22.11.2026)

Der Server kann einen Spieler nicht vergessen lassen, was er gesehen hat. Am echten Tisch könnte man ebenso mitschreiben. Deshalb:

- Das eigene Wissen steht in der Sicht (`known`), damit Bots, `sampleHidden` und Wiedereinstieg funktionieren.
- Die **Oberfläche** zeigt einen Blick unter den Baum nur für die Blick-Dauer (Baum hebt sich, Gegenstand groß, dann senkt er sich). Danach ist der Baum wieder ein Baum.
- Mit **Merkzettel** zeigt die Oberfläche an gesehenen Bäumen ein kleines Bild. Hot-Seat: der Merkzettel gehört zum Platz und erscheint nur hinter der Übergabe (wie der Notizblock #105).
- Online schützt das nicht gegen Mitschreiben oder ein eigenes Programm. Das ist so gewollt und steht in der Kurzanleitung („Ehrensache: nicht mitschreiben“).

## Spielmodell (`src/rules.ts`)

```ts
type ItemId = string;                    // 'crown', 'lute', …
interface WwState {
  board: 'forest-1';                     // fest verdrahtetes Wegenetz (Daten in src/board.ts)
  trees: (ItemId | null)[];              // 13 Plätze; in der Sicht null außer gefunden/gekannt
  found: boolean[];                      // offen aufgedeckte Bäume
  known: Record<SeatId, Record<number, ItemId>>; // Sicht: nur der eigene Platz
  peeks: { seat: SeatId; tree: number }[]; // öffentlich: wer hat wo geschaut
  wishes: ItemId[];                      // Stapel; in der Sicht nur die oberste offen, Rest verdeckt (Anzahl)
  pos: Record<SeatId, NodeId>;
  dice: [number, number] | null;
  diceLeft: number[];                    // noch nicht gezogene Würfel dieses Zugs
  phase: 'roll' | 'move' | 'guess' | 'over';
  cards: Record<SeatId, ItemId[]>;
  rng: RngState;                         // in playerView genullt
}
```

- **Züge:** `{ t: 'roll' }`, `{ t: 'step', die: 0 | 1, to: NodeId }`, `{ t: 'magic', kind: 'castle' | 'tree' | 'shuffle', tree? }`, `{ t: 'guess', tree }`, `{ t: 'wait' }` (im Schloss nicht melden), `{ t: 'pass' }` (kein Teilzug möglich).
- **Wege:** `reachable(board, from, steps)` sucht alle Wege genau der Länge `steps` ohne Umkehr (kein Schritt zurück auf das gerade verlassene Feld) und liefert die Endfelder. Bei 6 Schritten und wenigen Abzweigungen ist das klein; vorberechnen ist nicht nötig. Im Dorf und im Schloss wird die Umkehr-Sperre nicht gebraucht, weil von dort jeder Weg nach außen geht.
- **Würfeln** als eigener Zug des Spielers (Würfel-Animation, Bots würfeln sofort); das Ergebnis kommt aus dem Seed-Rng. Pasch erlaubt in `legalMoves` zusätzlich die drei `magic`-Züge.
- **Geheimnisse:** `playerView(state, seat)` lässt in `trees` nur gefundene und von `seat` gekannte Plätze stehen, `known` nur für `seat`, den Stapel bis auf die oberste Karte als Anzahl, `rng` genullt. `privateViews: true` → Übergabe-Bildschirm im Hot-Seat.
- **`sampleHidden(view, seat, rng)`:** verteilt die ungekannten Gegenstände zufällig auf die ungekannten Bäume (passend zu gefundenen und gekannten) und mischt den verdeckten Stapel aus den übrigen Gegenständen. Das ergibt genau die Sicht, also keine Näherung nötig.
- **Wirbelwind:** tauscht `trees[a]` und `trees[b]` und ebenso die Einträge in jedem `known`; `a`, `b` sind öffentlich (stehen in einem `lastWind` der Sicht für die Animation).
- **`describeMove`:** „Würfeln“, „Mit der 4 zur Lichtung am Bach“ (Feldnamen nur für Baumfelder, sonst „Feld 23“), „Zauber: zum Schloss“, „Baum 7 melden“. Nichts Verdecktes.

## Bot „Merkfant“ (`src/bots.ts`)

Porträt „Merkfant“ wie bei Paare finden (`apps/web/src/lib/botPortraits.ts`); der im Plan zuerst genannte Name „Eule“ hatte kein Porträt.

Der Bot sieht nur seine Sicht und vergisst je nach Stufe. Das Vergessen läuft über den Bot-Rng, also bleibt es nachspielbar.

- **leicht:** vergisst jedes gesehene Bild nach etwa 3 eigenen Zügen mit hoher Wahrscheinlichkeit; zieht meist zum nächsten Baumfeld oder zufällig.
- **mittel:** vergisst jedes Bild je Zug mit kleiner Wahrscheinlichkeit; meldet, wenn er den gesuchten Baum kennt.
- **schwer:** vergisst nichts. Er bewertet jeden Wurf nach (a) kann ich genau ins Schloss und kenne den gesuchten Baum, (b) kann ich unter einen ungekannten Baum schauen, bevorzugt einen, unter den noch niemand geschaut hat, (c) Schlagen eines Gegners mit vielen Karten oder einem, der gerade geschaut hat, (d) Abstand zum Schloss. Pasch: zum Schloss, wenn er den gesuchten Baum kennt; sonst „Karte wegzaubern“, wenn ein Gegner sie wahrscheinlich kennt (er hat unter den passenden Baum geschaut, den der Bot selbst kennt); sonst zum besten ungekannten Baum.
- **Ziele im Prüfstand:** schwer gegen Zufall deutlich über 90 %, schwer gegen mittel spürbar über 50 % (viel Würfelglück).

## Oberfläche (`src/ui/index.tsx`, `src/ui/styles.css`, Präfix `fw-`)

- **Brett:** SVG-Wald von unten (Dorf) nach oben (Schloss), Wege als Pfade aus runden Feldern, Bäume als große Kronen neben ihren Feldern, Bäume mit Nummer bzw. Zeichen für Farbschwache. Gefundene Bäume stehen hell mit offenem Gegenstand. Hochformat zuerst; im Querformat dreht sich nichts, das Brett wird in `FitBox` gefasst.
- **Würfeln:** zwei `Die3D` am Rand; nach dem Wurf leuchten die Ziele beider Würfel in zwei Farben, ein Antippen zieht. Bei einem Pasch erscheinen daneben drei Zauberknöpfe (`bub-game-button`).
- **Blick unter den Baum:** Die Krone hebt sich, der Gegenstand erscheint groß (bei Blick-Dauer ausblenden), dazu ein leises Rascheln. Für alle anderen wackelt nur die Krone und die Figur zeigt ein Auge.
- **Schloss:** Wunschkarte groß über dem Schloss, Zahl der restlichen Karten daneben. Beim Melden werden die Bäume anwählbar, der gewählte hebt sich für alle (richtig) oder nur für die Meldende (falsch).
- **Wirbelwind:** zwei Bäume wirbeln sichtbar über das Brett zum anderen Platz.
- **Controller:** Steuerkreuz springt zwischen den leuchtenden Zielen bzw. zwischen den Bäumen, A wählt; Zeile in `apps/web/src/lib/controllerGrades.json`.
- **Großansicht:** gefundene und gerade gezeigte Gegenstände über `CardInspect`, nie verdeckte.
- **Klänge:** vorhandene (`wuerfeln`, `stein-ziehen`, `stein-schlagen`, `karte-umdrehen`, `sieg`, `nh-jubel`); eigene (Rascheln, Wind, Eulenruf) nur nach Auswahl durch Cornelius. Musik: Playlist „Spielabend“ oder „Narrenhof“.
- **Bilder:** 13 Gegenstände als Medaillons nach `docs/grafik/STILBIBEL.md`, Bäume und Waldkulisse zuerst als SVG; gemalte Fassung als eigenes, späteres Glied.

## Anbindung (Checkliste für die Freischaltung)

- `apps/server/src/games.ts` (`onlineGames`) und `apps/server/package.json`, danach `corepack pnpm install`; `BOT_STEP_MS` messen.
- `apps/xr/src/catalog.ts` (`['whisper-wood', 'Flüsterwald']`), Zeilen in `apps/xr/src/scene/tafel-lines.ts`, Eingaben in `input-spec.ts`.
- Spiel-Label `spiel: Flüsterwald` (Beschreibung „Spiel-id whisper-wood · Rubrik Familie & Gesellschaft“).
- Doku: Zeile in `docs/spiele/README.md` anpassen, `docs/CHRONIK.md`.
- `draft: true` erst auf Cornelius' Wort entfernen.

## Tests

`packages/games/whisper-wood/test/whisper-wood.test.ts` mit `for (const check of gameContractChecks(gameModule)) it(check.name, check.run)` und eigenen Regeltests:

- Wegenetz: zusammenhängend, 13 Baumfelder, Dorf und Schloss erreichbar; `reachable` auf einem kleinen handgebauten Graphen mit bekanntem Ergebnis (Umkehr verboten, Überspringen zählt mit).
- Schauen nach jedem Teilzug, Schlagen schickt ins Dorf, wartende Figur im Schloss muss ins Dorf.
- Pasch: drei Zauber nur bei Pasch, Zauber ersetzt das Ziehen, „zum Schloss“ erlaubt Melden.
- Melden richtig/falsch mit den Folgen, Option „stehen bleiben“.
- Wirbelwind tauscht Bäume und Wissen gleichermaßen.
- Sicht: fremdes Wissen und Stapel verborgen, `rng` genullt; `sampleHidden` ergibt die Sicht.
- Sieg bei Zielzahl und bei leerem Stapel.
- Danach `corepack pnpm check`, `corepack pnpm build && corepack pnpm rauchtest whisper-wood`, `PRUEFSTAND=1 PRUEFSTAND_SPIELE=whisper-wood corepack pnpm pruefstand`.

## Schritte (Glieder für das Vorhaben)

| Glied | Inhalt | Vorgänger |
|---|---|---|
| **F1** Regelkern | Spiel anlegen, Wegenetz als Daten (`src/board.ts`), `rules.ts`, `describe.ts`, Optionen, Tests, Server-Eintrag; Oberfläche vorerst schlicht | – |
| **F2** Bot „Merkfant“ | drei Stufen mit Vergessen, Bot-Tests, Prüfstand, `BOT_STEP_MS` | F1 |
| **F3** Brett und Bedienung | SVG-Wald, Würfel, Ziele, Zauber, Melden, Blick mit Dauer, Merkzettel, Übergabe, Controller | F1 |
| **F4** Leben ins Brett | Animationen (Krone hebt sich, Wirbelwind), Klänge, Musik, `prefers-reduced-motion` | F3 |
| **F5** Freischalten | VR-Katalog, Rauchtest, Prüfstand, Doku, Label, `draft` entfernen auf Cornelius' Wort | F2, F4 |
| **F6** (optional) | gemalte Medaillons, Bäume und Waldkulisse nach Stilbibel, Originale ins private Grafik-Repo | F5 |

F2 und F3 können nach F1 parallel laufen.

## Entscheidungen und offene Fragen (für Cornelius)

- **Entschieden (22.11.2026):** Name „Flüsterwald“ im Narrenhof-Königreich; Bild nur kurz zeigen, Option Merkzettel, Tipp-Knopf aus; Pasch-Zauber „zum Schloss“, „zum Baum“, „Karte wegzaubern“ (kein „Figur ins Dorf“).
- **Vorgeschlagen:** Schauen nach jedem Teilzug; falscher Tipp schickt ins Dorf (Option milder); Wirbelwind als eigene Wendung, Standard an.
- **Entschieden (22.11.2026, zweite Runde):** Wirbelwind standardmäßig an; die 13 Gegenstände wie oben vorgeschlagen (Krone, Schlüssel, Laute, Zauberstab, Kochlöffel, Brille, Glocke, Fernrohr, Schreibfeder, Laterne, Ring, Spieluhr, Honigtopf); unsichere Punkte wie im Plan (Schauen nach jedem Teilzug, falscher Tipp ins Dorf mit milderer Option).
- **F6 umgesetzt (22.11.2026, #711):** Figuren aus „Nicht ärgern!“, Kulisse „Nachtweide“, gemalter Waldboden, Bäume, Schloss, Dorf, Medaillons und Wappen (Einzelheiten in `docs/CHRONIK.md`).
- **Kulisse „Flüsterwald“** (22.11.2026, #711): Wald in der Abenddämmerung mit Schloss in der Ferne, `apps/web/src/assets/kulissen/fluesterwald.webp`, ersetzt die Nachtweide.
- **Offen:** eigene Klänge (Rascheln, Wind) – brauchen das private Klang-Repo, das in der Cloud-Sitzung nicht eingebunden werden durfte.

## Stand (22.11.2026)

F1 bis F5 umgesetzt, ohne `draft`; nach `main` erst auf Cornelius' „deploy“.

- **Regeln** `packages/games/whisper-wood/src/rules.ts`, **Wegenetz** `src/board.ts` (82 Felder, 19 Wege, Baumplätze werden beim Laden so gewählt, dass sie Platz haben), Zugtexte `src/describe.ts`, Optionen in `src/index.ts`.
- **Abendglocke:** Nach 60 Runden endet die Partie, es gewinnt, wer die meisten Karten hat (Sicherung für die Vertragsprüfung mit Zufallszügen; menschliche Partien dauern etwa 15–25 Runden).
- **Bot** `src/bots.ts`: Merkdauer leicht 6, mittel 14 Runden im Mittel, schwer unbegrenzt. Gemessen (je 60 Partien zu zweit): schwer gegen mittel 41, gegen leicht 57, gegen Zufall 60 Siege; mittel gegen leicht 52.
- **Oberfläche** `src/ui/index.tsx`, `styles.css` (Präfix `fw-`): Würfel wählen (Ziele in Würfelfarbe), Trefferflächen für Finger, Blick unter den Baum nur für die Schauende (Blick-Dauer aus der Option), fremder Blick lässt die Krone wackeln, Wirbelwind-Animation, Merkzettel-Plaketten, Zauber- und Melde-Knöpfe, `prefers-reduced-motion`. Gegenstände vorerst als Emoji.
- **Anbindung:** Server (`apps/server/src/games.ts`, `package.json`), VR-Katalog und Spieltafel (`apps/xr/src/catalog.ts`, `scene/tafel-lines.ts`; Gesehenes nur mit Merkzettel), Rubrik Familie (`apps/web/src/lib/rubriken.ts`), Playlist „Spielabend“, Controller-Note „direct“ (`controllerGrades.json`), `noUndo` (sonst ließe sich neu würfeln).
- **Prüfungen:** `corepack pnpm check` grün, Rauchtest grün, Prüfstand: 108 Partien, schwer gegen Zufall 8/8.
