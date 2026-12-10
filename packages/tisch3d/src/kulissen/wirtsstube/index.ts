/** Steckbrief der Kulisse „Wirtsstube“ (#1498 K4). */
import type { Backdrop } from '../types';
import { Wirtsstube } from './Wirtsstube';

export const wirtsstube: Backdrop = {
  id: 'wirtsstube',
  name: 'Wirtsstube',
  description: 'Warme Gaststube mit Kamin, Tresen, Leuchter und schlafender Katze – für Würfel- und Kartenspiele.',
  kinds: ['wuerfel', 'karten'],
  // Keine eigene Kamera: Würfel- und Kartenspiele behalten ihren bewährten Blick je Spielart.
  // Keine VR-Fassung: der VR-Raum ist selbst eine Taverne.
  budget: { pointLights: 3 },
  Component: Wirtsstube,
};
