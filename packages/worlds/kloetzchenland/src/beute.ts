import { WorldItemStore, type WorldItemGone } from '@brett-und-blatt/online';
import type { WorldItemsMessage } from '@brett-und-blatt/welt3d/light';
import { inventoryWritable } from '@brett-und-blatt/hud/store';
import { ITEM_KEYS, type Drop, type ItemKey } from './kreislauf';

/*
 * Beute am Boden, wenn man allein spielt: dieselben Regeln wie im Raum (`WorldItemStore`), nur im Browser und ohne Verfall.
 * Reine Logik ohne three, React und DOM (bis auf den Browser-Speicher).
 *
 * Nichts geht verloren und nichts entsteht doppelt: Was liegt, steht zusätzlich im Merkzettel (`BeuteZettel`) im Speicher
 * des Browsers. In den Beutel wandert genau die Menge, die dort steht, und im selben Schritt verschwindet sie vom Zettel.
 * Beim Verlassen kommt der Rest in den Beutel; stürzt der Browser ab, geschieht das beim nächsten Betreten. Nimmt ein
 * zweites Fenster den Zettel mit, findet das erste dort nichts mehr und bucht auch nichts. Weltstand, Beutel und Kisten
 * behalten ihr Format; der Zettel ist ein eigener Schlüssel je Spielerpass (`SCOPED_KEYS`).
 */

export const BEUTE_KEY = 'brett-und-blatt:welt:kloetzchenland:beute';
/** Höchstens so viele Einträge liegen allein; die ältesten wandern dann in den Beutel. */
export const BEUTE_MAX = 120;
/** „Nie“: Allein verfällt nichts. */
const FOREVER_MS = 1e14;

export const BEUTE_SWITCH_KEY = 'brett-und-blatt:beute';
/** Beute fällt auch allein zu Boden: standardmäßig an; aus mit `?beute=0` oder gespeichert `0`, dann geht sie direkt in den Beutel. */
export const beuteEnabled = (loc: { search: string; hash: string } | undefined, stored?: string | null): boolean => switchEnabled('beute', loc, stored);

/** Rückschalter `?<name>=0` in der Adresse oder gespeichert `0`; sonst an. */
export function switchEnabled(name: string, loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get(name);
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return !(v === '0' || v === 'aus');
}

/** Weiter weg nimmt der Server keine Beute an (12 Blöcke, hier mit etwas Luft): etwa nach einem Treffer mit dem Pfeil. */
export const FUND_REACH = 11;
/** Fällt der Fund eines aufgelösten Wesens zu Boden? Im Raum nur in der Nähe, sonst geht er wie früher in den Beutel. */
export const fundFaellt = (room: boolean, feet: readonly number[], pos: readonly number[]): boolean => !room || Math.hypot(pos[0]! - feet[0]!, pos[2]! - feet[2]!) <= FUND_REACH;

/**
 * Stelle für das `i`-te Fundstück einer Person: Im Raum fallen gleiche Funde für mehrere an derselben Stelle, sie sollen
 * nebeneinander liegen. Bleibt in der Zelle des Wesens, damit nichts in einer Wand landet.
 */
export function fundStelle(pos: readonly [number, number, number], owner: string, i: number): [number, number, number] {
  let h = 7;
  for (let k = 0; k < owner.length; k += 1) h = (h * 31 + owner.charCodeAt(k)) >>> 0;
  const a = h * 2.4 + i * 2.1;
  return [Math.floor(pos[0]) + 0.5 + Math.cos(a) * 0.36, pos[1], Math.floor(pos[2]) + 0.5 + Math.sin(a) * 0.36];
}

/**
 * Gemeldete Beute, die noch nicht erschienen ist, mit neu Erschienenem verrechnen: nur die Menge, um die ein Stapel wirklich
 * gewachsen ist. Was der Server auslässt (Rate, Entfernung), bleibt stehen und kommt später in den Beutel.
 */
export function settleAwaiting<T extends { item: string; count: number }>(awaiting: readonly T[], item: string, grown: number): T[] {
  let left = Math.max(0, grown);
  return awaiting.flatMap((a) => {
    if (a.item !== item || left === 0) return [a];
    const taken = Math.min(left, a.count);
    left -= taken;
    return taken === a.count ? [] : [{ ...a, count: a.count - taken }];
  });
}

/**
 * Gegenstände, die nie auf dem Boden liegen und nie in die eigene Kiste kommen, sondern immer im Beutel bleiben (#1802):
 * Beides reist mit dem Pass auch auf Geräte mit älterer App, die Unbekanntes beim Speichern wegwerfen. Der Beutel ist
 * davor sicher (Zähler im Inventarbuch bleiben erhalten).
 */
export const NUR_IM_BEUTEL: readonly string[] = ['brennofen', 'backofen'];

type Entries = Record<string, Drop>;

/** Liest den Zettel; Unlesbares und Unbekanntes fällt weg, nie ein Absturz. */
export function parseBeute(raw: string | null): Entries {
  const out: Entries = {};
  try {
    const all = raw ? (JSON.parse(raw) as unknown) : null;
    if (!all || typeof all !== 'object' || Array.isArray(all)) return out;
    for (const [id, v] of Object.entries(all as Record<string, unknown>)) {
      if (!Array.isArray(v) || !(ITEM_KEYS as readonly unknown[]).includes(v[0])) continue;
      const count = v[1] as unknown;
      if (typeof count === 'number' && Number.isInteger(count) && count > 0) out[id] = { item: v[0] as ItemKey, count };
    }
  } catch {
    // kaputter Zettel: nichts gutschreiben
  }
  return out;
}

