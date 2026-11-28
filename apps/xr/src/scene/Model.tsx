/**
 * Lädt ein Modell aus der Modell-Leitung (VR-Taverne T0, #907): GLB-Dateien unter
 * `apps/xr/public/modelle/<name>.glb`, komprimiert mit meshopt von `scripts/xr/modell-uebernehmen.mjs`.
 * Jede Datei steht mit Quelle und Lizenz (nur CC0) in `apps/xr/modelle.json`.
 * Mehrfach genutzte Modelle teilen Geometrie und Material, jede Stelle bekommt eine eigene Kopie der Knoten.
 */
import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const modelUrl = (name: string): string => `${import.meta.env.BASE_URL}modelle/${name}.glb`;

export function Model({ name, position, rotation, scale = 1 }: { name: string; position?: [number, number, number]; rotation?: [number, number, number]; scale?: number }) {
  const gltf = useLoader(GLTFLoader, modelUrl(name), (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const scene = useMemo(() => gltf.scene.clone(true), [gltf]);
  return <primitive object={scene} position={position} rotation={rotation} scale={scale} />;
}
