/** Farbige Mini-Icons, Variante A (#1910): die 68 Motive aus #1909 und die Axt (#2577), sauberes SVG im 32er-Raster, klein genug. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_ITEM_ICON_SET, ITEM_ICONS, getItemIconSet, hasItemIcon, isItemIconSet, itemIconLabel, itemIconTier, itemIconUrl } from '../packages/ui/src/icons/farbig';

type Fs = { readdirSync(path: URL): string[]; readFileSync(path: URL, enc: 'utf8'): string; statSync(path: URL): { size: number } };
const { readdirSync, readFileSync, statSync } = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): Fs } }).process.getBuiltinModule('node:fs');
const DIR = new URL('../packages/ui/src/icons/farbig/', import.meta.url);

/** Verbindliche Motivliste aus #1909 (Kennung = Dateiname). */
const MOTIVE = [
  'holz', 'stein', 'erde', 'lehm', 'sand', 'wasser', 'eis', 'kristall', 'erz', 'kupfer', 'gold', 'kohle', 'wolle', 'faser', 'samen', 'blume', 'blatt', 'pilz',
  'brezel', 'brezel-gold', 'brot', 'apfel', 'beere', 'weizen', 'mehl', 'milch', 'ei', 'honig', 'karotte',
  'planken', 'backstein', 'fachwerk', 'dach', 'glas', 'seil', 'nagel', 'zahnrad', 'barren', 'leiter', 'foerderband', 'sprungpilz', 'rasen',
  'hammer', 'spitzhacke', 'axt', 'schaufel', 'saege', 'giesskanne', 'pinsel', 'laterne', 'kompass',
  'beutel', 'korb', 'kiste', 'truhe', 'fass',
  'muenze', 'herz', 'energie', 'ausdauer', 'stern',
  'befehl-sammeln', 'befehl-bringen', 'befehl-hingehen', 'befehl-warten', 'befehl-folgen', 'befehl-bauen', 'befehl-abreissen', 'befehl-sammelpunkt',
];

describe('farbige Mini-Icons (#1910)', () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4)).sort();

  it('Katalog, Dateien und Motivliste stimmen überein (69 Motive)', () => {
    expect(MOTIVE).toHaveLength(69);
    expect(Object.keys(ITEM_ICONS)).toEqual(MOTIVE);
    expect(files).toEqual([...MOTIVE].sort());
  });

  it('jeder Eintrag hat einen deutschen Namen und eine Adresse', () => {
    for (const name of MOTIVE) {
      expect(hasItemIcon(name)).toBe(true);
      expect(itemIconLabel(name)?.trim(), name).toBeTruthy();
      expect(itemIconUrl(name), name).toBeTruthy();
    }
    expect(itemIconUrl('gibt-es-nicht')).toBeUndefined();
    expect(hasItemIcon('toString')).toBe(false);
  });

  for (const name of MOTIVE) {
    it(`${name}.svg: 32er-Raster, ohne Schrift und Fremdbezüge, unter 3 KB`, () => {
      const path = new URL(`${name}.svg`, DIR);
      const svg = readFileSync(path, 'utf8');
      expect(statSync(path).size).toBeLessThan(3 * 1024);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"')).toBe(true);
      expect(svg).not.toMatch(/<text|<tspan|font-family|@font-face|<image|<script|<foreignObject/i);
      // Bezüge nur innerhalb der Datei (#id), keine Adressen nach außen.
      for (const m of svg.matchAll(/(?:href|src)="([^"]*)"/g)) expect(m[1], name).toMatch(/^#/);
      for (const m of svg.matchAll(/url\(([^)]*)\)/g)) expect(m[1], name).toMatch(/^#/);
      expect(svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:|data:/);
    });
  }
});

describe('Symbolsätze (#1909)', () => {
  const BILDER = new URL('../packages/ui/src/icons/farbig-b/', import.meta.url);
  const STUFEN = ['k16', 'k32', 'k96'] as const;

  it('Stufe richtet sich nach der Anzeigegröße', () => {
    expect([undefined, 12, 16, 20, 24, 40, 48, 128].map((s) => itemIconTier(s))).toEqual(['k96', 'k16', 'k16', 'k16', 'k32', 'k32', 'k96', 'k96']);
  });

  it('beide Sätze liefern für jedes Motiv eine Adresse, der Satz B in jeder Stufe', () => {
    for (const name of MOTIVE) {
      expect(itemIconUrl(name, undefined, 'a-aufkleber'), name).toMatch(/\.svg/);
      for (const size of [16, 32, 96]) expect(itemIconUrl(name, size, 'b-comic'), `${name} ${size}`).toMatch(/\.webp/);
    }
    expect(itemIconUrl('gibt-es-nicht', 32, 'b-comic')).toBeUndefined();
  });

  it('Satz B: je Stufe genau die 69 Motive, jede Datei klein', () => {
    for (const stufe of STUFEN) {
      const dir = new URL(`${stufe}/`, BILDER);
      const dateien = readdirSync(dir).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)).sort();
      expect(dateien, stufe).toEqual([...MOTIVE].sort());
      for (const name of MOTIVE) expect(statSync(new URL(`${name}.webp`, dir)).size, `${stufe}/${name}`).toBeLessThan(20 * 1024);
    }
  });

  it('unbekannte Sätze fallen auf den Standard zurück', () => {
    expect(isItemIconSet('b-comic')).toBe(true);
    expect(isItemIconSet('x')).toBe(false);
    expect(getItemIconSet()).toBe(DEFAULT_ITEM_ICON_SET);
    expect(DEFAULT_ITEM_ICON_SET).toBe('a-aufkleber');
  });
});
