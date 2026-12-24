import { FIGURE_GAITS, DEFAULT_FIGURE, FIGURE_FACES, FIGURE_FX, FIGURE_ITEMS, FIGURE_PART_SLOTS, FIGURE_PETS, FIGURE_PIVOTS, figureClip, figureFromSeed, withFigureValue } from '@brett-und-blatt/engine';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PlayerFigure, clampFigureRate, mountedClip, playedClip, settleTracks, clipKeyframes, figureSvg, scheduleFigureEvents, showKeyframes } from '../src';
import { FULL_RIM } from '../src/figure/sticker';

describe('Geschwindigkeit (#1585, Stufe B)', () => {
  it('klemmt auf 0,5 bis 2 und nimmt bei Unbrauchbarem 1', () => {
    expect(clampFigureRate(undefined)).toBe(1);
    expect(clampFigureRate(Number.NaN)).toBe(1);
    expect(clampFigureRate(0)).toBe(1);
    expect(clampFigureRate(-3)).toBe(1);
    expect(clampFigureRate(0.1)).toBe(0.5);
    expect(clampFigureRate(9)).toBe(2);
    expect(clampFigureRate(1.25)).toBe(1.25);
  });
});

describe('Spielfigur zeichnen (#1579)', () => {
  it('jedes Gelenk ist eine eigene Gruppe mit Drehpunkt, für Kind und Tier', () => {
    const svg = figureSvg(DEFAULT_FIGURE);
    for (const who of ['person', 'pet'] as const) for (const bone of Object.keys(FIGURE_PIVOTS[who])) expect(svg, `${who}/${bone}`).toContain(`data-who="${who}" data-bone="${bone}"`);
    expect(svg).toMatch(/transform-origin:139px 146px/);
    expect(svg).toMatch(/data-bone="foreArmR" style="transform-box:view-box;transform-origin:139px 172px"/);
    expect(svg).toMatch(/data-bone="shinL" style="transform-box:view-box;transform-origin:87px 230.2px"/);
  });

  it('Gesichter, Effekte und Gegenstände liegen unsichtbar bereit (#1583)', () => {
    const svg = figureSvg(DEFAULT_FIGURE, { idPrefix: 'x1' });
    expect(svg).toContain('<g data-face="normal">');
    for (const face of FIGURE_FACES) expect(svg).toContain(`data-face="${face}" opacity="0"`);
    for (const fx of Object.keys(FIGURE_FX)) expect(svg).toContain(`data-fx="${fx}" opacity="0"`);
    for (const item of Object.keys(FIGURE_ITEMS)) expect(svg).toContain(`data-hold="${item}" opacity="0"`);
    expect(svg).toContain('clipPath id="x1-oben"');
    expect(figureSvg(DEFAULT_FIGURE, { idPrefix: '"><script>' })).not.toContain('<script>');
  });

  it('Sichtbarkeit als Stufen und Ereignisse zur richtigen Zeit', () => {
    expect(showKeyframes(0, 1).every((frame) => frame.opacity === 1)).toBe(true);
    const frames = showKeyframes(0.2, 0.6);
    expect(frames[0]!.opacity).toBe(0);
    expect(frames[frames.length - 1]!.opacity).toBe(0);
    expect(frames.some((frame) => frame.opacity === 1)).toBe(true);
    vi.useFakeTimers();
    const heard: string[] = [];
    const stop = scheduleFigureEvents(figureClip('werfen')!, (name) => heard.push(name));
    vi.advanceTimersByTime(600);
    expect(heard).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(heard).toEqual(['los']);
    stop();
    vi.useRealTimers();
  });

  it('jede Form zeichnet etwas Eigenes und nichts Undefiniertes', () => {
    for (const slot of FIGURE_PART_SLOTS) {
      const seen = new Set<string>();
      for (const form of slot.forms) {
        const svg = figureSvg(withFigureValue(DEFAULT_FIGURE, slot.key, form, 1));
        expect(svg).not.toMatch(/undefined|NaN/);
        seen.add(svg);
      }
      // Jede Form sieht anders aus (bei den Hosen ist ein Kleid nötig, damit alles gleich wäre).
      expect(seen.size, slot.key).toBe(slot.forms.length);
    }
    for (const kind of FIGURE_PETS) expect(figureSvg(withFigureValue(DEFAULT_FIGURE, 'tier', kind, null))).not.toMatch(/undefined|NaN/);
    expect(figureSvg(withFigureValue(DEFAULT_FIGURE, 'tier', 'keins', null))).not.toContain('data-who="pet"');
  });

  it('Kind oder Tier allein', () => {
    const spec = figureFromSeed('Mia');
    expect(figureSvg(spec, { pet: false })).not.toContain('data-who="pet"');
    expect(figureSvg(spec, { person: false })).not.toContain('data-who="person"');
  });

  it('Sticker-Stil: Stanzrand hinter Kind und Tier, mit denselben Gelenken', () => {
    const svg = figureSvg(DEFAULT_FIGURE);
    expect(svg.match(/data-sticker="rand"/g)).toHaveLength(2);
    // Die Schichten für Schatten und Kontur gibt es nur im vollen Rand.
    expect(svg.match(/data-sticker="(kontur|schatten)"/g)?.length ?? 0).toBe(FULL_RIM ? 4 : 0);
    // Alle Schichten und die Zeichnung bewegen sich gemeinsam.
    const layers = FULL_RIM ? 4 : 2;
    for (const bone of ['armL', 'head', 'shinR', 'tail']) expect(svg.match(new RegExp(`data-bone="${bone}"`, 'g'))!.length % layers, bone).toBe(0);
    // Ausgeblendetes (Gegenstände, Effekte, Clip-Gesichter) bekommt keinen Rand.
    expect(svg.match(/data-fx="sterne"/g)).toHaveLength(1);
    expect(figureSvg(DEFAULT_FIGURE, { rim: 1.5 })).not.toBe(svg);
  });

  it('Schlüsselbilder für Web Animations', () => {
    expect(clipKeyframes([{ at: 0 }, { at: 1, rot: -150, y: -4 }])).toEqual([
      { offset: 0, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
      { offset: 1, transform: 'translate(0px, -4px) rotate(-150deg) scale(1, 1)' },
    ]);
  });

  it('die Komponente rendert ein beschriftetes Bild', () => {
    const html = renderToStaticMarkup(<PlayerFigure spec={DEFAULT_FIGURE} view="person" label="Figur von Mia" size={120} />);
    expect(html).toContain('aria-label="Figur von Mia"');
    expect(html).toContain('viewBox="-14 -38 228 308"');
  });

  it('Blick (#1585): Augen in eigener Gruppe, Richtung als CSS-Variablen, ohne Prop nichts gesetzt', () => {
    const svg = figureSvg(DEFAULT_FIGURE);
    expect(svg).toContain('data-gaze="person"');
    expect(svg).toContain('data-gaze="pet"');
    expect(svg).toMatch(/<g data-face="normal"><g transform="[^"]*"><g data-gaze="person"/);
    const looking = renderToStaticMarkup(<PlayerFigure spec={DEFAULT_FIGURE} gaze={{ x: 1, y: -0.5 }} />);
    expect(looking).toContain('--gaze-x:1');
    expect(looking).toContain('--gaze-y:-0.5');
    expect(looking).toContain('--gaze-ms:150ms');
    expect(renderToStaticMarkup(<PlayerFigure spec={DEFAULT_FIGURE} />)).not.toContain('style="--gaze');
    expect(renderToStaticMarkup(<PlayerFigure spec={DEFAULT_FIGURE} gaze={{ x: 9, y: NaN }} />)).toContain('--gaze-x:1;--gaze-y:0;');
  });
});

describe('Gangart an der Figur (#1585, Stufe B)', () => {
  const gait = FIGURE_GAITS.find((g) => g.id === 'gemuetlich')!;

  it('wirkt nur bei Schleifen von Geh- und Lauf-Clips', () => {
    const plain = playedClip('gehen', true)!;
    const shaped = playedClip('gehen', true, gait)!;
    expect(shaped.ms).toBeCloseTo(plain.ms / gait.tempo);
    expect(shaped.loops).toBe(Infinity);
    expect(playedClip('gehen', false, gait)).toEqual(figureClip('gehen'));
    expect(playedClip('jubeln', true, gait)!.ms).toBe(playedClip('jubeln', true)!.ms);
    expect(playedClip('gibt-es-nicht', true, gait)).toBeUndefined();
  });

  it('die Eigenschaft verändert die Zeichnung nicht', () => {
    expect(renderToStaticMarkup(<PlayerFigure spec={DEFAULT_FIGURE} clip="gehen" loop gait={gait} />)).toBe(renderToStaticMarkup(<PlayerFigure spec={DEFAULT_FIGURE} clip="gehen" loop />));
  });
});

describe('Nachschwingen', () => {
  it('einmalige Clips liefern Schlüsselbilder von der letzten Pose in die Ruhe, Schleifen keine', () => {
    const tracks = settleTracks(playedClip('jubeln', false)!);
    for (const frames of Object.values(tracks)) {
      expect(frames!.length).toBeGreaterThan(2);
      expect(frames![0]!.offset).toBe(0);
      expect(frames![frames!.length - 1]!.offset).toBe(1);
      expect(frames![frames!.length - 1]!.transform).toBe('translate(0px, 0px) rotate(0deg) scale(1, 1)');
    }
    expect(settleTracks(playedClip('gehen', true)!)).toEqual({});
  });
});

describe('Sitz- und Fahrzeugart (#1585, Stufe B)', () => {
  it('gibt ohne ausdrücklichen Clip die Bewegung der Art vor', () => {
    expect(mountedClip('stehen', 'sattel')).toBe('reiten');
    expect(mountedClip('stehen', 'boot')).toBe('lenken');
    expect(mountedClip('stehen', 'quatsch')).toBe('sitzen');
  });

  it('lässt einen ausdrücklichen Clip und fehlende Art unberührt', () => {
    expect(mountedClip('jubeln', 'sattel')).toBe('jubeln');
    expect(mountedClip('stehen', undefined)).toBe('stehen');
  });

  it('ändert das Markup ohne mount nicht', () => {
    const spec = figureFromSeed('Anna');
    expect(renderToStaticMarkup(<PlayerFigure spec={spec} />)).toBe(renderToStaticMarkup(<PlayerFigure spec={spec} mount={undefined} />));
    expect(() => renderToStaticMarkup(<PlayerFigure spec={spec} mount="sattel" />)).not.toThrow();
  });
});
