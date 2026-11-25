/*
 * Würfelsets (#811): Material und Schriftfarbe als Daten. `look` wählt die Oberfläche, die `DiceTable` daraus baut.
 */

export type DiceSetId = 'rubin' | 'edelstein' | 'metall' | 'holz' | 'knochen' | 'drachenei';

export interface DiceSet {
  id: DiceSetId;
  name: string;
  emoji: string;
  color: string;
  ink: string;
  /** Leichter Rand um die Zahl, damit sie auf jeder Farbe lesbar bleibt. */
  inkEdge: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  /** Durchscheinend (Edelstein): Deckkraft unter 1. */
  opacity: number;
  look: 'plain' | 'wood' | 'speckle' | 'bone';
}

export const DICE_SETS: readonly DiceSet[] = [
  { id: 'rubin', name: 'Rubin', emoji: '🔴', color: '#b3202e', ink: '#fff7e8', inkEdge: '#5c0d16', roughness: 0.32, metalness: 0, clearcoat: 0.9, opacity: 1, look: 'plain' },
  { id: 'edelstein', name: 'Edelstein', emoji: '💎', color: '#6a35c9', ink: '#ffd76a', inkEdge: '#2a0f5c', roughness: 0.08, metalness: 0.1, clearcoat: 1, opacity: 0.82, look: 'plain' },
  { id: 'metall', name: 'Metall', emoji: '🪙', color: '#c9a64a', ink: '#2b1d05', inkEdge: '#f3e2a8', roughness: 0.28, metalness: 1, clearcoat: 0, opacity: 1, look: 'plain' },
  { id: 'holz', name: 'Holz', emoji: '🪵', color: '#a86a36', ink: '#2c1607', inkEdge: '#e2b98a', roughness: 0.7, metalness: 0, clearcoat: 0.2, opacity: 1, look: 'wood' },
  { id: 'knochen', name: 'Knochen', emoji: '🦴', color: '#ece2c8', ink: '#3b2a18', inkEdge: '#fffaf0', roughness: 0.85, metalness: 0, clearcoat: 0, opacity: 1, look: 'bone' },
  { id: 'drachenei', name: 'Drachenei', emoji: '🐉', color: '#1f7a4d', ink: '#ffcf5a', inkEdge: '#0b2e1c', roughness: 0.35, metalness: 0.2, clearcoat: 0.8, opacity: 1, look: 'speckle' },
];

export const diceSet = (id: string | undefined): DiceSet => DICE_SETS.find((s) => s.id === id) ?? DICE_SETS[0]!;
