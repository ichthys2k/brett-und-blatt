/*
 * Vereinfachte Umgebung der Bauansicht: das echte Gelände in grobem Raster, die Häuser von Pfullingen als Klötze mit Dach,
 * Bäume als Kegel. Drei Netze ohne Texturen und ohne Kenney-Modelle; hinter `WEIT` schließt der Dunst.
 */
import { KACHEL, WASSER_Y, WELT_SEED, baueKachel, buildWelt, seedNumber, type KachelNetz } from '@brett-und-blatt/world-mutschelbach';
import { placementBox, unionBox, type KenneyBox } from '@brett-und-blatt/kenney3d/light';
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry } from 'three';
import { FLAECHE } from './flaeche';

/** So weit reicht das Gelände rund um die Baufläche (Meter). */
export const WEIT = 420;
const FEIN = 60;
const SEED = seedNumber(WELT_SEED);

function verschmelze(netze: readonly KachelNetz[]): BufferGeometry {
  const summe = (f: (n: KachelNetz) => number): number => netze.reduce((s, n) => s + f(n), 0);
  const position = new Float32Array(summe((n) => n.positions.length));
  const normal = new Float32Array(position.length);
  const color = new Float32Array(position.length);
  const index = new Uint32Array(summe((n) => n.indices.length));
  let p = 0;
  let i = 0;
  for (const n of netze) {
    position.set(n.positions, p);
    normal.set(n.normals, p);
    color.set(n.colors, p);
    for (const v of n.indices) index[i++] = v + p / 3;
    p += n.positions.length;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}

/** Satteldach über der Einheitsfläche, First entlang x, ohne Boden. */
function dachForm(): BufferGeometry {
  const [a, b, c, d, e, f] = [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, 0], [0.5, 1, 0]];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([a, b, f, a, f, e, c, d, e, c, e, f, b, c, f, d, a, e].flat() as number[]), 3));
  g.computeVertexNormals();
  return g;
}

export interface Umgebung {
  root: Group;
  dreiecke: number;
  dispose(): void;
}

/**
 * `flaeche`: wessen Landschaft. Die Bauansicht rechnet immer in den Metern der Fläche in Pfullingen, darum wird die
 * Landschaft eines anderen Orts dorthin geschoben.
 */
export function baueUmgebung(flaeche: typeof FLAECHE = FLAECHE): Umgebung {
  const vomRand = (x: number, z: number): number => Math.hypot(Math.max(flaeche.x0 - x, 0, x - flaeche.x1), Math.max(flaeche.z0 - z, 0, z - flaeche.z1));
  const welt = buildWelt(WELT_SEED);
  const root = new Group();
  const weg: { dispose(): void }[] = [];
  const halte = <T extends { dispose(): void }>(d: T): T => {
    weg.push(d);
    return d;
  };

  const netze: KachelNetz[] = [];
  for (let cx = Math.floor((flaeche.x0 - WEIT) / KACHEL); cx * KACHEL < flaeche.x1 + WEIT; cx++) {
    for (let cz = Math.floor((flaeche.z0 - WEIT) / KACHEL); cz * KACHEL < flaeche.z1 + WEIT; cz++) {
      const d = vomRand((cx + 0.5) * KACHEL, (cz + 0.5) * KACHEL);
      if (d < WEIT) netze.push(baueKachel(welt.relief, SEED, cx, cz, d < FEIN ? 8 : 16));
    }
  }
  root.add(new Mesh(halte(verschmelze(netze)), halte(new MeshLambertMaterial({ vertexColors: true }))));
  const wasser = new Mesh(halte(new PlaneGeometry(WEIT * 4, WEIT * 4).rotateX(-Math.PI / 2)), halte(new MeshLambertMaterial({ color: '#4fa8d6' })));
  wasser.position.set((flaeche.x0 + flaeche.x1) / 2, WASSER_Y, (flaeche.z0 + flaeche.z1) / 2);
  root.add(wasser);

  // Alles mit derselben Herkunft (`pfullingen-haus-3`) ist ein Haus.
  const haeuser = new Map<string, KenneyBox[]>();
  const baeume: { x: number; z: number; y: number; r: number; h: number }[] = [];
  for (const t of welt.teile) {
    if (vomRand(t.pos[0], t.pos[2]) > WEIT * 0.75) continue;
    if (/^tree/.test(t.model)) {
      const b = placementBox(t);
      baeume.push({ x: t.pos[0], z: t.pos[2], y: b.min[1], r: (b.max[0] - b.min[0]) / 2, h: b.max[1] - b.min[1] });
    } else if (/-haus-\d+$/.test(t.from) && /^(wall|roof)/.test(t.model)) haeuser.set(t.from, [...(haeuser.get(t.from) ?? []), placementBox(t)]);
  }

  const m = new Matrix4();
  const instanzen = (form: BufferGeometry, anzahl: number): InstancedMesh => {
    const netz = halte(new InstancedMesh(halte(form), halte(new MeshLambertMaterial()), Math.max(1, anzahl)));
    netz.count = anzahl;
    root.add(netz);
    return netz;
  };
  const kasten = instanzen(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), haeuser.size);
  const dach = instanzen(dachForm(), haeuser.size);
  const [putz, ziegel] = [['#efe2c6', '#e6d2ad', '#dfe3da'], ['#b5532f', '#9c4530', '#8a5a3a']].map((l) => l.map((f) => new Color(f)));
  [...haeuser.values()].forEach((teile, i) => {
    const { min, max } = unionBox(teile)!;
    const [b, t, h] = [max[0] - min[0], max[2] - min[2], max[1] - min[1]];
    const traufe = h * 0.62;
    const mitte = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2] as const;
    kasten.setMatrixAt(i, m.makeScale(b * 0.92, traufe, t * 0.92).setPosition(mitte[0], min[1], mitte[1]));
    kasten.setColorAt(i, putz![i % 3]!);
    const quer = t > b;
    m.makeRotationY(quer ? Math.PI / 2 : 0);
    dach.setMatrixAt(i, m.multiply(new Matrix4().makeScale(quer ? t : b, h - traufe, quer ? b : t)).setPosition(mitte[0], min[1] + traufe, mitte[1]));
    dach.setColorAt(i, ziegel![i % 3]!);
  });
  const kegel = instanzen(new ConeGeometry(1, 1, 5, 1, true).translate(0, 0.5, 0), baeume.length);
  const gruen = ['#4f8b45', '#5f9a4c', '#417a42'].map((f) => new Color(f));
  baeume.forEach((b, i) => {
    kegel.setMatrixAt(i, m.makeScale(b.r, b.h, b.r).setPosition(b.x, b.y, b.z));
    kegel.setColorAt(i, gruen[i % 3]!);
  });
  // Ohne Grenzen würde three nur die Form selbst prüfen und die ganze Schar ausblenden.
  for (const netz of [kasten, dach, kegel]) if (netz.count > 0) netz.computeBoundingSphere();

  root.position.set(FLAECHE.x0 - flaeche.x0, 0, FLAECHE.z0 - flaeche.z0);

  const dreiecke = netze.reduce((s, n) => s + n.dreiecke, 0) + 2 + haeuser.size * 18 + baeume.length * 10;
  return { root, dreiecke, dispose: () => weg.forEach((d) => d.dispose()) };
}
