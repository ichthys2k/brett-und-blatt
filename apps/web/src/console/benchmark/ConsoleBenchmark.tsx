import { largeFactory, wildFactory } from '@brett-und-blatt/fabrik/testing';
import { parseBuildMeta } from '../../lib/buildVersion';
import { KnsBanner, KnsButton, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import type { BenchReport, BenchStationResult } from '@brett-und-blatt/online';
import { useEffect, useRef, useState } from 'react';
import { setReloadHold } from '../../lib/reloadHold';
import { GAME_SERVER } from '../../lib/server';
import { ConsoleFrame } from '../ConsoleFrame';
import { measureCompute, warmUp } from '../fabrikMessung/measure';
import { deviceInfo } from './device';
import { DIAGNOSIS, STATIONS, frameNumbers, reportText, runCode, stationLine, titleOf, type Station } from './report';
import { Cancelled, frameTimes, measureStation, wait } from './run';
import { closeRun, forgetRun, loadRun, restoreRun, saveRun, type SavedRun } from './saved';
import './benchmark.css';

/*
 * `#/benchmark` (docs/benchmark.md): führt ohne Zutun durch feste Stationen der App und lädt die Messwerte hoch.
 * Unverlinkte Werkzeugseite, Texte deshalb nicht in i18n.ts.
 */

type Upload = 'sendet' | 'gesendet' | 'fehlt';

async function send(report: BenchReport): Promise<boolean> {
  if (!GAME_SERVER) return false;
  try {
    // Als Text ohne eigene Kopfzeilen, dann braucht der Browser keine Vorabfrage.
    const response = await fetch(`${GAME_SERVER}/benchmark`, { method: 'POST', body: JSON.stringify(report), credentials: 'omit' });
    return response.ok;
  } catch {
    return false;
  }
}

const byId = (id: string): Station => [...STATIONS, ...DIAGNOSIS].find((s) => s.id === id)!;

export function ConsoleBenchmark() {
  // Nach jeder 3D-Station lädt die Seite neu (sonst geht Safari der Speicher aus); der Lauf geht dann von selbst weiter.
  const [restored] = useState(() => {
    const saved = loadRun();
    const found = saved && restoreRun(saved);
    // Gleich beim Start, bevor eine bereitstehende neue Version die Seite laden kann.
    if (found?.resume) setReloadHold('benchmark', true);
    return found;
  });
  const finished = restored && !restored.resume ? restored.run : null;
  const [busy, setBusy] = useState(restored?.resume ? 'Der Lauf geht weiter …' : '');
  const [done, setDone] = useState<BenchStationResult[]>(restored?.run.report.stations ?? []);
  const [report, setReport] = useState<BenchReport | null>(finished?.report ?? null);
  const [upload, setUpload] = useState<Upload | null>(finished?.uploaded ? 'gesendet' : null);
  const [note, setNote] = useState(restored?.brokeAt ? `Der Lauf ist bei „${titleOf(restored.brokeAt)}“ abgebrochen, die Seite wurde neu geladen. Bis dahin Gemessenes steht unten.` : '');
  const frame = useRef<HTMLIFrameElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const deliver = async (saved: SavedRun) => {
    setUpload('sendet');
    const uploaded = await send(saved.report);
    saveRun({ ...saved, uploaded });
    setUpload(uploaded ? 'gesendet' : 'fehlt');
  };

  const show = (saved: SavedRun) => {
    setReport(saved.report);
    setDone(saved.report.stations);
    setBusy('');
    saveRun(saved);
    void deliver(saved);
  };

  /** Bereitet einen Lauf vor (`fresh`) oder setzt einen gemerkten fort und misst die nächste Station. */
  const work = async (start: { fresh: readonly Station[] } | { saved: SavedRun }) => {
    const control = new AbortController();
    abort.current = control;
    const { signal } = control;
    let hidden = document.visibilityState !== 'visible';
    const watch = () => {
      if (document.visibilityState !== 'visible') hidden = true;
    };
    document.addEventListener('visibilitychange', watch);
    // Eine neue Version darf die Seite nicht mitten im Lauf neu laden.
    setReloadHold('benchmark', true);
    // Der Bildschirm soll nicht ausgehen.
    const lock = await navigator.wakeLock?.request('screen').catch(() => null);
    let saved: SavedRun | null = 'saved' in start ? start.saved : null;
    let reloading = false;
    try {
      if ('fresh' in start) {
        setBusy('Gerät wird angesehen …');
        const device = await deviceInfo();
        const refresh = frameNumbers(await frameTimes(window, 1500, signal)).fps;
        setBusy('Rechnen wird gemessen …');
        await wait(100, signal);
        const compute = (factory: Parameters<typeof measureCompute>[0], edit?: () => void) => {
          warmUp(factory, 60);
          return measureCompute(factory, 20, edit).perSecond;
        };
        const computeLarge = compute(largeFactory());
        await wait(100, signal);
        const wild = wildFactory(1);
        const computeWild = compute(wild.factory, wild.edit);
        const version = parseBuildMeta(document.querySelector('meta[name="bub-build"]')?.getAttribute('content'))?.id ?? 'dev';
        saved = {
          at: Date.now(),
          current: null,
          uploaded: false,
          queue: start.fresh.map((s) => s.id),
          report: { v: 1, run: runCode(), version, ...device, refresh: Math.min(1000, refresh), computeLarge, computeWild, hidden, stations: [] },
        };
      }
      let run = saved!;
      const list = run.queue!.map(byId);
      // Nach dem Neuladen kurz warten, bis der Rahmen steht und sich das Gerät gesetzt hat.
      setBusy('Der Lauf geht weiter …');
      await wait(1500, signal);
      while (run.report.stations.length < list.length) {
        const i = run.report.stations.length;
        const station = list[i]!;
        run = { ...run, at: Date.now(), current: station.id, report: { ...run.report, hidden: run.report.hidden || hidden } };
        saved = run;
        saveRun(run);
        const result = await measureStation(frame.current!, station, signal, (text) => setBusy(`Station ${i + 1} von ${list.length}: ${station.title} ${text}`));
        run = { ...run, at: Date.now(), current: null, report: { ...run.report, hidden: run.report.hidden || hidden, stations: [...run.report.stations, result] } };
        saved = run;
        saveRun(run);
        setDone(run.report.stations);
        // Grafikspeicher der letzten Station freigeben, bevor die nächste lädt.
        frame.current!.src = 'about:blank';
        await wait(1500, signal);
        if (station.threeD && run.report.stations.length < list.length) {
          reloading = true;
          window.location.reload();
          return;
        }
      }
      show(run);
    } catch (error) {
      setBusy('');
      if (error instanceof Cancelled) {
        forgetRun();
      } else {
        console.error(error);
        setNote('Die Messung ist abgebrochen. Bitte die Seite neu laden und noch einmal starten.');
        if (saved) show(closeRun(saved));
      }
    } finally {
      if (!reloading) setReloadHold('benchmark', false);
      document.removeEventListener('visibilitychange', watch);
      void lock?.release().catch(() => undefined);
    }
  };

  const run = (list: readonly Station[]) => {
    forgetRun();
    setReport(null);
    setUpload(null);
    setNote('');
    setDone([]);
    void work({ fresh: list });
  };

  // Nach dem Neuladen: weiterlaufen oder einen noch nicht gesendeten Lauf nachreichen.
  useEffect(() => {
    if (!restored) return;
    const timer = setTimeout(() => {
      if (restored.resume) {
        saveRun(restored.run);
        void work({ saved: restored.run });
      } else if (!restored.run.uploaded && restored.run.report.stations.length > 0) {
        saveRun(restored.run);
        void deliver(restored.run);
      }
    }, 0);
    return () => clearTimeout(timer);
    // Nur einmal beim Öffnen der Seite.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportText(report!));
      setNote('Ergebnis kopiert.');
    } catch {
      setNote('Kopieren nicht möglich. Bitte ein Bildschirmfoto machen.');
    }
  };

  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Benchmark" subtitle="Wie gut läuft Brett & Blatt auf diesem Gerät?">
        {note && <KnsBanner>{note}</KnsBanner>}
        {report && (
          <KnsSection title={`Lauf ${report.run}`}>
            <p role="status">
              {upload === 'gesendet' ? `Hochgeladen. Kennzeichen dieses Laufs: ${report.run}` : upload === 'fehlt' ? 'Das Hochladen hat nicht geklappt.' : 'Wird hochgeladen …'}
            </p>
            {upload === 'fehlt' && (
              <KnsButton size="l" onClick={() => void deliver({ at: Date.now(), report, current: null, uploaded: false })}>
                Noch einmal hochladen
              </KnsButton>
            )}
            <KnsButton size="l" onClick={() => void copy()}>
              Ergebnis kopieren
            </KnsButton>
            <textarea className="bmk-text" readOnly rows={8} aria-label="Ergebnis als Text" value={reportText(report)} onFocus={(e) => e.currentTarget.select()} />
          </KnsSection>
        )}
        <p>Der Lauf misst die alte und die neue Stadt. Er dauert sechs bis acht Minuten und braucht keine Eingabe; die Seite lädt dazwischen mehrmals neu. Lass den Bildschirm an, wechsle nicht die App und dreh das Gerät nicht.</p>
        <p className="bmk-klein">
          Am Ende werden die Messwerte an den Spieleserver geschickt: Bildraten, Ladezeiten, Rechenzeiten, Browser, Gerätemodell, Grafikchip und Bildschirmgröße. Keine Namen,
          kein Pass, keine Geräte-Kennung. Die Liste der Läufe ist offen abrufbar und wird nach 90 Tagen gelöscht.
        </p>
        <KnsButton variant="primary" size="l" className="bmk-start" disabled={busy !== ''} onClick={() => run(STATIONS)}>
          Benchmark starten
        </KnsButton>
        <p className="bmk-klein">
          Ruckelt es auf diesem Gerät stark? Die Vergleichsmessung lässt nacheinander Teile des Bildes weg und zeigt so, was bremst. Sie dauert etwa acht Minuten; das Bild
          sieht dabei zum Teil einfarbig oder leer aus.
        </p>
        <KnsButton size="l" disabled={busy !== ''} onClick={() => run(DIAGNOSIS)}>
          Vergleichsmessung starten
        </KnsButton>
        {done.length > 0 && (
          <KnsSection title="Stationen">
            <ul className="bmk-liste">
              {done.map((r) => (
                <li key={r.id}>
                  <strong>{titleOf(r.id)}</strong>
                  <span>{stationLine(r)}</span>
                </li>
              ))}
            </ul>
          </KnsSection>
        )}
        {busy !== '' && (
          <div className="bmk-overlay">
            <iframe ref={frame} className="bmk-frame" title="Station" tabIndex={-1} />
            <div className="bmk-leiste">
              <p role="status">{busy}</p>
              <KnsButton autoFocus onClick={() => abort.current?.abort()}>
                Abbrechen
              </KnsButton>
            </div>
          </div>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}
