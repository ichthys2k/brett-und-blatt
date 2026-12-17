import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { emptyQuestState, questView, type QuestDef } from '../../../packages/quests/src';
import { QuestDoneList, QuestOpenList, QuestRow } from '../src/console/quests/QuestLists';
import { BUILTIN_QUESTS } from '../src/lib/questCatalog';
import { worldInfoById } from '../src/lib/worlds';
import { doneEntries, openEntries, parseQuestPage, questWorldHref, questWorldId, rewardsText } from '../src/console/quests/questBook';
import type { QuestEntry } from '../src/lib/questSources';

// Quest-Buch (#1652): Aufteilung, Belohnungstexte und die Listen mit Beispiel-Quests (ohne Browser gerendert).
const NOW = Date.UTC(2026, 11, 17, 10);
const NEVER = { kind: 'worldEvent', name: 'extern' } as const;
const def = (over: Partial<QuestDef> & { id: string }): QuestDef => ({ title: `Quest ${over.id}`, text: 'Ein Auftrag.', source: 'builtin', goals: [{ id: 'g', text: 'Spiele 3 Spiele', match: NEVER, target: 3 }], ...over });
const entry = (d: QuestDef, status: QuestEntry['view']['status'], n = 0, start?: QuestEntry['start']): QuestEntry => {
  const base = questView(d, emptyQuestState(), NOW);
  return { def: d, view: { status, goals: base.goals.map((g) => ({ ...g, n })) }, ...(start ? { start } : {}) };
};

const open = entry(def({ id: 'a', rewards: [{ kind: 'backzeit', minutes: 10 }] }), 'open', 1);
const bound = entry(def({ id: 'b', source: 'class', binding: { by: 'teacher', label: 'Von deiner Lehrkraft' } }), 'open', 0, async () => null);
const locked = entry(def({ id: 'c' }), 'locked');
const gone = entry(def({ id: 'd' }), 'expired-offer');
const doneOld = entry(def({ id: 'e', rewardChoice: true, rewards: [{ kind: 'stamp', name: 'Sammler' }, { kind: 'figurePart', part: 'hut:pirat' }] }), 'done', 3);
const doneNew = entry(def({ id: 'f' }), 'done', 3);
const noDate = entry(def({ id: 'g' }), 'done', 3);

describe('Quest-Buch', () => {
  it('Seite aus der Adresse, unbekannt ist Offen', () => {
    expect(parseQuestPage('done')).toBe('done');
    expect(parseQuestPage('stamps')).toBe('stamps');
    expect(parseQuestPage('quatsch')).toBe('open');
    expect(parseQuestPage(undefined)).toBe('open');
  });

  it('Offen enthält offene und gesperrte, nie vorbeigegangene Angebote oder Fertige', () => {
    expect(openEntries([open, bound, locked, gone, doneOld]).map((e) => e.def.id)).toEqual(['a', 'b', 'c']);
  });

  it('Geschafft: jüngste zuerst, ohne Datum zuletzt', () => {
    const order = doneEntries([noDate, doneOld, doneNew, open], { e: 100, f: 200 }).map((e) => e.def.id);
    expect(order).toEqual(['f', 'e', 'g']);
  });

  it('Belohnung und Auswahl als Text', () => {
    expect(rewardsText(open.def)).toEqual({ choice: false, text: '🥨 10 Min. Backzeit' });
    const choice = rewardsText(doneOld.def)!;
    expect(choice.choice).toBe(true);
    expect(choice.text).toContain('Sammler');
    expect(rewardsText(noDate.def)).toBeNull();
  });

  it('die Liste „Offen“ zeigt Titel, Kennzeichnung, Fortschritt, „Los“ nur mit Einstieg', () => {
    const html = renderToStaticMarkup(createElement(QuestOpenList, { entries: [open, bound, locked], onProblem: () => undefined }));
    expect(html).toContain('Quest a');
    expect(html).toContain('Von deiner Lehrkraft');
    expect(html).toContain('1 von 3');
    expect(html).toContain('Belohnung: 🥨 10 Min. Backzeit');
    expect(html).toContain('Wird frei, wenn eine frühere Aufgabe geschafft ist.');
    expect(html.match(/Los ›/g)).toHaveLength(1);
    expect(html).not.toMatch(/nur noch|verlierst|verpasst|letzte Chance|beeil/i);
  });

  it('die Liste „Geschafft“ nennt das Datum, wo es eines gibt', () => {
    const html = renderToStaticMarkup(createElement(QuestDoneList, { entries: [doneOld, noDate], done: { e: NOW }, onProblem: () => undefined }));
    expect(html).toContain('Geschafft am 17.12.2026');
    expect(html).toContain('Zur Wahl:');
    expect(html.match(/<span>Geschafft<\/span>/g)).toHaveLength(1);
  });

  it('Geschafft: „Belohnung wählen“ mit drei Knöpfen, nach der Wahl nur noch „Gewählt“', () => {
    const pick = entry(def({ id: 'w', rewardChoice: true, rewards: [{ kind: 'figurePart', part: 'hut:muetze' }, { kind: 'figurePart', part: 'brille:rund' }, { kind: 'figurePart', part: 'extra:schal' }] }), 'done', 3);
    const before = renderToStaticMarkup(createElement(QuestDoneList, { entries: [pick], done: { w: NOW }, claimed: {}, onChoose: () => undefined, onProblem: () => undefined }));
    expect(before).toContain('Belohnung wählen');
    expect(before.match(/kns-quest-choices/g)).toHaveLength(1);
    expect(before.match(/<button/g)).toHaveLength(3);
    const after = renderToStaticMarkup(createElement(QuestDoneList, { entries: [pick], done: { w: NOW }, claimed: { w: 1 }, onChoose: () => undefined, onProblem: () => undefined }));
    expect(after).not.toContain('Belohnung wählen');
    expect(after).toContain('Gewählt:');
    expect(after).not.toContain('Zur Wahl');
  });

  it('leere Seiten zeigen einen Leerzustand', () => {
    expect(renderToStaticMarkup(createElement(QuestOpenList, { entries: [], onProblem: () => undefined }))).toContain('Gerade ist nichts offen');
    expect(renderToStaticMarkup(createElement(QuestDoneList, { entries: [], done: {}, onProblem: () => undefined }))).toContain('Noch nichts geschafft');
  });
});

