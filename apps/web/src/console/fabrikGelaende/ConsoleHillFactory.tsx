/*
 * Fabrik im Gelände (#2577, Etappe D4, erster Teil), unverlinkt unter `#/fabrik-gelaende`: der Rechenkern auf einem echten Kalkhang
 * der Mutschelbacher Landschaft. Eine eigene Bühne, noch nicht die offene Welt, und nichts wird gespeichert. Prüf-Parameter:
 * `fabrik=gross` (volle Fabrik), `technik=1` (Bildrate, Zeichenaufrufe, Dreiecke, Rechenzeit).
 */
import { BUILDING, BUILDINGS } from '@brett-und-blatt/fabrik';
import { KnsEmpty, KnsPage, useInputSource, type PromptItem } from '@brett-und-blatt/ui';
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { GrafikRegler, useGrafikDpr } from '@brett-und-blatt/welt3d/grafik';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';
import { digPlace, holeSpielWelt, type Welt } from '@brett-und-blatt/world-mutschelbach';
import { Canvas } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { navigate, paths } from '../../lib/router';
import { sound } from '../../lib/sound';
import { num, type Second } from '../abbauProbe/measure';
import { ConsoleFrame } from '../ConsoleFrame';
import { Bauer, type Werkzeug } from '../echazwerk/bauer';
import type { Handlung } from '../echazwerk/bedienung';
import { useSteuerung, useTasten, type KameraGriff } from '../echazwerk/steuerung';
import '../echazwerk/echazwerk.css';
import { HillStage } from './HillStage';
import './hillFactory.css';
import { SIDE, exampleHill, fullHill } from './hill';
import { Runner } from './runner';
import { VIEW, type HillScene } from './scene';

