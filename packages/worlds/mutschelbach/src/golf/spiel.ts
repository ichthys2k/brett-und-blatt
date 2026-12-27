/*
 * Was Oberfläche und 3D-Szene des Minigolf-Parks (#2112) miteinander teilen. Die Szene liest Eingaben je Bild und rechnet
 * die Bälle, die Oberfläche hält Runde, Fenster und Netz.
 */
import type { RollEnd } from '@brett-und-blatt/physik3d/roll';
import type { Ausgang, Runde } from './runde';
import type { Schlag } from './schlag';

export type GolfPhase = 'zielen' | 'laden' | 'rollt';

/** Anzeige oben im HUD. */
export interface GolfStand {
  phase: GolfPhase;
  /** Kraft beim Aufladen (0–100). */
  kraft: number;
}

export type GolfKlang = 'kenney-aufprall-weich' | 'kenney-aufprall-holz' | 'kenney-hud-geht-nicht' | 'kenney-jingle-ziel' | 'kenney-jingle-stern' | 'wasser-platschen';

export interface GolfApi {
  /** Man spielt gerade: Die Figur steht am Ball, Eingaben zielen und schlagen. */
  aktiv: boolean;
  runde: Runde;
  /** Wohin die Figur gehen soll (Weltkoordinaten, Länge höchstens 1), solange `aktiv`. */
  steuer: { x: number; z: number; rennen: boolean } | null;
  /** Blickrichtung der Figur am Ball. */
  blick: number | null;
  /** Schlagtaste gehalten (vom Eingabeverwalter, je Bild von der Szene der Welt gesetzt). */
  eingabe: { schlag: boolean; abbruch: boolean; seite: number; fein: boolean; schauen: boolean };
  /** Schlag einer anderen Person; `null`, solange die Szene nicht steht. */
  fremd: ((by: string, s: Schlag) => void) | null;
  /** In der Brille ist eine Tafel offen: Der Schwung zählt nicht. */
  vrRuht?: boolean;
  /** Vor dem ersten Schlag: Kamera hinter den Ball drehen. */
  ausrichten: boolean;
  /** Nur für Proben (`window.__mutschelGolf`): Der nächste Schlag geht genau so los. */
  vorgabe?: { richtung: number; kraft: number } | null;
}

export function neueGolfApi(runde: Runde): GolfApi {
  return { aktiv: false, runde, steuer: null, blick: null, eingabe: { schlag: false, abbruch: false, seite: 0, fein: false, schauen: false }, fremd: null, ausrichten: false };
}

export interface GolfRueckrufe {
  onStand(s: GolfStand): void;
  /** Eigener Schlag: geht ans Netz. */
  onSchlag(s: Schlag): void;
  /** Der Ball ist zur Ruhe gekommen (oder im Loch, im Aus); die Szene hat gefeiert. */
  onAusgang(nr: number, ausgang: Ausgang, runde: Runde, ende: RollEnd): void;
}

/** Pendelnde Kraft beim Halten: in etwa 1,2 s hinauf und wieder hinunter. */
export function ladeKraft(sekunden: number): number {
  const t = (sekunden / 1.2) % 2;
  return Math.max(1, Math.round((t < 1 ? t : 2 - t) * 100));
}
