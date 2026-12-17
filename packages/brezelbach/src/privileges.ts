import type { BuildingId } from './buildings';

/*
 * Siegel und Grundausstattung (#882, #941): Jeder Aufstieg im Stadtrecht bringt Siegel des Königs. Seit dem Entdeckungsbaum
 * (#941) sind sie 50 Wissen wert; die früheren Privilegien sind Teil des Baums (`tree.ts`). Verboten, weil gegen die
 * Kinderregeln: mehr Tagesration, andere Faktoren der Backzeit, Fähigkeiten mit Abklingzeit und eine volle Abwesenheit ohne
 * Abkühlen der Öfen (#943).
 */

/** Was „Grundausstattung“ in jedem Abschnitt dazugibt (virtuell, nicht gespeichert). */
export const START_KIT: Partial<Record<BuildingId, number>> = { 'dough-bowl': 10, oven: 5 };

/** Was „Grundausstattung II“ zusätzlich gibt. */
export const START_KIT_2: Partial<Record<BuildingId, number>> = { 'pretzel-shop': 5, mill: 5 };

/** Wissens-Siegel, die der Aufstieg Nr. `rank` bringt: 1, 2, 3, 4, dann 3 bis Aufstieg 6, danach keine mehr (Variante E: Aufstiege sind häufig). */
export const sealsFor = (rank: number): number => (rank < 1 ? 0 : rank <= 4 ? rank : rank <= 6 ? 3 : 0);

/** Abzug der „Fleißigen Lehrlinge“ auf Verbesserungen. */
export const APPRENTICE_DISCOUNT = 0.9;
