import { emptyQuestState } from '@brett-und-blatt/quests';
import { describe, expect, it } from 'vitest';
import { questChipFor } from '../src/lib/questChip';
import { BUILTIN_QUESTS } from '../src/lib/questCatalog';
import { ownEntry } from '../src/lib/questSources';
import { questChipSpeech } from '@brett-und-blatt/hud/light';

const NOW = Date.UTC(2026, 11, 19);
const entries = (counters: Record<string, Record<string, number>> = {}, done: Record<string, number> = {}) => {
  const state = { ...emptyQuestState(), progress: Object.fromEntries(Object.entries(counters).map(([q, goals]) => [q, Object.fromEntries(Object.entries(goals).map(([g, n]) => [g, { n }]))])), done };
  return BUILTIN_QUESTS.map((def) => ownEntry(def, state, NOW));
};

describe('Questanzeige der Welten (G5 #1970)', () => {
  it('wählt eine offene Quest dieser Welt und zählt die weiteren', () => {
    const chip = questChipFor('kloetzchenland', entries())!;
    expect(chip.id).toMatch(/^welt:kloetzchenland:/);
    expect(chip.goals[0]!.n).toBe(0);
    expect(chip.more).toBeGreaterThan(0);
  });

  it('bevorzugt, was das Kind schon begonnen hat', () => {
    const chip = questChipFor('kloetzchenland', entries({ 'welt:kloetzchenland:bauen': { bauen: 4 } }))!;
    expect(chip.id).toBe('welt:kloetzchenland:bauen');
    expect(chip.goals[0]).toMatchObject({ n: 4, target: 10 });
  });

  it('überspringt geschaffte Quests und liefert null, wenn die Welt keine offene hat', () => {
    const done = Object.fromEntries(BUILTIN_QUESTS.filter((d) => d.id.startsWith('welt:gipfelhuepfer:')).map((d) => [d.id, NOW]));
    expect(questChipFor('gipfelhuepfer', entries({}, done))).toBeNull();
    expect(questChipFor('gibt-es-nicht', entries())).toBeNull();
  });

  it('das Dorf hat eine Quest (Tischspiel öffnen), Texte ohne Druck', () => {
    const chip = questChipFor('dorf', entries())!;
    expect(chip.id).toBe('welt:dorf:tisch');
    expect(questChipSpeech(chip)).not.toMatch(/nur noch|verlierst|verpasst|beeil|countdown/i);
  });

  it('Mutschelland 3D zeigt das erste Haus vor dem Dorf-Ausbau, wenn nichts begonnen ist', () => {
    const chip = questChipFor('brezelbach-3d', entries())!;
    expect(chip.id.startsWith('welt:brezelbach-3d:')).toBe(true);
  });
});
