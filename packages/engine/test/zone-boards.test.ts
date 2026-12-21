import { describe, expect, it } from 'vitest';
import {
  FIGURE_HELP,
  figureAlt,
  figureFileName,
  figureFromFileName,
  figureMediaSvg,
  figureSvg,
  parseFigure,
  parseOcclusion,
  zoneAnchors,
  zoneAt,
  zoneBoard,
  zoneBoardOfImage,
  zoneCount,
  zoneLeaders,
  zoneShapes,
  ZONE_BOARDS,
} from '../src';

/* Bildtafeln der Lernart „Bild-Hotspot“ (#2012). */

const names = Object.keys(ZONE_BOARDS);

describe('Bildtafeln', () => {
  it('es gibt die Pflanzenzelle mit sechs und die Tierzelle mit vier Zonen', () => {
    expect(names).toEqual(expect.arrayContaining(['pflanzenzelle', 'tierzelle']));
    expect(zoneCount('pflanzenzelle')).toBe(6);
    expect(zoneCount('tierzelle')).toBe(4);
    expect(zoneCount('gibtsnicht')).toBe(0);
    expect(zoneBoard('constructor')).toBeUndefined();
    expect(zoneBoardOfImage('figur:pflanzenzelle(3)')).toBe('pflanzenzelle');
    expect(zoneBoardOfImage('figur:uhr(3; 45)')).toBeNull();
    expect(zoneBoardOfImage('figur:constructor()')).toBeNull();
  });

  it.each(names)('%s: 4 bis 12 Zonen mit lückenlosen Nummern, eine Form je Nummer', (name) => {
    const shapes = zoneShapes(name);
    expect(shapes.length).toBeGreaterThanOrEqual(4);
    // Das Periodensystem (#2006) hat viele kleine Felder (`dense`).
    expect(shapes.length).toBeLessThanOrEqual(ZONE_BOARDS[name]!.dense ? 30 : 12);
    expect(shapes.map((s) => s.n)).toEqual(shapes.map((_, i) => i + 1));
    expect(parseOcclusion(ZONE_BOARDS[name]!.occlusion)).toHaveLength(shapes.length);
    expect(ZONE_BOARDS[name]!.occlusion.match(/\{\{c\d+::/g)).toHaveLength(shapes.length);
  });

  it.each(names)('%s: keine Schrift im Grundkörper, Name nur Kleinbuchstaben', (name) => {
    expect(ZONE_BOARDS[name]!.body).not.toContain('<text');
    expect(name).toMatch(/^[a-z]+$/);
    // nur Linien, Formen und Farben der Figuren
    expect(ZONE_BOARDS[name]!.body).not.toMatch(/<script|<image|href=/);
  });

  it.each(names)('%s: Zonen und Anker liegen im Bild und die Anker sind bei 320 px Breite mindestens 44 px auseinander (dichte Tafeln 24 px)', (name) => {
    const board = ZONE_BOARDS[name]!;
    const anchors = zoneAnchors(name);
    const pixels = Object.values(anchors).map(([x, y]) => [x * 320, y * ((320 * board.h) / board.w)] as const);
    for (const [x, y] of Object.values(anchors)) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(1);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(1);
    }
    for (let i = 0; i < pixels.length; i++)
      for (let j = i + 1; j < pixels.length; j++) expect(Math.hypot(pixels[i]![0] - pixels[j]![0], pixels[i]![1] - pixels[j]![1]), `${i + 1}–${j + 1}`).toBeGreaterThanOrEqual(board.dense ? 24 : 44);
    for (const s of zoneShapes(name)) {
      const probe = zoneAt([s], ...(anchors[s.n] as [number, number]), 0);
      // der Anker darf außerhalb liegen (dünne Zonen), die Mitte der Form liegt immer in der Zone
      const [cx, cy] = s.kind === 'rect' ? [s.left + s.width / 2, s.top + s.height / 2] : s.kind === 'ellipse' ? [s.left + s.rx, s.top + s.ry] : [0, 0];
      if (s.kind !== 'polygon') expect(zoneAt([s], cx, cy)).toBe(s.n);
      expect(probe === null || probe === s.n).toBe(true);
    }
  });

  it.each(names)('%s: figureSvg und figureAlt für (), (0) und (n)', (name) => {
    const k = zoneCount(name);
    const label = ZONE_BOARDS[name]!.label;
    const plain = figureSvg(`figur:${name}()`)!;
    expect(plain).toContain('<svg');
    expect(plain).not.toContain('<text');
    expect(figureAlt(`figur:${name}()`)).toBe(label);
    const all = figureSvg(`figur:${name}(0)`)!;
    expect(all.match(/<text/g)).toHaveLength(k);
    expect(figureAlt(`figur:${name}(0)`)).toBe(`${label} mit Teilen 1 bis ${k}`);
    for (let n = 1; n <= k; n++) {
      const marked = figureSvg(`figur:${name}(${n})`)!;
      expect(marked).toContain('stroke-dasharray');
      expect(marked).not.toContain('<text');
      expect(figureAlt(`figur:${name}(${n})`)).toBe(`${label}, Teil ${n} markiert`);
    }
    expect(figureMediaSvg(figureFileName(`figur:${name}(1)`)!)).toContain('<svg');
  });

  it.each(names)('%s: Teil k + 1, negative und gebrochene Teile sind ungültig', (name) => {
    const k = zoneCount(name);
    expect(parseFigure(`figur:${name}(${k + 1})`)).toBeNull();
    expect(parseFigure(`figur:${name}(-1)`)).toBeNull();
    expect(parseFigure(`figur:${name}(1.5)`)).toBeNull();
    expect(parseFigure(`figur:${name}(1; 2)`)).toBeNull();
    expect(figureSvg(`figur:${name}(${k + 1})`)).toBeNull();
    expect(figureAlt(`figur:${name}(${k + 1})`)).toBe('');
  });

  it.each(names)('%s: Dateiname und Rückweg', (name) => {
    expect(figureFileName(`figur:${name}()`)).toBe(`figur-${name}.svg`);
    expect(figureFromFileName(`figur-${name}.svg`)).toBe(`figur:${name}()`);
    expect(figureFileName(`figur:${name}(0)`)).toBe(`figur-${name}-0.svg`);
    expect(figureFromFileName(`figur-${name}-0.svg`)).toBe(`figur:${name}(0)`);
    expect(figureFromFileName(`figur-${name}-3.svg`)).toBe(`figur:${name}(3)`);
    expect(figureFromFileName(`figur-${name}-99.svg`)).toBeNull();
  });

  it('Führungslinien: jeder Zielpunkt liegt in seiner Zone, und ein Tippen dorthin trifft genau sie', () => {
    let targets = 0;
    for (const name of names) {
      const shapes = zoneShapes(name);
      for (const [key, [x, y]] of Object.entries(ZONE_BOARDS[name]!.targets ?? {})) {
        targets++;
        expect(zoneAt(shapes, x, y), `${name} ${key}`).toBe(Number(key));
      }
      const all = figureSvg(`figur:${name}(0)`)!;
      expect(all.includes(zoneLeaders(name)), name).toBe(true);
    }
    expect(targets).toBeGreaterThan(150);
    expect(zoneLeaders('pflanzenzelle')).toBe('');
    expect(zoneLeaders('gibtsnicht')).toBe('');
  });

  it('die Hilfe nennt die Tafeln', () => {
    expect(FIGURE_HELP.map((f) => f.name)).toEqual(expect.arrayContaining(names));
  });

  it.each(names)('%s: der Pfeil auf eine markierte Zone wird nie abgeschnitten', (name) => {
    const { w, h } = ZONE_BOARDS[name]!;
    for (let n = 1; n <= zoneCount(name); n++) {
      const svg = figureSvg(`figur:${name}(${n})`)!;
      const m = [...svg.matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)"[^>]*stroke-width="7" stroke-linecap="round"\/>.*?<polygon points="([^"]+)"/g)].at(-1)!;
      const points = [[Number(m[1]), Number(m[2]), 3.5], ...m[3]!.split(' ').map((p) => [...p.split(',').map(Number), 0.75])] as [number, number, number][];
      for (const [x, y, r] of points) {
        expect(Math.min(x, y) - r, `${name}(${n})`).toBeGreaterThanOrEqual(0);
        expect(Math.max(x + r - w, y + r - h), `${name}(${n})`).toBeLessThanOrEqual(0);
      }
    }
  });
});
