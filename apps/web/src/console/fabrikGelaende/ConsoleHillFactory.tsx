/*
 * Fabrik im Gelände (#2577, Etappe D4, erster Teil), unverlinkt unter `#/fabrik-gelaende`: der Rechenkern auf einem echten Kalkhang
 * der Mutschelbacher Landschaft. Weiter unten liegt ein zweiter, kleiner Bauplatz; Linien bringen Waren zwischen den Lagern hin
 * und her. Eine eigene Bühne, noch nicht die offene Welt; der Stand bleibt auf dem Gerät (`useFactorySave.ts`). Prüf-Parameter:
 * `fabrik=gross` (volle Fabrik, liest und schreibt nie), `technik=1` (Bildrate, Grafikstufe, Bildpunkte, Zeichenaufrufe, Dreiecke,
 * Rechenzeit), `leicht=0|1` (leichte Darstellung, `light.ts`), `takt=frei` (ohne die 30er-Grenze sparsamer Geräte).
 */
import { KnsEmpty, KnsPage } from '@brett-und-blatt/ui';
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { GrafikRegler, useGrafik, useGrafikDpr } from '@brett-und-blatt/welt3d/grafik';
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
import { SKY_LIGHT, SUN_LIGHT, useLightGraphics } from './light';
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

function Factory({ welt, runner, restart, note, technical }: { welt: Welt; runner: Loaded['runner']; restart?: Loaded['restart']; note: string; technical: boolean }) {
  const light = useLightGraphics();
  const fullDpr = useGrafikDpr();
  const dpr = light ? Math.min(1, fullDpr) : fullDpr;
  // Die Kantenglättung steht mit dem Bild fest und ändert sich erst beim nächsten Laden.
  const [antialias] = useState(() => !light);
  const { stufe, takt } = useGrafik();
  const griff = useRef<HillGrip | null>(null);
  const [second, setSecond] = useState<(Second & { counts: AreaScene['counts'] }) | null>(null);
  const { stage, signs, tools } = useHillBuild(runner, note, griff, undefined, restart);
  const sites = runner.works.hills.map((h) => h.site);
  return (
    <>
      <Canvas camera={{ fov: 45, near: 0.5, far: 900 }} dpr={dpr} gl={{ antialias, powerPreference: 'high-performance' }}>
        <GrafikRegler />
        <Leuchten />
        <color attach="background" args={[SKY]} />
        <fog attach="fog" args={[SKY, VIEW * 0.55, VIEW * 1.05]} />
        <hemisphereLight args={[SKY_LIGHT.sky, SKY_LIGHT.ground, SKY_LIGHT.intensity]} />
        <directionalLight position={SUN_LIGHT.position} intensity={SUN_LIGHT.intensity} color={SUN_LIGHT.color} />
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
            `Bilder/s      ${num(second.fps, 1)}${takt ? ` (höchstens ${takt})` : ''}`,
            `Grafik        Stufe ${stufe + 1}${light ? ', leicht' : ''}`, `Bildpunkte    ${num(dpr, 2)}× von ${num(window.devicePixelRatio || 1, 2)}×${antialias ? ', geglättet' : ''}`, `längstes Bild ${num(second.longest)} ms`, `Rechnen/Bild  ${num(second.compute, 2)} ms`, `  höchstens   ${num(second.computePeak, 1)} ms`,
            `Aufrufe       ${second.drawCalls}`, `Dreiecke      ${num(second.triangles)}`, `Häuser        ${sites.reduce((n, s) => n + s.buildings.size, 0)}`, `Bahnfelder    ${sites.reduce((n, s) => n + s.belts, 0)}`, `Waren im Bild ${second.counts.goods}`,
          ].join('\n') : 'misst …'}
        </pre>
      )}
      {tools}
    </>
  );
}
