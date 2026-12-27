import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry } from 'three';
import { TIER_REVIERE, stelleTiere, tierLage, type Tier, type TierForm, type TierLage, type TierRaum, type TierRevier } from '../tiere';
import { netz, type Teil } from './netz';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

/*
 * Die Tiere in den Ländern (#2426): eigene Modelle aus einfachen Formen, kantig wie die Kenney-Tiere, keine Fremddateien.
 * Je Art ein instanziertes Netz (die Schlange zusätzlich eines für ihre Glieder), also ein Zeichenaufruf je Art in der Nähe.
 * Fußpunkt im Ursprung (Wassertiere: Wasserlinie), Blick nach +z.
 */

type V = readonly [number, number, number];

const q = (farbe: string, s: V, p: V, r?: V): Teil => [new BoxGeometry(...s), farbe, p, r];
const kugel = (farbe: string, radius: number, p: V, s?: V): Teil => [new SphereGeometry(radius, 8, 6), farbe, p, [0, 0, 0], s];
const kegel = (farbe: string, radius: number, hoch: number, p: V, r?: V, ecken = 6): Teil => [new ConeGeometry(radius, hoch, ecken), farbe, p, r];
const stab = (farbe: string, oben: number, unten: number, hoch: number, p: V, r?: V): Teil => [new CylinderGeometry(oben, unten, hoch, 6), farbe, p, r];
/** Beide Seiten: `f(1)` und `f(-1)`. */
const paar = (f: (seite: 1 | -1) => Teil[]): Teil[] => [...f(1), ...f(-1)];
/** Große Augen mit Glanzpunkt, wie bei den Kenney-Tieren. */
const augen = (x: number, y: number, z: number, g: number): Teil[] =>
  paar((s) => [q('#ffffff', [g * 1.5, g * 1.6, g * 0.5], [s * x, y, z]), q('#241d18', [g, g * 1.1, g * 0.3], [s * x, y - g * 0.1, z + g * 0.3])]);
const beine = (farbe: string, x: number, z: number, hoch: number, dick: number): Teil[] =>
  paar((s) => [q(farbe, [dick, hoch, dick], [s * x, hoch / 2, z]), q(farbe, [dick, hoch, dick], [s * x, hoch / 2, -z])]);

const frosch = (haut: string, streifen: string, bein: string, auge = '#ffffff'): Teil[] => [
  q(haut, [0.44, 0.24, 0.46], [0, 0.18, -0.02], [-0.25, 0, 0]),
  q('#e8ea9a', [0.36, 0.1, 0.3], [0, 0.1, 0.12]),
  q(streifen, [0.46, 0.03, 0.05], [0, 0.18, 0.23]),
  ...paar((s) => [
    q(haut, [0.17, 0.17, 0.17], [s * 0.13, 0.36, 0.13]),
    q(auge, [0.14, 0.15, 0.05], [s * 0.13, 0.38, 0.22]),
    q('#241d18', [0.08, 0.1, 0.03], [s * 0.13, 0.37, 0.25]),
    q(bein, [0.16, 0.14, 0.34], [s * 0.27, 0.1, -0.13]),
    q('#f08a3c', [0.18, 0.04, 0.14], [s * 0.3, 0.02, 0.06]),
    q('#f08a3c', [0.1, 0.05, 0.12], [s * 0.15, 0.025, 0.24]),
  ]),
];