/** Merkzettel der liegenden Beute; ein Gast (und ein gesperrter Speicher) merkt sie sich nur im Arbeitsspeicher. */
export class BeuteZettel {
  private memory: Entries = {};

  private read(): Entries {
    if (!inventoryWritable()) return {};
    try {
      return parseBeute(window.localStorage.getItem(BEUTE_KEY));
    } catch {
      return {};
    }
  }

  private write(entries: Entries): boolean {
    if (!inventoryWritable()) return false;
    try {
      const ids = Object.keys(entries);
      if (ids.length === 0) window.localStorage.removeItem(BEUTE_KEY);
      else window.localStorage.setItem(BEUTE_KEY, JSON.stringify(Object.fromEntries(ids.map((id) => [id, [entries[id]!.item, entries[id]!.count]]))));
      return true;
    } catch {
      return false;
    }
  }

  /** Menge dazuschreiben. Hat ein anderes Fenster den Eintrag schon geholt, zählt nur noch das Neue. */
  add(id: string, drop: Drop): void {
    const all = this.read();
    all[id] = { item: drop.item, count: (all[id]?.count ?? 0) + drop.count };
    if (this.write(all)) return;
    this.memory[id] = { item: drop.item, count: (this.memory[id]?.count ?? 0) + drop.count };
  }

  has(id: string): boolean {
    return id in this.memory || id in this.read();
  }

  /** Einträge einlösen: `book` bucht sie in den Beutel, erst danach verschwinden sie vom Zettel. `null` = alle, die er kennt. */
  take(ids: readonly string[] | null, book: (drops: Drop[]) => void): Drop[] {
    const stored = this.read();
    const wanted = ids ?? [...new Set([...Object.keys(stored), ...Object.keys(this.memory)])];
    const drops = wanted.flatMap((id) => [stored[id], this.memory[id]].filter((d): d is Drop => d !== undefined));
    if (drops.length === 0) return drops;
    book(drops);
    const hadStored = wanted.some((id) => id in stored);
    for (const id of wanted) {
      delete stored[id];
      delete this.memory[id];
    }
    if (hadStored) this.write(stored);
    return drops;
  }
}

const SELF = 'lokal';

/** Die Rolle des Servers im Browser: nimmt dieselben Vorgänge an und antwortet mit denselben Nachrichten. */
export class EigeneBeute {
  private readonly store = new WorldItemStore({ ownerMs: 0, lifetimeMs: FOREVER_MS, thirdMs: FOREVER_MS, max: BEUTE_MAX, maxPerOwner: BEUTE_MAX });

  constructor(
    /** Kennung dieses Besuchs: trennt die Einträge mehrerer Fenster auf dem gemeinsamen Zettel. */
    private readonly visit: string,
    private readonly zettel: BeuteZettel,
    /** Schreibt in den Beutel gut. */
    private readonly book: (drops: Drop[]) => void,
  ) {}

  private key = (id: string): string => `${this.visit}-${id}`;

  spawn(drops: readonly Drop[], pos: readonly [number, number, number], now: number): WorldItemsMessage {
    const appear = new Map<string, NonNullable<WorldItemsMessage['appear']>[number]>();
    const gone: WorldItemGone[] = [];
    for (const d of drops) {
      const change = this.store.spawn({ item: d.item, count: d.count, pos: [...pos], ownerId: SELF, ownerGroup: null, src: 'mine' }, now);
      this.zettel.add(this.key(change.entry.id), d);
      appear.set(change.entry.id, change.entry);
      gone.push(...change.gone);
    }
    // Verdrängtes geht nicht verloren, sondern in den Beutel.
    if (gone.length > 0) this.zettel.take(gone.map((g) => this.key(g.id)), this.book);
    for (const g of gone) appear.delete(g.id);
    return { now, appear: [...appear.values()], ...(gone.length > 0 ? { gone } : {}) };
  }

  /** Aufheben; gebucht wird hier (über den Zettel), die Antwort trägt deshalb nie eine Menge zum Buchen. */
  pickup(id: string, op: string, now: number): { message: WorldItemsMessage; drops: Drop[] } {
    const { result, gone } = this.store.pickup({ op, memberId: SELF, id, group: null, publicWorld: false }, now);
    if (!result.ok || result.repeat) return { message: { now, result, ...(gone.length > 0 ? { gone } : {}) }, drops: [] };
    const drops = this.zettel.take([this.key(id)], this.book);
    return { message: { now, result: { ...result, repeat: true }, gone }, drops };
  }

  /** Was ein anderes Fenster inzwischen in den Beutel gelegt hat, liegt hier nicht mehr. */
  sync(now: number): WorldItemsMessage {
    const gone = this.store.list().filter((i) => !this.zettel.has(this.key(i.id)));
    for (const g of gone) this.store.pickup({ op: `sync-${g.id}`, memberId: SELF, id: g.id, group: null, publicWorld: false }, now + 1e6);
    return { now, gone: gone.map((g) => ({ id: g.id, why: 'reset' as const })) };
  }

  /** Verlassen, Neuladen, Welt zurücksetzen: alles, was noch liegt, kommt in den Beutel. */
  collectAll(now: number): { message: WorldItemsMessage; drops: Drop[] } {
    const drops = this.zettel.take(this.store.list().map((i) => this.key(i.id)), this.book);
    return { message: { now, gone: this.store.clear() }, drops };
  }
}
