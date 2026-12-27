/*
 * Flache Leuchtringe und Lichtsäulen mit Deckkraft je Ring (Ziele, Löcher, Sammelsachen): ein Netz, ohne Textur.
 */
import { BufferAttribute, BufferGeometry } from 'three';

const SEGMENTE = 32;

/** Ein Band je Argument, als Kreisringe `[Radius, Höhe, Deckkraft]`; Radius 1 und weiße Farbe, die Instanz färbt. */
export function ringNetz(...baender: (readonly (readonly [number, number, number])[])[]): BufferGeometry {
  const pos: number[] = [];
  const farbe: number[] = [];
  const index: number[] = [];
  const reihe = SEGMENTE + 1;
  for (const ringe of baender) {
    const start = pos.length / 3;
    for (const [r, h, a] of ringe) {
      for (let i = 0; i <= SEGMENTE; i += 1) {
        const w = (i / SEGMENTE) * Math.PI * 2;
        pos.push(Math.cos(w) * r, h, Math.sin(w) * r);
        farbe.push(1, 1, 1, a);
      }
    }
    for (let k = 0; k < ringe.length - 1; k += 1) {
      for (let i = 0; i < SEGMENTE; i += 1) {
        const p = start + k * reihe + i;
        index.push(p, p + reihe, p + 1, p + 1, p + reihe, p + reihe + 1);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(farbe), 4));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}
