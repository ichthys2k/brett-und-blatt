/*
 * Was auf der Karte steht: Häuser und Mauern (aus den Blockern), Straßen, Bretter der Brücken, Bäume, Felsen und Zelte
 * (Wald, Echaz-Auen und die Streuung der Landschaften). In Rasterfeldern abgelegt und erst bei Bedarf berechnet. Rein.
 */
import { echazAuen } from '../auen';
import { HAENGEBRUECKEN, HB, SCHLUCHT } from '../bambus';
import { baueBiome, type BiomTeil } from '../biome';
import { ALLE_BIOME, landschaftWelt } from '../biome/index';
import { REGENBRUECKEN } from '../regenwald';
import { BRUECKE_HALB, halbeLaenge } from '../bruecke';
import { BRUECKEN } from '../brueckenOrte';
import { gasthof } from '../gasthof';
import { muehle, RAD_R } from '../muehle';
import { FELDFLUR, freieParzellen } from '../feldflur';
import { LAGEN, rectWelt, type Lage } from '../lage';
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { CELL, type WeltTeil } from '../spec';
import { BLOCK_B, SOCKEL, TAFEL, TURMPLATZ_DA } from '../turm/platz';
import type { Welt } from '../welt';

export interface Rechteck2 {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export type KartenDing =
  | ({ art: 'dach' | 'mauer' | 'strasse' | 'bretter' | 'parzelle' } & Rechteck2)
  | { art: 'baum' | 'fels' | 'zelt' | 'kaktus'; x: number; z: number; r: number; farbe?: readonly [number, number, number] };

/** Blocker, die auf der Karte als Gebäude bzw. Mauer erscheinen. */
const DACH = /^(haus|fuell-haus|brettgasse-haeuser|rathaus|gasthaus|laden|marienkirche|schachturm|labor$|markt|stadtneu-haus|stadtneu-glockenturm)/;
/* Die Herkünfte `stadtneu-…`, `viertel-wirtshaus-…` und die Bahnhofstore gibt es nur in der neuen Stadt (`stadt=neu`). */
const MAUER = /^(stadtmauer|achalm|tuebinger-tor|nordtor|gartentor|bahnhofstor|stadtneu-(mauer|zeile|kirchberg)|viertel-wirtshaus-(mauer|tor))/;

/** Kantenlänge eines Ablagefelds in Metern. */
const FELD = 128;

const groesse = (s: number | readonly number[] | undefined): number => (s === undefined ? 1 : typeof s === 'number' ? s : s[0]!);

function ausTeil(t: { model: string; pos: readonly number[]; scale?: number | readonly number[]; farbe?: readonly [number, number, number] }): KartenDing | null {
  const [x, z] = [t.pos[0]!, t.pos[2]!];
  const s = groesse(t.scale);
  const farbe = t.farbe ? { farbe: t.farbe } : {};
  if (/^tree|^crops_bamboo/.test(t.model)) return { art: 'baum', x, z, r: Math.max(0.9, Math.min(6, s * (t.model.startsWith('crops') ? 0.35 : 0.42))), ...farbe };
  if (/^cactus/.test(t.model)) return { art: 'kaktus', x, z, r: Math.max(0.6, s * 0.2), ...farbe };
  if (/^(rock|stone|cliff)/.test(t.model)) return s < 2 ? null : { art: 'fels', x, z, r: Math.min(5, s * 0.35), ...farbe };
  if (/^tent/.test(t.model)) return { art: 'zelt', x, z, r: Math.max(1.5, s * 0.5), ...farbe };
  return null;
}

export class KartenObjekte {
  private readonly fest = new Map<string, KartenDing[]>();
  private readonly gestreut = new Map<string, KartenDing[]>();

