/**
 * Lädt ein 3D-Figurenmodell (GLB mit meshopt + WebP) erst im 3D-Modus, cached das Template,
 * färbt es in die Spielerfarbe ein und zeigt während des Ladens oder bei Fehlern nahtlos den
 * Grundkörper (`fallback`).
 */
import { useEffect, useMemo, useState, type ReactNode, useContext } from 'react';
import { matt, SchlichtContext } from '../stoff';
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
  /** Lädt bevorzugt die leichtere LOD1-Fassung (z. B. für VR / Quest-Framerate). */
  preferLod1?: boolean;
  /** Schattenwurf der Meshes (Standard `true`; in VR für Deko-Props deaktivierbar). */
  castShadow?: boolean;
  /** Grundkörper während des Ladens oder bei Ladefehler. */
  fallback: ReactNode;
  /** Zusatz in Tischmaßen, nur zusammen mit dem geladenen Modell (der Ersatzkörper bringt seinen eigenen mit). */
  topping?: ReactNode;
}

/** Wählt die Modell-URL anhand von `preferLod1` (fällt nahtlos auf LOD0 zurück). */
export function selectModelUrl(spec: Pick<FigureModelSpec, 'url' | 'lod1Url'>, preferLod1 = false): string {
  return preferLod1 && spec.lod1Url ? spec.lod1Url : spec.url;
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

export function FigureModel({
  spec,
  targetHeight,
  maxDiameter,
  color,
  glow = false,
  win = false,
  preferLod1 = false,
  castShadow = true,
  fallback,
  topping,
}: FigureModelProps) {
  const modelUrl = selectModelUrl(spec, preferLod1);
  const [template, setTemplate] = useState<Group | null>(() => templateCache.get(modelUrl) ?? null);
  const [failed, setFailed] = useState(false);

  const schlicht = useContext(SchlichtContext);

  useEffect(() => {
    let active = true;
    const cached = templateCache.get(modelUrl);
    if (cached) {
      setTemplate(cached);
      setFailed(false);
      return;
    }
    setFailed(false);
    loadTemplate(modelUrl)
      .then((scene) => {
        if (active) setTemplate(scene);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [modelUrl]);

  const instanceData = useMemo(() => {
    if (!template) return null;
    const clone = template.clone(true);
    const needsCustomMaterial = spec.tintable || glow || win;
    const tint = needsCustomMaterial ? new Color(color) : null;
    const emissive = needsCustomMaterial ? new Color(glow || win ? GOLD : '#000000') : null;
    const emissiveIntensity = win ? 0.55 : glow ? 0.45 : 0;
    const disposables: Material[] = [];

    clone.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.castShadow = castShadow;
      if (!needsCustomMaterial && !schlicht) return;
      const updateMat = (mat: Material): Material => {
        const copy = mat.clone();
        if (copy instanceof MeshStandardMaterial) {
          if (spec.tintable && tint) copy.color.copy(tint);
          if (emissive) copy.emissive.copy(emissive);
          copy.emissiveIntensity = emissiveIntensity;
          copy.roughness = Math.min(0.85, Math.max(0.32, copy.roughness));
          copy.needsUpdate = true;
        }
        const fertig = schlicht && copy instanceof MeshStandardMaterial ? matt(copy) : copy;
        if (fertig !== copy) copy.dispose();
        disposables.push(fertig);
        return fertig;
      };
      node.material = Array.isArray(node.material) ? node.material.map(updateMat) : updateMat(node.material);
    });
    return { clone, disposables };
  }, [template, color, glow, win, spec.tintable, castShadow, schlicht]);

  useEffect(() => {
    if (!instanceData) return;
    return () => {
      for (const mat of instanceData.disposables) mat.dispose();
    };
  }, [instanceData]);

  if (failed || !instanceData) return <>{fallback}</>;
  const scale = computeFigureScale(spec, targetHeight, maxDiameter);
  return (
    <>
      <group scale={scale}>
        <primitive object={instanceData.clone} />
      </group>
      {topping}
    </>
  );
}
