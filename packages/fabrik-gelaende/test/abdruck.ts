/* Woran sich zwei Rechenstände vergleichen lassen, auch über eine neue Fassung des Kerns hinweg. */
import { createHash } from 'node:crypto';
import type { SavedWorksite } from '@brett-und-blatt/werkort';
import { CityRoom, type CityHooks, type CitySaved, type CityStore } from '@brett-und-blatt/werkort/live';
import * as stadt from '../src/stadt';
import { Journal } from '@brett-und-blatt/werkort';

/** Alle Einträge außer den beiden Nummern des Kerns im Kopf der Fabrik und der Zählung der Ablage. */
export function ohneFassung(entries: SavedWorksite): SavedWorksite {
  const next = { ...entries };
  for (const key of Object.keys(next)) {
    if (!/^(fabrik:[^:]+:)?kopf$/.test(key)) continue;
    const { kernel: _k, catalog: _c, revision: _r, ...rest } = JSON.parse(next[key]!) as Record<string, unknown>;
    next[key] = JSON.stringify(rest);
  }
  return next;
}
export const abdruck = (entries: SavedWorksite): string =>
  createHash('sha256').update(JSON.stringify(Object.entries(ohneFassung(entries)).sort(([a], [b]) => (a < b ? -1 : 1)))).digest('hex').slice(0, 24);

/** Ablage einer Stadt im Speicher; zählt, wie oft etwas geschrieben wurde. */
export class Ablage implements CityStore {
  writes = 0;
  constructor(public saved: CitySaved | null = null) {}
  load(): CitySaved | null { return structuredClone(this.saved); }
  append(queue: CitySaved['queue'], entries: CitySaved['log']): void {
    this.saved!.queue = structuredClone(queue);
    this.saved!.log.push(...structuredClone(entries));
  }
  save({ revision, put, remove, queue, cut }: Parameters<CityStore['save']>[0]): void {
    this.writes++;
    const entries = { ...this.saved?.entries };
    for (const key of remove) delete entries[key];
    for (const [key, text] of put) entries[key] = text;
    this.saved = { revision, entries, queue: structuredClone(queue), log: (this.saved?.log ?? []).filter((e) => e.seq > queue.base.seq), bans: {}, cut: cut ?? this.saved?.cut ?? 0 };
  }
  bans(): void {}
  journal(): [] { return []; }
}

export type Art = 'offen' | 'klasse' | 'freunde';
/** Öffnet den Raum wie `apps/server/src/stadtwelt.ts`. */
export const raum = (store: CityStore, art: Art, now: number, version = stadt.CITY_RULES, first?: CityHooks<unknown>['first']): CityRoom<unknown> => CityRoom.open<unknown>(store, {
  version, first: first ?? (() => { throw new Error('Diese Stadt gibt es schon'); }),
  build: (entries, base) => stadt.buildCity(entries, base, new Journal(), art === 'offen', art !== 'freunde', false),
  random: () => crypto.randomUUID(),
}, now);
