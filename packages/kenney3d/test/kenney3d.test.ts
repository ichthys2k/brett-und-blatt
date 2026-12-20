/*
 * Kenney-Baukasten (#1851): Manifest gegen Dateien (nur CC0, nichts über 1 MB, keine fehlenden oder überzähligen Modelle,
 * erzeugte URL-Liste aktuell) und die reine Box-Rechnung für Kollision.
 */
import { describe, expect, it } from 'vitest';
import {
  KENNEY_MANIFEST,
  boxCenterSize,
  groupPlacements,
  groupPlacementsByCell,
  hasKenneyModel,
  kenneyModelBox,
  mergeBoxesAlongX,
  placementBox,
  rotateBoxY,
  unionBox,
  type KenneyBox,
} from '../src/light';
import { KENNEY_URLS } from '../src/urls';

type Dirent = { name: string; isDirectory(): boolean };
type Fs = {
  readdirSync(path: URL, options: { withFileTypes: true }): Dirent[];
  statSync(path: URL): { size: number };
  existsSync(path: URL): boolean;
  readFileSync(path: URL): Uint8Array;
};
const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): Fs } }).process.getBuiltinModule('node:fs');
const kitsDir = new URL('../src/kits/', import.meta.url);
const MAX_BYTES = 1024 * 1024;

function walk(dir: URL, prefix = ''): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...walk(new URL(`${e.name}/`, dir), `${prefix}${e.name}/`));
    else out.push(`${prefix}${e.name}`);
  }
  return out;
}

describe('Kenney-Manifest gegen Dateien', () => {
  const slugs = Object.keys(KENNEY_MANIFEST.kits);

  it('kennt mindestens das Platformer Kit', () => {
    expect(slugs).toContain('platformer-kit');
    expect(Object.keys(KENNEY_MANIFEST.kits['platformer-kit']!.models).length).toBeGreaterThan(100);
  });

  it('jedes Paket ist CC0 mit Quelle bei kenney.nl und Abrufdatum', () => {
    for (const slug of slugs) {
      const kit = KENNEY_MANIFEST.kits[slug]!;
      expect(kit.license, slug).toBe('CC0-1.0');
      expect(kit.source, slug).toBe(`https://kenney.nl/assets/${slug}`);
      expect(kit.retrieved, slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(kit.author).toMatch(/Kenney/);
    }
  });

  it('Ordner und Manifest stimmen überein: keine fehlenden, keine überzähligen Dateien, nichts über 1 MB', () => {
    const dirs = fs.readdirSync(kitsDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    expect(dirs.sort()).toEqual([...slugs].sort());
    for (const slug of slugs) {
      const kit = KENNEY_MANIFEST.kits[slug]!;
      const files = walk(new URL(`${slug}/`, kitsDir));
      const expected = [...Object.keys(kit.models).map((m) => `${m}.glb`), ...kit.textures];
      expect(files.sort(), slug).toEqual(expected.sort());
      for (const f of files) {
        const size = fs.statSync(new URL(`${slug}/${f}`, kitsDir)).size;
        expect(size, `${slug}/${f}`).toBeLessThanOrEqual(MAX_BYTES);
      }
      for (const [name, m] of Object.entries(kit.models)) {
        expect(fs.statSync(new URL(`${slug}/${name}.glb`, kitsDir)).size, name).toBe(m.bytes);
        for (let k = 0; k < 3; k += 1) expect(m.max[k]!, name).toBeGreaterThanOrEqual(m.min[k]!);
      }
    }
  });

  it('die erzeugte URL-Liste nennt genau die Modelle und Texturen des Manifests', () => {
    expect(Object.keys(KENNEY_URLS).sort()).toEqual([...slugs].sort());
    for (const slug of slugs) {
      const kit = KENNEY_MANIFEST.kits[slug]!;
      expect(Object.keys(KENNEY_URLS[slug]!.models).sort()).toEqual(Object.keys(kit.models).sort());
      expect(Object.keys(KENNEY_URLS[slug]!.textures).sort()).toEqual([...kit.textures].sort());
      for (const [name, href] of Object.entries(KENNEY_URLS[slug]!.models)) expect(href.endsWith(`/kits/${slug}/${name}.glb`)).toBe(true);
    }
  });

  it('jede GLB verweist nur auf Texturen, die daneben liegen', () => {
    for (const slug of slugs) {
      const kit = KENNEY_MANIFEST.kits[slug]!;
      for (const name of Object.keys(kit.models)) {
        const buf = fs.readFileSync(new URL(`${slug}/${name}.glb`, kitsDir));
        const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
        expect(view.getUint32(0, true), name).toBe(0x46546c67);
        const len = view.getUint32(12, true);
        const json = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + len))) as { images?: { uri?: string }[] };
        for (const img of json.images ?? []) {
          if (img.uri && !img.uri.startsWith('data:')) expect(kit.textures, `${name}: ${img.uri}`).toContain(decodeURIComponent(img.uri));
        }
      }
    }
  });
});

