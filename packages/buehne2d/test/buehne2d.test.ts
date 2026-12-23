/// <reference types="vite/client" />
import { Mesh, type MeshLambertMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ACTIONS, ACTION_MS, FIGURE_IDS, MOODS, figurePose, figureSvg } from '../src';
import { buildFigure } from '../src/three';
import type { FigureId, Mood } from '../src/types';

const sources = import.meta.glob<string>('../src/**/*.ts', { query: '?raw', import: 'default', eager: true });
// CSS liefert Vitest leer aus, deshalb direkt von der Platte lesen.
const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string } } }).process.getBuiltinModule('node:fs');
const css = fs.readFileSync(new URL('../src/buehne2d.css', import.meta.url), 'utf8');

/** Kurzbeschreibung aller Netze (Form, Farbe, Lage), um Stimmungen zu vergleichen. */
function signature(id: FigureId, mood: Mood): string {
  const figure = buildFigure(id, mood);
  figure.group.updateMatrixWorld(true);
  const parts: string[] = [];
  figure.group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const at = object.getWorldPosition(new Vector3()).toArray();
    expect(at.every(Number.isFinite)).toBe(true);
    parts.push(`${object.geometry.type}|${(object.material as MeshLambertMaterial).color.getHexString()}|${at.map((v) => v.toFixed(3))}`);
  });
  figure.dispose();
  return parts.join(';');
}

describe('Bühne: Figuren', () => {
  it.each(FIGURE_IDS.flatMap((id) => MOODS.map((mood) => [id, mood] as const)))('%s (%s) entsteht in 2D und 3D', (id, mood) => {
    const svg = figureSvg(id, mood);
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).not.toMatch(/undefined|NaN|\[object|,</);
    expect(svg.match(/<g[ >]/g)?.length).toBe(svg.match(/<\/g>/g)?.length);
    for (const [, names] of svg.matchAll(/class="([^"]*)"/g)) for (const name of names!.split(' ')) expect(name).toMatch(/^bn2-/);
    for (const joint of ['bn2-head', 'bn2-arm-v', 'bn2-rig']) expect(svg).toContain(joint);
    expect(signature(id, mood).split(';').length).toBeGreaterThan(8);
  });

  it.each(FIGURE_IDS)('%s sieht in jeder Stimmung anders aus', (id) => {
    expect(new Set(MOODS.map((mood) => figureSvg(id, mood).replaceAll(`bn2-mood-${mood}`, '').replace(/aria-label="[^"]*"/, ''))).size).toBe(MOODS.length);
    expect(new Set(MOODS.map((mood) => signature(id, mood))).size).toBe(MOODS.length);
  });

  it('weist unbekannte Kennungen ab', () => {
    expect(() => figureSvg('"><script>' as FigureId)).toThrow();
    expect(() => buildFigure('bear', 'x' as Mood)).toThrow();
  });
});

describe('Bühne: Bewegungen', () => {
  it('liefert endliche Stellungen, endet in der Ruhe und bewegt die 3D-Figur', () => {
    for (const action of ACTIONS) {
      for (const ms of [0, ACTION_MS[action] / 4, ACTION_MS[action] + 1]) expect(Object.values(figurePose(action, ms)).every(Number.isFinite)).toBe(true);
    }
    expect(figurePose('act', ACTION_MS.act)).toEqual(figurePose('idle', ACTION_MS.act));
    const figure = buildFigure('crow', 'down');
    const before = figure.head.position.y;
    figure.applyPose(figurePose('act', ACTION_MS.act / 2, 'down'));
    expect(figure.arm.rotation.z).toBeGreaterThan(0);
    figure.applyPose(figurePose('idle', 0, 'down'));
    expect(figure.head.position.y).toBeCloseTo(before);
    figure.dispose();
  });

  it('hat zu jeder Bewegung eine CSS-Regel, nur eigene Klassen und achtet auf reduzierte Bewegung', () => {
    for (const action of ACTIONS.filter((a) => a !== 'idle')) expect(css).toContain(`.bn2-${action} .bn2-rig`);
    expect(css).toContain('prefers-reduced-motion');
    const selectors = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/\.[a-z][\w-]*/g) ?? [];
    expect(selectors.filter((s) => !s.startsWith('.bn2-'))).toEqual([]);
  });
});

describe('Bühne: Haupteingang', () => {
  it('lädt three.js nicht', () => {
    const seen = new Set<string>();
    const queue = ['../src/index.ts'];
    while (queue.length) {
      const file = queue.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      const source = sources[file];
      expect(source, file).toBeDefined();
      for (const [, target] of source!.matchAll(/(?:from\s+|import\s*\(?\s*)['"]([^'"]+)['"]/g)) {
        expect(target).not.toMatch(/^three/);
        if (!target!.startsWith('.')) continue;
        const next = new URL(target!, new URL(file, 'file:///p/test/')).pathname.replace('/p/', '../');
        queue.push(sources[`${next}.ts`] ? `${next}.ts` : `${next}/index.ts`);
      }
    }
    expect(seen.size).toBeGreaterThan(2);
  });
});

describe('Stile der Gegenüber', () => {
  it('zeichnet jedes Gegenüber in jedem Stil und jeder Stimmung eigen', () => {
    const foes = FIGURE_IDS.filter((id) => !['bear', 'fox', 'hare', 'beaver'].includes(id));
    for (const id of foes)
      for (const style of ['kantig', 'wild'] as const) {
        const drawings = MOODS.map((mood) => figureSvg(id, mood, 'idle', style));
        expect(new Set(drawings).size, `${id} ${style}`).toBe(MOODS.length);
        expect(drawings[0]).toContain(`bn2-style-${style}`);
        expect(drawings.join('')).not.toMatch(/NaN|undefined/);
      }
  });
});
