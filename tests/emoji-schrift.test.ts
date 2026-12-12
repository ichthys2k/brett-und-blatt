/*
 * Die Emoji-Schrift (Vorhaben #1520) deckt genau die Emoji ab, die der Symbol-Katalog ersetzt. Ändert sich Katalog oder
 * Sprite, muss `node scripts/emoji-schrift/bauen.mjs` neu laufen und das Ergebnis mit eingecheckt werden.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error Skript ohne Typen
import { leseKatalog, zeichenListe } from '../scripts/emoji-schrift/bauen.mjs';

const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string } } }).process.getBuiltinModule('node:fs');
const readFileSync = fs.readFileSync;
const ordner = new URL('../apps/web/src/assets/schrift/', import.meta.url);

describe('Emoji-Schrift', () => {
  it('ist so aktuell wie der Symbol-Katalog', () => {
    const erwartet = [...(zeichenListe(leseKatalog()) as Map<number, string>).keys()].sort((a, b) => a - b);
    const gebaut = (JSON.parse(readFileSync(new URL('bub-emoji.json', ordner), 'utf8')) as { zeichen: number[] }).zeichen;
    expect(gebaut, 'Schrift neu bauen: node scripts/emoji-schrift/bauen.mjs').toEqual(erwartet);
  });

  it('die CSS-Datei nennt jedes Zeichen im unicode-range', () => {
    const css = readFileSync(new URL('bub-emoji.css', ordner), 'utf8');
    const gebaut = (JSON.parse(readFileSync(new URL('bub-emoji.json', ordner), 'utf8')) as { zeichen: number[] }).zeichen;
    for (const punkt of gebaut) expect(css).toContain(`U+${punkt.toString(16).toUpperCase()}`);
  });
});
