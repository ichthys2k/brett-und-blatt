import { KloetzchenWorldView, type KloetzchenWorldViewProps } from '@brett-und-blatt/world-kloetzchenland/ui';
import '../gelaende';
import { DORF_VARIANT } from '../variante';

/** Dorf Brezelbach auf der Voxel-Bühne von Klötzchenland: feste Karte, Lobby ohne Bauen (#1836). */
export function DorfWorldView(props: KloetzchenWorldViewProps) {
  return <KloetzchenWorldView {...props} variant={DORF_VARIANT} />;
}

/** Einheitlicher UI-Einstiegspunkt für den Lazy-Weltlader in `apps/web/src/lib/worlds.ts`. */
export const worldUi = DorfWorldView;
