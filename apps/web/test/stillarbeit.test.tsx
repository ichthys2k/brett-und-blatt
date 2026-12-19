import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Stillarbeits-Tiere (#1771): Stand je Klasse auf dem Gerät, Ereignis animalCame, Schalter `stillarbeit-mikrofon`, Seite.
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
  addEventListener() {},
  removeEventListener() {},
});
vi.mock('../src/lib/playerPass', () => ({ passSyncSoon: () => undefined }));
vi.mock('../src/lib/chronikStore', () => ({ rememberReplay: () => undefined }));
// Die Seite ohne Rahmen der Konsole rendern; der Schalter wird je Test gesetzt.
let micFeature = false;
vi.mock('../src/lib/features', () => ({ useFeature: () => micFeature, featureOn: () => micFeature }));
vi.mock('../src/console/ConsoleFrame', () => ({ ConsoleFrame: ({ children }: { children: unknown }) => children }));
vi.mock('../src/console/stillarbeit/stillarbeit.css', () => ({}));

const { FREE_MEADOW, addAnimals, animalsOf, clearMeadow, loadStill, saveStill } = await import('../src/lib/stillarbeit');
const { BUILTIN_QUESTS } = await import('../src/lib/questCatalog');
const { loadQuests, takeCompletedQuests } = await import('../src/lib/questStore');
const { questView, questContractChecks, MAX_ANIMALS, DEFAULT_CALM_SETTINGS } = await import('../../../packages/quests/src');
const { questMeadowHref } = await import('../src/console/quests/questBook');
const { FEATURES, FEATURE_NAMES, featuresFromEnv } = await import('../../../packages/online/src');
const { ConsoleStillarbeit } = await import('../src/console/stillarbeit/ConsoleStillarbeit');
const { Meadow } = await import('../src/console/stillarbeit/Meadow');

const quest = BUILTIN_QUESTS.find((q) => q.id === 'stille:wiese')!;

describe('Stand der Wiese (#1771)', () => {
  beforeEach(() => {
    data.clear();
    takeCompletedQuests();
  });

  it('lädt ohne Speicher den Standard und begrenzt kaputte Daten', () => {
    expect(loadStill()).toEqual({ settings: DEFAULT_CALM_SETTINGS, current: FREE_MEADOW, animals: {} });
    data.set('brett-und-blatt:stillarbeit', JSON.stringify({ settings: { target: 9999 }, current: 'abc', animals: { abc: 9999, x: -3, y: 'viel' } }));
    const s = loadStill();
    expect(s.settings.target).toBe(90);
    expect(s.animals).toEqual({ abc: MAX_ANIMALS, x: 0, y: 0 });
    data.set('brett-und-blatt:stillarbeit', 'kein json');
    expect(loadStill().current).toBe(FREE_MEADOW);
  });

  it('Tiere bleiben je Klasse über das Neuladen erhalten und es wird nur eine Zahl gespeichert', () => {
    let s = loadStill();
    s = addAnimals(s, 'klasse-a', 2);
    s = addAnimals(s, 'klasse-b', 1);
    const again = loadStill();
    expect(animalsOf(again, 'klasse-a')).toBe(2);
    expect(animalsOf(again, 'klasse-b')).toBe(1);
    expect(animalsOf(again, 'klasse-c')).toBe(0);
    expect(Object.keys(JSON.parse(data.get('brett-und-blatt:stillarbeit')!)).sort()).toEqual(['animals', 'current', 'settings']);
    expect(animalsOf(clearMeadow(s, 'klasse-a'), 'klasse-a')).toBe(0);
    expect(animalsOf(loadStill(), 'klasse-b')).toBe(1);
  });

  it('die Wiese fasst höchstens MAX_ANIMALS Tiere', () => {
    expect(animalsOf(addAnimals(loadStill(), FREE_MEADOW, 500), FREE_MEADOW)).toBe(MAX_ANIMALS);
  });

  it('jedes Tier zählt für die Quest; Leeren nimmt ihr nichts', () => {
    let s = addAnimals(loadStill(), FREE_MEADOW, 3);
    const count = () => questView(quest, loadQuests(), Date.now()).goals[0]!.n;
    expect(count()).toBe(3);
    s = clearMeadow(s, FREE_MEADOW);
    expect(count()).toBe(3);
    addAnimals(s, FREE_MEADOW, 7);
    expect(count()).toBe(10);
    expect(takeCompletedQuests()).toContain('stille:wiese');
  });
});

