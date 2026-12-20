---
title: Kenney-Maße für Mutschelbach (P0, #2101)
---
# Kenney-Maße für Mutschelbach

Erzeugt mit `node scripts/3d/kenney-masse.mjs` aus `packages/kenney3d/src/kits.json`. Einheiten sind Modelleinheiten (1 = Breite einer Kachel bzw. einer Wandplatte); die Welt rechnet mit Meter, den Faktor legt P1 je Ring fest.

## Rastermaße

- Hexagon-Kachel: 1 breit (Kante zu Kante), 1.15 lang (Spitze zu Spitze), also Mittelpunktabstand 1 in drei Richtungen.
- Castle-Wand und Fantasy-Town-Wand: 1 breit; im Dorf-Übersetzer (`packages/worlds/dorf/src/kenney.ts`) auf 2,4 m je Zelle gestreckt.
- Folgerung für P1: Kacheln für Umland und Ferne in eigenem Raster, Stadt in Quadratzellen; der Übergang liegt an Wiese und Hecke, nicht in einem gemischten Raster.

## hexagon-kit

| Modell | Breite | Tiefe | Höhe |
|---|---|---|---|
| grass | 1 | 1.15 | 0.2 |
| grass-forest | 1 | 1.15 | 0.68 |
| grass-hill | 1 | 1.15 | 0.8 |
| stone-hill | 1 | 1.15 | 0.64 |
| stone-mountain | 1 | 1.15 | 1.09 |
| water | 1 | 1.15 | 0.1 |
| river-straight | 1 | 1.15 | 0.2 |
| path-straight | 1 | 0.34 | 0.03 |
| bridge | 1 | 1.15 | 0.54 |
| building-castle | 1 | 1.15 | 0.8 |
| building-tower | 1 | 1.15 | 1.02 |
| building-watermill | 1 | 1.15 | 0.52 |
| building-village | 1 | 1.15 | 0.6 |
| building-market | 1 | 1.15 | 0.58 |

## castle-kit

| Modell | Breite | Tiefe | Höhe |
|---|---|---|---|
| wall | 1 | 1 | 1.31 |
| wall-corner | 1 | 1 | 1.31 |
| wall-doorway | 0.5 | 1 | 1.31 |
| wall-narrow | 0.5 | 1 | 1.31 |
| wall-narrow-gate | 0.63 | 1 | 1.31 |
| gate | 0.15 | 0.66 | 0.91 |
| tower-square-base | 1 | 1 | 1.01 |
| tower-square-mid | 0.93 | 0.93 | 1.01 |
| tower-square-top-roof-high | 1 | 1 | 1.35 |
| tower-hexagon-base | 0.9 | 0.78 | 1.31 |
| tower-hexagon-roof | 0.98 | 0.85 | 0.83 |

## fantasy-town-kit

| Modell | Breite | Tiefe | Höhe |
|---|---|---|---|
| wall | 0.1 | 1 | 1 |
| wall-door | 0.1 | 1 | 1 |
| roof | 1.07 | 1 | 0.65 |
| roof-high | 1.07 | 1 | 1.18 |
| roof-gable | 1.1 | 1.07 | 0.57 |
| road | 1 | 1 | 0.03 |
| fountain-round | 2 | 2 | 0.28 |
| stall | 0.65 | 1 | 0.37 |
| pillar-stone | 0.16 | 0.16 | 1 |
| wall-arch | 0.1 | 0.3 | 1 |

## nature-kit

| Modell | Breite | Tiefe | Höhe |
|---|---|---|---|
| tree_oak | 0.64 | 0.74 | 1.23 |
| tree_pineTallA | 0.39 | 0.39 | 1.53 |
| rock_tallA | 0.98 | 0.68 | 1 |
| bridge_wood | 1.04 | 1.04 | 0.4 |
| plant_bush | 0.4 | 0.4 | 0.24 |
| crops_wheatStageB | 0.54 | 0.45 | 0.53 |

## platformer-kit

| Modell | Breite | Tiefe | Höhe |
|---|---|---|---|
| block-grass | 1.08 | 1.08 | 1 |
| block-grass-large | 2.08 | 2.08 | 1 |
| block-grass-large-slope | 2.08 | 2.01 | 0.76 |
| block-grass-large-slope-steep | 2.08 | 1.86 | 1.22 |

