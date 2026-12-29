# 29.12.2026: Graben und Wasserrad in der Fabrik im Gelände (D6, Teil 3, #2577)

In der unverlinkten Probe `#/fabrik-gelaende` und im Baumodus `?fabrik=1` gräbt das Werkzeug „Graben“ Wasser von einer Quelle am Hang eben bis zum gewählten Feld. Ein unterschlächtiges Wasserrad daran gibt Kraft, Werkstätten daneben (auch über Wellen) laufen schneller. Ein trockenes Rad nennt den Grund.

- Keine neue Rechenregel: `KERNEL_VERSION` und Speicherformat unverändert, alte Stände laden und rechnen wie vorher (ohne Quelle, falls auf ihrem Feld schon etwas steht).
- Dateien: `apps/web/src/console/fabrikGelaende/` (`hill.ts`, `waterScene.ts`, `HillBuild.tsx`, `HillStage.tsx`, `scene.ts`, `save.ts`, `works.ts`, `runner.ts`, `worldSolids.ts`), `echazwerk/zug.ts` (Zug „wellen“ auch für Gräben), Test `apps/web/test/fabrikGraben.test.ts`.
- Geprüft in Chromium ohne Grafikkarte mit Maus, Finger (390 × 844), Tastatur und nachgebildetem Controller; echte Geräte offen.
