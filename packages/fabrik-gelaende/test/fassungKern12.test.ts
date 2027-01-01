/*
 * Kern 12 (Bänder über den Rand, E4): Alle Fabriken werden beim nächsten Sichern umgestellt. Die Stände in
 * `fixtures/staende-kern-11.json.gz` hat das Programm davor geschrieben (Commit 1e760e37f, Kern 11, `CITY_RULES` .23), samt dem,
 * was es selbst beim Laden, Weiterrechnen und Nachholen daraus gemacht hat.
 */
import { BUILDING, CATALOG_VERSION, KERNEL_VERSION, catchUp, factoryFingerprint, loadFactory, saveFactory, type SavedFactory } from '@brett-und-blatt/fabrik';
import { loadWorksite, saveWorksite, type SavedWorksite, type Worksite } from '@brett-und-blatt/werkort';
import type { CitySaved, FromRoom } from '@brett-und-blatt/werkort/live';
import { DIG_VERSIONS, cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { cityView } from '../src/cityDevice';
import { SPEC } from '../src/echazwerk/zug';
import { MAX_PLOTS } from '../src/plots';
import { restoreWorks, storeWorks } from '../src/save';
import { advanceTo, factoryChecksum, openFactory, putFactory, type SharedFactory } from '../src/shared/factory';
import { CITY_RULES } from '../src/stadt';
import { Ablage, abdruck, ohneFassung, raum, type Art } from './abdruck';
import { ANNA } from './town';

interface Alleinstand {
  entries: SavedWorksite;
  erwartet: { gleich: string; pruefzahl: string; zehnMinuten: { pruefzahl: string; abdruck: string }; dreiTage: string };
}
interface Stadtstand { saved: CitySaved; later: number; abdruck: string; haeuser: number[]; linien: number; gleise: number }
const alt = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/staende-kern-11.json.gz', import.meta.url))).toString()) as {
  kern: number; regeln: string; now: number; allein: Record<string, Alleinstand>; staedte: Record<Art, Stadtstand>;
  echazwerk: { saved: SavedFactory; abdruck: string; nachher: string };
};
const KOPF = 'fabrik:albtrauf:kopf';
const ground = cityPlace();
const head = (entries: SavedWorksite, key = KOPF) => JSON.parse(entries[key]!) as { format: number; kernel: number; catalog: number };
const read = (entries: SavedWorksite): Worksite => {
  const r = loadWorksite(entries, DIG_VERSIONS);
  if (!r.ok) throw new Error(r.reason);
  return r.worksite;
};
const put = (worksite: Worksite, f: SharedFactory): SavedWorksite => {
  const r = putFactory(worksite, f, DIG_VERSIONS);
  if (!r.ok) throw new Error(r.reason);
  return saveWorksite(r.worksite);
};
const NEW = { kernel: KERNEL_VERSION, catalog: CATALOG_VERSION };
/** Der Stand, wie ihn eine Fassung sieht, deren Kern um eins älter ist als der, der ihn geschrieben hat. */
const newerThanHere = (entries: SavedWorksite): SavedWorksite => ({ ...entries, [KOPF]: JSON.stringify({ ...head(entries), kernel: KERNEL_VERSION + 1 }) });

it('kommt von der Fassung davor', () => {
  expect([alt.kern, KERNEL_VERSION, alt.regeln === CITY_RULES]).toEqual([11, 12, false]);
  expect(Object.values(alt.allein).map(({ entries }) => head(entries))).toMatchObject([1, 2, 3, 4].map((format) => ({ format, kernel: 11, catalog: 15 })));
  expect(Object.keys(alt.allein['fassung-3']!.entries).filter((key) => key.includes(':platz:'))).toHaveLength(MAX_PLOTS);
});

