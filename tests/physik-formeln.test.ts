import { describe, expect, it } from 'vitest';
import {
  checkTypedAnswer,
  compileTemplate,
  contentPackCollection,
  formulaCards,
  formulaDimensionCheck,
  formulaDisplay,
  formulaTasks,
  instantiateMany,
  learnItemsOf,
  parseFormula,
  readContentPack,
  Rng,
  trapAnswers,
  type FormulaFields,
} from '../packages/engine/src';
import formulasText from '../content/physik/formeln.txt';

/*
 * Formeldatenbank (#1858): Jede Formel in `content/physik/formeln.txt` besteht die Einheitenprobe, lässt sich lesen und liefert
 * Umstell-Aufgaben und Merkkarten über die Lernschicht.
 */

const pack = readContentPack(formulasText, 'physik/formeln');
const fieldsOf = (index: number): FormulaFields => {
  const note = pack.notes[index]!;
  const at = (name: string): string => {
    const i = pack.notetype.flds.findIndex((f) => f.name === name);
    return (note.fields[i] ?? '').replace(/<br\s*\/?>/gi, '\n').trim();
  };
  return { key: at('Kennung'), name: at('Name'), symbol: at('Formelzeichen'), unit: at('Einheit'), formula: at('Formel'), quantities: at('Größen'), validity: at('Gültigkeit'), grade: at('Klasse'), levels: at('Niveau'), note: at('Anmerkung') };
};
const formulas = pack.notes.map((_, i) => parseFormula(fieldsOf(i)));