describe('Klassenaufgabe starten (Hinweise statt Fehler)', () => {
  const press = async (start: QuestEntry['start']) => {
    const onProblem = vi.fn();
    const row = QuestRow({ entry: entry(def({ id: 'k', source: 'class', binding: { by: 'teacher', label: 'Von deiner Lehrkraft' } }), 'open', 0, start), onProblem });
    (row.props as { onActivate: () => void }).onActivate();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return onProblem;
  };

  it('klappt: Hinweis wird geleert', async () => {
    expect(await press(async () => null)).toHaveBeenCalledWith(null);
  });

  it('Paket nicht erreichbar: der Hinweistext der Aufgabe wird gezeigt', async () => {
    expect(await press(async () => 'Das Paket gibt es nicht mehr.')).toHaveBeenCalledWith('Das Paket gibt es nicht mehr.');
  });

  it('wirft der Start (Netz weg): ruhiger Hinweis, kein ungefangener Fehler', async () => {
    const onProblem = await press(async () => {
      throw new Error('offline');
    });
    expect(onProblem).toHaveBeenCalledTimes(1);
    expect(onProblem.mock.calls[0]![0]).toMatch(/nicht geklappt/);
    expect(onProblem.mock.calls[0]![0]).not.toMatch(/offline|Error/);
  });
});

describe('Zur Welt (Q5.2, #1687)', () => {
  const worldGoal = (id: string): QuestDef['goals'][number] => ({ id: 'w', text: 'Tu etwas', match: { kind: 'worldEvent', worldId: id, name: 'mined' }, target: 2 });
  const worldDef = (id: string, over: Partial<QuestDef> = {}) => def({ id: `welt:${id}:x`, goals: [worldGoal(id)], ...over });

  it('die Welt kommt aus dem ersten Welt-Ziel, nicht aus einer zweiten Angabe', () => {
    expect(questWorldId(worldDef('kloetzchenland'))).toBe('kloetzchenland');
    expect(questWorldId(def({ id: 'z', goals: [{ id: 'a', text: 'a', match: { kind: 'answerCorrect' }, target: 1 }, worldGoal('abc')] }))).toBe('abc');
    expect(questWorldId(def({ id: 'n' }))).toBeNull(); // Ereignis ohne Welt-Id (extern)
    expect(questWorldId(def({ id: 'g', goals: [{ id: 'a', text: 'a', match: { kind: 'gameFinished' }, target: 1 }] }))).toBeNull();
  });

  it('jede eingebaute Welt-Quest hat eine Welt, die es gibt', () => {
    const worldQuests = BUILTIN_QUESTS.filter((q) => q.id.startsWith('welt:'));
    expect(worldQuests.length).toBeGreaterThanOrEqual(3);
    for (const quest of worldQuests) {
      const id = questWorldId(quest);
      expect(id, quest.id).not.toBeNull();
      expect(worldInfoById(id!), quest.id).toBeDefined();
      expect(quest.id.startsWith(`welt:${id}:`), quest.id).toBe(true);
    }
  });

  it('Adresse nur bei offenen Quests mit Welt-Ziel', () => {
    expect(questWorldHref(entry(worldDef('kloetzchenland'), 'open', 1))).toBe('#/welt/kloetzchenland');
    expect(questWorldHref(entry(worldDef('kloetzchenland'), 'done', 2))).toBeNull();
    expect(questWorldHref(entry(worldDef('kloetzchenland'), 'locked'))).toBeNull();
    expect(questWorldHref(entry(worldDef('kloetzchenland'), 'expired-offer'))).toBeNull();
    expect(questWorldHref(open)).toBeNull();
  });

  it('der Knopf steht nur in der Liste „Offen“ bei offenen Welt-Quests, als Link auf die Welt', () => {
    const world = entry(worldDef('kloetzchenland'), 'open', 1);
    const html = renderToStaticMarkup(createElement(QuestOpenList, { entries: [world, open, bound, entry(worldDef('kloetzchenland', { id: 'welt:kloetzchenland:y' }), 'locked')], onProblem: () => undefined }));
    expect(html.match(/Zur Welt ›/g)).toHaveLength(1);
    expect(html).toContain('href="#/welt/kloetzchenland"');
    expect(html.match(/Los ›/g)).toHaveLength(1);
    const done = renderToStaticMarkup(createElement(QuestDoneList, { entries: [entry(worldDef('kloetzchenland'), 'done', 2)], done: { 'welt:kloetzchenland:x': NOW }, onProblem: () => undefined }));
    expect(done).not.toContain('Zur Welt');
  });
});
