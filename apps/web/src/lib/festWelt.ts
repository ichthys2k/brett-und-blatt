/*
 * „Das Fest“ (#2452) in Mutschelbach, reine Logik: ein Kapitel an vier Stellen (Gans, Biber, Eule, Igel). Jede Stelle ist in
 * der Welt ein Auftrags-Ort (`FEST_AUFTRAEGE`); Gespräche und Fragen finden bei der Person statt, die Taten erledigt die Welt.
 */
import { FEST_CHAPTER, chapterDone, chosenOption, deedDone, stepFact, type StoryFacts } from '@brett-und-blatt/quests';
import { offenerSchritt, ortZustand, stellenAuskunft, type GeschichtsPlan } from './geschichteWelt';
import type { AuftragStand } from './auftragWelt';

export type FestStelle = 'gans' | 'biber' | 'eule' | 'igel';

/** Stelle → Kennung in `FEST_AUFTRAEGE`; die erste (`fest`) ist auch die Ankunft aus dem Quest-Buch. */
export const FEST_ORTE: readonly (readonly [FestStelle, string])[] = [
  ['gans', 'fest'],
  ['biber', 'fest-biber'],
  ['eule', 'fest-eule'],
  ['igel', 'fest-igel'],
];

export const FEST_PLAN: GeschichtsPlan<FestStelle> = {
  chapter: FEST_CHAPTER,
  station: {
    auftrag: 'gans',
    buehne: 'biber',
    saecke: 'gans',
    spruch: 'eule',
    froschpfad: 'igel',
    'frage-muehle': 'biber',
    'frage-markt': 'gans',
    'frage-glocke': 'eule',
    'frage-auen': 'igel',
    schmuck: 'gans',
    feier: 'gans',
  },
  ziel: { gans: 'zu Bäckerin Gans', biber: 'zu Baumeister Biber', eule: 'zu Küsterin Eule', igel: 'zu Herrn Igel' },
  ort: 'Das Fest',
  knopf: { talk: 'Reden', explore: 'Ansehen', task: 'Fragen beantworten', deed: 'Nochmal hören', finale: 'Zum Fest', revisit: 'Reden' },
  fertig: 'Was für ein schönes Fest! Danke dir.',
  still: 'Schön, dich zu sehen. Frag zuerst Bäckerin Gans nach dem Fest.',
};

export function festStand(state: StoryFacts, station: FestStelle, now: number): AuftragStand {
  const step = offenerSchritt(FEST_PLAN, state, station, now);
  const done = step?.deed ? deedDone(FEST_CHAPTER, state, step) : [];
  // Sind alle Teile schon da (zwei Geräte zusammengeführt), bleibt nur noch das Gespräch.
  const tat = step?.deed && done.length < step.deed.parts.length ? done : null;
  // Eine Zeile für das ganze Fest, nur an der ersten Stelle.
  const { hinweis } = station === 'gans' ? ortZustand(FEST_PLAN, state, now) : { hinweis: undefined };
  const geber = stellenAuskunft(FEST_PLAN, state, station, now);
  if (tat && step?.deed) return { tat, geber: { ...geber, text: `${tat.length} von ${step.deed.parts.length} ${step.deed.unit}` }, zeichen: false, ...(hinweis ? { hinweis } : {}) };
  return { tat: null, geber, zeichen: step !== null, ...(hinweis ? { hinweis } : {}) };
}

/** Was man auf der Festwiese sieht: die Bühne nach dem Bauen, der gewählte Schmuck, die Gäste nach dem Finale. */
export function festBild(state: StoryFacts): { buehne: boolean; schmuck: 'laternen' | 'kraenze' | null; gefeiert: boolean } {
  const schmuck = chosenOption(FEST_CHAPTER, state, 'schmuck') as 'laternen' | 'kraenze' | null;
  return { buehne: state.facts[stepFact(FEST_CHAPTER.id, 'buehne')] !== undefined, schmuck, gefeiert: chapterDone(FEST_CHAPTER, state) };
}
