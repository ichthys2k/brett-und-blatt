/*
 * Grafikstufe der Stadt: „sparsam“ für einfache Rechner und ältere Handys (kürzere Sicht für Kleinteile und Dinge in der Ferne,
 * weniger Bewuchs, keine Konturen, einfache Auflösung). „Automatisch“ schaltet dorthin, wenn das Bild dauerhaft ruckelt.
 * Auf schnellen Geräten ändert sich nichts. Rein, ohne DOM.
 */

export type GrafikWahl = 'auto' | 'sparsam' | 'voll';

export const GRAFIK_WAHLEN: readonly GrafikWahl[] = ['auto', 'sparsam', 'voll'];

export const liesWahl = (roh: string | null | undefined): GrafikWahl => (roh === 'sparsam' || roh === 'voll' ? roh : 'auto');

export const naechsteWahl = (wahl: GrafikWahl): GrafikWahl => GRAFIK_WAHLEN[(GRAFIK_WAHLEN.indexOf(wahl) + 1) % GRAFIK_WAHLEN.length]!;

/** Sichtweiten der sparsamen Stufe; die Felder wie in `SICHT.bildschirm`. */
export const SPARSAM_SICHT = { fern: 520, nah: 220, gelaende: 800, zelleFern: 160, zelleNah: 64, nebel: [440, 1040], jederBaum: 1, zelleAue: 64, aue: 90 } as const;
/** Bäume, Felsen und Gras im fernen Land. */
export const SPARSAM_FERN = { gross: 200, klein: 45 } as const;
/** Gras, Blumen und die nur nah gezeigten Bäume. */
export const SPARSAM_KLEIN = { klein: 32, baum: 60 } as const;

/** Die ersten Sekunden zählen nicht (Modelle und Gelände werden noch gebaut). */
export const ANLAUF_S = 10;
export const FENSTER_S = 5;
export const MIN_BILDER_JE_S = 24;
/** So viele Fenster nacheinander müssen zu langsam sein. */
export const LANGSAME_FENSTER = 2;
/** Längere Pausen (Tab im Hintergrund, Ladehänger) zählen nicht als langsames Bild; auch sehr langsame Geräte liegen darunter. */
const PAUSE_S = 2;

export interface Bildzaehler {
  anlauf: number;
  zeit: number;
  bilder: number;
  langsam: number;
}

export const neuerZaehler = (): Bildzaehler => ({ anlauf: 0, zeit: 0, bilder: 0, langsam: 0 });

/** Zählt ein Bild mit seiner Dauer in Sekunden; `true`, sobald das Gerät dauerhaft zu langsam ist. Ändert `z`. */
export function zaehleBild(z: Bildzaehler, dt: number): boolean {
  if (dt > PAUSE_S) return false;
  if (z.anlauf < ANLAUF_S) {
    z.anlauf += dt;
    return false;
  }
  z.zeit += dt;
  z.bilder += 1;
  if (z.zeit < FENSTER_S) return false;
  z.langsam = z.bilder / z.zeit < MIN_BILDER_JE_S ? z.langsam + 1 : 0;
  z.zeit = 0;
  z.bilder = 0;
  return z.langsam >= LANGSAME_FENSTER;
}
