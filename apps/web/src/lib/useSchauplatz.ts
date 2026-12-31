/* Testschalter Spiel-Schauplätze: die gewählte Miniaturwelt des Spiels, sonst `null`. */
import { useSyncExternalStore } from 'react';
import { beiSchauplatz, schauplatzFuer, type SchauplatzWahl } from '@brett-und-blatt/tisch3d/schauplatzwahl';

export const useSchauplatz = (gameId: string): SchauplatzWahl | null => useSyncExternalStore(beiSchauplatz, () => schauplatzFuer(gameId));
