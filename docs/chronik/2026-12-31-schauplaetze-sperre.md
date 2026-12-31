## 31.12.2026: Spiel-Schauplätze gesperrt

- 60 Schauplätze für alle 76 angebotenen Spiele als reine Daten in `packages/worlds/mutschelbach/src/schauplaetze.ts` (Prüfung `test/schauplaetze.test.ts`). Der Hafen am Bodensee liegt dort, wo auf der verkleinerten Seeform Friedrichshafen ist.
- Dort wird nicht gebaut, gegraben oder gefällt: Baustelle (`bausperren.ts`), Graben (`abbau.ts`, `graben/src/work.ts`), Fabrik (`fabrik-gelaende/src/hill.ts`, `CITY_RULES` erhöht). Bestehendes bleibt stehen; die Wegweiser stehen wie zuvor.
- Wer einen Platz verschiebt, ändert nur `schauplaetze.ts`.
