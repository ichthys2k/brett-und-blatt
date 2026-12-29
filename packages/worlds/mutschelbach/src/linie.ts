/** Abstand eines Punkts zu einem Linienzug in Metern (x nach Osten, z nach Süden). */
export function linienAbstand(px: number, pz: number, linie: readonly (readonly [number, number])[]): number {
  // Verglichen wird in Quadraten: `Math.hypot` je Abschnitt ist teuer, und diese Funktion läuft je Bodenpunkt.
  let best = Infinity;
  let [wx, wz] = [Infinity, Infinity];
  for (let i = 0; i + 1 < linie.length; i += 1) {
    const [ax, az] = linie[i]!;
    const [bx, bz] = linie[i + 1]!;
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
    const [ux, uz] = [px - (ax + t * dx), pz - (az + t * dz)];
    const q = ux * ux + uz * uz;
    if (q < best) {
      best = q;
      [wx, wz] = [ux, uz];
    }
  }
  return Math.hypot(wx, wz);
}
