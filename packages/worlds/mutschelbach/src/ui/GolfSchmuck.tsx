/*
 * Lichter und Wimpelketten des Minigolf-Parks (`../golf/deko.ts`): ein InstancedMesh für alle Flammen und ein Netz für alle
 * Wimpel, also zwei Zeichenaufrufe. Die Flammen leuchten aus sich heraus, damit der Park nachts wohnlich aussieht; echte
 * Lichtquellen gibt es keine (Budget der Brille).
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, Object3D } from 'three';
import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import type { DekoLicht, LichtArt, ParkDeko } from '../golf/deko';

const WIMPEL_FARBEN = ['#d8433b', '#f0c040', '#3f7fd0', '#4aa564'] as const;
/** Breite und Höhe der Flamme je Art, Farbe. */
const FLAMMEN: Readonly<Record<LichtArt, { b: number; h: number; farbe: string }>> = {
  laterne: { b: 0.24, h: 0.24, farbe: '#ffd778' },
  fackel: { b: 0.13, h: 0.26, farbe: '#ffa53d' },
  feuer: { b: 0.24, h: 0.42, farbe: '#ff8a35' },
};

function wimpelNetz(ketten: ParkDeko['ketten']): BufferGeometry {
  const pos: number[] = [];
  const farben: number[] = [];
  const c = new Color();
  const dreieck = (punkte: readonly number[], farbe: string) => {
    pos.push(...punkte);
    c.set(farbe);
    for (let i = 0; i < 3; i += 1) farben.push(c.r, c.g, c.b);
  };
  for (const [a, b] of ketten) {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const n = Math.max(3, Math.round(l / 0.55));
    const durchhang = Math.min(0.55, l * 0.06);
    const punkt = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * durchhang * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < n; i += 1) {
      const [p, q] = [punkt(i / n), punkt((i + 1) / n)];
      // Schnur als schmaler Streifen, darunter der Wimpel.
      dreieck([...p, ...q, q[0], q[1] - 0.03, q[2]], '#7a5636');
      dreieck([...p, q[0], q[1] - 0.03, q[2], p[0], p[1] - 0.03, p[2]], '#7a5636');
      const [u, v, m] = [punkt((i + 0.16) / n), punkt((i + 0.84) / n), punkt((i + 0.5) / n)];
      dreieck([...u, ...v, m[0], m[1] - 0.42, m[2]], WIMPEL_FARBEN[i % WIMPEL_FARBEN.length]!);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(farben, 3));
  geo.computeVertexNormals();
  return geo;
}

function flammenNetz(lichter: readonly DekoLicht[]): InstancedMesh {
  const mesh = new InstancedMesh(new IcosahedronGeometry(1, 0), new MeshBasicMaterial({ color: '#ffffff' }), lichter.length);
  (mesh.material as MeshBasicMaterial).userData.glut = 2.6;
  mesh.name = 'golf-lichter';
  const c = new Color();
  lichter.forEach((l, i) => mesh.setColorAt(i, c.set(FLAMMEN[l.art].farbe)));
  return mesh;
}

export function GolfSchmuck({ deko }: { deko: ParkDeko }) {
  const netze = useMemo(() => {
    const o = new Object3D();
    const flammen = flammenNetz(deko.lichter);
    const setze = (t: number) => {
      deko.lichter.forEach((l, i) => {
        const f = FLAMMEN[l.art];
        const zuckt = l.art === 'laterne' ? 1 : 1 + Math.sin(t * 9 + i * 2.1) * 0.12 + Math.sin(t * 23 + i) * 0.06;
        o.position.set(l.pos[0], l.pos[1] + (f.h * (zuckt - 1)) / 2, l.pos[2]);
        o.scale.set(f.b, f.h * zuckt, f.b);
        o.updateMatrix();
        flammen.setMatrixAt(i, o.matrix);
      });
      flammen.instanceMatrix.needsUpdate = true;
    };
    setze(0);
    flammen.computeBoundingSphere();
    return { flammen, setze, wimpel: wimpelNetz(deko.ketten), stoff: new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }) };
  }, [deko]);
  useEffect(
    () => () => {
      netze.flammen.geometry.dispose();
      (netze.flammen.material as MeshBasicMaterial).dispose();
      netze.flammen.dispose();
      netze.wimpel.dispose();
      netze.stoff.dispose();
    },
    [netze],
  );
  const ruhig = useMemo(() => prefersReducedMotion(), []);
  const zuletzt = useRef(0);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (ruhig || t - zuletzt.current < 0.07) return;
    zuletzt.current = t;
    netze.setze(t);
  });
  return (
    <>
      <primitive object={netze.flammen} />
      <mesh geometry={netze.wimpel} material={netze.stoff} />
    </>
  );
}
