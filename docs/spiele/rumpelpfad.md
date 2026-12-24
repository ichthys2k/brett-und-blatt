# Rumpelpfad – Hindernisrennen mit Testlevel für bis zu 64 Läufer

Stand: 24.12.2026 · Aufruf `#/rumpelpfad[/<code>]` (unverlinkt, wie `#/spielwiese` und `#/bewegungslabor`) · Code in `apps/web/src/console/rumpelpfad/`

## Idee

Ein kleines Echtzeit-Minispiel in der Art der Massen-Hindernisrennen: alle starten gleichzeitig hinter einem Gatter, laufen über eine Strecke mit wechselnden Hindernissen und wollen als Erste ins Ziel. Das Levelgefühl (kurze, klar lesbare Abschnitte, jeder mit einer eigenen Hauptidee, sofortiger Neustart am Rastplatz) orientiert sich an Plattform-Spielen mit Rastplätzen. Es ist ein eigenes Spiel und bildet keinen Titel nach. Kinderregeln wie überall: kein Schaden, kein Ausscheiden; wer in die Leere fällt, springt zum letzten Rastplatz.

Zweck: Testlevel für die bisherigen Teile der 3D-Engine (Bewegungskern mit Oberflächen, Wänden, Stoß, Serverzeit, Detailstufen, Welt-Räume mit 64 Plätzen) und Lasttest für 64 Läufer.

## Ablauf einer Runde (alles Funktion der Serverzeit, kein Host nötig)

`roundAt(serverMs)` in `rumpelCourse.ts`: 12 s Vorlauf (Gatter zu, alle stehen auf ihren Startplätzen), 180 s Rennen (bis 24.12.2026: 150 s), 12 s Ergebnis, dann nächste Runde (alle zurück an den Start). Im Einzelspiel beginnt die erste Runde beim Betreten. Zielzeiten gehen als Ereignis `finish` an alle (Client-Autorität, Plausibilität des Raums bleibt); die Rangliste der Runde zeigt die zehn Schnellsten, Beitretende holen den Stand per Snapshot.

## Strecke (rund 355 m bis ins Ziel, ein Abschnitt je Hauptidee)

1. **Start**: 64 Plätze in 8 Spalten (`startSlot`), Gatter (Collider wird zum Rennstart abgeschaltet).
2. **Wippelbalken**: drei Drehbalken überspringen.
3. **Bröckelfeld**: 6 × 5 Platten über dem Wasser; in jeder Reihe stehen immer mindestens drei.
4. **Kugelberg** (0 → 8,5 m): mannshohe Kugeln (Radius 1,25 m) aus fünf Toren rollen entgegen.
5. **Klopfergasse** auf der Hochebene.
6. **Eisrutsche** hinab auf 4 m mit Pfeilern, dann **Rückwärtsband** mit Hürden.
7. **Trampolin** und drei **fahrende Plattformen** über 16 m Wasser.
8. **Kugelrinne** (4 → 9 m): größere Kugeln (1,6 m) pendeln in einer Mulde; je Seite eine Randrinne, damit auch am Geländer welche kommen.
9. **Gegenwind** mit zwei Drehbalken, Hang hinab, **Finale** mit drei Drehbalken und Zielbogen.

Zehn Rastplätze (Banner am Rand), der längste Abstand ist gut 60 m. Hindernisse sind reine Funktionen der Serverzeit, deshalb sehen alle dieselbe Lage ohne Datenverkehr. Treffer prüft jeder bei sich selbst (`obstacleHitAt`) und wendet sie als Stoß an (Stolpern, kurze Erholung, kein Schaden).

## Kugelbahnen (`kugelbahn.ts`, 24.12.2026)

- Weg aus der gemeinsamen Ballphysik `@brett-und-blatt/physik3d/roll`. Gelände und Würfe nutzen nur + − · ÷ und `turnSin`, deshalb ist jeder Lauf auf jedem Gerät Zahl für Zahl gleich. Jeder Wurf (`pattern`: Tor, Tempo, Querschub) wird einmal gerechnet und nach der Serverzeit abgelesen (`ballsAt`); beim Betreten rechnet das Bild je Takt einen vor.
- 0,9 s vor dem Wurf leuchtet das Tor. Am Fuß zerplatzen die Kugeln an einer Palisade; Läufer passen hindurch, davor ist es sicher.
- Ein Treffer stößt zurück und zur Seite und lässt die Figur hüpfen (`BALL_LIFT`).
- Neue Würfe: keine Spur darf über die ganze Länge frei bleiben, und der Probeläufer (`apps/web/test/rumpelLaeufer.ts`) muss rennend und gehend hinaufkommen.

## Bild, Klang, Gefühl

