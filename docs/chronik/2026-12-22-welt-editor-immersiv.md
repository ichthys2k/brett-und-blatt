# 22.12.2026 – Welt-Editor immersiv (Refs #2116)

- `apps/web/src/console/mutschelbach/weltbau/ConsoleWeltbau.tsx`: Editor ohne Konsolenrahmen, Welt vollflächig, schwebende Symbolleisten, Schubladen und Menü; Schnellleiste und CommandDeck entfallen (Werkzeugtasten wie zuvor).
- `weltbau/Bausteine.tsx`, `weltbau/vorschau.ts`: Symbolknöpfe, Palettenkacheln mit 3D-Vorschaubild je Kenney-Modell (einmal gerendert, zwischengespeichert).
- `packages/hud/src/light/symbols.ts`: neue Symbole (höher, tiefer, größer, kleiner, Dach, entgruppieren, Original, Vollbild, Menü, Teilen, Laden, Speichern, Hilfe, Teile, Stadt, Ausprobieren).
- Einstieg: Eintrag „Stadt bearbeiten“ im Weltmenü von Mutschelbach (`packages/worlds/mutschelbach/src/ui/WorldStage.tsx`, Prop `onEditCity`, Desktop), Route `mutschelbachBau` mit `x`/`z`.
