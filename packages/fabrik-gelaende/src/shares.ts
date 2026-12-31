/*
 * Baulager je Person in der öffentlichen Stadt (Cornelius, 29.12.2026: Material nimmt nur, wer es gebracht hat). Der Rechenkern
 * kennt je Platz nur einen Bestand. Solange jemand am Zug ist, liegt dort deshalb der eigene, danach wieder der gemeinsame: So
 * gelten Preise, Gutschriften und der Inhalt abgerissener Lager ohne eigene Regeln. Gesichert als Eintrag `vorrat`. Rein.
 */
import { WARES, type Site } from '@brett-und-blatt/fabrik';

const PERSON = /^[\w-]{1,40}$/;

export class Shares {
  /** Werkort → Person → Menge je Ware. */
  private readonly sites = new Map<number, Map<string, number[]>>();
  /** Wessen Bestand gerade auf einem Platz liegt. */
  private readonly active = new Map<number, string>();

  /** Was `who` auf diesem Platz hat, je Ware. */
  of(site: Pick<Site, 'id'>, who: string): readonly number[] {
    return this.sites.get(site.id)?.get(who) ?? WARES.map(() => 0);
  }

  /** Führt `run` aus, als wäre der Bestand des Platzes der von `who`. */
  during<T>(site: Site, who: string, run: () => T): T {
    const outer = this.active.get(site.id);
    if (outer === who) return run();
    this.active.set(site.id, who);
    const all = site.stock.slice();
    const put = (goods: readonly number[]): void => goods.forEach((n, ware) => { site.stock[ware] = n; });
    put(this.of(site, who));
    try {
      return run();
    } finally {
      if (outer === undefined) this.active.delete(site.id);
      else this.active.set(site.id, outer);
      const people = this.sites.get(site.id) ?? new Map<string, number[]>();
      if (site.stock.some((n) => n > 0)) people.set(who, site.stock.slice());
      else people.delete(who);
      if (people.size > 0) this.sites.set(site.id, people);
      else this.sites.delete(site.id);
      put(all);
    }
  }

  /** Der Platz ist weg. */
  drop(site: number): void {
    this.sites.delete(site);
  }

  forget(who: string): void {
    for (const [id, people] of [...this.sites]) if (people.delete(who) && people.size === 0) this.sites.delete(id);
  }

  /** `null`, solange niemand etwas hat. */
  text(): string | null {
    if (this.sites.size === 0) return null;
    return JSON.stringify([...this.sites].sort(([a], [b]) => a - b).map(([id, people]) => [
      id, [...people].sort(([a], [b]) => (a < b ? -1 : 1)).map(([who, goods]) => [who, goods.flatMap((n, ware) => (n > 0 ? [[ware, n]] : []))]),
    ]));
  }

  /** Beschädigtes zählt als leer: Daran darf kein Stand scheitern. */
  static from(text: string | undefined): Shares {
    const shares = new Shares();
    if (text === undefined) return shares;
    try {
      for (const [id, people] of JSON.parse(text) as [number, [string, [number, number][]][]][]) {
        const mine = new Map<string, number[]>();
        for (const [who, list] of people) {
          const goods = WARES.map(() => 0);
          for (const [ware, n] of list) if (goods[ware] !== undefined && Number.isSafeInteger(n) && n > 0) goods[ware] = n;
          if (PERSON.test(who) && goods.some((n) => n > 0)) mine.set(who, goods);
        }
        if (Number.isSafeInteger(id) && mine.size > 0) shares.sites.set(id, mine);
      }
    } catch {
      return new Shares();
    }
    return shares;
  }
}
