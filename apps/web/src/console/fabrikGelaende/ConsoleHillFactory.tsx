/*
 * Fabrik im Gelände (#2577, Etappe D4, erster Teil), unverlinkt unter `#/fabrik-gelaende`: der Rechenkern auf einem echten Kalkhang
 * der Mutschelbacher Landschaft. Weiter unten liegt ein zweiter, kleiner Bauplatz; Linien bringen Waren zwischen den Lagern hin
 * und her. Eine eigene Bühne, noch nicht die offene Welt; der Stand bleibt auf dem Gerät (`useFactorySave.ts`). Prüf-Parameter:
 * `fabrik=gross` (volle Fabrik, liest und schreibt nie), `technik=1` (Bildrate, Zeichenaufrufe, Dreiecke, Rechenzeit).
 */
import { KnsEmpty, KnsPage } from '@brett-und-blatt/ui';
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { GrafikRegler, useGrafikDpr } from '@brett-und-blatt/welt3d/grafik';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';
import type { Welt } from '@brett-und-blatt/world-mutschelbach';
import { Canvas } from '@react-three/fiber';
import { Suspense, useMemo, useRef, useState } from 'react';
import { navigate, paths } from '../../lib/router';
import { num, type Second } from '../abbauProbe/measure';
import { ConsoleFrame } from '../ConsoleFrame';
import '../echazwerk/echazwerk.css';
import { PROMPTS, useHillBuild } from './HillBuild';
import { HillStage, type HillGrip } from './HillStage';
import './hillFactory.css';
import { useFactorySave, type Loaded } from './useFactorySave';
import { VIEW, type AreaScene } from './scene';

const SKY = '#cfe6ee';

export function ConsoleHillFactory() {
  const [full, technical] = useMemo(() => {
    const p = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
    return [p.get('fabrik') === 'gross', p.get('technik') === '1'];
  }, []);
  const [webgl] = useState(() => canUseWebGL());
  const { loaded, note } = useFactorySave(webgl, full);
  if (!webgl) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Fabrik im Gelände">
          <KnsEmpty title="Keine 3D-Grafik" text="Dieser Browser kann den Hang nicht zeichnen." />
        </KnsPage>
      </ConsoleFrame>
    );
  }
  return (
    <ConsoleFrame tab={null} prompts={PROMPTS}>
      <div className="ezw" data-hill={loaded ? 'laeuft' : 'laedt'}>
        {loaded ? <Factory key={loaded.generation} {...loaded} note={note} technical={technical} /> : (
          <div className="ezw-oben">
            <button type="button" className="ezw-knopf" onClick={() => navigate(paths.menu)}>← Menü</button>
            <span className="ezw-schild" role="status">Der Hang wird geladen …</span>
          </div>
        )}
      </div>
    </ConsoleFrame>
  );
}

function Factory({ welt, runner, note, technical }: { welt: Welt; runner: Loaded['runner']; note: string; technical: boolean }) {
  const dpr = useGrafikDpr();
  const griff = useRef<HillGrip | null>(null);
  const [second, setSecond] = useState<(Second & { counts: AreaScene['counts'] }) | null>(null);
  const { stage, signs, tools } = useHillBuild(runner, note, griff);
  const sites = runner.works.hills.map((h) => h.site);
  return (
    <>
      <Canvas camera={{ fov: 45, near: 0.5, far: 900 }} dpr={dpr} gl={{ antialias: true, powerPreference: 'high-performance' }}>
        <GrafikRegler />
        <Leuchten />
        <color attach="background" args={[SKY]} />
        <fog attach="fog" args={[SKY, VIEW * 0.55, VIEW * 1.05]} />
        <hemisphereLight args={['#ffffff', '#7d8a5c', 1.35]} />
        <directionalLight position={[-70, 46, 38]} intensity={2.9} color="#fff1d6" />
        <Suspense fallback={null}>
          <HillStage {...stage} welt={welt} onMeasure={technical ? setSecond : undefined} />
        </Suspense>
      </Canvas>
      <div className="ezw-oben">
        <button type="button" className="ezw-knopf" onClick={() => navigate(paths.menu)}>← Menü</button>
        {signs}
      </div>
      {technical && (
        <pre className="hfa-technik" data-testid="hill-technik" data-gut={!second || second.fps >= 29.5 ? 'ja' : 'nein'} data-werte={second ? JSON.stringify({ ...second, houses: sites.reduce((n, s) => n + s.buildings.size, 0), belts: sites.reduce((n, s) => n + s.belts, 0) }) : undefined}>
          {second ? [
            `Bilder/s      ${num(second.fps, 1)}`, `längstes Bild ${num(second.longest)} ms`, `Rechnen/Bild  ${num(second.compute, 2)} ms`, `  höchstens   ${num(second.computePeak, 1)} ms`,
            `Aufrufe       ${second.drawCalls}`, `Dreiecke      ${num(second.triangles)}`, `Häuser        ${sites.reduce((n, s) => n + s.buildings.size, 0)}`, `Bahnfelder    ${sites.reduce((n, s) => n + s.belts, 0)}`, `Waren im Bild ${second.counts.goods}`,
          ].join('\n') : 'misst …'}
        </pre>
      )}
      {tools}
    </>
  );
}
