# Minigolf (B1, #2112)

Stand 20.12.2026 · Aufruf `#/minigolf` · Code `apps/web/src/console/minigolf/` · Teil von #2107 (3D-Engine-Genres).

- **Ablauf:** Ziehen (Maus oder Finger) gegen die Schlagrichtung, Länge = Stärke, loslassen. Sechs Bahnen, danach Gesamtergebnis mit Bestwert auf dem Gerät.
- **Kinderregeln:** kein Schaden, keine Strafschläge, keine Rangliste; Wasser setzt zurück; nach 8 Schlägen zählt die Bahn.
- **Logik** (`golfCourse.ts`): Kreis gegen Rechtecke in der Ebene statt Rapier, damit sie exakt und deterministisch bleibt (gleiche Bahn auf allen Geräten, später für Mehrspieler). Bahnen sind Daten (`GOLF_LEVELS`); Prüfung durch Strahlsuche in `apps/web/test/minigolf.test.ts`.
- **Nächste Schritte:** B1b Mehrspieler reihum auf `roundKit` (`packages/welt3d/src/light/roundKit.ts`, Ball mit Besitzer, Zugfolge als Funktion der Serverzeit); Schlägerschwung (`club-red`) und Windmühle (`windmill`) als Deko; Controller-Zeiger prüfen; Bahnen 7–9.

- **Optik und Klang (20.12.):** Bahn, Banden, Ball und Fahne kommen aus dem Kenney-Minigolf-Kit (`minigolf-kit`, 11 Modelle im Manifest), Sand, Eis und Wasser sind flache Farbflächen. Klänge: Schlag `kenney-aufprall-weich`, Bande `kenney-aufprall-holz`, Wasser `kenney-hud-geht-nicht`.
  Loch `kenney-jingle-ziel`. Die Fachlogik kennt keine Modelle; `GolfBall.bounces` dient nur den Klängen.
