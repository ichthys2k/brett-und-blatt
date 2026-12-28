/*
 * Handy-Probe zum Abbauen (Teilprojekt A1 aus dem Masterplan, #2577), unverlinkt unter `#/abbau-probe`: ein Hügel, Graben
 * durch Halten, Rutschen je Material, ein Bagger und die 10-Minuten-Messung. Nichts wird gespeichert. Werkzeugseite, Texte
 * deshalb nicht in i18n.ts.
 */
import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { useWakeLock } from '../../lib/useWakeLock';
import { shortAgent } from '../fabrikMessung/measure';
import { RUN_SECONDS, TARGET_FPS, num, reportText, summarize, summaryRows, verdict, type Second, type Summary } from './measure';
import type { Tool } from './Stage';
import { M3_PER_CM, MATERIAL_NAMES } from './terrain';
import './abbauProbe.css';

const Stage = lazy(() => import('./Stage'));

const TOOLS: { tool: Tool; label: string; hint: string }[] = [
  { tool: 'dig', label: 'Graben', hint: 'Finger auf den Berg halten. Sand geht leicht, Fels ist hart. Zwei Finger drehen und zoomen.' },
  { tool: 'paint', label: 'Bagger', hint: 'Über den Berg wischen: Der Bagger trägt die orange Fläche ab.' },
  { tool: 'look', label: 'Umsehen', hint: 'Mit einem Finger drehen, mit zwei Fingern zoomen.' },
];

class StageGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <p className="abp-failed">Die 3D-Ansicht lässt sich auf diesem Gerät nicht starten.</p> : this.props.children;
  }
}

