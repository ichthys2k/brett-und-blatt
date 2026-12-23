# Rumpelpfad – Hindernisrennen mit Testlevel für bis zu 64 Läufer

Stand: 18.12.2026 · Aufruf `#/rumpelpfad[/<code>]` (unverlinkt, wie `#/spielwiese` und `#/bewegungslabor`) · Code in `apps/web/src/console/rumpelpfad/`

## Idee

Ein kleines Echtzeit-Minispiel in der Art der Massen-Hindernisrennen: alle starten gleichzeitig hinter einem Gatter, laufen über eine Strecke mit wechselnden Hindernissen und wollen als Erste ins Ziel. Das Levelgefühl (kurze, klar lesbare Abschnitte, jeder mit einer eigenen Hauptidee, sofortiger Neustart am Rastplatz) orientiert sich an Plattform-Spielen mit Rastplätzen. Es ist ein eigenes Spiel und bildet keinen Titel nach. Kinderregeln wie überall: kein Schaden, kein Ausscheiden; wer in die Leere fällt, springt zum letzten Rastplatz.

Zweck: Testlevel für die bisherigen Teile der 3D-Engine (Bewegungskern mit Oberflächen, Wänden, Stoß, Serverzeit, Detailstufen, Welt-Räume mit 64 Plätzen) und Lasttest für 64 Läufer.

## Ablauf einer Runde (alles Funktion der Serverzeit, kein Host nötig)

`roundAt(serverMs)` in `rumpelCourse.ts`: 12 s Vorlauf (Gatter zu, alle stehen auf ihren Startplätzen), 150 s Rennen, 12 s Ergebnis, dann nächste Runde (alle zurück an den Start). Im Einzelspiel beginnt die erste Runde beim Betreten. Zielzeiten gehen als Ereignis `finish` an alle (Client-Autorität, Plausibilität des Raums bleibt); die Rangliste der Runde zeigt die zehn Schnellsten, Beitretende holen den Stand per Snapshot.

## Strecke (rund 235 m, ein Abschnitt je Hauptidee)

1. **Start**: 64 Plätze in 8 Spalten (`startSlot`), Gatter (Collider wird zum Rennstart abgeschaltet).
2. **Wippelbalken**: drei niedrige Drehbalken (Säule fest, Balken nur Trefferprüfung): überspringen.
3. **Bröckelfeld**: 6 × 5 Platten über der Leere, Warnfarbe, dann weg; in jeder Reihe stehen immer mindestens drei.
4. **Klopfergasse**: drei Klopfer fahren quer, Geländer halten auf dem Weg.
5. **Eis-Slalom** mit Pfeilern, dann **Rückwärtsband** mit Hürden.
6. **Trampolin** und **fahrende Plattformen** (drei Bahnen, versetzt) über 16 m Leere.
7. **Rampe** (25°) auf ein 4 m hohes **Gegenwind-Deck** mit zwei Drehbalken; Absprung vom Deck ist erlaubt.
8. **Dreh-Finale** mit drei dichten Drehbalken und Zielbogen.

Hindernisse sind reine Funktionen der Serverzeit (`sweeperAngle`, `pistonZ`, `tileState`; Plattformen über `platformClockRef`), deshalb sehen alle dieselbe Lage ohne Datenverkehr. Treffer prüft jeder bei sich selbst (`sweeperHit`, `pistonHit`) und wendet sie als Stoß an (`applyPush`, Stolpern, kurze Erholung).

## Nicht zu umgehen (23.12.2026)

- Drehbalken reichen immer über die ganze Wegbreite (16 m), Klopfer fahren bis ans Geländer. Neue Hindernisse dieser Art dürfen keine dauerhaft sichere Spur lassen (Test in `rumpelpfad.test.ts`).
- Geländer und Startgatter haben eine unsichtbare Sperre bis 4,5 m ohne Wandsprung und Kantengriff (`barrierTop`): Vorher ließ sich auf das 1,4 m hohe Geländer springen (Sprunghöhe rund 1,8 m).
- Allein startet „Nochmal laufen“ auf der Ergebniskarte sofort eine neue Runde; im Raum läuft die Runde für alle weiter.

## 64 Läufer

- Raum: Welt-Raum mit bis zu 64 Mitgliedern (#1669), Posen nur an Nahe (#1670). Startplatz = Rang der eigenen Kennung unter allen (`slotIndexFor`), also für alle verschieden und ohne Absprache.
- **Testmenge** (Knopf oder `#/rumpelpfad?geister=63`): 15, 31 oder 63 Geister laufen die Strecke ab (`crowdPose`), damit sich 64 Läufer auch allein ansehen lassen. Geister sind keine Hindernisse für andere und ignorieren Hindernisse.
- Detailstufen: `RemoteFigures` hat `maxFull` (hier die nächsten zwei Fernfiguren voll), `hidePets` (keine Passtiere bei Fernfiguren) und `instanced` (alle übrigen als gebündelte Kapseln, `FarCrowd`, höchstens sechs Zeichenaufrufe).

## Messwerte (Chromium mit Software-Rendering, nur Richtwerte)

Eine volle Fernfigur mit Passtier kostet etwa **40 Zeichenaufrufe**, nicht 12 wie `LOD_FULL_DRAW_COST` annimmt (`packages/welt3d/src/net/lod.ts`). Ohne Begrenzung: 534 Aufrufe bei 64 Läufern am Start; mit `maxFull = 2`, gebündelten Kapseln, gebündelten Bröckelplatten und ohne Fern-Passtiere: etwa 150. Das Budget von 100 wird trotzdem überschritten (die HUD-Zeile warnt). Offene Ausbauten: `LOD_FULL_DRAW_COST` auf den gemessenen Wert, Passtiere der Fernfiguren weglassen, Platten und Plattformen bündeln.

## Prüfen

`apps/web/test/rumpelpfad.test.ts`: Leveldaten, Zeitfunktionen, Runden, Rangliste, Netz-Prüfungen, 64 Startplätze, Testgeister, Simulation mit 63 Nachbarn und echte Rapier-Proben (Gatter, Bröckelplatte, Rampe, Band, Absturz).

## Offen

Handy- und Gamepad-Abnahme durch Cornelius; Lasttest mit echten 64 Browsern (`scripts/welt-last-64.mjs` kennt das Rennen nicht); Klänge; gemalte Kulisse statt Himmelblau; Eintrag als Spiel in der Bibliothek, sobald es freigegeben wird.

## Lasttest (18.12.2026)

`node scripts/welt-last-64.mjs --rennen` (gegen den lokalen Spieleserver) lässt 64 nachgebaute Läufer mit 20 Hz Posen senden, in +X zum Ziel laufen und dort ein `finish`-Ereignis schicken. Ergebnis über 60 s: keine Serverfehler, keine Trennungen, kein Zurücksetzen, Median 1,3 KiB/s hoch und 4,8 KiB/s runter je Spieler, Uhr-Streuung 4,6 ms. Der Test deckt nur das Netz ab (Zeichenlast und Rapier laufen im Browser, siehe Messwerte oben); nicht auf Cloudflare gemessen.
