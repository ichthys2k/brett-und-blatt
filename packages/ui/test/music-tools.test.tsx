import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { keyPlace, parseAnswerTool, soundOf } from '@brett-und-blatt/engine';
import { AnswerInput, answerToolComponent, LearnFigure } from '../src';
import { scheduleTones, tonesDuration, tonesPeak } from '../src/audio/tones';
import { PianoKeys } from '../src/answerTools/taste/PianoKeys';

/* Notenbilder mit Ton und „Taste antippen“ (#2006): Zeichnung und Planung ohne Browser. */

const html = (code: string, sound?: boolean) => renderToStaticMarkup(<LearnFigure code={code} {...(sound === undefined ? {} : { sound })} />);

describe('LearnFigure mit Musik', () => {
  it('Notenbild: Bild mit Beschreibung und Knopf „Anhören“', () => {
    const out = html('figur:noten(1; 4)');
    expect(out).toContain('role="img"');
    expect(out).toContain('auf der zweiten Linie');
    expect(out).toMatch(/<button type="button"[^>]*aria-label="Anhören"/);
  });
  it('Hörbeispiel: heißt nur „Hörbeispiel“ und verrät nichts', () => {
    const out = html('figur:hoeren(intervall(c1; g1))');
    expect(out).toContain('aria-label="Hörbeispiel"');
    expect(out).toContain('aria-label="Anhören"');
    expect(out).not.toMatch(/Quinte|Linie|Zwischenraum/);
  });
  it('ohne Knopf: stumm(…), Figuren ohne Klang, sound={false} und Mathe-Figuren', () => {
    expect(html('figur:stumm(akkord(c1; dur))')).not.toContain('<button');
    expect(html('figur:tonart(2)')).not.toContain('<button');
    expect(html('figur:noten(1; 4)', false)).not.toContain('<button');
    expect(html('figur:uhr(3; 45)')).not.toContain('<button');
  });
});

describe('Töne planen', () => {
  const chord = soundOf('figur:intervall(0; 4; 1)')!;
  it('Länge und Pegel', () => {
    expect(tonesDuration([])).toBe(0);
    expect(tonesDuration([{ frequency: 440, start: 1, duration: 0.5, strength: 1 }])).toBe(1.5);
    expect(tonesPeak([{ frequency: 1, start: 0, duration: 1, strength: 0.5 }, { frequency: 2, start: 0, duration: 1, strength: 0.4 }, { frequency: 3, start: 1, duration: 1, strength: 0.7 }])).toBeCloseTo(0.9);
    expect(chord).toHaveLength(2);
  });
  it('startet und stoppt jeden Ton zur richtigen Zeit', () => {
    const log: { hz: number; from: number; to: number }[] = [];
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
    const node = <T extends object>(extra: T) => ({ connect: (next: unknown) => next, ...extra });
    const context = {
      createGain: () => node({ gain: param() }),
      createBiquadFilter: () => node({ type: '', frequency: param() }),
      createPeriodicWave: () => ({}),
      createOscillator: () => {
        const entry = { hz: 0, from: 0, to: 0 };
        log.push(entry);
        const frequency = { set value(v: number) { entry.hz = v; } };
        return node({ type: '', frequency, setPeriodicWave() {}, start: (t: number) => { entry.from = t; }, stop: (t: number) => { entry.to = t; } });
      },
    } as unknown as BaseAudioContext;
    scheduleTones(context, node({}) as unknown as AudioNode, chord, 10);
    expect(log.map((e) => Math.round(e.hz))).toEqual([262, 392]);
    for (const e of log) expect([e.from, e.to > 11.9]).toEqual([10, true]);
  });
});

describe('Taste antippen', () => {
  const spec = 'taste(fis1)';
  const tool = parseAnswerTool(spec)!;
  it('ist angemeldet und erscheint in AnswerInput', () => {
    expect(answerToolComponent(spec)).not.toBeNull();
    expect(answerToolComponent('taste(x)')).toBeNull();
    expect(renderToStaticMarkup(<AnswerInput tool={spec} onSubmit={() => {}} />)).toContain('bub-kt');
  });
  it('13 Tasten; die Knöpfe nennen nur die Lage, nie den Tonnamen', () => {
    const out = renderToStaticMarkup(<PianoKeys spec={spec} tool={tool} onSubmit={() => {}} />);
    expect(out.match(/bub-kt-white/g)).toHaveLength(8);
    expect(out.match(/bub-kt-black/g)).toHaveLength(5);
    const labels = Array.from({ length: 13 }, (_, k) => keyPlace(k));
    expect(new Set(labels).size).toBe(13);
    for (const l of labels) expect(out).toContain(`aria-label="${l}"`);
    expect(out).not.toMatch(/\b(fis|ges|cis)\b/);
  });
  it('gesperrt: alles deaktiviert; andere Aufgaben ergeben nichts', () => {
    expect(renderToStaticMarkup(<PianoKeys spec={spec} tool={tool} onSubmit={() => {}} disabled />).match(/disabled=""/g)).toHaveLength(14);
    const other = 'malkreuz(23; 14)';
    expect(renderToStaticMarkup(<PianoKeys spec={other} tool={parseAnswerTool(other)!} onSubmit={() => {}} />)).toBe('');
  });
});
