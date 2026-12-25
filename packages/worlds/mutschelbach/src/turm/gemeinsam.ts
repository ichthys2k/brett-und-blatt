/*
 * Turmbau zu mehreren am Turmplatz: die Verbindung zwischen der Welt und dem Spielraum. Die Welt kennt keinen Server;
 * die App legt den privaten Raum an, verbindet sich und reicht ihn als `TurmOnline` herein. Gerechnet wird auf dem
 * Spieleserver (gewöhnlicher Turmbau-Raum), Lösungen bleiben dort. Nie öffentlich: Man kommt nur per Code oder über
 * die Klassenrunde in der Klassenstadt dazu, und zwischen Spielern gibt es nur Namen und Höhen.
 */
import type { ReactNode } from 'react';
import type { TowerMove, TowerState } from '@brett-und-blatt/game-tower-climb';
import type { TurmWahl } from './lauf';

export type { TowerMove, TowerState };

/** Unter diesem Platz steht die Klassenrunde in der Klassenstadt (Form einer Tisch-Kennung, sonst lehnt der Server sie ab). */
export const TURM_TISCH = 'tisch-turm-1';
/** Dasselbe für die Runde im Stausee. */
export const SEE_TISCH = 'tisch-stausee-1';

export interface TurmSitzungLike {
  view(seat: number): TowerState;
  legalMoves(seat: number): TowerMove[];
  submit(seat: number, move: TowerMove): boolean;
  subscribe(listener: (change: { events: readonly unknown[] }) => void): () => void;
}

export interface TurmGemeinsamWahl {
  /** `lake`: die Runde im Stausee. */
  art: 'flood' | 'climb' | 'lake';
  tempo: 'slow' | 'normal' | 'fast';
  goal: '0' | '15' | '25' | '40';
  /** Die eröffnende Person leitet nur: Wasser anhalten und anheben, ohne mitzubauen. */
  nurLeiten: boolean;
}

export const TURM_GEMEINSAM_STANDARD: TurmGemeinsamWahl = { art: 'flood', tempo: 'slow', goal: '15', nurLeiten: false };

/** Höchstzahl im Wettklettern (ein Sockel je Platz); im Hochwasser und im Stausee die des Spiels. */
export const turmPlaetze = (art: TurmGemeinsamWahl['art']): number => (art === 'climb' ? 6 : 32);

/** Die Spieloptionen der Runde, in der Reihenfolge, in der der Raum sie bekommt. */
export function turmOptionen(wahl: TurmWahl, g: TurmGemeinsamWahl): [string, string][] {
  const gemeinsam: [string, string][] =
    g.art === 'flood'
      ? [['mode', 'flood'], ['tempo', g.tempo], ['goal', g.goal]]
      : g.art === 'lake'
        ? [['mode', 'lake'], ['tempo', g.tempo]]
        : [['mode', 'climb'], ['time', wahl.time], ['summit', wahl.summit]];
  return [...gemeinsam, ['topic', wahl.topic], ['host', g.art !== 'climb' && g.nurLeiten ? 'leads' : 'plays'], ...(wahl.lern ? [['lern', wahl.lern] as [string, string]] : [])];
}

export interface TurmRunde {
  code: string;
  status: 'verbinden' | 'lobby' | 'spiel';
  /** Eine Runde im Stausee (sonst am Turmplatz). */
  see: boolean;
  /** Wer im Warteraum ist (Namen, wie die Spieler sie gewählt haben). */
  namen: string[];
  /** Diese Person hat die Runde in der Hand: Start und neue Runde. */
  leitung: boolean;
  /** Eigener Platz in der laufenden Runde; `null`: nur zuschauen. */
  ich: number | null;
  sitzung: TurmSitzungLike | null;
  /** Meldung des Servers, z. B. warum der Start nicht geht. */
  meldung: string | null;
  /** Wer anklopft und auf Einlass wartet; nur die Leitung bekommt jemanden zu sehen. */
  anklopfende: readonly { id: string; name: string }[];
  einlassen(id: string, ja: boolean): void;
  start(): void;
  nochmal(): void;
}

export interface TurmOnline {
  runde: TurmRunde | null;
  klassenstadt: boolean;
  lehrkraft: boolean;
  /** Raumcode der offenen Klassenrunde in der Klassenstadt. */
  klassenrunde: string | null;
  /** Dasselbe für den Stausee. */
  seeKlassenrunde: string | null;
  /** Legt die Runde an; liefert eine Fehlermeldung oder `null`. */
  eroeffnen(wahl: TurmWahl, gemeinsam: TurmGemeinsamWahl, klasse: boolean): Promise<string | null>;
  beitreten(code: string): Promise<string | null>;
  verlassen(): void;
  /** Das Tastenfeld der App für die Emoji-Raumcodes. */
  codeEingabe(onCode: (code: string) => void): ReactNode;
}
