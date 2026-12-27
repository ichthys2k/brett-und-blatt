/*
 * Nahtlose Kachel für scharfe Böden aller 3D-Welten: Halme, Kiesel, Sandkörner und Rauschen in vier Kanälen. Das Gerät rechnet sie
 * je Seite einmal selbst (keine Bilddatei). Ihre Mipmaps laufen in der Ferne auf den Mittelwert zu, deshalb flimmert nichts.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, UnsignedByteType } from 'three';
import { createVoxelRng } from '../light';
import { useGrafik } from '../grafik';

/** Kantenlänge (m), mit der die Kachel auf dem Boden liegt. */
export const KACHEL_M = 5;

/** Handys und Tablets behalten in jeder Welt den schlichten Boden: Er darf dort nicht langsamer werden. */
export const fingerGeraet = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Schlichter Boden wie vor der Schärfung: auf Handys immer, am Rechner auf der Grafikstufe „Sparsam“ und mit der Brille (`vr`). */
export function useSchlichterBoden(vr = false): boolean {
  const { sparsam } = useGrafik();
  return vr || sparsam || fingerGeraet();
}

/** Detailstufe für eigene Stoffe: `voll` am Rechner, `handy` am Finger, `schlicht` in der Brille und auf „Sparsam“. */
export type DetailStufe = 'voll' | 'handy' | 'schlicht';

export function useDetailStufe(vr = false): DetailStufe {
  const { sparsam } = useGrafik();
  return vr || sparsam ? 'schlicht' : fingerGeraet() ? 'handy' : 'voll';
}