function readDevice() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  return {
    dpr,
    lines: [
      `Fenster: ${window.innerWidth} × ${window.innerHeight}, Pixelverhältnis ${num(window.devicePixelRatio, 2)} (gezeichnet mit ${num(dpr, 2)})`,
      `Browser: ${shortAgent(navigator.userAgent)}`,
    ],
  };
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function AbbauProbe({ onExit }: { onExit?: () => void }) {
  const [device] = useState(readDevice);
  const [name, setName] = useState('');
  const [tool, setTool] = useState<Tool>('dig');
  const [surroundings, setSurroundings] = useState(true);
  const [clearCount, setClearCount] = useState(0);
  const [live, setLive] = useState<{ second: Second; dug: readonly number[]; sliding: number } | null>(null);
  const [panel, setPanel] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [result, setResult] = useState<Summary | null>(null);
  const [note, setNote] = useState('');
  const [copyText, setCopyText] = useState('');
  const seconds = useRef<Second[]>([]);
  const measuring = left !== null;
  useWakeLock(measuring);

  const stop = (reason = '') => {
    setLeft(null);
    setResult(summarize(seconds.current));
    setNote(reason);
    setPanel(true);
  };

  const start = () => {
    seconds.current = [];
    setResult(null);
    setNote('');
    setCopyText('');
    setPanel(false);
    setLeft(RUN_SECONDS);
  };

  const onSecond = (second: Second, state: { dug: readonly number[]; sliding: number }) => {
    setLive({ second, dug: [...state.dug], sliding: state.sliding });
    if (!measuring) return;
    seconds.current.push(second);
    const rest = RUN_SECONDS - seconds.current.length;
    if (rest <= 0) stop();
    else setLeft(rest);
  };

  // Im Hintergrund zeichnet der Browser nicht; eine solche Messung zählt nicht.
  useEffect(() => {
    if (!measuring) return;
    const hidden = () => {
      if (document.visibilityState === 'hidden') stop('Die Messung wurde unterbrochen, weil die Seite nicht mehr sichtbar war.');
    };
    document.addEventListener('visibilitychange', hidden);
    return () => document.removeEventListener('visibilitychange', hidden);
  }, [measuring]);

  const copy = async () => {
    const text = reportText(name, device.lines, surroundings, result!);
    try {
      await navigator.clipboard.writeText(text);
      setNote('Ergebnis kopiert.');
      setCopyText('');
    } catch {
      setNote('Kopieren geht hier nicht. Bitte den Text unten markieren.');
      setCopyText(text);
    }
  };

  const fps = live?.second.fps ?? 0;
  return (
    <div className="abp">
      <div className="abp-stage">
        <StageGuard>
          <Suspense fallback={<p className="abp-failed">Der Berg wird aufgeschüttet …</p>}>
            <Stage tool={tool} surroundings={surroundings} automatic={measuring} clearCount={clearCount} dpr={device.dpr} onSecond={onSecond} />
          </Suspense>
        </StageGuard>
      </div>

      <div className="abp-top">
        <dl className="abp-values" data-low={live !== null && fps < TARGET_FPS - 0.5}>
          <div className="abp-fps">
            <dt>Bilder/s</dt>
            <dd>{live ? num(fps) : '–'}</dd>
          </div>
          <div>
            <dt>Dreiecke</dt>
            <dd>{live ? num(live.second.triangles) : '–'}</dd>
          </div>
          <div>
            <dt>Rechnen je Bild</dt>
            <dd>{live ? `${num(live.second.compute, 1)} ms` : '–'}</dd>
          </div>
          <div>
            <dt>Rutscht gerade</dt>
            <dd>{live ? `${num(live.sliding)} Felder` : '–'}</dd>
          </div>
        </dl>
        <button type="button" className="abp-button" onClick={() => (measuring ? stop() : setPanel(true))}>
          {measuring ? `Noch ${clock(left)} · Stopp` : 'Messen'}
        </button>
        {onExit && !measuring && (
          <button type="button" className="abp-button" onClick={onExit}>
            Zurück
          </button>
        )}
      </div>

      <div className="abp-bottom">
        <p className="abp-hint">
          {measuring ? 'Die Probe gräbt von selbst. Du kannst mitgraben; lass die Seite offen und den Bildschirm an.' : TOOLS.find((t) => t.tool === tool)!.hint}
        </p>
        {live && <p className="abp-dug">Abgebaut: {[2, 1, 0].map((m) => `${MATERIAL_NAMES[m]!} ${num(live.dug[m]! * M3_PER_CM)} m³`).join(' · ')}</p>}
        <div className="abp-tools">
          {TOOLS.map((t) => (
            <button key={t.tool} type="button" className="abp-button" aria-pressed={tool === t.tool} onClick={() => setTool(t.tool)}>
              {t.label}
            </button>
          ))}
          {tool === 'paint' && !measuring && (
            <button type="button" className="abp-button" onClick={() => setClearCount((n) => n + 1)}>
              Fläche löschen
            </button>
          )}
        </div>
      </div>

      {panel && (
        <div className="abp-panel" role="dialog" aria-label="Messung">
          <h1>{result ? verdict(result) : 'Zehn Minuten messen'}</h1>
          {!result && <p>Die Probe gräbt und baggert zehn Minuten lang von selbst. Bestanden ist sie, wenn dieses Gerät dabei über 30 Bildern je Sekunde bleibt.</p>}
          {note && <p role="status">{note}</p>}
          {result && (
            <table>
              <tbody>
                {summaryRows(result).map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <label className="abp-field">
            Welches Gerät ist das?
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Pixel 10 Pro XL" maxLength={60} autoComplete="off" />
          </label>
          <label className="abp-check">
            <input type="checkbox" checked={surroundings} onChange={(e) => setSurroundings(e.target.checked)} />
            Wald ringsum mitzeichnen (zusammen gut so schwer wie die Stadt)
          </label>
          {copyText && <textarea readOnly rows={8} value={copyText} aria-label="Ergebnis als Text" />}
          <div className="abp-tools abp-actions">
            {result && (
              <button type="button" className="abp-button" data-primary onClick={() => void copy()}>
                Ergebnis kopieren
              </button>
            )}
            <button type="button" className="abp-button" data-primary={!result || undefined} onClick={start}>
              {result ? 'Noch einmal messen' : 'Messung starten'}
            </button>
            <button type="button" className="abp-button" onClick={() => setPanel(false)}>
              Schließen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
