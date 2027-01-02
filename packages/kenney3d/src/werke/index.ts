/*
 * Eigene Wahrzeichen-Modelle (#2577) im Bausatz `werk`: erzeugt statt geladen, sonst wie Kenney-Teile platziert und
 * mit ihnen zu einem Netz je Zelle zusammengefasst (keine zusätzlichen Zeichenaufrufe). Rein, ohne three und DOM.
 */
import { achalmGipfel } from './achalm';
import { castillo, pagode } from './ferne';
import { pyramide, sphinx } from './giza';
import { marienkirche } from './marienkirche';
import { neckar } from './neckar';
import { Netz } from './netz';
import { hohentuebingen } from './portal';
import { sigmaringen } from './sigmaringen';
import { ulm } from './ulm';
import { heuneburgMauerWerk, keltenhaus, pfahlbauten } from './vorzeit';
import { zollern, zollernMauer } from './zollern';

export const WERK_KIT = 'werk';

const WERKE = {
  'ulmer-muenster': ulm,
  'burg-hohenzollern': zollern,
  'zollern-mauer': zollernMauer,
  'schloss-sigmaringen': sigmaringen,
  neckarfront: neckar,
  cheops: (b: Netz) => pyramide(b, 21, 13.4),
  chephren: (b: Netz) => pyramide(b, 16, 10.6, 0.24),
  mykerinos: (b: Netz) => pyramide(b, 11, 6.9),
  sphinx,
  pfahlbauten,
  'heuneburg-mauer': heuneburgMauerWerk,
  keltenhaus,
  'el-castillo': castillo,
  pagode,
  hohentuebingen,
  marienkirche,
  'achalm-gipfel': achalmGipfel,
} satisfies Record<string, (b: Netz) => void>;

export type WerkName = keyof typeof WERKE;

export interface WerkNetz {
  netz: Netz;
  min: [number, number, number];
  max: [number, number, number];
}

const cache = new Map<string, WerkNetz>();

export const WERK_NAMEN = Object.keys(WERKE) as WerkName[];

export function hatWerk(model: string): boolean {
  return Object.prototype.hasOwnProperty.call(WERKE, model);
}

export function werkNetz(model: string): WerkNetz {
  let w = cache.get(model);
  if (!w) {
    const netz = new Netz();
    WERKE[model as WerkName](netz);
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    netz.p.forEach((v, i) => {
      const k = i % 3;
      min[k] = Math.min(min[k]!, v);
      max[k] = Math.max(max[k]!, v);
    });
    cache.set(model, (w = { netz, min, max }));
  }
  return w;
}
