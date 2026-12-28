/* Wo das Echazwerk in der offenen Welt liegt. Leicht, ohne three: Auch die Stadt liest das. */
import { BAUFLAECHEN } from '@brett-und-blatt/world-mutschelbach';

/** Die freie Wiese südlich von Pfullingen, 128 × 128 m. Die Echazbahn läuft im Westen daran vorbei. */
export const FLAECHE = BAUFLAECHEN.pfullingen;
/** Ankunft zu Fuß: am Nordrand vor der Beispielfabrik, Blick nach Süden über die Fläche. */
export const ZU_FUSS = { x: FLAECHE.x0 + 64, z: FLAECHE.z0 - 3, yaw: Math.PI } as const;

/** So weit nördlich der Fläche liegt das Gleis der Güterbahn (Stufe 7), hinter der Straße mit den neuen Häusern. */
export const GLEIS_Z_AB = -14;
