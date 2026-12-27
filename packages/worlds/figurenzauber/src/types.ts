/** Gemeinsame Typen von Figurenzauber: Regeln, Sichten und Nachrichten. */
import type { BotLevel } from '@brett-und-blatt/engine';

export type Vec3 = [number, number, number];

export type FzRole = 'verwandler' | 'waechter' | 'gast';
export type FzPhase = 'waiting' | 'head' | 'play' | 'end';
/** `figure`: in eine Holzfigur verwandelt, `unmasked`: enttarnter Verwandler, `gone`: weggegangen. */
export type FzPlayerState = 'alive' | 'figure' | 'unmasked' | 'gone';
export type FzWinner = 'gaeste' | 'zauber';
export type FzReason = 'unmasked' | 'escaped' | 'time' | 'transformed';

/** Was ein Mitglied tun kann. `enter`/`quit`: am Spiel teilnehmen; `start`/`stop`: nur die Raumleitung. */
export type FzAction =
  | { act: 'enter' }
  | { act: 'quit' }
  | { act: 'start' }
  | { act: 'stop' }
  /** Nur die Raumleitung, zwischen den Runden: Computerspieler dazuholen (`level`) bzw. wieder wegschicken. */
  | { act: 'addBot'; level: BotLevel }
  | { act: 'removeBot'; bot: string }
  | { act: 'touch'; target: string }
  | { act: 'card'; target: string }
  | { act: 'lantern'; target: string }
  | { act: 'pickup' }
  | { act: 'seal'; seal: string }
  | { act: 'escape' }
  /** Stromschalter der Karte umlegen (oder zurücklegen). */
  | { act: 'power' }
  /** Nur Verwandler: durch den Geheimweg, an dessen Ende man steht. */
  | { act: 'sneak' }
  /** Nur die Raumleitung, zwischen den Runden: Karte wählen. */
  | { act: 'map'; map: string }
  /** Fester Satz oder Geste (Nummer in `FZ_SAYINGS`), nur an Figuren in der Nähe mit Sicht. */
  | { act: 'say'; say: number }
  /** Nur die Raumleitung: Sätze und Gesten am Tisch aus- bzw. wieder einschalten. */
  | { act: 'quiet'; on: boolean }
  /** Verwandelte raten am Ende vor der Auflösung, wer verwandelt hat. */
  | { act: 'guess'; targets: string[] };

/** Warum eine Aktion nicht ging. Hängt nie von der Rolle anderer ab. */
export type FzReject = 'phase' | 'dead' | 'role' | 'cooldown' | 'target' | 'range' | 'sight' | 'closed' | 'players' | 'forbidden';

export interface FzResult {
  act: FzAction['act'];
  ok: boolean;
  why?: FzReject;
}

/** Sichtbare Wirkung, nur an Lebende mit freier Sicht auf den Ausgangsort. Ohne Rollen und ohne Kennungen. */
export interface FzEffect {
  kind: 'touch' | 'card' | 'lantern';
  from: Vec3;
  to: Vec3;
}

/**
 * Etwas Hörbares, das man nicht sieht: nur die Art und der ungefähre Ort (auf ein Raster gerundet), nie wer. Berühren und
 * Karte klingen gleich.
 */
export interface FzCue {
  kind: 'spell' | 'lantern' | 'noise';
  at: Vec3;
  /** Nur `noise`: was zu hören ist (Schacht, Trampolin, Dach, Geheimweg). */
  noise?: 'duct' | 'spring' | 'tiles' | 'secret';
}

export interface FzPublicPlayer {
  id: string;
  state: FzPlayerState;
  /** Fußpunkt; fehlt bei Enttarnten und Weggegangenen. */
  pos?: Vec3;
  yaw?: number;
}

export interface FzBot {
  id: string;
  level: BotLevel;
}

export interface FzEnding {
  winner: FzWinner;
  reason: FzReason;
  /** Ab dann stehen die Rollen aller in `revealed` (Serverzeit, ms). Davor dürfen Verwandelte raten. */
  revealAt: number;
  /** Erst nach der Auflösung: Tipps der Verwandelten und wie viele Verwandler jeweils richtig waren. */
  guesses?: { id: string; targets: string[]; hits: number }[];
}

/** Die Sicht eines Mitglieds. Alles außer `you` und `revealed` ist für alle gleich. */
export interface FzView {
  /** Kennung der Karte (`mapById`). */
  map: string;
  phase: FzPhase;
  round: number;
  /** Ende der laufenden Phase (Serverzeit, ms); null beim Warten. */
  until: number | null;
  /** Hat die Raumleitung gestartet? Dann folgt Runde auf Runde. */
  running: boolean;
  /** Die Raumleitung hat Sätze und Gesten ausgeschaltet. */
  quiet?: true;
  present: number;
  minPlayers: number;
  you: {
    id: string;
    /** null: Zuschauer (noch nicht in dieser Runde). */
    state: FzPlayerState | null;
    /** Nur die eigene Rolle. */
    role: FzRole | null;
    /** Eigener Fußpunkt laut Server (zum Rundenbeginn der Startplatz). */
    pos: Vec3 | null;
    /** Nur Verwandler: ab wann Berühren bzw. Karte wieder gehen. */
    touchAt?: number;
    cardAt?: number;
    /** Nur Verwandler: die anderen Verwandler. */
    allies?: string[];
    /** Nur wer die Laterne trägt: ab wann sie wieder leuchtet. */
    lantern?: { readyAt: number };
    /** Nur Verwandler auf Karten mit Geheimwegen: ab wann er wieder hindurch kann. */
    sneakAt?: number;
    guess?: string[];
  };
  players: FzPublicPlayer[];
  /** Computerspieler am Tisch (sie stehen nicht unter den Mitgliedern des Raums). */
  bots?: FzBot[];
  /** Öffentlich bekannte Rollen: Enttarnte, nach der Auflösung alle. */
  revealed: Record<string, FzRole>;
  /** Liegende Laternen (getragene sind unsichtbar). */
  lanterns: { id: number; pos: Vec3 }[];
  /** Eingesammelte Siegel. */
  seals: string[];
  gateOpen: boolean;
  /** Winden der Karte; `held` erst, wenn alle Siegel da sind. */
  winches: { id: string; held: boolean }[];
  /** Wenige leben noch: Eine einmal besetzte Winde rastet ein. */
  winchLatches: boolean;
  /** Offene Türen und Tore der Karte. */
  doors: string[];
  ending?: FzEnding;
  /** Der Strom liegt beim Aufzug: Das Licht ist aus (Serverzeit, ms). */
  dark?: { from: number; until: number };
  /** Ab wann der Stromschalter wieder greift (nur Karten mit Schalter). */
  powerAt?: number;
  /** Nur im Dunkeln: wessen getragene Laterne man leuchten sieht. */
  glowing?: string[];
}
