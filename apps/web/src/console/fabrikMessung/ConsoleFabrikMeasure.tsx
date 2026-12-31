import { largeFactory, smallFactory, wildFactory } from '@brett-und-blatt/fabrik/testing';
import type { Factory } from '@brett-und-blatt/fabrik';
import { KnsBanner, KnsButton, KnsChoiceRow, KnsPage, KnsSection, KnsToggleRow } from '@brett-und-blatt/ui';
import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { ConsoleFrame } from '../ConsoleFrame';
import {
  DEVICE_NAMES, TARGETS, computeRows, deviceClass, frameRows, measureCompute, reportText, shortAgent, warmUp,
  type ComputeStats, type DeviceClass, type FrameStats,
} from './measure';
import './fabrikMessung.css';

/*
 * Messseite `#/fabrik-messung` (Etappe K4, #2577): die drei Prüffabriken rechnen und zeichnen lassen und die Werte mit
 * den Zielen des Plans vergleichen. Unverlinkte Werkzeugseite, Texte deshalb nicht in i18n.ts.
 */

const Stage = lazy(() => import('./Stage'));
const ManyPlots = lazy(() => import('./ManyPlots'));

/** Spielzeit zum Anlaufen (füllt die Bahnen) und Spielzeit der Rechenmessung in Sekunden. */
const WARM_SECONDS = 180;
const COMPUTE_SECONDS = 60;

const FACTORIES: { name: string; create: () => { factory: Factory; edit?: () => void } }[] = [
  { name: 'klein', create: () => ({ factory: smallFactory() }) },
  { name: 'groß', create: () => ({ factory: largeFactory() }) },
  { name: 'wild', create: () => wildFactory(1) },
];

interface Result {
  title: string;
  compute?: ComputeStats;
  frames?: FrameStats;
}

