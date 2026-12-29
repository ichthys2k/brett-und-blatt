/*
 * Das Modell des eigenen Drachen: ganz aus Code, keine Fremddateien. Starre Teile (Netze mit Punktfarben) an verschachtelten
 * Gelenken: Rumpf mit Sattel, Hals und Kopf, Schweif mit Flosse, Beine und zwei große Flughäute in je drei Gliedern.
 * Fußpunkt im Ursprung, Blick nach +z, +x ist die linke Seite.
 */
import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { netz, type Teil } from './netz';

const HAUT = '#1f7a6d';
const DUNKEL = '#12514d';
const BAUCH = '#e8c46a';
const FLUEGEL = '#e2703a';
const FLUEGEL_RAND = '#b8472d';
const HORN = '#f1e3c4';
const LEDER = '#6d4a2a';
const AUGE = '#ffd23f';

type V = [number, number, number];

export interface DracheKoerper {
  wurzel: Group;
  rumpf: Group;
  hals: Group[];
  kopf: Group;
  kiefer: Group;
  schweif: Group[];
  /** Je Seite: Schulter, Ellbogen, Handgelenk. Links zuerst. */
  fluegel: [Group, Group, Group][];
  beine: Group[];
  /** Flügelspitzen für die Luftschweife. */
  spitzen: Group[];
  entsorgen: () => void;
}

/** Sitzplätze im Rumpf (Reiter, Begleittier). */
export const DRACHE_SITZ: V = [0, 0.66, 0.25];
export const DRACHE_TIERSITZ: V = [0, 0.66, -0.75];
/** Neigung der Schweifglieder, wenn der Schwanz als Aufstieg am Boden liegt. */
export const AUFSTIEG_GELENKE = [-0.42, -0.1, 0, 0.1, 0.22, 0.2] as const;
/** Höhe der Rumpfmitte über den Füßen. */
export const RUMPF_Y = 1.45;