const SKY = '#cfe6ee';
type Tool = 'schauen' | 'haus' | 'bahn' | 'ebnen' | 'abreissen';
const TOOLS: readonly { id: Tool; label: string; icon: string }[] = [
  { id: 'schauen', label: 'Ansehen', icon: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z' },
  { id: 'haus', label: 'Haus', icon: 'M3 11 12 4l9 7M6 10v10h12V10M10 20v-6h4v6' },
  { id: 'bahn', label: 'Bahn', icon: 'M3 17 15 8M9 20 21 11M15 8h5v5' },
  { id: 'ebnen', label: 'Ebnen', icon: 'M3 19h18M3 14c4-7 7 3 11-3 2-3 4-3 7-2M12 3v5M10 6l2 2 2-2' },
  { id: 'abreissen', label: 'Weg', icon: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13' },
];
/** Was es hier zu bauen gibt: nur Häuser, die schon eine Gestalt haben. */
const HOUSES = (['quarry', 'stonemason', 'crusher', 'store', 'target', 'woodlot', 'sawmill', 'field', 'well', 'mill', 'kneading-room', 'oven'] as const).map((key) => BUILDING[key]);

/** Tastenleiste, solange ein Controller benutzt wird. Belegung wie im Echazwerk, ohne Drehen. */
const PROMPTS: readonly PromptItem[] = [
  { key: 'A', label: 'Benutzen' },
  { key: 'B', label: 'Werkzeuge' },
  { key: 'X', label: 'Abreißen' },
  { key: 'LB/RB', label: 'Zurück/Vor' },
  { key: 'LT/RT', label: 'Zoom' },
];
const LEVEL_HINT = { pointer: 'Tippe auf den Hang: Dort entsteht ein ebener Platz.', gamepad: 'A ebnet hier einen Platz.', keyboard: 'Enter ebnet hier einen Platz.' } as const;

interface Loaded { welt: Welt; runner: Runner }

function load(full: boolean): Loaded {
  const welt = holeSpielWelt();
  const ground = digPlace(welt);
  return { welt, runner: new Runner(full ? fullHill(ground) : exampleHill(ground)) };
}

export function ConsoleHillFactory() {
  const [full, technical] = useMemo(() => {
    const p = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
    return [p.get('fabrik') === 'gross', p.get('technik') === '1'];
  }, []);
  const [webgl] = useState(() => canUseWebGL());
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Erst nach dem ersten Bild, sonst bliebe die Seite leer, solange die Landschaft entsteht.
  useEffect(() => {
    if (!webgl) return;
    const timer = window.setTimeout(() => setLoaded(load(full)), 30);
    return () => window.clearTimeout(timer);
  }, [full, webgl]);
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
        {loaded ? <Factory {...loaded} technical={technical} /> : (
          <div className="ezw-oben">
            <button type="button" className="ezw-knopf" onClick={() => navigate(paths.menu)}>← Menü</button>
            <span className="ezw-schild" role="status">Der Hang wird geladen …</span>
          </div>
        )}
      </div>
    </ConsoleFrame>
  );
}

function Factory({ welt, runner, technical }: Loaded & { technical: boolean }) {
  const { hill } = runner;
  const dpr = useGrafikDpr();
  const [tool, setTool] = useState<Tool>('schauen');
  const [house, setHouse] = useState<number>(HOUSES[0]!);
  const [second, setSecond] = useState<(Second & { counts: HillScene['counts'] }) | null>(null);
  const bauer = useMemo(() => new Bauer((zug) => {
    if (runner.build(zug)) {
      if (zug.art === 'bahn') sound.play('aufbau-band');
      else if (zug.art === 'haus') sound.play(zug.type === BUILDING.quarry ? 'aufbau-steinbruch' : 'block-setzen');
    }
  }), [runner]);
  useSyncExternalStore(bauer.abonniere, () => bauer.stand);
  useSyncExternalStore(runner.subscribe, () => runner.version);

  // Häuser prüft die Hand wie auf ebenem Grund, denn beim Setzen wird geebnet; Bahnen folgen dem Hang.
  const { bau, groundVersion } = hill;
  useEffect(() => bauer.setzePlot(hill.plot(tool === 'haus')), [bauer, hill, tool, bau, groundVersion]);
  useEffect(() => {
    if (runner.message) bauer.melde(runner.message.text);
  }, [bauer, runner.message]);

  const griff = useRef<KameraGriff | null>(null);
  const { inputSource } = useInputSource();

  const choose = useCallback((next: Tool, type = house) => {
    // Nach der Wahl geht es auf dem Feld weiter; wer mit Tasten oder Controller „Haus“ wählt, kommt erst in die Häuserliste.
    (document.activeElement as HTMLElement | null)?.blur();
    if (next === 'haus' && tool !== 'haus' && inputSource !== 'pointer') setTimeout(() => document.querySelector<HTMLElement>('.hfa-liste [aria-pressed="true"]')?.focus());
    setTool(next);
    if (next === 'haus') setHouse(type);
    const hand: Werkzeug = next === 'haus' ? { art: 'haus', type, ware: -1 } : next === 'ebnen' ? { art: 'schauen' } : { art: next };
    bauer.nimm(hand);
  }, [bauer, house, tool, inputSource]);
  const level = useCallback((cell: number) => {
    const done = runner.level(cell);
    if (done) sound.play('aufbau-graben');
    return done;
  }, [runner]);

  /** A bzw. Enter auf dem Feld; `false`, wenn nichts daraus wurde. */
  const use = (cell: number): boolean => {
    if (tool === 'ebnen') return level(cell);
    if (tool === 'schauen') {
      const found = hill.explain(cell);
      bauer.melde(found);
      return found !== null;
    }
    // Was nur das Gelände verbietet (Steinbruch ohne Kalk, zu steil), weiß die Hand nicht.
    const reason = tool === 'haus' ? hill.foresee(house, cell) : null;
    if (typeof reason === 'string') {
      bauer.melde(reason);
      return false;
    }
    return bauer.tippe(cell);
  };

  const undo = (): void => {
    bauer.verwirf();
    runner.undo();
  };
  const act = useCallback((action: Handlung) => {
    switch (action.art) {
      case 'abbrechen':
        if (!bauer.verwirf()) choose('schauen');
        return;
      case 'abreissen': {
        const at = bauer.zeiger;
        if (at === null) return;
        const before = bauer.werkzeug;
        bauer.nimm({ art: 'abreissen' });
        const reason = bauer.tippe(at) ? null : bauer.text;
        bauer.nimm(before);
        if (reason) bauer.melde(reason);
        return;
      }
      case 'zurueck':
        bauer.verwirf();
        runner.undo();
        return;
      case 'vor':
        bauer.verwirf();
        runner.redo();
        return;
      case 'zoom':
        griff.current?.zoome(action.faktor);
        return;
      case 'werkzeug': {
        const next = TOOLS[action.nummer];
        if (next) choose(next.id);
        return;
      }
    }
  }, [bauer, runner, choose]);
  useTasten(act);
  useSteuerung(bauer, act, griff, { breite: SIDE, tippe: use, schaut: () => tool === 'schauen' });

  const stuck = runner.pulse?.straenge.reduce((n, v) => n + (v & 128 ? 1 : 0), 0) ?? 0;
  const place = tool === 'haus' && bauer.zeiger !== null ? hill.foresee(house, bauer.zeiger) : null;
  const text = (typeof place === 'string' ? place : null) ?? bauer.text ?? (tool === 'ebnen' ? LEVEL_HINT[inputSource] : null);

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
          <HillStage runner={runner} welt={welt} bauer={bauer} levelling={tool === 'ebnen'} onLevel={level} griff={griff} marker={inputSource !== 'pointer'} onMeasure={technical ? setSecond : undefined} />
        </Suspense>
      </Canvas>
      <div className="ezw-oben">
        <button type="button" className="ezw-knopf" onClick={() => navigate(paths.menu)}>← Menü</button>
        <span className="ezw-schild" role="status">{text ?? 'Fabrik im Gelände, eine Probe: Beim Neuladen beginnt sie von vorn.'}</span>
        <span className="ezw-schild hfa-stand" data-testid="hill-stand">
          {stuck > 0 ? `Stau auf ${stuck} ${stuck === 1 ? 'Bahn' : 'Bahnen'}` : 'Alles fließt'} · Kalkstein im Berg: {num(hill.stock)}
        </span>
      </div>
      {technical && (
        <pre className="hfa-technik" data-testid="hill-technik" data-gut={!second || second.fps >= 29.5 ? 'ja' : 'nein'} data-werte={second ? JSON.stringify({ ...second, houses: hill.site.buildings.size, belts: hill.site.belts }) : undefined}>
          {second ? [
            `Bilder/s      ${num(second.fps, 1)}`, `längstes Bild ${num(second.longest)} ms`, `Rechnen/Bild  ${num(second.compute, 2)} ms`, `  höchstens   ${num(second.computePeak, 1)} ms`,
            `Aufrufe       ${second.drawCalls}`, `Dreiecke      ${num(second.triangles)}`, `Häuser        ${hill.site.buildings.size}`, `Bahnfelder    ${hill.site.belts}`, `Waren im Bild ${second.counts.goods}`,
          ].join('\n') : 'misst …'}
        </pre>
      )}
      <div className="ezw-unten">
        {tool === 'haus' && (
          <div className="ezw-reihe hfa-liste" role="group" aria-label="Haus wählen">
            {HOUSES.map((type) => <button key={type} type="button" className="ezw-knopf" aria-pressed={type === house} onClick={() => choose('haus', type)}>{BUILDINGS[type]!.name}</button>)}
          </div>
        )}
        <div className="ezw-reihe ezw-reihe-umbruch" role="group" aria-label="Werkzeuge">
          {TOOLS.map(({ id, label, icon }) => (
            <button key={id} type="button" className="ezw-knopf ezw-werkzeug" aria-pressed={tool === id} onClick={() => choose(id)}>
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
              {label}
            </button>
          ))}
          <button type="button" className="ezw-knopf ezw-werkzeug" disabled={!runner.pulse?.zurueck} onClick={undo}>
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10" /></svg>
            Zurück
          </button>
        </div>
      </div>
    </>
  );
}
