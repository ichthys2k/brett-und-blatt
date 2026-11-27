/*
 * Stadtrecht (#843, Plan `docs/spiele/brezelbach.md` Abschnitt 4): das Langzeitziel von Brezelbach. Brezelbach wächst
 * vom Marktflecken bis zur Residenzstadt. Bei jedem Aufstieg beginnt das Backen neu (Vorrat, Gebäude, Verbesserungen),
 * das Stadtrecht bleibt als dauerhafter Bonus auf jeden Ertrag. Bewohner, Stempel und das Tagesbuch bleiben, nichts
 * Verdientes geht verloren. Der Aufstieg ist freiwillig und nie erzwungen.
 */

export interface CityRank {
  id: string;
  /** Name der Siedlung auf dieser Stufe. */
  name: string;
  emoji: string;
  /** So viele Brezeln müssen im aktuellen Abschnitt gebacken sein, um diese Stufe zu erreichen. */
  need: number;
  /** Satz für die Feier beim Aufstieg. */
  text: string;
}

export const CITY_RANKS: readonly CityRank[] = [
  { id: 'markt', name: 'Marktflecken', emoji: '🏡', need: 0, text: 'Brezelbach ist ein kleiner Marktflecken am Bach.' },
  { id: 'staedtchen', name: 'Städtchen', emoji: '🏘️', need: 1e9, text: 'Brezelbach bekommt die Stadtmauer und ein Rathaus mit Uhr.' },
  { id: 'stadt', name: 'Stadt', emoji: '🏙️', need: 1e11, text: 'Brezelbach ist jetzt eine Stadt mit Marktplatz und Brunnen.' },
  { id: 'reichsstadt', name: 'Reichsstadt', emoji: '🏰', need: 1e13, text: 'Der Kaiser höchstselbst verleiht Brezelbach die Reichsfreiheit.' },
  { id: 'residenz', name: 'Residenzstadt', emoji: '👑', need: 1e15, text: 'König Nobel zieht mit dem Hof nach Brezelbach – die Residenzstadt ist da.' },
];

export const MAX_RANK = CITY_RANKS.length - 1;

/** Jede Stufe Stadtrecht lässt alle Gebäude so viel Prozent mehr backen. */
export const RANK_BONUS_PERCENT = 25;

/** Ertragsfaktor einer Stufe: 1, 1,25, 1,5 … */
export const rankFactor = (rank: number): number => 1 + (RANK_BONUS_PERCENT / 100) * Math.max(0, Math.min(MAX_RANK, rank));

export const cityRank = (rank: number): CityRank => CITY_RANKS[Math.max(0, Math.min(MAX_RANK, Math.floor(rank)))]!;
