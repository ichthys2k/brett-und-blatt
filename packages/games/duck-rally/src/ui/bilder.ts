/**
 * Gemalte Teile für die Enten-Rallye (#786, Manifest `scripts/grafik/manifeste/enten-rallye-brett.json`).
 * Fehlt ein Bild, bleibt die gezeichnete Fassung. Gezeigt werden die Bilder nur im Aussehen „Taverne“
 * (CSS unter `[data-look='tavern']`); im Aussehen „Schlicht“ und bei hohem Kontrast bleibt der gezeichnete Fluss.
 */
import type { CSSProperties } from 'react';

const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

export type PartName = 'fluss-wasser' | 'ufer-stein' | 'ziel-boje' | 'start-bruecke';

/** Gemalte Gummienten, je Entenfarbe (`DUCK_COLORS` in index.tsx) ein Bild; fehlt eines, bleibt die gezeichnete Ente. */
export const DUCK_ART_NAMES = ['ente-gelb', 'ente-rot', 'ente-blau', 'ente-gruen', 'ente-violett', 'ente-orange', 'ente-tuerkis', 'ente-pink'] as const;

export const duckImage = (index: number): string | undefined => BILDER[`./bilder/${DUCK_ART_NAMES[index % DUCK_ART_NAMES.length]}.webp`];

export const partImage = (name: PartName): string | undefined => BILDER[`./bilder/${name}.webp`];

/** Klassen und CSS-Variablen für Wasser und Ufer am Fluss; ohne Bild bleibt beides weg. */
export function riverArt(): { className: string; style: CSSProperties } {
  const classes: string[] = [];
  const style: Record<string, string> = {};
  const water = partImage('fluss-wasser');
  if (water) {
    classes.push('dr-art-water');
    style['--dr-water'] = `url("${water}")`;
  }
  const bank = partImage('ufer-stein');
  if (bank) {
    classes.push('dr-art-bank');
    style['--dr-bank'] = `url("${bank}")`;
  }
  return { className: classes.join(' '), style: style as CSSProperties };
}
