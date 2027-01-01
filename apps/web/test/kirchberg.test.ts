/** Die Kirche in der neuen Stadt (Standard, nicht mit `stadt=alt`): Platz leer, bis das Großprojekt wächst; der Stand bleibt unangetastet. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { PROJECTS, newProject } from '@brett-und-blatt/fabrik-gelaende/projects';
import { WARE, type WareKey } from '@brett-und-blatt/fabrik';
import { churchProgress, churchSolids, sitePicture } from '../src/console/fabrikGelaende/cityChurch';

const at = (hash: string): void => void vi.stubGlobal('location', { hash });
afterEach(() => vi.unstubAllGlobals());

/** Ein Bauplatz mit Kirche, deren erste `sections` Abschnitte beliefert sind. */
function hill(sections: number): Hill {
  const delivered: number[] = Array.from({ length: 200 }, () => 0);
  const project = newProject('church', { x: 4, y: 4, turn: 0 }, delivered);
  for (const { needs } of PROJECTS.church.sections.slice(0, sections)) {
    for (const [key, n] of Object.entries(needs) as [WareKey, number][]) delivered[WARE[key]]! += n;
  }
  return { project, site: { delivered, heights: [] }, area: { side: 96 } } as unknown as Hill;
}

const bare = { project: null, site: { delivered: [] } } as unknown as Hill;

describe('Kirchberg', () => {
  it('bleibt leer ohne Großprojekt und zeigt sonst den weitesten Bau', () => {
    expect(churchProgress([bare])).toBeNull();
    expect(churchProgress([hill(1), bare, hill(3)])!.section).toBe(3);
  });

  it('nimmt der Baustelle das Gebäude nur mit Großprojekt und in der neuen Stadt ab', () => {
    at('#/welt/mutschelbach?fabrik=1');
    expect(sitePicture(hill(2))).toBeNull();
    at('#/welt/mutschelbach?fabrik=1&grossprojekt=1&stadt=alt');
    expect(sitePicture(hill(2))!.progress.section).toBe(2);
    expect(churchSolids([hill(2)])).toEqual([]);
    at('#/welt/mutschelbach?fabrik=1&grossprojekt=1&stadt=neu');
    expect(churchSolids([hill(2)]).map((c) => c.id)).toEqual(['kirche-langhaus']);
    at('#/welt/mutschelbach?fabrik=1&grossprojekt=1');
    const h = hill(2);
    expect(sitePicture(h)!.progress.parts.every((p) => p === 0)).toBe(true);
    expect(churchSolids([h]).map((c) => c.id)).toEqual(['kirche-langhaus']);
    expect(churchSolids([hill(3)]).map((c) => c.id)).toEqual(['kirche-langhaus', 'kirche-turm']);
    expect(h.project!.kind).toBe('church');
  });
});
