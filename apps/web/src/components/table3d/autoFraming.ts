/**
 * Bildausschnitt am 3D-Tisch nach dem Gezeichneten: Brett, Karten, Tafel und Steine sollen das Bild füllen, statt klein
 * in der Landschaft zu liegen. Gemessen wird kurz nach jeder Änderung; innerhalb derselben Tischart rückt die Kamera nur
 * zurück, nie heran, damit der Blick nicht bei jedem Zug springt.
 */
import type { TableSpec } from '@brett-und-blatt/engine';
import { fitView, type BackdropCamera, type Vec3 } from '@brett-und-blatt/tisch3d';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Box3, InstancedMesh, Matrix4, Mesh, Vector3, type Group, type Material, type Object3D } from 'three';

export interface AutoFramed {
  azimuth: number;
  polar: number;
  radius: number;
  lookY: number;
  lookZ?: number;
  measured?: boolean;
}

type Limits = Pick<BackdropCamera, 'minPolar' | 'maxPolar' | 'minRadius' | 'maxRadius' | 'maxAzimuth'>;

const FOV = 40;
/** Näher geht es nicht, sonst füllt eine einzelne Karte das ganze Bild. */
const MIN_RADIUS = 0.62;

/** Trefferflächen, Schatten und Schimmer zählen nicht zum Inhalt. */
const unsichtbar = (m: Material) => !m.visible || !m.colorWrite || (m.transparent && (m.opacity < 0.05 || !m.depthWrite));

/** Eckpunkte aller sichtbaren Netze. */
export function contentPoints(root: Object3D): Vec3[] {
  root.updateWorldMatrix(true, true);
  const points: Vec3[] = [];
  const box = new Box3();
  const matrix = new Matrix4();
  const corner = new Vector3();
  const add = (world: Matrix4) => {
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(world);
      points.push([corner.x, corner.y, corner.z]);
    }
  };
  root.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return;
    const materials = Array.isArray(o.material) ? o.material : [o.material];
    if (materials.every(unsichtbar)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.copy(o.geometry.boundingBox!);
    if (box.isEmpty()) return;
    if (o instanceof InstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, matrix);
        add(matrix.premultiply(o.matrixWorld));
      }
    } else add(o.matrixWorld);
  });
  // Ausreißer (fliegende Karten, Teile weit neben dem Tisch) sollen den Blick nicht wegziehen.
  return points.filter(([x, y, z]) => Math.abs(x) < 0.8 && Math.abs(z) < 0.8 && y > -0.05 && y < 0.6);
}

export function useAutoFraming(root: RefObject<HTMLElement | null>, content: RefObject<Group | null>, spec: TableSpec | null, planned: AutoFramed | null, limits: Limits, ownPolar: number, ready: boolean): { home: AutoFramed; limits: Limits } | null {
  const [fit, setFit] = useState<{ key: string; radius: number; lookZ: number } | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const covered = useRef({ key: '', bottom: 0 });
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, [root]);
  const polar = Math.min(limits.maxPolar, Math.max(limits.minPolar, ownPolar));
  const lookY = planned?.lookY ?? 0.03;
  const key = spec ? `${spec.zones.map((z) => z.kind).join()}|${size.width}x${size.height}|${polar}` : '';
  // Die Sicht ist bei jedem Zeichnen ein neues Objekt: Gemessen wird nur, wenn sich auf dem Tisch etwas ändert.
  const laid = spec ? `${spec.objects.map((o) => `${o.id}@${o.spot.zone}:${o.spot.at}`).join()}|${spec.actions.length}` : '';
  useEffect(() => {
    if (!key || !size.height || !ready) return;
    const measure = () => {
      const group = content.current;
      const el = root.current;
      if (!group || !el) return;
      // Handkarten ragen über ihre Leiste hinaus: Es zählt, was am höchsten reicht.
      const floor = el.getBoundingClientRect().bottom;
      const bars = [...el.querySelectorAll<HTMLElement>('.bub-3d-bars *')].reduce((most, node) => {
        const box = node.getBoundingClientRect();
        return box.height > 0 && box.width > 0 ? Math.max(most, floor - box.top) : most;
      }, 0);
      // Oben liegen die Knöpfe bzw. die Mitspieler.
      const heads = el.querySelector('.bub-3d-players')?.getBoundingClientRect();
      const top = heads ? Math.min(0.3, (heads.bottom - el.getBoundingClientRect().top + 4) / size.height) : 0.09;
      if (covered.current.key !== key) covered.current = { key, bottom: 0 };
      covered.current.bottom = Math.max(covered.current.bottom, Math.min(0.42, (bars + size.height * 0.09) / size.height));
      const next = fitView(contentPoints(group), { polar, fov: FOV, aspect: size.width / size.height, lookY, insets: { top: Math.max(0.09, top), bottom: Math.max(0.05, covered.current.bottom), side: 0.03 } });
      if (!next) return;
      const radius = Math.max(MIN_RADIUS, next.radius);
      setFit((old) => {
        const same = old?.key === key ? old : null;
        // Nie wieder heranrücken; kleine Schwankungen bleiben ohne Wirkung.
        if (same && radius <= same.radius * 1.03 && Math.abs(next.lookZ - same.lookZ) < 0.02) return same;
        return { key, radius: Math.max(radius, same?.radius ?? 0), lookZ: next.lookZ };
      });
    };
    // Zweimal: gleich, und wenn Modelle geladen und Karten gelandet sind.
    const timers = [window.setTimeout(measure, 250), window.setTimeout(measure, 1600)];
    return () => timers.forEach(window.clearTimeout);
  }, [content, root, laid, key, ready, polar, lookY, size.width, size.height]);
  if (!planned) return null;
  if (!fit) return { home: planned, limits };
  const home = { azimuth: 0, polar, lookY, radius: fit.radius, lookZ: fit.lookZ, measured: true };
  return { home, limits: { ...limits, minRadius: Math.min(limits.minRadius, fit.radius * 0.7), maxRadius: Math.max(limits.maxRadius, fit.radius * 1.4) } };
}
