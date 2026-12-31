/*
 * Alle unbewegten Kenney-Teile einer Kulisse als wenige Netze: je Farbtafel eines, alle reinen Farbmaterialien (Nature
 * Kit) zusammen in einem Netz mit Eckfarben. So kostet die ganze Landschaft eine Handvoll Zeichenaufrufe.
 */
import { loadKenneyModel, placementMatrix, type KenneyMeshPart, type KenneyPlacement } from '@brett-und-blatt/kenney3d';
import { useEffect, useState } from 'react';
import { BufferAttribute, BufferGeometry, Color, Matrix4, Mesh, MeshLambertMaterial, SRGBColorSpace, type MeshStandardMaterial, type Texture } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface Stapel {
  map: Texture | null;
  teile: BufferGeometry[];
}

/** Ein Teilnetz an seinen Platz gesetzt, nur mit Lage, Normale und je nach Stapel Texturkoordinate oder Eckfarbe. */
function gesetzt(part: KenneyMeshPart, matrix: Matrix4, ton: KenneyPlacement['farbe']): BufferGeometry {
  const mat = part.material as MeshStandardMaterial;
  const farbe = ton ? new Color().setRGB(ton[0] / 255, ton[1] / 255, ton[2] / 255, SRGBColorSpace) : mat.color;
  const quelle = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
  const g = new BufferGeometry();
  g.setAttribute('position', quelle.getAttribute('position'));
  g.setAttribute('normal', quelle.getAttribute('normal'));
  const n = g.getAttribute('position').count;
  if (mat.map && !ton) g.setAttribute('uv', quelle.getAttribute('uv'));
  else {
    const farben = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) farbe.toArray(farben, i * 3);
    g.setAttribute('color', new BufferAttribute(farben, 3));
  }
  return g.applyMatrix4(matrix);
}

export async function festeNetze(liste: readonly KenneyPlacement[]): Promise<Mesh[]> {
  const stapel = new Map<string, Stapel>();
  const welt = new Matrix4();
  const m = new Matrix4();
  const modelle = await Promise.all(liste.map((p) => loadKenneyModel(p).catch(() => null)));
  liste.forEach((p, i) => {
    placementMatrix(p, welt);
    for (const part of modelle[i]?.parts ?? []) {
      const map = p.farbe ? null : (part.material as MeshStandardMaterial).map;
      const key = map?.uuid ?? 'farben';
      let s = stapel.get(key);
      if (!s) stapel.set(key, (s = { map, teile: [] }));
      s.teile.push(gesetzt(part, m.multiplyMatrices(welt, part.matrix), p.farbe));
    }
  });
  return [...stapel.values()].map((s) => {
    const geo = mergeGeometries(s.teile)!;
    s.teile.forEach((t) => t.dispose());
    const netz = new Mesh(geo, new MeshLambertMaterial(s.map ? { map: s.map } : { vertexColors: true }));
    netz.castShadow = netz.receiveShadow = true;
    return netz;
  });
}

export function FesteTeile({ liste }: { liste: readonly KenneyPlacement[] }) {
  const [netze, setNetze] = useState<Mesh[]>([]);
  useEffect(() => {
    let alive = true;
    void festeNetze(liste).then((n) => {
      if (alive) setNetze(n);
      else raeume(n);
    });
    return () => {
      alive = false;
    };
  }, [liste]);
  // Die alten Netze bleiben stehen, bis die neuen da sind (kein Flackern beim Bearbeiten).
  useEffect(() => () => raeume(netze), [netze]);
  return (
    <>
      {netze.map((n) => (
        <primitive key={n.uuid} object={n} />
      ))}
    </>
  );
}

/** Netze und Material gehören uns, die Farbtafeln dem Lader. */
function raeume(netze: Mesh[]): void {
  for (const n of netze) {
    n.geometry.dispose();
    (n.material as MeshLambertMaterial).dispose();
  }
}
