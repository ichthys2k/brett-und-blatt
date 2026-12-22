import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { SICHT, buildTile, chooseTiles, rootTiles, tileIndex, tileName, woodAround, type TileKey } from '../gelaende';
import { heightAt, type MapSpec, type Tree } from '../map';
import type { ClientStore } from './store';

/*
 * Zeichnet das Gelände aus `gelaende.ts`: Die Wurzelkacheln stehen gleich bereit (Übersicht für Flug und Ferne), feinere entstehen
 * beim Näherkommen, je Bild höchstens ein paar Millisekunden lang. Dazu die Bäume als ein Satz gleicher Kegel um die Kamera.
 */

const BUILD_MS = 4;
const KEEP = 420;
const TREES = 1100;

const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export const Terrain = memo(function Terrain({ map, store }: { map: MapSpec; store: ClientStore }) {
  const group = useRef<THREE.Group>(null);
  const roots = useMemo(() => rootTiles(map), [map]);
  const index = useMemo(() => new THREE.BufferAttribute(tileIndex(), 1), []);
  const material = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true }), []);
  const tiles = useMemo(() => new Map<string, THREE.Mesh>(), [map]);

  const build = (t: TileKey, size: number): void => {
    const data = buildTile(map, t.x0, t.z0, size);
    const g = new THREE.BufferGeometry();
    g.setIndex(index);
    g.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    g.setAttribute('color', new THREE.BufferAttribute(data.colors.map(linear), 3));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    tiles.set(tileName(t), mesh);
    group.current!.add(mesh);
  };

  useEffect(
    () => () => {
      for (const m of tiles.values()) {
        m.geometry.dispose();
        m.removeFromParent();
      }
      tiles.clear();
    },
    [tiles],
  );
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ camera }) => {
    if (!group.current) return;
    if (tiles.size === 0) for (const t of roots) build(t, 800);
    const flying = store.view?.phase === 'flight';
    const far = (flying ? SICHT.flug : SICHT.boden).nebel[1];
    const { x, z } = camera.position;
    const { show, missing } = chooseTiles(roots, camera.position, heightAt(map, x, z), far, (t) => tiles.has(tileName(t)));
    for (const m of tiles.values()) m.visible = false;
    for (const t of show) {
      const name = tileName(t);
      const m = tiles.get(name)!;
      m.visible = true;
      if (tiles.size > KEEP) {
        // Zuletzt Gezeigtes ans Ende: vorn stehen dann die Kacheln, die weg dürfen.
        tiles.delete(name);
        tiles.set(name, m);
      }
    }
    const start = performance.now();
    for (const t of missing) {
      if (performance.now() - start > BUILD_MS) break;
      build(t, 800 / 2 ** t.level);
    }
    if (tiles.size > KEEP) {
      for (const [name, m] of tiles) {
        if (tiles.size <= KEEP - 60) break;
        if (m.visible || name.startsWith('0/')) continue;
        m.geometry.dispose();
        m.removeFromParent();
        tiles.delete(name);
      }
    }
  });
  return (
    <>
      <group ref={group} />
      {map.relief && <Wood map={map} store={store} />}
    </>
  );
});

/** Farbton je Baum, auf allen Geräten gleich. */
const hueOf = (t: Tree): number => (Math.abs(t.x * 7.31 + t.z * 3.17) % 1);

/**
 * Die Bäume aus den Regeln (`treesOf`) rund um die Kamera, als ein Satz gleicher Tannen. Der untere Kegel ist etwa so breit wie
 * die Deckung in Augenhöhe.
 */
const CROWN = 1.25;

function Wood({ map, store }: { map: MapSpec; store: ClientStore }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const at = useRef<{ x: number; z: number; reach: number } | null>(null);
  const geometry = useMemo(() => {
    // Zwei Kegel übereinander, unten offen: 12 Dreiecke je Baum.
    const parts = [new THREE.ConeGeometry(1, 0.68, 6, 1, true).translate(0, 0.42, 0), new THREE.ConeGeometry(0.68, 0.55, 6, 1, true).translate(0, 0.73, 0)].map((g) => g.toNonIndexed());
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal'] as const) {
      const data = parts.flatMap((p) => [...p.attributes[name]!.array]);
      g.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
    }
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ camera }) => {
    const m = mesh.current;
    if (!m) return;
    const reach = (store.view?.phase === 'flight' ? SICHT.flug : SICHT.boden).wald;
    const { x, z } = camera.position;
    if (at.current && at.current.reach === reach && Math.hypot(at.current.x - x, at.current.z - z) < 30) return;
    at.current = { x, z, reach };
    const found = woodAround(map, x, z, reach, TREES);
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    for (let k = 0; k < found.length; k += 1) {
      const t = found[k]!;
      const hue = hueOf(t);
      o.position.set(t.x, heightAt(map, t.x, t.z) - 0.4, t.z);
      o.scale.set(t.r * CROWN, t.h, t.r * CROWN);
      o.rotation.y = hue * 6;
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, c.setHSL(0.42 + hue * 0.05, 0.22, 0.24 + hue * 0.16));
    }
    m.count = found.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, TREES]} frustumCulled={false}>
      <meshLambertMaterial />
    </instancedMesh>
  );
}
