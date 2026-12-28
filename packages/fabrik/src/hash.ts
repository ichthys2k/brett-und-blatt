/** Fingerabdruck eines Zustands. Zwei Geräte vergleichen damit, ob sie gleich gerechnet haben. */
import { siteImage } from './image';
import type { Site } from './site';
import type { Factory } from './factory';

/** Zwei unabhängige 32-Bit-Streuwerte über alle Zahlen einer verschachtelten Liste. */
export function hashNumbers(value: unknown): string {
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  const mix = (n: number): void => {
    a = Math.imul(a ^ n, 0x01000193);
    a ^= a >>> 15;
    b = Math.imul(b ^ n, 0x85ebca6b);
    b ^= b >>> 13;
  };
  const walk = (v: unknown): void => {
    if (typeof v === 'number') {
      mix(v | 0);
      mix(Math.floor(v / 2 ** 32));
    } else if (typeof v === 'string') for (let i = 0; i < v.length; i++) mix(v.charCodeAt(i));
    else if (Array.isArray(v) || v instanceof Int16Array) {
      mix(v.length);
      for (const entry of v) walk(entry);
    } else if (v && typeof v === 'object') Object.keys(v).sort().forEach((key) => walk((v as Record<string, unknown>)[key]));
  };
  walk(value);
  return [a, b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}

export const siteFingerprint = (site: Site): string => hashNumbers(siteImage(site));
export const factoryFingerprint = (factory: Factory): string => hashNumbers(factory.sites.map(siteFingerprint));
