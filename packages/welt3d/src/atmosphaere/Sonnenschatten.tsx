/*
 * Echte Sonnenschatten rund um die Figur: Das Sonnenlicht der Atmosphäre wandert samt Ziel mit dem Fokus (die Richtung
 * bleibt), die Schattenkarte deckt nur die Nähe ab. Nur für hohe Grafikstufen: Alles Werfende wird dafür noch einmal
 * gezeichnet. Weltunabhängig; wer keinen Schatten werfen soll, setzt `userData.keinSchattenwurf`.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BackSide, PCFShadowMap, Vector3, type DirectionalLight, type Group, type Material, type Mesh, type Object3D, type WebGLRenderer } from 'three';

/** Halbe Kantenlänge des beschatteten Feldes in Metern. */
const HALB = 36;
const KARTE = 2048;
/** Größere Netze (Kulisse, Wasser, Himmel) werfen nicht. */
const WERFER_RADIUS = 120;
/** So oft werden neu geladene Netze nachgezogen. */
const NACHZIEHEN_S = 0.5;

function wirft(netz: Mesh): boolean {
  if (netz.userData.keinSchattenwurf) return false;
  const stoffe: Material[] = Array.isArray(netz.material) ? netz.material : [netz.material];
  // Durchsichtiges, die Tuschekontur (Rückseite) und eigene Shader bleiben ohne Schatten.
  if (stoffe.some((m) => m.transparent || m.side === BackSide || (m as { isShaderMaterial?: boolean }).isShaderMaterial)) return false;
  if (!netz.geometry.boundingSphere) netz.geometry.computeBoundingSphere();
  return (netz.geometry.boundingSphere?.radius ?? Infinity) < WERFER_RADIUS;
}

// PowerVR-Grafik (Pixel 10) stürzt beim Lesen der Schattenkarte ab (three.js #34311): dort nie Schatten, egal welche Stufe.
// TODO: durch `istPowerVr` aus `../grafik` ersetzen, sobald es in main liegt.
function schattenStuerzenAb(gl: WebGLRenderer): boolean {
  const gpu = gl.getContext();
  const info = gpu.getExtension('WEBGL_debug_renderer_info');
  return /powervr/i.test(String(gpu.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gpu.RENDERER)));
}

export function Sonnenschatten({ sonne, traeger, fokus }: { sonne: RefObject<DirectionalLight | null>; traeger: RefObject<Group | null>; fokus: () => readonly [number, number, number] }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const gesehen = useMemo(() => new WeakSet<Object3D>(), []);
  const rest = useRef(0);
  const [quer, hoch, zur, ort] = useMemo(() => [new Vector3(), new Vector3(), new Vector3(), new Vector3()], []);

  useEffect(() => {
    const licht = sonne.current;
    const gruppe = traeger.current;
    if (!licht || !gruppe || schattenStuerzenAb(gl)) return;
    const vorher = gl.shadowMap.enabled;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    gruppe.add(licht.target);
    licht.castShadow = true;
    licht.shadow.mapSize.set(KARTE, KARTE);
    licht.shadow.bias = -0.0004;
    licht.shadow.normalBias = 0.05;
    const k = licht.shadow.camera;
    k.left = k.bottom = -HALB;
    k.right = k.top = HALB;
    k.near = 1;
    k.far = 700;
    k.updateProjectionMatrix();
    return () => {
      licht.castShadow = false;
      licht.shadow.map?.dispose();
      licht.shadow.map = null;
      gruppe.remove(licht.target);
      gruppe.position.set(0, 0, 0);
      gl.shadowMap.enabled = vorher;
    };
  }, [gl, sonne, traeger]);

  useFrame((_, dt) => {
    const licht = sonne.current;
    const gruppe = traeger.current;
    if (!licht || !gruppe) return;
    // Auf ganze Schattenpunkte rasten, damit die Kanten beim Laufen nicht flimmern.
    zur.copy(licht.position).normalize();
    quer.set(0, 1, 0).cross(zur).normalize();
    hoch.copy(zur).cross(quer);
    const [x, y, z] = fokus();
    ort.set(x, y, z);
    const punkt = (2 * HALB) / KARTE;
    const [a, b, c] = [Math.round(ort.dot(quer) / punkt) * punkt, Math.round(ort.dot(hoch) / punkt) * punkt, ort.dot(zur)];
    gruppe.position.set(0, 0, 0).addScaledVector(quer, a).addScaledVector(hoch, b).addScaledVector(zur, c);

    rest.current -= dt;
    if (rest.current > 0) return;
    rest.current = NACHZIEHEN_S;
    scene.traverse((o) => {
      const netz = o as Mesh;
      if (!netz.isMesh || gesehen.has(netz)) return;
      gesehen.add(netz);
      netz.receiveShadow = true;
      netz.castShadow = wirft(netz);
    });
  });

  return null;
}
