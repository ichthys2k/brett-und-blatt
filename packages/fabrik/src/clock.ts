/** Uhr mit 4.096 Fächern. Was später ansteht, liegt geordnet im Zusatzspeicher. */
const SLOTS = 4096;

export class Clock<T> {
  private slots: (T[] | undefined)[] = new Array<T[] | undefined>(SLOTS);
  private inSlots = 0;
  /** Nach Takt absteigend, das Nächste steht hinten. */
  private later: { tick: number; item: T }[] = [];

  /** `tick` muss nach `now` liegen. */
  add(now: number, tick: number, item: T): void {
    if (tick <= now) throw new Error('Termin liegt nicht in der Zukunft');
    if (tick - now < SLOTS) {
      this.put(tick, item);
      return;
    }
    let low = 0;
    let high = this.later.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (this.later[mid]!.tick > tick) low = mid + 1;
      else high = mid;
    }
    this.later.splice(low, 0, { tick, item });
  }

  private put(tick: number, item: T): void {
    const slot = tick % SLOTS;
    const list = this.slots[slot];
    if (list) list.push(item);
    else this.slots[slot] = [item];
    this.inSlots++;
  }

  /** Nächster Takt nach `now`, an dem etwas ansteht, höchstens `limit`. Sonst `limit + 1`. */
  next(now: number, limit: number): number {
    let far = this.later[this.later.length - 1];
    if (this.inSlots === 0) return far && far.tick <= limit ? far.tick : limit + 1;
    for (let tick = now + 1; tick <= limit; tick++) {
      far = this.later[this.later.length - 1];
      if (this.slots[tick % SLOTS] || (far && far.tick === tick)) return tick;
    }
    return limit + 1;
  }

  /** Holt alles für `tick` heraus. Takte dazwischen müssen leer gewesen sein. */
  take(tick: number): T[] {
    const slot = tick % SLOTS;
    const list = this.slots[slot] ?? [];
    this.slots[slot] = undefined;
    this.inSlots -= list.length;
    while (this.later.length > 0 && this.later[this.later.length - 1]!.tick <= tick) list.push(this.later.pop()!.item);
    return list;
  }
}
