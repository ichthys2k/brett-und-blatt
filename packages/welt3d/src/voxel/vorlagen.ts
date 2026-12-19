import { BLOCK_BAND_NORD, BLOCK_BAND_OST, BLOCK_BAND_SUED, BLOCK_BAND_WEST } from './chunks';
import { META_DIR_MASK, shapeOf } from './shapes';

/*
 * Bauvorlagen („Stempel“) für Voxel-Welten (#1640): kleine Bauwerke aus Blöcken, die als Ganzes
 * gewählt, gedreht und gesetzt werden. Rein, ohne three.js, DOM und Dateisystem.
 * Seit den Bauwerkzeugen (Welten-Ausbau 3.E, #1845) trägt ein Block optional seinen Zustand (`meta`, 5. Element), und
 * Drehen und Spiegeln drehen Richtung von Formblöcken und Förderbändern mit.
 */

/** Ein Block einer Vorlage: relativ zur Südwestecke am Boden (`dy` 0 = unterste Lage); `meta` fehlt = 0. */
export type VorlagenBlock = readonly [dx: number, dy: number, dz: number, block: number, meta?: number];

/** Förderbänder je Richtung (0 Nord, 1 Ost, 2 Süd, 3 West). */
const BAND_BY_FACING: readonly number[] = [BLOCK_BAND_NORD, BLOCK_BAND_OST, BLOCK_BAND_SUED, BLOCK_BAND_WEST];

/** Formblöcke mit Richtung im Zustand (Bits 0–1). Halbstufe und Zaun haben keine Richtung. */
function hasFacing(block: number): boolean {
  const s = shapeOf(block);
  return s === 'stairs' || s === 'trapdoor' || s === 'door' || s === 'gate';
}

/** Block und Zustand nach `viertel` Vierteldrehungen im Uhrzeigersinn (von oben: Nord → Ost → Süd → West). */
export function dreheZustand(block: number, meta: number, viertel: number): readonly [number, number] {
  const q = ((Math.trunc(viertel) % 4) + 4) % 4;
  if (q === 0) return [block, meta];
  const band = BAND_BY_FACING.indexOf(block);
  if (band >= 0) return [BAND_BY_FACING[(band + q) % 4]!, meta];
  if (!hasFacing(block)) return [block, meta];
  return [block, (meta & ~META_DIR_MASK) | (((meta & META_DIR_MASK) + q) % 4)];
}

/** Block und Zustand gespiegelt: Achse `x` tauscht Ost und West, Achse `z` Nord und Süd. */
export function spiegeleZustand(block: number, meta: number, achse: 'x' | 'z'): readonly [number, number] {
  const flip = (f: number) => (achse === 'x' ? (f === 1 ? 3 : f === 3 ? 1 : f) : f === 0 ? 2 : f === 2 ? 0 : f);
  const band = BAND_BY_FACING.indexOf(block);
  if (band >= 0) return [BAND_BY_FACING[flip(band)]!, meta];
  if (!hasFacing(block)) return [block, meta];
  return [block, (meta & ~META_DIR_MASK) | flip(meta & META_DIR_MASK)];
}

/** Block einer Vorlage mit Zustand; `meta` 0 entfällt (kurze Form wie bisher). */
export function vorlagenBlock(x: number, y: number, z: number, block: number, meta = 0): VorlagenBlock {
  return meta ? [x, y, z, block, meta] : [x, y, z, block];
}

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

  set(x: number, y: number, z: number, block: number, meta = 0): this {
    const key = `${x},${y},${z}`;
    if (block === 0) this.cells.delete(key);
    else this.cells.set(key, vorlagenBlock(x, y, z, block, meta));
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
      .map(([x, y, z, b, m]): VorlagenBlock => vorlagenBlock(x - minX, y - minY, z - minZ, b, m ?? 0))
      .sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]); // von unten nach oben bauen
    return { id, name, kategorie, groesse: [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1], bloecke: normiert };
  }
}

/**
 * Dreht die Blöcke einer Vorlage um `viertel` Vierteldrehungen (0–3) im Uhrzeigersinn um die Hochachse; Richtung von
 * Formblöcken (Treppe, Tür, Zauntor, Falltür) und Förderbändern dreht mit (3.E, #1845).
 */
export function drehe(vorlage: Vorlage, viertel: number): { groesse: readonly [number, number, number]; bloecke: readonly VorlagenBlock[] } {
  const q = ((Math.trunc(viertel) % 4) + 4) % 4;
  const [w, h, d] = vorlage.groesse;
  if (q === 0) return { groesse: vorlage.groesse, bloecke: vorlage.bloecke };
  const bloecke = vorlage.bloecke.map(([x, y, z, b, m]): VorlagenBlock => {
    const [nb, nm] = dreheZustand(b, m ?? 0, q);
    if (q === 1) return vorlagenBlock(d - 1 - z, y, x, nb, nm);
    if (q === 2) return vorlagenBlock(w - 1 - x, y, d - 1 - z, nb, nm);
    return vorlagenBlock(z, y, w - 1 - x, nb, nm);
  });
  return { groesse: q === 2 ? [w, h, d] : [d, h, w], bloecke };
}

/** Spiegelt eine Vorlage an der Achse `x` (links ↔ rechts) oder `z` (vorn ↔ hinten), Zustände mit (3.E, #1845). */
export function spiegele(vorlage: Vorlage, achse: 'x' | 'z'): Vorlage {
  const [w, , d] = vorlage.groesse;
  const bloecke = vorlage.bloecke
    .map(([x, y, z, b, m]): VorlagenBlock => {
      const [nb, nm] = spiegeleZustand(b, m ?? 0, achse);
      return achse === 'x' ? vorlagenBlock(w - 1 - x, y, z, nb, nm) : vorlagenBlock(x, y, d - 1 - z, nb, nm);
    })
    .sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
  return { ...vorlage, bloecke };
}

/** Weltkoordinaten aller Blöcke, wenn die Vorlage mit Mitte der Grundfläche bei (wx, wz) und Boden auf Höhe `wy` steht. */
export function vorlageInWelt(
  vorlage: Vorlage,
  viertel: number,
  wx: number,
  wy: number,
  wz: number,
): { x: number; y: number; z: number; block: number; meta: number }[] {
  const g = drehe(vorlage, viertel);
  const ox = wx - (g.groesse[0] >> 1);
  const oz = wz - (g.groesse[2] >> 1);
  return g.bloecke.map(([x, y, z, block, meta]) => ({ x: ox + x, y: wy + y, z: oz + z, block, meta: meta ?? 0 }));
}
