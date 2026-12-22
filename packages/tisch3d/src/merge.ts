/**
 * Zuschauermodus (Mutschelbach): fasst unbewegte Teile eines Tisches (Felder, Linien, Kartenrücken) je Material zu
 * einem Netz zusammen, um Zeichenaufrufe zu sparen. Die Originale werden nur unsichtbar geschaltet.
 */
import { Matrix4, Mesh, type BufferGeometry, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Alles, was zwei Materialien im Bild unterscheidet. */
function materialKey(material: Material): string {
  const m = material as unknown as Record<string, unknown>;
  const id = (v: unknown) => (v as { uuid?: string } | null | undefined)?.uuid ?? '';
  const hex = (v: unknown) => (v as { getHex?: () => number } | null | undefined)?.getHex?.() ?? '';
  return [
    material.type,
    hex(m.color),
    hex(m.emissive),
    m.emissiveIntensity,
    m.roughness,
    m.metalness,
    id(m.map),
    id(m.normalMap),
    id(m.roughnessMap),
    material.transparent,
    material.opacity,
    material.side,
    material.depthWrite,
    material.toneMapped,
  ].join('|');
}

/** Fasst die sichtbaren Netze unter `root` je Material zusammen; der Rückgabewert macht alles wieder rückgängig. */
export function mergeStaticMeshes(root: Object3D): () => void {
  root.updateWorldMatrix(true, true);
  const inverse = new Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map<string, Mesh[]>();
  const visit = (o: Object3D) => {
    if (!o.visible) return;
    const mesh = o as Mesh;
    if (mesh.isMesh && !Array.isArray(mesh.material) && mesh.children.length === 0) {
      const key = materialKey(mesh.material);
      const list = groups.get(key);
      if (list) list.push(mesh);
      else groups.set(key, [mesh]);
    }
    o.children.forEach(visit);
  };
  root.children.forEach(visit);

  const added: Mesh[] = [];
  const hidden: Mesh[] = [];
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const parts: BufferGeometry[] = meshes.map((m) => m.geometry.clone().applyMatrix4(new Matrix4().multiplyMatrices(inverse, m.matrixWorld)));
    const geometry = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    if (!geometry) continue;
    const merged = new Mesh(geometry, meshes[0]!.material);
    added.push(merged);
    for (const m of meshes) {
      m.visible = false;
      hidden.push(m);
    }
  }
  added.forEach((m) => root.add(m));
  return () => {
    for (const m of added) {
      root.remove(m);
      m.geometry.dispose();
    }
    for (const m of hidden) m.visible = true;
  };
}