interface Run {
  factory: Factory;
  edit?: (() => void) | undefined;
  landscape: boolean;
  key: string;
  done: (stats: FrameStats | null) => void;
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Ohne 3D (kein WebGL oder Nachladen gescheitert) zählen nur die Rechenwerte. */
class StageGuard extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onError();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

function readDevice() {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const kind = deviceClass(navigator.maxTouchPoints, coarse, Math.min(window.screen.width, window.screen.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const lines = [
    `Bildschirm: ${window.screen.width} × ${window.screen.height}, Fenster ${window.innerWidth} × ${window.innerHeight}, Pixelverhältnis ${window.devicePixelRatio} (gezeichnet mit ${dpr})`,
    `Kerne: ${navigator.hardwareConcurrency || 'unbekannt'}${memory ? `, Speicher etwa ${memory} GB` : ''}`,
    `Browser: ${shortAgent(navigator.userAgent)}`,
  ];
  return { kind, dpr, lines };
}

/** `?plaetze=48` misst statt der Prüffabriken so viele Bauplätze. */
export function ConsoleFabrikMeasure() {
  const [plots] = useState(() => Number(/[?&]plaetze=(\d+)/.exec(window.location.hash)?.[1] ?? 0));
  if (!plots) return <Factories />;
  return (
    <ConsoleFrame tab={null}>
      <Suspense fallback={null}>
        <ManyPlots count={Math.min(plots, 64)} />
      </Suspense>
    </ConsoleFrame>
  );
}

function Factories() {
  const [device] = useState(readDevice);
  const [target, setTarget] = useState<DeviceClass>(device.kind);
  const [withLandscape, setWithLandscape] = useState(true);
  const [busy, setBusy] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [run, setRun] = useState<Run | null>(null);
  const [note, setNote] = useState('');
  const [copyText, setCopyText] = useState('');
  /** Zählt Abbrüche, damit ein alter Lauf still endet. */
  const generation = useRef(0);
  useEffect(() => () => void generation.current++, []);

  const measureAll = async () => {
    const mine = ++generation.current;
    const stale = () => generation.current !== mine;
    setResults([]);
    setNote('');
    setCopyText('');
    try {
      for (const { name, create } of FACTORIES) {
        setBusy(`Fabrik „${name}“ wird gebaut und läuft an …`);
        await pause();
        if (stale()) return;
        const { factory, edit } = create();
        warmUp(factory, WARM_SECONDS);
        setBusy(`Fabrik „${name}“: Rechnen wird gemessen …`);
        await pause();
        if (stale()) return;
        const compute = measureCompute(factory, COMPUTE_SECONDS, edit);
        setResults((all) => [...all, { title: `Fabrik „${name}“: Rechnen`, compute }]);
        for (const landscape of withLandscape ? [false, true] : [false]) {
          const label = `Fabrik „${name}“ ${landscape ? 'mit' : 'ohne'} Landschaft`;
          setBusy(`${label}: Zeichnen wird gemessen …`);
          const frames = await new Promise<FrameStats | null>((resolve) => {
            setRun({ factory, edit, landscape, key: label, done: resolve });
          });
          if (stale()) return;
          setRun(null);
          if (!frames) {
            setNote('Die 3D-Ansicht lässt sich auf diesem Gerät nicht starten. Gemessen wurde nur das Rechnen.');
            continue;
          }
          setResults((all) => [...all, { title: label, frames }]);
          await pause();
        }
      }
    } catch (error) {
      console.error(error);
      setNote('Die Messung ist abgebrochen. Bitte die Seite neu laden und noch einmal versuchen.');
    }
    if (!stale()) setBusy('');
  };

  const cancel = () => {
    generation.current++;
    setRun(null);
    setBusy('');
  };

  const targets = TARGETS[target];
  const groups = results.map((r) => ({
    title: r.title,
    rows: r.compute ? computeRows(r.compute, targets) : frameRows(r.frames!, targets),
  }));

  const copy = async () => {
    const text = reportText(device.lines, target, groups);
    try {
      await navigator.clipboard.writeText(text);
      setNote('Ergebnis kopiert.');
      setCopyText('');
    } catch {
      setNote('Kopieren nicht möglich. Bitte den Text unten markieren.');
      setCopyText(text);
    }
  };

  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Fabrik-Messung" subtitle="Wie schnell rechnet und zeichnet dieses Gerät eine große Fabrik?">
        <p>Die Messung dauert etwa eine Minute. Lass dabei den Bildschirm an und wechsle nicht die App.</p>
        <KnsButton variant="primary" size="l" className="fbm-start" disabled={busy !== ''} onClick={() => void measureAll()}>
          Alles messen
        </KnsButton>
        <KnsSection title="Einstellungen">
          <KnsChoiceRow
            label="Ziele für"
            value={target}
            choices={(Object.keys(DEVICE_NAMES) as DeviceClass[]).map((value) => ({ value, label: DEVICE_NAMES[value] }))}
            onChange={setTarget}
          />
          <KnsToggleRow label="Auch mit Landschaft messen" checked={withLandscape} disabled={busy !== ''} onChange={setWithLandscape} />
        </KnsSection>
        {note && <KnsBanner>{note}</KnsBanner>}
        {groups.length > 0 && busy === '' && (
          <KnsButton size="l" onClick={() => void copy()}>
            Ergebnis kopieren
          </KnsButton>
        )}
        {copyText && <textarea className="fbm-copy" readOnly rows={12} value={copyText} aria-label="Ergebnis als Text" />}
        {groups.map((group) => (
          <KnsSection key={group.title} title={group.title}>
            <table className="fbm-table">
              <thead>
                <tr>
                  <th scope="col">Messwert</th>
                  <th scope="col">Ziel</th>
                  <th scope="col">Ist</th>
                </tr>
              </thead>
              <tbody>
                {group.rows.map((row) => (
                  <tr key={row.label} data-ok={row.ok}>
                    <th scope="row">{row.label}</th>
                    <td>{row.target}</td>
                    <td>
                      {row.actual} <span aria-label={row.ok ? 'erreicht' : 'verfehlt'}>{row.ok ? '✓' : '✗'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </KnsSection>
        ))}
        {busy !== '' && (
          <div className="fbm-overlay">
            <div className="fbm-stage">
              {run && (
                <StageGuard key={run.key} onError={() => run.done(null)}>
                  <Suspense fallback={null}>
                    <Stage
                      factory={run.factory}
                      edit={run.edit}
                      landscape={run.landscape}
                      wareLimit={device.kind === 'desktop' ? 4000 : 1500}
                      dpr={device.dpr}
                      onDone={run.done}
                    />
                  </Suspense>
                </StageGuard>
              )}
            </div>
            <p role="status" className="fbm-status">
              {busy}
            </p>
            <KnsButton autoFocus onClick={cancel}>
              Abbrechen
            </KnsButton>
          </div>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}
