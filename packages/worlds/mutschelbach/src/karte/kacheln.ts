/*
 * Kachelspeicher der Karte: Stufen von der ganzen Welt bis zum Boden, je Kachel 128 Punkte. Fehlende Kacheln entstehen
 * nach und nach (eine je Durchgang, die zuletzt gewünschten zuerst), bis dahin steht die gröbere Stufe an ihrer Stelle.
 */
import type { Welt } from '../welt';
import { maleKachel } from './malen';
import { KartenObjekte } from './objekte';
import type { KartenStil } from './stil';

/** Meter je Punkt, von grob nach fein. */
export const STUFEN_MPP = [16, 8, 4, 2, 1, 0.5, 0.25] as const;
export const KACHEL_PUNKTE = 128;
/** Gemerkte Kacheln; die gröbste Stufe bleibt immer. */
const HOECHSTENS = 420;

/** Die gröbste Stufe, die bei `mpp` Metern je Punkt noch scharf genug ist. */
export function stufeZu(mpp: number): number {
  const i = STUFEN_MPP.findIndex((s) => s <= mpp * 1.3);
  return i < 0 ? STUFEN_MPP.length - 1 : i;
}

export interface Sicht {
  x: number;
  z: number;
  /** Meter je Punkt der Fläche. */
  mpp: number;
  breite: number;
  hoehe: number;
}

interface Wunsch {
  stufe: number;
  ix: number;
  iz: number;
}

export class KartenKacheln {
  private readonly kacheln = new Map<string, HTMLCanvasElement>();
  private readonly wartend = new Map<string, Wunsch>();
  private readonly horcher = new Set<() => void>();
  private objekte: KartenObjekte | null = null;
  private zeitgeber = 0;

  constructor(
    private readonly welt: Welt,
    readonly stil: KartenStil,
  ) {}

  /** Ruft `fn`, sobald eine neue Kachel fertig ist. */
  abonniere(fn: () => void): () => void {
    this.horcher.add(fn);
    return () => {
      this.horcher.delete(fn);
      if (this.horcher.size === 0) {
        clearTimeout(this.zeitgeber);
        this.zeitgeber = 0;
        this.wartend.clear();
      }
    };
  }

  private male({ stufe, ix, iz }: Wunsch): HTMLCanvasElement {
    const mpp = STUFEN_MPP[stufe]!;
    const kante = KACHEL_PUNKTE * mpp;
    const canvas = document.createElement('canvas');
    this.objekte ??= new KartenObjekte(this.welt);
    maleKachel(canvas, this.welt.relief, this.objekte, { x0: ix * kante, z0: iz * kante, mpp, breite: KACHEL_PUNKTE, hoehe: KACHEL_PUNKTE }, this.stil);
    return canvas;
  }

  private plane(): void {
    if (this.zeitgeber || this.wartend.size === 0 || this.horcher.size === 0) return;
    this.zeitgeber = window.setTimeout(() => {
      this.zeitgeber = 0;
      const start = performance.now();
      // Mehrere je Durchgang, solange es flüssig bleibt.
      for (const [key, w] of this.wartend) {
        this.wartend.delete(key);
        this.kacheln.set(key, this.male(w));
        if (performance.now() - start > 12) break;
      }
      for (const alt of this.kacheln.keys()) {
        if (this.kacheln.size <= HOECHSTENS) break;
        if (!alt.startsWith('0:')) this.kacheln.delete(alt);
      }
      for (const fn of this.horcher) fn();
      this.plane();
    }, 16);
  }

  private hole(key: string): HTMLCanvasElement | undefined {
    const da = this.kacheln.get(key);
    if (da) {
      this.kacheln.delete(key);
      this.kacheln.set(key, da);
    }
    return da;
  }

  /** Zeichnet die Sicht; `ctx` rechnet in Punkten der Fläche. `schaerfe` > 1 wählt feinere Stufen (scharfe Bildschirme). */
  maleSicht(ctx: CanvasRenderingContext2D, s: Sicht, schaerfe = 1): void {
    const stufe = stufeZu(s.mpp / schaerfe);
    const mpp = STUFEN_MPP[stufe]!;
    const kante = KACHEL_PUNKTE * mpp;
    const links = s.x - (s.breite / 2) * s.mpp;
    const oben = s.z - (s.hoehe / 2) * s.mpp;
    ctx.fillStyle = `rgb(${this.stil.papier.join(' ')})`;
    ctx.fillRect(0, 0, s.breite, s.hoehe);
    const fehlt: (Wunsch & { d: number })[] = [];
    for (let ix = Math.floor(links / kante); ix * kante < links + s.breite * s.mpp; ix += 1) {
      for (let iz = Math.floor(oben / kante); iz * kante < oben + s.hoehe * s.mpp; iz += 1) {
        const px = (ix * kante - links) / s.mpp;
        const py = (iz * kante - oben) / s.mpp;
        const g = kante / s.mpp;
        const da = this.hole(`${stufe}:${ix}:${iz}`);
        if (da) {
          ctx.drawImage(da, px, py, g + 0.6, g + 0.6);
          continue;
        }
        fehlt.push({ stufe, ix, iz, d: Math.hypot((ix + 0.5) * kante - s.x, (iz + 0.5) * kante - s.z) });
        // Ersatz: Ausschnitt der nächstgröberen vorhandenen Kachel.
        for (let grob = stufe - 1; grob >= 0; grob -= 1) {
          const teil = STUFEN_MPP[stufe]! / STUFEN_MPP[grob]!;
          const gx = Math.floor(ix * teil);
          const gz = Math.floor(iz * teil);
          const ersatz = this.hole(`${grob}:${gx}:${gz}`);
          if (!ersatz) continue;
          const q = KACHEL_PUNKTE * teil;
          ctx.drawImage(ersatz, (ix * teil - gx) * KACHEL_PUNKTE, (iz * teil - gz) * KACHEL_PUNKTE, q, q, px, py, g + 0.6, g + 0.6);
          break;
        }
      }
    }
    // Die alten Wünsche verfallen; zuerst die gröbste Stufe als Ersatz, dann von der Mitte nach außen.
    this.wartend.clear();
    if (stufe > 0) {
      const k0 = KACHEL_PUNKTE * STUFEN_MPP[0]!;
      for (const f of fehlt) {
        const ix = Math.floor((f.ix * kante) / k0);
        const iz = Math.floor((f.iz * kante) / k0);
        if (!this.kacheln.has(`0:${ix}:${iz}`)) this.wartend.set(`0:${ix}:${iz}`, { stufe: 0, ix, iz });
      }
    }
    for (const f of fehlt.sort((a, b) => a.d - b.d)) this.wartend.set(`${f.stufe}:${f.ix}:${f.iz}`, f);
    this.plane();
  }
}

const speicher = new WeakMap<Welt, KartenKacheln>();

/** Ein Speicher je Stand der Welt: Nach Änderungen aus dem Welt-Editor entsteht die Karte neu. */
export function kachelnZu(welt: Welt, stil: KartenStil): KartenKacheln {
  let da = speicher.get(welt);
  if (!da || da.stil !== stil) speicher.set(welt, (da = new KartenKacheln(welt, stil)));
  return da;
}
