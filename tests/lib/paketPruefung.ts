import { compileTemplate, fieldText, figureFromFileName, instantiate, parseFigure, Rng, trapAnswers, type LearnPackData } from '../../packages/engine/src';

/*
 * Gemeinsame maschinelle Prüfungen für Lernpakete (Mathe-Selbstprüfung #1188, Fachpakete #2007).
 */

const DRAWS = 200;
const MIN_RATE = 0.75;

/** Index des Felds „Bild“ je Notiztyp (Felder ohne guid und Stapel). */
const IMAGE_FIELD: Record<string, number> = {
  'Brett & Blatt: Quizfrage': 7,
  'Brett & Blatt: Begriff': 4,
  'Brett & Blatt: Merkkasten': 3,
};

const sourceOf = (fields: readonly string[]) => {
  const [prompt, variables, solution, format, conditions, errors] = fields.map(fieldText);
  return { prompt: prompt!, variables: variables!, solution: solution!, format: format!, conditions: conditions!, errors: errors!, figure: fieldText(fields[11] ?? '') };
};

/** Probleme der Fehlerregeln einer Vorlage. */
export function trapProblems(fields: readonly string[], guid: string): string[] {
  const template = compileTemplate(sourceOf(fields));
  if (!template.errors.length) return [`${guid}: keine Fehlerregeln`];
  const hits = new Map(template.errors.map((r) => [r.id, 0]));
  const rng = Rng.fromSeed(guid, 'selbstpruefung');
  let drawn = 0;
  for (let i = 0; i < DRAWS; i++) {
    const task = instantiate(template, rng);
    if (!task) continue;
    drawn++;
    for (const trap of trapAnswers(template, task)) hits.set(trap.rule, (hits.get(trap.rule) ?? 0) + 1);
  }
  if (!drawn) return [`${guid}: liefert keine Aufgaben`];
  return [...hits]
    .filter(([, n]) => n / drawn < MIN_RATE)
    .map(([id, n]) => `${guid}: Fehlerregel „${id}“ liefert nur in ${Math.round((100 * n) / drawn)} % der Aufgaben eine eigene Falschantwort`);
}

/** Probleme fester Notizen (Bild-Spalte, Quiz-Antworten); `exactCase`: „essen“ und „Essen“ sind verschiedene Antworten (Rechtschreibung). */
export function rowProblems(data: LearnPackData, exactCase = false): string[] {
  const out: string[] = [];
  const img = IMAGE_FIELD[data.notetype];
  for (const row of data.rows) {
    if (img !== undefined) {
      const field = (row.fields[img] ?? '').trim();
      if (field) {
        const m = /^<img src="(figur-[^"]+\.svg)">$/.exec(field);
        const code = m ? figureFromFileName(m[1]!) : null;
        if (!code || !parseFigure(code)) out.push(`${row.guid}: Feld „Bild“ ist kein Katalogbild: ${field.slice(0, 60)}`);
      }
    }
    if (data.notetype === 'Brett & Blatt: Quizfrage') {
      const norm = (s: string) => {
        const t = fieldText(s).replace(/\s+/g, ' ').trim();
        return exactCase ? t : t.toLowerCase();
      };
      const right = norm(row.fields[1] ?? '');
      const wrong = [2, 3, 4].map((i) => norm(row.fields[i] ?? '')).filter(Boolean);
      if (!right) out.push(`${row.guid}: keine richtige Antwort`);
      if (wrong.length < 3) out.push(`${row.guid}: weniger als drei Falschantworten`);
      if (wrong.includes(right)) out.push(`${row.guid}: Falschantwort gleich der richtigen`);
      if (new Set(wrong).size !== wrong.length) out.push(`${row.guid}: Falschantworten doppelt`);
    }
  }
  return out;
}
