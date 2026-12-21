# Minigolf (B1, #2112)

Stand 20.12.2026 · Aufruf `#/minigolf` · Code `apps/web/src/console/minigolf/` · Teil von #2107 (3D-Engine-Genres).

- **Ablauf:** Ziehen (Maus oder Finger) gegen die Schlagrichtung, Länge = Stärke, loslassen. Sechs Bahnen, danach Gesamtergebnis mit Bestwert auf dem Gerät.
- **Kinderregeln:** kein Schaden, keine Strafschläge, keine Rangliste; Wasser setzt zurück; nach 8 Schlägen zählt die Bahn.
- **Logik** (`golfCourse.ts`): Kreis gegen Rechtecke in der Ebene statt Rapier, damit sie exakt und deterministisch bleibt (gleiche Bahn auf allen Geräten, später für Mehrspieler). Bahnen sind Daten (`GOLF_LEVELS`); Prüfung durch Strahlsuche in `apps/web/test/minigolf.test.ts`.
- **Zu mehreren (B1b, 21.12.2026):** privater Raum `#/minigolf/<Code>` (Menü „Zu mehreren“, nie öffentlich gelistet, keine Freitexte), Warteraum, dann reihum ein Schlag je Person auf derselben Bahn (Bahn *h* beginnt Person *h mod n*). Logik `golfMatch.ts`: Der Stand ist eine reine Funktion des Ereignisprotokolls (`start`, `shot`, `rest`, `next`; erste Meldung je Schlüssel gewinnt), Wiedereinstieg über `sync`/`log`. Das Ergebnis eines Schlags meldet der Schlagende selbst (`rest`, die anderen rechnen nur zur Anzeige mit, weil `Math.sin` in Browsern abweichen kann); ist er gegangen, meldet die erste andere anwesende Person. Abwesende halten die Bahn nicht auf. Ohne Rangliste: Namen alphabetisch, Schläge je Person und „Zusammen“ gegen die Par-Summe. Ereignisse laufen als `worldEvent` (`{"k":"golf",…}`, höchstens 10/s, reicht). Oberfläche `GolfRoom.tsx`, Bühne mit `match`-Ansicht in `GolfStage.tsx`, Tests `apps/web/test/minigolf-match.test.ts`. Bewusst **nicht** auf `roundKit`: dessen Phasen sind eine Funktion der Serverzeit, ein Zugspiel wartet aber auf Menschen. Offen: Neustart im selben Raum, Sprache im Raum, Handy-Abnahme zu zweit.
- **Nächste Schritte:** Schlägerschwung (`club-red`) und Windmühle (`windmill`) als Deko; Controller-Zeiger prüfen; Bahnen 7–9.

- **Optik und Klang (20.12.):** Bahn, Banden, Ball und Fahne kommen aus dem Kenney-Minigolf-Kit (`minigolf-kit`, 11 Modelle im Manifest), Sand, Eis und Wasser sind flache Farbflächen. Klänge: Schlag `kenney-aufprall-weich`, Bande `kenney-aufprall-holz`, Wasser `kenney-hud-geht-nicht`.
  Loch `kenney-jingle-ziel`. Die Fachlogik kennt keine Modelle; `GolfBall.bounces` dient nur den Klängen.
