/*
 * Gleichzeitiges Bauen an einem Werkort (#2577, D5). Der Server rechnet nichts: Er reiht die Handgriffe aller auf und versieht sie mit
 * einem Takt. Jedes Gerät rechnet dieselbe Reihe, deshalb haben alle denselben Boden, dieselbe Fabrik und dieselben Beutel.
 */
export const LIVE_TICK_MS = 50;

/** Ein Handgriff in der gemeinsamen Reihe. `seq` zählt lückenlos ab 1. */
export interface Entry<C> {
  seq: number;
  /** Gilt, nachdem dieser Takt gerechnet ist. */
  tick: number;
  act: Act<C>;
}

/**
 * `do`: ein Handgriff von `who`, der `n`-te vom Gerät `dev` (Kennung je Seitenaufruf). `away`: Von `from` bis `to` (Uhrzeit in Millisekunden) war niemand da.
 * `save`: Alle legen ihren Stand ab und laden ihn neu, das Gerät `by` schickt ihn zum Server. `left`: `who` hat die Gruppe verlassen.
 */
export type Act<C> =
  | { k: 'do'; who: string; dev: string; n: number; c: C }
  | { k: 'away'; from: number; to: number }
  | { k: 'save'; by: string }
  | { k: 'left'; who: string };

/** Stelle in der Reihe, an der ein gespeicherter Stand liegt. */
export interface LivePoint {
  seq: number;
  tick: number;
  /** Uhrzeit dieses Takts in Millisekunden; nach ihr wachsen Bäume und schmilzt Eisen. */
  ms: number;
}

/** Vom Server beim Ankommen. */
export interface Welcome<C> {
  /** Alles nach dem gespeicherten Stand; davon kann schon etwas im geladenen stecken. */
  log: Entry<C>[];
  /** Bis zu diesem Takt und dieser Nummer ist die Reihe vollständig. */
  tick: number;
  seq: number;
  /** Der letzte Handgriff dieses Geräts, der angekommen ist. */
  n: number;
}

/** Neues für alle: Bis einschließlich `tick` kommt danach nichts mehr. */
export interface Beat<C> {
  tick: number;
  entries: Entry<C>[];
}
