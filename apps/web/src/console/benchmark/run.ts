/*
 * Ablauf im Browser: jede Station frisch in einem Rahmen laden, warten, bis sie zeichnet, einschwingen lassen und die
 * Bildabstände messen. Die Zeichenwerte meldet die 3D-Ansicht selbst (`window.__bubBench`, welt3d/grafik).
 */
import type { BenchProbe } from '@brett-und-blatt/welt3d/grafik';
import type { BenchStationResult } from '@brett-und-blatt/online';
import { LOAD_LIMIT_MS, MEASURE_MS, SETTLE_MS, emptyResult, frameNumbers, type Station } from './report';

type FrameWindow = Window & { __bubBench?: BenchProbe };

export class Cancelled extends Error {}

export const wait = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Cancelled());
    const stop = () => {
      clearTimeout(timer);
      reject(new Cancelled());
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });

/** Sammelt `ms` lang die Abstände zwischen den Bildern eines Fensters; `step` läuft je Bild mit. */
export function frameTimes(win: Window, ms: number, signal: AbortSignal, step?: (elapsed: number) => void): Promise<number[]> {
  return new Promise((resolve, reject) => {
    const times: number[] = [];
    let first = 0;
    let last = 0;
    // Zeichnet der Browser gar nicht (Seite im Hintergrund), endet die Messung trotzdem.
    const guard = setTimeout(() => done(), ms * 3);
    const done = () => {
      clearTimeout(guard);
      signal.removeEventListener('abort', stop);
      resolve(times);
      first = -1;
    };
    const stop = () => {
      clearTimeout(guard);
      first = -1;
      reject(new Cancelled());
    };
    signal.addEventListener('abort', stop, { once: true });
    const tick = (now: number) => {
      if (first < 0) return;
      if (!first) first = now;
      else times.push(now - last);
      last = now;
      step?.(now - first);
      if (now - first >= ms) done();
      else win.requestAnimationFrame(tick);
    };
    win.requestAnimationFrame(tick);
  });
}

/** Ist die Station zu sehen? 3D: die Ansicht hat schon gezeichnet und der Ladebildschirm der Stadt ist weg. */
function ready(win: FrameWindow, station: Station): boolean {
  const doc = win.document;
  if (doc.querySelector('[data-testid="stadt-ladebild"]')) return false;
  // `ohne=leer` zeichnet keine Dreiecke; dort genügen die Bilder.
  if (station.threeD) return (win.__bubBench?.frames ?? 0) > 5 && (station.hash.includes('ohne=leer') || win.__bubBench!.triangles > 0);
  return doc.readyState === 'complete' && (doc.querySelector('.kns-tile') !== null);
}

/** Die größte rollbare Fläche der Seite. */
function scroller(doc: Document): Element | null {
  let best: Element | null = doc.scrollingElement;
  let room = best ? best.scrollHeight - best.clientHeight : 0;
  for (const el of doc.querySelectorAll('div, main, section')) {
    const extra = el.scrollHeight - el.clientHeight;
    if (extra > room && /auto|scroll/.test(doc.defaultView!.getComputedStyle(el).overflowY)) {
      best = el;
      room = extra;
    }
  }
  return best;
}

export async function measureStation(frame: HTMLIFrameElement, station: Station, signal: AbortSignal, status: (text: string) => void): Promise<BenchStationResult> {
  status('wird geladen …');
  const start = performance.now();
  const url = `${window.location.pathname}?station=${station.id}${station.hash}`;
  const loaded = new Promise<void>((resolve) => frame.addEventListener('load', () => resolve(), { once: true }));
  frame.src = url;
  await Promise.race([loaded, wait(LOAD_LIMIT_MS, signal)]);
  let win: FrameWindow | null = frame.contentWindow;
  while (win && !ready(win, station)) {
    if (performance.now() - start > LOAD_LIMIT_MS) return emptyResult(station.id, performance.now() - start);
    await wait(100, signal);
    win = frame.contentWindow;
  }
  if (!win) return emptyResult(station.id);
  const loadMs = performance.now() - start;
  status('läuft sich warm …');
  await wait(SETTLE_MS, signal);
  status('wird gemessen …');
  const area = station.scroll ? scroller(win.document) : null;
  const times = await frameTimes(win, MEASURE_MS, signal, (elapsed) => {
    if (!area) return;
    // Gleichmäßig hinunter und wieder hinauf.
    const share = 1 - Math.abs(1 - (2 * elapsed) / MEASURE_MS);
    area.scrollTop = Math.max(0, share) * (area.scrollHeight - area.clientHeight);
  });
  if (times.length === 0) return emptyResult(station.id, loadMs);
  const probe = win.__bubBench;
  return {
    id: station.id,
    ok: true,
    loadMs,
    ...frameNumbers(times),
    calls: probe?.calls ?? 0,
    triangles: probe?.triangles ?? 0,
    stufe: probe?.stufe ?? -1,
    dpr: probe?.dpr ?? 0,
  };
}
