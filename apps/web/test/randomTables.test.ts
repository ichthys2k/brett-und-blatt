import { describe, expect, it } from 'vitest';
import {
  entryChance,
  exportTableAsAnkiText,
  importTableFromAnkiText,
  parseTable,
  rollTable,
  TABLE_PRESETS,
  wheelIndexAt,
  wheelRotation,
} from '../src/lib/randomTables';

describe('Zufallstabellen (#814)', () => {
  it('liest Würfelbereiche', () => {
    const r = parseTable('1-3: Goblins\n4–5: Wolf\n6: Händler');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.table.die).toBe(6);
    expect(r.table.ranged).toBe(true);
    expect(r.table.entries.map((e) => [e.from, e.to, e.text])).toEqual([
      [1, 3, 'Goblins'],
      [4, 5, 'Wolf'],
      [6, 6, 'Händler'],
    ]);
    expect(entryChance(r.table, r.table.entries[0]!)).toBe(50);
  });

  it('liest Gewichte und schlichte Zeilen', () => {
    const r = parseTable('3x Nichts\n2× Wölfe\nEule\n# Kommentar');
    expect(r.ok && r.table.die).toBe(6);
    expect(r.ok && r.table.entries.map((e) => e.text)).toEqual(['Nichts', 'Wölfe', 'Eule']);
  });

  it('meldet Lücken, Überschneidungen und Gemischtes', () => {
    for (const [text, part] of [
      ['1-2: A\n4: B', 'Lücke'],
      ['1-3: A\n3-4: B', 'überschneiden'],
      ['1-2: A\nB', 'Würfelbereich'],
      ['', 'leer'],
      ['200x A', 'Gewichte'],
    ] as const) {
      const r = parseTable(text);
      expect(r.ok, text).toBe(false);
      if (!r.ok) expect(r.error).toContain(part);
    }
  });

  it('würfelt den passenden Eintrag', () => {
    const r = parseTable('1-3: Goblins\n4-5: Wolf\n6: Händler');
    if (!r.ok) throw new Error(r.error);
    expect(rollTable(r.table, () => 0).entry.text).toBe('Goblins');
    expect(rollTable(r.table, () => 0.6).entry.text).toBe('Wolf');
    expect(rollTable(r.table, () => 0.99)).toEqual({ roll: 6, entry: r.table.entries[2] });
  });

  it('alle Vorlagen sind gültig', () => {
    for (const t of TABLE_PRESETS) expect(parseTable(t.text).ok, t.id).toBe(true);
  });

  it('Rundlauf Export -> Import als Anki-Text ergibt dieselbe Tabelle', () => {
    for (const preset of TABLE_PRESETS) {
      const anki = exportTableAsAnkiText(preset);
      expect(anki).toContain('#separator:tab');
      expect(anki).toContain('#html:true');
      const imported = importTableFromAnkiText(anki);
      expect(imported.ok, preset.id).toBe(true);
      if (!imported.ok) continue;
      expect(imported.table.name).toBe(preset.name);
      const before = parseTable(preset.text);
      const after = parseTable(imported.table.text);
      expect(before.ok && after.ok).toBe(true);
      if (before.ok && after.ok) {
        expect(after.table).toEqual(before.table);
      }
    }
  });
});

describe('Glücksrad (#814)', () => {
  it('landet auf dem ausgelosten Feld und dreht immer vorwärts', () => {
    let rot = 0;
    for (const count of [2, 3, 7, 12]) {
      for (let index = 0; index < count; index++) {
        for (const jitter of [-0.5, 0, 0.4]) {
          const next = wheelRotation(rot, index, count, 5, jitter);
          expect(next - rot).toBeGreaterThanOrEqual(5 * 360 * 0.8);
          expect(wheelIndexAt(next, count)).toBe(index);
          rot = next;
        }
      }
    }
  });
});
