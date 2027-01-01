import { hasKenneyModel, placementBox, type KenneyRotY, type KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { drehePunkt, ZELLE } from './raster';
import type { AufgeloestesTeil, TeilSpec } from './types';

/*
 * Gebäude-Baukasten: erzeugt Teile für ein Haus aus Grundriss, Dach auf eine Auswahl und Vorlagen (Stempel). Gleiche
 * Aufstellung wie die Häuser der Stadt (`stadt.ts` in Mutschelbach), damit Selbstgebautes dazu passt. Rein.
 */

const TOWN = 'fantasy-town-kit';
export type Seite = 'n' | 's' | 'o' | 'w';
const NACH_AUSSEN: Record<Seite, KenneyRotY> = { o: 0, n: 90, w: 180, s: 270 };
/** Dicke der Wandplatten: Modell 0,1 tief, gestreckt auf 0,24 m (wie im Dorf). */
const PLATTE = 2.4;

/** Wandplatte (Tür, Fenster) knapp außen vor einer Wand, `edge` Außenkante, `mid` Mitte entlang der Wand. */
export function platte(model: string, seite: Seite, edge: number, mid: number, len: number, y: number, h: number): TeilSpec {
  const off = PLATTE * 0.5;
  const t = 0.24;
  const rotY = NACH_AUSSEN[seite];
  const scale: KenneyVec3 = [PLATTE, h, len];
  const pos: KenneyVec3 = seite === 'o' ? [edge + t - off, y, mid] : seite === 'w' ? [edge - t + off, y, mid] : seite === 'n' ? [mid, y, edge - t + off] : [mid, y, edge + t - off];
  return { kit: TOWN, model, pos, rotY, scale };
}

/** Satteldach aus zwei Dachflächen über dem Grundriss; der First läuft entlang der längeren Seite. */
export function satteldach(x0: number, z0: number, x1: number, z1: number, y: number, hoehe: number): TeilSpec[] {
  const w = x1 - x0;
  const d = z1 - z0;
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  const mk = (pos: KenneyVec3, rotY: KenneyRotY, scale: KenneyVec3): TeilSpec => ({ kit: TOWN, model: 'roof-high', pos, rotY, scale });
  if (w >= d) {
    const half = d / 2 + 0.3;
    return [mk([mx, y, mz - half / 2 + 0.15], 270, [half, hoehe, w + 0.4]), mk([mx, y, mz + half / 2 - 0.15], 90, [half, hoehe, w + 0.4])];
  }
  const half = w / 2 + 0.3;
  return [mk([mx - half / 2 + 0.15, y, mz], 0, [half, hoehe, d + 0.4]), mk([mx + half / 2 - 0.15, y, mz], 180, [half, hoehe, d + 0.4])];
}

export interface HausOptionen {
  /** Mitte des Grundrisses in Metern (liegt auf dem Raster, wenn die Zellenzahl ungerade ist). */
  x: number;
  z: number;
  /** Breite (x) und Tiefe (z) in Zellen, 2 bis 10. */
  breite: number;
  tiefe: number;
  etagen: 1 | 2 | 3;
  tuer: Seite;
  stil: 'verputzt' | 'holz';
  dach: 'satteldach' | 'keins';
  kamin: boolean;
  /** Grundhöhe über dem Boden (Stapeln), meist 0. */
  y?: number;
}

export const HAUS_STANDARD: Omit<HausOptionen, 'x' | 'z'> = { breite: 3, tiefe: 3, etagen: 1, tuer: 's', stil: 'verputzt', dach: 'satteldach', kamin: true };

/** Grundfläche des Hauses in Metern, für Hinweise und Vorschau. */
export function hausFlaeche(o: Pick<HausOptionen, 'x' | 'z' | 'breite' | 'tiefe'>): { x0: number; z0: number; x1: number; z1: number } {
  const w = o.breite * ZELLE;
  const d = o.tiefe * ZELLE;
  return { x0: o.x - w / 2, z0: o.z - d / 2, x1: o.x + w / 2, z1: o.z + d / 2 };
}

/** Teile eines Hauses: glatter Block, Dach, Tür und Fenster ringsum, optional Kamin. */
export function haus(o: HausOptionen): TeilSpec[] {
  const breite = Math.max(2, Math.min(10, Math.round(o.breite)));
  const tiefe = Math.max(2, Math.min(10, Math.round(o.tiefe)));
  const y = o.y ?? 0;
  const w = breite * ZELLE;
  const d = tiefe * ZELLE;
  const h = o.etagen * 3 + 0.6;
  const holz = o.stil === 'holz';
  const out: TeilSpec[] = [{ kit: TOWN, model: holz ? 'wall-wood-block' : 'wall-block', pos: [o.x, y, o.z], rotY: 0, scale: [w, h, d], solid: true }];
  if (o.dach === 'satteldach') out.push(...satteldach(o.x - w / 2, o.z - d / 2, o.x + w / 2, o.z + d / 2, y + h, 2.2));
  if (o.kamin && o.dach === 'satteldach') out.push({ kit: TOWN, model: 'chimney', pos: [o.x + w * 0.28, y + h + 0.7, o.z - d * 0.18], rotY: 0, scale: ZELLE * 0.9 });
  for (const seite of ['n', 's', 'o', 'w'] as const) {
    const waagrecht = seite === 'n' || seite === 's';
    const laenge = waagrecht ? w : d;
    const edge = seite === 'o' ? o.x + w / 2 : seite === 'w' ? o.x - w / 2 : seite === 'n' ? o.z - d / 2 : o.z + d / 2;
    const mitteLinie = waagrecht ? o.x : o.z;
    const n = Math.max(1, Math.round(laenge / ZELLE));
    for (let k = 0; k < n; k += 1) {
      const m = mitteLinie - laenge / 2 + ((k + 0.5) * laenge) / n;
      for (let e = 0; e < o.etagen; e += 1) {
        const tuer = seite === o.tuer && e === 0 && k === Math.floor(n / 2);
        const modell = tuer ? (holz ? 'wall-wood-doorway-round' : 'wall-doorway-round') : holz ? 'wall-wood-window-shutters' : 'wall-window-shutters';
        out.push(platte(modell, seite, edge, m, laenge / n, y + e * 3, 3));
      }
    }
  }
  return out.filter((t) => hasKenneyModel(t));
}

/** Dach über einer Auswahl fester Teile: Grundriss und Oberkante aus den Boxen, Höhe des Dachs begrenzt. */
export function dachFuer(sel: readonly AufgeloestesTeil[], hoehe = 2.2): TeilSpec[] {
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  let top = -Infinity;
  for (const t of sel) {
    if (!hasKenneyModel(t) || !t.solid) continue;
    const b = placementBox(t);
    x0 = Math.min(x0, b.min[0]);
    z0 = Math.min(z0, b.min[2]);
    x1 = Math.max(x1, b.max[0]);
    z1 = Math.max(z1, b.max[2]);
    top = Math.max(top, b.max[1]);
  }
  if (!Number.isFinite(top)) return [];
  return satteldach(x0, z0, x1, z1, top, Math.max(0.8, Math.min(4, hoehe)));
}

export interface Vorlage {
  id: string;
  name: string;
  /** Teile relativ zur Mitte (x, z) der Vorlage; y bleibt wie gespeichert. */
  teile: TeilSpec[];
}

/** Macht aus einer Auswahl eine Vorlage, die auf eine Zelle der Mitte gerastet ist. */
export function vorlageAus(sel: readonly AufgeloestesTeil[], name: string, id: string): Vorlage | null {
  if (sel.length === 0) return null;
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const t of sel) {
    x0 = Math.min(x0, t.pos[0]);
    x1 = Math.max(x1, t.pos[0]);
    z0 = Math.min(z0, t.pos[2]);
    z1 = Math.max(z1, t.pos[2]);
  }
  const cx = Math.round((x0 + x1) / 2 / ZELLE) * ZELLE;
  const cz = Math.round((z0 + z1) / 2 / ZELLE) * ZELLE;
  const teile = sel.map((t) => {
    const s: TeilSpec = { kit: t.kit, model: t.model, pos: [Math.round((t.pos[0] - cx) * 1000) / 1000, Math.round(t.pos[1] * 1000) / 1000, Math.round((t.pos[2] - cz) * 1000) / 1000], rotY: t.rotY ?? 0 };
    if (t.scale !== undefined) s.scale = t.scale;
    if (t.solid) s.solid = true;
    return s;
  });
  return { id, name: name.slice(0, 40) || 'Vorlage', teile };
}

/**
 * Stempelt eine Vorlage an `(x, z)` um `viertel` mal 90° gedreht. `gespiegelt` vertauscht zuerst links und rechts (x): Plätze und
 * Blickrichtungen werden gespiegelt, die einzelnen Modelle selbst nicht. Die gespeicherte Vorlage bleibt unverändert.
 */
export function stempeln(v: Vorlage, x: number, z: number, viertel = 0, gespiegelt = false): TeilSpec[] {
  const n = ((viertel % 4) + 4) % 4;
  return v.teile.map((t) => {
    let px = gespiegelt ? -t.pos[0] : t.pos[0];
    const rot = gespiegelt ? 180 - t.rotY : t.rotY;
    let pz = t.pos[2];
    for (let i = 0; i < n; i += 1) [px, pz] = drehePunkt(px, pz, 0, 0, 90);
    const s: TeilSpec = { ...t, pos: [x + px, t.pos[1], z + pz], rotY: ((((rot + 90 * n) % 360) + 360) % 360) as KenneyRotY };
    return s;
  });
}
