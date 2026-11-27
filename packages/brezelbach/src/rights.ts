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

/** Obergrenze der Abschnitte einschließlich Jubiläen (#882), für die Bereinigung fremder Daten. */
export const MAX_ERA = 99;

/** Sichtbare Stadtstufe: ab der Residenzstadt gibt es keine neue mehr, nur noch Jubiläen. */
export const stageOf = (rank: number): number => Math.max(0, Math.min(MAX_RANK, Math.floor(rank)));

/** Zahl der Jubiläumsfeste nach der Residenzstadt. */
export const jubileesOf = (rank: number): number => Math.max(0, Math.floor(rank) - MAX_RANK);

/** So viele Brezeln müssen im Abschnitt gebacken sein, um `rank` zu erreichen: Jubiläum 1 bei 1e16, Jubiläum 2 bei 1e17 … */
export const needFor = (rank: number): number => (rank <= MAX_RANK ? CITY_RANKS[Math.max(0, rank)]!.need : CITY_RANKS[MAX_RANK]!.need * 10 ** (rank - MAX_RANK));

/** Jede Stufe Stadtrecht lässt alle Gebäude so viel Prozent mehr backen. */
export const RANK_BONUS_PERCENT = 25;
/** Jedes Jubiläum nach der Residenzstadt so viel. */
export const JUBILEE_BONUS_PERCENT = 10;

/** Ertragsfaktor einer Stufe: 1, 1,25, 1,5 … 2 in der Residenzstadt, dann je Jubiläum +0,1. */
export const rankFactor = (rank: number): number => 1 + (RANK_BONUS_PERCENT / 100) * stageOf(rank) + (JUBILEE_BONUS_PERCENT / 100) * jubileesOf(rank);

export const cityRank = (rank: number): CityRank => CITY_RANKS[stageOf(rank)]!;
