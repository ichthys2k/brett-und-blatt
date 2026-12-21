import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import { SPAWN, WASSER_Y, WELT_SEED, buildWelt, type Welt } from '@brett-und-blatt/world-mutschelbach';
import { Gelaende } from '@brett-und-blatt/world-mutschelbach/ui';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { bearbeiteteWelt, ladeBau } from '../../lib/weltbauStore';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { Group } from 'three';
import { ConsoleFrame } from '../ConsoleFrame';

/*
 * Mutschelbach in reiner Kenney-Optik (#2101): Entwurfsansicht zum Herumlaufen. Die Welt (`world-mutschelbach`) ist
 * reine Daten; hier wird sie gezeichnet (KenneyMerged je Zelle) und mit einer einfachen Figur begangen (Pfeile/WASD,
 * Umschalt = rennen, Berührung: Daumen ziehen). Hash-Parameter für Prüfungen: `x`, `z`, `blick` (Grad), `hoehe` (Kamera
 * von oben), `weite` (Sichtweite in Metern). Noch ohne Netz, Tische und Portale (P5).
 */

interface Stats {
  cells: number;
  triangles: number;
  teile: number;
  calls: number;
  drawn: number;
}

function hashParams(): Record<string, string> {
  const q = window.location.hash.split('?')[1] ?? '';
  return Object.fromEntries(new URLSearchParams(q));
}

function Spiel({ welt, onStats, teile }: { welt: Welt; onStats: (s: Partial<Stats>) => void; teile: number }) {
  const params = useMemo(hashParams, []);
  const start: [number, number] = [Number(params.x ?? SPAWN[0]), Number(params.z ?? SPAWN[1])];
  const state = useRef({ pos: [start[0], welt.relief.y(start[0], start[1]), start[1]] as [number, number, number], yaw: (Number(params.blick ?? 180) * Math.PI) / 180 });
  const keys = useRef(new Set<string>());
  const touch = useRef<{ x: number; y: number } | null>(null);
  const figur = useRef<Group>(null);
  const { camera, gl } = useThree();
  const hoehe = Number(params.hoehe ?? 0);
  const weite = Number(params.weite ?? 800);
  // Kacheln (Kulisse) in großen Zellen weit, alles andere in kleinen Zellen nah: weniger Zeichenaufrufe.
  const [ferne, nah] = useMemo(() => [welt.teile.filter((p) => p.from === 'umland'), welt.teile.filter((p) => p.from !== 'umland')], [welt]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current.add(e.key.toLowerCase());
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    const el = gl.domElement;
    let origin: { x: number; y: number } | null = null;
    const pd = (e: PointerEvent) => {
      origin = { x: e.clientX, y: e.clientY };
    };
    const pm = (e: PointerEvent) => {
      if (origin && e.buttons) touch.current = { x: (e.clientX - origin.x) / 60, y: (e.clientY - origin.y) / 60 };
    };
    const pu = () => {
      origin = null;
      touch.current = null;
    };
    el.addEventListener('pointerdown', pd);
    el.addEventListener('pointermove', pm);
    window.addEventListener('pointerup', pu);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      el.removeEventListener('pointerdown', pd);
      el.removeEventListener('pointermove', pm);
      window.removeEventListener('pointerup', pu);
    };
  }, [gl]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const k = keys.current;
    const s = state.current;
    let fx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    let fz = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    if (touch.current) {
      fx += Math.max(-1, Math.min(1, touch.current.x));
      fz += Math.max(-1, Math.min(1, touch.current.y));
    }
    const len = Math.hypot(fx, fz);
    if (len > 0.05) {
      // Kamera blickt entlang −Blickrichtung; Vorwärts ist von der Kamera weg.
      const sp = (k.has('shift') ? 10 : 5.5) * Math.min(1, len) * dt;
      const wx = (fx * Math.cos(s.yaw) + fz * Math.sin(s.yaw)) / len;
      const wz = (-fx * Math.sin(s.yaw) + fz * Math.cos(s.yaw)) / len;
      const [nx, nz] = welt.gehe(s.pos[0], s.pos[2], wx * sp, wz * sp, 0.4);
      s.pos[0] = nx;
      s.pos[2] = nz;
      if (figur.current) figur.current.rotation.y = Math.atan2(wx, wz);
    }
    s.pos[1] = welt.relief.y(s.pos[0], s.pos[2]);
    if (figur.current) figur.current.position.set(s.pos[0], s.pos[1], s.pos[2]);
    const dist = Number(params.abstand ?? (hoehe > 0 ? hoehe * 0.35 : 9));
    const camX = s.pos[0] + Math.sin(s.yaw) * dist;
    const camZ = s.pos[2] + Math.cos(s.yaw) * dist;
    const up = Math.max(s.pos[1] + (hoehe > 0 ? hoehe : 6), welt.relief.y(camX, camZ) + 1.2);
    camera.position.set(camX, up, camZ);
    camera.lookAt(s.pos[0] - Math.sin(s.yaw) * (hoehe > 0 && !params.abstand ? 0 : 6), s.pos[1] + (hoehe > 0 && !params.abstand ? 0 : 2), s.pos[2] - Math.cos(s.yaw) * (hoehe > 0 && !params.abstand ? 0 : 6));
  });

  const calls = useRef(0);
  const drawn = useRef(0);
  useEffect(() => {
    gl.info.autoReset = false;
  }, [gl]);
  useFrame(({ gl: g }) => {
    calls.current = g.info.render.calls;
    drawn.current = g.info.render.triangles;
    g.info.reset();
  });
  useEffect(() => {
    const id = window.setInterval(() => onStats({ calls: calls.current, drawn: drawn.current }), 500);
    return () => window.clearInterval(id);
  }, [onStats]);

  return (
    <>
      <color attach="background" args={['#bfe3f2']} />
      <fog attach="fog" args={['#bfe3f2', weite * 0.55, weite * 1.3]} />
      <hemisphereLight args={['#ffffff', '#8fa77a', 1.0]} />
      <directionalLight position={[120, 220, 80]} intensity={1.9} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WASSER_Y, 0]}>
        <planeGeometry args={[6000, 6000]} />
        <meshStandardMaterial color="#4fa8d6" roughness={0.35} />
      </mesh>
      <Gelaende relief={welt.relief} focusRef={state} weite={weite} />
      <Suspense fallback={null}>
        <KenneyMerged placements={ferne} cellSize={160} focusRef={state} maxDistance={weite} onReady={(i) => onStats({ cells: i.cells, triangles: i.triangles, teile })} />
        <KenneyMerged placements={nah} cellSize={64} focusRef={state} maxDistance={Math.min(weite, 380)} />
        <group ref={figur}>
          <mesh position={[0, 0.7, 0]}>
            <capsuleGeometry args={[0.3, 0.8, 4, 10]} />
            <meshStandardMaterial color="#e0684b" />
          </mesh>
          <mesh position={[0, 1.55, 0]}>
            <sphereGeometry args={[0.28, 14, 10]} />
            <meshStandardMaterial color="#f2c9a0" />
          </mesh>
        </group>
      </Suspense>
    </>
  );
}

