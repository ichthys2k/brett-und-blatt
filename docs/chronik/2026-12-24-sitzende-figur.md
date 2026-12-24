## Sitzende Spielfigur richtig herum (24.12.2026)

- In 3D zeigten beim Sitzen Beine und Arme nach hinten: `rx` war in `packages/engine/src/player-figure-clips.ts` für `sitzen`, `warmreiben` und `schneewurf` mit falschem Vorzeichen eingetragen (positiv = nach vorn).
