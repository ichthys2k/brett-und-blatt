/*
 * Grafik-Extras im Gipfelhüpfer: Strahlenkranz um die Sterne, Leuchtfeuer am Ziel und Ringe unter den Fahnen. Rein
 * optisch; in der Brille und bei „Sparsam“ aus, `?gipfelschick=0` in der Adresse (auch hinter dem `#`) schaltet ab.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { ringNetz } from '@brett-und-blatt/welt3d/stoffe';
import { AdditiveBlending, CanvasTexture, Color, DoubleSide, InstancedMesh, MeshBasicMaterial, Object3D, SpriteMaterial, type Sprite } from 'three';
import type { GipfelCourseSpec } from '../courses';

export const gipfelSchickGewuenscht = (adresse: string): boolean => !/[?&]gipfelschick=0(?![0-9])/.test(adresse);

/** Gilt für diese Ansicht: nicht in der Brille, nicht bei „Sparsam“, nicht abgeschaltet. */
export function useGipfelSchick(vr: boolean): boolean {
  const { sparsam } = useGrafik();
  return useMemo(() => !vr && !sparsam && gipfelSchickGewuenscht(window.location.search + window.location.hash), [vr, sparsam]);
}

let kranz: CanvasTexture | null = null;
/** Weicher Schein mit acht Strahlen, einmal gezeichnet und von allen Sternen geteilt. */
function kranzBild(): CanvasTexture {
  if (kranz) return kranz;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const schein = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  schein.addColorStop(0, 'rgba(255,240,170,0.85)');
  schein.addColorStop(0.4, 'rgba(255,208,80,0.35)');
  schein.addColorStop(1, 'rgba(255,190,40,0)');
  g.fillStyle = schein;
  g.fillRect(0, 0, 128, 128);
  g.translate(64, 64);
  for (let i = 0; i < 8; i += 1) {
    g.rotate(Math.PI / 4);
    const lang = i % 2 ? 62 : 46;
    const strahl = g.createLinearGradient(0, 0, lang, 0);
    strahl.addColorStop(0, 'rgba(255,246,200,0.7)');
    strahl.addColorStop(1, 'rgba(255,220,100,0)');
    g.fillStyle = strahl;
    g.beginPath();
    g.moveTo(0, -5);
    g.lineTo(lang, 0);
    g.lineTo(0, 5);
    g.fill();
  }
  kranz = new CanvasTexture(canvas);
  return kranz;
}

/** Strahlenkranz um einen Stern; liegt in seiner Gruppe und verschwindet mit ihm. */
export function SternKranz({ groesse = 1.7 }: { groesse?: number }) {
  const material = useMemo(() => {
    const m = new SpriteMaterial({ map: kranzBild(), transparent: true, depthWrite: false, blending: AdditiveBlending });
    m.userData.glut = 1.3;
    return m;
  }, []);
  useEffect(() => () => material.dispose(), [material]);
  const ref = useRef<Sprite>(null);
  useFrame(({ clock }) => {
    material.rotation = clock.elapsedTime * 0.5;
    ref.current?.scale.setScalar(groesse * (1 + Math.sin(clock.elapsedTime * 3) * 0.08));
  });
  return <sprite ref={ref} material={material} scale={groesse} />;
}

function leuchtStoff(): MeshBasicMaterial {
  return new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false });
}

/** Goldene Lichtsäule mit Ring am Ziel. */
export function ZielFeuer() {
  const { geo, mat } = useMemo(() => {
    const geo = ringNetz(
      [
        [1.6, 0.05, 0],
        [1.95, 0.06, 0.8],
        [2.1, 0.06, 0.8],
        [2.5, 0.05, 0],
      ],
      [
        [1.9, 0, 0.16],
        [1.7, 2.5, 0.06],
        [1.3, 8, 0],
      ],
    );
    const mat = leuchtStoff();
    mat.color.set('#ffd86b');
    return { geo, mat };
  }, []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useFrame(({ clock }) => {
    mat.opacity = 0.65 + Math.sin(clock.elapsedTime * 2) * 0.12;
  });
  return <mesh name="gpf-zielfeuer" geometry={geo} material={mat} />;
}

const OFFEN = new Color('#8fc8ff');
const ERREICHT = new Color('#7dff8a');

/** Ringe am Fuß der Fahnen (ein Zeichenaufruf): blau, solange offen, grün nach dem Erreichen. */
export function FahnenRinge({ course, active }: { course: GipfelCourseSpec; active: readonly string[] }) {
  const mesh = useMemo(() => {
    const geo = ringNetz([
      [0.55, 0, 0],
      [0.8, 0, 0.8],
      [0.95, 0, 0.8],
      [1.25, 0, 0],
    ]);
    const m = new InstancedMesh(geo, leuchtStoff(), Math.max(1, course.checkpoints.length));
    m.name = 'gpf-fahnenringe';
    const o = new Object3D();
    course.checkpoints.forEach((c, i) => {
      o.position.set(c.pos[0], c.pos[1] + 0.06, c.pos[2]);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, OFFEN);
    });
    m.count = course.checkpoints.length;
    m.computeBoundingSphere();
    return m;
  }, [course]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  useEffect(() => {
    course.checkpoints.forEach((c, i) => mesh.setColorAt(i, active.includes(c.id) ? ERREICHT : OFFEN));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [mesh, course, active]);
  return <primitive object={mesh} />;
}
