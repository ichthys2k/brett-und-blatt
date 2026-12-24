# Schneeballwiese (#2107, A2) – ersetzt

> **Seit 24.12.2026 ersetzt:** Die Schneeballwiese gibt es nicht mehr. An ihre Stelle tritt die Spielart „Arena“ im [Schneegestöber](schneegestoeber.md) (Abschnitt „Arena“); `#/schneeball`, die Kachel und das Tor in Mutschelbach führen dorthin. Geblieben ist der Wurf-Baustein (Test jetzt `packages/welt3d/test/welt3d-wurf.test.ts`). Der Text darunter beschreibt den alten Stand.

Gewaltfreies 3D-Wurfspiel unter `#/schneeball`, erstes Spiel auf dem neuen Wurf-Baustein.

- **Baustein** `packages/welt3d/src/light/throwable.ts` (`@brett-und-blatt/welt3d/light`): Ball mit festem Schritt `THROW_DT` (gleiche Eingabe, gleiche Bahn), Schwerkraft und Luftwiderstand, Treffer gegen Kugelformen (`ThrowTarget`, bewegte Ziele als Funktion der Schrittzahl), Schleuder-Geste `aimFromPull`, Vorschau `simulateThrow`, `throwableContractChecks`. **Treffer sind nie Schaden**: der Baustein meldet nur die Kennung eines Ziels. Ziele sind Dinge (Schneemänner, Scheiben, Körbe), nie Personen; es gibt keine Lebenspunkte und keine Waffen.
- **Spiel** `apps/web/src/console/schneeball/`: `snowCourse.ts` (reine Logik: sieben Ziele, zehn Bälle, 17 Punkte, drei Sterne ab 5/10/15, Bestwert je Gerät unter `brett-und-blatt:schneeball-best`), `SnowStage.tsx` (three, nur über `React.lazy`), `ConsoleSnow.tsx`. Keine Rangliste, nur der eigene Bestwert.
- **Tests** `apps/web/test/schneeball.test.ts`: Vertragsprüfung des Bausteins und, dass jedes Ziel zu jeder Startzeit mit einem Wurf erreichbar ist (Rastersuche).
- **Offen:** gemeinsam im Raum (Teamsumme, Ereignisprotokoll wie `golfMatch.ts`), Wasserballon als zweiter Parameter­satz, Controller-Zeiger prüfen, Handy-Abnahme, Schneeballkorb als Ziel mit Kenney-Modell.
