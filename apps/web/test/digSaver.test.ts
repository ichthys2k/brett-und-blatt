import 'fake-indexeddb/auto';
import type { DigWork } from '@brett-und-blatt/graben';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DigSaver, hasWorksite, type DigSource, type SaveState } from '../src/console/graben/digSaver';
import { PROBE_WORLD, START, meadow, meadowStrata, newProbe } from '../src/console/graben/meadow';
import { WorksiteStore } from '../src/lib/worksiteStore';

/** Web Locks, soweit gebraucht: Je Name hält einer das Schloss, die übrigen warten der Reihe nach. */
function fakeLocks() {
  const queues = new Map<string, Promise<unknown>>();
  return {
    request: (name: string, { signal }: { signal: AbortSignal }, hold: () => Promise<void>) => {
      const before = queues.get(name) ?? Promise.resolve();
      const mine = new Promise<void>((resolve, reject) => {
        const stop = () => reject(new Error('abgebrochen'));
        if (signal.aborted) return stop();
        signal.addEventListener('abort', stop);
        void before.then(() => {
          if (signal.aborted) return;
          signal.removeEventListener('abort', stop);
          void hold().then(resolve);
        });
      });
      queues.set(name, mine.catch(() => before));
      return mine;
    },
  };
}

let n = 0;
let source: DigSource;
const dig = (work: DigWork) => {
  for (let k = 0; k < 20; k++) work.step(0.05, { dig: true, dump: null, aim: { x: START.x, z: START.z - 3 }, feet: START });
};
async function open(): Promise<{ saver: DigSaver; work: DigWork; states: SaveState[] }> {
  const states: SaveState[] = [];
  let work: DigWork | null = null;
  const saver = new DigSaver(source, (w) => void (work = w), (s) => states.push(s));
  await saver.open();
  return { saver, work: work!, states };
}

beforeEach(() => {
  vi.stubGlobal('navigator', { locks: fakeLocks() });
  source = { id: `probe-${n++}`, world: PROBE_WORLD, place: { base: meadow, strata: meadowStrata }, fresh: newProbe };
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Sichern der Grube', () => {
  it('wer beim Verlassen gleich wieder öffnet, findet den letzten Stand und darf weiter sichern', async () => {
    // Ein langsames Gerät: Jedes Schreiben dauert etwas.
    const write = WorksiteStore.prototype.save;
    vi.spyOn(WorksiteStore.prototype, 'save').mockImplementation(async function (this: WorksiteStore, worksite) {
      await new Promise((r) => setTimeout(r, 40));
      return write.call(this, worksite);
    });
    const first = await open();
    dig(first.work);
    first.saver.save();
    dig(first.work);
    void first.saver.leave();
    const second = await open();
    expect(second.work.bag).toEqual(first.work.bag);
    dig(second.work);
    second.saver.save();
    await second.saver.leave();
    expect(second.states).not.toContain('foreign');
    expect((await open()).work.bag).toEqual(second.work.bag);
  });

  it('ein zweites Fenster sieht nur zu, solange das erste offen ist', async () => {
    const first = await open();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
    const second = await open();
    expect(second.states).toEqual(['foreign']);
    dig(second.work);
    second.saver.save();
    await second.saver.leave();
    expect(await hasWorksite(source.id, source.world)).toBe(false);
    await first.saver.leave();
  });

  it('wer vor dem Laden schon wieder geht, hält kein Schloss fest', async () => {
    const early = new DigSaver(source, () => undefined, () => undefined);
    const opening = early.open();
    await early.leave();
    await opening;
    expect((await open()).states).toEqual(['ok']);
  });

  it('Neu anfangen ersetzt den Stand', async () => {
    const { saver, work } = await open();
    dig(work);
    saver.save();
    saver.restart();
    await saver.leave();
    expect((await open()).work.bag).toEqual(newProbe().bag);
  });
});
