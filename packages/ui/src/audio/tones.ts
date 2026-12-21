import type { SoundNote } from '@brett-und-blatt/engine';
import { SoundPlayer } from './sound';

/*
 * Erzeugte Töne für Notenbilder und Hörfragen (#2006): ein weicher, klavierähnlicher Klang aus Sinus-Teiltönen über Web Audio, ohne
 * Klangdateien. Lautstärke und „Ton aus“ kommen vom gemeinsamen `SoundPlayer`. Es spielt immer nur eine Folge; eine neue beendet die alte.
 */

/** Stärke der Teiltöne; hohe Töne bekommen weniger, sonst klingen sie scharf. */
const PARTIALS = [0, 1, 0.42, 0.2, 0.12, 0.05, 0.03];
/** Kurzer Vorlauf, damit der erste Ton nicht abgeschnitten wird. */
const LEAD_S = 0.1;
const RELEASE_S = 0.12;

let player: SoundPlayer | null = null;
let current: { stop: () => void } | null = null;
let run = 0;
const waves = new WeakMap<BaseAudioContext, PeriodicWave>();

function waveOf(context: BaseAudioContext): PeriodicWave {
  let wave = waves.get(context);
  if (!wave) {
    wave = context.createPeriodicWave(new Float32Array(PARTIALS.length), new Float32Array(PARTIALS));
    waves.set(context, wave);
  }
  return wave;
}

/** Länge einer Folge in Sekunden. */
export const tonesDuration = (notes: readonly SoundNote[]): number => notes.reduce((end, n) => Math.max(end, n.start + n.duration), 0);

/** Größte Summe gleichzeitiger Stärken: danach richtet sich der Pegel, damit Akkorde nicht übersteuern. */
export function tonesPeak(notes: readonly SoundNote[]): number {
  return Math.max(0, ...notes.map((n) => notes.reduce((sum, m) => (m.start <= n.start + 1e-6 && m.start + m.duration > n.start + 1e-6 ? sum + m.strength : sum), 0)));
}

/** Plant alle Töne ab `at` und liefert die Quellen zum Abbrechen. */
export function scheduleTones(context: BaseAudioContext, output: AudioNode, notes: readonly SoundNote[], at: number): AudioScheduledSourceNode[] {
  const master = context.createGain();
  master.gain.value = 0.5 / Math.max(1, tonesPeak(notes) * 0.75);
  master.connect(output);
  return notes.map((note) => {
    const from = at + note.start;
    const osc = context.createOscillator();
    const env = context.createGain();
    osc.frequency.value = note.frequency;
    env.gain.setValueAtTime(0, from);
    if (note.click) {
      osc.type = 'triangle';
      env.gain.linearRampToValueAtTime(note.strength, from + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, from + 0.05);
      osc.connect(env).connect(master);
      osc.start(from);
      osc.stop(from + 0.06);
      return osc;
    }
    osc.setPeriodicWave(waveOf(context));
    const end = from + note.duration;
    // Anschlag hell, dann dunkler: wie eine Klaviersaite
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(9000, note.frequency * 7), from);
    filter.frequency.exponentialRampToValueAtTime(Math.min(6000, note.frequency * 2.5), from + 0.6);
    env.gain.linearRampToValueAtTime(note.strength, from + 0.008);
    env.gain.setTargetAtTime(note.strength * 0.45, from + 0.01, 0.25);
    env.gain.setTargetAtTime(0, Math.max(from + 0.03, end - RELEASE_S / 2), RELEASE_S / 3);
    osc.connect(filter).connect(env).connect(master);
    osc.start(from);
    osc.stop(end + RELEASE_S);
    return osc;
  });
}

/** Beendet die laufende Folge. */
export function stopTones(): void {
  run++;
  current?.stop();
  current = null;
}

/** Spielt eine Folge; das Ergebnis ist ihre Länge in Sekunden oder null, wenn der Ton aus oder gesperrt ist. */
export async function playTones(notes: readonly SoundNote[]): Promise<number | null> {
  stopTones();
  const own = run;
  player ??= new SoundPlayer('');
  const out = await player.toneOutput();
  if (!out || own !== run) return null;
  const sources = scheduleTones(out.context, out.output, notes, out.context.currentTime + LEAD_S);
  current = {
    stop: () => {
      for (const s of sources) {
        try {
          s.stop();
        } catch {
          // schon zu Ende
        }
      }
    },
  };
  return tonesDuration(notes) + LEAD_S;
}
