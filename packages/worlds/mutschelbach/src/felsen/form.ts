/*
 * Felsformen per Code (26.12.): eine verbeulte, mit Ebenen abgeschnittene Kugel wird zu Brocken, Turm oder Kiesel,
 * ein unterteilter Quader zum Felsblock mit ebener Oberseite. Jede Form füllt genau den Einheitskasten
 * x, z in -0,5..0,5 und y in 0..1; die Platzierung streckt ihn. Wenige Dreiecke (20 bis 320), das Aussehen kommt
 * aus den Farben je Fläche (Schichtbänder, dunkler Fuß, Moos oben) und dem Stoff (`kenney3d/fels.ts`). Rein, ohne three.
 */
export type FelsForm = 'kiesel' | 'brocken' | 'turm' | 'block';

export interface FelsNetz {
  /** Drei Ecken je Dreieck, je x, y, z. */
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
}

export interface FelsArt {
  form: FelsForm;
  /** Feinheit 0..3 (20, 80, 180, 320 Dreiecke; Blöcke haben immer 108). */
  stufe: number;
  /** Grundfarbe RGB 0..255. */
  farbe: readonly [number, number, number];
  /** Moos auf den Oberseiten, 0..1. */
  moos: number;
  variante: number;
}

type V = [number, number, number];

const hash = (x: number, y: number, z: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const mischen = (a: number, b: number, t: number) => a + (b - a) * t;
function rauschen(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const f = (v: number) => v * v * (3 - 2 * v);
  const [a, b, c] = [f(x - i), f(y - j), f(z - k)];
  const ebene = (kk: number) => mischen(mischen(hash(i, j, kk), hash(i + 1, j, kk), a), mischen(hash(i, j + 1, kk), hash(i + 1, j + 1, kk), a), b);
  return mischen(ebene(k), ebene(k + 1), c);
}

/** Dreiecke eines Ikosaeders, je Fläche in `stufe + 1` Teile je Kante. */
function kugel(stufe: number): V[] {
  const t = (1 + Math.sqrt(5)) / 2;
  const ecken: V[] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  const flaechen = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  const n = stufe + 1;
  const out: V[] = [];
  const norm = ([x, y, z]: V): V => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  };
  for (let f = 0; f < flaechen.length; f += 3) {
    const [a, b, c] = [ecken[flaechen[f]!]!, ecken[flaechen[f + 1]!]!, ecken[flaechen[f + 2]!]!];
    const p = (i: number, j: number): V => norm([0, 1, 2].map((k) => a[k]! + ((b[k]! - a[k]!) * i) / n + ((c[k]! - a[k]!) * j) / n) as V);
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n - i; j += 1) {
        out.push(p(i, j), p(i + 1, j), p(i, j + 1));
        if (i + j < n - 1) out.push(p(i + 1, j), p(i + 1, j + 1), p(i, j + 1));
      }
    }
  }
  return out;
}

/** Verformt eine Ecke der Einheitskugel zum Fels; gleiche Ecken ergeben gleiche Punkte (keine Risse). */
function verbeulen(form: Exclude<FelsForm, 'block'>, seed: number): (v: V) => V {
  const w = (k: number) => hash(seed, k, 3.7);
  const zahl = form === 'kiesel' ? 3 : 9;
  const ebenen = Array.from({ length: zahl }, (_, i) => {
    const n: V = [w(i * 4) * 2 - 1, (w(i * 4 + 1) * 2 - 1) * 0.7, w(i * 4 + 2) * 2 - 1];
    const l = Math.hypot(...n) || 1;
    return { n: n.map((c) => c / l) as V, d: (form === 'kiesel' ? 0.85 : 0.68) + w(i * 4 + 3) * 0.22 };
  });
  const rau = form === 'kiesel' ? 0.18 : form === 'turm' ? 0.26 : 0.3;
  return (v) => {
    const r = (f: number, o: number) => rauschen(v[0] * f + seed * 3.1 + o, v[1] * f + seed, v[2] * f + seed * 7.7);
    const h = 1 + (r(1.4, 0) - 0.5) * 2 * rau + (r(3.1, 9) - 0.5) * rau * 0.7 + (0.5 - Math.abs(r(2.3, 4) * 2 - 1)) * (form === 'kiesel' ? 0 : 0.35);
    let p: V = [v[0] * h, v[1] * h, v[2] * h];
    for (const { n, d } of ebenen) {
      const e = p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d;
      if (e > 0) p = [p[0] - n[0] * e * 0.95, p[1] - n[1] * e * 0.95, p[2] - n[2] * e * 0.95];
    }
    if (form === 'turm') {
      const k = 1 - 0.6 * Math.max(0, Math.min(1, (p[1] + 0.5) / 1.6));
      // Simse: waagrechte Absätze wie bei Kalkbänken.
      const sims = 1 + 0.16 * (((p[1] * 2.2 + w(40)) % 1 + 1) % 1 < 0.45 ? 1 : 0);
      p = [p[0] * k * sims, p[1], p[2] * k * sims];
    }
    // Unten abflachen: Der Fels sitzt im Boden statt auf einer Spitze zu stehen.
    if (p[1] < -0.45) p[1] = -0.45 + (p[1] + 0.45) * 0.12;
    return p;
  };
}

