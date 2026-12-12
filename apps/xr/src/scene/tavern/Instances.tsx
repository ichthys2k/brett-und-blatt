/**
 * Mehrfach aufgestellte Modelle als Instanzen (T1, #908): Alle Stühle zusammen kosten so je Teil
 * des Modells einen Zeichenaufruf statt einen je Stuhl. Dazu weiche Schattenflecken unter Möbeln,
 * die ohne echte Schatten den Eindruck geben, dass alles auf dem Boden steht.
 */
import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Box3, CanvasTexture, Color, DynamicDrawUsage, Euler, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3, type Material, type Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Vec3 } from '../../world';
import { modelUrl } from '../Model';

export interface Placement {
  position: Vec3;
  yaw: number;
  scale?: number;
}

/** Wärmendes Leuchten für Glas und Lampen in Laternen und Leuchtern (ohne eigenes Licht). */
const GLOW = new Color('#ffb35c');

function placementMatrix(p: Placement): Matrix4 {
  const s = p.scale ?? 1;
  return new Matrix4().compose(new Vector3(...p.position), new Quaternion().setFromEuler(new Euler(0, p.yaw, 0)), new Vector3(s, s, s));
}

/**
 * Passt ein Modell beliebiger Größe ein: höchstens `height` hoch und `width` breit, Mitte über dem
 * Ursprung, Unterkante bei 0 (die eigenen Modelle sind verschieden groß gespeichert).
 */
function fitMatrix(scene: Object3D, fit: { height: number; width?: number }, turn: number): Matrix4 {
  const box = new Box3().setFromObject(scene);
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const s = Math.min(fit.height / size.y, fit.width ? fit.width / Math.max(size.x, size.z) : Infinity);
  return new Matrix4()
    .makeRotationY(turn)
    .multiply(new Matrix4().makeScale(s, s, s))
    .multiply(new Matrix4().makeTranslation(-center.x, -box.min.y, -center.z));
}

/**
 * Ein Modell an mehreren Stellen. `glow` lässt Glas und Lampen warm leuchten (Laternen, Leuchter).
 * Die Instanzen ändern sich nur, wenn sich die Stellen ändern (`key` der Liste).
 */
export function ModelInstances({ name, url, fit, turn = 0, items, glow = false, tint }: { name?: string; url?: string; fit?: { height: number; width?: number }; turn?: number; items: Placement[]; glow?: boolean; tint?: string }) {
  const gltf = useLoader(GLTFLoader, url ?? modelUrl(name!), (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const signature = items.map((p) => `${p.position.join(',')}:${p.yaw}:${p.scale ?? 1}`).join('|');
  const meshes = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const base = fit ? fitMatrix(gltf.scene, fit, turn) : new Matrix4();
    const out: InstancedMesh[] = [];
    gltf.scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      let material = mesh.material as Material;
      const glassy = /glass|lamp|candle|flame/i.test(material.name);
      if (glow && glassy) {
        const m = (material as MeshStandardMaterial).clone();
        m.emissive = GLOW;
        m.emissiveIntensity = 1.6;
        material = m;
      } else if (/glass/i.test(material.name)) {
        // Glas ohne Leuchten (Bilderrahmen): kaum sichtbar, sonst deckt es das Bild schwarz ab.
        const m = (material as MeshStandardMaterial).clone();
        m.transparent = true;
        m.opacity = 0.12;
        m.depthWrite = false;
        material = m;
      } else if (tint) {
        // Tönung: die weiß lackierten Möbel von Poly Haven holzfarben machen (Farbe × Textur).
        const m = (material as MeshStandardMaterial).clone();
        m.color = new Color(tint);
        material = m;
      }
      const inst = new InstancedMesh(mesh.geometry, material, items.length);
      inst.instanceMatrix.setUsage(DynamicDrawUsage);
      items.forEach((p, i) => inst.setMatrixAt(i, placementMatrix(p).multiply(base).multiply(mesh.matrixWorld)));
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      out.push(inst);
    });
    return out;
    // `signature` fasst die Stellen zusammen; items selbst ist bei jedem Aufbau ein neues Feld.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf, signature, glow, tint, turn, fit?.height, fit?.width]);
  useEffect(() => () => meshes.forEach((m) => m.dispose()), [meshes]);
  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </group>
  );
}

let blobTexture: CanvasTexture | null = null;
function blob(): CanvasTexture {
  if (blobTexture) return blobTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.25)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  blobTexture = new CanvasTexture(canvas);
  return blobTexture;
}

/** Weiche Schattenflecken am Boden: je Fleck Mitte, halbe Breite und Tiefe, Drehung. */
export function ContactShadows({ spots }: { spots: { at: Vec3; half: [number, number]; yaw: number }[] }) {
  const mesh = useMemo(() => {
    const geometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const material = new MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false });
    const inst = new InstancedMesh(geometry, material, spots.length);
    spots.forEach((s, i) => {
      inst.setMatrixAt(i, new Matrix4().compose(new Vector3(s.at[0], 0.004, s.at[2]), new Quaternion().setFromEuler(new Euler(0, s.yaw, 0)), new Vector3(s.half[0] * 1.35, 1, s.half[1] * 1.35)));
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.renderOrder = -1;
    return inst;
  }, [spots]);
  useEffect(() => () => mesh.geometry.dispose(), [mesh]);
  return <primitive object={mesh} />;
}
