## 30.12.2026: Greifennetz an alle wichtigen Orte

- 15 neue Greifenhorste in der neuen Landschaft (Städte, Dörfer, Tübingen, Ammerbuch, Stausee, Bodensee, die vier Abbauberge, Gestüt Marbach) und 41 neue Strecken: `packages/worlds/mutschelbach/src/greifen.ts`, dieselben Linien in `MUTSCHELBACH_FLIGHT_PATHS` (`packages/online/src/mutschelbach.ts`).
- Der Horst am Gestüt steht nur, wo das Gestüt gebaut ist (derzeit `?pferd=1`).
- `greifRoute` nimmt eine direkte Verbindung, auch wenn ein Umweg über Zwischenhorste kürzer wäre.
