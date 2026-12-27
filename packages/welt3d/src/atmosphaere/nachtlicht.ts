/*
 * Nachtlicht unter der neutralen Farbkurve: Die filmische Kurve hatte das blaue Mondlicht entsättigt und Dunkles
 * angehoben. Die neutrale tut beides nicht, Stein wurde tiefblau und Figuren fast schwarz. Darum ist das Licht hier nachts
 * weniger blau, etwas heller und von unten warm wie von Laternen. Tag und Abend (Nachtanteil 0) bleiben unberührt.
 */
import { Color } from 'three';

const MOND = new Color('#cfd6ee');
const HIMMEL = new Color('#b4bddc');
const LATERNE = new Color('#b08258');
/** So viel heller ist das Licht in voller Nacht. */
const HELLER = 1.3;

/** Passt die drei Lichtfarben an und gibt den Faktor für die Lichtstärken zurück. */
export function nachtlicht(nacht: number, sonne: Color, oben: Color, unten: Color): number {
  const w = Math.min(1, Math.max(0, nacht)) ** 2;
  sonne.lerp(MOND, w);
  oben.lerp(HIMMEL, w);
  unten.lerp(LATERNE, w);
  return 1 + HELLER * w;
}
