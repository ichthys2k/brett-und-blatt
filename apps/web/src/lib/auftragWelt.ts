/*
 * Die Aufträge in der Stadt (#2452), reine Logik: verbindet die Kapitel (`kind: 'errand'`) mit der Welt. Gespräche und Aufgaben
 * finden bei der Person statt, die Tat erledigt die Welt selbst.
 */
import { ERRAND_CHAPTERS, RIDING_CHAPTER, chapterDone, chapterProgress, chapterStarted, deedDone, openSteps, type StoryChapter, type StoryFacts } from '@brett-und-blatt/quests';
import { offenerSchritt, stellenAuskunft, type GeschichtsPlan } from './geschichteWelt';

export type AuftragStelle = 'geber';

export function auftragPlan(chapter: StoryChapter): GeschichtsPlan<AuftragStelle> {
  return {
    chapter,
    station: Object.fromEntries(chapter.steps.map((s) => [s.id, 'geber' as const])),
    ziel: { geber: `zu ${chapter.giver}` },
    ort: chapter.title,
    knopf: { talk: 'Reden', explore: 'Ansehen', task: 'Aufgabe ansehen', deed: 'Nochmal hören', finale: 'Aufgabe ansehen', revisit: 'Reden' },
    fertig: 'Danke, das war eine große Hilfe!',
    still: 'Schön, dich zu sehen.',
  };
}

export const AUFTRAG_PLAENE: readonly GeschichtsPlan<AuftragStelle>[] = ERRAND_CHAPTERS.map(auftragPlan);

/** Die Reitstunde am Gestüt: eine Person für alle Schritte, nur mit `?pferd=1`. */
export const REIT_PLAN: GeschichtsPlan<AuftragStelle> = auftragPlan(RIDING_CHAPTER);

export interface AuftragStand {
  /** Erledigte Teile, solange die Tat offen ist. */
  tat: string[] | null;
  geber: { text: string; knopf?: string };
  /** Zeichen über der Person: Es gibt etwas zu besprechen. */
  zeichen: boolean;
  hinweis?: string;
}

export function auftragStand(plan: GeschichtsPlan<AuftragStelle>, state: StoryFacts, now: number): AuftragStand {
  const { chapter } = plan;
  const step = offenerSchritt(plan, state, 'geber', now);
  const done = step?.deed ? deedDone(chapter, state, step) : [];
  // Sind alle Teile schon da (zwei Geräte zusammengeführt), bleibt nur noch das Gespräch.
  const tat = step?.deed && done.length < step.deed.parts.length ? done : null;
  if (tat && step?.deed) {
    const zaehler = `${tat.length} von ${step.deed.parts.length} ${step.deed.unit}`;
    return { tat, geber: { ...stellenAuskunft(plan, state, 'geber', now), text: zaehler }, zeichen: false, hinweis: `${chapter.title}: ${zaehler}` };
  }
  const next = openSteps(chapter, state, now)[0];
  const { done: fertig, total } = chapterProgress(chapter, state);
  const hinweis = next && chapterStarted(chapter, state) && !chapterDone(chapter, state) ? `${chapter.title}: ${plan.ziel.geber} (${fertig} von ${total})` : undefined;
  return { tat: null, geber: stellenAuskunft(plan, state, 'geber', now), zeichen: next !== undefined, ...(hinweis ? { hinweis } : {}) };
}
