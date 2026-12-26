/** Abstand eines Punkts zu einem Linienzug in Metern (x nach Osten, z nach Süden). */
export function linienAbstand(px: number, pz: number, linie: readonly (readonly [number, number])[]): number {
  let best = Infinity;
  for (let i = 0; i + 1 < linie.length; i += 1) {
    const [ax, az] = linie[i]!;
    const [bx, bz] = linie[i + 1]!;
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(px - (ax + t * dx), pz - (az + t * dz)));
  }
  return best;
}
