import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SphereGeometry, Vector3 } from 'three';
import { BOOT_PLATZ, type BootsRunde } from '../boot';
import type { Faehre } from '../faehre';
import type { Gasthof } from '../gasthof';
import { WASSER_Y } from '../relief';
import type { Stempelstelle } from '../stempel';
import { GROESSE, MODELLE } from './Tiere';
import { netz, type Teil } from './netz';

/*
 * „Orte zum Mitmachen“ (#2426): die sitzenden Gäste am Gasthof (dieselben Modelle wie die Tiere draußen), Boote,
 * Stempelstellen und das Konfetti der Feier. Alles aus einfachen Formen und instanziert.
 */

function useMaterial(): MeshStandardMaterial {
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

/** Die Gäste (ohne den Panda, der kommt aus den Bewohner-Tieren). Sie wiegen sich leicht; beim Fest hüpfen sie. */
export function Gaeste({ gasthof, fest, weit }: { gasthof: Gasthof; fest: boolean; weit?: number }) {
  const material = useMaterial();
  const netze = useMemo(
    () =>
      gasthof.gaeste.flatMap((g) => (g.id === 'panda' ? [] : [{ gast: g, geo: netz(MODELLE[g.id]()).scale(GROESSE[g.id] ?? 1, GROESSE[g.id] ?? 1, GROESSE[g.id] ?? 1) }])),
    [gasthof],
  );
  useEffect(() => () => netze.forEach((n) => n.geo.dispose()), [netze]);
  const meshes = useRef<(import('three').Mesh | null)[]>([]);
  const auge = useMemo(() => new Vector3(), []);
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    camera.getWorldPosition(auge);
    netze.forEach(({ gast }, i) => {
      const m = meshes.current[i];
      if (!m) return;
      // In VR (Dreiecksgrenze) nur aus der Nähe.
      m.visible = weit === undefined || Math.hypot(gast.x - auge.x, gast.z - auge.z) < weit;
      m.position.y = gast.y + (fest ? Math.abs(Math.sin(t * 5 + i)) * 0.35 : 0);
      m.rotation.y = gast.yaw + Math.sin(t * 0.5 + i * 1.7) * 0.15;
    });
  });
  return (
    <>
      {netze.map(({ gast, geo }, i) => (
        <mesh key={gast.id} ref={(m) => void (meshes.current[i] = m)} geometry={geo} material={material} position={[gast.x, gast.y, gast.z]} />
      ))}
    </>
  );
}

export interface BootLage {
  x: number;
  z: number;
  yaw: number;
}

const HOLZ = '#9a6234';
const HELL = '#c99a5b';

/** Ruderboot, Ursprung auf der Wasserlinie, Bug nach +z. */
function bootGeo(): BufferGeometry {
  return netz([
    // Der Boden liegt über der Wasserlinie (Oberkante 0,06), sonst steht die Wasserfläche im Rumpf.
    [new BoxGeometry(1.15, 0.2, 2.1), HELL, [0, -0.04, 0]],
    [new BoxGeometry(0.1, 0.38, 2.1), HOLZ, [0.6, 0.06, 0], [0, 0, -0.18]],
    [new BoxGeometry(0.1, 0.38, 2.1), HOLZ, [-0.6, 0.06, 0], [0, 0, 0.18]],
    [new BoxGeometry(1.24, 0.38, 0.1), HOLZ, [0, 0.06, -1.06]],
    // Die Spitze erst um 45° drehen (in der Form selbst), dann stauchen: andersherum wird sie schief.
    [new ConeGeometry(0.66, 0.8, 4, 1).rotateY(Math.PI / 4), HOLZ, [0, 0.06, 1.42], [Math.PI / 2, 0, 0], [1.3, 1, 0.42]],
    [new BoxGeometry(1.12, 0.07, 0.3), '#7a4a24', [0, 0.14, -0.62]],
    [new BoxGeometry(1.12, 0.07, 0.3), '#7a4a24', [0, 0.14, 0.72]],
    // Zwei Ruder liegen außenbords und ein kleiner Wimpel weht am Heck.
    ...([-1, 1] as const).flatMap((s): Teil[] => [
      [new CylinderGeometry(0.035, 0.035, 1.3, 6), HELL, [s * 1.05, 0.2, -0.05], [0, 0, s * 1.32]],
      [new BoxGeometry(0.34, 0.03, 0.18), HELL, [s * 1.72, 0.04, -0.05], [0, 0, -s * 0.25]],
    ]),
    [new CylinderGeometry(0.025, 0.025, 0.8, 5), '#6d4a2a', [0, 0.6, -1.06]],
    [new ConeGeometry(0.14, 0.42, 3), '#b23a48', [0.22, 0.9, -1.06], [0, 0, -Math.PI / 2], [1, 1, 0.15]],
  ]);
}

