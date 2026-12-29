/*
 * Das Modell des Reitpferds: ein Netz mit Gelenken (SkinnedMesh), ganz aus Code, ein Zeichenaufruf. Fußpunkt im
 * Ursprung, Blick nach +z, +x ist die linke Seite.
 */
import { Bone, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, MeshStandardMaterial, Skeleton, SkinnedMesh, SphereGeometry, Vector3 } from 'three';
import { FELLE, SAETTEL } from '../pferd/akte';
import { netz, type Teil } from './netz';

type V = [number, number, number];

const GELENKE = {
  wurzel: [null, [0, 0, 0]],
  rumpf: ['wurzel', [0, 1.28, 0]],
  hals: ['rumpf', [0, 1.45, 0.6]],
  kopf: ['hals', [0, 2.04, 1.02]],
  schweif: ['rumpf', [0, 1.46, -0.82]],
  lv: ['rumpf', [0.22, 1.2, 0.52]],
  lvu: ['lv', [0.22, 0.64, 0.54]],
  rv: ['rumpf', [-0.22, 1.2, 0.52]],
  rvu: ['rv', [-0.22, 0.64, 0.54]],
  lh: ['rumpf', [0.23, 1.22, -0.58]],
  lhu: ['lh', [0.23, 0.66, -0.66]],
  rh: ['rumpf', [-0.23, 1.22, -0.58]],
  rhu: ['rh', [-0.23, 0.66, -0.66]],
} as const satisfies Record<string, readonly [string | null, V]>;

export type PferdGelenk = keyof typeof GELENKE;
export const PFERD_GELENKE = Object.keys(GELENKE) as PferdGelenk[];
export const GELENK_ORT = (g: PferdGelenk): V => GELENKE[g][1] as V;

/** Fußpunkt der sitzenden Figur und Platz des Begleittiers dahinter, in Modellmaßen; beide wippen mit dem Rumpf. */
export const PFERD_SITZ: V = [0, 1.18, -0.02];
export const PFERD_TIERSITZ: V = [0, 1.58, -0.55];

const HUF = '#27201b';
const BLESSE = '#f3e9da';
const LEDER = '#4a2a1a';

export interface PferdFarben {
  fell: string;
  dunkel: string;
  maehne: string;
  decke: string;
}
const ERSTE: PferdFarben = { ...FELLE[0], decke: SAETTEL[0].farbe };

/** Ein Rundstab von `a` nach `b`. */
function stab(a: V, b: V, ra: number, rb: number, farbe: string): Teil {
  const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const laenge = d.length();
  const g = new CylinderGeometry(rb, ra, laenge, 9);
  // Der Zylinder steht entlang +y; in die Richtung von a nach b drehen.
  const n = d.clone().normalize();
  const nick = Math.atan2(n.z, n.y);
  const roll = -Math.asin(Math.max(-1, Math.min(1, n.x)));
  return [g, farbe, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [nick, 0, roll]];
}
const kugel = (p: V, r: number, farbe: string, s: V = [1, 1, 1]): Teil => [new SphereGeometry(r, 12, 9), farbe, p, undefined, s];

