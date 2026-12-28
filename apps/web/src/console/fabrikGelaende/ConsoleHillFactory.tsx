/*
 * Fabrik im Gelände (#2577, Etappe D4, erster Teil), unverlinkt unter `#/fabrik-gelaende`: der Rechenkern auf einem echten Kalkhang
 * der Mutschelbacher Landschaft. Weiter unten liegt ein zweiter, kleiner Bauplatz; Linien bringen Waren zwischen den Lagern hin
 * und her. Eine eigene Bühne, noch nicht die offene Welt, und nichts wird gespeichert. Prüf-Parameter:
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
import { useSteuerung, useTasten } from '../echazwerk/steuerung';
import '../echazwerk/echazwerk.css';
import { HillStage, type HillGrip } from './HillStage';
import './hillFactory.css';
import { LineEditor, LinesDialog, NO_PAIR, SortRow, StoreCard, newDraft } from './Transport';
import { COMMON_WARES, exampleWorks, fullWorks, type Draft, type StoreRef } from './works';
import { Runner } from './runner';
import { VIEW, type AreaScene } from './scene';

const SKY = '#cfe6ee';
type Tool = 'schauen' | 'haus' | 'bahn' | 'ebnen' | 'abreissen';
type Dialog = { art: 'linien' } | { art: 'linie'; draft: Draft; old?: { area: number; id: number } };
const TOOLS: readonly { id: Tool; label: string; icon: string }[] = [
  { id: 'schauen', label: 'Ansehen', icon: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z' },
  { id: 'haus', label: 'Haus', icon: 'M3 11 12 4l9 7M6 10v10h12V10M10 20v-6h4v6' },
  { id: 'bahn', label: 'Bahn', icon: 'M3 17 15 8M9 20 21 11M15 8h5v5' },
  { id: 'ebnen', label: 'Ebnen', icon: 'M3 19h18M3 14c4-7 7 3 11-3 2-3 4-3 7-2M12 3v5M10 6l2 2 2-2' },
  { id: 'abreissen', label: 'Weg', icon: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13' },
];
/** Was es hier zu bauen gibt: nur Häuser, die schon eine Gestalt haben. */
const HOUSES = (['quarry', 'stonemason', 'crusher', 'stack-yard', 'warehouse', 'store', 'target', 'woodlot', 'sawmill', 'field', 'well', 'mill', 'kneading-room', 'oven'] as const).map((key) => BUILDING[key]);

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
  return { welt, runner: new Runner(full ? fullWorks(ground) : exampleWorks(ground)) };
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
  const { works } = runner;
  const dpr = useGrafikDpr();
  const [tool, setTool] = useState<Tool>('schauen');
  const [house, setHouse] = useState<number>(HOUSES[0]!);
  /** Ware, die neu gebaute Lager annehmen, -1 = alles. */
  const [sorted, setSorted] = useState(-1);
  const [active, setActive] = useState(0);
  const [selected, setSelected] = useState<StoreRef | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [second, setSecond] = useState<(Second & { counts: AreaScene['counts'] }) | null>(null);
  const bauers = useMemo(() => runner.works.hills.map((_, area) => new Bauer((zug) => {
    if (runner.build(area, zug)) {
      if (zug.art === 'bahn') sound.play('aufbau-band');
      else if (zug.art === 'haus') sound.play(zug.type === BUILDING.quarry ? 'aufbau-steinbruch' : 'block-setzen');
    }
  })), [runner]);
  const bauer = bauers[active]!;
  const hill = works.hills[active]!;
  useSyncExternalStore(bauers[0]!.abonniere, () => bauers[0]!.stand);
  useSyncExternalStore(bauers[1]!.abonniere, () => bauers[1]!.stand);
  useSyncExternalStore(runner.subscribe, () => runner.version);

  // Häuser prüft die Hand wie auf ebenem Grund, denn beim Setzen wird geebnet; Bahnen folgen dem Hang.
  const [hang, tal] = [works.hills[0]!, works.hills[1]!];
  useEffect(() => bauers[0]!.setzePlot(hang.plot(tool === 'haus')), [bauers, hang, tool, hang.bau, hang.groundVersion]);
  useEffect(() => bauers[1]!.setzePlot(tal.plot(tool === 'haus')), [bauers, tal, tool, tal.bau, tal.groundVersion]);
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    if (runner.message) bauers[activeRef.current]!.melde(runner.message.text);
  }, [bauers, runner.message]);

  const griff = useRef<HillGrip | null>(null);
  const { inputSource } = useInputSource();

  const handFor = useCallback((next: Tool, type: number, ware: number): Werkzeug => (
    next === 'haus' ? { art: 'haus', type, ware: BUILDINGS[type]!.kind === 'store' ? ware : -1 } : next === 'ebnen' ? { art: 'schauen' } : { art: next }
  ), []);
  const choose = useCallback((next: Tool, type = house, ware = sorted) => {
    // Nach der Wahl geht es auf dem Feld weiter; wer mit Tasten oder Controller „Haus“ wählt, kommt erst in die Häuserliste.
    (document.activeElement as HTMLElement | null)?.blur();
    if (next === 'haus' && tool !== 'haus' && inputSource !== 'pointer') setTimeout(() => document.querySelector<HTMLElement>('.hfa-liste [aria-pressed="true"]')?.focus());
    setTool(next);
    setSelected(null);
    if (next === 'haus') {
      setHouse(type);
      setSorted(ware);
    }
    for (const b of bauers) b.nimm(handFor(next, type, ware));
  }, [bauers, house, sorted, tool, inputSource, handFor]);
  /** Zum anderen Bauplatz wechseln; Angefangenes bleibt nicht liegen. */
  const enter = useCallback((area: number) => {
    const before = bauers[activeRef.current]!;
    before.verwirf();
    before.setzeZeiger(null);
    activeRef.current = area;
    setActive(area);
  }, [bauers]);
  const travel = (area: number): void => {
    (document.activeElement as HTMLElement | null)?.blur();
    enter(area);
    setSelected(null);
    griff.current?.gehe(area);
  };
  const level = useCallback((area: number, cell: number) => {
    const done = runner.level(area, cell);
    if (done) sound.play('aufbau-graben');
    return done;
  }, [runner]);
  /** Ein Lager antippen wählt es, alles andere sagt, was dort ist. */
  const inspect = useCallback((area: number, cell: number): boolean => {
    const at = runner.works.hills[area]!;
    const b = at.site.buildings.get(at.site.owner[cell]!);
    const hand = bauers[area]!;
    if (b?.type.kind === 'store') {
      hand.melde(null);
      setSelected({ area, id: b.id });
      return true;
    }
    setSelected(null);
    const found = at.explain(cell);
    hand.melde(found);
    return found !== null;
  }, [runner, bauers]);

  /** A bzw. Enter auf dem Feld; `false`, wenn nichts daraus wurde. */
  const use = (cell: number): boolean => {
    if (tool === 'ebnen') return level(active, cell);
    if (tool === 'schauen') {
      const done = inspect(active, cell);
      // Mit Tasten oder Controller geht es auf der Karte des Lagers weiter.
      if (done && hill.site.buildings.get(hill.site.owner[cell]!)?.type.kind === 'store') setTimeout(() => document.querySelector<HTMLElement>('.hfa-karte [data-bauen]')?.focus());
      return done;
    }
    // Was nur das Gelände verbietet (Steinbruch ohne Kalk, zu steil), weiß die Hand nicht.
    const reason = tool === 'haus' ? hill.foresee(house, cell, sorted) : null;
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
  const newLine = (from?: StoreRef): void => {
    const draft = newDraft(works, from);
    if (draft) setDialog({ art: 'linie', draft });
    else bauer.melde(NO_PAIR);
  };
  const act = useCallback((action: Handlung) => {
    switch (action.art) {
      case 'abbrechen':
        if (selected) setSelected(null);
        else if (!bauer.verwirf()) choose('schauen');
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
        else if (action.nummer === TOOLS.length) setDialog({ art: 'linien' });
        return;
      }
    }
  }, [bauer, runner, choose, selected]);
  useTasten(act);
  useSteuerung(bauer, act, griff, { breite: hill.area.side, tippe: use, schaut: () => tool === 'schauen' });

  const stuck = runner.pulses.reduce((sum, p) => sum + (p?.straenge.reduce((n, v) => n + (v & 128 ? 1 : 0), 0) ?? 0), 0);
  const place = tool === 'haus' && bauer.zeiger !== null ? hill.foresee(house, bauer.zeiger, sorted) : null;
  const lines = works.lines().length;
  const other = works.hills[1 - active]!.area;
  const sites = works.hills.map((h) => h.site);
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
          <HillStage
            runner={runner} welt={welt} bauers={bauers} active={active} onArea={enter} levelling={tool === 'ebnen'} onLevel={level} onTap={inspect}
            selected={selected} griff={griff} marker={inputSource !== 'pointer'} onMeasure={technical ? setSecond : undefined}
          />
        </Suspense>
      </Canvas>
      <div className="ezw-oben">
        <button type="button" className="ezw-knopf" onClick={() => navigate(paths.menu)}>← Menü</button>
        <span className="ezw-schild" role="status">{text ?? 'Fabrik im Gelände, eine Probe: Beim Neuladen beginnt sie von vorn.'}</span>
        <span className="ezw-schild hfa-stand" data-testid="hill-stand">
          {hill.area.name} · {stuck > 0 ? `Stau auf ${stuck} ${stuck === 1 ? 'Bahn' : 'Bahnen'}` : 'Alles fließt'} · Kalkstein im Berg: {num(hang.stock)}
        </span>
      </div>
      {technical && (
        <pre className="hfa-technik" data-testid="hill-technik" data-gut={!second || second.fps >= 29.5 ? 'ja' : 'nein'} data-werte={second ? JSON.stringify({ ...second, houses: sites.reduce((n, s) => n + s.buildings.size, 0), belts: sites.reduce((n, s) => n + s.belts, 0) }) : undefined}>
          {second ? [
            `Bilder/s      ${num(second.fps, 1)}`, `längstes Bild ${num(second.longest)} ms`, `Rechnen/Bild  ${num(second.compute, 2)} ms`, `  höchstens   ${num(second.computePeak, 1)} ms`,
            `Aufrufe       ${second.drawCalls}`, `Dreiecke      ${num(second.triangles)}`, `Häuser        ${sites.reduce((n, s) => n + s.buildings.size, 0)}`, `Bahnfelder    ${sites.reduce((n, s) => n + s.belts, 0)}`, `Waren im Bild ${second.counts.goods}`,
          ].join('\n') : 'misst …'}
        </pre>
      )}
      <div className="ezw-unten">
        {selected && (
          <StoreCard works={works} store={selected} onClose={() => setSelected(null)} onLine={() => newLine(selected)} onSort={(ware) => runner.sort(selected, ware)} />
        )}
        {tool === 'haus' && BUILDINGS[house]!.kind === 'store' && (
          <div className="hfa-sorte"><SortRow wares={COMMON_WARES} value={sorted} onChange={(ware) => choose('haus', house, ware)} /></div>
        )}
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
          <button type="button" className="ezw-knopf ezw-werkzeug" onClick={() => setDialog({ art: 'linien' })}>
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM19 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM7 17h6a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h6" /></svg>
            Linien{lines > 0 ? ` (${lines})` : ''}
          </button>
          <button type="button" className="ezw-knopf ezw-werkzeug" onClick={() => travel(1 - active)}>
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d={active === 0 ? 'M12 4v15M6 13l6 6 6-6' : 'M12 20V5M6 11l6-6 6 6'} /></svg>
            {other.name}
          </button>
          <button type="button" className="ezw-knopf ezw-werkzeug" disabled={!works.canUndo} onClick={undo}>
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10" /></svg>
            Zurück
          </button>
        </div>
      </div>
      {dialog?.art === 'linien' && (
        <LinesDialog
          works={works} onClose={() => setDialog(null)} onNew={() => newLine()}
          onEdit={(line) => setDialog({ art: 'linie', draft: line.draft, old: { area: line.area, id: line.id } })}
          onRemove={(line) => runner.removeLine(line)}
        />
      )}
      {dialog?.art === 'linie' && (
        <LineEditor
          works={works} start={dialog.draft} old={dialog.old} onClose={() => setDialog({ art: 'linien' })}
          onSave={(draft) => {
            if (runner.saveLine(draft, dialog.old)) sound.play('block-setzen');
            setDialog({ art: 'linien' });
          }}
        />
      )}
    </>
  );
}
