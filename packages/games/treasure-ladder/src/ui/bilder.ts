/**
 * Gemalte Teile für die Schatzleiter (#769): Turm, Truhen, Taler, Joker, Sicherheitsstufe und Wirtin. Fehlt ein
 * Bild, bleibt die gezeichnete Fassung (Emoji, Text); gezeigt werden die Bilder nur im Aussehen „Taverne“
 * (CSS `sl-art`), im Aussehen „Schlicht“ und bei hohem Kontrast bleibt die Zeichnung.
 */
import type { Lifeline } from '../rules';

const BILDER = import.meta.glob<string>('./bilder/*.webp', { eager: true, query: '?url', import: 'default' });

export type PaintName = 'joker-halb' | 'joker-publikum' | 'joker-ratgeber' | 'joker-tauschen' | 'sicherheit' | 'taler' | 'truhe' | 'truhe-zu' | 'turm' | 'wirtin';

export const paintImage = (name: PaintName): string | undefined => BILDER[`./bilder/sl-${name}.webp`];

const LIFELINE_FILES: Record<Lifeline, PaintName> = {
  fifty: 'joker-halb',
  audience: 'joker-publikum',
  advisor: 'joker-ratgeber',
  swap: 'joker-tauschen',
};

export const lifelineImage = (lifeline: Lifeline): string | undefined => paintImage(LIFELINE_FILES[lifeline]);
