/*
 * Stadtrecht (#843, Plan `docs/spiele/brezelbach.md` Abschnitt 4): das Langzeitziel von Brezelbach. Brezelbach wächst
 * vom Marktflecken bis zur Residenzstadt. Bei jedem Aufstieg beginnt das Backen neu (Vorrat, Gebäude, Verbesserungen).
 * Seit Variante E (#1703) zählt das Stadtrecht in Siegeln: Siegel = Kubikwurzel der insgesamt vor dem jeweiligen Aufstieg
 * gebackenen Brezeln (je 1e9), jedes Siegel lässt jedes Gebäude 1 % mehr backen. Die Stufen sind Meilensteine nach Siegeln. Bewohner, Stempel und das Tagesbuch bleiben, nichts
 * Verdientes geht verloren. Der Aufstieg ist freiwillig und nie erzwungen.
 */

export interface CityRank {
  id: string;
  /** Name der Siedlung auf dieser Stufe. */
  name: string;
  emoji: string;
  /** So viele Siegel braucht diese Stufe. */
  seals: number;
  /** Satz für die Feier beim Erreichen der Stufe. */
  text: string;
}

export const CITY_RANKS: readonly CityRank[] = [
  { id: 'markt', name: 'Marktflecken', emoji: '🏡', seals: 0, text: 'Mutschelland ist ein kleiner Marktflecken am Bach.' },
  { id: 'staedtchen', name: 'Städtchen', emoji: '🏘️', seals: 10, text: 'Mutschelland bekommt die Stadtmauer und ein Rathaus mit Uhr.' },
  { id: 'stadt', name: 'Stadt', emoji: '🏙️', seals: 1000, text: 'Mutschelland ist jetzt eine Stadt mit Marktplatz und Brunnen.' },
  { id: 'reichsstadt', name: 'Reichsstadt', emoji: '🏰', seals: 30000, text: 'Der Kaiser höchstselbst verleiht Mutschelland die Reichsfreiheit.' },
  { id: 'residenz', name: 'Residenzstadt', emoji: '👑', seals: 200000, text: 'König Nobel zieht mit dem Hof nach Mutschelland – die Residenzstadt ist da.' },
];

export const MAX_RANK = CITY_RANKS.length - 1;

/** Obergrenze der Abschnitte (Aufstiege), für die Bereinigung fremder Daten. */
export const MAX_ERA = 999;

/** So viele gebackene Brezeln gehören zu einem Siegel, wenn man nur ein Siegel hätte (Kubikwurzel von Summe / Basis). */
export const SEAL_BASE = 1e9;
/** Jedes Siegel lässt alle Gebäude so viel Prozent mehr backen. */
export const SEAL_PERCENT = 1;

/** Siegel, die `pretzels` insgesamt (vor Aufstiegen) gebackene Brezeln wert sind. */
export const sealsOfPretzels = (pretzels: number): number => Math.max(0, Math.floor(Math.cbrt(Math.max(0, pretzels) / SEAL_BASE) + 1e-9));

/** Sichtbare Stadtstufe (0 … `MAX_RANK`) bei `seals` Siegeln. */
export const stageOfSeals = (seals: number): number => {
  let stage = 0;
  CITY_RANKS.forEach((r, i) => {
    if (seals >= r.seals) stage = i;
  });
  return stage;
};

/** Ertragsfaktor bei `seals` Siegeln: je Siegel +1 %. */
export const sealFactor = (seals: number): number => 1 + (SEAL_PERCENT / 100) * Math.max(0, seals);

export const cityRank = (stage: number): CityRank => CITY_RANKS[Math.max(0, Math.min(MAX_RANK, Math.floor(stage)))]!;
