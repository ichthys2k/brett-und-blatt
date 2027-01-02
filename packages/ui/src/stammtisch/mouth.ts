/*
 * Mundbewegung aus Satz und Aufnahme: Die Buchstaben ergeben die Mundformen, die Lautstärke der Aufnahme sagt, wann
 * überhaupt gesprochen wird. Die Mundformen werden der Reihe nach über die hörbaren Abschnitte verteilt; in Pausen
 * ist der Mund zu.
 */
import { spokenText } from './voices';

/** 0 zu, 1 leicht offen, 2 weit (a), 3 rund (o, u, ö, ü), 4 breit (e, i), 5 Zähne auf der Lippe (f, v, w). */
export type Viseme = 0 | 1 | 2 | 3 | 4 | 5;

export const MOUTH_FPS = 30;

export function visemes(text: string): { shape: Viseme; weight: number }[] {
  const s = spokenText(text).toLowerCase().replace(/sch|ch|ck|ng/g, 'n').replace(/ie/g, 'ii').replace(/ei|ai/g, 'ai').replace(/eu|äu/g, 'oi');
  const out: { shape: Viseme; weight: number }[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    // Lange Laute: Doppelvokal oder Dehnungs-h.
    const long = s[i + 1] === c || s[i + 1] === 'h';
    const vowel: Viseme | null = 'a'.includes(c) ? 2 : 'eiyä'.includes(c) ? 4 : 'ouöü'.includes(c) ? 3 : null;
    if (vowel !== null) {
      out.push({ shape: vowel, weight: long ? 3 : 2 });
      if (long) i++;
    } else if ('mbp'.includes(c)) out.push({ shape: 0, weight: 1 });
    else if ('fvw'.includes(c)) out.push({ shape: 5, weight: 1 });
    else if (/\p{L}/u.test(c)) out.push({ shape: 1, weight: 1 });
  }
  return out;
}

/** Eine Mundform je Bild (`MOUTH_FPS`) über die ganze Aufnahme. */
export function mouthTrack(text: string, samples: ArrayLike<number>, sampleRate: number): Uint8Array {
  const step = Math.max(1, Math.round(sampleRate / MOUTH_FPS));
  const frames = Math.ceil(samples.length / step);
  const loud = new Float32Array(frames);
  let peak = 0;
  for (let f = 0; f < frames; f++) {
    const end = Math.min(samples.length, (f + 1) * step);
    let sum = 0;
    for (let i = f * step; i < end; i++) sum += samples[i]! * samples[i]!;
    loud[f] = Math.sqrt(sum / Math.max(1, end - f * step));
    peak = Math.max(peak, loud[f]!);
  }
  const track = new Uint8Array(frames);
  const units = visemes(text);
  const voiced = peak === 0 ? [] : Array.from(loud.keys()).filter((f) => loud[f]! > peak * 0.1);
  if (!units.length || !voiced.length) return track;
  const total = units.reduce((sum, u) => sum + u.weight, 0);
  let unit = 0;
  let passed = units[0]!.weight;
  voiced.forEach((frame, n) => {
    const at = ((n + 0.5) / voiced.length) * total;
    while (at > passed && unit < units.length - 1) passed += units[++unit]!.weight;
    const shape = units[unit]!.shape;
    // Leise Stellen öffnen den Mund weniger.
    track[frame] = loud[frame]! < peak * 0.22 && shape >= 2 && shape <= 4 ? 1 : shape;
  });
  return track;
}