export const MODELLE: Record<TierForm, () => Teil[]> = {
  otter: () => [
    q('#7a5234', [0.46, 0.38, 1.05], [0, 0.34, -0.1]),
    q('#e3cba5', [0.34, 0.1, 0.8], [0, 0.17, 0]),
    q('#7a5234', [0.48, 0.42, 0.42], [0, 0.55, 0.55]),
    q('#e3cba5', [0.34, 0.2, 0.14], [0, 0.45, 0.8]),
    q('#3a2618', [0.12, 0.08, 0.06], [0, 0.54, 0.89]),
    ...augen(0.13, 0.64, 0.77, 0.08),
    ...paar((s) => [q('#5b3b25', [0.11, 0.12, 0.08], [s * 0.2, 0.8, 0.5])]),
    ...beine('#5b3b25', 0.19, 0.34, 0.18, 0.15),
    q('#5b3b25', [0.18, 0.14, 0.7], [0, 0.24, -0.92], [-0.2, 0, 0]),
  ],
  ente: () => [
    q('#f6f1e2', [0.46, 0.3, 0.66], [0, 0.1, 0]),
    q('#e7ddc4', [0.08, 0.2, 0.44], [0.26, 0.13, -0.04]),
    q('#e7ddc4', [0.08, 0.2, 0.44], [-0.26, 0.13, -0.04]),
    kegel('#f6f1e2', 0.16, 0.26, [0, 0.27, -0.4], [-0.9, 0, 0], 4),
    q('#2f7d52', [0.3, 0.32, 0.3], [0, 0.45, 0.28]),
    q('#f0a622', [0.2, 0.09, 0.2], [0, 0.4, 0.51]),
    ...augen(0.09, 0.51, 0.44, 0.06),
  ],
  frosch: () => frosch('#5cb845', '#2f7a2c', '#4a9c38'),
  rotaugenfrosch: () => frosch('#a8e63c', '#2f6fd0', '#2f6fd0', '#e0342a'),
  fisch: () => [
    q('#f08030', [0.18, 0.3, 0.5], [0, 0, 0]),
    q('#ffd9a0', [0.16, 0.1, 0.4], [0, -0.14, 0.02]),
    kegel('#f08030', 0.13, 0.2, [0, -0.01, 0.34], [Math.PI / 2, 0, 0], 4),
    kegel('#c95a20', 0.2, 0.26, [0, 0, -0.34], [Math.PI / 2, 0, 0], 3),
    q('#c95a20', [0.04, 0.14, 0.22], [0, 0.2, -0.04], [-0.3, 0, 0]),
    ...paar((s) => [q('#241d18', [0.03, 0.07, 0.07], [s * 0.1, 0.05, 0.17])]),
  ],
  eichhoernchen: () => [
    q('#c0602a', [0.26, 0.3, 0.34], [0, 0.26, 0], [-0.4, 0, 0]),
    q('#f3dfc0', [0.18, 0.22, 0.08], [0, 0.24, 0.17], [-0.4, 0, 0]),
    q('#c0602a', [0.3, 0.27, 0.27], [0, 0.52, 0.14]),
    q('#3a2618', [0.07, 0.05, 0.04], [0, 0.48, 0.29]),
    ...augen(0.08, 0.57, 0.28, 0.06),
    ...paar((s) => [kegel('#8f3f18', 0.06, 0.17, [s * 0.1, 0.73, 0.1], undefined, 4), q('#c0602a', [0.1, 0.2, 0.2], [s * 0.15, 0.1, -0.02]), q('#8f3f18', [0.07, 0.07, 0.18], [s * 0.08, 0.19, 0.19])]),
    // Der buschige Schwanz steht hoch.
    kugel('#d8732f', 0.17, [0, 0.25, -0.3]),
    kugel('#d8732f', 0.2, [0, 0.52, -0.36]),
    kugel('#e08a44', 0.18, [0, 0.76, -0.27]),
  ],
  // Sitzt auf ihrem eigenen Aststumpf, gut über Kopfhöhe.
  eule: () => [
    stab('#6d4a2a', 0.13, 0.22, 1.2, [0, 0.6, 0]),
    stab('#6d4a2a', 0.08, 0.08, 0.9, [0, 1.18, 0], [0, 0, Math.PI / 2]),
    q('#c79a62', [0.52, 0.6, 0.42], [0, 1.54, 0]),
    q('#fbf0d6', [0.36, 0.34, 0.08], [0, 1.42, 0.21]),
    q('#c79a62', [0.62, 0.42, 0.46], [0, 1.98, 0]),
    q('#fbf0d6', [0.52, 0.3, 0.06], [0, 1.98, 0.23]),
    ...augen(0.14, 2.01, 0.27, 0.12),
    kegel('#f0a622', 0.06, 0.15, [0, 1.89, 0.3], [Math.PI, 0, 0], 4),
    ...paar((s) => [
      kegel('#6d4a2a', 0.09, 0.22, [s * 0.23, 2.27, 0], [0, 0, -s * 0.3], 4),
      q('#a8773f', [0.1, 0.46, 0.34], [s * 0.3, 1.52, -0.02], [0, 0, s * 0.12]),
      q('#f0a622', [0.12, 0.06, 0.16], [s * 0.12, 1.26, 0.08]),
    ]),
  ],
  eidechse: () => [
    q('#6fae3c', [0.28, 0.16, 0.5], [0, 0.15, 0]),
    q('#e2d36a', [0.08, 0.03, 0.5], [0, 0.245, 0]),
    q('#6fae3c', [0.24, 0.16, 0.26], [0, 0.2, 0.36]),
    ...augen(0.08, 0.27, 0.45, 0.06),
    kegel('#5a9431', 0.11, 0.7, [0, 0.13, -0.58], [-Math.PI / 2, 0, 0], 4),
    ...paar((s) => [0.18, -0.18].flatMap((z): Teil[] => [q('#5a9431', [0.2, 0.06, 0.08], [s * 0.21, 0.11, z], [0, 0, -s * 0.35]), q('#5a9431', [0.09, 0.04, 0.13], [s * 0.31, 0.02, z + 0.03])])),
  ],
  schildkroete: () => [
    kugel('#6b8f3a', 0.42, [0, 0.24, -0.03], [1, 0.72, 1.12]),
    stab('#a9884a', 0.45, 0.47, 0.09, [0, 0.21, -0.03]),
    q('#4e6d28', [0.2, 0.06, 0.24], [0, 0.54, -0.03]),
    ...paar((s) => [q('#4e6d28', [0.16, 0.06, 0.2], [s * 0.23, 0.48, 0.1], [0, 0, -s * 0.45]), q('#4e6d28', [0.16, 0.06, 0.2], [s * 0.23, 0.48, -0.18], [0, 0, -s * 0.45])]),
    q('#b7c46a', [0.24, 0.22, 0.28], [0, 0.3, 0.57]),
    ...augen(0.07, 0.36, 0.69, 0.055),
    ...beine('#b7c46a', 0.31, 0.3, 0.16, 0.18),
    kegel('#b7c46a', 0.07, 0.2, [0, 0.18, -0.55], [-Math.PI / 2, 0, 0], 4),
  ],
  // Nur der Kopf; die Glieder folgen als eigenes Netz.
  schlange: () => [
    q('#7f9a3a', [0.26, 0.17, 0.32], [0, 0.15, 0]),
    // Die gelben Halbmonde der Ringelnatter.
    ...paar((s) => [q('#f4d23c', [0.05, 0.12, 0.1], [s * 0.125, 0.16, -0.1])]),
    ...augen(0.075, 0.23, 0.11, 0.055),
    q('#d8556a', [0.04, 0.02, 0.18], [0, 0.11, 0.24]),
  ],
  igel: () => [
    kugel('#6d5138', 0.3, [0, 0.27, -0.08], [1, 0.85, 1.15]),
    ...[-2, -1, 0, 1, 2].flatMap((i) => [-2, -1, 0, 1].map((k): Teil => kegel((i + k) % 2 ? '#4a3524' : '#8a6a48', 0.06, 0.2, [i * 0.11, 0.51 - i * i * 0.03 - k * k * 0.015, k * 0.14 - 0.05], [k * 0.4, 0, -i * 0.4], 4))),
    q('#e8c89a', [0.26, 0.2, 0.2], [0, 0.18, 0.27]),
    kegel('#e8c89a', 0.1, 0.18, [0, 0.16, 0.44], [Math.PI / 2, 0, 0], 4),
    q('#241d18', [0.08, 0.07, 0.06], [0, 0.16, 0.53]),
    ...augen(0.08, 0.25, 0.37, 0.05),
    ...beine('#8a6a48', 0.16, 0.16, 0.1, 0.11),
  ],
  schaf: () => [
    q('#f2ede0', [0.72, 0.6, 1], [0, 0.74, -0.05]),
    kugel('#f8f4ea', 0.3, [0.18, 1.02, -0.3]),
    kugel('#f8f4ea', 0.32, [-0.16, 1.03, 0.02]),
    kugel('#f8f4ea', 0.28, [0.14, 1.02, 0.28]),
    kugel('#f8f4ea', 0.2, [0, 0.86, -0.6]),
    q('#4a3d36', [0.38, 0.4, 0.34], [0, 1.02, 0.62]),
    kugel('#f8f4ea', 0.17, [0, 1.25, 0.56]),
    ...augen(0.1, 1.08, 0.8, 0.08),
    ...paar((s) => [q('#4a3d36', [0.2, 0.09, 0.12], [s * 0.28, 1.1, 0.58], [0, 0, -s * 0.4])]),
    ...beine('#4a3d36', 0.23, 0.32, 0.46, 0.15),
  ],
  ziege: () => [
    q('#9b7450', [0.46, 0.48, 0.9], [0, 0.82, -0.05]),
    q('#e9dcc2', [0.3, 0.14, 0.5], [0, 0.55, 0]),
    q('#9b7450', [0.24, 0.5, 0.26], [0, 1.16, 0.38], [0.5, 0, 0]),
    q('#e9dcc2', [0.34, 0.34, 0.36], [0, 1.45, 0.58]),
    // Die dunklen Streifen der Gämse.
    ...paar((s) => [q('#3a2a1c', [0.03, 0.12, 0.34], [s * 0.172, 1.47, 0.6])]),
    ...augen(0.1, 1.5, 0.76, 0.07),
    q('#3a2a1c', [0.16, 0.08, 0.06], [0, 1.32, 0.77]),
    ...paar((s) => [
      stab('#2d231c', 0.035, 0.05, 0.34, [s * 0.09, 1.76, 0.52]),
      stab('#2d231c', 0.02, 0.035, 0.18, [s * 0.09, 1.95, 0.46], [-1, 0, 0]),
      q('#9b7450', [0.18, 0.08, 0.08], [s * 0.25, 1.6, 0.52], [0, 0, s * 0.5]),
    ]),
    q('#3a2a1c', [0.1, 0.18, 0.1], [0, 1, -0.54], [-0.6, 0, 0]),
    ...beine('#5e4430', 0.16, 0.32, 0.6, 0.13),
  ],
  adler: () => [
    q('#5a3d26', [0.4, 0.34, 1], [0, 0, 0]),
    q('#f4ead4', [0.3, 0.28, 0.3], [0, 0.08, 0.62]),
    kegel('#f0b429', 0.11, 0.26, [0, 0.04, 0.88], [1.8, 0, 0]),
    ...paar((s) => [
      q('#241d18', [0.03, 0.07, 0.07], [s * 0.155, 0.13, 0.68]),
      q('#5a3d26', [1.1, 0.07, 0.62], [s * 0.74, 0.12, 0.04], [0, s * 0.1, s * 0.16]),
      q('#6d4a2a', [0.8, 0.05, 0.46], [s * 1.64, 0.28, -0.08], [0, s * 0.22, s * 0.2]),
      // Die Fingerfedern an den Spitzen.
      ...[-0.16, 0, 0.16].map((z): Teil => q('#3f2a19', [0.42, 0.04, 0.11], [s * 2.18, 0.4, z - 0.14], [0, s * (0.3 - z), s * 0.22])),
    ]),
    q('#f4ead4', [0.44, 0.06, 0.5], [0, 0, -0.7]),
  ],
  zebra: () => [
    q('#f4f1e8', [0.62, 0.66, 1.3], [0, 1.2, -0.05]),
    ...[-0.52, -0.24, 0.04, 0.32].map((z) => q('#2b2620', [0.65, 0.69, 0.11], [0, 1.2, z])),
    q('#f4f1e8', [0.32, 0.8, 0.36], [0, 1.72, 0.66], [0.55, 0, 0]),
    ...[-0.18, 0.08].map((d) => q('#2b2620', [0.34, 0.09, 0.39], [0, 1.72 + d, 0.66 + d * 0.6], [0.55, 0, 0])),
    q('#f4f1e8', [0.4, 0.4, 0.56], [0, 2.12, 1.04], [0.3, 0, 0]),
    q('#2b2620', [0.34, 0.26, 0.22], [0, 1.99, 1.36], [0.3, 0, 0]),
    ...augen(0.12, 2.24, 1.29, 0.1),
    // Stehmähne und Ohren.
    q('#2b2620', [0.1, 0.24, 0.9], [0, 2.02, 0.56], [-1, 0, 0]),
    ...paar((s) => [kegel('#2b2620', 0.08, 0.26, [s * 0.14, 2.43, 0.9], [0, 0, -s * 0.2], 4)]),
    ...beine('#f4f1e8', 0.21, 0.5, 0.9, 0.17),
    ...beine('#2b2620', 0.21, 0.5, 0.16, 0.19),
    // Ringel an den Beinen.
    ...paar((s) => [0.42, 0.66].flatMap((y) => [0.5, -0.5].map((z) => q('#2b2620', [0.19, 0.08, 0.19], [s * 0.21, y, z])))),
    stab('#2b2620', 0.05, 0.1, 0.62, [0, 1.08, -0.82], [0.4, 0, 0]),
  ],
  fennek: () => [
    q('#dca45c', [0.28, 0.27, 0.56], [0, 0.34, -0.06]),
    q('#dca45c', [0.32, 0.28, 0.28], [0, 0.54, 0.29]),
    q('#fbf0da', [0.18, 0.13, 0.15], [0, 0.47, 0.47]),
    q('#3a2618', [0.07, 0.05, 0.05], [0, 0.5, 0.56]),
    ...augen(0.08, 0.59, 0.43, 0.065),
    // Die großen Ohren.
    ...paar((s) => [kegel('#dca45c', 0.15, 0.48, [s * 0.18, 0.87, 0.25], [0, 0, -s * 0.4], 4), kegel('#f2a9a0', 0.08, 0.32, [s * 0.18, 0.84, 0.31], [0, 0, -s * 0.4], 4)]),
    ...beine('#b98446', 0.09, 0.2, 0.22, 0.09),
    stab('#dca45c', 0.13, 0.05, 0.5, [0, 0.37, -0.55], [1.25, 0, 0]),
    kugel('#8a6236', 0.09, [0, 0.44, -0.8]),
  ],
  skorpion: () => [
    q('#c98a3c', [0.34, 0.16, 0.46], [0, 0.16, 0]),
    q('#d99c4a', [0.26, 0.14, 0.18], [0, 0.17, 0.3]),
    ...augen(0.06, 0.23, 0.39, 0.05),
    ...paar((s) => [
      q('#c98a3c', [0.09, 0.09, 0.28], [s * 0.22, 0.14, 0.42], [0, s * 0.5, 0]),
      q('#a8682a', [0.18, 0.12, 0.2], [s * 0.3, 0.14, 0.63]),
      q('#a8682a', [0.06, 0.08, 0.14], [s * 0.25, 0.14, 0.78]),
      ...[-0.14, 0.02, 0.18].map((z): Teil => q('#a8682a', [0.26, 0.05, 0.05], [s * 0.27, 0.09, z], [0, 0, -s * 0.5])),
    ]),
    // Der hochgebogene Schwanz mit rundem Ende.
    q('#c98a3c', [0.15, 0.13, 0.2], [0, 0.22, -0.3], [0.5, 0, 0]),
    q('#d99c4a', [0.13, 0.13, 0.19], [0, 0.37, -0.42], [1.2, 0, 0]),
    q('#c98a3c', [0.12, 0.12, 0.18], [0, 0.54, -0.4], [-1.1, 0, 0]),
    q('#d99c4a', [0.11, 0.11, 0.15], [0, 0.65, -0.28], [-0.4, 0, 0]),
    kugel('#8a5220', 0.08, [0, 0.66, -0.17]),
  ],
};

