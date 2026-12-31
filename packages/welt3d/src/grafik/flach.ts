/*
 * Vergleichsmessung `ohne=flach`: beleuchtete Stoffe werden gleichfarbig und unbeleuchtet. Durchsichtiges, Seiten und eigene
 * Shader bleiben, sonst zeichnet die Messung mehr Fläche als das Spiel und misst etwas anderes.
 */
import { MeshBasicMaterial, type Material, type Object3D, type Mesh } from 'three';

type Beleuchtet = Material & Partial<Pick<MeshBasicMaterial, 'color' | 'map' | 'alphaMap'>> & { isMeshStandardMaterial?: boolean; isMeshLambertMaterial?: boolean; isMeshPhongMaterial?: boolean; isMeshToonMaterial?: boolean };

export function flacheStoffe(): (objekt: Object3D) => void {
  const ersatz = new WeakMap<Material, Material>();
  const flach = (stoff: Material): Material => {
    const s = stoff as Beleuchtet;
    if (!(s.isMeshStandardMaterial || s.isMeshLambertMaterial || s.isMeshPhongMaterial || s.isMeshToonMaterial)) return stoff;
    let neu = ersatz.get(stoff);
    if (!neu) {
      neu = new MeshBasicMaterial({
        ...(s.color ? { color: s.color } : {}),
        // Bilder mit Ausschnitten brauchen ihre Form, sonst würden aus Blättern volle Flächen.
        ...(s.alphaTest > 0 || s.transparent ? { map: s.map ?? null, alphaMap: s.alphaMap ?? null } : {}),
        vertexColors: s.vertexColors,
        side: s.side,
        transparent: s.transparent,
        opacity: s.opacity,
        alphaTest: s.alphaTest,
        depthWrite: s.depthWrite,
        visible: s.visible,
      });
      ersatz.set(stoff, neu);
      ersatz.set(neu, neu);
    }
    return neu;
  };
  return (objekt) => {
    const mesh = objekt as Mesh;
    if (!mesh.isMesh) return;
    if (Array.isArray(mesh.material)) {
      const neu = mesh.material.map(flach);
      if (neu.some((m, i) => m !== (mesh.material as Material[])[i])) mesh.material = neu;
    } else mesh.material = flach(mesh.material);
  };
}
