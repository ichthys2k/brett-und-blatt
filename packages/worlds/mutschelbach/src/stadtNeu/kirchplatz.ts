/*
 * Schnittstelle für die Marienkirche (Großprojekt „church“ der Fabrik): Mitte des ebenen Plateaus auf dem Kirchberg der neuen
 * Stadt. `y` ist die Höhe der Kuppe in Metern, `turn` 0 heißt Langhaus entlang +x mit Turm im Osten (Portal im Westen).
 * Frei bleiben rund 27 m × 9 m; die Treppe auf die Kuppe liegt an der Südseite.
 */
import { KIRCHBERG } from './plan';

export const KIRCHPLATZ = { x: (KIRCHBERG.x0 + KIRCHBERG.x1) / 2, z: (KIRCHBERG.z0 + KIRCHBERG.z1) / 2, y: KIRCHBERG.hoch, turn: 0 } as const;