/** Größer als gemessen, damit man die Kleinen auch von ein paar Schritten erkennt. */
export const GROESSE: Partial<Record<TierForm, number>> = { ente: 1.6, fisch: 1.6, frosch: 1.4, rotaugenfrosch: 1.7, eichhoernchen: 1.4, eule: 1.2, schlange: 1.25, igel: 1.25, fennek: 1.3, adler: 1.8 };

/** Glied der Ringelnatter. */
const glied = (): Teil[] => [q('#7f9a3a', [0.18, 0.13, 0.24], [0, 0.095, 0]), q('#2f3a1c', [0.19, 0.05, 0.07], [0, 0.14, 0]), q('#e8e0a0', [0.14, 0.03, 0.22], [0, 0.03, 0])];
const GLIEDER = 10;

/** So weit (Meter vom Reviermittelpunkt) werden Tiere gezeichnet; Adler sieht man am Himmel weiter. */
const WEITE = { nah: 80, handy: 55, luft: 220 } as const;

const wachse = (geo: BufferGeometry, g = 1): BufferGeometry => geo.scale(g, g, g);

interface Netz {
  geo: BufferGeometry;
  platz: number;
}

export interface TiereProps {
  raum: TierRaum;
  /** Ort der eigenen Figur. */
  fokus: () => readonly [number, number, number];
  /** Am Handy weniger und nur näher. */
  handy?: boolean;
}

