/**
 * Kulissen-System (#1498): Eine Kulisse ist nur Umgebung um den Tisch (Boden, Bauten, Licht, Himmel,
 * Effekte). Sie kennt keine Spielregeln und liest höchstens die Tischbeschreibung. Welche Kulisse ein
 * Spiel bekommt, steht als Daten in `zuordnung.json` – je Tischart und, abweichend, je Spiel.
 */
import type { TableSpec } from '@brett-und-blatt/engine';
import type { ComponentType } from 'react';

/**
 * Tischart eines Spiels, abgeleitet aus den Zonen seiner Tischbeschreibung (`tableKindOf`).
 * Alle Spiele einer Art teilen sich die Standardkulisse dieser Art.
 */
export type TableKind = 'brett' | 'stern' | 'gestell' | 'wuerfel' | 'lege' | 'plaetze' | 'karten' | 'kampf' | 'ohne';

export const TABLE_KINDS: readonly TableKind[] = ['brett', 'stern', 'gestell', 'wuerfel', 'lege', 'plaetze', 'karten', 'kampf', 'ohne'];

/** Deutsche Namen der Tischarten (Schauseite, spätere Auswahl). */
export const TABLE_KIND_NAMES: Record<TableKind, string> = {
  brett: 'Brettspiele',
  stern: 'Sternbretter',
  gestell: 'Gestelle',
  wuerfel: 'Würfelspiele',
  lege: 'Legespiele',
  plaetze: 'Felder je Platz',
  karten: 'Kartenspiele',
  kampf: 'Kampftisch',
  ohne: 'Ohne Tisch',
};

/**
 * Grundfläche des Spielgeschehens auf dem Tisch in Metern (Ursprung = Tischmitte, +z zum eigenen Platz):
 * `halfWidth`/`halfDepth` umfassen die Bretter (Platten), `radius` zusätzlich alles, was daneben steht
 * (Vorräte, Becher, Gestell). Eine Kulisse hält diesen Kreis frei.
 */
export interface Footprint {
  halfWidth: number;
  halfDepth: number;
  radius: number;
  /** Form des Hauptbretts: rechteckig oder rund/sechseckig. */
  shape: 'rect' | 'round';
}

/** Einstellungen einer Kulisse aus der Zuordnung (frei je Kulisse, z. B. `ablagen`, `helligkeit`). */
export type BackdropOptions = Readonly<Record<string, unknown>>;

/** Was jede Kulisse bekommt. */
export interface BackdropProps {
  /** Aktuelle Tischbeschreibung, falls vorhanden (für Spiel-Reaktionen wie Funken und Staub). */
  spec?: TableSpec;
  footprint: Footprint;
  /** Leichte Fassung für die VR-App (ohne Himmel, Nebel, Schatten, globale Lichter). */
  vr?: boolean;
  /** Maßstab der Welt: 1 = Meter (Tisch-Baukasten), 20 im 3D-Schach. */
  worldScale?: number;
  /** Senkrechter Versatz der ganzen Kulisse. */
  yOffset?: number;
  options?: BackdropOptions;
  /** Antippen eines Maskottchens o. Ä. (Klang, Haptik). */
  onInteract?: () => void;
}

/** Kamera einer Kulisse (Web-3D): Ausgangsblick und Grenzen für Drehen und Zoomen. */
export interface BackdropCamera {
  polar: number;
  radius: number;
  lookY: number;
  lookZ?: number;
  minPolar: number;
  maxPolar: number;
  minRadius: number;
  maxRadius: number;
  /** Drehen nur im Bogen: größter Winkel links und rechts (Bogenmaß); fehlt er, frei. */
  maxAzimuth?: number;
  /** Blickziel des Spiels behalten (Kartenhände, Bänke); die Kulisse gibt dann nur Mindestneigung und -abstand vor. */
  followGame?: boolean;
}

/** Steckbrief einer Kulisse. */
export interface Backdrop {
  /** Kennung = Ordnername unter `kulissen/`. */
  id: string;
  /** Deutscher Anzeigename. */
  name: string;
  /** Kurze Beschreibung für Schauseite und Auswahl. */
  description: string;
  /** Tischarten, für die die Kulisse gebaut ist. */
  kinds: readonly TableKind[];
  /** Auch in der VR-App? Dann nur bis zu diesem Radius der Grundfläche (sonst ragt sie über den Tavernentisch). */
  vrMaxRadius?: number;
  /** Eigener Blick (Web-3D); fehlt er, rechnet die App den Bildausschnitt aus dem Tisch. */
  camera?: (footprint: Footprint) => BackdropCamera;
  /** Obergrenzen für Handy und Quest (geprüft im Leistungstest). */
  budget: { pointLights: number };
  /** Auf schwachen Geräten statt der Punktlichter (`stoff.tsx`): ein Himmelslicht [oben, unten, Stärke]. */
  ersatzlicht?: readonly [string, string, number];
  Component: ComponentType<BackdropProps>;
}