describe('Quest „Die Stillarbeits-Wiese“', () => {
  it('besteht die Vertragsprüfung, nennt keine Rangliste und verweist auf die Wiese', () => {
    for (const check of questContractChecks(BUILTIN_QUESTS)) check.run();
    expect(quest.goals[0]!.match).toEqual({ kind: 'animalCame', meadow: 'wiese' });
    expect(quest.rewards).toBeUndefined();
    expect(JSON.stringify(quest).toLowerCase()).not.toMatch(/rang|punkte|platz\b/);
    const open = { def: quest, view: questView(quest, { version: 1, progress: {}, done: {}, claimed: {} }, 1) };
    expect(questMeadowHref(open)).toBe('#/stillarbeit');
    expect(questMeadowHref({ def: quest, view: { ...open.view, status: 'done' } })).toBeNull();
  });
});

describe('Schalter stillarbeit-mikrofon', () => {
  it('ist freigabepflichtig, mit Issue und Standard aus', () => {
    expect(FEATURE_NAMES).toContain('stillarbeit-mikrofon');
    expect(FEATURES['stillarbeit-mikrofon'].issues).toContain(1771);
    expect(featuresFromEnv('').has('stillarbeit-mikrofon')).toBe(false);
    expect(featuresFromEnv('stillarbeit-mikrofon').has('stillarbeit-mikrofon')).toBe(true);
    expect(featuresFromEnv('alle').has('stillarbeit-mikrofon')).toBe(true);
  });

  it('aus: kein Mikrofon-Knopf, nur der Handmodus und der Hinweis „Noch nicht freigeschaltet“', () => {
    micFeature = false;
    const html = renderToStaticMarkup(createElement(ConsoleStillarbeit));
    expect(html).not.toContain('Mikrofon einschalten');
    expect(html).not.toContain('Mikrofon an');
    expect(html).toContain('Es ist leise');
    expect(html).toContain('Es ist laut');
    expect(html).toContain('Noch nicht freigeschaltet');
    expect(html).toContain('nichts aufgenommen, gespeichert oder gesendet');
  });

  it('an: der Knopf zum Einschalten ist da (der Browser fragt erst nach dem Tippen), kein Mikrofon läuft von allein', () => {
    micFeature = true;
    const html = renderToStaticMarkup(createElement(ConsoleStillarbeit));
    // Ohne AudioContext (Testumgebung) steht nur der Hinweis; mit Browser der Knopf. Beides ohne „Mikrofon an“.
    expect(html).not.toContain('Mikrofon an<');
    expect(html).not.toContain('Mikrofon ausschalten');
    expect(html).toMatch(/Mikrofon einschalten|kann das Mikrofon hier nicht nutzen/);
  });

  it('die Seite hat Titel, Einstellungen und Wiese; Datenschutz-Quellcode kennt weder Aufnahme noch Netz', async () => {
    micFeature = false;
    data.clear();
    const html = renderToStaticMarkup(createElement(ConsoleStillarbeit));
    expect(html).toContain('Lautstärkeziel');
    expect(html).toContain('Dauer bis zum nächsten Tier');
    expect(html).toContain('Die Wiese ist noch leer');
    const { readFileSync } = await import('node:fs');
    for (const file of ['apps/web/src/lib/stillarbeitMic.ts', 'apps/web/src/lib/stillarbeit.ts', 'apps/web/src/console/stillarbeit/ConsoleStillarbeit.tsx']) {
      const code = readFileSync(new URL('../../../' + file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code, file).not.toMatch(/MediaRecorder|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|createMediaStreamDestination|\.connect\(\s*[a-z]*\.destination/);
    }
  });
});

describe('Wiese (Zeichnung)', () => {
  it('zeigt Tiere und Wolken; Bildschirmleser bekommen die Zahl je Art', () => {
    const calm = renderToStaticMarkup(createElement(Meadow, { animals: 3, cloudy: false }));
    expect(calm).toContain('Sonnig und ruhig');
    expect(calm).toContain('1 × Hase, 1 × Igel, 1 × Vogel');
    expect((calm.match(/class="still-animal/g) ?? []).length).toBe(3);
    expect(calm).not.toMatch(/data-cloudy/);
    const cloudy = renderToStaticMarkup(createElement(Meadow, { animals: 0, cloudy: true }));
    expect(cloudy).toContain('data-cloudy');
    expect(cloudy).toContain('Wolken ziehen auf');
    expect(cloudy).toContain('noch leer');
  });
});
