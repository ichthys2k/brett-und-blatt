import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import { useWorldIntentGuard } from '@brett-und-blatt/ui';
import { WorldInputManager, WorldTouchControls } from '@brett-und-blatt/welt3d';
import { useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { ORBIT_DEFAULT, ORBIT_ELEVATION_START, clampElevation, cycleOrbit, orbitCamera, zoomOrbit } from '@brett-und-blatt/welt3d/light';
import { SPAWN, standHoehe, istFerne, type Welt, wesenUmgebung, landschaftenFuer, echazAuen, auenOrte, baueBiome, BIOME } from '@brett-und-blatt/world-mutschelbach';
import { FlussWasser, Gelaende } from '@brett-und-blatt/world-mutschelbach/ui';
import { editorStadt, istErsetzt, StadtBauten } from '@brett-und-blatt/world-mutschelbach/stadt-ui';
import { useGrafik, GrafikRegler } from '@brett-und-blatt/welt3d/grafik';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Group } from 'three';
import { navigate, paths } from '../../lib/router';
import { Atmosphaere } from '@brett-und-blatt/welt3d/atmosphaere';
import { Wesen } from '@brett-und-blatt/welt3d/wesen';
import { Auftraege } from '@brett-und-blatt/welt3d/auftraege';
import { bearbeiteteWelt, ladeBau } from '../../lib/weltbauStore';
import { ConsoleFrame } from '../ConsoleFrame';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';

/*
 * Mutschelbach in reiner Kenney-Optik (#2101): die Vorschau des Welt-Editors („Ausprobieren“). Sie zeigt den Bau dieses Geräts und
 * wird wie die Stadt selbst bedient (Cornelius 22.12.2026): Maus gefangen oder Finger ziehen dreht die Ansicht, gelaufen wird in
 * Blickrichtung, Mausrad und zwei Finger zoomen bis in die Ich-Ansicht, `C` schaltet die Stufen. Dieselben Bausteine wie in den
 * Welten (`WorldInputManager`, `orbitCamera`, `useVollbildMaus`). Hash-Parameter für Prüfungen: `x`, `z`, `blick` (Grad), `weite`
 * (Sichtweite in Metern), `technik=1` (Zahlen zur Darstellung), `testbiom=1` (Testlandschaft, #2252). Noch ohne Netz, Tische und Portale.
 */
interface Stats {
  cells: number;
  triangles: number;
  teile: number;
  calls: number;
  drawn: number;
}

const KEINE_WESEN: readonly never[] = [];

function hashParams(): Record<string, string> {
  const q = window.location.hash.split('?')[1] ?? '';
  return Object.fromEntries(new URLSearchParams(q));
}

