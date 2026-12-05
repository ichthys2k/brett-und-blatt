/**
 * Gemalte Teile für Turmbau (#1364, Manifest `scripts/grafik/manifeste/turmbau-brett.json`, lokal erzeugt mit
 * FLUX.2 [klein] 4B). Fehlt ein Bild, bleibt die gezeichnete Fassung. Gezeigt werden die Bilder nur im Aussehen
 * „Taverne“ (CSS unter `[data-look='tavern']`); im Aussehen „Schlicht“ und bei hohem Kontrast bleibt die Zeichnung.
 */
import type { CSSProperties } from 'react';

const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

export type PartName = 'kulisse' | 'stein-feld' | 'stein-ziegel' | 'stein-marmor' | 'turm-spitze' | 'lager-fahne' | 'mauer' | 'wasser-wellen';

export const partImage = (name: PartName): string | undefined => BILDER[`./bilder/${name}.webp`];

/** Stein je Stufe. */
export const STONE_ART: Record<1 | 2 | 3, PartName> = { 1: 'stein-feld', 2: 'stein-ziegel', 3: 'stein-marmor' };

/** CSS-Variablen für alle vorhandenen Bilder (`--tc-kulisse` usw.); ohne Bild fehlt die Variable, die Zeichnung bleibt. */
export function artVars(): CSSProperties {
  const vars: Record<string, string> = {};
  for (const name of ['kulisse', 'stein-feld', 'stein-ziegel', 'stein-marmor', 'turm-spitze', 'lager-fahne', 'mauer', 'wasser-wellen'] as const) {
    const url = partImage(name);
    if (url) vars[`--tc-${name}`] = `url("${url}")`;
  }
  return vars as CSSProperties;
}
