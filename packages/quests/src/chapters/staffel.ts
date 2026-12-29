/*
 * Staffelung der Aufträge (#2452): Nicht alle warten von Anfang an. Wie in großen Abenteuerspielen kommen neue dazu, wenn man
 * Aufträge geschafft hat, und zwar von der Stadt und der Echaz hinaus in die Dörfer und zuletzt in die Berge. Gerechnet wird
 * nur aus dem vorhandenen Faktenspeicher; ein angefangener oder fertiger Auftrag bleibt immer da.
 */
import { chapterDone, chapterStarted, type StoryChapter, type StoryFacts } from '../story';
import { ERRAND_CHAPTERS } from './auftraege';

/** Ab so vielen geschafften Aufträgen wartet die Stufe. */
export const STAFFEL: readonly { ab: number; ids: readonly string[] }[] = [
  { ab: 0, ids: ['mehlsaecke', 'wortkisten', 'stadtpost', 'froschlaich'] },
  { ab: 2, ids: ['holzbiber', 'faehrdienst', 'botschaft', 'winkelbahn', 'spuren', 'schrittmass'] },
  { ab: 5, ids: ['echazweg', 'primfische', 'ernte', 'saeckchen', 'zahlensteine', 'turmuhr', 'blumentoepfe'] },
  { ab: 9, ids: ['paketwaage', 'lichtspiegel', 'schafgatter', 'satzglocken', 'wegweisung', 'schatzkarte', 'trennstation'] },
  { ab: 12, ids: ['steinmaennchen', 'gipfelblick', 'wetterfrosch', 'hoehenstufen', 'versteinert', 'rucksack'] },
];

export const errandsDone = (state: StoryFacts): number => ERRAND_CHAPTERS.filter((c) => chapterDone(c, state)).length;

/** Wie viele Aufträge noch fehlen, bis dieser wartet; 0, wenn er schon da ist. Kapitel ohne Stufe sind immer da. */
export function errandMissing(chapter: StoryChapter, state: StoryFacts): number {
  const stufe = STAFFEL.find((s) => s.ids.includes(chapter.id));
  if (!stufe || chapterStarted(chapter, state)) return 0;
  return Math.max(0, stufe.ab - errandsDone(state));
}
