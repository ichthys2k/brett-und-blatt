import type { AnimationClip, Group } from 'three';
import type { PieceType } from './choreo';
import { buildStickerFigure } from './stickerFigures';

/**
 * Figurensatz des 3D-Schachs (#710). Ein Satz nennt das Modell und welche Bewegungsabläufe (Clips im glTF)
 * für Stehen, Laufen, Springen, Angriff, Sturz und Jubel stehen. So lässt sich ein Satz tauschen, ohne den
 * Ablauf der Szenen anzufassen.
 */
/** Farben je Seite: `white` und `black` immer, weitere Seiten nach Bedarf. */
export type SideColors = { white: string; black: string } & Partial<Record<string, string>>;

/** Schlüssel der Seite einer Figur im klassischen Schach. */
export const sideKey = (white: boolean): 'white' | 'black' => (white ? 'white' : 'black');

/** Namen der Materialien, die die Seitenfarbe bekommen. */
export function tintMaterials(set: Pick<FigureSet, 'tintMaterial'>): string[] {
  return Array.isArray(set.tintMaterial) ? set.tintMaterial : [set.tintMaterial];
}

/** Farbe eines Teils für eine Seite; unbekannte Seiten fallen auf Weiß zurück. */
export function sideColor(set: Pick<FigureSet, 'tint' | 'baseColor'>, side: string, part: 'tint' | 'base'): string {
  const colors = part === 'base' ? (set.baseColor ?? set.tint) : set.tint;
  return colors[side] ?? (part === 'base' ? set.tint[side] : undefined) ?? colors.white;
}

/**
 * Hebt die Figur um `lift` an, der eigene Sockel bleibt am Boden: Er wird im Raum seines Elternknotens
 * um denselben Betrag zurückgeschoben (`parentScale` = Weltmaßstab des Elternknotens in der Höhe).
 */
export function baseOffset(restY: number, lift: number, parentScale: number): number {
  return parentScale > 0 ? restY - lift / parentScale : restY;
}

export interface FigureSet {
  id: string;
  name: string;
  /** Ein Modell für alle Figuren oder eines je Figurenart; leer bei Sätzen mit `build`. */
  model: string | Record<PieceType, string>;
  /** Baut die Figur im Code statt sie zu laden. */
  build?: (type: PieceType, white: boolean) => { scene: Group; animations: AnimationClip[] };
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
  /**
   * Farben der Gewänder je Seite. `white` und `black` sind Pflicht; weitere Seiten (etwa die vier Farben des
   * Vierer-Schachs) können dazukommen, ohne dass sich die Modelle ändern.
   */
  tint: SideColors;
  /** Farbe des Sockels je Seite (sonst `tint`). */
  baseColor?: SideColors;
  /**
   * Material(ien), die die Seitenfarbe bekommen (Farbton wird mit der Textur multipliziert). Alle anderen
   * Materialien – etwa Fell, Gesicht und Gold der Fabeltiere – behalten ihre Farben.
   */
  tintMaterial: string | string[];
  /**
   * Name des Knotens im Modell, der den eigenen, gemalten Sockel trägt. Dann entfällt die Scheibe des Spiels,
   * der Sockel bekommt die Sockelfarbe und bleibt beim Springen am Boden: Nur die Figur hebt ab.
   */
  ownBase?: string;
  /** Material des eigenen Sockels (bekommt `baseColor`). */
  baseMaterial?: string;
  /** Platzhalter ohne eigene Figurenarten: Kopfbedeckung aus einfachen Körpern unterscheidet sie. */
  hats: boolean;
  /** In Ruhe schauen beide Seiten zum Betrachter (damit man die Gesichter sieht), nicht zum Gegner. */
  facesViewer?: boolean;
}

const fabel = (name: string) => new URL(`./modelle/fabel-${name}.glb`, import.meta.url).href;

/**
 * Fabeltiere in Gewändern (#1425), lokal erzeugt (Vorlage FLUX.2 klein 4B, Bild zu 3D TRELLIS.2, starre Teile
 * und Bewegungen in Blender): König Löwe, Dame Schwan, Turm Bär mit Turmschild, Läufer Fuchs als Herold,
 * Springer Pferd als Ritter, Bauer Igel als Knappe. Jede Figur steht auf ihrem eigenen gemalten Sockel, der
 * fest bleibt; eingefärbt werden nur Gewand und Sockel, Fell, Gesicht und Gold behalten ihre Farben.
 */
export const FABLE_SET: FigureSet = {
  id: 'fabel',
  name: 'Fabeltiere',
  model: { k: fabel('loewe'), q: fabel('schwan'), r: fabel('baer'), b: fabel('fuchs'), n: fabel('pferd'), p: fabel('igel') },
  clips: { idle: 'Idle', walk: 'Walk', jump: 'Jump', attack: 'Punch', hit: 'HitReact', death: 'Death', cheer: 'Yes', sad: 'No' },
  // Der König schwingt das Zepter, der Bär den Schild, der Fuchs seinen Stab.
  attackFor: { k: 'Weapon', r: 'Weapon', b: 'Weapon' },
  height: { p: 0.86, n: 1.12, b: 1.16, r: 1.2, q: 1.24, k: 1.32 },
  tint: { white: '#f3ead6', black: '#3a3a48' },
  baseColor: { white: '#efe6cf', black: '#2e2e3a' },
  tintMaterial: ['Gewand'],
  baseMaterial: 'Sockel',
  ownBase: 'Sockel',
  hats: false,
};

/** Sticker-Bande: dieselben Figuren wie auf dem flachen Brett, im Code gebaut (`stickerFigures.ts`). */
export const STICKER_SET: FigureSet = {
  id: 'sticker',
  name: 'Sticker-Bande',
  model: '',
  build: (type, white) => buildStickerFigure(type, white, { body: white ? '#f0dcae' : '#544d6e', accent: white ? '#e5484d' : '#2fb4a8' }),
  clips: { idle: 'Idle', walk: 'Walk', jump: 'Jump', attack: 'Punch', hit: 'HitReact', death: 'Death', cheer: 'Yes', sad: 'No' },
  attackFor: { k: 'Weapon', q: 'Weapon', b: 'Weapon', p: 'Weapon' },
  height: { p: 0.92, n: 1.12, b: 1.18, r: 1.14, q: 1.28, k: 1.4 },
  tint: { white: '#fbf0d6', black: '#544d6e' },
  baseColor: { white: '#f4e7c8', black: '#453f5c' },
  tintMaterial: [],
  hats: false,
  facesViewer: true,
};

/** Alle Figurensätze des 3D-Schachs nach Kennung. */
export const FIGURE_SETS: Record<string, FigureSet> = { [FABLE_SET.id]: FABLE_SET, [STICKER_SET.id]: STICKER_SET };

/** Figurensatz zu einer Kennung; Unbekanntes (auch die früheren Monster) ergibt die Fabeltiere. */
export const figureSetById = (id: string | null | undefined): FigureSet => (id && FIGURE_SETS[id]) || FABLE_SET;