export function ConsoleMutschelbach() {
  const welt = useMemo(() => bearbeiteteWelt(buildWelt(WELT_SEED), ladeBau()), []);
  const [stats, setStats] = useState<Stats>({ cells: 0, triangles: 0, teile: welt.teile.length, calls: 0, drawn: 0 });
  const update = useRef((s: Partial<Stats>) => setStats((o) => ({ ...o, ...s })));
  return (
    <ConsoleFrame tab={null}>
      <div style={{ position: 'relative', height: 'calc(100dvh - 140px)', minHeight: 320, borderRadius: 12, overflow: 'hidden' }}>
        <Canvas camera={{ fov: 55, near: 0.2, far: 4000 }} dpr={[1, 1.5]} gl={{ antialias: true }}>
          <Spiel welt={welt} teile={welt.teile.length} onStats={update.current} />
        </Canvas>
        <div style={{ position: 'absolute', left: 10, top: 10, padding: '6px 10px', background: 'rgba(0,0,0,.55)', color: '#fff', font: '13px/1.4 system-ui', borderRadius: 8 }} data-testid="mutschelbach-stats">
          Mutschelbach in Kenney-Optik (Entwurf) · {stats.teile} Teile · {stats.cells} Zellen · {Math.round(stats.drawn / 1000)}k Dreiecke gezeichnet (von {Math.round(stats.triangles / 1000)}k) · {stats.calls} Aufrufe
          <br />
          Pfeiltasten oder WASD gehen, Umschalt rennt, auf dem Handy mit dem Daumen ziehen.
        </div>
      </div>
    </ConsoleFrame>
  );
}
