# 28.12.2026 – Graben am Hang von Mutschelbach (Probe)

- Unter `#/welt/mutschelbach?graben=1` (unverlinkt, allein) lässt sich auf einer Kachel am Hang graben, tragen und schütten (#2577, D1). Ohne den Link ändert sich nichts.
- Welt: `packages/worlds/mutschelbach/src/graben.ts` (Gebiet, Regeln, HUD), `ui/stage/DigLayer.tsx` (Eingaben, Ring, Brocken), Schritt in `WorldStage.tsx` zwischen Eingaben und Bewegung.
- Web-App: `apps/web/src/console/graben/DigWorld.tsx`; Sichern (`useDigSave.ts`) und Beutel samt Klängen (`useDigging.ts`) teilt sie mit der Probewiese. Eigener Stand `graben-probe-welt`, der Werkort des Passes bleibt unberührt.
- `WorldInputManager`: Rechtsklick bei gefangener Maus wirft keinen Fehler mehr.
