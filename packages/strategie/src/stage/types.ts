import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { ReactNode, RefObject } from 'react';
import type { ActorBook, TeamId } from '../light';
import type { AntFigureId, AntStructureId } from './ants';

/*
 * Vertrag der gemeinsamen Bühne (`StratStage`). Die Bühne liest jedes Bild aus veränderlichen Trägern (`ActorBook`,
 * `GroundLayer`, `StageLive`) und löst nie ein React-Rendern je Bild aus; Eingaben kommen über `StageApi` zurück.
 */

/** Gezeichnete Figuren (`figures.ts`): aus Grundkörpern im Code gebaut, je Teil eine Farbe oder die Teamfarbe. */
export type FigureId =
  // Schneeball-Arena, weitere Figuren (je eine Datei in `heroes/`)
  | 'lotte' | 'kalle' | 'klara' | 'balduin' | 'nele' | 'poldi' | 'kunibert' | 'frieda' | 'meta' | 'dora' | 'molli' | 'benno' | 'minna' | 'mika' | 'konrad' | 'zenzi' | 'funkel' | 'gretel' | 'memo' | 'vera' | 'bennoturm' | 'konradoben' | 'schneeriese'
  // Schneeball-Arena, aufgestellte Dinge und der Riese
  | 'schaf' | 'fass' | 'stein' | 'doppelsechs' | 'riese' | 'huegel' | 'loch' | 'klotz' | 'schneeburg' | 'rampe' | 'stab' | 'schubkugel' | 'mutschelmann'
  // Farbenland
  | 'bauer' | 'laeufer' | 'bube' | 'springer' | 'turmwagen' | 'dame'
  // Schneeball-Arena
  | 'baeuerchen' | 'roessel' | 'bruno' | 'herzeline' | 'joker' | 'wuerfel' | 'ente'
  // Ameisenbau
  | AntFigureId;

/** Gebäude und feste Dinge (`structures.ts`), je Team eingefärbt; Anzeige von Bau und Umfärben über `dry` und `extra`. */
export type StructureId =
  // Farbenland
  | 'haus' | 'huette' | 'muehle' | 'werkstatt' | 'brunnen' | 'burg' | 'farbblume' | 'baum'
  // Schneeball-Arena
  | 'schneemann' | 'teamfahne' | 'bude' | 'lager'
  // Ameisenbau
  | AntStructureId;

export interface ActorKind {
  /** Kurzname für Proben, z. B. `bauer`. */
  id: string;
  look: { figure: FigureId } | { structure: StructureId };
  /** Halbmesser am Boden (m) für Auswahlring, Schatten und Treffen mit dem Zeiger. */
  radius: number;
  /** Höhe (m) für Balken und Namensschild. */
  height: number;
  /** Balken über dem Kopf: immer, nur wenn nicht ganz trocken, nie. */
  bar: 'always' | 'hurt' | 'never';
}

/** Raster am Boden, vom Spiel an Ort und Stelle geändert; die Bühne lädt die Textur neu, sobald `version` wächst. */
export interface GroundLayer {
  /** 0 frei, 1/2 Teamfarbe (3 = nicht einfärbbar); `null` ohne Farbe am Boden. */
  paint: Uint8Array | null;
  /** 0 unbekannt, 1 gesehen, 2 sichtbar; `null` ohne Nebel. */
  fog: Uint8Array | null;
  version: number;
}

/** Zielhilfen am Boden. `ok: false` zeichnet sie rot-grau (geht hier nicht). */
export type AimShape =
  | { kind: 'range'; x: number; z: number; r: number }
  | { kind: 'circle'; x: number; z: number; r: number; ok?: boolean }
  | { kind: 'line'; x: number; z: number; tx: number; tz: number; width: number; ok?: boolean }
  | { kind: 'cone'; x: number; z: number; yaw: number; r: number; half: number; ok?: boolean }
  /** Geisterbild eines Gebäudes auf seinen Feldern. */
  | { kind: 'ghost'; structure: StructureId; team: 1 | 2; x: number; z: number; cells: number; ok: boolean };

/** Dauerhafte Zeichen am Boden: Wegpunkte einer Befehlskette, Sammelpunkt, Teamzeichen (Ping), Boni. */
export type GroundMark =
  | { id: string; kind: 'way'; x: number; z: number; fromX: number; fromZ: number }
  | { id: string; kind: 'rally'; x: number; z: number; fromX: number; fromZ: number; team: 1 | 2 }
  | { id: string; kind: 'ping'; x: number; z: number; ping: string; bornMs: number }
  | { id: string; kind: 'zone'; x: number; z: number; r: number; color: string; label?: string }
  | { id: string; kind: 'pickup'; x: number; z: number; look: 'keks' | 'herz' | 'stern' | 'farbe' | 'punsch' | 'kakao' }
  /** Festes kleines Ding auf Zeit oder auf Dauer (Schneemauer, Ofen), gezeichnet wie die Figuren. */
  | { id: string; kind: 'thing'; look: 'schneemauer' | 'ofen'; x: number; z: number; yaw?: number; size?: number }
  /** Bahn am Boden von A nach B (Eisrutsche), solange sie in der Liste steht. */
  | { id: string; kind: 'strip'; x: number; z: number; tx: number; tz: number; width: number; color: string };