/** Eine Flughaut aus Dreiecken: Vorderkante entlang +x, Hinterkante als Zacken nach −z. */
function haut(vorn: readonly V[], hinten: readonly V[]): BufferGeometry {
  const rand = [...vorn, ...[...hinten].reverse()];
  const mitte = rand.reduce<V>((m, p) => [m[0] + p[0] / rand.length, m[1] + p[1] / rand.length, m[2] + p[2] / rand.length], [0, 0, 0]);
  const pos: number[] = [];
  rand.forEach((a, i) => pos.push(...mitte, ...a, ...rand[(i + 1) % rand.length]!));
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Ein Knochen von `a` nach `b`. */
function knochen(a: V, b: V, r0: number, r1: number, farbe: string): Teil {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(dx, dy, dz);
  // Zylinder liegen längs +y: erst zur Seite kippen, dann in der Waagerechten drehen.
  const g = new CylinderGeometry(r1, r0, len, 6);
  g.rotateZ(-Math.acos(dy / len));
  g.rotateY(-Math.atan2(dz, dx));
  return [g, farbe, [a[0] + dx / 2, a[1] + dy / 2, a[2] + dz / 2]];
}

export function baueDrache(): DracheKoerper {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05, side: DoubleSide, flatShading: true });
  const geos: BufferGeometry[] = [];
  const stueck = (parent: Group, teile: readonly Teil[], lage: V = [0, 0, 0]): Group => {
    const g = new Group();
    g.position.set(...lage);
    if (teile.length) {
      const geo = netz(teile);
      geos.push(geo);
      const m = new Mesh(geo, material);
      m.castShadow = true;
      m.frustumCulled = false;
      g.add(m);
    }
    parent.add(g);
    return g;
  };

  const wurzel = new Group();
  const zacke = (x: number, y: number, z: number, h: number): Teil => [new ConeGeometry(h * 0.35, h, 4), BAUCH, [x, y, z], [-0.5, 0, 0]];
  const rumpf = stueck(
    wurzel,
    [
      [new SphereGeometry(1, 12, 9), HAUT, [0, 0, 0], undefined, [0.82, 0.72, 1.55]],
      [new SphereGeometry(1, 10, 7), BAUCH, [0, -0.2, 0.1], undefined, [0.68, 0.6, 1.38]],
      [new SphereGeometry(1, 10, 8), HAUT, [0, 0.1, 0.8], undefined, [0.78, 0.74, 0.85]],
      zacke(0, 0.78, 1.05, 0.5),
      zacke(0, 0.72, -1.05, 0.45),
      // Sattel mit Lehne und Gurten.
      [new BoxGeometry(0.62, 0.16, 0.9), LEDER, [0, 0.72, 0.2]],
      [new BoxGeometry(0.56, 0.42, 0.14), LEDER, [0, 0.92, -0.24], [-0.25, 0, 0]],
      [new BoxGeometry(1.7, 0.1, 0.14), LEDER, [0, 0.35, 0.45]],
      [new BoxGeometry(0.66, 0.12, 0.2), BAUCH, [0, 0.82, 0.68]],
    ],
    [0, RUMPF_Y, 0],
  );

  const hals: Group[] = [];
  let ende: Group = rumpf;
  for (let i = 0; i < 3; i += 1) {
    const r = 0.44 - i * 0.06;
    ende = stueck(
      ende,
      [knochen([0, 0, 0], [0, 0.34, 0.46], r, r - 0.06, HAUT), [new SphereGeometry(r, 8, 6), HAUT, [0, 0, 0]], knochen([0, -0.16, 0.08], [0, 0.18, 0.54], r * 0.7, r * 0.6, BAUCH), zacke(0, 0.4, 0.05, 0.42 - i * 0.04)],
      i === 0 ? [0, 0.32, 1.3] : [0, 0.34, 0.46],
    );
    hals.push(ende);
  }
  const kopf = stueck(
    ende,
    [
      [new SphereGeometry(0.4, 10, 8), HAUT, [0, 0.04, 0.1], undefined, [1, 0.85, 1.1]],
      [new BoxGeometry(0.42, 0.24, 0.72), HAUT, [0, 0.02, 0.66]],
      [new BoxGeometry(0.3, 0.1, 0.34), DUNKEL, [0, 0.18, 0.82]],
      ...[-1, 1].flatMap((s): Teil[] => [
        [new SphereGeometry(0.09, 6, 5), AUGE, [s * 0.3, 0.14, 0.38]],
        [new SphereGeometry(0.045, 5, 4), '#1a1208', [s * 0.36, 0.14, 0.43]],
        knochen([s * 0.2, 0.3, 0], [s * 0.42, 0.72, -0.78], 0.13, 0.02, HORN),
        knochen([s * 0.33, 0.06, -0.05], [s * 0.72, 0.12, -0.52], 0.08, 0.01, HORN),
        [new ConeGeometry(0.05, 0.16, 4), HORN, [s * 0.14, -0.16, 0.92], [Math.PI, 0, 0]],
        [new SphereGeometry(0.05, 5, 4), '#1a1208', [s * 0.11, 0.14, 1.02]],
      ]),
    ],
    [0, 0.34, 0.46],
  );
  const kiefer = stueck(kopf, [[new BoxGeometry(0.34, 0.11, 0.7), BAUCH, [0, 0, 0.36]]], [0, -0.14, 0.28]);

  const schweif: Group[] = [];
  let glied: Group = rumpf;
  for (let i = 0; i < 6; i += 1) {
    const r0 = 0.48 - i * 0.072;
    const teile: Teil[] = [knochen([0, 0, 0], [0, 0, -0.7], r0, r0 - 0.07, HAUT), [new SphereGeometry(r0, 7, 5), HAUT, [0, 0, 0]], zacke(0, r0 + 0.04, -0.3, 0.36 - i * 0.04)];
    if (i === 5) {
      teile.push([haut([[0, 0, -0.45], [0.62, 0, -1.05], [0, 0, -1.9]], [[0, 0, -0.45], [-0.62, 0, -1.05], [0, 0, -1.9]]), FLUEGEL, [0, 0, 0]]);
    }
    glied = stueck(glied, teile, i === 0 ? [0, 0.05, -1.3] : [0, 0, -0.68]);
    schweif.push(glied);
  }

  const fluegel: [Group, Group, Group][] = [];
  const spitzen: Group[] = [];
  for (const s of [1, -1]) {
    const p = (x: number, y: number, z: number): V => [s * x, y, z];
    const schulter = stueck(
      rumpf,
      [knochen(p(0, 0, 0), p(2.1, 0.06, 0.3), 0.24, 0.16, HAUT), [haut([p(0, 0, 0), p(2.1, 0.06, 0.3)], [p(0, -0.1, -1.7), p(0.7, -0.05, -1.45), p(1.4, -0.08, -2.05), p(2.1, 0, -1.55)]), FLUEGEL, [0, 0, 0]]],
      [s * 0.6, 0.38, 0.55],
    );
    const ellbogen = stueck(
      schulter,
      [knochen(p(0, 0, 0), p(2.3, 0, -0.05), 0.17, 0.11, HAUT), knochen(p(0, 0, 0), p(0.1, 0, -1.85), 0.06, 0.02, DUNKEL), [haut([p(0, 0, 0), p(2.3, 0, -0.05)], [p(0, -0.06, -1.85), p(0.75, -0.03, -1.55), p(1.5, -0.07, -2.2), p(2.3, 0, -1.9)]), FLUEGEL, [0, 0, 0]]],
      p(2.1, 0.06, 0.3),
    );
    const hand = stueck(
      ellbogen,
      [
        knochen(p(0, 0, 0), p(3.2, 0, -0.85), 0.11, 0.02, HAUT),
        knochen(p(0, 0, 0), p(2.3, -0.03, -2.0), 0.06, 0.015, DUNKEL),
        knochen(p(0, 0, 0), p(0.95, -0.05, -2.45), 0.06, 0.015, DUNKEL),
        knochen(p(0, 0, 0), p(0.15, 0.3, 0.35), 0.07, 0.01, HORN),
        [haut([p(0, 0, 0), p(1.7, 0, -0.3), p(3.2, 0, -0.85)], [p(0, 0, -1.9), p(0.55, -0.03, -1.8), p(0.95, -0.05, -2.45), p(1.55, -0.02, -1.75), p(2.3, -0.03, -2.0), p(2.55, 0, -1.25)]), FLUEGEL_RAND, [0, 0, 0]],
      ],
      p(2.3, 0, -0.05),
    );
    const spitze = new Group();
    spitze.position.set(...p(3.2, 0, -0.85));
    hand.add(spitze);
    spitzen.push(spitze);
    fluegel.push([schulter, ellbogen, hand]);
  }

  const beine: Group[] = [];
  for (const [x, z] of [[0.55, 0.85], [-0.55, 0.85], [0.6, -0.75], [-0.6, -0.75]] as const) {
    beine.push(
      stueck(
        rumpf,
        [
          [new SphereGeometry(0.34, 7, 5), HAUT, [0, -0.05, 0], undefined, [0.85, 1.1, 1.1]],
          knochen([0, -0.1, 0], [0, -0.72, 0.18], 0.22, 0.14, HAUT),
          knochen([0, -0.72, 0.18], [0, -1.28, 0.02], 0.14, 0.11, HAUT),
          [new BoxGeometry(0.34, 0.16, 0.5), DUNKEL, [0, -1.36, 0.14]],
          ...[-0.11, 0, 0.11].map((dx): Teil => [new ConeGeometry(0.045, 0.2, 4), HORN, [dx, -1.39, 0.46], [Math.PI / 2, 0, 0]]),
        ],
        [x, -0.1, z],
      ),
    );
  }

  return {
    wurzel,
    rumpf,
    hals,
    kopf,
    kiefer,
    schweif,
    fluegel,
    beine,
    spitzen,
    entsorgen: () => {
      for (const g of geos) g.dispose();
      material.dispose();
      wurzel.removeFromParent();
    },
  };
}
