import { BoxGeometry } from 'three';
import type { Stelle } from '../geschichtsort';
import type { Teil } from './netz';

/*
 * Figuren der Geschichten als schlichte Klötze (#2452): Sie kommen in dasselbe Netz wie die Bauten (ein Zeichenaufruf;
 * eine Spielfigur wären rund 50 je Auge). Gebaut mit Blick nach −x, `drehung` dreht sie um die Hochachse.
 */
export type KlotzFigur = 'biber' | 'gans' | 'emmi' | 'igel' | 'eule' | 'maus';

type Kloetzchen = readonly [w: number, h: number, d: number, farbe: string, x: number, y: number, z: number];

const paar = (x: number, y: number, z: number, w: number, h: number, d: number, farbe: string): Kloetzchen[] => [-z, z].map((s) => [w, h, d, farbe, x, y, s]);

const FIGUREN: Readonly<Record<KlotzFigur, readonly Kloetzchen[]>> = {
  biber: [
    ...paar(0, 0.15, 0.16, 0.3, 0.3, 0.2, '#5a3517'),
    [0.55, 0.8, 0.65, '#8a5a2e', 0, 0.7, 0],
    [0.5, 0.45, 0.5, '#8a5a2e', -0.05, 1.33, 0],
    [0.06, 0.16, 0.18, '#f4ead0', -0.32, 1.2, 0],
    ...paar(-0.32, 1.42, 0.13, 0.04, 0.08, 0.08, '#20140c'),
    [0.6, 0.16, 0.6, '#f0b429', -0.05, 1.63, 0],
    [0.5, 0.12, 0.4, '#4a2d14', 0.45, 0.2, 0],
  ],
  gans: [
    ...paar(-0.05, 0.15, 0.14, 0.3, 0.3, 0.1, '#e8892b'),
    [0.75, 0.55, 0.55, '#f7f4ec', 0.05, 0.55, 0],
    [0.22, 0.6, 0.22, '#f7f4ec', -0.24, 1.05, 0],
    [0.36, 0.3, 0.3, '#f7f4ec', -0.3, 1.45, 0],
    [0.24, 0.1, 0.18, '#e8892b', -0.58, 1.4, 0],
    ...paar(-0.34, 1.5, 0.155, 0.07, 0.07, 0.02, '#20140c'),
    [0.3, 0.26, 0.3, '#ffffff', -0.28, 1.73, 0],
  ],
  emmi: [
    ...paar(0, 0.12, 0.13, 0.26, 0.24, 0.16, '#8c3f16'),
    [0.4, 0.55, 0.45, '#c2611f', 0, 0.52, 0],
    [0.1, 0.4, 0.3, '#f4d9b0', -0.21, 0.52, 0],
    [0.4, 0.38, 0.42, '#c2611f', -0.03, 1.0, 0],
    ...paar(-0.03, 1.27, 0.14, 0.1, 0.18, 0.1, '#8c3f16'),
    ...paar(-0.24, 1.05, 0.1, 0.04, 0.07, 0.06, '#20140c'),
    [0.2, 0.9, 0.3, '#d9772c', 0.32, 0.85, 0],
    [0.34, 0.24, 0.3, '#d9772c', 0.22, 1.38, 0],
    [0.28, 0.2, 0.36, '#a8793f', -0.34, 0.5, 0],
  ],
  eule: [
    ...paar(0, 0.08, 0.13, 0.22, 0.16, 0.14, '#e8892b'),
    [0.55, 0.8, 0.65, '#8b6a4a', 0, 0.56, 0],
    [0.1, 0.55, 0.4, '#d9c3a0', -0.29, 0.5, 0],
    [0.55, 0.5, 0.7, '#8b6a4a', 0, 1.2, 0],
    ...paar(-0.29, 1.27, 0.17, 0.05, 0.22, 0.22, '#f4ead0'),
    ...paar(-0.32, 1.27, 0.17, 0.04, 0.09, 0.09, '#20140c'),
    [0.14, 0.12, 0.12, '#e8892b', -0.34, 1.12, 0],
    ...paar(0, 1.53, 0.25, 0.2, 0.18, 0.12, '#6b4d33'),
  ],
  maus: [
    ...paar(0, 0.05, 0.08, 0.14, 0.1, 0.1, '#e7a6a6'),
    [0.32, 0.34, 0.34, '#9a9aa2', 0, 0.27, 0],
    [0.3, 0.26, 0.3, '#9a9aa2', -0.08, 0.57, 0],
    ...paar(-0.05, 0.75, 0.15, 0.06, 0.18, 0.18, '#e7a6a6'),
    ...paar(-0.24, 0.6, 0.07, 0.02, 0.05, 0.05, '#20140c'),
    [0.08, 0.07, 0.08, '#e7a6a6', -0.26, 0.51, 0],
    [0.45, 0.06, 0.06, '#e7a6a6', 0.36, 0.14, 0],
  ],
  igel: [
    ...paar(0, 0.1, 0.16, 0.26, 0.2, 0.18, '#4a3526'),
    [0.6, 0.6, 0.65, '#d8b98c', -0.04, 0.5, 0],
    [0.45, 0.8, 0.75, '#5b4330', 0.2, 0.62, 0],
    [0.35, 0.35, 0.6, '#3f2e22', 0.28, 1.1, 0],
    [0.4, 0.36, 0.42, '#d8b98c', -0.14, 1.0, 0],
    [0.14, 0.12, 0.12, '#20140c', -0.38, 0.96, 0],
    ...paar(-0.34, 1.1, 0.11, 0.04, 0.07, 0.06, '#20140c'),
    [0.12, 0.3, 0.4, '#3f8f5a', -0.34, 0.5, 0],
  ],
};

export function klotzFigur(id: KlotzFigur, s: Stelle, drehung = 0): Teil[] {
  return FIGUREN[id].map(([w, h, d, farbe, x, y, z]) => [new BoxGeometry(w, h, d).translate(x, y, z).rotateY(drehung).translate(s.x, s.y, s.z), farbe, [0, 0, 0]] as Teil);
}