/** Kurzlebige Wirkung; die Bühne spielt sie ab und vergisst sie. Höchstens etwa 60 zugleich, ältere fallen weg. */
export type StageFx =
  /** Fliegendes Ding im Bogen von A nach B, am Ende ein Platscher. */
  | { kind: 'throw'; look: 'wasser' | 'schnee' | 'karte' | 'wuerfel' | 'brezel' | 'herz' | 'pinsel'; x: number; z: number; tx: number; tz: number; seconds: number; team: TeamId; size?: number; /** Kennung für `stop`. */ id?: number }
  /** Nimmt den Wurf mit dieser Kennung aus der Luft (getroffen oder abgeprallt), ohne Platscher am alten Ziel. */
  | { kind: 'stop'; id: number }
  | { kind: 'splash'; x: number; z: number; r: number; team: TeamId; look: 'wasser' | 'schnee' | 'farbe' }
  /** Ring, der sich ausbreitet (Kreiswirkung). */
  | { kind: 'ring'; x: number; z: number; r: number; seconds: number; color: string }
  /** Welle oder Rutsche von A nach B. */
  | { kind: 'wave'; x: number; z: number; tx: number; tz: number; width: number; seconds: number; look: 'wasser' | 'eis' | 'schnee' }
  | { kind: 'hearts'; x: number; z: number; r: number }
  | { kind: 'confetti'; x: number; z: number; r: number }
  | { kind: 'sparkle'; x: number; z: number; color: string }
  /** Klick-Bestätigung am Ziel eines Befehls. */
  | { kind: 'order'; x: number; z: number; tone: 'gehen' | 'nass' | 'arbeiten' }
  /** Aufsteigendes kurzes Wort oder Zahl. */
  | { kind: 'float'; x: number; z: number; text: string; color: string };

/** Was sich je Bild ändern kann, ohne React zu wecken; Spiele schreiben hinein, die Bühne liest. */
export interface StageLive {
  selected: Set<number>;
  hovered: number | null;
  /** Figur unter eigener Kontrolle mit dauerndem Ring (MOBA). */
  own: number | null;
  aims: AimShape[];
  marks: GroundMark[];
}

export interface CameraView {
  /** Blickpunkt am Boden. */
  x: number;
  z: number;
  /** Abstand der Kamera in Metern; begrenzt durch `minDist`/`maxDist`. */
  dist: number;
}

export interface StageApi {
  /** Bildschirmpunkt (px relativ zur Bühne) eines Weltpunkts; `null` hinter der Kamera. */
  toScreen(x: number, y: number, z: number): { x: number; y: number } | null;
  /** Bodenpunkt unter einem Bildschirmpunkt. */
  groundAt(px: number, py: number): [number, number] | null;
  /** Nächste Figur unter dem Zeiger (Kapsel aus `radius` und `height`, dazu Zugabe in px für Finger). */
  actorAt(px: number, py: number, accept?: (id: number) => boolean, slackPx?: number): number | null;
  camera(): CameraView;
  /** Springt bzw. gleitet zu einem Punkt. */
  focus(x: number, z: number, opts?: { dist?: number; glide?: boolean }): void;
  /** Verschiebt um Meter in Bildschirmrichtung (rechts, unten). */
  pan(dx: number, dz: number): void;
  /** Zoomt um einen Faktor, auf Wunsch zum Bildschirmpunkt hin. */
  zoom(factor: number, px?: number, py?: number): void;
  /** Vier Bodenpunkte des sichtbaren Ausschnitts (für den Rahmen der Minikarte), im Uhrzeigersinn. */
  frame(): [number, number][];
  fx(effect: StageFx): void;
  /** Kurzes Ruckeln, wenn der Mensch weniger Bewegung nicht wünscht: ohne Wirkung. */
  size(): { width: number; height: number };
}

export interface StratStageProps {
  /** Felder je Kante und Feldgröße (wie `StratMap`). */
  size: number;
  cell: number;
  kinds: readonly ActorKind[];
  book: ActorBook;
  ground: GroundLayer;
  live: StageLive;
  myTeam: 1 | 2;
  theme: 'wiese' | 'herbst' | 'strand' | 'schnee' | 'bau';
  /** Feste Landschaft (Kenney-Teile); wird je Kachel verschmolzen. Teile im Nebel „unbekannt“ bleiben sichtbar abgedunkelt. */
  scenery: readonly KenneyPlacement[];
  /** Belegte Felder für Wasser oder Eis (Wert 1 = Wasser), sonst weglassen. */
  water?: Uint8Array | null;
  /** Grundgröße der Bodentextur: Wege u. ä. (0 Wiese, 1 Weg, 2 Platz, 3 Eis); optional. */
  floor?: Uint8Array | null;
  /** Warme Lichtflecken am Boden (Laternen, Ofen); fest, einmal hochgeladen. */
  glows?: readonly { x: number; z: number; r: number; color: string; alpha?: number }[];
  start: CameraView;
  minDist?: number;
  maxDist?: number;
  /** Kamera folgt dieser Figur (MOBA); Verschieben löst sie, bis sie neu gesetzt wird. */
  follow?: RefObject<number | null>;
  apiRef: RefObject<StageApi | null>;
  /** Wird je Bild nach der Kamera gerufen (Tasten-Schwenk, Vorhersage, HUD-Schilder). */
  onTick?: (dt: number, now: number) => void;
  /** Bühnen-Kinder im Canvas (selten nötig). */
  children?: ReactNode;
}