describe('Box-Rechnung', () => {
  const box: KenneyBox = { min: [-1, 0, -2], max: [3, 1, 4] };

  it('dreht wie three.js um die Hochachse (90° bildet x auf −z ab)', () => {
    expect(rotateBoxY(box, 0)).toEqual(box);
    expect(rotateBoxY(box, 90)).toEqual({ min: [-2, 0, -3], max: [4, 1, 1] });
    expect(rotateBoxY(box, 180)).toEqual({ min: [-3, 0, -4], max: [1, 1, 2] });
    expect(rotateBoxY(box, 270)).toEqual({ min: [-4, 0, -1], max: [2, 1, 3] });
  });

  it('Platzierung: skalieren, drehen, verschieben', () => {
    const p = { kit: 'platformer-kit', model: 'block-grass-large', pos: [10, 2, 0] as const, scale: 2 };
    const m = kenneyModelBox(p);
    const w = placementBox(p);
    expect(w.min[1]).toBeCloseTo(2 + m.min[1] * 2);
    expect(w.max[1]).toBeCloseTo(2 + m.max[1] * 2);
    expect(w.max[0] - w.min[0]).toBeCloseTo((m.max[0] - m.min[0]) * 2);
    const tall = placementBox({ ...p, scale: [1, 3, 1], rotY: 90 });
    expect(tall.max[1] - tall.min[1]).toBeCloseTo((m.max[1] - m.min[1]) * 3);
  });

  it('unbekannte Teile fallen auf', () => {
    expect(hasKenneyModel({ kit: 'platformer-kit', model: 'gibt-es-nicht' })).toBe(false);
    expect(() => kenneyModelBox({ kit: 'nirgends', model: 'x' })).toThrow();
  });

  it('fasst eine Reihe gleich hoher Blöcke zu einem Collider zusammen, Stufen bleiben getrennt', () => {
    const row: KenneyBox[] = [
      { min: [0, 0, -1], max: [2, 1, 1] },
      { min: [4, 0, -1], max: [6, 1, 1] },
      { min: [1.9, 0, -1], max: [4.1, 1, 1] },
      { min: [6, 0, -1], max: [8, 2, 1] },
      { min: [10, 0, -1], max: [12, 1, 1] },
    ];
    const merged = mergeBoxesAlongX(row);
    expect(merged).toEqual([
      { min: [0, 0, -1], max: [6, 1, 1] },
      { min: [6, 0, -1], max: [8, 2, 1] },
      { min: [10, 0, -1], max: [12, 1, 1] },
    ]);
    expect(boxCenterSize(merged[0]!)).toEqual({ center: [3, 0.5, 0], size: [6, 1, 2] });
    expect(unionBox(merged)).toEqual({ min: [0, 0, -1], max: [12, 2, 1] });
    expect(unionBox([])).toBeNull();
  });

  it('gruppiert Platzierungen je Modell für die Instanzierung', () => {
    const a = { kit: 'k', model: 'a', pos: [0, 0, 0] as const };
    const b = { kit: 'k', model: 'b', pos: [0, 0, 0] as const };
    const g = groupPlacements([a, b, a]);
    expect([...g.keys()]).toEqual(['k/a', 'k/b']);
    expect(g.get('k/a')!.length).toBe(2);
  });
});

describe('Rasterzellen für den zusammengefassten Renderer (K4)', () => {
  it('teilt Platzierungen nach Lage in Zellen, auch im Negativen', () => {
    const p = (x: number, z: number) => ({ kit: 'fantasy-town', model: 'lantern', pos: [x, 0, z] as [number, number, number] });
    const cells = groupPlacementsByCell([p(1, 1), p(31.9, 0), p(32, 0), p(-0.1, 5)], 32);
    const keys = cells.map((c) => `${c.key}:${c.list.length}`).sort();
    expect(keys).toEqual(['-1,0:1', '0,0:2', '1,0:1']);
  });
});