const BOOTE_MAX = 24;

export function Boote({ runde, faehren, boote }: { runde: BootsRunde | null; faehren: readonly Faehre[]; boote: RefObject<Map<string, BootLage>> }) {
  const material = useMaterial();
  const geo = useMemo(bootGeo, []);
  useEffect(() => () => geo.dispose(), [geo]);
  const ref = useRef<InstancedMesh>(null);
  const o = useMemo(() => new Object3D(), []);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    let n = 0;
    const setze = (b: BootLage) => {
      if (n >= BOOTE_MAX) return;
      o.position.set(b.x, WASSER_Y + Math.sin(t * 1.6 + n) * 0.02, b.z);
      o.rotation.set(0, b.yaw, Math.sin(t * 1.1 + n) * 0.02);
      o.updateMatrix();
      mesh.setMatrixAt(n, o.matrix);
      n += 1;
    };
    const unterwegs = boote.current ?? new Map<string, BootLage>();
    // Wer selbst fährt, hat das Boot vom Liegeplatz mitgenommen.
    if (runde && !unterwegs.has('ich')) setze({ x: BOOT_PLATZ[0], z: BOOT_PLATZ[1], yaw: Math.PI / 2 });
    // An jedem Ufer wartet ein Fährboot.
    for (const f of faehren) setze(f.liegt);
    for (const b of unterwegs.values()) setze(b);
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, material, BOOTE_MAX]} frustumCulled={false} />;
}

/** Stempelstelle: Pult mit Dach und großem Stempel; die Fahne ist rot, bis man dort war. */
function pultGeo(): BufferGeometry {
  return netz([
    [new CylinderGeometry(0.34, 0.4, 0.12, 10), '#8d8478', [0, 0.06, 0]],
    [new CylinderGeometry(0.11, 0.13, 0.95, 8), '#7a4a24', [0, 0.55, 0]],
    [new BoxGeometry(0.85, 0.1, 0.65), HELL, [0, 1.05, 0]],
    [new BoxGeometry(0.34, 0.02, 0.28), '#fff4d8', [-0.18, 1.11, 0.05]],
    // Der Stempel: Sockel, Hals und runder Griff.
    [new CylinderGeometry(0.13, 0.13, 0.1, 10), '#3a2a1c', [0.2, 1.15, 0]],
    [new CylinderGeometry(0.05, 0.07, 0.18, 8), HOLZ, [0.2, 1.28, 0]],
    [new SphereGeometry(0.11, 10, 8), '#b23a48', [0.2, 1.43, 0]],
    [new CylinderGeometry(0.04, 0.04, 2.3, 6), '#6d4a2a', [-0.5, 1.15, -0.2]],
    [new SphereGeometry(0.08, 8, 6), '#f0b429', [-0.5, 2.33, -0.2]],
  ]);
}

