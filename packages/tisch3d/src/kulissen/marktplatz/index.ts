/** Steckbrief der Kulisse „Marktplatz“ (#1482, #1498). */
import type { Backdrop } from '../types';
import { MARKET_FREE_RADIUS, Marktplatz, marketCamera } from './Marktplatz';

export const marktplatz: Backdrop = {
  id: 'marktplatz',
  name: 'Marktplatz bei Abendlicht',
  description: 'Mutschelbacher Marktplatz mit Fachwerkhäusern, Laternen, Glühwürmchen und Nachthimmel.',
  kinds: ['brett', 'stern'],
  // Auf dem VR-Tavernentisch nur Bretter, die in den freien Kreis passen (wie Dame und Schach).
  vrMaxRadius: MARKET_FREE_RADIUS,
  camera: marketCamera,
  // 2 Szenenlichter + 4 Laternen (nur Web; in VR keine).
  budget: { pointLights: 6 },
  ersatzlicht: ['#ffcf94', '#8a5a34', 2.4],
  Component: Marktplatz,
};
