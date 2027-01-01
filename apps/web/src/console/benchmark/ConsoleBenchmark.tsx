import { largeFactory, wildFactory } from '@brett-und-blatt/fabrik/testing';
import { parseBuildMeta } from '../../lib/buildVersion';
import { KnsBanner, KnsButton, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import type { BenchReport, BenchStationResult } from '@brett-und-blatt/online';
import { useEffect, useRef, useState } from 'react';
import { GAME_SERVER } from '../../lib/server';
import { ConsoleFrame } from '../ConsoleFrame';
import { measureCompute, warmUp } from '../fabrikMessung/measure';
import { deviceInfo } from './device';
import { DIAGNOSIS, STATIONS, frameNumbers, reportText, runCode, stationLine, titleOf, type Station } from './report';
import { Cancelled, frameTimes, measureStation, wait } from './run';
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

export function ConsoleBenchmark() {
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState<BenchStationResult[]>([]);
  const [report, setReport] = useState<BenchReport | null>(null);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [note, setNote] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const deliver = async (result: BenchReport) => {
    setUpload('sendet');
    setUpload((await send(result)) ? 'gesendet' : 'fehlt');
  };

  const run = async (list: readonly Station[]) => {
    const control = new AbortController();
    abort.current = control;
    const { signal } = control;
    setReport(null);
    setUpload(null);
    setNote('');
    setDone([]);
    let hidden = document.visibilityState !== 'visible';
    const watch = () => {
      if (document.visibilityState !== 'visible') hidden = true;
    };
    document.addEventListener('visibilitychange', watch);
    // Der Bildschirm soll nicht ausgehen.
    const lock = await navigator.wakeLock?.request('screen').catch(() => null);
    try {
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
      const stations: BenchStationResult[] = [];
      for (const [i, station] of list.entries()) {
        const result = await measureStation(frame.current!, station, signal, (text) => setBusy(`Station ${i + 1} von ${list.length}: ${station.title} ${text}`));
        stations.push(result);
        setDone([...stations]);
        // Grafikspeicher der letzten Station freigeben, bevor die nächste lädt.
        frame.current!.src = 'about:blank';
        await wait(1500, signal);
      }
      const version = parseBuildMeta(document.querySelector('meta[name="bub-build"]')?.getAttribute('content'))?.id ?? 'dev';
      const result: BenchReport = { v: 1, run: runCode(), version, ...device, refresh: Math.min(1000, refresh), computeLarge, computeWild, hidden, stations };
      setReport(result);
      setBusy('');
      await deliver(result);
    } catch (error) {
      if (!(error instanceof Cancelled)) {
        console.error(error);
        setNote('Die Messung ist abgebrochen. Bitte die Seite neu laden und noch einmal starten.');
      }
      setBusy('');
    } finally {
      document.removeEventListener('visibilitychange', watch);
      void lock?.release().catch(() => undefined);
    }
  };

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
        <p>Der Lauf misst die alte und die neue Stadt. Er dauert sechs bis acht Minuten und braucht keine Eingabe. Lass den Bildschirm an, wechsle nicht die App und dreh das Gerät nicht.</p>
        <p className="bmk-klein">
          Am Ende werden die Messwerte an den Spieleserver geschickt: Bildraten, Ladezeiten, Rechenzeiten, Browser, Gerätemodell, Grafikchip und Bildschirmgröße. Keine Namen,
          kein Pass, keine Geräte-Kennung. Die Liste der Läufe ist offen abrufbar und wird nach 90 Tagen gelöscht.
        </p>
        <KnsButton variant="primary" size="l" className="bmk-start" disabled={busy !== ''} onClick={() => void run(STATIONS)}>
          Benchmark starten
        </KnsButton>
        <p className="bmk-klein">
          Ruckelt es auf diesem Gerät stark? Die Vergleichsmessung lässt nacheinander Teile des Bildes weg und zeigt so, was bremst. Sie dauert etwa acht Minuten; das Bild
          sieht dabei zum Teil einfarbig oder leer aus.
        </p>
        <KnsButton size="l" disabled={busy !== ''} onClick={() => void run(DIAGNOSIS)}>
          Vergleichsmessung starten
        </KnsButton>
        {note && <KnsBanner>{note}</KnsBanner>}
        {report && (
          <KnsSection title={`Lauf ${report.run}`}>
            <p role="status">
              {upload === 'gesendet' ? `Hochgeladen. Kennzeichen dieses Laufs: ${report.run}` : upload === 'fehlt' ? 'Das Hochladen hat nicht geklappt.' : 'Wird hochgeladen …'}
            </p>
            {upload === 'fehlt' && (
              <KnsButton size="l" onClick={() => void deliver(report)}>
                Noch einmal hochladen
              </KnsButton>
            )}
            <KnsButton size="l" onClick={() => void copy()}>
              Ergebnis kopieren
            </KnsButton>
          </KnsSection>
        )}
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
