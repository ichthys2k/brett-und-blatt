# Mutschelland: begehbares Gelände mit Höhen

Vorhaben [#2137](https://github.com/ichthys2k/brett-und-blatt/issues/2137), Stand 21.12.2026. Plan und Vergleich mit anderen Open Worlds: https://claude.ai/artifact/4A6dN3yiML6H2Tk7Zxo1q2. Entscheidung Cornelius 21.12.: Hybrid mit glattem Heightfield-Gelände; kleinere Voxel verworfen (auch 5-cm-Würfel bilden Treppen).

## Umgesetzt (T0/T1)

- `packages/worlds/mutschelbach/src/relief.ts`: reine Höhenfunktion `buildRelief(seed).y(x, z)` (plus `steigung`): Hügel, Planierung der Stadt auf Höhe 0, Achalm-Kegel mit ebener Kuppe für die Burg (`ACHALM_KUPPE`), Albtrauf im Süden, Echaz-Einschnitt mit Damm bei x = 0 (Brücke), abfallender Weltrand. Die Geografie (Achalm, Echaz, Albtrauf) liegt in `geografie.ts`.
- `gelaende.ts` (rein) und `ui/Gelaende.tsx`: Kacheln von 64 m in vier Gitterweiten (2/4/8/16 m, Stufen bei 140/320/560 m), Low-Poly mit Dreiecksfarben nach Boden (`bodenAt`: Wiese, Acker, Sand, Fels), Röckchen statt Nahtflicken, Bau höchstens 5 ms je Bild, Wasserfläche auf `WASSER_Y`.
- `welt.ts`: `Welt.relief` und `Welt.gehe` (Kollision plus Steigungsgrenze `MAX_STEIGUNG` = 1, also 45°); `mitBlockern` baut Kollision und Gehen nach Editor-Änderungen neu.
- `umland.ts`: keine Hex-Kacheln für Wiese, Hügel, Berg und Wasser mehr; Bäume und die Brücke sitzen auf dem Relief.
- Mutschelbach hat eine eigene einfache Bewegung ohne Rapier; Hänge brauchen deshalb keinen Trimesh-Collider, die Fußhöhe ist `relief.y`. Rapier würde erst mit Springen nötig.

## Offen (T2–T5)

- Feinschliff Darstellung: Wege, weichere Fernsicht, Dreiecksbudget auf Handy messen; die Echaz ist noch recht breit.
- Spielgefühl: Rutschen an steilen Hängen, Schrittgeräusche je Boden, Wegfindung mit Gefälle, Minikarte mit Höhenlinien.
- Mehrspieler: Server prüft die Fußhöhe mit derselben Funktion (`WorldStage` sendet `relief.y`).
- Formen (Delta-Raster, Welt-Editor): Der Editor-Tausch von Hex-Kacheln (E3) hat in Mutschelbach keine Kacheln mehr zum Tauschen.
