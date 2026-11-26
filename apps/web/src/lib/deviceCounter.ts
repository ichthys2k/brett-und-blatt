/**
 * Kennung dieses Geräts für Zähler, die nur wachsen (Partiebuch #142, Brezelbach #823): Jedes Gerät führt eigene
 * Zähler, beim Abgleich gilt je Gerät der größere Wert. Gilt für alle Pässe des Geräts (nicht in `SCOPED_KEYS`).
 */
export function deviceCounterId(): string {
  const key = 'brett-und-blatt:zaehler-geraet';
  try {
    const known = window.localStorage.getItem(key);
    if (known && /^[\w-]{4,60}$/.test(known)) return known;
    const fresh = `g${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
    window.localStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return 'geraet';
  }
}
