/*
 * Zeichnet Kenney-Platzierungen (#1851): ein gemeinsamer GLTFLoader-Cache je Modell, je Modell und Teilnetz ein
 * `InstancedMesh`. Viele gleiche Blöcke kosten so einen Zeichenaufruf je Teilnetz statt einen je Block. Materialien
 * gleichen Namens teilen sich je Paket ein Exemplar (alle Kenney-Modelle eines Pakets nutzen dieselbe Farbtafel).
 */
import type {} from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import {
  Float32BufferAttribute,
  type AnimationClip,
  Euler,
  Group,
  InstancedMesh,
  LoadingManager,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  BufferGeometry,
  type Material,
  MeshStandardMaterial,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { groupPlacements, kenneyKey, kenneyScale, type KenneyPartRef, type KenneyPlacement } from './light';
import { KenneyMerged } from './KenneyMerged';
import { kenneyKitUrls } from './urls';
import { WERK_KIT, hatWerk, werkNetz } from './werke';

/** Ein Teilnetz eines geladenen Modells mit seiner Lage im Modell. */
export interface KenneyMeshPart {
  geometry: BufferGeometry;
  material: Material;
  matrix: Matrix4;
}

export interface KenneyModelData {
  parts: KenneyMeshPart[];
}

const modelCache = new Map<string, Promise<KenneyModelData>>();
const sharedMaterials = new Map<string, Material>();
const loaders = new Map<string, GLTFLoader>();

export function kenneyModelUrl(ref: KenneyPartRef): string | undefined {
  return kenneyKitUrls(ref.kit)?.models[ref.model];
}

/** Ein Lader je Paket: biegt die relativen Texturpfade der GLBs auf die Adressen im Kenney-Ordner der App um. */
function loaderFor(kit: string): GLTFLoader {
  let loader = loaders.get(kit);
  if (!loader) {
    const textures = kenneyKitUrls(kit)?.textures ?? {};
    const manager = new LoadingManager();
    manager.setURLModifier((url) => {
      for (const [rel, href] of Object.entries(textures)) {
        if (url === rel || url.endsWith(`/${rel}`)) return href;
      }
      return url;
    });
    loader = new GLTFLoader(manager);
    loaders.set(kit, loader);
  }
  return loader;
}

/** Nature Kit liefert Farben ohne Textur mit metallicFactor 1: ohne Umgebungskarte wären sie auf der Schattenseite schwarz. */
function matteIfFlatMetal(material: Material): void {
  const m = material as MeshStandardMaterial;
  if (m.isMeshStandardMaterial && m.metalness > 0.9 && !m.metalnessMap && !m.map) {
    m.metalness = 0;
    m.roughness = Math.max(m.roughness, 0.85);
    // Die Farben sind für ungelit gedacht; bei den Szenenlichtern (zusammen etwa 2,5) würden sie sonst ausbrennen.
    // Wasser bleibt heller, sonst wirken Flüsse grau.
    m.color.multiplyScalar(m.name === 'water' ? 0.8 : 0.5);
  }
}

function shareMaterial(kit: string, material: Material): Material {
  matteIfFlatMetal(material);
  const key = `${kit}/${material.name || material.uuid}`;
  const known = sharedMaterials.get(key);
  if (known && known !== material) {
    const tex = (material as Material & { map?: { dispose(): void } | null }).map;
    tex?.dispose();
    material.dispose();
    return known;
  }
  sharedMaterials.set(key, material);
  return material;
}

type Erzeuger = (model: string) => KenneyModelData;
const erzeuger = new Map<string, Erzeuger>();

/** Ein Paket, dessen Modelle per Code entstehen statt aus Dateien (z. B. die Felsen der Lobbywelt). */
export function registriereKenneyErzeuger(kit: string, baue: Erzeuger): void {
  erzeuger.set(kit, baue);
}

let werkStoff: MeshStandardMaterial | undefined;
/** Eigene Wahrzeichen (`werke/`): Netz mit Farbe je Ecke. */
function baueWerk(model: string): KenneyModelData {
  if (!hatWerk(model)) throw new Error(`Unbekanntes Werk ${model}`);
  const { netz } = werkNetz(model);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(netz.p, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(netz.n, 3));
  // Die Werke nennen sRGB-Töne, Ecken-Farben sind in three linear.
  const linear = netz.c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  geometry.setAttribute('color', new Float32BufferAttribute(linear, 3));
  geometry.userData.eckFarben = true;
  werkStoff ??= new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  return { parts: [{ geometry, material: werkStoff, matrix: new Matrix4() }] };
}

/** Lädt ein Modell einmal (Cache über alle Komponenten) und zerlegt es in Teilnetze mit Lage. */
export function loadKenneyModel(ref: KenneyPartRef): Promise<KenneyModelData> {
  const key = kenneyKey(ref);
  let pending = modelCache.get(key);
  const baue = ref.kit === WERK_KIT ? baueWerk : erzeuger.get(ref.kit);
  if (!pending && baue) {
    pending = Promise.resolve(baue(ref.model));
    modelCache.set(key, pending);
  }
  if (!pending) {
    const url = kenneyModelUrl(ref);
    if (!url) return Promise.reject(new Error(`Unbekanntes Kenney-Teil ${key}`));
    pending = loaderFor(ref.kit)
      .loadAsync(url)
      .then((gltf) => {
        gltf.scene.updateMatrixWorld(true);
        const parts: KenneyMeshPart[] = [];
        gltf.scene.traverse((obj) => {
          if (!(obj instanceof Mesh)) return;
          if ((ref.nur && obj.name !== ref.nur) || (ref.ohne && obj.name === ref.ohne)) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          // Mehrere Materialien je Netz kommen bei Kenney kaum vor; dann zählt das erste.
          parts.push({ geometry: obj.geometry, material: shareMaterial(ref.kit, mats[0]!), matrix: obj.matrixWorld.clone() });
        });
        return { parts };
      });
    pending.catch(() => modelCache.delete(key));
    modelCache.set(key, pending);
  }
  return pending;
}

/** Lädt Modelle vorab (z. B. beim Öffnen der Kursauswahl). */
export function preloadKenneyModels(refs: readonly KenneyPartRef[]): Promise<KenneyModelData[]> {
  const seen = new Map<string, KenneyPartRef>();
  for (const r of refs) seen.set(kenneyKey(r), r);
  return Promise.all([...seen.values()].map((r) => loadKenneyModel(r)));
}

const tmpQ = new Quaternion();
const tmpE = new Euler();
const tmpP = new Vector3();
const tmpS = new Vector3();

/** Weltmatrix einer Platzierung (skalieren, um Y drehen, verschieben). */
export function placementMatrix(p: KenneyPlacement, out = new Matrix4()): Matrix4 {
  const s = kenneyScale(p);
  tmpE.set(0, ((p.rotY ?? 0) * Math.PI) / 180, 0);
  tmpQ.setFromEuler(tmpE);
  return out.compose(tmpP.set(p.pos[0], p.pos[1], p.pos[2]), tmpQ, tmpS.set(s[0], s[1], s[2]));
}

/** Baut für ein Modell und seine Platzierungen je Teilnetz ein InstancedMesh. */
export function buildInstancedGroup(
  data: KenneyModelData,
  placements: readonly KenneyPlacement[],
  options: { castShadow?: boolean; receiveShadow?: boolean; name?: string } = {},
): Group {
  const group = new Group();
  if (options.name) group.name = options.name;
  const world = new Matrix4();
  const m = new Matrix4();
  for (const part of data.parts) {
    const mesh = new InstancedMesh(part.geometry, part.material, placements.length);
    placements.forEach((p, i) => {
      placementMatrix(p, world);
      mesh.setMatrixAt(i, m.multiplyMatrices(world, part.matrix));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = !!options.castShadow;
    mesh.receiveShadow = !!options.receiveShadow;
    group.add(mesh);
  }
  return group;
}

function KenneyModelInstances({
  refKey,
  placements,
  castShadow,
  receiveShadow,
}: {
  refKey: string;
  placements: readonly KenneyPlacement[];
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const [data, setData] = useState<KenneyModelData | null>(null);
  const first = placements[0]!;
  useEffect(() => {
    let alive = true;
    loadKenneyModel(first).then(
      (d) => alive && setData(d),
      (err: unknown) => console.warn('Kenney-Modell fehlt', refKey, err),
    );
    return () => {
      alive = false;
    };
    // Die Gruppe hängt nur am Modell; `first` wechselt mit jeder neuen Liste.
  }, [refKey]);
  const group = useMemo(
    () => (data ? buildInstancedGroup(data, placements, { castShadow, receiveShadow, name: `kenney-${refKey}` }) : null),
    [data, placements, castShadow, receiveShadow, refKey],
  );
  // Geometrie und Material gehören dem Cache; nur die Instanzpuffer freigeben.
  useEffect(
    () => () => {
      group?.children.forEach((c) => (c as InstancedMesh).dispose());
    },
    [group],
  );
  return group ? <primitive object={group} /> : null;
}

export interface KenneyPartsProps {
  placements: readonly KenneyPlacement[];
  castShadow?: boolean;
  receiveShadow?: boolean;
  /**
   * Feste Teile zu einem Netz je Rasterzelle zusammenfassen (Zeichenaufrufe sparen, #2111): `true` oder die Kantenlänge
   * der Zellen in Metern (Standard 32). Dann kostet die ganze Liste einen Aufruf je Zelle statt einen je Modell und
   * Teilnetz; die Farbe kommt aus der Farbtafel je Ecke (wie im Dorf). Nur für Teile, die sich nie bewegen.
   */
  merge?: boolean | number;
}

/** Zeichnet eine Liste von Kenney-Platzierungen, gleiche Modelle instanziert (oder, mit `merge`, zusammengefasst). */
export function KenneyParts({ placements, castShadow, receiveShadow, merge }: KenneyPartsProps) {
  if (merge) return <KenneyMerged placements={placements} cellSize={typeof merge === 'number' ? merge : undefined} castShadow={castShadow} receiveShadow={receiveShadow} />;
  return <KenneyPartsInstanced placements={placements} castShadow={castShadow} receiveShadow={receiveShadow} />;
}

function KenneyPartsInstanced({ placements, castShadow, receiveShadow }: Omit<KenneyPartsProps, 'merge'>) {
  const groups = useMemo(() => [...groupPlacements(placements).entries()], [placements]);
  return (
    <group name="kenney-parts">
      {groups.map(([key, list]) => (
        <KenneyModelInstances key={key} refKey={key} placements={list} castShadow={castShadow} receiveShadow={receiveShadow} />
      ))}
    </group>
  );
}

const animiertCache = new Map<string, Promise<{ scene: Group; animations: AnimationClip[] }>>();

/**
 * Ein Modell samt Bewegungen (etwa die Tiere aus den Cube Pets), einmal je Modell geladen. Wer es zeichnet, klont die
 * Szene und spielt die Bewegungen mit einem eigenen Mixer ab; Geometrie und Material bleiben gemeinsam.
 */
export function ladeKenneyAnimiert(ref: KenneyPartRef): Promise<{ scene: Group; animations: AnimationClip[] }> {
  const key = kenneyKey(ref);
  let p = animiertCache.get(key);
  if (!p) {
    const url = kenneyModelUrl(ref);
    p = url
      ? loaderFor(ref.kit).loadAsync(url).then((g) => ({ scene: g.scene, animations: g.animations }))
      : Promise.reject(new Error(`Kein Kenney-Modell: ${key}`));
    p.catch(() => animiertCache.delete(key));
    animiertCache.set(key, p);
  }
  return p;
}
