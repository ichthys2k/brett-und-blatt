/**
 * Lädt ein 3D-Figurenmodell (GLB mit meshopt + WebP) erst im 3D-Modus, cached das Template,
 * färbt es in die Spielerfarbe ein und zeigt während des Ladens oder bei Fehlern nahtlos den
 * Grundkörper (`fallback`).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Color, Mesh, MeshStandardMaterial, type Group, type Material } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { FigureModelSpec } from './catalog';

const templateCache = new Map<string, Group>();
const pendingLoads = new Map<string, Promise<Group>>();

let sharedLoader: GLTFLoader | null = null;
function getLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    sharedLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return sharedLoader;
}

function loadTemplate(url: string): Promise<Group> {
  const cached = templateCache.get(url);
  if (cached) return Promise.resolve(cached);
  let promise = pendingLoads.get(url);
  if (!promise) {
    promise = new Promise<Group>((resolve, reject) => {
      getLoader().load(
        url,
        (gltf) => {
          templateCache.set(url, gltf.scene);
          pendingLoads.delete(url);
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          pendingLoads.delete(url);
          reject(err);
        },
      );
    });
    pendingLoads.set(url, promise);
  }
  return promise;
}

export interface FigureModelProps {
  spec: FigureModelSpec;
  /** Gewünschte Zielhöhe auf dem Spielbrett (m), abgeleitet aus der Feldgröße. */
  targetHeight: number;
  /** Optionaler maximaler Durchmesser (m), damit flache Steine (Dame, Mühle, Go, Reversi) nie über ihr Feld ragen. */
  maxDiameter?: number;
  /** Spielerfarbe (CSS-Farbe aus `PALETTE`). */
  color: string;
  /** Leuchten bei Auswahl/Gewinn. */
  glow?: boolean;
  win?: boolean;
  /** Grundkörper während des Ladens oder bei Ladefehler. */
  fallback: ReactNode;
}

/** Berechnet den einheitlichen Skalierungsfaktor aus Zielhöhe und optionalem Maximaldurchmesser. */
export function computeFigureScale(spec: Pick<FigureModelSpec, 'heightMeter' | 'collision'>, targetHeight: number, maxDiameter?: number): number {
  const heightScale = spec.heightMeter > 0 ? targetHeight / spec.heightMeter : 1;
  const modelDiameter =
    spec.collision.form === 'cylinder' || spec.collision.form === 'capsule' ? spec.collision.radius * 2 : 0;
  const widthScale = maxDiameter && modelDiameter > 0 ? maxDiameter / modelDiameter : Infinity;
  return Math.min(heightScale, widthScale);
}

const GOLD = '#e6b450';

export function FigureModel({ spec, targetHeight, maxDiameter, color, glow = false, win = false, fallback }: FigureModelProps) {
  const [template, setTemplate] = useState<Group | null>(() => templateCache.get(spec.url) ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const cached = templateCache.get(spec.url);
    if (cached) {
      setTemplate(cached);
      setFailed(false);
      return;
    }
    setFailed(false);
    loadTemplate(spec.url)
      .then((scene) => {
        if (active) setTemplate(scene);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [spec.url]);

  const instance = useMemo(() => {
    if (!template) return null;
    const clone = template.clone(true);
    const tint = new Color(color);
    const emissive = new Color(glow || win ? GOLD : '#000000');
    const emissiveIntensity = win ? 0.55 : glow ? 0.45 : 0;

    clone.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const updateMat = (mat: Material): Material => {
        const copy = mat.clone();
        if (copy instanceof MeshStandardMaterial) {
          if (spec.tintable) copy.color.copy(tint);
          copy.emissive.copy(emissive);
          copy.emissiveIntensity = emissiveIntensity;
          copy.roughness = Math.min(0.85, Math.max(0.32, copy.roughness));
          copy.needsUpdate = true;
        }
        return copy;
      };
      node.material = Array.isArray(node.material) ? node.material.map(updateMat) : updateMat(node.material);
    });
    return clone;
  }, [template, color, glow, win, spec.tintable]);

  if (failed || !instance) return <>{fallback}</>;
  const scale = computeFigureScale(spec, targetHeight, maxDiameter);
  return (
    <group scale={scale}>
      <primitive object={instance} />
    </group>
  );
}
