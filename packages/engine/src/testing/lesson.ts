/** Prüfungen für die Lektionen eines Spiels (#2384): jede Stellung und jeder Lösungszug nach den Regeln des Spiels. */
import { canonicalJson } from '../canonical';
import { lessonAccepts, playLesson, type LessonSet } from '../lesson';
import { isLegalMove } from '../module-helpers';
import type { GameModule } from '../types';

export interface LessonCheck {
  name: string;
  run: () => void;
}

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message);
}

export function lessonContractChecks(module: GameModule<any, any, any>, sets: readonly LessonSet[]): LessonCheck[] {
  return sets.flatMap((set) => {
    const ids = set.lessons.map((lesson) => lesson.id);
    return [
      { name: `${set.id}: Kennungen sind eindeutig`, run: () => check(new Set(ids).size === ids.length && ids.length > 0, 'doppelte oder keine Lektion') },
      ...set.lessons.map((lesson) => ({
        name: `${set.id}/${lesson.id}: Stellung und Zug stimmen`,
        run: () => {
          const seat = lesson.seat ?? 0;
          const state = lesson.position();
          check(seat < set.seats, 'Platz außerhalb des Tischs');
          check(canonicalJson(JSON.parse(JSON.stringify(state))) === canonicalJson(state), 'Stellung ist kein reines JSON');
          check(canonicalJson(lesson.position()) === canonicalJson(state), 'Stellung ist nicht immer dieselbe');
          module.playerView(state, seat);
          if (lesson.solution === undefined) return check(!lesson.accepts, 'Erklärschritt mit Zügen');
          check(module.currentPlayers(state).includes(seat), 'der Lernende ist nicht am Zug');
          check(isLegalMove(module, state, seat, lesson.solution), 'Lösungszug ist nicht erlaubt');
          check(lessonAccepts(lesson, lesson.solution, state), 'Lösungszug wird nicht angenommen');
          check(playLesson(module, lesson, state, lesson.solution) !== null, 'Lösungszug lässt sich nicht spielen');
          const legal = module.legalMoves(state, seat);
          for (const move of legal) if (lessonAccepts(lesson, move, state)) check(playLesson(module, lesson, state, move) !== null, 'angenommener Zug scheitert');
          check(legal.some((move) => !lessonAccepts(lesson, move, state)), 'jeder Zug gilt als richtig');
        },
      })),
    ];
  });
}
