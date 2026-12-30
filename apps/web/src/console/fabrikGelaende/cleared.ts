import { HANG, TAL, type Area } from '@brett-und-blatt/fabrik-gelaende/hill';

/** Auf den Bauplätzen wächst nichts. */
export const clear = ({ corner, side }: Pick<Area, 'corner' | 'side'>) => ({ x0: corner.x - 2, z0: corner.z - 2, x1: corner.x + side + 2, z1: corner.z + side + 2 });
export const CLEARED = [HANG, TAL].map(clear);

/** Ein Platz südlich der Beispielfabrik am Hang, Blick nach Norden auf sie. */
export const FACTORY_SPOT = { x: HANG.corner.x + 52, z: HANG.corner.z + 82, yaw: 0 } as const;
