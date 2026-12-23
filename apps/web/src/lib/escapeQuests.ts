import { checkTypedAnswer, compileTemplate, fieldText, instantiate, learnPackFromText, Rng, type TaskTemplateSource } from '@brett-und-blatt/engine';
import { CHAIN_ID_PATTERN, type LockChain, type LockDef, type LockTask } from '@brett-und-blatt/quests';
import einmaleinsText from '../../../../content/mathe/gs3/01-einmaleins-sichern-division-rest/vorlagen.txt';
import additionText from '../../../../content/mathe/gs3/05-schriftliche-addition/vorlagen.txt';

/*
 * Eingebaute Rätselketten (#1770). „Die verschlossene Backstube“ (`backstube`) hat drei Schlösser: zwei Zahlenschlösser mit Aufgaben aus den
 * Mathe-Paketen der Klasse 3 (Vorlagen aus `content/mathe/gs3`, die Zahlen kommen aus festen Seeds, die Ziffer des Codes ist die letzte Ziffer
 * der Lösung) und ein Wortschloss mit kleinen Rätseln. Die Kette ist neutral gehalten und hängt nicht von der eingestellten Klasse ab.
 */

export const BACKSTUBE_ID = 'backstube';

function templatesOf(text: string, where: string): Map<string, TaskTemplateSource> {
  const out = new Map<string, TaskTemplateSource>();
  for (const row of learnPackFromText(text, where).rows) {
    const [prompt, variables, solution, format, conditions] = row.fields.map(fieldText);
    out.set(row.guid, { prompt: prompt ?? '', variables: variables ?? '', solution: solution ?? '', ...(format ? { format } : {}), ...(conditions ? { conditions } : {}) });
  }
  return out;
}

/** Eine Aufgabe aus einer Paket-Vorlage: Text, Lösung und als Teil die letzte Ziffer der Lösung. `null`, wenn die Vorlage fehlt. */
export function templateTask(templates: ReadonlyMap<string, TaskTemplateSource>, guid: string, seed: string): LockTask | null {
  const source = templates.get(guid);
  if (!source) return null;
  const task = instantiate(compileTemplate(source), Rng.fromSeed(seed, 'raetsel'));
  const digits = task?.answer.replace(/\D/g, '');
  if (!task || !digits) return null;
  return { prompt: task.prompt, answer: task.answer, part: digits.slice(-1) };
}

const ONE = 'bub:mathe:gs3-01:';
const ADD = 'bub:mathe:gs3-05:';

/** Aufgaben je Schloss; die Vorlagen-Kennungen stehen in den Paketen (`tests/escape-quests.test.ts` prüft, dass es sie gibt). */
const NUMBER_LOCKS: readonly { title: string; text: string; guids: readonly string[]; pack: 'einmaleins' | 'addition' }[] = [
  { title: 'Die Hintertür', text: 'Ein Zahlenschloss mit drei Rädchen. Jede gelöste Aufgabe verrät dir eine Ziffer.', pack: 'einmaleins', guids: [`${ONE}v-einmaleins-gemischt`, `${ONE}v-umkehr-division`, `${ONE}v-platzhalter-mal`] },
  { title: 'Die Vorratskammer', text: 'Vier Rädchen, vier Aufgaben: Rechne untereinander und merk dir die Ziffern.', pack: 'addition', guids: [`${ADD}v-ohne-uebertrag`, `${ADD}v-uebertrag-einer`, `${ADD}v-stellengerecht-zweier`, `${ADD}v-uebertrag-zehner`] },
];

/** Das Wortschloss: kleine Rätsel, jede Lösung verrät einen Buchstaben von BROT. */
const WORD_TASKS: readonly LockTask[] = [
  { prompt: 'Wie viele Silben hat das Wort „Mutschelland“?', answer: '3', part: 'B' },
  { prompt: 'Wie heißt die Mehrzahl von „das Brot“?', answer: 'Brote|die Brote', part: 'R' },
  { prompt: 'Welches Tier legt Eier und macht „gack, gack“?', answer: 'Huhn|Henne|Das Huhn|Die Henne', part: 'O' },
  { prompt: 'Rechne: 6 · 7 − 2', answer: '40', part: 'T' },
];

/**
 * Baut eine eingebaute Kette. `null` bei unbekannter Kennung oder wenn eine Vorlage fehlt (dann bleibt die Quest offen, aber leer,
 * statt die Seite zu zerbrechen).
 */
export function builtinChain(id: string): LockChain | null {
  if (id !== BACKSTUBE_ID) return null;
  const packs = { einmaleins: templatesOf(einmaleinsText, 'Einmaleins'), addition: templatesOf(additionText, 'Addition') };
  const locks: LockDef[] = [];
  for (const [i, spec] of NUMBER_LOCKS.entries()) {
    const tasks = spec.guids.map((guid, j) => templateTask(packs[spec.pack], guid, `${BACKSTUBE_ID}:${i + 1}:${j + 1}`));
    if (tasks.some((t) => t === null)) return null;
    locks.push({ kind: 'zahl', title: spec.title, text: spec.text, tasks: tasks as LockTask[] });
  }
  locks.push({ kind: 'wort', title: 'Der Ofen', text: 'Ein Wortschloss: Vier Rätsel, vier Buchstaben. Das Lösungswort duftet nach Bäckerei.', tasks: [...WORD_TASKS] });
  return { id: BACKSTUBE_ID, title: 'Die verschlossene Backstube', text: 'Bäckerin Gans hat sich eingeschlossen. Öffne drei Schlösser nacheinander.', author: { by: 'game', label: 'Bäckerin Gans' }, locks };
}

export const BUILTIN_CHAIN_IDS: readonly string[] = [BACKSTUBE_ID];

/** Schloss 2 „Die Vorratskammer“: Hier wird auf Karopapier gerechnet. */
const WRITTEN_LOCK = 1;

/**
 * Das Antwort-Werkzeug einer Aufgabe (wie in den Lernspielen): In der Vorratskammer der Backstube „Schriftlich rechnen“ mit den Zahlen
 * aus dem Aufgabentext, sonst `undefined` (einfaches Feld). Selbst gebaute und geteilte Ketten bekommen nie ein Werkzeug.
 */
export function riddleTool(chain: LockChain, lockIndex: number, taskIndex: number): string | undefined {
  if (chain.author.by !== 'game' || chain.id !== BACKSTUBE_ID || lockIndex !== WRITTEN_LOCK) return undefined;
  const sum = /(\d+) \+ (\d+)/.exec(chain.locks[lockIndex]?.tasks[taskIndex]?.prompt ?? '');
  return sum ? `schriftlich(plus; ${sum[1]}; ${sum[2]})` : undefined;
}

/** Eine getippte Antwort prüfen: Zahlen, Brüche und Text wie überall im Lernen (`checkTypedAnswer`). */
export const matchesAnswer = (input: string, answer: string): boolean => checkTypedAnswer(input, answer);

export const isChainId = (id: string): boolean => CHAIN_ID_PATTERN.test(id);
