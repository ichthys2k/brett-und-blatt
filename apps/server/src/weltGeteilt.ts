/*
 * Freigegebene Welt-Plätze (#1850, Schalter `welten-teilen`) als Durable Object, eines je Welt. Rechte und Ablauf liegen in
 * `@brett-und-blatt/online` (`sharedWorld.ts`); hier nur Speicher und Wecker.
 */
import { DurableObject } from 'cloudflare:workers';
import { cleanPersonName, sharedWorldAct, sharedWorldCreate, sharedWorldDue, sharedWorldErase, type SharedWorldDeps, type SharedWorldReply, type WorldSlotStorage } from '@brett-und-blatt/online';

const hex = (bytes: Uint8Array): string => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

const deps: SharedWorldDeps = {
  now: () => Date.now(),
  hash: async (text) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))),
  random: (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes))),
  cleanName: cleanPersonName,
};

const slotStorage = (storage: DurableObjectStorage): WorldSlotStorage => ({
  get: <T>(key: string) => storage.get<T>(key),
  put: (entries) => storage.put(entries),
  delete: async (keys) => void (await storage.delete(keys)),
  list: (prefix) => storage.list({ prefix }),
});

export class SharedWorld extends DurableObject<unknown> {
  private queue: Promise<unknown> = Promise.resolve();

  /** Eins nach dem anderen: Zwischen Lesen und Schreiben darf keine zweite Sicherung kommen. */
  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const done = this.queue.then(run);
    this.queue = done.catch(() => undefined);
    return done;
  }

  private async answer({ status, value }: SharedWorldReply): Promise<{ status: number; body: string }> {
    const due = await sharedWorldDue(slotStorage(this.ctx.storage));
    if (due !== null) await this.ctx.storage.setAlarm(due);
    return { status, body: JSON.stringify(value) };
  }

  async create(json: string): Promise<{ status: number; body: string } | 'taken'> {
    return this.inTurn(async () => {
      const reply = await sharedWorldCreate(slotStorage(this.ctx.storage), JSON.parse(json) as Record<string, unknown>, deps);
      return reply === 'taken' ? reply : this.answer(reply);
    });
  }

  async act(json: string): Promise<{ status: number; body: string }> {
    return this.inTurn(async () => this.answer(await sharedWorldAct(slotStorage(this.ctx.storage), JSON.parse(json) as Record<string, unknown>, deps)));
  }

  override async alarm(): Promise<void> {
    await this.inTurn(async () => {
      const due = await sharedWorldDue(slotStorage(this.ctx.storage));
      if (due === null) return;
      if (due <= Date.now()) await sharedWorldErase(slotStorage(this.ctx.storage));
      else await this.ctx.storage.setAlarm(due);
    });
  }
}
