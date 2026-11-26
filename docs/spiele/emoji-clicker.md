# Emoji-Clicker – Spielen bringt Emoji-Produktion

Stand: 26.11.2026, Plan (noch nichts gebaut). Vorhaben-Issue [#820](https://github.com/ichthys2k/brett-und-blatt/issues/820), Schritte [#821](https://github.com/ichthys2k/brett-und-blatt/issues/821)–[#825](https://github.com/ichthys2k/brett-und-blatt/issues/825).

## 1. Ziel

Cornelius' eigenständiger **Emoji Clicker** (Idle-Spiel: Emojis klicken, Gebäude kaufen, die produzieren automatisch; Webseite und Android-App, v3.5.1) soll mit seinen wichtigsten Funktionen in Brett & Blatt aufgehen. Die Minigames des Originals sind dann Spiele aus Brett & Blatt: **Wer eine Partie spielt, verdient Produktionszeit** – je nachdem, wie gut er gespielt hat. So gibt es einen Grund, wiederzukommen, die eigene Emoji-Produktion zu pflegen und dabei verschiedene Spiele zu spielen.

Grundsätze:

- **Plattform-Schicht, kein Spiel:** kein `GameModule` (eine Partie mit Ende passt nicht zu einem Stand, der Wochen lebt), sondern eine eigene Seite wie `#/pass`, deren Stand im Spielerpass liegt.
- **Keine Arbeit in den Spielen:** Die Belohnung entsteht an einer Stelle, im Rekorder des Partiebuchs. Jedes vorhandene und künftige Spiel macht automatisch mit.
- **Kinder und Schule zuerst:** Belohnt wird Spielen und Lernen, nicht Wiederkommen um jeden Preis. Keine Zufallskisten, keine Strafe fürs Wegbleiben, keine mahnenden Benachrichtigungen, kein Casino (wie beim Narrenhof).
- **Wie der Spielerpass:** kein Konto, alles auf dem Gerät, verschlüsselter Abgleich, keine Bestenliste über alle Spieler.

## 2. Was schon da ist

| Baustein | Datei | Nutzen |
|---|---|---|
| Rekorder für jedes Partieende (Spiel, Ergebnis, Plätze mit Bot-Stufe, Punkte, Dauer, Modus) | `apps/web/src/lib/passRecorder.ts` (`rowsFor`, `RecordInput`) | Hier entsteht die Gutschrift. Hot-Seat: eine Zeile je Pass, online nur der eigene Platz. |
| Pass-Blöcke mit verschlüsseltem Abgleich | `apps/web/src/lib/passBlocks.ts` (`registerPassBlock`), [`spielerpass.md`](spielerpass.md) Abschnitt 5 | Der Emoji-Stand wird ein Block `emojis`. |
| Zähler je Gerät, beim Zusammenführen der größere Wert | Partiebuch, Narrenhof-`ledger` | Vorbild für den Abgleich (Abschnitt 6). |
| Meta-Währung über Läufe, nur fürs Spielen, nie doppelt gutgeschrieben | `packages/games/color-sorter/src/drops.ts` (Glöckchen 🔔) | Vorbild für Formel, Kennung der Partie und Jugendschutz. |
| Stempel, Pokale, Sammelalbum | `apps/web/src/lib/stamps.ts`, `pokale.ts`, `album.ts` | Erfolge und Sammeln in Phase 2, ohne eigenes System. |
| Klassen mit Klassenkarte | `packages/online/src/classroom.ts`, `apps/web/src/lib/classes.ts` | Klassenziel in Phase 4. |
| Externer Link auf den Emoji-Clicker | `EXTERNAL_GAMES` in `apps/web/src/screens/Home.tsx` | Wird durch die eigene Seite ersetzt (E2). |

### Die Minigames des Originals in Brett & Blatt

| Gebäude im Emoji Clicker | Minigame dort | Spiel in Brett & Blatt (Patenspiel, Phase 2) |
|---|---|---|
| Boomer | Tic-Tac-Toe | Tic-Tac-Toe, Ultimate Tic-Tac-Toe |
| Casino | Emoji-Sortierer | Narrenhof (`color-sorter`) |
| Mine | Drachenspiel | Drachenspiel |
| Cloud-Tempel | Bibel-Quiz | Bibel-Quiz |
| Farm | Emojifarm | Rübenacker, Grafschaft |
| Fabrik | Logistikzentrum | Marktplatz, Marktstände |
| Nether-Portal | Math with Lava (Prototyp) | Rechenmauer, Zielzahl, Teiler-Duell, Schätzmeister |

## 3. Belohnung: Spielen bringt Produktionszeit

Gutgeschrieben wird **Zeit**, nicht ein fester Betrag: „15 Minuten deiner Produktion“. Das gleicht sich selbst aus – Anfänger und Profis profitieren gleich stark, ohne dass Beträge gepflegt werden müssen (schon im Original so: Math Tower `cps × score`).

```
Gutschrift = CPS × Grundzeit × Ergebnis × Bot-Stufe × Abwechslung
```

| Faktor | Vorschlag | Begründung |
|---|---|---|
| Grundzeit | nach Partiedauer, mindestens 5, höchstens 20 Minuten | Eine 10-Sekunden-Partie Tic-Tac-Toe bringt nicht so viel wie eine Partie Skat. |
| Ergebnis | Sieg 1,0 · Unentschieden 0,6 · Niederlage 0,3 | Auch Verlieren zählt – wichtig für Kinder. |
| Bot-Stufe | leicht 0,7 · mittel 1,0 · schwer 1,4 · Menschen online 1,2 | Herausforderung und Gemeinschaft lohnen sich. |
| Abwechslung | erstes Spiel einer Art am Tag 1,0, jede Wiederholung ×0,8 | Fördert Vielfalt, bremst Dauerschleifen mit einem Spiel. |
| Tagesration | etwa 3 Stunden Produktionszeit je Tag und Pass | Gegen Ausnutzen und als Kinderschutz: Nach einer Weile bringt mehr Spielen nichts mehr. |
| Mindestgutschrift | fester kleiner Betrag, solange CPS 0 ist | Sonst bringt Spielen ganz am Anfang nichts. |

Abgebrochene Partien ohne Ergebnis und Zuschauer bekommen nichts (wie im Rekorder). Jede Partie wird nur einmal gutgeschrieben (Kennung der Partie wie bei den Glöckchen). Die Siegerehrung zeigt ein kleines Band „+15 Min. Produktion = 2,3 Tsd. 😀“ mit Verweis auf `#/emojis`.

## 4. Phasen

### Phase 0 – Entscheidungen ([#821](https://github.com/ichthys2k/brett-und-blatt/issues/821))

1. Name: „Emoji-Clicker“ beibehalten oder ein Brett-&-Blatt-Name („Emoji-Hof“, „Emojiwerk“)?
2. Kinderregeln (Abschnitt 1) bestätigen; Casino-Gebäude umbenennen (z. B. „Gauklerzelt“).
3. Abgleich zwischen Geräten (Abschnitt 6).
4. Formel und Grenzen (Abschnitt 3).
5. Welche Gebäude, Kosten und Verbesserungen aus dem Original übernommen werden.
6. Zukunft des eigenständigen Emoji Clickers (Webseite, Android-App): weiterbetreiben, später ablösen, Spielstand-Übernahme?

### Phase 1 – Kern (klein, [#822](https://github.com/ichthys2k/brett-und-blatt/issues/822)–[#825](https://github.com/ichthys2k/brett-und-blatt/issues/825))

1. **E1 – Logikpaket `packages/clicker`:** reines JSON, reine Funktionen (`tick`, `click`, `buy`, `cps`, `rewardFor`, `sanitize`), Vitest. Datentabellen aus dem Original, Logik neu in TypeScript (das Original ist eine Klasse mit über 5000 Zeilen).
2. **E2 – Seite `#/emojis`:** Klicken, Gebäude, Produktion, Ertrag seit dem letzten Besuch (begrenzt, z. B. höchstens 8 Stunden), Kachel auf der Startseite statt externem Link.
3. **E3 – Pass-Block `emojis`:** Abgleich zwischen Geräten, je Pass eigener Stand.
4. **E4 – Belohnung im Rekorder** mit Band in der Siegerehrung.

Danach: Probelauf mit Familie oder Klasse, bevor Phase 2 beginnt.

### Phase 2 – Gebäude und Spiele verbinden (mittel)

- **Patenspiele:** Jedes Gebäude hat Spiele oder Rubriken als Paten (Tabelle in Abschnitt 2). Eine Partie eines Patenspiels gibt diesem Gebäude zusätzlich einen Schub (z. B. doppelte Produktion für 30 Minuten) – die alte Idee „ein Minigame pro Gebäude“ mit echten Spielen.
- **Verbesserungen und Synergien** aus dem Original (z. B. „Farm +2 % je Tempel“).
- **Erfolge** als Stempel und Pokale, kein eigenes System.
- **Album-Kapitel „Emojis“:** jedes Gebäude und seltene Emoji ein Platz.
- Optional Klänge aus dem Original – Auswahl durch Cornelius, wie bei allen Klängen.

### Phase 3 – Langzeitmotivation (mittel bis groß)

- **Prestige** (im Original FSK und Galaxiekarte): neu anfangen mit dauerhaftem Bonus.
- **Tagesaufträge**, die Vielfalt belohnen: „Spiele heute drei verschiedene Spiele“, „Gewinne einmal gegen Stufe schwer“.
- **Lernen belohnen:** Wiederholungen in Lernpaketen (#101, #103) bringen ebenfalls Produktionszeit.
- **Spielstand-Übernahme** aus dem eigenständigen Emoji Clicker über einen Export-Code (nur lokal, keine Firebase-Anbindung).

### Phase 4 – Klassen (groß, erst Datenschutz klären)

- **Gemeinsames Klassenziel** („Unsere Klasse baut die Galaxie-Station“): jede Partie eines Mitglieds trägt bei – kooperativ statt Wettbewerb.
- Rangliste nur als Option der Leitung, wie bei den Klassen (#151) vorgesehen.
- Die Leitung kann die Emoji-Belohnung für ihre Klasse abschalten.

### Phase 5 – Kür

Tisch-Bildschirm, gemeinsames Klicken online, weitere Gebäude.

## 5. Datenmodell (Vorschlag für E1)

```ts
interface ClickerState {
  version: 1;
  /** Zähler je Gerät, nur wachsend (siehe Abschnitt 6). */
  earned: Record<DeviceId, number>;
  spent: Record<DeviceId, number>;
  /** Gekaufte Gebäude je Gerät und Gebäude. */
  bought: Record<DeviceId, Record<BuildingId, number>>;
  /** Letzter Produktionszeitpunkt je Gerät (für den Ertrag in Abwesenheit). */
  lastTick: Record<DeviceId, number>;
  /** Gutschriften je Tag und Spiel (Abwechslung, Tagesration), alte Tage werden verdichtet. */
  rewards: Record<DayKey, { total: number; perGame: Record<GameId, number> }>;
  /** Kennungen gutgeschriebener Partien (begrenzt, älteste fallen heraus). */
  credited: string[];
}
```

Zahlen: Das Original zeigt Werte bis 1 Googol (1e100); JavaScript-Zahlen reichen bis etwa 1e308. Eine Bibliothek für große Zahlen ist zunächst nicht nötig, Prestige (Phase 3) hält die Werte ohnehin im Rahmen.

## 6. Risiken

1. **Abgleich zwischen Geräten:** Ein Kontostand, der auf zwei Geräten wächst und ausgegeben wird, verträgt kein „jüngste Änderung gewinnt“ – dann gingen Emojis verloren. Lösung wie Partiebuch und Narrenhof-`ledger`: Jedes Gerät führt eigene, nur wachsende Zähler für „verdient“, „ausgegeben“ und gekaufte Gebäude; zusammengeführt wird je Gerät der größere Wert, der Stand ist die Summe. Im ungünstigen Fall ist der Kontostand kurz negativ und Kaufen gesperrt; verloren geht nie etwas. Der Ertrag in Abwesenheit wird nur auf einem Gerät gleichzeitig gezählt (sonst doppelt), z. B. über den jüngsten `lastTick` aller Geräte.
2. **Ausnutzen** (Dauerschleife mit dem kürzesten Spiel gegen „leicht“): Grundzeit nach Dauer, Abwechslung, Tagesration. Ohne öffentliche Bestenliste betrügt man mit Eingriffen in den Browserspeicher nur sich selbst.
3. **Suchtmechanik:** Idle-Spiele sind oft auf Zwang gebaut. Für eine kostenlose, werbefreie Plattform für Kinder gilt das Gegenteil: begrenzter Ertrag in Abwesenheit, keine Strafen, keine Mahnungen, keine Zufallskisten.
4. **Umfang:** Brett & Blatt ist groß. Phase 1 bleibt bewusst schmal (ein Paket, eine Seite, ein Block, ein Haken im Rekorder), damit der Clicker die Spiele ergänzt und nicht mit ihnen konkurriert.

## 7. Einschätzung

Die Idee passt gut: Sie gibt einen echten Grund, regelmäßig und mit verschiedenen Spielen wiederzukommen, und die Technik ist dafür fast vorbereitet (Rekorder, Pass, Stempel, Album, portierte Minigames). Mit Lernpaketen und Mathe-Spielen hat sie auch schulischen Nutzen. Phase 1 ist etwa so groß wie ein mittleres neues Spiel; Phase 2 und 3 je ähnlich, Phase 4 hängt am Datenschutz der Klassen. Empfehlung: Phase 0 entscheiden, Phase 1 schmal bauen, mit echten Spielern prüfen, dann über Phase 2 entscheiden.
