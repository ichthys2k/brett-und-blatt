/*
 * Gruppenstand des Aufbauspiels (#2577, Schalter `aufbau-gruppen`) als Durable Object, eines je Gruppe. Rechte und Ablauf liegen in
 * `@brett-und-blatt/werkort/group`; hier nur Speicher, Wecker und Zurückspulen.
 */
import { DurableObject } from 'cloudflare:workers';
import { cleanPersonName } from '@brett-und-blatt/online';
import { WORK_SITES } from '@brett-und-blatt/fabrik';
import { HOME_PLANT } from '@brett-und-blatt/werkort';
import { groupAct, groupCreate, groupDue, groupTidy, type GroupDeps, type GroupRecord, type GroupReply, type GroupStorage } from '@brett-und-blatt/werkort/group';
import { rewindLook, rewindPrepare, type RewindPoint } from './rewind';

const RECORD = 'gruppe';
const sitePrefix = (site: string): string => `ort:${site}:`;
/** Grenze des Durable Objects je Aufruf. */
const BATCH = 128;

/**
 * Fassungen von Landschaft und Gestein, die dieser Server kennt. Steigt eine in der App, muss sie hier mitsteigen, sonst weist der
 * Server neuere Stände ab.
 */
const WORLD = { ground: 6, strata: 6 };

const hex = (bytes: Uint8Array): string => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

const deps: GroupDeps = {
  now: () => Date.now(),
  hash: async (text) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))),
  random: (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes))),
  cleanName: cleanPersonName,
  world: WORLD,
  // Andere Fabriken im Gelände bekommen hier ihre eigenen Orte, sobald sie gespeichert werden.
  plantSites: (plant) => (plant === HOME_PLANT ? WORK_SITES : null),
};

function groupStorage(storage: DurableObjectStorage): GroupStorage {
  return {
    get: () => storage.get<GroupRecord>(RECORD),
    async site(site) {
      const prefix = sitePrefix(site);
      return Object.fromEntries([...(await storage.list<string>({ prefix }))].map(([key, text]) => [key.slice(prefix.length), text]));
    },
    async write({ record, site, put = [], remove = [], dropSites = [] }) {
      if (record === null) return storage.deleteAll();
      await storage.transaction(async (txn) => {
        const gone = remove.map((key) => sitePrefix(site!) + key);
        for (const dropped of dropSites) gone.push(...(await txn.list({ prefix: sitePrefix(dropped) })).keys());
        for (let i = 0; i < gone.length; i += BATCH) await txn.delete(gone.slice(i, i + BATCH));
        for (let i = 0; i < put.length; i += BATCH) await txn.put(Object.fromEntries(put.slice(i, i + BATCH).map(([key, text]) => [sitePrefix(site!) + key, text])));
        await txn.put(RECORD, record);
      });
    },
  };
}

export class WorkGroup extends DurableObject<unknown> {
  private queue: Promise<unknown> = Promise.resolve();

  /** Eins nach dem anderen: Zwischen Lesen und Schreiben darf keine zweite Sicherung kommen. */
  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const done = this.queue.then(run);
    this.queue = done.catch(() => undefined);
    return done;
  }

  private async plan(): Promise<boolean> {
    const record = await this.ctx.storage.get<GroupRecord>(RECORD);
    if (!record) return false;
    const due = groupDue(record);
    if ((await this.ctx.storage.getAlarm()) !== due) await this.ctx.storage.setAlarm(due);
    return true;
  }

  async create(json: string): Promise<{ status: number; body: string } | 'taken'> {
    return this.inTurn(async () => {
      const reply = await groupCreate(groupStorage(this.ctx.storage), JSON.parse(json) as Record<string, unknown>, deps);
      return reply === 'taken' ? reply : this.answer(reply);
    });
  }

  async act(json: string): Promise<{ status: number; body: string }> {
    return this.inTurn(async () => this.answer(await groupAct(groupStorage(this.ctx.storage), JSON.parse(json) as Record<string, unknown>, deps)));
  }

  private async answer({ status, value }: GroupReply): Promise<{ status: number; body: string }> {
    await this.plan();
    return { status, body: JSON.stringify(value) };
  }

  override async alarm(): Promise<void> {
    await this.inTurn(async () => {
      await groupTidy(groupStorage(this.ctx.storage), Date.now());
      await this.plan();
    });
  }

  /** Zurückspulen durch den Betreiber (`/betreiber/zuruecksetzen/…`, `rewind.ts`). */
  rewindLook(at: number): ReturnType<typeof rewindLook> {
    return rewindLook(this.ctx.storage, at);
  }

  rewindPrepare(point: RewindPoint): ReturnType<typeof rewindPrepare> {
    return rewindPrepare(this.ctx.storage, point);
  }

  async rewindRestart(): Promise<void> {
    this.ctx.abort('Zurückgespult durch den Betreiber');
  }

  /** Nach dem Zurückspulen den Wecker wieder stellen; `false`, wenn der Speicher leer ist. */
  rewindSettle(): Promise<boolean> {
    return this.inTurn(() => this.plan());
  }
}