export function Tiere({ raum, fokus, handy = false }: TiereProps) {
  const netze = useMemo(() => {
    const out = new Map<TierForm | 'glied', Netz>();
    for (const r of TIER_REVIERE) {
      const da = out.get(r.form);
      if (da) da.platz += r.n;
      else out.set(r.form, { geo: wachse(netz(MODELLE[r.form]()), GROESSE[r.form]), platz: r.n });
    }
    out.set('glied', { geo: wachse(netz(glied()), GROESSE.schlange), platz: (out.get('schlange')?.platz ?? 0) * GLIEDER });
    return out;
  }, []);
  const material = useMemo(() => {
    const stoff = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    ruesteSaum(stoff);
    return stoff;
  }, []);
  useEffect(
    () => () => {
      for (const n of netze.values()) n.geo.dispose();
      material.dispose();
    },
    [netze, material],
  );
  const meshes = useRef(new Map<TierForm | 'glied', InstancedMesh>());
  // Aufgestellt wird ein Revier erst, wenn man ihm nahe kommt.
  const gestellt = useMemo(() => new Map<TierRevier, Tier[]>(), [raum]);
  const hilf = useMemo(() => new Object3D(), []);

  useFrame(() => {
    const [fx, , fz] = fokus();
    const sek = Date.now() / 1000;
    const zahl = new Map<TierForm | 'glied', number>();
    const setze = (form: TierForm | 'glied', l: TierLage) => {
      const mesh = meshes.current.get(form);
      if (!mesh) return;
      const n = zahl.get(form) ?? 0;
      hilf.position.set(l.x, l.y, l.z);
      hilf.rotation.set(-l.neigung, l.yaw, l.wiegen, 'YXZ');
      hilf.updateMatrix();
      mesh.setMatrixAt(n, hilf.matrix);
      zahl.set(form, n + 1);
    };
    for (const r of TIER_REVIERE) {
      const weite = r.hoehe !== undefined ? WEITE.luft : handy ? WEITE.handy : WEITE.nah;
      if (Math.hypot(r.x - fx, r.z - fz) - r.r > weite) continue;
      let tiere = gestellt.get(r);
      if (!tiere) {
        tiere = stelleTiere(r, raum);
        gestellt.set(r, tiere);
      }
      const bis = handy ? Math.ceil(tiere.length / 2) : tiere.length;
      for (let i = 0; i < bis; i += 1) {
        const t = tiere[i]!;
        const kopf = tierLage(t, sek, raum.relief);
        setze(r.form, kopf);
        if (r.form !== 'schlange') continue;
        // Die Glieder ziehen die Spur des Kopfs nach und schlängeln sich dabei.
        let [vx, vz] = [kopf.x, kopf.z];
        for (let k = 1; k <= GLIEDER; k += 1) {
          const zurueck = k * 0.2 * GROESSE.schlange!;
          const quer = Math.sin(k * 0.9 - sek * 3 + t.phase) * 0.14 * Math.min(1, k / 3);
          const x = kopf.x - Math.sin(kopf.yaw) * zurueck + Math.cos(kopf.yaw) * quer;
          const z = kopf.z - Math.cos(kopf.yaw) * zurueck - Math.sin(kopf.yaw) * quer;
          setze('glied', { x, y: raum.relief.y(x, z), z, yaw: Math.atan2(vx - x, vz - z), neigung: 0, wiegen: 0 });
          [vx, vz] = [x, z];
        }
      }
    }
    for (const [form, mesh] of meshes.current) {
      mesh.count = zahl.get(form) ?? 0;
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  });

  return (
    <>
      {[...netze].map(([form, n]) => (
        <instancedMesh
          key={form}
          ref={(m) => {
            if (m) meshes.current.set(form, m);
            else meshes.current.delete(form);
          }}
          args={[n.geo, material, n.platz]}
          visible={false}
        />
      ))}
    </>
  );
}