function Spiel({ welt, manager, zoomRef, onStats, teile }: { welt: Welt; manager: WorldInputManager; zoomRef: RefObject<number>; onStats: (s: Partial<Stats>) => void; teile: number }) {
  const params = useMemo(hashParams, []);
  const start: [number, number] = [Number(params.x ?? SPAWN[0]), Number(params.z ?? SPAWN[1])];
  // `yaw` zeigt von der Figur zur Kamera, `pitch` ist die Neigung (positiv schaut nach unten).
  const state = useRef({ pos: [start[0], welt.relief.y(start[0], start[1]), start[1]] as [number, number, number], yaw: (Number(params.blick ?? 180) * Math.PI) / 180, pitch: ORBIT_ELEVATION_START });
  const atmoFokus = useCallback(() => state.current.pos, []);
  const landschaften = useMemo(() => landschaftenFuer(window.location.hash), []);
  const biome = useMemo(() => baueBiome(welt, BIOME), [welt]);
  const umgebung = useMemo(() => wesenUmgebung(welt, biome.blocker), [welt, biome]);
  const auen = useMemo(() => echazAuen(welt), [welt]);
  // Die Orte der Auen (#2254) zeigt auch der Editor, damit man sieht, wo sie stehen.
  const aueTeile = useMemo(() => [...auen.teile, ...auenOrte(welt).teile, ...biome.klein], [welt, auen, biome]);
  const zierWesen = useMemo(() => [...auen.wesen, ...biome.wesen], [auen, biome]);
  const zierWirkungen = useMemo(() => [...auen.wirkungen, ...biome.wirkungen], [auen, biome]);
  const abstand = useRef(zoomRef.current ?? ORBIT_DEFAULT);
  const figur = useRef<Group>(null);
  const { camera, gl } = useThree();
  const sparsam = useGrafik().sparsam;
  const weite = Number(params.weite ?? 800);
  // Kacheln (Kulisse) in großen Zellen weit, alles andere in kleinen Zellen nah: weniger Zeichenaufrufe.
  const [ferne, nah] = useMemo(() => {
    const teile = welt.teile.filter((p) => !istErsetzt(p));
    return [teile.filter(istFerne), teile.filter((p) => !istFerne(p))];
  }, [welt]);

  useEffect(() => manager.attach(gl.domElement), [manager, gl]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = state.current;
    const { input } = manager.sample(dt);
    s.yaw += input.lookDelta[0];
    s.pitch = clampElevation(s.pitch - input.lookDelta[1]);
    // Bewegung relativ zur Kamera: vorwärts läuft von ihr weg.
    const mx = input.move[0];
    const mz = -input.move[1];
    const len = Math.hypot(mx, mz);
    if (len > 0.05) {
      const sp = (input.sprintHeld ? 10 : 5.5) * dt;
      const wx = (mx * Math.cos(s.yaw) + mz * Math.sin(s.yaw)) / Math.max(1, len);
      const wz = (-mx * Math.sin(s.yaw) + mz * Math.cos(s.yaw)) / Math.max(1, len);
      const [nx, nz] = welt.gehe(s.pos[0], s.pos[2], wx * sp, wz * sp, 0.4);
      s.pos[0] = nx;
      s.pos[2] = nz;
      if (figur.current) figur.current.rotation.y = Math.atan2(wx, wz);
    }
    s.pos[1] = standHoehe(welt.relief, s.pos[0], s.pos[2]);
    abstand.current += ((zoomRef.current ?? ORBIT_DEFAULT) - abstand.current) * (1 - Math.exp(-dt * 14));
    if (Math.abs((zoomRef.current ?? ORBIT_DEFAULT) - abstand.current) < 0.05) abstand.current = zoomRef.current ?? ORBIT_DEFAULT;
    const kamera = orbitCamera({
      feet: s.pos,
      yaw: s.yaw,
      elevation: s.pitch,
      distance: abstand.current,
      blocked: (x, z, y) => welt.kollision.blockedAt(x, z, 0.2, y),
      ground: (x, z) => welt.relief.y(x, z),
    });
    camera.position.set(...kamera.position);
    camera.lookAt(...kamera.target);
    if (figur.current) {
      figur.current.position.set(s.pos[0], s.pos[1], s.pos[2]);
      figur.current.visible = !kamera.hideFigure;
    }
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
      {welt.auftraege && <Auftraege auftraege={welt.auftraege} boden={(x, z) => welt.relief.y(x, z)} fokus={atmoFokus} />}
      <Wesen wesen={welt.wesen ?? KEINE_WESEN} zierde={zierWesen} umgebung={umgebung} boden={(x, z) => welt.relief.y(x, z)} fokus={atmoFokus} />
      <Atmosphaere stimmung={welt.stimmung} wirkungen={welt.wirkungen} zierde={zierWirkungen} landschaften={landschaften} fokus={atmoFokus} nebel={[weite * 0.55, weite * 1.3]} />
      <FlussWasser schlicht={sparsam} />
      <Gelaende relief={welt.relief} focusRef={state} weite={weite} />
      <Suspense fallback={null}>
        <StadtBauten welt={welt} state={state} />
      </Suspense>
      <Suspense fallback={null}>
        <KenneyMerged placements={ferne} cellSize={160} focusRef={state} maxDistance={weite} onReady={(i) => onStats({ cells: i.cells, triangles: i.triangles, teile })} />
        <KenneyMerged placements={nah} cellSize={64} focusRef={state} maxDistance={Math.min(weite, 380)} />
        <KenneyMerged placements={biome.gross} cellSize={64} focusRef={state} maxDistance={Math.min(weite, 380)} />
        <KenneyMerged placements={aueTeile} cellSize={64} focusRef={state} maxDistance={Math.min(weite, 180)} />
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
  const welt = useMemo(() => bearbeiteteWelt(editorStadt(window.location.hash), ladeBau()), []);
  const [stats, setStats] = useState<Stats>({ cells: 0, triangles: 0, teile: welt.teile.length, calls: 0, drawn: 0 });
  const update = useRef((s: Partial<Stats>) => setStats((o) => ({ ...o, ...s })));
  const technik = useMemo(() => hashParams().technik === '1', []);
  const stageRef = useRef<HTMLDivElement>(null);
  useVollbildMaus(stageRef);
  useWorldIntentGuard(true);
  const zoomRef = useRef(ORBIT_DEFAULT);
  const manager = useMemo(
    () =>
      new WorldInputManager({
        hechtKeys: ['KeyX'],
        onZoom: (steps) => {
          zoomRef.current = zoomOrbit(zoomRef.current, steps);
        },
      }),
    [],
  );
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Im Vollbild gehört ein kurzes Esc der Seite: dann gibt es hier die Maus frei, damit „Zurück“ anklickbar ist.
      if (e.code === 'Escape' && document.pointerLockElement) document.exitPointerLock();
      if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.metaKey) zoomRef.current = cycleOrbit(zoomRef.current);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <ConsoleFrame tab={null}>
      <div ref={stageRef} style={{ position: 'fixed', inset: 0, zIndex: 40, background: '#bfe3f2', userSelect: 'none' }}>
        <Canvas camera={{ fov: 55, near: 0.2, far: 4000 }} dpr={[1, 1.5]} gl={{ antialias: true }} style={{ touchAction: 'none' }}>
          <GrafikRegler />
          <Leuchten />
          <Spiel welt={welt} manager={manager} zoomRef={zoomRef} teile={welt.teile.length} onStats={update.current} />
        </Canvas>
        <WorldTouchControls manager={manager} showLookStick={false} swipeLook actions={[{ id: 'sprint', label: 'Rennen' }]} />
        <div style={{ position: 'absolute', left: 10, top: 10, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', right: 10, pointerEvents: 'none', zIndex: 10 }}>
          <button type="button" onClick={() => navigate(paths.mutschelbachBau)} style={{ pointerEvents: 'auto', minHeight: 44, padding: '0 14px', borderRadius: 10, border: 0, background: 'rgba(30,22,14,.85)', color: '#fff4d8', font: '600 14px system-ui', cursor: 'pointer' }}>
            ← Zurück zum Editor
          </button>
          <span style={{ padding: '6px 10px', background: 'rgba(0,0,0,.55)', color: '#fff', font: '13px/1.4 system-ui', borderRadius: 8 }}>
            {touch ? 'Ziehen dreht die Ansicht, links der Stick läuft.' : 'Klicken, dann mit der Maus umschauen. WASD oder Pfeile laufen, Umschalt rennt, Num läuft von selbst, Mausrad zoomt, Esc gibt die Maus frei.'}
          </span>
          {technik && (
            <span data-testid="mutschelbach-stats" style={{ padding: '6px 10px', background: 'rgba(0,0,0,.55)', color: '#fff', font: '13px/1.4 system-ui', borderRadius: 8 }}>
              {stats.teile} Teile · {stats.cells} Zellen · {Math.round(stats.drawn / 1000)}k Dreiecke (von {Math.round(stats.triangles / 1000)}k) · {stats.calls} Aufrufe
            </span>
          )}
        </div>
      </div>
    </ConsoleFrame>
  );
}
