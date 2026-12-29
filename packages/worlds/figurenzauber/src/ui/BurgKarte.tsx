/*
 * Die Burg Lichtenstein im Kenney-Stil: jeder Kasten der Karte genau so, wie er die Sicht versperrt, je Aussehen zu einem
 * Netz zusammengefasst (wenige Zeichenaufrufe), dazu Fenster und die Kenney-Teile aus `burg-decor`.
 */
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import type { FzBox, FzMap } from '../map';
import type { FzView } from '../types';
import { BURG_DECOR, VALLEY_Y } from '../burg/decor';
import { useEffect, useMemo } from 'react';
import { BoxGeometry, BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kaesten, type Look } from './kartenTeile';

/** Farben in der Art der Kenney-Palette. Was hier fehlt (`kiste`, `fass`, `dachkern`), zeichnet die Zierde oder niemand. */
const LOOKS: Record<string, Look> = {
  mauer: { color: '#b9bfcc', muster: 'quader', kalk: true, kanten: true },
  turm: { color: '#cdd2dd', muster: 'quader', kalk: true },
  palas: { color: '#eadfc6', muster: 'quader', kalk: true, kanten: true },
  kapelle: { color: '#f0d9b8', muster: 'quader', kalk: true, kanten: true },
  altar: { color: '#f4f1e8', muster: 'quader', kanten: true },
  dach: { color: '#d9745a', muster: 'ziegel' },
  holz: { color: '#c98f56', muster: 'bretter', kanten: true },
  hof: { color: '#cbb995', muster: 'pflaster' },
  fels: { color: '#a1958a', muster: 'quader' },
  grund: { color: '#8f8a7c', muster: 'pflaster' },
  rand: { color: '#8d8378', muster: 'fels', kanten: true },
  sockel: { color: '#80786f', muster: 'fels' },
  wiese: { color: '#93c47a', muster: 'fels' },
};

/** Felssporn unter der Burg (nur Kulisse). */
const BASE: FzBox = { x: 0, y: VALLEY_Y, z: -5.5, w: 44, h: -5 - VALLEY_Y, d: 57, look: 'sockel' };

/** Fenster: flache dunkle Scheiben mit hellem Rahmen auf den Außenwänden. `[x, y, z, entlang x?]`. */
const WINDOWS: readonly (readonly [number, number, number, boolean])[] = [
  ...[-5.5, -3, 3, 5.5].map((x) => [x, 2.6, -15.99, true] as const),
  ...[-5.5, -3, 3, 5.5].map((x) => [x, 2.6, -29.41, true] as const),
  ...[-26, -19].map((z) => [-8.01, 2.8, z, false] as const),
  [8.01, 2.8, -26, false],
  [8.01, 2.8, -18.5, false],
  [15.51, 2.3, -5.5, false],
  [15.51, 2.3, -2, false],
  [12, 3.1, 1.01, true],
  ...[-12, -8, 8, 12].map((x) => [x, 2.6, 18.01, true] as const),
];

function windowGeometries(): { glass: BufferGeometry; frame: BufferGeometry } {
  const glass: BufferGeometry[] = [];
  const frame: BufferGeometry[] = [];
  for (const [x, y, z, alongX] of WINDOWS) {
    const pane = (w: number, h: number, t: number, dy = 0) => {
      const g = new BoxGeometry(alongX ? w : t, h, alongX ? t : w);
      g.translate(x, y + dy, z);
      return g;
    };
    frame.push(pane(0.95, 1.3, 0.03));
    glass.push(pane(0.7, 1.05, 0.06));
    frame.push(pane(0.7, 0.07, 0.08), pane(0.08, 1.05, 0.08));
  }
  return { glass: mergeGeometries(glass)!, frame: mergeGeometries(frame)! };
}

/** Zierde ohne die Felsnadeln und den Wald im Tal. */
const BURG_NAH = BURG_DECOR.filter((p) => p.pos[1] >= -5);

// Vorburg und Vorplatz: derselbe Boden, als Wiese.
const lookOf = (b: FzBox) => ((b.look === 'hof' && b.z > 6) || (b.look === 'fels' && b.z > 24) ? 'wiese' : b.look);

/** `kulisse={false}`: ohne Tal, Boden und Bäume drumherum (in der Open World steht die Karte im echten Gelände). */
export function BurgKarte({ map, view, kulisse = true }: { map: FzMap; view: Pick<FzView, 'doors' | 'winches'>; kulisse?: boolean }) {
  const windows = useMemo(windowGeometries, []);
  useEffect(
    () => () => {
      windows.glass.dispose();
      windows.frame.dispose();
    },
    [windows],
  );
  return (
    <>
      <Kaesten map={map} view={view} boxes={kulisse ? [...map.solids, BASE] : map.solids} looks={LOOKS} lookOf={lookOf} />
      <mesh geometry={windows.frame}>
        <meshToonMaterial color="#f7f2e6" />
      </mesh>
      <mesh geometry={windows.glass}>
        <meshToonMaterial color="#4f78a8" />
      </mesh>
      {kulisse && (
        <mesh position={[0, VALLEY_Y, -20]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[600, 600]} />
          <meshToonMaterial color="#86b46c" />
        </mesh>
      )}
      <KenneyMerged placements={kulisse ? BURG_DECOR : BURG_NAH} cellSize={64} />
    </>
  );
}
