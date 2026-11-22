import type { PieceType } from './choreo';

/**
 * Figurensatz des 3D-Schachs (#710). Ein Satz nennt das Modell und welche Bewegungsabläufe (Clips im glTF)
 * für Stehen, Laufen, Springen, Angriff, Sturz und Jubel stehen. So lassen sich die Platzhalter später gegen
 * die Fabeltiere tauschen, ohne den Ablauf der Szenen anzufassen.
 */
export interface FigureSet {
  id: string;
  name: string;
  /** Ein Modell für alle Figuren oder eines je Figurenart. */
  model: string | Record<PieceType, string>;
  clips: {
    idle: string;
    walk: string;
    jump?: string;
    attack: string;
    death: string;
    cheer?: string;
    sad?: string;
  };
  /** Höhe der Figur in Feldbreiten. */
  height: Record<PieceType, number>;
  /** Farben der Gewänder (Material „Main“ o. ä.) je Seite. */
  tint: { white: string; black: string };
  /** Name des Materials, das die Seitenfarbe bekommt. */
  tintMaterial: string;
  /** Platzhalter ohne eigene Figurenarten: Kopfbedeckung aus einfachen Körpern unterscheidet sie. */
  hats: boolean;
}

export const ROBOT_SET: FigureSet = {
  id: 'uhrwerk',
  name: 'Uhrwerk-Automaten (Platzhalter)',
  model: new URL('./modelle/roboter.glb', import.meta.url).href,
  clips: { idle: 'Idle', walk: 'Walking', jump: 'WalkJump', attack: 'Punch', death: 'Death', cheer: 'Dance', sad: 'No' },
  height: { p: 0.82, n: 0.95, b: 1.0, r: 1.0, q: 1.12, k: 1.2 },
  tint: { white: '#f1e4c4', black: '#4b3a6b' },
  tintMaterial: 'Main',
  hats: true,
};
