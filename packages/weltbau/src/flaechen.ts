/*
 * Gebiete (Welteditor Etappe 1): Statt einzelner Pflanzen speichert das Dokument gemalte Zellen mit Art, Dichte und
 * Zufallsvariante. Jedes Gerät rechnet daraus dieselben Teile. Von Hand gelöschte oder versetzte Pflanzen stehen wie bei
 * erzeugten Teilen in `weg`/`bewegt` (Kennung `s:<cx>_<cz>_<i>`). Rein, ohne three und DOM, unabhängig von der Welt.
 */
import type { KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { LIMITS, type AufgeloestesTeil, type BasisBlocker, type WeltBau } from './types';

/** Kantenlänge einer Gebietszelle in Metern (acht Zellen je Bauzone). */
export const FLAECHE_ZELLE = 4;

export type FlaechenArt = 'wiese' | 'blumen' | 'buesche' | 'wald' | 'nadelwald' | 'feld' | 'steine';
export type Dichte = 1 | 2 | 3;

export interface Flaeche {
  /** Zelle (x, z) im Raster zu `FLAECHE_ZELLE`. */
  c: [number, number];
  a: FlaechenArt;
  d: Dichte;
  /** Zufallsvariante 0–255 („neu würfeln“). */
  s: number;
}

interface Pflanze {
  model: string;
  /** Meter je Kenney-Einheit, von–bis. */
  skala: readonly [number, number];
}

export interface ArtBeschreibung {
  name: string;
  kit: string;
  pflanzen: readonly Pflanze[];
  /** Teile je Zelle für Dichte 1, 2 und 3. */
  anzahl: readonly [number, number, number];
  /** Punkte je Teil im Baubudget der Zone. */
  punkte: number;
}

const p = (model: string, von: number, bis: number): Pflanze => ({ model, skala: [von, bis] });

export const FLAECHEN_ARTEN: Readonly<Record<FlaechenArt, ArtBeschreibung>> = {
  wiese: { name: 'Wiese', kit: 'nature-kit', pflanzen: [p('grass', 2, 3), p('grass', 1.6, 2.4), p('plant_bushSmall', 1.4, 2), p('flower_yellowA', 1.6, 2.2)], anzahl: [2, 3, 5], punkte: 1 },
  blumen: { name: 'Blumen', kit: 'nature-kit', pflanzen: [p('flower_redA', 1.8, 2.4), p('flower_redC', 1.8, 2.4), p('flower_purpleA', 1.8, 2.4), p('flower_purpleC', 1.8, 2.4), p('flower_yellowB', 1.8, 2.4), p('grass', 1.6, 2.2)], anzahl: [2, 4, 6], punkte: 1 },
  buesche: { name: 'Büsche', kit: 'nature-kit', pflanzen: [p('plant_bush', 2, 3), p('plant_bushLarge', 2, 2.8), p('plant_bushSmall', 2, 3)], anzahl: [1, 2, 3], punkte: 2 },
  wald: { name: 'Laubwald', kit: 'nature-kit', pflanzen: [p('tree_default', 2.6, 3.6), p('tree_oak', 2.6, 3.4), p('tree_detailed', 2.6, 3.4), p('tree_fat', 2.4, 3.2), p('plant_bushLarge', 2, 2.6)], anzahl: [1, 2, 3], punkte: 4 },
  nadelwald: { name: 'Nadelwald', kit: 'nature-kit', pflanzen: [p('tree_pineDefaultA', 3, 4), p('tree_pineRoundA', 3, 4), p('tree_pineTallA', 2.6, 3.4), p('tree_pineSmallA', 3, 4)], anzahl: [1, 2, 3], punkte: 4 },
  feld: { name: 'Feld', kit: 'nature-kit', pflanzen: [p('crops_cornStageD', 2, 2.4)], anzahl: [4, 6, 9], punkte: 1 },
  steine: { name: 'Steine', kit: 'nature-kit', pflanzen: [p('rock_smallA', 2, 4), p('rock_smallC', 2, 4), p('rock_largeA', 1.6, 2.6), p('grass', 1.6, 2.4)], anzahl: [1, 2, 3], punkte: 2 },
};

export function istArt(v: unknown): v is FlaechenArt {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(FLAECHEN_ARTEN, v);
}

export function flaechenSchluessel(c: readonly [number, number]): string {
  return `${c[0]},${c[1]}`;
}

export function flaechenZelleVon(x: number, z: number): [number, number] {
  return [Math.floor(x / FLAECHE_ZELLE), Math.floor(z / FLAECHE_ZELLE)];
}

/** Punkte, die eine Zelle vom Baubudget ihrer Zone verbraucht. */
export function flaechenKosten(f: Pick<Flaeche, 'a' | 'd'>): number {
  const art = FLAECHEN_ARTEN[f.a];
  return art.anzahl[f.d - 1]! * art.punkte;
}

/** Zellen im Kreis um `(x, z)` mit Radius in Metern (mindestens die Zelle darunter). */
export function zellenImKreis(x: number, z: number, radius: number): [number, number][] {
  const [cx, cz] = flaechenZelleVon(x, z);
  const n = Math.ceil(radius / FLAECHE_ZELLE);
  const out: [number, number][] = [[cx, cz]];
  for (let i = cx - n; i <= cx + n; i += 1) {
    for (let j = cz - n; j <= cz + n; j += 1) {
      if (i === cx && j === cz) continue;
      if (Math.hypot((i + 0.5) * FLAECHE_ZELLE - x, (j + 0.5) * FLAECHE_ZELLE - z) <= radius) out.push([i, j]);
    }
  }
  return out;
}

/** Malt Zellen mit Art und Dichte; vorhandene werden überschrieben. Höchstens `LIMITS.flaechen` Zellen im Dokument. */
export function flaecheMalen(doc: WeltBau, zellen: ReadonlyArray<readonly [number, number]>, art: FlaechenArt, dichte: Dichte, variante = 0): { doc: WeltBau; voll: boolean } {
  const alle = new Map((doc.flaechen ?? []).map((f) => [flaechenSchluessel(f.c), f]));
  const neueArt: string[] = [];
  let voll = false;
  let geaendert = false;
  for (const c of zellen) {
    const k = flaechenSchluessel(c);
    const alt = alle.get(k);
    if (alt && alt.a === art && alt.d === dichte) continue;
    if (!alt && alle.size >= LIMITS.flaechen) {
      voll = true;
      continue;
    }
    if (alt && alt.a !== art) neueArt.push(k);
    alle.set(k, { c: [c[0], c[1]], a: art, d: dichte, s: alt && alt.a === art ? alt.s : variante });
    geaendert = true;
  }
  if (!geaendert) return { doc, voll };
  return { doc: ohneHandarbeit({ ...doc, flaechen: [...alle.values()] }, neueArt), voll };
}

/** Nimmt Gebiete weg, samt der Handänderungen an ihren Teilen. */
export function flaecheLoeschen(doc: WeltBau, zellen: ReadonlyArray<readonly [number, number]>): WeltBau {
  const weg = new Set(zellen.map(flaechenSchluessel));
  const rest = (doc.flaechen ?? []).filter((f) => !weg.has(flaechenSchluessel(f.c)));
  if (rest.length === (doc.flaechen?.length ?? 0)) return doc;
  const next = ohneHandarbeit({ ...doc }, [...weg]);
  if (rest.length > 0) next.flaechen = rest;
  else delete next.flaechen;
  return next;
}

/** Würfelt alle Zellen einer Art neu; Handänderungen an ihnen fallen dabei weg. */
export function neuWuerfeln(doc: WeltBau, art: FlaechenArt): WeltBau {
  const betroffen: string[] = [];
  const flaechen = (doc.flaechen ?? []).map((f) => {
    if (f.a !== art) return f;
    betroffen.push(flaechenSchluessel(f.c));
    return { ...f, s: (f.s + 1) % 256 };
  });
  return betroffen.length === 0 ? doc : ohneHandarbeit({ ...doc, flaechen }, betroffen);
}

/** Entfernt `weg`/`bewegt` für Teile der genannten Zellen. */
function ohneHandarbeit(doc: WeltBau, zellen: readonly string[]): WeltBau {
  if (zellen.length === 0) return doc;
  const vorsilben = new Set(zellen.map((k) => `s:${k.replace(',', '_')}`));
  const trifft = (id: string) => id.startsWith('s:') && vorsilben.has(id.slice(0, id.lastIndexOf('_')));
  return { ...doc, weg: doc.weg.filter((id) => !trifft(id)), bewegt: doc.bewegt.filter((b) => !trifft(b.id)) };
}

/** Fester Zufallswert 0 ≤ r < 1 aus Zelle, Variante, Teil und Zweck. */
function wurf(cx: number, cz: number, s: number, i: number, k: number): number {
  let h = Math.imul(cx ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(cz + 0x165667b1, 0x9e3779b1);
  h = Math.imul(h ^ (s * 31 + i * 1009 + k * 7919), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const rund = (v: number) => Math.round(v * 1000) / 1000;

/**
 * Die Teile aller Gebiete. `hoehe` gibt die Bodenhöhe; auf festen Blockern (Häuser, Mauern) und auf `belegt`-Flächen
 * (Straßen, Wasser) wächst nichts.
 */
export function streuen(flaechen: readonly Flaeche[], hoehe: (x: number, z: number) => number, belegt: readonly Pick<BasisBlocker, 'x0' | 'z0' | 'x1' | 'z1'>[] = []): AufgeloestesTeil[] {
  if (flaechen.length === 0) return [];
  // Grobes Raster über die belegten Flächen, damit die Prüfung je Teil schnell bleibt.
  const raster = new Map<string, Pick<BasisBlocker, 'x0' | 'z0' | 'x1' | 'z1'>[]>();
  const G = 16;
  for (const b of belegt) {
    for (let i = Math.floor(b.x0 / G); i <= Math.floor(b.x1 / G); i += 1) {
      for (let j = Math.floor(b.z0 / G); j <= Math.floor(b.z1 / G); j += 1) {
        const k = `${i},${j}`;
        const l = raster.get(k);
        if (l) l.push(b);
        else raster.set(k, [b]);
      }
    }
  }
  const frei = (x: number, z: number) => !raster.get(`${Math.floor(x / G)},${Math.floor(z / G)}`)?.some((b) => x >= b.x0 - 0.3 && x <= b.x1 + 0.3 && z >= b.z0 - 0.3 && z <= b.z1 + 0.3);
  const out: AufgeloestesTeil[] = [];
  for (const f of flaechen) {
    const art = FLAECHEN_ARTEN[f.a];
    const n = art.anzahl[f.d - 1]!;
    const [cx, cz] = f.c;
    // Teile verteilen sich auf ein kleines Raster je Zelle und wackeln darin, damit sie nicht klumpen.
    const spalten = Math.ceil(Math.sqrt(n));
    const feld = FLAECHE_ZELLE / spalten;
    const versatz = Math.floor(wurf(cx, cz, f.s, 0, 9) * spalten * spalten);
    for (let i = 0; i < n; i += 1) {
      const platz = (versatz + i) % (spalten * spalten);
      const reihe = f.a === 'feld';
      const jx = reihe ? 0.5 : 0.15 + 0.7 * wurf(cx, cz, f.s, i, 1);
      const jz = reihe ? 0.5 : 0.15 + 0.7 * wurf(cx, cz, f.s, i, 2);
      const x = rund(cx * FLAECHE_ZELLE + ((platz % spalten) + jx) * feld);
      const z = rund(cz * FLAECHE_ZELLE + (Math.floor(platz / spalten) + jz) * feld);
      if (Math.hypot(x, z) > LIMITS.radius || !frei(x, z)) continue;
      const pf = art.pflanzen[Math.floor(wurf(cx, cz, f.s, i, 3) * art.pflanzen.length)]!;
      const pos: KenneyVec3 = [x, rund(hoehe(x, z)), z];
      const rotY = (Math.floor(wurf(cx, cz, f.s, i, 4) * 4) * 90) as KenneyRotY;
      const scale = rund(pf.skala[0] + (pf.skala[1] - pf.skala[0]) * wurf(cx, cz, f.s, i, 5));
      out.push({ id: `s:${cx}_${cz}_${i}`, kit: art.kit, model: pf.model, pos, rotY, scale, from: 'streu', solid: false, neuImDokument: false });
    }
  }
  return out;
}
