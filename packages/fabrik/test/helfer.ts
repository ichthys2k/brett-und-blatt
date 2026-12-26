import { advanceFactory } from '../src';
import type { Factory, SiteImage } from '../src';
import { siteImage } from '../src';
import { Oracle } from '../src/testing';

/** Rechnet Kern und Vergleichsrechnung nebeneinander, meldet die erste Abweichung. */
export function compareWithOracle(factory: Factory, ticks: number, every: number): string | null {
  const oracles = factory.sites.map((site) => new Oracle(site.spec, siteImage(site)));
  const end = factory.sites[0]!.tick + ticks;
  for (let tick = factory.sites[0]!.tick + 1; tick <= end; tick++) {
    for (const oracle of oracles) oracle.step();
    for (const oracle of oracles) {
      for (const message of oracle.outbox.splice(0)) oracles[factory.sites.findIndex((s) => s.id === message.to)]!.receive(message);
    }
    if (tick % every !== 0 && tick !== end) continue;
    advanceFactory(factory, tick);
    for (const [i, site] of factory.sites.entries()) {
      const found = firstDifference(siteImage(site), oracles[i]!.read());
      if (found) return `Ort ${site.id}, Takt ${tick}: ${found}`;
    }
  }
  return null;
}

function firstDifference(kernel: SiteImage, oracle: SiteImage): string | null {
  for (const key of Object.keys(kernel) as (keyof SiteImage)[]) {
    const [a, b] = [kernel[key], oracle[key]];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    if (!Array.isArray(a) || !Array.isArray(b)) return `${key}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`;
    const i = a.findIndex((row, n) => JSON.stringify(row) !== JSON.stringify(b[n]));
    return `${key}[${i}]: ${JSON.stringify(a[i])} statt ${JSON.stringify(b[i])}`;
  }
  return null;
}