function teile(farben: PferdFarben): Record<Exclude<PferdGelenk, 'wurzel'>, Teil[]> {
  const { fell: FELL, dunkel: FELL_DUNKEL, maehne: MAEHNE, decke: DECKE } = farben;
  const bein = (x: number, vorn: boolean): { oben: Teil[]; unten: Teil[] } => {
    const huefte: V = vorn ? [x, 1.2, 0.52] : [x, 1.22, -0.58];
    const knie: V = vorn ? [x, 0.64, 0.54] : [x, 0.66, -0.66];
    const fessel: V = vorn ? [x, 0.14, 0.56] : [x, 0.14, -0.6];
    return {
      oben: [stab(huefte, knie, vorn ? 0.14 : 0.19, 0.075, FELL), kugel(knie, 0.082, FELL_DUNKEL)],
      unten: [
        stab(knie, fessel, 0.07, 0.052, FELL_DUNKEL),
        kugel(fessel, 0.064, FELL_DUNKEL),
        [new CylinderGeometry(0.072, 0.095, 0.13, 10), HUF, [fessel[0], 0.065, fessel[2] + 0.02]],
      ],
    };
  };
  const [lv, rv, lh, rh] = [bein(0.22, true), bein(-0.22, true), bein(0.23, false), bein(-0.23, false)];
  const maehne: Teil[] = [0, 1, 2, 3, 4, 5].map((i) => {
    const t = i / 5;
    return [new BoxGeometry(0.075, 0.2, 0.2), MAEHNE, [0, 1.66 + t * 0.56, 0.58 + t * 0.38], [0.62, 0, 0]] as Teil;
  });
  return {
    rumpf: [
      [new CapsuleGeometry(0.36, 0.82, 6, 14), FELL, [0, 1.3, 0], [Math.PI / 2, 0, 0], [0.95, 1, 1.03]],
      kugel([0, 1.33, 0.52], 0.37, FELL, [0.92, 1.05, 1]),
      kugel([0, 1.35, -0.56], 0.4, FELL, [0.95, 1.02, 1]),
      // Satteldecke, Sattel mit Vorder- und Hinterzwiesel, Gurt und Steigbügel.
      [new CylinderGeometry(0.385, 0.385, 0.66, 18, 1, true, -1.25, 2.5), DECKE, [0, 1.3, -0.02], [-Math.PI / 2, 0, 0]],
      [new BoxGeometry(0.36, 0.09, 0.5), LEDER, [0, 1.69, -0.02]],
      kugel([0, 1.74, 0.22], 0.09, LEDER, [1.5, 1, 0.8]),
      kugel([0, 1.74, -0.28], 0.11, LEDER, [1.6, 1, 0.7]),
      [new CylinderGeometry(0.368, 0.368, 0.11, 18, 1, true), LEDER, [0, 1.3, 0.12], [Math.PI / 2, 0, 0]],
      stab([0.33, 1.56, 0.04], [0.44, 1.02, 0.1], 0.018, 0.018, LEDER),
      stab([-0.33, 1.56, 0.04], [-0.44, 1.02, 0.1], 0.018, 0.018, LEDER),
      [new BoxGeometry(0.11, 0.035, 0.14), HUF, [0.45, 0.99, 0.11]],
      [new BoxGeometry(0.11, 0.035, 0.14), HUF, [-0.45, 0.99, 0.11]],
    ],
    hals: [stab([0, 1.38, 0.62], [0, 2.04, 1.02], 0.27, 0.14, FELL), ...maehne],
    kopf: [
      kugel([0, 2.06, 1.05], 0.17, FELL, [0.92, 1, 1.05]),
      stab([0, 2.04, 1.08], [0, 1.72, 1.45], 0.145, 0.085, FELL),
      kugel([0, 1.71, 1.46], 0.095, FELL_DUNKEL, [1, 0.95, 1.05]),
      stab([0, 2.15, 1.17], [0, 1.83, 1.49], 0.035, 0.028, BLESSE),
      kugel([0.135, 2.06, 1.14], 0.03, HUF),
      kugel([-0.135, 2.06, 1.14], 0.03, HUF),
      [new ConeGeometry(0.055, 0.19, 8), FELL_DUNKEL, [0.09, 2.27, 0.99], [-0.15, 0, -0.18]],
      [new ConeGeometry(0.055, 0.19, 8), FELL_DUNKEL, [-0.09, 2.27, 0.99], [-0.15, 0, 0.18]],
      // Stirnschopf und Zaum.
      [new BoxGeometry(0.09, 0.08, 0.2), MAEHNE, [0, 2.21, 1.1], [0.7, 0, 0]],
      [new CylinderGeometry(0.118, 0.118, 0.045, 12, 1, true), LEDER, [0, 1.8, 1.36], [2.4, 0, 0]],
    ],
    schweif: [stab([0, 1.46, -0.86], [0, 1.2, -1.1], 0.07, 0.11, MAEHNE), stab([0, 1.2, -1.1], [0, 0.58, -1.16], 0.115, 0.03, MAEHNE)],
    lv: lv.oben,
    lvu: lv.unten,
    rv: rv.oben,
    rvu: rv.unten,
    lh: lh.oben,
    lhu: lh.unten,
    rh: rh.oben,
    rhu: rh.unten,
  };
}

/** Alle Teile in einem Netz; jeder Punkt hängt ganz an seinem Gelenk. */
export function pferdGeometrie(farben: PferdFarben = ERSTE): BufferGeometry {
  const alle = teile(farben);
  const stuecke = PFERD_GELENKE.filter((g): g is Exclude<PferdGelenk, 'wurzel'> => g !== 'wurzel').map((g) => ({ index: PFERD_GELENKE.indexOf(g), netz: netz(alle[g]) }));
  const punkte = stuecke.reduce((s, t) => s + t.netz.getAttribute('position').count, 0);
  const [pos, nor, col] = [new Float32Array(punkte * 3), new Float32Array(punkte * 3), new Float32Array(punkte * 3)];
  const skinIndex = new Uint16Array(punkte * 4);
  const skinWeight = new Float32Array(punkte * 4);
  let ab = 0;
  for (const t of stuecke) {
    const n = t.netz.getAttribute('position').count;
    pos.set(t.netz.getAttribute('position').array, ab * 3);
    nor.set(t.netz.getAttribute('normal').array, ab * 3);
    col.set(t.netz.getAttribute('color').array, ab * 3);
    for (let i = ab; i < ab + n; i += 1) {
      skinIndex[i * 4] = t.index;
      skinWeight[i * 4] = 1;
    }
    ab += n;
    t.netz.dispose();
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
  g.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4));
  g.computeBoundingSphere();
  return g;
}

export interface PferdKoerper {
  mesh: SkinnedMesh;
  gelenke: Record<PferdGelenk, Bone>;
}

export function pferdKoerper(geometrie: BufferGeometry, material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: 2 })): PferdKoerper {
  const gelenke = {} as Record<PferdGelenk, Bone>;
  for (const g of PFERD_GELENKE) {
    const [eltern, ort] = GELENKE[g];
    const bone = new Bone();
    bone.name = g;
    const vom = eltern ? GELENKE[eltern as PferdGelenk][1] : [0, 0, 0];
    bone.position.set(ort[0] - vom[0]!, ort[1] - vom[1]!, ort[2] - vom[2]!);
    if (eltern) gelenke[eltern as PferdGelenk].add(bone);
    gelenke[g] = bone;
  }
  const mesh = new SkinnedMesh(geometrie, material);
  mesh.add(gelenke.wurzel);
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(PFERD_GELENKE.map((g) => gelenke[g])));
  // Die Beine schwingen über die Grundform hinaus.
  mesh.frustumCulled = false;
  return { mesh, gelenke };
}
