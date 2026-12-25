import { chapterDone, chapterProgress, chapterStarted, openSteps, stepStatus, type StoryChapter, type StoryFacts, type StoryStep } from '@brett-und-blatt/quests';

/*
 * Eine Geschichte an Stellen in der Welt (#2452), reine Logik: verbindet die Schritte eines Kapitels mit den Stellen eines
 * Ortes (Mühle, Markttag). Die Welt kennt kein Quest-Paket, die Geschichte keine Koordinaten.
 */
export interface GeschichtsPlan<S extends string> {
  chapter: StoryChapter;
  /** An welcher Stelle ein Schritt gespielt wird. */
  station: Readonly<Record<string, S>>;
  /** Kurzes Ziel für die Ortsanzeige: Unter dem Ortsnamen ist nur Platz für eine schmale Zeile. */
  ziel: Readonly<Record<S, string>>;
  /** Name des Ortes in der Ortsanzeige. */
  ort: string;
  knopf: Readonly<Record<StoryStep['kind'], string>>;
  /** Text nach dem Finale, wenn an einer Stelle nichts offen ist. */
  fertig: string;
  /** Text, solange die Geschichte noch keinen offenen Schritt hat. */
  still: string;
}

/** Der offene Schritt an einer Stelle. */
export function offenerSchritt<S extends string>(plan: GeschichtsPlan<S>, state: StoryFacts, station: S, now: number): StoryStep | null {
  return openSteps(plan.chapter, state, now).find((s) => plan.station[s.id] === station) ?? null;
}

export function ortZustand<S extends string>(plan: GeschichtsPlan<S>, state: StoryFacts, now: number): { ziele: S[]; hinweis?: string } {
  const open = openSteps(plan.chapter, state, now);
  const ziele = [...new Set(open.map((s) => plan.station[s.id]!))];
  const next = open[0];
  const { done, total } = chapterProgress(plan.chapter, state);
  const hinweis = chapterStarted(plan.chapter, state) && next ? `${plan.ort}: ${plan.ziel[plan.station[next.id]!]} (${done} von ${total})` : undefined;
  return { ziele, ...(hinweis ? { hinweis } : {}) };
}

export function stellenAuskunft<S extends string>(plan: GeschichtsPlan<S>, state: StoryFacts, station: S, now: number): { text: string; knopf?: string } {
  const step = offenerSchritt(plan, state, station, now);
  if (step) return { text: step.title, knopf: plan.knopf[step.kind] };
  if (chapterDone(plan.chapter, state)) {
    const waiting = plan.chapter.steps.find((s) => stepStatus(plan.chapter, state, s, now) === 'waiting');
    if (waiting?.waiting && plan.station[waiting.id] === station) return { text: waiting.waiting };
    return { text: plan.fertig };
  }
  const next = openSteps(plan.chapter, state, now)[0];
  if (next) return { text: `Hier ist gerade nichts zu tun. Als Nächstes: ${next.title}.` };
  return { text: plan.still };
}

/** Zeitpunkt des jüngsten Fakts eines Kapitels (0: nie begonnen); so steht die zuletzt gespielte Geschichte in der Ortsanzeige. */
export function zuletztGespielt(chapter: StoryChapter, state: StoryFacts): number {
  return Math.max(0, ...Object.entries(state.facts).flatMap(([key, at]) => (key.startsWith(`${chapter.id}:`) ? [at] : [])));
}
