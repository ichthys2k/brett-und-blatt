/**
 * Gemalte Teile für Drachentürme (#786, Manifest `scripts/grafik/manifeste/drachentuerme-brett.json`).
 * Fehlt ein Bild, bleibt die gezeichnete Fassung. Gezeigt werden die Bilder nur im Aussehen „Taverne“
 * (CSS unter `[data-look='tavern']`); im Aussehen „Schlicht“ und bei hohem Kontrast bleibt das gezeichnete Brett.
 */
import type { CSSProperties } from 'react';

const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

export type PartName = 'kachel-relief' | 'turm-schwarz' | 'turm-gold' | 'ecke-drache';

export const partImage = (name: PartName): string | undefined => BILDER[`./bilder/${name}.webp`];

/**
 * CSS-Variablen und Klassen für die vorhandenen Bilder. Die Klasse schaltet die gemalte Ebene ein,
 * die Variable trägt die Adresse; ohne Bild bleibt beides weg.
 */
export function artStyle(): { className: string; style: CSSProperties } {
  const classes: string[] = [];
  const style: Record<string, string> = {};
  const add = (name: PartName, cls: string, variable: string) => {
    const src = partImage(name);
    if (!src) return;
    classes.push(cls);
    style[variable] = `url("${src}")`;
  };
  add('kachel-relief', 'dt-art-relief', '--dt-relief');
  add('turm-schwarz', 'dt-art-black', '--dt-tower-black');
  add('turm-gold', 'dt-art-gold', '--dt-tower-gold');
  return { className: classes.join(' '), style: style as CSSProperties };
}
