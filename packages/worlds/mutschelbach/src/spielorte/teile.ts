/*
 * Gemeinsames der Spiel-Schauplätze: reine Daten, ohne three, React und DOM. Meter, Ursprung = Mitte des Schauplatzes
 * (`schauplaetze.ts`), x nach Osten, z nach Süden, y über dem Boden des Bauwerks.
 */
import type { KenneyPlacement, KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';

export interface OrtTeil extends KenneyPlacement {
  pos: KenneyVec3;
  rotY: KenneyRotY;
  scale: number | KenneyVec3;
  /** Steht im Weg (Blocker in der Welt). */
  solid: boolean;
}

/** Ein zusammengehöriges Bauwerk: Alle Teile stehen auf derselben Bodenhöhe. */
export interface Bauwerk {
  name: string;
  teile: OrtTeil[];
  /** Nur in der Welt: In der Miniaturwelt liegt dort das echte Spiel. */
  nurWelt?: boolean;
  /** Nur in der Miniaturwelt: In der Welt steht es schon (anders gebaut). */
  nurMiniatur?: boolean;
  /** Steht im echten Gewässer: Die Höhe richtet sich nach dem Wasserspiegel, nicht nach dem Grund. */
  imWasser?: boolean;
  /** Steht mit der Front hart am Ufer und darf über den Schauplatz ans Wasser ragen. */
  amUfer?: boolean;
  /** Steht auf der höchsten statt der tiefsten Stelle (Podest am Hang). */
  oben?: boolean;
}

export interface OrtSpiel {
  /** Kennung aus `packages/games`. */
  id: string;
  knopf: string;
  /** Zusätzliche Angaben für die Einrichtung (`#/neu/<id>?…`). */
  params: Readonly<Record<string, string>>;
}

export interface SpielOrt {
  id: string;
  /** Kennung in `schauplaetze.ts`. */
  platz: string;
  name: string;
  text: string;
  /** Spieltisch: Mitte und Höhe der Platte. Gespielt wird von Süden (+z) mit Blick nach Norden. */
  tisch: { x: number; z: number; hoehe: number };
  /** Abstand, bis zu dem man den Tisch ansprechen kann. */
  reichweite: number;
  /** Wo man mit `?ziel=spielort-<id>` ankommt (vom Tisch aus). */
  ankunft: readonly [number, number];
  spiele: readonly OrtSpiel[];
  /** Was der Testschalter neu hinstellt. */
  bauwerke: () => Bauwerk[];
  miniatur: Miniatur;
}

/** Wie die Miniaturwelt aus der Welt geschnitten wird (Weltmeter). */
export interface Miniatur {
  /** So weit um den Tisch wird die Welt gezeigt. */
  umkreis: number;
  /** Halbe Kante der Spielfläche, die frei bleibt. */
  halb: number;
  /** Näher stehende Bauwerke rücken als Ganzes bis hierher nach außen (0 = nichts rückt). */
  frei: number;
  /** Teile dieser Herkunft rücken mit einem anderen Bauwerk (Schlüssel und Wert: `from` der Welt). */
  zusammen?: Readonly<Record<string, string>>;
  /** Eigene Holzplatte unter dem Spiel (halbe Kante, Meter am Tisch); 0 = das Spiel bringt sein Brett mit. */
  platte: number;
  /** Ablagebretter für geschlagene Schachfiguren. */
  ablagen?: boolean;
  /** So viel größer erscheint der Schmuck (Bauwerk `schmuck`) in der Miniaturwelt, damit man den Ort erkennt. */
  schmuckMass?: number;
  boden: string;
  himmel: { oben: string; horizont: string };
  /** Gestreutes in der Ferne (nur Kulisse). */
  streu: { modelle: string[]; anzahl: number; groesse: [number, number]; saat: number; ring: [number, number] }[];
  gras: number;
}

export const TOWN = 'fantasy-town-kit';
export const NATUR = 'nature-kit';
/** Kantenlänge eines Kachelfelds der Welt (`CELL` in `spec.ts`; der Test vergleicht). */
export const KACHEL = 2.4;

export const teil = (kit: string, model: string, x: number, y: number, z: number, scale: number | KenneyVec3, rotY: KenneyRotY = 0, solid = false): OrtTeil => ({ kit, model, pos: [x, y, z], rotY, scale, solid });

/** Eigenes Wahrzeichen-Modell (`kenney3d/src/werke/`), Maße in Metern. */
export const werkTeil = (model: string, x: number, z: number, solid = true, y = 0, rotY: KenneyRotY = 0): OrtTeil => teil('werk', model, x, y, z, 1, rotY, solid);

/** Tischplatte auf Steinfuß. */
export function tisch({ x, z, hoehe }: SpielOrt['tisch'], breite = 1): OrtTeil[] {
  const platte = 0.09;
  return [teil(TOWN, 'pillar-stone', x, 0, z, [3, hoehe - platte, 3]), teil(TOWN, 'planks', x, hoehe - platte, z, [breite, platte / 0.06, 1], 0, true)];
}

/** Zwei Sitzbänke nördlich und südlich des Tischs. */
export const baenke = ({ x, z }: SpielOrt['tisch'], abstand: number, solid = true): OrtTeil[] => [-1, 1].map((s) => teil(TOWN, 'stall-bench', x, 0, z + s * abstand, KACHEL * 0.8, 90, solid));

/** Fassung nur für die Miniaturwelt (dort fehlen Gelände und Gewässer), um (dx, dz) mit dem Tisch verschoben. */
export const nurMini = (bauten: readonly Bauwerk[], dx: number, dz: number): Bauwerk[] =>
  bauten.map((b) => ({ ...b, nurMiniatur: true, teile: b.teile.map((t) => ({ ...t, pos: [t.pos[0] + dx, t.pos[1], t.pos[2] + dz] as const })) }));