describe.each(Object.entries(alt.allein))('Eigener Werkort, %s', (_, { entries, erwartet }) => {
  const open = (): SharedFactory => {
    const r = openFactory(read(entries), ground, DIG_VERSIONS, alt.now, 'empty');
    if (!r.ok) throw new Error(r.reason);
    expect([r.fresh, r.emptied]).toEqual([false, []]);
    return r.factory;
  };

  it('ändert beim Umstellen nur die beiden Nummern im Kopf der Fabrik', () => {
    const f = open();
    const next = put(read(entries), f);
    expect(head(next)).toEqual({ ...head(entries), ...NEW });
    expect(factoryChecksum(f)).toBe(erwartet.pruefzahl);
    expect(abdruck(next)).toBe(erwartet.gleich);
    // Beutel, Werkzeug, Gruben, Wald und alles andere am Werkort: Zeichen für Zeichen.
    const changed = Object.keys({ ...entries, ...next }).filter((key) => entries[key] !== next[key] && key !== 'kopf');
    expect(changed).toContain(KOPF);
    expect(changed.filter((key) => !/^(fabrik:|gebiet:fabrik-)/.test(key))).toEqual([]);
    // Ein zweites Mal umzustellen ändert nichts mehr.
    const again = restoreWorks(read(next), ground, DIG_VERSIONS);
    if (!again.ok) throw new Error(again.reason);
    const stored = storeWorks(read(next), again.works, DIG_VERSIONS, alt.now);
    expect(stored.ok && ohneFassung(saveWorksite(stored.worksite))['fabrik:albtrauf:verkehr']).toBe(next['fabrik:albtrauf:verkehr']);
  });

  it('rechnet danach weiter und holt nach wie die Fassung davor', () => {
    const f = open();
    advanceTo(f, alt.now + 10 * 60_000);
    expect({ pruefzahl: factoryChecksum(f), abdruck: abdruck(put(read(entries), f)) }).toEqual(erwartet.zehnMinuten);
    const away = restoreWorks(read(entries), ground, DIG_VERSIONS, alt.now + 3 * 86_400_000);
    expect(away.ok && factoryFingerprint(away.works.factory)).toBe(erwartet.dreiTage);
  });

  it('bleibt auf einem Gerät mit älterem Kern unberührt liegen und heißt dort „neuer“, nicht „beschädigt“', () => {
    const newer = read(newerThanHere(entries));
    expect(restoreWorks(newer, ground, DIG_VERSIONS)).toEqual({ ok: false, reason: 'newer' });
    expect(storeWorks(newer, open().works, DIG_VERSIONS, alt.now)).toEqual({ ok: false, reason: 'newer' });
  });
});

describe.each(Object.entries(alt.staedte) as [Art, Stadtstand][])('Gemeinsamer Stand (%s)', (art, { saved, later, abdruck: erwartet, haeuser, linien, gleise }) => {
  const line = () => {
    const sent: FromRoom[] = [];
    let closed = false;
    return { sent, get closed() { return closed; }, line: { send: (text: string) => void sent.push(JSON.parse(text) as FromRoom), close: () => { closed = true; } } };
  };

  it('spielt auch Handgriffe nach, die noch nicht gesichert waren, und stellt ohne Verlust um', () => {
    expect(saved.log.map(({ act }) => act.k)).toContain('do');
    const store = new Ablage(structuredClone(saved));
    const next = raum(store, art, later).current(later);
    expect(abdruck(next)).toBe(erwartet);
    expect(head(next)).toEqual({ ...head(saved.entries), ...NEW });
    const { works } = cityView(read(next));
    expect([works!.hills.map((h) => h.site.buildings.size), works!.lines().length, works!.rails.length]).toEqual([haeuser, linien, gleise]);
    // Wem was gehört, steht weiter nur öffentlich da.
    expect(JSON.stringify(read(next).plants).includes(ANNA)).toBe(art === 'offen');
  });

  it('schickt ein Gerät mit den alten Regeln zum Neuladen, ohne etwas zu ändern, und nimmt ein neues an', () => {
    const store = new Ablage(structuredClone(saved));
    const room = raum(store, art, later);
    const [before, writes] = [JSON.stringify(store.saved), store.writes];
    const old = line();
    room.hello(old.line, ANNA, { dev: 'a'.repeat(16), version: alt.regeln }, later);
    expect([old.sent, old.closed, room.size]).toEqual([[{ t: 'version' }], true, 0]);
    room.act(old.line, 1, { k: 'factory', move: { k: 'unload', area: 0 } }, later);
    expect([JSON.stringify(store.saved), store.writes]).toEqual([before, writes]);
    const fresh = line();
    room.hello(fresh.line, ANNA, { dev: 'b'.repeat(16), version: CITY_RULES }, later);
    expect(fresh.sent[0]).toMatchObject({ t: 'welcome' });
  });

  it('bleibt liegen, wenn der Server einen älteren Kern hat: Er öffnet die Stadt nicht und schreibt nichts', () => {
    const store = new Ablage({ ...structuredClone(saved), entries: newerThanHere(saved.entries) });
    const before = JSON.stringify(store.saved);
    expect(() => raum(store, art, later)).toThrow(/newer/);
    expect([JSON.stringify(store.saved), store.writes]).toEqual([before, 0]);
  });
});

it('Echazwerk: lädt, rechnet weiter und ändert beim Sichern nur die beiden Nummern', () => {
  const { saved, abdruck: erwartet, nachher } = alt.echazwerk;
  const r = loadFactory([SPEC], saved);
  if (!r.ok) throw new Error(r.reason);
  expect([factoryFingerprint(r.factory), r.emptied]).toEqual([erwartet, []]);
  const next = saveFactory(r.factory);
  expect(JSON.parse(next.kopf!)).toEqual({ ...JSON.parse(saved.kopf!), ...NEW });
  expect({ ...next, kopf: '' }).toEqual({ ...saved, kopf: '' });
  expect(factoryFingerprint(catchUp(r.factory, 72_000).factory)).toBe(nachher);
});

it('hängt die neuen Häuser nur hinten an', () => {
  expect([BUILDING['field-plot'], BUILDING['handover-out'], BUILDING['handover-in']].map((id) => id - BUILDING['field-plot'])).toEqual([0, 1, 2]);
});
