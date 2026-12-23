/* Form der Tore (#2258): in der Stadt und, als Weg zurück, in der Szene. Rein. */
import type { OrtTeil } from '../biome';
import type { NebenweltId } from './typen';

/** Lage und Blickrichtung, in der man vor dem Tor steht (wie `Ort.drehung`). */
export type Platz = readonly [x: number, z: number, drehung: 0 | 90 | 180 | 270];

export const VORN: Record<number, readonly [number, number]> = { 0: [0, 1], 90: [1, 0], 180: [0, -1], 270: [-1, 0] };
const TOR_ABSTAND = 2.4;

export function torFront([x, z, drehung]: Platz): [number, number] {
  const v = VORN[drehung]!;
  return [x + v[0] * TOR_ABSTAND, z + v[1] * TOR_ABSTAND];
}

const FELS = [168, 154, 134] as const;

/** Die Teile eines Tors; die Öffnung dazwischen zeichnet die Bühne (dunkle Fläche bzw. leuchtender Ring). */
export function torTeile(welt: NebenweltId, [x, z, drehung]: Platz): OrtTeil[] {
  const laengsX = drehung === 0 || drehung === 180;
  const v = VORN[drehung]!;
  // Quer zur Öffnung und nach vorn.
  const at = (quer: number, vor: number) => ({ x: x + (laengsX ? quer : 0) + v[0] * vor, z: z + (laengsX ? 0 : quer) + v[1] * vor });
  const out: OrtTeil[] = [];
  for (const s of [-1, 1]) {
    if (welt === 'hoehlen') {
      out.push({ model: 'cliff_block_rock', ...at(s * 2.6, 0), dy: -0.4, scale: [1.8, 4.6, 1.8], farbe: FELS, kern: [0.9, 4.2, 0.9] });
      out.push({ model: 'rock_largeA', ...at(s * 4.2, -0.4), dy: -0.2, scale: 3.4, farbe: FELS, kern: [1.2, 0.8, 1.2] });
      out.push({ model: 'rock_tallA', ...at(s * 2.6, -1.4), dy: -0.2, scale: [2.6, 5.6, 2.6], farbe: [142, 130, 114], kern: [0.9, 5, 0.9] });
    } else {
      out.push({ model: 'mushroom_red', ...at(s * 2.7, 0), dy: -0.2, scale: 19, kern: [0.6, 2, 0.6] });
      out.push({ model: 'flower_yellowA', ...at(s * 4.1, 0.6), dy: -0.1, scale: 9 });
      out.push({ model: 'grass_large', ...at(s * 3.8, -1), dy: -0.2, scale: [6, 9, 6] });
    }
  }
  if (welt === 'hoehlen') {
    const q = laengsX ? ([7.2, 2.2] as const) : ([2.2, 7.2] as const);
    out.push({ model: 'cliff_block_rock', ...at(0, -0.2), dy: 4.1, scale: [q[0], 1.6, q[1]], farbe: FELS });
    for (const [quer, s] of [[-2.4, 4], [0.6, 5], [3, 3]] as const) out.push({ model: 'rock_largeA', ...at(quer, -0.6), dy: 5.4, scale: [s, s * 1.2, s * 0.7], farbe: [150, 136, 120] });
  }
  return out;
}

/** Unsichtbare Wand hinter der Öffnung `[halbX, halbZ]`: Man geht nicht hindurch, und die Kamera bleibt davor. */
export function torWand([x, z, drehung]: Platz): { x: number; z: number; halbX: number; halbZ: number; hoch: number } {
  const v = VORN[drehung]!;
  const laengsX = drehung === 0 || drehung === 180;
  return { x: x - v[0] * 0.9, z: z - v[1] * 0.9, halbX: laengsX ? 1.8 : 0.3, halbZ: laengsX ? 0.3 : 1.8, hoch: 5 };
}