`RumpelWelt.tsx` (Strecke, See, Hügel, Himmel, Zielbogen), `rumpelLandschaft.ts` (Gelände und Kenney-Zierde als Daten), `RumpelHindernisse.tsx` (alles Bewegte und die runden Schatten in höchstens fünf Zeichenaufrufen), `RumpelMenge.tsx` (ferne Läufer mit eigenem Aussehen), `RumpelErlebnis.tsx` (Staub, Funken, Spritzer, Konfetti, Kamerastoß, Vibration, vorhandene Klänge). Zum Ausprobieren eines Abschnitts allein: `#/rumpelpfad?technik=1&ab=<rastplatz>` (`wip`, `brk`, `kugel`, `klo`, `eis`, `band`, `plat`, `rinne`, `deck`, `fin`); so ein Lauf zählt nicht als Bestzeit.

Bestzeiten liegen seit dem Umbau unter `rumpelpfad-2` (`RUMPEL_BEST_KEY`); die der alten Strecke bleiben unter `rumpelpfad` liegen. Richtzeit für drei Sterne: 85 s.

## Nicht zu umgehen (23.12.2026)

- Drehbalken reichen immer über die ganze Wegbreite (16 m), Klopfer fahren bis ans Geländer. Neue Hindernisse dieser Art dürfen keine dauerhaft sichere Spur lassen (Test in `rumpelpfad.test.ts`).
- Geländer und Startgatter haben eine unsichtbare Sperre bis 4,5 m ohne Wandsprung und Kantengriff (`barrierTop`): Vorher ließ sich auf das 1,4 m hohe Geländer springen (Sprunghöhe rund 1,8 m).
- Allein startet „Nochmal laufen“ auf der Ergebniskarte sofort eine neue Runde; im Raum läuft die Runde für alle weiter.

## 64 Läufer

- Raum: Welt-Raum mit bis zu 64 Mitgliedern (#1669), Posen nur an Nahe (#1670). Startplatz = Rang der eigenen Kennung unter allen (`slotIndexFor`), also für alle verschieden und ohne Absprache.
- **Testmenge** (Knopf oder `#/rumpelpfad?geister=63`): 15, 31 oder 63 Geister laufen die Strecke ab (`crowdPose`), damit sich 64 Läufer auch allein ansehen lassen. Geister sind keine Hindernisse für andere und ignorieren Hindernisse.
- Detailstufen: Die nächsten zwei Fernfiguren zeichnet `AvatarRig3D` voll, alle übrigen bis 80 m `RumpelMenge` als Klötzchen in einem gemeinsamen Zeichenaufruf, jede mit ihrem eigenen Aussehen aus dem Pass (vorher farbige Kapseln). Passtiere zeigt nur die eigene Figur.

## Messwerte (Chromium mit Software-Rendering, 844 × 390, nur Richtwerte)

Mit 63 Geistern: 28 bis 41 Zeichenaufrufe und 52 000 bis 63 000 Dreiecke, mit „Figur rund“ 42 bis 55 Aufrufe und bis 85 000 Dreiecke. Allein am Start 33 bzw. 47 Aufrufe. Budget 100.

## Prüfen

`apps/web/test/rumpelpfad.test.ts`: Leveldaten, Zeitfunktionen, Runden, Rangliste, Netz-Prüfungen, 64 Startplätze, Testgeister, Simulation mit 63 Nachbarn und echte Rapier-Proben (Gatter, Bröckelplatte, Band, Absturz). `apps/web/test/rumpelKugeln.test.ts`: Kugelbahnen (gleich auf jedem Gerät, angekündigt, keine freie Spur, ausweichbar) und ganze Läufe vom Start ins Ziel.

## Offen

Handy- und Gamepad-Abnahme durch Cornelius; Lasttest mit echten 64 Browsern; Eintrag als Spiel in der Bibliothek, sobald es freigegeben wird.

## Lasttest (18.12.2026, nach dem Umbau am 24.12.2026 wiederholt)

`node scripts/welt-last-64.mjs --rennen` (gegen den lokalen Spieleserver) lässt 64 nachgebaute Läufer mit 20 Hz Posen senden, in +X zum Ziel laufen und dort ein `finish`-Ereignis schicken. Ergebnis über 60 s: keine Serverfehler, keine Trennungen, kein Zurücksetzen, Median 1,3 KiB/s hoch und 4,8 KiB/s runter je Spieler, Uhr-Streuung 4,6 ms. Der Test deckt nur das Netz ab (Zeichenlast und Rapier laufen im Browser, siehe Messwerte oben); nicht auf Cloudflare gemessen. Am 24.12.2026 über 80 s bis x = 355: wieder keine Fehler, Trennungen oder Rücksetzer, über 30 s 1,3 KiB/s hoch und 5,1 KiB/s runter je Spieler.
