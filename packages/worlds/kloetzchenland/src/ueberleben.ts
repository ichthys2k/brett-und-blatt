/*
 * Regelkern des Überlebensmodus (#2230, Etappe 0): reine Regeln ohne three, React und DOM.
 *
 * Jede Welt startet friedlich. Umgeschaltet wird allein auf dem Gerät, im Raum per Mehrheit (`packages/online/src/worldMode.ts`,
 * der Server zählt). Alles liegt hinter dem Schalter `?ueberleben=1`, bis die erste Nacht spielbar ist; ohne ihn gibt es
 * weder Wesen noch den Menüpunkt, und ein gespeicherter Modus bleibt einfach unbeachtet liegen.
 */
import type { WorldMode } from '@brett-und-blatt/online';
export type { WorldMode, WorldModeInfo } from '@brett-und-blatt/online';

/** Schalter: an mit `?ueberleben=1` (Adresse oder Hash) oder gespeichert `1` unter diesem Schlüssel. Standard aus. */
export const SURVIVAL_SWITCH_KEY = 'brett-und-blatt:ueberleben';

export function survivalEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('ueberleben');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v === '1' || v === 'an';
}

/** Anzeigename je Modus. */
export const WORLD_MODE_NAMES: Record<WorldMode, string> = { friedlich: 'Friedlich', ueberleben: 'Überleben' };

/** Was in einem Modus gilt. Etappe 1 nutzt nur `mobsCalm`; Mut, Hunger und Treffer kommen mit Etappe 2. */
export interface ModeRules {
  /** Wesen wandern nur und lassen alle in Ruhe. */
  mobsCalm: boolean;
  /** Mut (statt Leben) wird angezeigt und kann sinken. */
  courage: boolean;
  hunger: boolean;
  /** Wesen lassen sich mit Werkzeugen treffen. */
  hitMobs: boolean;
}

export const MODE_RULES: Record<WorldMode, ModeRules> = {
  friedlich: { mobsCalm: true, courage: false, hunger: false, hitMobs: false },
  ueberleben: { mobsCalm: false, courage: true, hunger: true, hitMobs: true },
};

/** Worauf ein Schlag zielen kann. */
export type HitTarget = 'monster' | 'mitspieler' | 'tier' | 'bewohner' | 'block';

/** Leitplanke (`docs/spiele/welten-ausbau.md`): getroffen werden nur Monster und nur im Überlebensmodus – nie Mitspieler, Tiere oder Bewohner. */
export const canHit = (mode: WorldMode, target: HitTarget): boolean => target === 'monster' && MODE_RULES[mode].hitMobs;

/** Im Überlebensmodus dauert ein Tag samt Nacht zwölf Minuten (Entscheidung Cornelius); friedlich bleibt `DAY_LENGTH_MS`. */
export const SURVIVAL_DAY_MS = 12 * 60 * 1000;
