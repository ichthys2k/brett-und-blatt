/**
 * Kulissen-Katalog und Auswahl (#1498). Eine neue Kulisse: Ordner `kulissen/<id>/` mit Steckbrief
 * (`Backdrop`) anlegen, hier in `BACKDROPS` eintragen und in `zuordnung.json` einer Tischart oder einem
 * Spiel zuordnen. Anleitung: `docs/grafik/kulisse-entwerfen.md`.
 */
import { bauernhof } from './diorama';
import { eigene } from './diorama/eigene';
import { oase, pirateninsel, winterwald } from './diorama/sammlung';
import { landschaft } from './landschaft';
import { marktplatz } from './marktplatz';
import { schlicht } from './schlicht';
import { wirtsstube } from './wirtsstube';
import { wunderland } from './wunderland';
import type { Backdrop, BackdropOptions, Footprint, TableKind } from './types';
import zuordnung from './zuordnung.json';

/** Alle Kulissen, nach Kennung. */
export const BACKDROPS: Readonly<Record<string, Backdrop>> = Object.fromEntries([schlicht, marktplatz, wirtsstube, wunderland, landschaft, bauernhof, oase, winterwald, pirateninsel, eigene].map((b) => [b.id, b]));

/** Kulisse, die gilt, wenn nichts anderes passt. */
export const FALLBACK_BACKDROP = 'schlicht';

/** Eintrag eines Spiels in der Zuordnung. */
export interface GameBackdropEntry {
  kulisse: string;
  optionen?: Record<string, unknown>;
}

/** Zuordnung als Daten: Standard je Tischart und Abweichungen je Spiel. */
export interface BackdropAssignment {
  tischarten: Partial<Record<TableKind, string>>;
  spiele: Record<string, GameBackdropEntry>;
}

export const BACKDROP_ASSIGNMENT: BackdropAssignment = {
  tischarten: zuordnung.tischarten as Partial<Record<TableKind, string>>,
  spiele: zuordnung.spiele as Record<string, GameBackdropEntry>,
};

/** Ergebnis der Auswahl. */
export interface BackdropChoice {
  backdrop: Backdrop;
  options: BackdropOptions;
  /** Woher die Wahl kommt (für Schauseite und Fehlersuche). */
  source: 'wahl' | 'spiel' | 'tischart' | 'rueckfall';
}

export interface BackdropRequest {
  gameId: string;
  kind: TableKind;
  footprint: Footprint;
  /** Für die VR-App: Kulissen ohne VR-Fassung oder mit zu großer Grundfläche fallen weg. */
  vr?: boolean;
  /** Eigene Wahl der Spielerin oder des Spielers (Kennung einer Kulisse), hat Vorrang. */
  choice?: string | null;
}

/** Passt die Kulisse zu Tischart und Gerät? */
export function backdropFits(b: Backdrop, kind: TableKind, footprint: Footprint, vr = false): boolean {
  if (!b.kinds.includes(kind)) return false;
  if (vr && (b.vrMaxRadius === undefined || footprint.radius > b.vrMaxRadius + 1e-9)) return false;
  return true;
}

/**
 * Wählt die Kulisse: eigene Wahl → Eintrag des Spiels → Standard der Tischart → „Schlicht“. Eine Stufe
 * zählt nur, wenn die Kulisse existiert und zu Tischart und Gerät passt.
 */
export function backdropFor(req: BackdropRequest, assignment: BackdropAssignment = BACKDROP_ASSIGNMENT): BackdropChoice {
  const fits = (id: string | null | undefined): Backdrop | null => {
    const b = id ? BACKDROPS[id] : undefined;
    return b && backdropFits(b, req.kind, req.footprint, req.vr) ? b : null;
  };
  const game = assignment.spiele[req.gameId];
  const options = game?.optionen ?? {};
  const own = fits(req.choice);
  if (own) return { backdrop: own, options: own.id === game?.kulisse ? options : {}, source: 'wahl' };
  const byGame = fits(game?.kulisse);
  if (byGame) return { backdrop: byGame, options, source: 'spiel' };
  const byKind = fits(assignment.tischarten[req.kind]);
  if (byKind) return { backdrop: byKind, options: {}, source: 'tischart' };
  return { backdrop: BACKDROPS[FALLBACK_BACKDROP]!, options: {}, source: 'rueckfall' };
}

/** Kulissen, die für eine Tischart in Frage kommen (für eine spätere Auswahl). */
export const backdropsForKind = (kind: TableKind): Backdrop[] => Object.values(BACKDROPS).filter((b) => b.kinds.includes(kind));
