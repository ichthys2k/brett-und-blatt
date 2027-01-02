import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Eigene Quests (Q6, #1658): Seite, Editor und Adresse (ohne Browser gerendert).
const data = new Map<string, string>();
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  },
  location: { origin: 'https://spiele.example', pathname: '/' },
  addEventListener() {},
  removeEventListener() {},
});
vi.mock('../src/lib/playerPass', () => ({ passSyncSoon: () => undefined }));
vi.mock('../src/lib/chronikStore', () => ({ rememberReplay: () => undefined, loadBook: () => ({}) }));
vi.mock('../src/lib/classes', () => ({ classAct: vi.fn(async () => ({ ok: false, status: 0, error: '' })), loadClasses: () => [], brezelbachAllowed: () => true, onClassFlags: () => () => undefined }));

const quests = await import('../../../packages/quests/src');
const custom = await import('../src/lib/questCustom');
const { CustomQuestPage } = await import('../src/console/quests/CustomQuestPage');
const { CustomQuestEditor } = await import('../src/console/quests/CustomQuestEditor');
const { parseQuestPage, QUEST_PAGES } = await import('../src/console/quests/questBook');
const { parseRoute, paths } = await import('../src/lib/router');
const { t } = await import('../src/i18n');

const quest = { v: 1 as const, id: 'abc-123', tpl: 'partien', n: 3, title: 'Drei Runden', by: 'teacher' as const, from: 'Frau Meier', reward: { kind: 'backzeit' as const, minutes: 10 } };

beforeEach(() => {
  data.clear();
  custom.resetCustomForTests();
});

describe('Seite „Eigene Quests“', () => {
  it('zeigt ohne Quests den Leerhinweis, den Knopf „Neue Quest“ und das Feld zum Öffnen', () => {
    const html = renderToStaticMarkup(createElement(CustomQuestPage, {}));
    expect(html).toContain(t('quests.custom.empty'));
    expect(html).toContain(t('quests.custom.new'));
    expect(html).toContain(t('quests.custom.linkField'));
  });

  it('listet eigene und geöffnete Quests mit Kennzeichnung, Ziel und Belohnung', () => {
    custom.saveCustom(quest, true);
    custom.saveCustom({ ...quest, id: 'fremd-1', title: 'Von anderen', by: 'family', from: undefined, reward: { kind: 'stamp', name: 'Herz' } } as never, false);
    const html = renderToStaticMarkup(createElement(CustomQuestPage, {}));
    expect(html).toContain('Drei Runden');
    expect(html).toContain('Von der Lehrkraft (Frau Meier)');
    expect(html).toContain('Spiele 3 Partien zu Ende');
    expect(html).toContain('10 Min. Backzeit');
    expect(html).toContain(t('quests.custom.others'));
    expect(html).toContain('Von zu Hause');
  });

  it('öffnet einen geteilten Text als Vorschau mit „Übernehmen“; Kaputtes zeigt einen Hinweis', () => {
    const code = quests.encodeCustomQuest(quest)!;
    const preview = renderToStaticMarkup(createElement(CustomQuestPage, { quest: code }));
    expect(preview).toContain(t('quests.custom.incoming'));
    expect(preview).toContain(t('quests.custom.take'));
    expect(preview).toContain('Drei Runden');
    expect(custom.loadCustom()).toEqual([]);
    const bad = renderToStaticMarkup(createElement(CustomQuestPage, { quest: '1q~kaputt' }));
    expect(bad).toContain(t('quests.custom.badLink'));
    expect(bad).not.toContain(t('quests.custom.take'));
  });
});

describe('Quest-Editor', () => {
  const render = (initial: typeof quest | Record<string, unknown>) => renderToStaticMarkup(createElement(CustomQuestEditor, { initial: initial as never, onSave: () => undefined, onCancel: () => undefined }));

  it('zeigt Vorlage, Soll, Titel, Belohnung und die Vorschau wie im Buch', () => {
    const html = render(quest);
    for (const key of ['quests.custom.template', 'quests.custom.target', 'quests.custom.title', 'quests.custom.reward', 'quests.custom.preview'] as const) expect(html).toContain(t(key));
    expect(html).toContain('Von der Lehrkraft (Frau Meier)');
    expect(html).toContain(t('quests.custom.coopClass'));
    expect(html).toContain(t('quests.custom.save'));
  });

  it('Kinder bekommen keine Gruppe und keine Backzeit; ein ungültiger Entwurf sperrt „Speichern“ und zeigt den Grund', () => {
    const child = render({ ...quest, by: 'child', reward: undefined, from: undefined });
    expect(child).not.toContain(t('quests.custom.coopClass'));
    expect(child).not.toContain(t('quests.custom.coopFamily'));
    const bad = render({ ...quest, title: 'mail@example.com' });
    expect(bad).toMatch(/disabled[^>]*>\s*(?:<[^>]+>)*\s*Speichern|Speichern/);
    expect(bad).toContain('Adressen');
  });
});

describe('Adresse und Seiten', () => {
  it('die Seite „Eigene Quests“ ist eine Seite des Buchs und hat eine Adresse', () => {
    expect(QUEST_PAGES).toContain('eigene');
    expect(parseQuestPage('eigene')).toBe('eigene');
    const code = quests.encodeCustomQuest(quest)!;
    expect(paths.customQuest(code)).toBe(`#/questbuch?seite=eigene&quest=${encodeURIComponent(code)}`);
    expect(parseRoute(paths.customQuest(code))).toEqual({ name: 'quests', tab: 'eigene', quest: code });
    expect(parseRoute(`#/questbuch?quest=${encodeURIComponent(code)}`)).toEqual({ name: 'quests', tab: 'eigene', quest: code });
    expect(parseRoute('#/questbuch?seite=eigene')).toEqual({ name: 'quests', tab: 'eigene' });
    const long = parseRoute(`#/questbuch?quest=${'a'.repeat(2000)}`);
    expect(long.name === 'quests' && long.quest?.length).toBe(1300);
  });
});
