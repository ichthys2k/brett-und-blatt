/*
 * Stehende Schatten aus Kenney-Platzierungen für die Schattenkarte (`fleck.ts`), rein gerechnet: je Teil eine Ellipse am
 * Fuß, ein Stück von der Sonne weg verschoben; Bäume werfen lange Flecken, die unter der Krone hervorschauen.
 */
import { kenneyModelBox, kenneyScale, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { Standfleck } from './fleck';

/** Richtung, in die Schatten fallen: am Boden von der Sonne weg, Länge 1. `sonne` zeigt zur Sonne. */
export function schattenRichtung(sonne: readonly [number, number, number]): [number, number] {
  const flach = Math.hypot(sonne[0], sonne[2]) || 1;
  return [-sonne[0] / flach, -sonne[2] / flach];
}

export function standflecken(
  teile: readonly KenneyPlacement[],
  boden: (x: number, z: number) => number,
  weg: readonly [number, number],
  /** Größere Grundrisse (m) werfen keinen Fleck. */
  groesstes = 16,
): Standfleck[] {
  const out: Standfleck[] = [];
  for (const p of teile) {
    const box = kenneyModelBox(p);
    const [sx, sy, sz] = kenneyScale(p);
    const w = (box.max[0] - box.min[0]) * sx;
    const d = (box.max[2] - box.min[2]) * sz;
    const h = (box.max[1] - box.min[1]) * sy;
    const [x, y, z] = p.pos;
    // Flaches (Böden, Matten), Riesiges und alles hoch oben (Dächer, Obergeschosse) wirft hier keinen Schatten.
    if (h < 0.35 || Math.max(w, d) > groesstes || y - boden(x, z) > 1.5) continue;
    if (p.model.includes('tree')) {
      const r = Math.max(w, d) * 0.42;
      const lang = Math.min(h * 0.45, 4.5);
      out.push({ x: x + weg[0] * lang, z: z + weg[1] * lang, rx: r + lang * 0.8, rz: r * 1.05, winkel: Math.atan2(weg[1], weg[0]), kraft: 0.85 });
    } else {
      const lang = Math.min(h * 0.35, 2.2);
      // Dünnes (Laternen, Zaunpfähle) braucht einen kleinen Mindestfleck.
      out.push({ x: x + weg[0] * lang, z: z + weg[1] * lang, rx: Math.max(0.6, w * 0.7 + 0.45), rz: Math.max(0.6, d * 0.7 + 0.45), winkel: (-(p.rotY ?? 0) * Math.PI) / 180, kraft: h < 1 ? 0.6 : 0.82 });
    }
  }
  return out;
}
