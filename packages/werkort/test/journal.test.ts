import { describe, expect, it } from 'vitest';
import { changedPlots, JOURNAL_DAYS, planRevert, plotOf, pruned, summary, Journal, type Change, type JournalEntry, type JournalRow, type Value } from '../src/journal';

/** Eine kleine Stadt: Schlüssel und Werte, jede Tat landet im Protokoll. */
function town() {
  const state = new Map<string, Value>();
  const book = new Journal();
  const rows = new Map<number, JournalRow>();
  /** Wie der Server: Zeilen ersetzen, leere löschen. */
  const stored = (): JournalRow[] => [...rows.values()].filter((r) => r.changes.length > 0).sort((a, b) => a.id - b.id);
  const now = (key: string): Value => state.get(key) ?? null;
  return {
    now,
    get journal() { return stored(); },
    set(who: string, ms: number, values: Record<string, Value>, plot = '0,0') {
      const changes = Object.entries(values).map(([key, value]): Change => [key, now(key), value]);
      for (const [key, , value] of changes) state.set(key, value);
      book.note(who, ms, plot, changes);
      for (const row of book.take(ms)) rows.set(row.id, row);
    },
    revert(who: string | undefined, from = 0, to = Infinity, plots?: string[]) {
      const plan = planRevert(stored(), now, { ...(who === undefined ? {} : { who }), from, to, ...(plots ? { plots } : {}) });
      this.set('leitung', to === Infinity ? 1e12 : to + 1, Object.fromEntries(plan.changes.map(([key, , value]) => [key, value])), 'leitung');
      return plan;
    },
  };
}
const HOUR = 3_600_000;

describe('Protokoll der gemeinsamen Stadt', () => {
  it('stellt Zerstörtes wieder her und lässt stehen, was andere danach gebaut haben', () => {
    const t = town();
    t.set('anna', HOUR, { a: 'Mühle', b: 'Lager' });
    t.set('cem', 2 * HOUR, { a: null, b: null, c: 'Loch' });
    t.set('ben', 3 * HOUR, { b: 'Ofen' });
    const plan = t.revert('cem');
    expect([t.now('a'), t.now('b'), t.now('c'), plan.kept]).toEqual(['Mühle', 'Ofen', null, 1]);
  });

  it('nimmt mehrere Taten an derselben Stelle ganz zurück', () => {
    const t = town();
    t.set('anna', HOUR, { a: '10' });
    for (let k = 9; k > 0; k--) t.set('cem', (12 - k) * HOUR, { a: String(k) });
    t.revert('cem');
    expect(t.now('a')).toBe('10');
  });

  it('beschränkt sich auf Zeitraum und Gebiet', () => {
    const t = town();
    t.set('cem', HOUR, { a: 'gut' });
    t.set('cem', 5 * HOUR, { b: 'schlecht' }, '1,0');
    t.set('cem', 5 * HOUR + 1, { c: 'schlecht' }, '2,0');
    t.revert('cem', 4 * HOUR, 6 * HOUR, ['1,0']);
    expect([t.now('a'), t.now('b'), t.now('c')]).toEqual(['gut', null, 'schlecht']);
  });

  it('lässt sich selbst zurücknehmen', () => {
    const t = town();
    t.set('cem', HOUR, { a: 'Turm' });
    t.revert('cem');
    expect(t.now('a')).toBeNull();
    t.revert('leitung');
    expect(t.now('a')).toBe('Turm');
  });

  it('fasst Spatenstiche zusammen, aber nicht über andere hinweg', () => {
    const t = town();
    for (let k = 1; k <= 20; k++) t.set('anna', k * 250, { a: String(100 - k) });
    expect(t.journal).toHaveLength(1);
    expect(t.journal[0]!.changes).toEqual([['a', null, '80']]);
    t.set('ben', 6000, { a: '70' });
    t.set('anna', 6250, { a: '60' });
    expect(t.journal).toHaveLength(3);
    t.revert('anna');
    expect(t.now('a')).toBe('70');
  });

  it('schreibt auch bei einer ganzen Klasse nur eine Zeile je Kind, Feld und Minute', () => {
    const t = town();
    for (let k = 0; k < 30 * 4 * 60; k++) t.set(`kind${k % 30}`, HOUR + Math.floor(k / 30) * 250, { [`s${k % 30}`]: String(k) });
    expect(t.journal).toHaveLength(30);
  });

  it('vergisst nach Ablauf und zählt je Person', () => {
    const t = town();
    t.set('anna', HOUR, { a: '1' });
    t.set('ben', 2 * HOUR, { a: '2', b: '1' });
    expect(summary(t.journal, { from: 0, to: Infinity })).toEqual([{ who: 'ben', places: 2, last: 2 * HOUR, plot: '0,0' }, { who: 'anna', places: 1, last: HOUR, plot: '0,0' }]);
    expect(pruned(t.journal, JOURNAL_DAYS * 24 * HOUR + 1.5 * HOUR).map((e) => e.who)).toEqual(['ben']);
    expect([plotOf(-1, 0), plotOf(3199, 3200)]).toEqual(['-1,0', '0,1']);
  });

  it('zählt je Feld und nimmt auf Wunsch nur ein Gebiet zurück', () => {
    const journal: JournalEntry[] = [
      { who: 'anna', from: 1, to: 2, plot: '0,0', changes: [['a', null, '1'], ['b', null, '1']] },
      { who: 'ben', from: 3, to: 4, plot: '0,0', changes: [['a', '1', '2']] },
      { who: 'anna', from: 5, to: 6, plot: '9,9', changes: [['c', null, '1']] },
    ];
    const time = { from: 0, to: Infinity };
    expect(changedPlots(journal, time)).toEqual([{ plot: '0,0', places: 2 }, { plot: '9,9', places: 1 }]);
    expect(changedPlots(journal, { from: 5, to: 9 })).toEqual([{ plot: '9,9', places: 1 }]);
    const far = { ...time, plots: (plot: string) => plot !== '0,0' };
    expect(summary(journal, far).map((p) => [p.who, p.places])).toEqual([['anna', 1]]);
    const now = (key: string) => ({ a: '2', b: '1', c: '1' })[key] ?? null;
    expect(planRevert(journal, now, { ...far, who: 'anna' })).toEqual({ changes: [['c', '1', null]], kept: 0 });
  });

  it('im Zufall: Wessen Taten nicht gemeint sind, dessen letzter Stand bleibt; war es nur eine Person, ist alles wie vorher', () => {
    let seed = 7;
    const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 300; round++) {
      const t = town();
      const last = new Map<string, string>();
      const only = new Set<string>();
      for (let k = 0; k < 40; k++) {
        const [who, key] = [['anna', 'ben', 'cem'][roll(3)]!, `k${roll(8)}`];
        const value = roll(4) === 0 ? null : String(roll(5));
        if (t.now(key) === value) continue;
        t.set(who, k * 20_000, { [key]: value });
        if (who !== 'cem') only.add(key);
        last.set(key, who);
      }
      const before = new Map([...last.keys()].map((key) => [key, t.now(key)]));
      t.revert('cem');
      for (const [key, who] of last) {
        if (!only.has(key)) expect(t.now(key)).toBeNull();
        else if (who !== 'cem' && t.now(key) !== before.get(key)) {
          // Nur möglich, wenn der andere zufällig genau Cems Wert wiederhergestellt hat.
          expect(t.journal.some((e) => e.who === 'cem' && e.changes.some(([k, , after]) => k === key && after === before.get(key)))).toBe(true);
        }
      }
    }
  });
});
