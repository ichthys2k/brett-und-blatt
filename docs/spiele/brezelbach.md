# Brezelbach blüht – der Emoji-Clicker von Brett & Blatt

Stand: 26.11.2026, **Phase 1 umgesetzt und veröffentlicht** (PRs #828–#832; Einzelheiten mit Dateipfaden in [`docs/CHRONIK.md`](../CHRONIK.md) unter „Brezelbach“). Nächster Schritt: Probelauf, dann Entscheidung über Phase 2. Vorhaben-Issue [#820](https://github.com/ichthys2k/brett-und-blatt/issues/820), Schritte [#821](https://github.com/ichthys2k/brett-und-blatt/issues/821)–[#825](https://github.com/ichthys2k/brett-und-blatt/issues/825) und [#827](https://github.com/ichthys2k/brett-und-blatt/issues/827). Thema und Grundsätze entschieden (Abschnitt 2). Vergleich aller Mechaniken mit Cookie Clicker und bewertete Vorschläge: [`brezelbach-cookie-vergleich.md`](brezelbach-cookie-vergleich.md) (28.11.2026). Einstieg für neue Spieler (Funktionen nach und nach freischalten): [`brezelbach-einstieg.md`](brezelbach-einstieg.md) (29.11.2026).

## 1. Ziel

Cornelius' eigenständiger **Emoji Clicker** (Idle-Spiel: klicken, Gebäude kaufen, die automatisch produzieren; Webseite und Android-App, v3.5.1) geht mit seinen wichtigsten Funktionen in Brett & Blatt auf – als **„Brezelbach blüht“**. Die Minigames des Originals sind dann Spiele aus Brett & Blatt: **Wer eine Partie spielt, verdient Backzeit** – je nachdem, wie gut er gespielt hat. So gibt es einen Grund, wiederzukommen, das eigene Dorf zu pflegen und dabei verschiedene Spiele zu spielen.

**Geschichte:** König Nobel hat Brezelbach das Marktrecht verliehen. Du bist die junge Bäckerin oder der junge Bäcker am Ort. Mit jeder Brezel, die du schlingst, kommen mehr Gäste, mehr Handwerk und mehr Leben ins Dorf – bis aus dem Marktflecken eine stolze Stadt geworden ist.

Brezelbach ist schon die Welt von Marktplatz und Narrenhof ([`marktplatz.md`](marktplatz.md), Abschnitt „Setting“): Mühle am Bach, Kloster, Brücke, Taverne „Zum Brett & Blatt“, Zünfte, die Händlerfamilien Dachs, Fuchs, Igel, Gans, Biber und Eule, der Ausrufer, Jahreszeiten – und Brezeln 🥨 als Währung. Der Clicker zieht in diese Welt ein.

## 2. Entscheidungen (Cornelius, 26.11.2026)

| Frage | Entscheidung |
|---|---|
| Thema und Name | **„Brezelbach blüht“**, Untertitel „der Emoji-Clicker von Brett & Blatt“ (aus zehn Varianten gewählt, Taverne als Alternative verworfen; die Taverne wird Gebäude 8). |
| Währung | **Brezeln 🥨** im eigenen Vorrat („Backstube“). Klar getrennt von den Brezeln *in* einer Marktplatz- oder Narrenhof-Partie, die nur dort gelten. |
| Bauart | **Plattform-Schicht, kein Spiel:** kein `GameModule`, sondern eine eigene Seite `#/brezelbach`, Stand im Spielerpass. Keine Arbeit in den Spielen; die Gutschrift entsteht im Rekorder. |
| Kinderregeln | Alle vier: **keine Zufallskisten** (kein Glücksspiel, keine Casino-Begriffe), **Ertrag in Abwesenheit begrenzt** (seit 28.11.2026 #943: die Öfen kühlen ab – 15 Minuten voll, dann je 15 Minuten 75, 50, 25 %, danach kalt; Angestellte verlängern die volle Phase bis 48 Stunden; vorher höchstens 8 Stunden voll), **keine Strafen und keine Mahnungen** (nichts verfällt, keine Benachrichtigungen), **Tagesration** für erspielte Backzeit. |
| Abgleich | **Zähler je Gerät**, nur wachsend; der Stand ist die Summe (Abschnitt 8). |
| Gebäude | **Eigene Gebäude mit eigenen Zahlen** (Abschnitt 4), keine Übernahme der Tabelle des Originals: Deren 16 Gebäude entsprechen in Reihenfolge, Grundkosten und Produktion genau der Gebäudeliste von *Cookie Clicker*. Die Mechanik (Klicken, Gebäude, steigende Preise) ist Genre-Standard und bleibt. |
| Formel | Vorschlag aus Abschnitt 5 gilt als Ausgangswert, Feinabstimmung nach dem Probelauf. |
| Sichtbarkeit | **Für alle Pässe sichtbar**, auch für Klassenausweise. Der Schalter für die Klassenleitung bleibt in Phase 4; bis dahin begrenzt die Tagesration die Ablenkung. |
| Turniere | **Turnierpartien bringen Backzeit** wie Partien gegen Menschen online (Faktor 1,2). |
| Grafik | **Von Anfang an gemalt** im Stil der Stilbibel: Backstube, Brezel, 14 Gebäude ([#827](https://github.com/ichthys2k/brett-und-blatt/issues/827)). Sechs Gebäude gibt es schon als Marktplatz-Felder (`marktplatz-felder.json`: Bäckerzunft, Imker, Mühle, Brücke, Taverne, Jahrmarkt). |
| Menüplatz | **Kachel auf der Startseite**, ersetzt den externen Emoji-Clicker-Link. Eine eigene Station im Tavernenmenü ist Kür (Phase 5). |
| Alter Emoji Clicker | **Erst weiter, später ablösen:** läuft unverändert weiter, bis Phase 1 fertig ist; dann Hinweis auf Brett & Blatt und Spielstand-Übernahme (Phase 3). |

## 3. Was schon da ist

| Baustein | Datei | Nutzen |
|---|---|---|
| Rekorder für jedes Partieende (Spiel, Ergebnis, Plätze mit Bot-Stufe, Punkte, Dauer, Modus) | `apps/web/src/lib/passRecorder.ts` (`rowsFor`, `RecordInput`) | Hier entsteht die Gutschrift. Hot-Seat: eine Zeile je Pass, online nur der eigene Platz. |
| Pass-Blöcke mit verschlüsseltem Abgleich | `apps/web/src/lib/passBlocks.ts` (`registerPassBlock`), [`spielerpass.md`](spielerpass.md) Abschnitt 5 | Der Dorfstand wird ein Block `brezelbach`. |
| Zähler je Gerät, beim Zusammenführen der größere Wert | Partiebuch, Narrenhof-`ledger` | Vorbild für den Abgleich. |
| Meta-Währung über Läufe, nur fürs Spielen, nie doppelt gutgeschrieben | `packages/games/color-sorter/src/drops.ts` (Glöckchen 🔔) | Vorbild für Formel, Kennung der Partie und Jugendschutz. |
| Stempel, Pokale, Sammelalbum | `apps/web/src/lib/stamps.ts`, `pokale.ts`, `album.ts` | Erfolge und Bewohner sammeln (Phase 2). |
| Brezelbach mit Figuren, Ausrufer und Jahreszeiten | [`marktplatz.md`](marktplatz.md) | Welt, Namen, Porträts. |
| Klassen mit Klassenkarte | `packages/online/src/classroom.ts`, `apps/web/src/lib/classes.ts` | Klassenziel (Phase 4). |
| Externer Link auf den Emoji-Clicker | `EXTERNAL_GAMES` in `apps/web/src/screens/Home.tsx` | Wird durch die Seite ersetzt (E2). |

## 4. Brezelbach: Klicken, Gebäude, Zünfte

**Bilder:** alles gemalt nach der [Stilbibel](../grafik/STILBIBEL.md) ([#827](https://github.com/ichthys2k/brett-und-blatt/issues/827)); die Emojis in der Tabelle sind nur Platzhalter in Texten. Wie überall gilt: **kein Alkohol** – die Taverne zeigt Spieltische, Kakao und Apfelschorle.

**Klicken = eine Brezel schlingen.** Jedes Antippen schlingt einen Teigstrang zur Brezel (kurze Animation, der echte Handgriff der Bäcker); jede zehnte Brezel geht in die Lauge und bekommt Salz (kleiner Glanz). Ein Klick bringt anfangs 1 Brezel.

**Gebäude.** Eigene Kurve: Grundpreis der Stufe *k* ≈ 10 · 12^(k−1), Produktion ≈ 0,1 · 7^(k−1), beides auf runde Werte gebracht; jedes weitere Stück derselben Art kostet **×1,12**. Die Amortisation (Preis ÷ Produktion) wächst von Stufe zu Stufe, bleibt aber kindgerecht kurz; Langzeitziele liefert das Stadtrecht (Phase 3).

| Stufe | Gebäude | Zunft | Grundpreis 🥨 | Brezeln/s | Amortisation |
|---|---|---|---|---|---|
| 1 | 🥣 Teigschüssel | Bäcker | 10 | 0,1 | 100 s |
| 2 | 🔥 Backofen | Bäcker | 120 | 0,8 | 2 min |
| 3 | 🥨 Brezelstube | Bäcker | 1.500 | 5 | 5 min |
| 4 | 🌾 Mühle am Bach | Müller und Salzsieder | 15.000 | 30 | 8 min |
| 5 | 🧂 Salzsiederei | Müller und Salzsieder | 200.000 | 250 | 13 min |
| 6 | 🐝 Bienenhaus | Kloster | 2,5 Mio. | 1.500 | 28 min |
| 7 | 🛒 Marktstand | Krämer | 30 Mio. | 12.000 | 42 min |
| 8 | 🎲 Taverne „Zum Brett & Blatt“ | Wirtsleute | 400 Mio. | 80.000 | 83 min |
| 9 | ⛪ Kloster | Kloster | 4 Mrd. | 600.000 | 111 min |
| 10 | 🌉 Brücke | Krämer | 50 Mrd. | 4 Mio. | 3,5 h |
| 11 | 🎪 Jahrmarkt | Wirtsleute | 600 Mrd. | 30 Mio. | 5,6 h |
| 12 | 🏰 Burgküche des Narrenhofs | Hof | 8 Bio. | 200 Mio. | 11,1 h |
| 13 | 🐉 Drachenofen | Hof | 80 Bio. | 1,5 Mrd. | 14,8 h |
| 14 | 👑 Königliche Hofbäckerei | Bäcker | 1 Brd. | 10 Mrd. | 27,8 h |

**Abstimmung der Verbesserungen (#878, 27.11.2026).** Je Gebäude gibt es sechs Stufen (bei 1, 10, 25, 50, 100, 150 Stück) und sechs dorfweite Verbesserungen (+60 % auf alles, Schwelle = im Abschnitt gebackene Brezeln). Gemessen wird mit `packages/brezelbach/test/sim.ts` (kauft immer, was sich am schnellsten amortisiert; ohne Klicks, Partien und Zunfttage). Zeit bis zum Aufstieg, `eraEarned` ≥ 1e9 bzw. 1e11:

| | vorher (3 Stufen) | nachher (6 Stufen + Dorf) | Anteil |
|---|---|---|---|
| Städtchen | 3,66 h | 3,49 h | 95 % |
| Stadt | 10,30 h | 9,22 h | 90 % |

`test/abstimmung.test.ts` sichert die Spanne 60–100 %. Die Stufen 4–6 sind bewusst teurer (Amortisation bis ×500 des Gebäudes), deshalb gilt für sie im Test eine großzügigere Grenze.

**Zünfte und Patenspiele (Phase 2).** Eine Partie eines Patenspiels löst für die Zunft einen **Zunfttag** aus: ihre Gebäude backen eine Weile doppelt (Vorschlag 30 Minuten).

| Zunft | Gebäude | Patenspiele | Bezug |
|---|---|---|---|
| Bäcker | Teigschüssel, Backofen, Brezelstube, Hofbäckerei | jede Partie | die Grundgutschrift selbst |
| Müller und Salzsieder | Mühle am Bach, Salzsiederei | Strategie & Brett | das **Brett** – und das Brettspiel *Mühle* |
| Krämer | Marktstand, Brücke | Mathe | Wiegen, Rechnen, Brückenzoll |
| Wirtsleute | Taverne, Jahrmarkt | Karten & Stich, Familie & Gesellschaft | das **Blatt** – in der Taverne wird Karten gespielt |
| Kloster | Bienenhaus, Kloster | Bibel-Quiz, Lernpakete | Klöster hielten Bienen; Brezel-Legende |
| Hof | Burgküche, Drachenofen | Narrenhof, Drachenspiel | König Nobels Hof, der Drache heizt |

So bleiben auch die Minigames des Originals verbunden: Tic-Tac-Toe (Strategie & Brett), Emoji-Sortierer → Narrenhof, Drachenspiel, Bibel-Quiz, Emojifarm → Rübenacker und Grafschaft (Familie & Gesellschaft), Math with Lava → Rechenmauer, Zielzahl, Teiler-Duell, Schätzmeister.

**Der Ausrufer** verkündet jeden Tag eine Hofnachricht als Tagesauftrag (Phase 3), z. B. „Hört, hört! Heute ist Würfeltag – Würfelspiele bringen das Doppelte!“ oder „Die Gänse feiern Hochzeit: Wer heute drei verschiedene Spiele spielt, bekommt eine Festbrezel.“ Wer nicht kommt, verpasst nichts Bleibendes. Seit #1430 steht der Auftrag auch als Karte auf dem Startbildschirm, beim ersten Start des Tages einmal als Fenster.

**Bewohner ziehen ein** (Phase 2): Mit dem Wachsen des Dorfs ziehen die Familien Dachs, Fuchs, Igel, Gans, Biber und Eule, die Wirtin, der Abt (Esel) und weitere Tiere ein – jedes mit Porträt als Platz im Sammelalbum.

**Stadtrecht statt Galaxiekarte** (Phase 3): Marktflecken → Städtchen → Stadt → Reichsstadt → Residenzstadt. Bei jedem Aufstieg beginnt das Backen neu, das Stadtrecht bleibt als dauerhafter Bonus; dazu ein **Brezelfest**. Das Dorfbild folgt der echten Jahreszeit („blüht“).

**Brezel-Legenden** als Texte (ausdrücklich als *Sage* bzw. *Legende* bezeichnet): Die Brezelform soll auf Mönche zurückgehen und an zum Gebet verschränkte Arme erinnern (Fastengebäck) – Text beim Kloster. Die Uracher Brezelsage: Ein Bäcker konnte sich retten, wenn er ein Gebäck erfand, „durch das die Sonne dreimal scheint“ – Auftrag des Ausrufers.

**Erweiterungen vom 27.11.2026 (#876–#883):** Klick-Verbesserungen und Klickwert, Mehrfachkauf, Backbuch, rund 100 Stempel mit Salzglanz (+1 % je Stempel), Jubiläumsfeste nach der Residenzstadt (+10 % je Jubiläum) mit Siegeln und sechs dauerhaften Privilegien, die goldene Brezel (höchstens 6 je Tag, kein Countdown; seit #925 vier Wirkungen in fester Reihenfolge: Goldsegen, Ofenglut, Flinke Hände, Zunftsegen, mit Hinweiston), schwebende Zahlen und die Bonusleiste der Zunfttage. Einzelheiten und Dateien: `docs/CHRONIK.md`.

**Entdeckungsbaum (#941, 28.11.2026):** Aus den Privilegien des Königs wird ein Baum mit drei Ästen (Backstube, Dorf, Zünfte), Voraussetzungen und Toren, bezahlt mit Wissen (1 je Minute Backzeit, Schreibstube im Kloster, Siegel × 50). Dazu die Öfen, die in der Abwesenheit abkühlen und durch Angestellte bis 48 Stunden heiß bleiben (#943), das Stempelbuch mit Hinze dem Kater (#939), Bewohner mit Wirkung (#926), Sauerteig und Gebäudestufen (#928), die goldene Brezel mit vier Wirkungen (#925) und die benennbare Backstube (#942).

**Sauerteig und Gebäudestufen (#928, 28.11.2026):** ab 1 Mio. Brezeln reift alle 20 Stunden ein Ansatz (Topf für 3, nichts verdirbt, die erste Partie des Tages füttert +4 Std., jeder siebte zählt doppelt); Stufe *n* eines Gebäudes kostet *n* Ansätze, +3 % je Stufe, höchstens 10, bleibt beim Aufstieg.

## 5. Belohnung: Spielen bringt Backzeit

Gutgeschrieben wird **Zeit**, nicht ein fester Betrag: „15 Minuten deiner Backstube“. Das gleicht sich selbst aus – Anfänger und Profis profitieren gleich stark, ohne dass Beträge gepflegt werden müssen (schon im Original so: Math Tower `cps × score`).

```
Gutschrift = Brezeln/s × Grundzeit × Ergebnis × Bot-Stufe × Abwechslung
```

| Faktor | Ausgangswert | Begründung |
|---|---|---|
| Grundzeit | nach Partiedauer, mindestens 5, höchstens 20 Minuten | Eine 10-Sekunden-Partie Tic-Tac-Toe bringt nicht so viel wie eine Partie Skat. |
| Ergebnis | Sieg 1,0 · Unentschieden 0,6 · Niederlage 0,3 | Auch Verlieren zählt – wichtig für Kinder. |
| Bot-Stufe | leicht 0,7 · mittel 1,0 · schwer 1,4 · Menschen online und im Turnier 1,2 | Herausforderung und Gemeinschaft lohnen sich. |
| Abwechslung | erstes Spiel einer Art am Tag 1,0, jede Wiederholung ×0,8 | Fördert Vielfalt, bremst Dauerschleifen mit einem Spiel. |
| Tagesration | etwa 3 Stunden Backzeit je Tag und Pass | Gegen Ausnutzen und als Kinderschutz: Nach einer Weile bringt mehr Spielen nichts mehr. |
| Mindestgutschrift | z. B. 50 Brezeln, solange die Produktion klein ist | Sonst bringt Spielen ganz am Anfang nichts. |

**Hausaufträge (13.12.2026):** Backzeit-Gutscheine aus Home Assistant teilen sich die Tagesration mit den Partien, zählen aber nicht als Partie – Plan [`hausauftraege-backzeit.md`](hausauftraege-backzeit.md).

Abgebrochene Partien ohne Ergebnis und Zuschauer bekommen nichts (wie im Rekorder). Jede Partie wird nur einmal gutgeschrieben (Kennung der Partie wie bei den Glöckchen). Die Siegerehrung zeigt ein kleines Band „+15 Min. Backzeit = 2.300 🥨“ mit Verweis auf `#/brezelbach`; ist die Tagesration erreicht, ein freundlicher Hinweis („Die Öfen sind für heute voll – morgen geht's weiter“).

## 6. Phasen

### Phase 0 – Entscheidungen ([#821](https://github.com/ichthys2k/brett-und-blatt/issues/821))

Erledigt am 26.11.2026, siehe Abschnitt 2.

### Phase 1 – Kern (klein, [#822](https://github.com/ichthys2k/brett-und-blatt/issues/822)–[#825](https://github.com/ichthys2k/brett-und-blatt/issues/825))

1. **G1 – Gemalte Bilder** ([#827](https://github.com/ichthys2k/brett-und-blatt/issues/827)): Backstube als Kulisse, Brezel und Laugenbrezel, 14 Gebäude; Auswahl über den Kontaktbogen.
2. **E1 – Logikpaket `packages/brezelbach`:** reines JSON, reine Funktionen (`tick`, `click`, `buy`, `priceOf`, `production`, `rewardFor`, `sanitize`), Gebäudetabelle aus Abschnitt 4, Vitest.
3. **E2 – Seite `#/brezelbach`:** mit den Bildern aus G1, Brezel schlingen, Gebäude, Produktion, Ertrag seit dem letzten Besuch (seit #943 mit abkühlenden Öfen), Kachel auf der Startseite statt externem Link.
4. **E3 – Pass-Block `brezelbach`:** Abgleich zwischen Geräten, je Pass eigenes Dorf.
5. **E4 – Belohnung im Rekorder** mit Band in der Siegerehrung.

**Umgesetzt (26.11.2026):** Logik in `packages/brezelbach` (Kassenbuch je Gerät, `mergeBrezelbach`, `compactBrezelbach`), Seite `apps/web/src/console/brezelbach/`, Speicher `apps/web/src/lib/brezelbachStore.ts` (pass-gebunden), Pass-Block `brezelbach`, Gutschrift `apps/web/src/lib/brezelbachReward.ts` im Rekorder mit Band in der Siegerehrung, Bilder unter `apps/web/src/assets/brezelbach/` (Manifest `brezelbach.json`). Abweichungen vom Plan: Die Gebäudeliste zeigt nur gekaufte und die nächsten zwei Gebäude; die Mindestgutschrift liegt bei 5 Brezeln je Minute Backzeit (eine verlorene Kurzpartie bringt am Anfang 7,5 Brezeln) – im Probelauf prüfen, ob das reicht. Der eigenständige Emoji Clicker steht nicht mehr in der Bibliothek; Hinweis und Spielstand-Übernahme dort folgen in Phase 3.

Danach: Probelauf mit Familie oder Klasse, bevor Phase 2 beginnt.

### Phase 2 – Zünfte, Bewohner, Erfolge (mittel)

- **Zunfttage** über Patenspiele (Abschnitt 4).
- **Verbesserungen** je Gebäude (z. B. „Steinofen: Backöfen backen doppelt“) und Synergien zwischen Zünften (z. B. „Mühle +2 % je Brezelstube“).
- **Bewohner** als Album-Kapitel „Brezelbach“.
- **Erfolge** als Stempel und Pokale, kein eigenes System.
- Optional Klänge (Ofentür, Teig, Glocke des Ausrufers) – Auswahl durch Cornelius, wie bei allen Klängen.

### Phase 3 – Langzeitmotivation (mittel bis groß)

- **Stadtrecht** mit Brezelfest (Prestige).
- **Ausrufer mit Tagesaufträgen**, die Vielfalt belohnen.
- **Lernen belohnen:** Wiederholungen in Lernpaketen (#101, #103) bringen ebenfalls Backzeit (Zunft Kloster).
- **Jahreszeiten** im Dorfbild.
- **Spielstand-Übernahme** aus dem eigenständigen Emoji Clicker über einen Export-Code (Umrechnung in ein Startguthaben, nur lokal).

### Phase 4 – Klassen (groß, erst Datenschutz klären)

- **Gemeinsames Klassenziel** („Unsere Klasse baut die Hofbäckerei“): jede Partie eines Mitglieds trägt bei – kooperativ statt Wettbewerb.
- Rangliste nur als Option der Leitung, wie bei den Klassen (#151) vorgesehen.
- Die Leitung kann die Backzeit-Belohnung für ihre Klasse abschalten.

### Phase 5 – Kür

**Sichtbares Dorf:** ein gemaltes Dorfbild, in dem gekaufte Gebäude erscheinen (wie die Stationen im Tavernen-Hauptmenü); Tisch-Bildschirm; gemeinsames Backen online.

## 7. Datenmodell (Vorschlag für E1)

```ts
interface BrezelbachState {
  version: 1;
  /** Zähler je Gerät, nur wachsend (siehe Risiken). */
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

Zahlen: Die Tabelle reicht bis etwa 10^15, mit Verbesserungen und Stadtrecht weit darüber; JavaScript-Zahlen reichen bis etwa 10^308. Eine Bibliothek für große Zahlen ist nicht nötig.

## 7a. Datenschutz in Klassen (Entscheidungen vom 27.11.2026, #855)

Cornelius hat die Entscheidung am 27.11.2026 an Claude übergeben (Kommentar in #855). Sie gilt für Phase 4 (P12–P14):

1. **Klassenziel** (P13): zählt nur eine **Summe der Klasse** (gutgeschriebene Backzeit in Sekunden). Mitglieder sehen die Summe und höchstens ihren **eigenen** Beitrag, nie den anderer.
2. **Klassenkarte** (P14): Brezelbach-Angaben (Stadtstufe, Zahl der Bewohner und Stempel) nur als eigener Abschnitt „Brezelbach“ in den Karten-`sections`, **standardmäßig aus**; schaltet die Leitung ihn ein, kann jedes Mitglied ihn bei sich weiter ausblenden (`hiddenSections`).
3. **Aufbewahrung:** wie die Klasse selbst (`CLASS_TTL_MS`, ein Jahr ohne Aktivität). Verlässt jemand die Klasse oder wird entfernt, bleibt sein Beitrag in der Summe, aber ohne Zuordnung (sein Einzelwert wird gelöscht).
4. **Auf dem Server nur:** je Klasse die Ziel-Kennung und die Summe; je Mitglied (mit der vorhandenen Mitglieds-Kennung) ein nur wachsender Beitrag. **Keine** Namen, Spielstände, Geräte-Kennungen oder Brezelzahlen zusätzlich.
5. **Schalter der Leitung** (P12, umgesetzt in #856): Standard **an**; aus ruht alles Backzeit-Verdienen (Partien, Lernrunden, Tagesaufträge), Kachel, Kopfzeilen-Zähler und Seite zeigen nur einen Hinweis, der Dorfstand bleibt erhalten. Das Gerät fragt beim Start der Seiten (höchstens alle fünf Minuten) bei den Klassen des Passes nach (`ClassView.brezelbach`, `lib/classFlags.ts`, `lib/classes.ts`).
6. **Datenschutzerklärung:** der folgende Absatz steht seit 27.11.2026 (von Cornelius freigegeben) in `apps/web/src/components/LegalTexts.tsx` (Abschnitt „Klassen“):

> **Brezelbach in der Klasse:** Die Leitung kann Brezelbach für die Klasse abschalten. Ein gemeinsames Klassenziel zählt nur eine Summe der Backzeit, die Mitglieder beitragen; der Spieleserver speichert dafür je Klasse die Summe und je Mitglied einen Beitragszähler (ohne Namen, Spielstand oder Brezelzahl). Wer die Klasse verlässt, dessen Zähler wird gelöscht, die Summe bleibt. Schaltet die Leitung den Karten-Abschnitt „Brezelbach“ ein, enthält deine Klassenkarte zusätzlich die Stufe deines Dorfs und die Zahl deiner Bewohner und Stempel; du kannst diesen Teil abwählen.

7. **Klassen-Maibaum (Entscheidung 28.11.2026, umgesetzt in #987):** Ein gemeinsamer Maibaum je Klasse: Jedes Mitglied, das im Mai (Uhr des Servers) eine Partie spielt, hängt das Schild der Zunft seines Spiels an denselben Baum (sechs Schilder). **Auf Wunsch von Cornelius (28.11.2026) steht der Spielername am Schild, aber nur für Mitglieder derselben Klasse.** Auf dem Server liegen je Klasse die Bitmaske der sechs Schilder, das Jahr und je Zunft die Mitglieds-Kennung des ersten Anhängers; die Sicht liefert Name und Avatar nur an Mitglieder der Klasse, nie an Fremde oder Wartende. Verlässt jemand die Klasse, fällt seine Zuordnung weg, das Schild bleibt ohne Namen hängen. Der Maibaum wird mit der Klasse gelöscht. Datenschutzsatz in `LegalTexts.tsx`: „Beim Klassen-Maibaum merkt sich der Spieleserver je Klasse, welche der sechs Zunftschilder hängen und welches Mitglied sie angehängt hat; die Namen sehen nur die Mitglieder derselben Klasse, und wer die Klasse verlässt, dessen Schild bleibt ohne Namen hängen.“

## 7b. Gemeinsames Backen online (Konzept, Entscheidung vom 27.11.2026, #866)

**Entscheidung (Cornelius, 27.11.2026): Bonus lokal buchen.** Wer online zu dritt oder mehr spielt, bekommt einen kleinen gemeinsamen Bonus – ohne dass der Server etwas Neues erfährt.

- **Auslöser:** eine Online-Partie (`row.game.mode === 'online'`, kein Turnier) mit mindestens **drei Menschen** an den Plätzen (`seats` mit `kind: 'human'`). Das weiß jedes Gerät aus der Raumkonfiguration, die der Rekorder ohnehin bekommt.
- **Wirkung („Spielabend in der Taverne“):** Zusätzlich zum Zunfttag der Rubrik des Spiels feiern die **Wirtsleute** einen Zunfttag (30 Minuten ×2, wie jeder Zunfttag), und das Band der Siegerehrung nennt ihn. Er hängt an der Gutschrift der Partie (nur wenn die Partie Backzeit gebracht hat) und gilt damit auch nur innerhalb der Tagesration.
- **Daten:** jedes Gerät bucht den Bonus **lokal** in den eigenen Dorfstand (`startGuildDay`); der Server erfährt nichts (keine Brezelzahlen, keine Zähler, kein Raumziel). Kein gemeinsamer Raum-Balken, kein Chat, kein Wettbewerb.
- **Missbrauch:** Wer mit eigenen Geräten oder Pässen „zu dritt“ spielt, bekommt nicht mehr als die Tagesration (3 Stunden Backzeit) – der Bonus verlängert nur den Zunfttag, kein zusätzlicher Verdienst. Die Obergrenze für Zunfttage (2 Stunden voraus) bleibt.
- **Klassen:** Schaltet die Leitung Brezelbach ab (#856), entfällt auch dieser Bonus (keine Gutschrift).
- **Umsetzung:** eigenes Issue (P17a), klein: `creditInput` um die Zahl der Menschen erweitern, Test, Band.

## 8. Risiken

1. **Abgleich zwischen Geräten:** Ein Vorrat, der auf zwei Geräten wächst und ausgegeben wird, verträgt kein „jüngste Änderung gewinnt“ – dann gingen Brezeln verloren. Lösung wie Partiebuch und Narrenhof-`ledger`: Jedes Gerät führt eigene, nur wachsende Zähler für „verdient“, „ausgegeben“ und gekaufte Gebäude; zusammengeführt wird je Gerät der größere Wert, der Stand ist die Summe. Im ungünstigen Fall ist der Vorrat kurz negativ und Kaufen gesperrt; verloren geht nie etwas. Der Ertrag in Abwesenheit wird nur einmal gezählt, z. B. ab dem jüngsten `lastTick` aller Geräte.
2. **Verwechslung der Brezeln:** Die Brezeln in Marktplatz und Narrenhof gelten nur in der Partie. Die Seite spricht deshalb vom **Vorrat in der Backstube**; ein Austausch zwischen beiden ist nicht vorgesehen.
3. **Ausnutzen** (Dauerschleife mit dem kürzesten Spiel gegen „leicht“): Grundzeit nach Dauer, Abwechslung, Tagesration. Ohne öffentliche Bestenliste betrügt man mit Eingriffen in den Browserspeicher nur sich selbst.
4. **Suchtmechanik:** Idle-Spiele sind oft auf Zwang gebaut. Für eine kostenlose, werbefreie Plattform für Kinder gilt das Gegenteil (Kinderregeln in Abschnitt 2).
5. **Klassen ohne Schalter bis Phase 4:** Klassenausweise sehen Brezelbach sofort. Lenkt es im Unterricht ab, kann der Schalter für die Leitung aus Phase 4 vorgezogen werden.
6. **Umfang:** Brett & Blatt ist groß. Phase 1 bleibt bewusst schmal (ein Paket, eine Seite, ein Block, ein Haken im Rekorder), damit Brezelbach die Spiele ergänzt und nicht mit ihnen konkurriert.

## 9. Einschätzung

Die Idee passt gut: Sie gibt einen echten Grund, regelmäßig und mit verschiedenen Spielen wiederzukommen, und die Technik ist dafür fast vorbereitet (Rekorder, Pass, Stempel, Album, portierte Minigames). Brezelbach liefert eine fertige Welt mit Figuren, und die Zünfte verbinden die Spielrubriken mit Wortwitz („Brett“ und „Blatt“). Mit Lernpaketen und Mathe-Spielen hat es auch schulischen Nutzen. Phase 1 ist etwa so groß wie ein mittleres neues Spiel, mit den gemalten Bildern etwas größer; Phase 2 und 3 je ähnlich, Phase 4 hängt am Datenschutz der Klassen. Empfehlung: Phase 1 schmal bauen, mit echten Spielern prüfen, dann über Phase 2 entscheiden.

## Feste ansehen (Testdatum, 29.11.2026)

Die Fest-Listen mit den gemalten Bildern zeigen sich nur, wenn das Fest läuft. Zum Ansehen reicht ein Testdatum in der Adresse, z. B. `http://localhost:5173/?datum=2026-11-05#/brezelbach` (Schalter `?datum=`, siehe `brezelbach-weihnacht.md`; `?datum=aus` hebt ihn auf; im privaten Fenster testen). Datumsbeispiele für 2026 (Fenster aus `festWindow` in `packages/brezelbach/src/calendar.ts`):

| Fest | Testdatum |
|---|---|
| Fasching | 2026-02-12 bis 2026-02-18 |
| Brezelsonntag | 2026-03-09 bis 2026-03-15 |
| Ostern | 2026-03-29 bis 2026-04-06 |
| Mai | 2026-04-25 bis 2026-05-15 |
| Sommer | 2026-07-11 bis 2026-07-17 |
| Herbst (Drache) | 2026-10-14 bis 2026-10-30 |
| Martin | 2026-11-01 bis 2026-11-11 |

Erntedank liegt um den ersten Sonntag im Oktober, der Dorfgeburtstag um den Jahrestag der ersten Brezel (nur mit Datum im Stand).

## Gebäckwahl (#2215)

Auf der Seite lässt sich unter „Dein Gebäck“ wählen, was man antippt und sammelt: Mutschel (Standard) und Brezel von Anfang an, Keks ab 100, Lebkuchen ab 500, Hefezopf ab 1.000 und Berliner ab 2.500 Klicks von Hand. Reine Darstellung, ohne Einfluss auf Preise, Gebäude, Stadtrecht oder Produktion.

- Sorten, Satzformen, Bilder und Bedingungen: `packages/brezelbach/src/pastry.ts` (`PASTRIES`). Eine neue Sorte ist ein Eintrag dort plus ein Bild `apps/web/src/assets/brezelbach/klick-<id>.webp`.
- Sätze werden für die Mutschel geschrieben und mit `pastryText` grammatisch angepasst. Neue Texte zum Klickgebäck damit ausgeben und auf Keks prüfen.
- Die Wahl steht je Gerät im Kassenbuch (`pastry`), beim Abgleich gilt die jüngste.
- Orts- und Festnamen, Festtexte, Widget, Erweiterung, VR und 3D-Welten bleiben bei der Mutschel.
