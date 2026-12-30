import { describe, expect, it } from 'vitest';
import { createLock, DEVICE_WAIT_MS, NAME_FREE_TRIES, NAME_MAX_WAIT_MS, openLock, saveLock, type LockRecord } from '../src/lock';

const pepper = 'test-pfeffer';
const right = 'a'.repeat(43);
const wrong = 'b'.repeat(43);
const recovery = 'c'.repeat(43);

async function lock(): Promise<LockRecord> {
  const made = await createLock({ auth: right, recovery, profile: 'name' }, pepper, 0);
  if (made.status !== 200) throw new Error('kein Schloss');
  return made.record;
}

/** Öffnet und gibt den neuen Datensatz mit dem Ergebnis zurück. */
async function attempt(record: LockRecord, auth: string, now: number, device?: string) {
  const outcome = await openLock(record, { auth, ...(device ? { device } : {}) }, pepper, now);
  return { record: outcome.record ?? record, result: outcome.result };
}

async function fail(record: LockRecord, times: number, start: number) {
  let now = start;
  for (let i = 0; i < times; i++) {
    now = Math.max(now, record.until) + 1;
    record = (await attempt(record, wrong, now)).record;
  }
  return { record, now };
}

describe('Anmeldung mit Spielname und vier Bildern', () => {
  it('gibt zehn freie Versuche und wartet nie länger als 15 Minuten', async () => {
    let { record, now } = await fail(await lock(), NAME_FREE_TRIES - 1, 0);
    expect(record.until - now).toBe(0);
    for (let i = 0; i < 20; i++) {
      ({ record, now } = await fail(record, 1, now));
      expect(record.until - now).toBeLessThanOrEqual(NAME_MAX_WAIT_MS);
    }
    expect(record.until - now).toBe(NAME_MAX_WAIT_MS);
  });

  it('lässt ein bekanntes Gerät trotz fremder Fehlversuche sofort hinein und nennt deren Zahl', async () => {
    const first = await attempt(await lock(), right, 1000);
    const device = first.result.status === 200 ? (first.result as { device?: string }).device : undefined;
    expect(device).toBeTruthy();
    const { record, now } = await fail(first.record, 14, 2000);
    expect((await attempt(record, right, now + 1)).result.status).toBe(423);
    const own = await attempt(record, right, now + 1, device);
    expect(own.result).toMatchObject({ status: 200, missed: 14 });
    // Die Zahl wird nur einmal gemeldet, und die Sperre für Fremde bleibt.
    expect((await attempt(own.record, right, now + 2, device)).result).not.toHaveProperty('missed');
    expect((await attempt(own.record, wrong, now + 3)).result.status).toBe(423);
  });

  it('bremst auch ein bekanntes Gerät nach zehn Fehlern, aber nur eine Minute', async () => {
    const first = await attempt(await lock(), right, 1000);
    const device = (first.result as { device: string }).device;
    let record = first.record;
    let now = 2000;
    for (let i = 0; i < NAME_FREE_TRIES + 3; i++) {
      now = Math.max(now, record.devices![0]!.until) + 1;
      record = (await attempt(record, wrong, now, device)).record;
    }
    expect(record.devices![0]!.until - now).toBe(DEVICE_WAIT_MS);
    expect(record.fails).toBe(0);
  });

  it('prüft beim Schreiben denselben Beweis und lässt die Schlösser mit Spielercode wie bisher warten', async () => {
    const saved = await saveLock(await lock(), { auth: right, data: 'aGFsbG8=', rev: 0 }, pepper, 5);
    expect(saved.result.status).toBe(200);
    const made = await createLock({ auth: right, recovery }, pepper, 0);
    if (made.status !== 200) throw new Error('kein Schloss');
    const { record, now } = await fail(made.record, 5, 0);
    expect(record.until).toBeGreaterThan(now);
  });

  it('gibt jeder Anmeldung eine eigene Nummer und nennt sie beim Öffnen', async () => {
    const first = await lock();
    const second = await lock();
    expect(first.gen).toBeTruthy();
    expect(second.gen).not.toBe(first.gen);
    const filled = (await saveLock(first, { auth: right, data: 'aGFsbG8=', rev: 0 }, pepper, 1)).record!;
    expect((await attempt(filled, right, 2)).result).toMatchObject({ status: 200, gen: first.gen });
  });
});