  constructor(private readonly welt: Welt) {
    for (const b of welt.blocker) {
      const art = DACH.test(b.from) ? 'dach' : MAUER.test(b.from) ? 'mauer' : null;
      if (art) this.lege({ art, x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1 });
    }
    for (const t of welt.teile) {
      if (t.from === 'wald') this.lege(ausTeil(t));
      // Die neuen Wege sind lange, gestreckte Platten: ihr ganzer Grundriss zählt.
      else if (t.from === 'stadtneu-wege') {
        const { min, max } = placementBox(t as WeltTeil);
        this.lege({ art: 'strasse', x0: min[0], z0: min[2], x1: max[0], z1: max[2] });
      } else if (t.model === 'road') this.lege({ art: 'strasse', x0: t.pos[0]! - CELL / 2, z0: t.pos[2]! - CELL / 2, x1: t.pos[0]! + CELL / 2, z1: t.pos[2]! + CELL / 2 });
      else if (t.from === 'schmuck') this.lege(ausTeil(t));
    }
    const orte = baueBiome(welt, ALLE_BIOME, { ohneStreuung: true, gebaut: welt.kollision });
    for (const t of [...orte.gross, ...echazAuen(welt).teile]) this.lege(ausTeil(t as BiomTeil));
    for (const b of BRUECKEN) {
      const [hx, hz] = b.achse === 'z' ? [BRUECKE_HALB, halbeLaenge(b)] : [halbeLaenge(b), BRUECKE_HALB];
      this.lege({ art: 'bretter', x0: b.x - hx, z0: b.z - hz, x1: b.x + hx, z1: b.z + hz });
    }
    for (const t of gasthof(welt)?.teile ?? []) if (/^roof/.test(t.model)) this.lege({ art: 'dach', x0: t.pos[0]! - 1.2, z0: t.pos[2]! - 1.2, x1: t.pos[0]! + 1.2, z1: t.pos[2]! + 1.2 });
    const m = muehle(welt);
    if (m) {
      for (const b of m.blocker.slice(0, 1)) this.lege({ art: 'dach', x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1 });
      this.lege({ art: 'bretter', x0: m.rad.x - RAD_R, z0: m.rad.z - 0.85, x1: m.rad.x + RAD_R, z1: m.rad.z + 0.85 });
    }
    // Feldflur: die abgesteckten Parzellen; Turmplatz: Sockel und Tafel.
    for (const p of freieParzellen(welt)) this.lege({ art: 'parzelle', x0: p.x - FELDFLUR.breite / 2 + 0.7, z0: p.z - FELDFLUR.tiefe / 2 + 0.7, x1: p.x + FELDFLUR.breite / 2 - 0.7, z1: p.z + FELDFLUR.tiefe / 2 - 0.7 });
    for (const [x, z] of TURMPLATZ_DA ? SOCKEL : []) this.lege({ art: 'mauer', x0: x - BLOCK_B / 2, z0: z - BLOCK_B / 2, x1: x + BLOCK_B / 2, z1: z + BLOCK_B / 2 });
    if (TURMPLATZ_DA) this.lege({ art: 'bretter', x0: TAFEL.x - 0.4, z0: TAFEL.z - 1.3, x1: TAFEL.x + 0.4, z1: TAFEL.z + 1.3 });
    const bruecke = (l: Lage, x: number, z: number, lang: number) => this.lege({ art: 'bretter', ...rectWelt(l, { x0: x - lang, z0: z - 1.6, x1: x + lang, z1: z + 1.6 }) });
    for (const z of HAENGEBRUECKEN) bruecke(LAGEN.bambus, SCHLUCHT.x, z, HB.lang);
    for (const b of REGENBRUECKEN) bruecke(LAGEN.regen, b.x, b.z, b.lang);
  }

  private lege(d: KartenDing | null): void {
    if (!d) return;
    const x = 'x' in d ? d.x : (d.x0 + d.x1) / 2;
    const z = 'z' in d ? d.z : (d.z0 + d.z1) / 2;
    const key = `${Math.floor(x / FELD)},${Math.floor(z / FELD)}`;
    const da = this.fest.get(key);
    if (da) da.push(d);
    else this.fest.set(key, [d]);
  }

  private streuung(ix: number, iz: number): KartenDing[] {
    const key = `${ix},${iz}`;
    let da = this.gestreut.get(key);
    if (!da) {
      const ausschnitt = { x0: ix * FELD, z0: iz * FELD, x1: (ix + 1) * FELD, z1: (iz + 1) * FELD };
      const biome = ALLE_BIOME.filter((b) => {
        const g = landschaftWelt(b).gebiet;
        return g.x0 < ausschnitt.x1 && g.x1 > ausschnitt.x0 && g.z0 < ausschnitt.z1 && g.z1 > ausschnitt.z0;
      });
      const inhalt = biome.length ? baueBiome(this.welt, biome, { ausschnitt, gebaut: this.welt.kollision }) : null;
      da = inhalt ? inhalt.gross.map(ausTeil).filter((d): d is KartenDing => d !== null) : [];
      this.gestreut.set(key, da);
    }
    return da;
  }

  /** Alles im Rechteck samt `rand` Metern darum. */
  in(r: Rechteck2, rand = 8): KartenDing[] {
    const out: KartenDing[] = [];
    for (let ix = Math.floor((r.x0 - rand) / FELD); ix <= Math.floor((r.x1 + rand) / FELD); ix += 1) {
      for (let iz = Math.floor((r.z0 - rand) / FELD); iz <= Math.floor((r.z1 + rand) / FELD); iz += 1) {
        out.push(...(this.fest.get(`${ix},${iz}`) ?? []), ...this.streuung(ix, iz));
      }
    }
    return out;
  }
}