/** Nahtlose Kachel: R Grashalme, G Erde mit Kieseln, B Sand bzw. Schnee, A sanftes Rauschen für Ränder und Flecken. */
function rechneKachel(size: number): DataTexture {
  const rng = createVoxelRng('sammelfieber/boden');
  const s = size / 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  const grey = (v: number, a = 1): string => `rgba(${v},${v},${v},${a})`;
  /** Zeichnet über den Rand hinaus auf der Gegenseite weiter, damit die Kachel nahtlos bleibt. */
  const wrapped = (x: number, y: number, reach: number, draw: () => void): void => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox < -reach || x + ox > size + reach || y + oy < -reach || y + oy > size + reach) continue;
        g.setTransform(1, 0, 0, 1, x + ox, y + oy);
        draw();
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  };
  const data = new Uint8Array(size * size * 4);
  const layer = (channel: number, base: number, paint: () => void): void => {
    g.fillStyle = grey(base);
    g.fillRect(0, 0, size, size);
    paint();
    const src = g.getImageData(0, 0, size, size).data;
    let sum = 0;
    for (let i = 0; i < src.length; i += 4) sum += src[i]!;
    // Mittelwert auf 128: Aus der Ferne (kleine Mipmap-Stufen) bleibt genau der Grundton übrig.
    const shift = 128 - sum / (size * size);
    for (let i = 0; i < src.length; i += 4) data[i + channel] = Math.max(0, Math.min(255, src[i]! + shift));
  };
  layer(0, 104, () => {
    // Büschel: je Büschel einige Halme aus einem Punkt, dunkle zuerst, helle Spitzen obenauf.
    for (let n = 0; n < 1500; n += 1) {
      const x = rng.range(0, size);
      const y = rng.range(0, size);
      const tone = 62 + (n / 1500) * 110;
      const lean = rng.range(0, Math.PI * 2);
      const blades = Array.from({ length: 6 }, () => ({ a: lean + rng.range(-1.1, 1.1), l: rng.range(18, 48) * s, w: rng.range(2.4, 5) * s, v: tone + rng.range(-26, 34) }));
      wrapped(x, y, 60 * s, () => {
        for (const b of blades) {
          const [dx, dy] = [Math.cos(b.a), Math.sin(b.a)];
          g.fillStyle = grey(b.v);
          g.beginPath();
          g.moveTo(-dy * b.w, dx * b.w);
          g.quadraticCurveTo(dx * b.l * 0.6 - dy * b.w, dy * b.l * 0.6 + dx * b.w, dx * b.l, dy * b.l);
          g.lineTo(dy * b.w, -dx * b.w);
          g.fill();
        }
      });
    }
  });
  layer(1, 128, () => {
    for (let n = 0; n < 2600; n += 1) {
      const r = rng.range(2, 9) * s;
      const v = rng.range(96, 160);
      wrapped(rng.range(0, size), rng.range(0, size), r, () => {
        g.fillStyle = grey(v, 0.5);
        g.fillRect(-r / 2, -r / 2, r, r * 0.8);
      });
    }
    for (let n = 0; n < 420; n += 1) {
      const r = (n % 7 === 0 ? rng.range(11, 19) : rng.range(4, 10)) * s;
      const [turn, flat, v] = [rng.range(0, 3), rng.range(0.6, 0.95), rng.range(140, 205)];
      wrapped(rng.range(0, size), rng.range(0, size), r * 2, () => {
        const stone = (dx: number, dy: number, k: number, fill: string) => {
          g.fillStyle = fill;
          g.beginPath();
          g.ellipse(dx, dy, r * k, r * k * flat, turn, 0, Math.PI * 2);
          g.fill();
        };
        stone(-r * 0.22, -r * 0.2, 1.12, grey(58, 0.8));
        stone(0, 0, 1, grey(v));
        stone(r * 0.2, r * 0.18, 0.6, grey(v + 32));
      });
    }
  });
  layer(2, 128, () => {
    // Windrippeln (ganze Perioden je Kachel) und Körner.
    for (let k = 0; k < 22; k += 1) {
      g.strokeStyle = grey(k % 2 ? 150 : 108, 0.55);
      g.lineWidth = 7 * s;
      for (const o of [-size, 0, size]) {
        g.beginPath();
        for (let x = 0; x <= size; x += 8) {
          const t = (x / size) * Math.PI * 2;
          const y = (k / 22) * size + o + (Math.sin(t * 2) * 20 + Math.sin(t * 5 + k * 0.9) * 6) * s;
          if (x === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      }
    }
    for (let n = 0; n < 9000; n += 1) {
      const r = rng.range(1, 3.4) * s;
      g.fillStyle = grey(rng.next() < 0.5 ? 74 : 196, 0.6);
      g.fillRect(rng.range(0, size - r), rng.range(0, size - r), r, r);
    }
  });
  // Wertrauschen mit ganzen Perioden je Kachel.
  const lattice = Array.from({ length: 4 }, () => Float32Array.from({ length: 64 * 64 }, () => rng.next()));
  const noise = (x: number, y: number, cells: number, grid: Float32Array): number => {
    const [gx, gy] = [(x / size) * cells, (y / size) * cells];
    const [x0, y0] = [Math.floor(gx), Math.floor(gy)];
    const [fx, fy] = [gx - x0, gy - y0];
    const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
    const [x1, y1] = [(x0 + 1) % cells, (y0 + 1) % cells];
    const [a, b, c, d] = [grid[y0 * 64 + x0]!, grid[y0 * 64 + x1]!, grid[y1 * 64 + x0]!, grid[y1 * 64 + x1]!];
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const v = noise(x, y, 5, lattice[0]!) * 0.4 + noise(x, y, 13, lattice[1]!) * 0.3 + noise(x, y, 32, lattice[2]!) * 0.2 + noise(x, y, 64, lattice[3]!) * 0.1;
      data[(y * size + x) * 4 + 3] = v * 255;
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  // three begrenzt den Wert auf das, was die Grafikkarte kann.
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

let kachel: DataTexture | null = null;
/** Die gemeinsame Kachel; nie freigeben, sie gehört allen Welten. */
export const bodenKachel = (): DataTexture => (kachel ??= rechneKachel(fingerGeraet() ? 512 : 1024));