/** `weit`: nur Stellen in diesem Umkreis um das Auge zeichnen (VR, Dreiecksgrenze). */
export function Stempelstellen({ stellen, gesammelt, weit }: { stellen: readonly Stempelstelle[]; gesammelt: ReadonlySet<string>; weit?: number }) {
  const material = useMaterial();
  const geo = useMemo(() => ({ pult: pultGeo(), fahne: new ConeGeometry(0.3, 0.8, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.12) }), []);
  const fahnenFarbe = useMemo(() => new MeshBasicMaterial({ color: '#ffffff' }), []);
  useEffect(
    () => () => {
      geo.pult.dispose();
      geo.fahne.dispose();
      fahnenFarbe.dispose();
    },
    [geo, fahnenFarbe],
  );
  const pulte = useRef<InstancedMesh>(null);
  const fahnen = useRef<InstancedMesh>(null);
  const stand = useRef<{ stellen: unknown; gesammelt: unknown; x: number; z: number }>({ stellen: null, gesammelt: null, x: 0, z: 0 });
  const auge = useMemo(() => new Vector3(), []);
  const o = useMemo(() => new Object3D(), []);
  const farbe = useMemo(() => new Color(), []);
  useFrame(({ camera }) => {
    const [p, f] = [pulte.current, fahnen.current];
    if (!p || !f) return;
    camera.getWorldPosition(auge);
    const alt = stand.current;
    const bewegt = weit !== undefined && Math.hypot(auge.x - alt.x, auge.z - alt.z) > 2;
    if (alt.stellen === stellen && alt.gesammelt === gesammelt && !bewegt) return;
    stand.current = { stellen, gesammelt, x: auge.x, z: auge.z };
    let n = 0;
    for (const s of stellen) {
      if (weit !== undefined && Math.hypot(s.x - auge.x, s.z - auge.z) > weit) continue;
      o.position.set(s.x, s.y, s.z);
      o.updateMatrix();
      p.setMatrixAt(n, o.matrix);
      o.position.set(s.x - 0.08, s.y + 2.05, s.z - 0.2);
      o.updateMatrix();
      f.setMatrixAt(n, o.matrix);
      f.setColorAt(n, farbe.set(gesammelt.has(s.id) ? '#3f9d4a' : '#d9453a'));
      n += 1;
    }
    for (const m of [p, f]) {
      m.count = n;
      m.visible = n > 0;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
    if (f.instanceColor) f.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={pulte} args={[geo.pult, material, 9]} />
      <instancedMesh ref={fahnen} args={[geo.fahne, fahnenFarbe, 9]} />
    </>
  );
}

const SCHNIPSEL = 160;
const BUNT = ['#e0684b', '#4fa8d6', '#8fbf3f', '#f0b429', '#8a6fb3', '#ff7eb6'];

/** Konfetti über der Terrasse, solange das Fest läuft. */
export function Konfetti({ x, y, z }: { x: number; y: number; z: number }) {
  const geo = useMemo(() => new PlaneGeometry(0.13, 0.09), []);
  const material = useMemo(() => new MeshBasicMaterial({ side: DoubleSide }), []);
  useEffect(
    () => () => {
      geo.dispose();
      material.dispose();
    },
    [geo, material],
  );
  const ref = useRef<InstancedMesh>(null);
  const o = useMemo(() => new Object3D(), []);
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const farbe = new Color();
    for (let i = 0; i < SCHNIPSEL; i += 1) mesh.setColorAt(i, farbe.set(BUNT[i % BUNT.length]!));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < SCHNIPSEL; i += 1) {
      const r = (k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
      const fall = (t * (0.6 + r(1) * 0.5) + r(2) * 5) % 5;
      o.position.set(x + (r(3) - 0.5) * 9 + Math.sin(t + i) * 0.3, y + 5 - fall, z + (r(4) - 0.5) * 9);
      o.rotation.set(t * 3 + i, t * 2 + i, i);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, material, SCHNIPSEL]} frustumCulled={false} />;
}
