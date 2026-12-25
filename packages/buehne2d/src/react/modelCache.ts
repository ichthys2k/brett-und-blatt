/** Zwischenspeicher mit Obergrenze: Darüber fällt der am längsten ungenutzte Eintrag weg und wird freigegeben. */
export function createLimitedCache<T>(limit: number, release: (value: T) => void) {
  const items = new Map<string, T>();
  return {
    get(key: string, build: () => T): T {
      const found = items.get(key);
      const value = found ?? build();
      if (found !== undefined) items.delete(key);
      items.set(key, value);
      while (items.size > limit) {
        const [oldest, old] = items.entries().next().value!;
        items.delete(oldest);
        release(old);
      }
      return value;
    },
    clear(): void {
      for (const value of items.values()) release(value);
      items.clear();
    },
  };
}
