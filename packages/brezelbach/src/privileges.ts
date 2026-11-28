import type { BuildingId } from './buildings';

/*
 * Siegel und Privilegien (#882): Jeder Aufstieg im Stadtrecht bringt Siegel des Königs, dafür gibt es dauerhafte
 * Privilegien, die einen Aufstieg überdauern. Verboten, weil gegen die Kinderregeln: eine volle Abwesenheit ohne Abkühlen der Öfen (#943), mehr
 * Tagesration, andere Faktoren der Backzeit, Fähigkeiten mit Abklingzeit.
 */

export interface Privilege {
  id: string;
  name: string;
  text: string;
  /** Preis in Siegeln. */
  cost: number;
}

export const PRIVILEGES: readonly Privilege[] = [
  { id: 'long-guild-day', name: 'Langer Zunfttag', text: 'Zunfttage dauern 45 statt 30 Minuten.', cost: 2 },
  { id: 'starter-kit', name: 'Grundausstattung', text: 'Jeder Abschnitt beginnt mit 10 Teigschüsseln und 5 Backöfen.', cost: 2 },
  { id: 'royal-hand', name: 'Königliche Hand', text: 'Jeder Klick bringt zusätzlich 2 % deiner Produktion.', cost: 3 },
  { id: 'guild-league', name: 'Zunftbund', text: 'Synergien wirken doppelt.', cost: 3 },
  { id: 'apprentices', name: 'Fleißige Lehrlinge', text: 'Verbesserungen kosten 10 % weniger.', cost: 4 },
  { id: 'long-fest', name: 'Großes Brezelfest', text: 'Das Brezelfest beim Aufstieg dauert 60 statt 30 Minuten.', cost: 5 },
];

const BY_ID = new Map(PRIVILEGES.map((p) => [p.id, p]));

export const privilegeById = (id: string): Privilege | undefined => BY_ID.get(id);
export const isPrivilegeId = (id: string): boolean => BY_ID.has(id);

/** Was „Grundausstattung“ in jedem Abschnitt dazugibt (virtuell, nicht gespeichert). */
export const START_KIT: Partial<Record<BuildingId, number>> = { 'dough-bowl': 10, oven: 5 };

/** Siegel, die der Aufstieg auf diese Stufe bringt: 1, 2, 3, 4, danach je Jubiläum 3. */
export const sealsFor = (rank: number): number => (rank < 1 ? 0 : rank <= 4 ? rank : 3);

/** Abzug der „Fleißigen Lehrlinge“ auf Verbesserungen. */
export const APPRENTICE_DISCOUNT = 0.9;
