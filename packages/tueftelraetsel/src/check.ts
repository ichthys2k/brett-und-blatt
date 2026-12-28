/**
 * Automatische Prüfung eines Rätsels. Jede Meldung nennt, was an den Daten nicht stimmt; eine leere Liste heißt: baubar,
 * am Anfang ungelöst, jede Musterlösung löst es, nur mit dem, was es im Kapitel schon gibt, und alles lässt sich zurücknehmen.
 */
import {
  BUILDING, BUILDING_CHAPTER, BUILDINGS, RECIPES, siteImage, WARE_CHAPTER, WARES, type BuildingKey, type Site,
} from '@brett-und-blatt/fabrik';
import { act, goalWindow, runRiddle, startRiddle, undo, type Session } from './play';
import type { Action, Riddle } from './types';

/** Teile ohne Eintrag im Techbaum: Grundausstattung und die Antriebe, die von Anfang an gehen. */
const ALWAYS: Partial<Record<BuildingKey, number>> = {
  splitter: 1, merger: 1, sorter: 1, store: 1, yard: 1, target: 1, shaft: 1, treadwheel: 1, windmill: 4,
};

const chapterOf = (part: BuildingKey): number => BUILDING_CHAPTER[part] ?? ALWAYS[part] ?? Infinity;

const sentences = (riddle: Riddle): [string, string][] =>
  [['title', riddle.title], ['place', riddle.place], ['task', riddle.task], ['hint 1', riddle.hints[0]], ['hint 2', riddle.hints[1]], ['done', riddle.done]];

function shape(riddle: Riddle): string[] {
  const found: string[] = [];
  const width = riddle.map[0]?.length ?? 0;
  if (width < 4 || width > 32 || riddle.map.length < 4 || riddle.map.length > 32) found.push('map: 4 bis 32 Felder je Seite');
  if (riddle.map.some((row) => row.length !== width || /[^.#~]/.test(row))) found.push('map: ungleich lange Reihen oder unbekanntes Zeichen');
  if (riddle.levels && (riddle.levels.length !== riddle.map.length || riddle.levels.some((row) => row.length !== width || /[^0-9a-z]/.test(row)))) {
    found.push('levels: passt nicht zur map');
  }
  if (!Number.isInteger(riddle.chapter) || riddle.chapter < 1 || riddle.chapter > 8) found.push('chapter: 1 bis 8');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(riddle.id)) found.push('id: Kleinbuchstaben mit Bindestrich');
  for (const [name, text] of sentences(riddle)) if (!text.trim()) found.push(`${name}: fehlt`);
  if (riddle.goals.length === 0) found.push('goals: leer');
  for (const goal of riddle.goals) {
    if (riddle.fixed[goal.target]?.part !== 'target') found.push(`goals: fixed[${goal.target}] ist kein Ziel`);
    else if (riddle.fixed[goal.target]!.filter !== goal.ware) found.push(`goals: Ziel ${goal.target} braucht filter '${goal.ware}'`);
    if (!(goal.amount > 0) || (goal.every ?? 1) !== goalWindow(riddle.goals)) found.push('goals: Menge > 0, alle Ziele mit demselben Fenster');
  }
  return found;
}

/** Alles, was auf dem Platz steht oder gerechnet wird, gibt es spätestens im Kapitel des Rätsels. */
function tooEarly(riddle: Riddle, site: Site): string[] {
  const found: string[] = [];
  for (const b of site.buildings.values()) {
    const key = b.type.key as BuildingKey;
    if (chapterOf(key) > riddle.chapter) found.push(`${b.type.name} gibt es erst ab Kapitel ${chapterOf(key)}`);
    for (const [ware] of [...(b.recipe?.inputs ?? []), ...(b.recipe?.outputs ?? [])]) {
      const key = WARES[ware]!.key;
      if (WARE_CHAPTER[key] > riddle.chapter) found.push(`${WARES[ware]!.name} gibt es erst ab Kapitel ${WARE_CHAPTER[key]}`);
    }
  }
  for (const part of Object.keys(riddle.parts) as BuildingKey[]) {
    if (BUILDING[part] === undefined || !BUILDINGS[BUILDING[part]]) found.push(`parts: ${part} gibt es nicht`);
    else if (chapterOf(part) > riddle.chapter) found.push(`parts: ${part} gibt es erst ab Kapitel ${chapterOf(part)}`);
  }
  return found;
}

/** Der Bau ohne Zähler und Gebäudenummern-Stand, zum Vergleichen. */
function built(session: Session): string {
  const image = siteImage(session.site);
  return JSON.stringify([image.belts, image.buildings.map((row) => row.slice(0, 5)), [...(session.site.heights ?? [])]]);
}

function solve(riddle: Riddle, solution: readonly Action[], i: number): string[] {
  const session = startRiddle(riddle);
  const before = built(session);
  for (const [step, action] of solution.entries()) {
    const problem = act(session, action);
    if (problem) return [`Lösung ${i + 1}, Schritt ${step + 1} (${action.do}): ${problem}`];
  }
  const found = tooEarly(riddle, session.site).map((text) => `Lösung ${i + 1}: ${text}`);
  const run = runRiddle(session);
  if (!run.solved) found.push(`Lösung ${i + 1}: Ziel nicht erreicht, je Fenster ${JSON.stringify(run.windows)}`);
  while (undo(session));
  if (built(session) !== before) found.push(`Lösung ${i + 1}: Zurücknehmen stellt die Ausgangslage nicht wieder her`);
  return found;
}

export function checkRiddle(riddle: Riddle): string[] {
  const found = shape(riddle);
  if (found.length > 0) return found;
  try {
    const start = startRiddle(riddle);
    found.push(...tooEarly(riddle, start.site));
    if (runRiddle(start).solved) found.push('Ausgangslage: schon gelöst');
    if (riddle.solutions.length < 2) found.push('solutions: mindestens zwei');
    if (new Set(riddle.solutions.map((s) => JSON.stringify(s))).size !== riddle.solutions.length) found.push('solutions: doppelt');
    riddle.solutions.forEach((solution, i) => found.push(...solve(riddle, solution, i)));
  } catch (error) {
    found.push(error instanceof Error ? error.message : String(error));
  }
  return [...new Set(found)];
}
