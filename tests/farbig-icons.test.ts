/** Farbige Mini-Icons, Variante A (#1910): alle 68 Motive aus #1909, sauberes SVG im 32er-Raster, klein genug. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_ICON_STYLE, ICON_STYLES, ITEM_ICONS, STYLE_AVAILABLE, availableIconStyles, hasItemIcon, hasItemIconIn, itemIconLabel, itemIconUrl, parseIconStyle } from '../packages/ui/src/icons/farbig';

type Fs = { readdirSync(path: URL): string[]; readFileSync(path: URL, enc: 'utf8'): string; statSync(path: URL): { size: number } };
const { readdirSync, readFileSync, statSync } = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): Fs } }).process.getBuiltinModule('node:fs');
const DIR = new URL('../packages/ui/src/icons/farbig/', import.meta.url);
const DIR_AUFKLEBER = new URL('../packages/ui/src/icons/farbig-aufkleber/', import.meta.url);

/** Verbindliche Motivliste aus #1909 (Kennung = Dateiname). */
const MOTIVE = [
  'holz', 'stein', 'erde', 'lehm', 'sand', 'wasser', 'eis', 'kristall', 'erz', 'kupfer', 'gold', 'kohle', 'wolle', 'faser', 'samen', 'blume', 'blatt', 'pilz',
  'brezel', 'brezel-gold', 'brot', 'apfel', 'beere', 'weizen', 'mehl', 'milch', 'ei', 'honig', 'karotte',
  'planken', 'backstein', 'fachwerk', 'dach', 'glas', 'seil', 'nagel', 'zahnrad', 'barren', 'leiter', 'foerderband', 'sprungpilz', 'rasen',
  'hammer', 'spitzhacke', 'schaufel', 'saege', 'giesskanne', 'pinsel', 'laterne', 'kompass',
  'beutel', 'korb', 'kiste', 'truhe', 'fass',
  'muenze', 'herz', 'energie', 'ausdauer', 'stern',
  'befehl-sammeln', 'befehl-bringen', 'befehl-hingehen', 'befehl-warten', 'befehl-folgen', 'befehl-bauen', 'befehl-abreissen', 'befehl-sammelpunkt',
];

describe('farbige Mini-Icons (#1910)', () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4)).sort();

  it('Katalog, Dateien und Motivliste stimmen überein (68 Motive)', () => {
    expect(MOTIVE).toHaveLength(68);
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

  it('Symbolstile: jeder verfügbare Stil hat zu jedem Namen eine Datei, B Comic folgt', () => {
    expect(DEFAULT_ICON_STYLE).toBe('a-gezeichnet');
    for (const style of ICON_STYLES) {
      if (!STYLE_AVAILABLE[style]) continue;
      for (const name of MOTIVE) {
        expect(hasItemIconIn(name, style), `${style}/${name}`).toBe(true);
        expect(itemIconUrl(name, style), `${style}/${name}`).toBeTruthy();
      }
    }
    expect(availableIconStyles()).toEqual(ICON_STYLES.filter((s) => STYLE_AVAILABLE[s]));
    // Ohne Stilangabe gilt der bisherige Stil; Aufkleber sind eigene Adressen.
    expect(itemIconUrl('holz')).toBe(itemIconUrl('holz', 'a-gezeichnet'));
    expect(itemIconUrl('holz', 'a-aufkleber')).not.toBe(itemIconUrl('holz'));
    // B Comic fällt zurück, solange Bilder fehlen.
    if (!hasItemIconIn('holz', 'b-comic')) expect(itemIconUrl('holz', 'b-comic')).toBe(itemIconUrl('holz', 'a-aufkleber'));
  });

  it('gespeicherter Stil: Unbekanntes und nicht verfügbare Stile fallen auf den Standard', () => {
    expect(parseIconStyle('a-aufkleber')).toBe('a-aufkleber');
    expect(parseIconStyle('quatsch')).toBe(DEFAULT_ICON_STYLE);
    expect(parseIconStyle(null)).toBe(DEFAULT_ICON_STYLE);
    if (!STYLE_AVAILABLE['b-comic']) expect(parseIconStyle('b-comic')).toBe(DEFAULT_ICON_STYLE);
  });

  describe('A Aufkleber', () => {
    const aufkleber = readdirSync(DIR_AUFKLEBER).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4)).sort();
    it('genau die 68 Motive', () => expect(aufkleber).toEqual([...MOTIVE].sort()));
    for (const name of MOTIVE) {
      it(`${name}.svg: Rand-Filter, 32er-Raster, ohne Fremdbezüge, unter 3 KB`, () => {
        const path = new URL(`${name}.svg`, DIR_AUFKLEBER);
        const svg = readFileSync(path, 'utf8');
        expect(statSync(path).size).toBeLessThan(3 * 1024);
        expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"')).toBe(true);
        expect(svg).toContain('flood-color="#fbf5e6"');
        expect(svg).not.toMatch(/<text|<tspan|font-family|<image|<script|<foreignObject|<metadata|c2pa/i);
        expect(svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:|data:/);
      });
    }
  });
});
