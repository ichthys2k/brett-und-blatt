**28.12.2026: Aufbauspiel D3, Werkbank, Ofen und Erzader (#2577).** Weiter nur in der unverlinkten Probe `#/welt/mutschelbach?graben=1`: Aus Holz wird eine Werkbank, an ihr die Steinhacke, damit löst sich Bohnerz aus der neuen Erzader, der Lehmofen schmilzt es zu Eisen und daraus werden Eisenaxt und Eisenhacke. Die Zielanzeige führt Schritt für Schritt hindurch.

- Regeln und Zahlen: `packages/graben/src/stations.ts`, `recipes.ts`, `goal.ts`, `tools.ts`; beschrieben in `docs/spiele/graben.md`.
- Der Werkort speichert Werkbank und Ofen in Fassung 4 (`packages/werkort/src/stations.ts`); ältere Stände bleiben lesbar.
- Erzader, Modelle und Fenster „Werkstatt“: `packages/worlds/mutschelbach/src/graben.ts`, `ui/stage/Stations.tsx`, `ui/Werkstatt.tsx`.
- Drei der gewählten Klänge sind jetzt im Katalog (`aufbau-werkbank`, `aufbau-ofen`, `aufbau-erz`).