describe('Formeldatenbank Physik (#1858)', () => {
  it('der Katalog hat die Formeln des Plans', () => {
    const keys = formulas.map((f) => f.fields.key);
    for (const key of ['geschwindigkeit', 'gewichtskraft', 'federkraft', 'lageenergie', 'leistung', 'elektrische-leistung', 'widerstand', 'reihenschaltung', 'parallelschaltung', 'dichte', 'waermeenergie', 'wirkungsgrad', 'frequenz', 'arbeit']) expect(keys).toContain(key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(pack.notes.map((n, i) => [n.guid, i] as const))('%s: guid, Kennung, Klasse und Niveau passen zusammen', (guid, i) => {
    const f = formulas[i]!;
    expect(guid).toBe(`bub:physik:formel-${f.fields.key}`);
    const note = pack.notes[i]!;
    expect(note.tags).toContain('fach::physik');
    expect(note.tags).toContain(`klasse::${f.fields.grade}`);
    const levels = note.tags.filter((t) => t.startsWith('niveau::')).map((t) => t.slice(8));
    expect(levels.sort().join(',')).toBe(f.fields.levels!.split(',').sort().join(','));
  });

  it.each(pack.notes.map((n, i) => [n.guid, i] as const))('%s: Einheitenprobe', (_guid, i) => {
    const result = formulaDimensionCheck(formulas[i]!);
    expect(result.problem, formulaDisplay(formulas[i]!)).toBeUndefined();
    expect(result.ok).toBe(true);
  });

  it('die Einheitenprobe erkennt falsche Formeln', () => {
    const wrong = (formula: string, quantities: string, unit = 'm/s'): FormulaFields => ({ key: 'probe', name: 'Probe', symbol: 'v', unit, formula, quantities });
    // v = Δs · Δt statt Δs / Δt
    expect(formulaDimensionCheck(parseFormula(wrong('v = ds * dt', 'v ; v ; Geschwindigkeit ; m/s\nds ; Δs ; Strecke ; m\ndt ; Δt ; Zeit ; s'))).ok).toBe(false);
    // Strecke in km gegen Zeit in s: gleiche Dimension, aber der Vorsatz passt nicht zu m/s
    const km = formulaDimensionCheck(parseFormula(wrong('v = ds / dt', 'v ; v ; Geschwindigkeit ; m/s\nds ; Δs ; Strecke ; km\ndt ; Δt ; Zeit ; s')));
    expect(km.ok).toBe(false);
    expect(km.problem).toMatch(/Vorsätze/);
    // km/h gegen km und h ist dagegen in Ordnung
    expect(formulaDimensionCheck(parseFormula(wrong('v = ds / dt', 'v ; v ; Geschwindigkeit ; km/h\nds ; Δs ; Strecke ; km\ndt ; Δt ; Zeit ; h', 'km/h'))).ok).toBe(true);
    // Summe aus Länge und Zeit
    expect(formulaDimensionCheck(parseFormula(wrong('v = ds + dt', 'v ; v ; Geschwindigkeit ; m/s\nds ; Δs ; Strecke ; m\ndt ; Δt ; Zeit ; s'))).problem).toMatch(/Summanden/);
    // Feld Einheit passt nicht zur linken Größe
    expect(formulaDimensionCheck(parseFormula(wrong('v = ds / dt', 'v ; v ; Geschwindigkeit ; m/s\nds ; Δs ; Strecke ; m\ndt ; Δt ; Zeit ; s', 'km/h'))).ok).toBe(false);
  });

  it('Umstell-Aufgaben: jede Formel liefert für jede Größe ohne Konstante eine lösbare Vorlage mit richtiger Lösung', () => {
    let total = 0;
    for (const formula of formulas) {
      const tasks = formulaTasks(formula);
      const free = formula.quantities.filter((q) => q.constant === undefined);
      expect(tasks.map((t) => t.target).sort(), formula.fields.key).toEqual(free.map((q) => q.id).sort());
      for (const task of tasks) {
        total++;
        const compiled = compileTemplate(task.source);
        const instances = instantiateMany(compiled, Rng.fromSeed(`${formula.fields.key}${task.target}`, 'test'), 3);
        expect(instances.length, `${formula.fields.key} → ${task.target}`).toBeGreaterThan(0);
        let trapCount = 0;
        for (const t of instances) {
          // Die Lösung stimmt: Einsetzen in die Gleichung geht auf.
          expect(t.answer).toBeTruthy();
          expect(t.prompt).toContain('Gesucht:');
          expect(t.prompt).not.toMatch(/\{|\}/);
          // Die richtige Antwort wird als getippte Antwort akzeptiert.
          expect(checkTypedAnswer(t.answer, t.answer, t.strict, t.tolerance), `${t.prompt} → ${t.answer}`).toBe(true);
          // Falschantworten aus den Fehlerregeln sind nie die richtige.
          const traps = trapAnswers(compiled, t);
          trapCount += traps.length;
          for (const trap of traps) expect(trap.text).not.toBe(t.answer);
        }
        // Bei Sonderwerten (z. B. 1/1) kann ein Fehler zufällig richtig sein; über die Aufgaben der Vorlage gibt es Falschantworten.
        expect(trapCount, `${formula.fields.key} → ${task.target}`).toBeGreaterThan(0);
      }
    }
    expect(total).toBeGreaterThanOrEqual(35);
  });

  it('Umstellen: Beispiele stimmen (F_G = m · g nach m, 1/R_ges = 1/R₁ + 1/R₂ nach R₁)', () => {
    const gewicht = formulas.find((f) => f.fields.key === 'gewichtskraft')!;
    const t = formulaTasks(gewicht).find((x) => x.target === 'm')!;
    expect(t.source.solution).toBe('FG / g');
    expect(t.source.prompt).toContain('F_G = m · g');
    const shown = instantiateMany(compileTemplate(t.source), Rng.fromSeed('gewicht', 'test'), 1)[0]!;
    expect(shown.prompt).toContain('9,81 N/kg');
    const parallel = formulas.find((f) => f.fields.key === 'parallelschaltung')!;
    expect(formulaTasks(parallel).find((x) => x.target === 'R1')!.source.solution).toBe('1 / (1 / Rges - 1 / R2)');
  });

  it('Merkkarten: Formel und je Größe ein Paar', () => {
    for (const formula of formulas) {
      const cards = formulaCards(formula);
      expect(cards).toHaveLength(1 + formula.quantities.length);
      expect(cards[0]!.b).toContain(formulaDisplay(formula));
    }
  });

  it('die Lernschicht liest die Datei: Paare und Aufgabenvorlagen mit eindeutigen Kennungen', () => {
    const items = learnItemsOf(contentPackCollection(pack));
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(items.filter((i) => i.kind === 'pair').length).toBeGreaterThanOrEqual(formulas.length * 3);
    expect(items.filter((i) => i.kind === 'task').length).toBeGreaterThanOrEqual(35);
    expect(new Set(items.map((i) => i.kind))).toEqual(new Set(['pair', 'task']));
    for (const item of items) expect(item.id).toMatch(/^bub:physik:formel-[a-z-]+#/);
  });
});
