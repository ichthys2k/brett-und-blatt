/*
 * Bauvorlagen („Stempel“) für Voxel-Welten (#1640): kleine Bauwerke aus Blöcken, die als Ganzes
 * gewählt, gedreht und gesetzt werden. Rein, ohne three.js, DOM und Dateisystem.
 */

/** Ein Block einer Vorlage: relativ zur Südwestecke am Boden (`dy` 0 = unterste Lage). */
export type VorlagenBlock = readonly [dx: number, dy: number, dz: number, block: number];

export interface Vorlage {
  id: string;
  name: string;
  kategorie: string;
  /** Ausdehnung in Blöcken (Breite x, Höhe y, Tiefe z). */
  groesse: readonly [number, number, number];
  bloecke: readonly VorlagenBlock[];
}

/** Obergrenze je Vorlage, damit das Setzen im Netz in wenigen Sekunden durch ist. */
export const VORLAGE_MAX_BLOECKE = 500;

/** Baukasten zum Beschreiben einer Vorlage. Luft (0) löscht einen schon gesetzten Block. */
export class Bau {
  private readonly cells = new Map<string, VorlagenBlock>();

  set(x: number, y: number, z: number, block: number): this {
    const key = `${x},${y},${z}`;
    if (block === 0) this.cells.delete(key);
    else this.cells.set(key, [x, y, z, block]);
    return this;
  }

  /** Gefüllter Quader (Grenzen eingeschlossen). */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, block: number): this {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z += 1)
        for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) this.set(x, y, z, block);
    return this;
  }

  /** Nur die Hülle eines Quaders (Wände, Boden und Decke). */
  shell(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, block: number): this {
    const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)];
    const [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)];
    const [az, bz] = [Math.min(z0, z1), Math.max(z0, z1)];
    for (let y = ay; y <= by; y += 1)
      for (let z = az; z <= bz; z += 1)
        for (let x = ax; x <= bx; x += 1)
          if (x === ax || x === bx || y === ay || y === by || z === az || z === bz) this.set(x, y, z, block);
    return this;
  }

  /** Waagerechte Scheibe (Kreis oder Ellipse) in Höhe `y` um (cx, cz). */
  disc(cx: number, y: number, cz: number, rx: number, rz: number, block: number): this {
    for (let z = Math.ceil(cz - rz); z <= Math.floor(cz + rz); z += 1)
      for (let x = Math.ceil(cx - rx); x <= Math.floor(cx + rx); x += 1)
        if (((x - cx) / (rx + 0.35)) ** 2 + ((z - cz) / (rz + 0.35)) ** 2 <= 1) this.set(x, y, z, block);
    return this;
  }

  /** Aus Textzeilen: je Lage eine Liste von Zeilen, Zeichen → Block laut `legende`, Leerzeichen = nichts. */
  raster(lagen: readonly (readonly string[])[], legende: Readonly<Record<string, number>>): this {
    lagen.forEach((lage, y) => lage.forEach((zeile, z) => [...zeile].forEach((ch, x) => {
      const id = legende[ch];
      if (id !== undefined) this.set(x, y, z, id);
    })));
    return this;
  }

  fertig(id: string, name: string, kategorie: string): Vorlage {
    const bloecke = [...this.cells.values()];
    if (bloecke.length === 0) throw new Error(`Vorlage ${id} ist leer.`);
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const [x, y, z] of bloecke) {
      minX = Math.min(minX, x); minY = Math.min(minY, y); minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); maxZ = Math.max(maxZ, z);
    }
    const normiert = bloecke
      .map(([x, y, z, b]): VorlagenBlock => [x - minX, y - minY, z - minZ, b])
      .sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]); // von unten nach oben bauen
    return { id, name, kategorie, groesse: [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1], bloecke: normiert };
  }
}

/** Dreht die Blöcke einer Vorlage um `viertel` Vierteldrehungen (0–3) um die Hochachse. */
export function drehe(vorlage: Vorlage, viertel: number): { groesse: readonly [number, number, number]; bloecke: readonly VorlagenBlock[] } {
  const q = ((Math.trunc(viertel) % 4) + 4) % 4;
  const [w, h, d] = vorlage.groesse;
  if (q === 0) return { groesse: vorlage.groesse, bloecke: vorlage.bloecke };
  const bloecke = vorlage.bloecke.map(([x, y, z, b]): VorlagenBlock => {
    if (q === 1) return [d - 1 - z, y, x, b];
    if (q === 2) return [w - 1 - x, y, d - 1 - z, b];
    return [z, y, w - 1 - x, b];
  });
  return { groesse: q === 2 ? [w, h, d] : [d, h, w], bloecke };
}

/** Weltkoordinaten aller Blöcke, wenn die Vorlage mit Mitte der Grundfläche bei (wx, wz) und Boden auf Höhe `wy` steht. */
export function vorlageInWelt(
  vorlage: Vorlage,
  viertel: number,
  wx: number,
  wy: number,
  wz: number,
): { x: number; y: number; z: number; block: number }[] {
  const g = drehe(vorlage, viertel);
  const ox = wx - (g.groesse[0] >> 1);
  const oz = wz - (g.groesse[2] >> 1);
  return g.bloecke.map(([x, y, z, block]) => ({ x: ox + x, y: wy + y, z: oz + z, block }));
}