/** Felsblock: je Seite 3 × 3 Felder, Oberseite eben (man steht darauf), Seiten leicht zerklüftet nach innen. */
function block(seed: number): V[] {
  const n = 3;
  const punkt = (x: number, y: number, z: number): V => {
    const r = (o: number) => hash(Math.round(x * n) + o, Math.round(y * n) + seed, Math.round(z * n));
    const innen = (c: number, o: number) => (Math.abs(c) > 0.49 ? c * (1 - r(o) * 0.14) : c + (r(o) - 0.5) * 0.12);
    const oben = y > 0.99;
    return [innen(x, 1), oben || y < 0.01 ? y : y + (r(2) - 0.5) * 0.16, innen(z, 5)];
  };
  const out: V[] = [];
  const seite = (p: (u: number, v: number) => V) => {
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        const [a, b, c, d] = [p(i / n, j / n), p((i + 1) / n, j / n), p((i + 1) / n, (j + 1) / n), p(i / n, (j + 1) / n)];
        out.push(a, b, c, a, c, d);
      }
    }
  };
  seite((u, v) => punkt(u - 0.5, 1, 0.5 - v));
  seite((u, v) => punkt(u - 0.5, v, 0.5));
  seite((u, v) => punkt(0.5 - u, v, -0.5));
  seite((u, v) => punkt(0.5, v, 0.5 - u));
  seite((u, v) => punkt(-0.5, v, u - 0.5));
  seite((u, v) => punkt(u - 0.5, 0, v - 0.5));
  return out;
}

/** Die Form ohne Farbe je Art: Felsen gleicher Form in anderer Farbe rechnen sie nicht neu. */
const formen = new Map<string, Float32Array>();

/** Ecken der verbeulten Kugel oder des Blocks, in den Einheitskasten eingepasst. */
function felsForm(form: FelsForm, stufe: number, seed: number): Float32Array {
  const art = `${form}.${stufe}.${seed}`;
  const fertig = formen.get(art);
  if (fertig) return fertig;
  const ecken = form === 'block' ? block(seed) : einmalJeEcke(kugel(Math.max(0, Math.min(3, stufe))), verbeulen(form, seed));
  // Genau in den Einheitskasten einpassen.
  const min: V = [Infinity, Infinity, Infinity];
  const max: V = [-Infinity, -Infinity, -Infinity];
  for (const p of ecken) for (let k = 0; k < 3; k += 1) [min[k], max[k]] = [Math.min(min[k]!, p[k]!), Math.max(max[k]!, p[k]!)];
  const positions = new Float32Array(ecken.length * 3);
  ecken.forEach((p, i) => {
    for (let k = 0; k < 3; k += 1) positions[i * 3 + k] = (p[k]! - min[k]!) / (max[k]! - min[k]! || 1) - (k === 1 ? 0 : 0.5);
  });
  formen.set(art, positions);
  return positions;
}

/** Jede Ecke liegt in mehreren Dreiecken; die Verformung (Rauschen) rechnet je Ort nur einmal. */
function einmalJeEcke(ecken: readonly V[], verforme: (v: V) => V): V[] {
  const neu = new Map<string, V>();
  return ecken.map((v) => {
    const k = `${v[0]},${v[1]},${v[2]}`;
    let p = neu.get(k);
    if (!p) neu.set(k, (p = verforme(v)));
    return p;
  });
}

/** Ein fertiges Netz im Einheitskasten. */
export function felsNetz({ form, stufe, farbe, moos, variante }: FelsArt): FelsNetz {
  const seed = variante * 17 + form.length;
  // Eine eigene Kopie: Aufrufer dürfen ihr Netz verändern.
  const positions = felsForm(form, stufe, seed).slice();
  const normals = new Float32Array(positions.length);
  const colors = new Float32Array(positions.length);
  const MOOS = [88, 122, 52];
  for (let t = 0; t < positions.length; t += 9) {
    const q = positions.subarray(t, t + 9);
    const [ax, ay, az] = [q[3]! - q[0]!, q[4]! - q[1]!, q[5]! - q[2]!];
    const [bx, by, bz] = [q[6]! - q[0]!, q[7]! - q[1]!, q[8]! - q[2]!];
    let n: V = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const l = Math.hypot(...n) || 1;
    n = n.map((c) => c / l) as V;
    const [mx, my, mz] = [(q[0]! + q[3]! + q[6]!) / 3, (q[1]! + q[4]! + q[7]!) / 3, (q[2]! + q[5]! + q[8]!) / 3];
    const band = hash(Math.floor(my * 7), seed, 11);
    const ton = (0.9 + hash(mx * 31, my * 31, mz * 31) * 0.14) * (0.9 + band * 0.18) * (0.82 + 0.18 * Math.min(1, my * 2.5));
    const gruen = Math.max(0, Math.min(1, (n[1] + (rauschen(mx * 5 + seed, my * 5, mz * 5) - 0.5) * 0.9 - 0.45) * 3.5)) * moos;
    for (let e = 0; e < 3; e += 1) {
      normals.set(n, t + e * 3);
      for (let k = 0; k < 3; k += 1) colors[t + e * 3 + k] = mischen(farbe[k]! * ton, MOOS[k]! * (0.85 + band * 0.3), gruen) / 255;
    }
  }
  return { positions, normals, colors };
}
