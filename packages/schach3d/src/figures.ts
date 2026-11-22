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
    /** Treffer: kurz zucken, bevor das Opfer stürzt. */
    hit?: string;
    idle: string;
    walk: string;
    jump?: string;
    attack: string;
    death: string;
    cheer?: string;
    sad?: string;
  };
  /** Angriff je Figurenart, sonst `clips.attack`. */
  attackFor?: Partial<Record<PieceType, string>>;
  /** Höhe der Figur in Feldbreiten. */
  height: Record<PieceType, number>;
  /** Farben der Gewänder (Material „Main“ o. ä.) je Seite. */
  tint: { white: string; black: string };
  /** Farbe des Sockels je Seite (sonst `tint`). */
  baseColor?: { white: string; black: string };
  /** Name des Materials, das die Seitenfarbe bekommt (Farbton wird mit der Textur multipliziert). */
  tintMaterial: string;
  /** Platzhalter ohne eigene Figurenarten: Kopfbedeckung aus einfachen Körpern unterscheidet sie. */
  hats: boolean;
}

const monster = (name: string) => new URL(`./modelle/monster-${name}.glb`, import.meta.url).href;

/**
 * Monster aus „Ultimate Monsters“ von Quaternius (CC0, Auswahl 22.11.2026): König Pilzkönig, Dame Alien,
 * Turm Yeti, Läufer Kaktus, Springer Frosch, Bauer Hase. Beide Seiten haben dieselben Monster; Schwarz ist
 * dunkler eingefärbt und steht auf dunklem Sockel.
 */
export const MONSTER_SET: FigureSet = {
  id: 'monster',
  name: 'Monster',
  model: { k: monster('pilzkoenig'), q: monster('alien'), r: monster('yeti'), b: monster('kaktus'), n: monster('frosch'), p: monster('hase') },
  clips: { idle: 'Idle', walk: 'Walk', jump: 'Jump', attack: 'Punch', hit: 'HitReact', death: 'Death', cheer: 'Yes', sad: 'No' },
  // Hase schwingt die Möhre, der Pilzkönig seine Kugel, der Kaktus seine Stacheln.
  attackFor: { p: 'Weapon', k: 'Weapon', b: 'Weapon' },
  height: { p: 0.72, n: 0.8, b: 0.92, r: 1.0, q: 0.95, k: 1.08 },
  tint: { white: '#ffffff', black: '#8d86b4' },
  baseColor: { white: '#f1e4c4', black: '#3b2f55' },
  tintMaterial: 'Atlas',
  hats: false,
};
