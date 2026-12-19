import { levelFromRms, rmsOf } from '@brett-und-blatt/quests';

/*
 * Lautstärke messen (#1771), nur im Browser und nur im Arbeitsspeicher: Der Strom geht in einen `AnalyserNode`, der nicht mit dem Ausgang
 * verbunden ist (kein Mithören, keine Rückkopplung). Gelesen wird je Messung ein Effektivwert; es gibt keinen `MediaRecorder`, keine
 * Aufnahme, keinen Speicher und kein Senden. Geräte-Rauschunterdrückung ist aus, sonst würde der Raum „leiser“ gemessen.
 */

export interface MicMeter {
  /** Aktueller Pegel 0 bis 100 (Rohwert, nicht geglättet). */
  read(): number;
  /** Beendet alle Spuren und gibt das Mikrofon frei. Mehrfaches Aufrufen schadet nicht. */
  stop(): void;
  /** Wird gerufen, wenn das Gerät das Mikrofon von sich aus beendet (Stecker gezogen, Zugriff entzogen). */
  onEnded(listener: () => void): void;
}

export type MicFailure = 'denied' | 'none' | 'unsupported' | 'failed';

export const micAvailable = (): boolean => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof AudioContext !== 'undefined';

/** Schaltet das Mikrofon ein (nur nach ausdrücklichem Tippen aufrufen). Wirft `MicFailure` als Text. */
export async function startMicMeter(): Promise<MicMeter> {
  if (!micAvailable()) throw 'unsupported' satisfies MicFailure;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
  } catch (error) {
    const name = (error as { name?: string } | null)?.name ?? '';
    throw (name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'none' : 'failed') satisfies MicFailure;
  }
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  void context.resume().catch(() => undefined);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  let stopped = false;
  // Ein Fenster der Analyse ist nur etwa 20 ms lang: Zwischen zwei Abfragen mehrmals messen und den größten Wert behalten,
  // sonst entgeht uns ein kurzer Knall. Gemessen wird weiter nur der Pegel, nie das Signal selbst.
  let peak = 0;
  const sampler = window.setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    peak = Math.max(peak, rmsOf(samples));
  }, 50);
  const listeners = new Set<() => void>();
  const stop = () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(sampler);
    for (const track of stream.getTracks()) track.stop();
    source.disconnect();
    void context.close().catch(() => undefined);
  };
  for (const track of stream.getTracks()) {
    track.addEventListener('ended', () => {
      stop();
      for (const listener of listeners) listener();
    });
  }
  return {
    read() {
      if (stopped) return 0;
      const level = levelFromRms(peak);
      peak = 0;
      return level;
    },
    stop,
    onEnded(listener) {
      listeners.add(listener);
    },
  };
}
