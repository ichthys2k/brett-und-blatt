/*
 * Was die Detailstufen (`@brett-und-blatt/welt3d/grafik`) in der Stadt bedeuten: „sparsam“ nimmt kürzere Sichten für
 * Kleinteile und Dinge in der Ferne, die hohen Stufen zeigen Details entsprechend früher. Rein, ohne DOM.
 */

/** Sichtweiten der sparsamen Stufe; die Felder wie in `SICHT.bildschirm`. */
export const SPARSAM_SICHT = { fern: 520, nah: 220, gelaende: 800, zelleFern: 160, zelleNah: 64, nebel: [440, 1040], jederBaum: 1, zelleAue: 64, aue: 90 } as const;
/** Bäume, Felsen und Gras im fernen Land. */
export const SPARSAM_FERN = { gross: 200, klein: 45 } as const;
/** Gras, Blumen und die nur nah gezeigten Bäume. */
export const SPARSAM_KLEIN = { klein: 32, baum: 60 } as const;

interface Sicht {
  fern: number;
  nah: number;
  gelaende: number;
  aue: number;
  nebel: readonly [number, number];
}

/** Sichtweiten mit dem Faktor der Stufe; Zellgrößen bleiben, damit nichts neu gebaut wird. */
export const weiterSehen = <T extends Sicht>(s: T, f: number) =>
  f === 1
    ? s
    : { ...s, fern: s.fern * f, nah: s.nah * f, gelaende: s.gelaende * f, aue: s.aue * f, nebel: [s.nebel[0] * f, s.nebel[1] * f] as const };
