/*
 * Erkundetes Land der Karten: ein Bit je Feld von 24 m. Die Stadt ist von Anfang an bekannt, alles andere erst, wenn
 * man dort war (zu Fuß in der Nähe, vom Greif aus etwas weiter). Gemerkt nur auf diesem Gerät, je Spielerpass
 * (`ERKUNDET_KEY` steht in `passes.ts` bei den Schlüsseln, die das Gerät nie verlassen).
 */
import { STADT_R, WELT_R, WELT_SUED } from '../spec';
import { stadtteilAt } from '../stadtteile';
import { STADT_NEU } from '../stadtNeu/an';
import { inMauer } from '../stadtNeu/plan';

export const ERKUNDET_KEY = 'brett-und-blatt:karte-mutschelland';
export const FELD = 24;
export const FELDER = Math.ceil((2 * WELT_R) / FELD);
/** Zeilen nach Süden: Die Welt reicht dort weiter. Neue Zeilen hängen hinten an, alte Stände bleiben gültig. */
export const ZEILEN = Math.ceil((WELT_R + WELT_SUED) / FELD);
/** So weit sieht man zu Fuß bzw. vom Greif aus. */
export const SICHT_FUSS = 75;
export const SICHT_FLUG = 130;

const BYTES = Math.ceil((FELDER * ZEILEN) / 8);
/** Länge eines Stands von vor der Verlängerung nach Süden. */
const BYTES_ALT = Math.ceil((FELDER * FELDER) / 8);
const spalte = (w: number): number => Math.floor((w + WELT_R) / FELD);
const mitte = (i: number): number => (i + 0.5) * FELD - WELT_R;

export class Erkundung {
  private readonly bits = new Uint8Array(BYTES);
  /** Wächst mit jedem neu aufgedeckten Feld; die Zeichnung vergleicht nur diese Zahl. */
  version = 0;

  constructor(text?: string | null) {
    if (text) {
      try {
        const roh = atob(text);
        if (roh.length === BYTES || roh.length === BYTES_ALT) for (let i = 0; i < roh.length; i += 1) this.bits[i] = roh.charCodeAt(i);
      } catch {
        // unlesbar: von vorn erkunden
      }
    }
    const r = STADT_R + FELD;
    for (let i = spalte(-r); i <= spalte(r); i += 1) {
      for (let j = spalte(-r); j <= spalte(r); j += 1) {
        const [x, z] = [mitte(i), mitte(j)];
        if (Math.hypot(x, z) <= r || stadtteilAt(x, z)) this.setze(i, j);
      }
    }
  }

  private setze(i: number, j: number): boolean {
    if (i < 0 || j < 0 || i >= FELDER || j >= ZEILEN) return false;
    const n = j * FELDER + i;
    const bit = 1 << (n & 7);
    if (this.bits[n >> 3]! & bit) return false;
    this.bits[n >> 3]! |= bit;
    return true;
  }

  feld(i: number, j: number): boolean {
    if (i < 0 || j < 0 || i >= FELDER || j >= ZEILEN) return false;
    const n = j * FELDER + i;
    // Die neue Stadt ist wie die alte bekannt; gemerkt wird das nicht, der Stand auf dem Gerät bleibt, wie er war.
    return (this.bits[n >> 3]! & (1 << (n & 7))) !== 0 || (STADT_NEU && inMauer(mitte(i), mitte(j)));
  }

  kennt(x: number, z: number): boolean {
    return this.feld(spalte(x), spalte(z));
  }

  /** Deckt den Kreis um `(x, z)` auf; `true`, wenn etwas Neues dabei war. */
  aufdecken(x: number, z: number, r: number): boolean {
    let neu = false;
    for (let i = spalte(x - r); i <= spalte(x + r); i += 1) {
      for (let j = spalte(z - r); j <= spalte(z + r); j += 1) {
        if (Math.hypot(mitte(i) - x, mitte(j) - z) <= r && this.setze(i, j)) neu = true;
      }
    }
    if (neu) this.version += 1;
    return neu;
  }

  text(): string {
    let s = '';
    for (const b of this.bits) s += String.fromCharCode(b);
    return btoa(s);
  }
}

export function ladeErkundung(): Erkundung {
  try {
    return new Erkundung(localStorage.getItem(ERKUNDET_KEY));
  } catch {
    return new Erkundung();
  }
}

export function merkeErkundung(e: Erkundung): void {
  try {
    localStorage.setItem(ERKUNDET_KEY, e.text());
  } catch {
    // Speicher voll oder gesperrt: gilt bis zum Neuladen.
  }
}

const bilder = new WeakMap<Erkundung, { version: number; farbe: string; canvas: HTMLCanvasElement }>();

/** Pergament über allem Unbekannten; ein Punkt je Feld, beim Vergrößern weich. */
export function maleUnbekanntes(ctx: CanvasRenderingContext2D, e: Erkundung, sicht: { x: number; z: number; mpp: number; breite: number; hoehe: number }, farbe: readonly [number, number, number]): void {
  let bild = bilder.get(e);
  const key = farbe.join();
  if (!bild || bild.version !== e.version || bild.farbe !== key) {
    const canvas = bild?.canvas ?? document.createElement('canvas');
    canvas.width = FELDER;
    canvas.height = ZEILEN;
    const c = canvas.getContext('2d');
    if (!c) return;
    const daten = c.createImageData(FELDER, ZEILEN);
    for (let j = 0; j < ZEILEN; j += 1) {
      for (let i = 0; i < FELDER; i += 1) {
        const n = (j * FELDER + i) * 4;
        // Leichte Körnung, damit die leere Fläche wie Papier aussieht.
        const korn = ((i * 7 + j * 13) % 5) - 2;
        daten.data[n] = farbe[0] - 8 + korn;
        daten.data[n + 1] = farbe[1] - 10 + korn;
        daten.data[n + 2] = farbe[2] - 12 + korn;
        daten.data[n + 3] = e.feld(i, j) ? 0 : 255;
      }
    }
    c.putImageData(daten, 0, 0);
    bilder.set(e, (bild = { version: e.version, farbe: key, canvas }));
  }
  const x = sicht.breite / 2 + (-WELT_R - sicht.x) / sicht.mpp;
  const y = sicht.hoehe / 2 + (-WELT_R - sicht.z) / sicht.mpp;
  const g = (FELDER * FELD) / sicht.mpp;
  const hoch = (ZEILEN * FELD) / sicht.mpp;
  ctx.drawImage(bild.canvas, x, y, g, hoch);
  // Auch jenseits der Weltkante bleibt es Pergament.
  ctx.fillStyle = `rgb(${farbe[0] - 8} ${farbe[1] - 10} ${farbe[2] - 12})`;
  ctx.fillRect(0, 0, Math.max(0, x), sicht.hoehe);
  ctx.fillRect(x + g, 0, Math.max(0, sicht.breite - x - g), sicht.hoehe);
  ctx.fillRect(x, 0, g, Math.max(0, y));
  ctx.fillRect(x, y + hoch, g, Math.max(0, sicht.hoehe - y - hoch));
}
