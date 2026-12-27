import { describe, expect, it } from 'vitest';

/** G9 (#318): Zu jedem Spielteil von Grafschaft, Marktstände und Rübenacker gibt es sein gemaltes Bild. */
type Fs = { readdirSync(path: URL): string[] };
const { readdirSync } = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): Fs } }).process.getBuiltinModule('node:fs');
const dir = (path: string) => readdirSync(new URL(`../packages/games/${path}/`, import.meta.url)).sort();

describe('Gemalte Spielteile (G9, #318)', () => {
  it('Grafschaft: sechs Landschaften und zwanzig Hofaufträge', () => {
    expect(dir('grafschaft/src/ui/land')).toEqual(['field', 'forest', 'meadow', 'mountain', 'pond', 'village'].map((n) => `${n}.webp`));
    expect(dir('grafschaft/src/ui/auftraege')).toEqual(Array.from({ length: 20 }, (_, i) => `bub-grafschaft-q${i + 1}.webp`).sort());
  });

  it('Marktstände: vier Waren', () => {
    expect(dir('market-stalls/src/ui/waren')).toEqual(['apples', 'bread', 'cheese', 'fish'].map((n) => `bub-marktstaende-${n}.webp`));
  });

  it('Rübenacker: fünf Karten, acht Teile und die Ebenen des Bretts', () => {
    expect(dir('turnip-patch/src/ui/karten')).toEqual(['1', '2', '3', 'drehen', 'maulwurf'].map((n) => `bub-ruebenacker-karte-${n}.webp`));
    expect(dir('turnip-patch/src/ui/brett')).toEqual(
      ['acker', 'blumen', 'feld', 'giesskanne', 'kohlkopf', 'loch', 'lochrand', 'scheibe', 'schubkarre', 'vogelscheuche'].map((n) => `${n}.webp`),
    );
    // Die Hasen stehen als Sticker auf dem Feld; die gemalten in vier Farben nutzt Maulwurfsgänge.
    expect(dir('turnip-patch/src/ui/teile')).toEqual(
      ['erdhuegel', 'hase-blau', 'hase-gelb', 'hase-gruen', 'hase-rot', 'maulwurf', 'ruebe', 'zaunpfahl'].map((n) => `${n}.webp`),
    );
  });
});
