import { BufferAttribute, BufferGeometry, Color, Object3D } from 'three';

/* Eigene Modelle aus einfachen Formen (Greife, Tiere): mehrere Formen zu einem Netz mit Punktfarben. */

export type Teil = [BufferGeometry, string, readonly [number, number, number], (readonly [number, number, number])?, (readonly [number, number, number])?];

/** Fügt die Formen zu einem Netz mit Punktfarben zusammen. */
export function netz(teile: readonly Teil[]): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const o = new Object3D();
  for (const [roh, farbe, p, r, s] of teile) {
    const g = roh.toNonIndexed();
    o.position.set(...p);
    o.rotation.set(...(r ?? [0, 0, 0]));
    o.scale.set(...(s ?? [1, 1, 1]));
    o.updateMatrix();
    g.applyMatrix4(o.matrix);
    const c = new Color(farbe);
    const punkte = g.getAttribute('position').array;
    pos.push(...punkte);
    nor.push(...g.getAttribute('normal').array);
    for (let i = 0; i < punkte.length; i += 3) col.push(c.r, c.g, c.b);
    g.dispose();
    roh.dispose();
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  out.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  out.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  return out;
}
