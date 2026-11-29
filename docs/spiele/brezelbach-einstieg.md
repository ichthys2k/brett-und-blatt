# Brezelbach: Einstieg ohne Überforderung – Plan

Stand: 29.11.2026, **umgesetzt (E1–E4)** auf Zweig `claude/awesome-davinci-rq4tkg`, siehe Abschnitt 8. Anlass: Cornelius findet die Seite `#/brezelbach` für neue Spieler unübersichtlich; der eigenständige Emoji Clicker und Cookie Clicker führen ihre Funktionen nach und nach ein. Dieser Plan misst den Ist-Stand, fasst zusammen, wie Cookie Clicker freischaltet, und schlägt eine Reihenfolge für Brezelbach vor. Issue [#1029](https://github.com/ichthys2k/brett-und-blatt/issues/1029). Verwandt: [`brezelbach.md`](brezelbach.md), [`brezelbach-cookie-vergleich.md`](brezelbach-cookie-vergleich.md).

## 1. Ist-Stand (gemessen 29.11.2026)

Stand `main` a2958ea, Dev-Server, **frischer Spielstand**, Handy 390 × 844, Weihnachtsbäckerei läuft (1. Advent). Gemessen mit Playwright an `.kns-main` und den Abschnitten der Seite.

- Seitenhöhe **etwa 20.300 px** (rund 24 Bildschirme), 64 Knöpfe, 14 Schalter.
- **137 Platzhalter**: 74 × „Noch nicht gefunden“, 63 × „Noch offen“.
- Der erste Bildschirm ist schon schlicht (Backstube, Vorrat, Brezel) – das Problem ist alles darunter.

| Abschnitt | Höhe | Bemerkung |
|---|---|---|
| Deine Backstube (Brezel) | 400 px | gut |
| Der Ausrufer | 220 px | Auftrag braucht Partien – vor dem ersten Gebäude verfrüht |
| Adventskalender | 320 px | saisonal, sofort da |
| Die Weihnachtsgeschichte | 1.110 px | 13 gesperrte Figuren |
| Der Nikolaus von Brezelbach | 200 px | |
| Weihnachtsgebäck | 1.090 px | 8 Sorten mit Preisen bis Millionen |
| Gebäude | 380 px | 3 Gebäude sichtbar (gekaufte + `PREVIEW_AHEAD` = 2) |
| Bewohner | 110 px | „0 von … eingezogen“ |
| Erfolge | 1.960 px | 63 × „Noch offen“ |
| **Das Jahr in Brezelbach** (`FestSection`) | **9.250 px** | alle 9 Feste, 61 leere Fundstücke – fast die halbe Seite |
| Deine Backstube (Name, Stempelbuch) | – | Einstellung |
| Backbuch | 840 px | Statistik mit lauter Nullen |
| Alter Emoji Clicker | 210 px | Übernahme, nur für Umsteiger |
| Goldene Brezel | 730 px | Erklärung aller Wirkungen, bevor je eine kam |
| Der Hof | 130 px | Link |
| Jahreszeiten-Events | 2.070 px | 14 Schalter, reine Einstellungen |
| Backzeit verdienen | 280 px | wichtig: Weg zu den Spielen |

**Schon gut gelöst** (erscheinen erst mit Inhalt): Verbesserungen, Ehrenplätze, Stadtrecht, Entdeckungsbaum, Sauerteig (`SourdoughSection`), Dorfbild, Klassenziel, Geschichte und Gebäck außerhalb der Saison. Die Regeln dafür stehen aber verstreut in `ConsoleBrezelbach.tsx` und den einzelnen Abschnitten.

## 2. Wie Cookie Clicker freischaltet

Quelle: Quelltext `main.js` (Spiegel `github.com/ozh/cookieclicker`, „copyright Orteil, 2013-2026“); die Originalseite und das Wiki waren aus der Cloud-Umgebung nicht erreichbar. Der eigenständige Emoji Clicker (thecrazygerman.de) ist noch nicht untersucht.

- **Start:** großer Keks, Zähler, Nachrichtenband; im Laden nur der Cursor, dahinter höchstens **zwei dunkle „???“**, alles Weitere unsichtbar.
- **Sichtbar nach Verdientem, kaufbar nach Vorrat:** Ein Gebäude wird enthüllt, sobald die *insgesamt verdienten* Kekse seinen Grundpreis erreichen oder es einmal gekauft wurde (`cookiesEarned>=basePrice || bought>0`); ob es leistbar ist, zeigt nur die Helligkeit. Einmal enthüllt bleibt es sichtbar.
- **Upgrades** erscheinen erst, wenn das passende Gebäude da ist (1, 5, 25, 50 … Stück) oder ab 1/20 ihres Preises – so gibt es früh ein Sparziel.
- **Große Systeme als Kapitel:** goldene Kekse ab Minute 5 (Überraschung, kein Menü), Zuckerstücke ab 1 Mrd. Kekse, Minispiele ab Gebäudestufe 1, Drache nach dem ersten Neustart. Der Neustart-Knopf zeigt seine Zahl erst, wenn er etwas bringt.
- **Leere Bereiche bleiben weg** (Statistik-Abschnitte nur mit Inhalt).
- **Jede Freischaltung kurz melden**, ohne blockierendes Fenster; das Nachrichtenband erzählt passend zum Fortschritt.

## 3. Grundsätze für Brezelbach

1. Am Anfang **eine Handlung**: Brezel schlingen, ein Kauf.
2. **Nur das Nächste ankündigen**, als Umriss „???“ – höchstens ein bis zwei Schritte voraus.
3. **Sichtbar nach insgesamt Gebackenem** (`totalEarned`, nie fallend), **kaufbar nach Vorrat**. Was einmal frei war, bleibt frei – auch nach dem Stadtrecht-Neustart.
4. **Sammlungen zeigen Gefundenes**, dazu eine Zahl („2 von 8“) und das Nächste – keine Wände aus Platzhaltern.
5. **Einstellungen gehören nicht ins Spiel**, sondern in ein eigenes Fenster.
6. **Erklärungen erst, wenn das Erklärte passiert** (goldene Brezel, Sauerteig).
7. **Jede Freischaltung kurz ansagen** (Banner wie „Neuer Bewohner“), mit Sprung zum Abschnitt.
8. Kinderregeln bleiben: nichts verfällt, kein Druck – Verstecktes ist nur *noch nicht gezeigt*, nie verloren.

## 4. Vorschlag

### 4.1 Eine zentrale Regel

Reine, getestete Funktion in `packages/brezelbach` (z. B. `src/unlocks.ts`), nach dem Vorbild von `tableLayout`:

```ts
type Feature = 'herald' | 'earn' | 'book' | 'residents' | 'stamps' | 'golden' | 'hof' | 'fest' | 'xmasStory' | 'xmasTreats' | 'santa' | 'settings' | …;
function unlockedFeatures(state: BrezelbachState, now: number): Set<Feature>;
```

Alle Abschnitte fragen nur noch diese Funktion. *Umgesetzt ohne eigenen Speicher:* Die Regeln beruhen nur auf Größen, die nie fallen (insgesamt gebacken, je gekauft, je gespielt, Stadtrecht), deshalb bleibt Freigeschaltetes auch nach einem Neustart und auf jedem Gerät frei. Nur welche Ansagen schon gezeigt wurden, merkt sich der Browser. **Bestehende Spieler** haben wegen ihrer Summen sofort alles wie bisher; Umsteiger mit Übernahme aus dem Emoji Clicker ebenso.

### 4.2 Reihenfolge beim Einstieg (Schwellen als Ausgangswerte)

| Wann | Neu sichtbar |
|---|---|
| Start | Backstube mit Brezel; Gebäude: Teigschüssel und **ein** „???“; Hinweis „Backzeit verdienen“ klein unter der Brezel |
| erste Teigschüssel | Ausrufer, „Backzeit verdienen“ als Abschnitt |
| etwa 100 🥨 insgesamt | Backbuch (nur Zeilen mit Inhalt) |
| zweites Gebäude bzw. ca. 120 🥨 | nächstes „???“ wird zum Backofen |
| erster Bewohner | Bewohner |
| erster Stempel | Erfolge |
| erste goldene Brezel erschienen | Erklärung „Goldene Brezel“ |
| erste Partie gespielt | Der Hof |
| Fest läuft **und** erstes Gebäude steht | dieses Fest; Weihnachten gestaffelt: Adventskalender sofort, Gebäck ab Backofen, Nikolaus und Geschichte ab dem ersten Fund bzw. Türchen |
| immer (aber im Fenster) | Einstellungen |

Feinabstimmung nach einem Probelauf mit `test/sim.ts`: Ziel ist, dass in den ersten 5 Minuten etwa alle 30–60 Sekunden etwas Neues erscheint.

### 4.3 Sammlungen kürzen (größter Gewinn, wenig Aufwand)

- **Das Jahr in Brezelbach:** nur das **laufende oder nächste Fest** mit Zähler „2 von 8 gefunden“ und nur gefundenen Stücken plus dem nächsten als Umriss; der ganze Jahreskalender öffnet auf Knopfdruck („Alle Feste ansehen“). Spart etwa 9.000 px.
- **Erfolge:** errungene Stempel plus die nächsten 3 offenen je Gruppe, Rest als „noch n weitere“. Gruppen ohne errungene Stempel nur als Zeile.
- **Weihnachtsgeschichte:** gefundene Figuren plus **eine** nächste als Umriss.
- **Weihnachtsgebäck:** gekaufte Sorten plus die nächste.

### 4.4 Einstellungen in ein Fenster

Jahreszeiten-Events (14 Schalter), Backstube benennen, Stempelbuch-Erklärung und „Alter Emoji Clicker“ wandern in ein Fenster „Einstellungen“ (Knopf ⚙ im Kopf der Seite oder Menü „⋯“, Baustein `KnsDialog`/`KnsSheet`). Für Umsteiger bleibt die Übernahme als **einmaliger Hinweis** oben sichtbar, solange insgesamt weniger als etwa 1.000 🥨 gebacken sind.

### 4.5 Ansagen

Neues Banner „Neu in Brezelbach: …“ im vorhandenen Stapel (wie „Neuer Stempel“), mit Knopf „Ansehen“, der zum Abschnitt springt (`data-kns-id`). Mehrere Freischaltungen auf einmal werden zusammengefasst. Bei „weniger Bewegung“ ohne Animation.

### 4.6 Später: Unterreiter

Wenn 4.1–4.5 stehen, die Seite mit `KnsSubTabs` gliedern; ein Reiter erscheint erst mit Inhalt und trägt dann einen Punkt „Neu“:

- **Backstube:** Brezel, Gebäude, Verbesserungen, Sauerteig, Ehrenplätze
- **Dorf:** Dorfbild, Bewohner, Ausrufer, Stadtrecht, Entdeckungsbaum, Hof
- **Sammlung:** Erfolge, Feste, Weihnachten
- **Backbuch**

Controller: Reiter mit den Schultertasten wie überall in der Konsole.

## 5. Erwartete Wirkung

Mit 4.3 und 4.4 schrumpft die Seite eines Neulings von etwa 20.300 px auf grob 3.500 px (etwa 4 Bildschirme); mit 4.2 zu Beginn auf rund 1,5 Bildschirme. Für fortgeschrittene Spieler ändert sich nur, dass Feste, Erfolge und Einstellungen kompakter sind.

## 6. Schritte

1. ✅ **E1** – 4.3 und 4.4: Sammlungen kürzen, Einstellungsfenster (klein, sofort spürbar).
2. ✅ **E2** – 4.1 und 4.2: `unlockedFeatures` mit Tests (ohne eigenen Speicher, siehe 4.1), Abschnitte darauf umstellen.
3. ✅ **E3** – 4.5: Ansagen für Freischaltungen.
4. ✅ **E4** – 4.6: Unterreiter (gleich mit umgesetzt).
5. Offen: Einstieg des eigenständigen Emoji Clickers ansehen (thecrazygerman.de für die Cloud-Umgebung freigeben) und abgleichen.

Prüfung je Schritt: `corepack pnpm check`, Messung wie in Abschnitt 1 (frischer Stand und fortgeschrittener Stand), `node scripts/konsole-gesamtprobe.mjs` für Fokus und Controller.

## 7. Entscheidungen

Cornelius hat das Issue am 29.11.2026 zur Umsetzung freigegeben („Arbeite das ganze Projekt ab“). Die offenen Fragen sind mit den Vorschlägen dieses Plans beantwortet; alles lässt sich nach dem Probelauf ändern:

- Schwellen wie in Abschnitt 8, gestaffelt statt alles beim ersten Gebäude.
- Feste: laufende und das nächste, Kalender auf Knopfdruck.
- Einstellungen als Fenster ⚙.
- Unterreiter ja; die Brezel bleibt über den Reitern immer sichtbar (wie der Keks bei Cookie Clicker), damit keine goldene Brezel verpasst wird.

## 8. Umsetzung (29.11.2026)

| Wann | Neu sichtbar |
|---|---|
| Start | Backstube mit Brezel, Gebäude: Teigschüssel und ein Umriss „???“; unten der Hinweis für Umsteiger |
| erstes Gebäude | Ausrufer, Backzeit verdienen, Reiter „Dorf“ (Dorfbild) |
| 60 🥨 insgesamt | Bewohner |
| 100 🥨 | Backbuch und Stempel (Reiter „Backbuch“) |
| 200 🥨 | Feste und Weihnachtsbäckerei (Reiter „Feste“) |
| Backofen oder 500 🥨 | Weihnachtsgebäck und Nikolaus |
| erste Partie oder 1.000 🥨 | Der Hof |
| erste goldene Brezel abgeholt | Erklärung der goldenen Brezel |
| Stadtrecht | alles |

Eine erste Partie schaltet Ausrufer, Backzeit, Bewohner, Backbuch, Feste und Hof sofort frei – wer über die Spiele kommt, kennt das Prinzip schon. Ein Gebäude wird sichtbar, sobald es je gekauft oder die Hälfte seines Grundpreises gebacken ist.

**Dateien:** `packages/brezelbach/src/unlocks.ts` (`unlockedFeatures`, `revealedBuildings`, Schwellen als Konstanten), `test/unlocks.test.ts`; `apps/web/src/console/brezelbach/ConsoleBrezelbach.tsx` (Reiter, Ansagen, Einstellungsfenster), `FestSection.tsx`, `StoryShelf.tsx`, `TreatShelf.tsx`, `brezelbach.css`.

**Gemessen** (Handy 390 × 844, Weihnachtsbäckerei):

| Stand | vorher | nachher |
|---|---|---|
| frisch | 20.300 px, 137 Platzhalter | 1.260 px, 0 Platzhalter |
| nach dem ersten Gebäude | – | 2.220 px, 2 Reiter |
| fortgeschritten, Reiter Backstube / Dorf / Feste / Backbuch | eine Seite | 4.190 / 2.940 / 3.630 / 3.880 px |

Bedienung mit Pfeiltasten geprüft (Reiter, Gebäude, Einstellungen erreichbar), kleinste Ziele 48 px. Brezelbach ist nicht Teil von `scripts/konsole-gesamtprobe.mjs`; die Gesamtprobe der übrigen Seiten bleibt grün.

Offen: Einstieg des eigenständigen Emoji Clickers zum Vergleich ansehen (thecrazygerman.de aus der Cloud nicht erreichbar); Schwellen nach einem Probelauf mit Kindern feinjustieren.
