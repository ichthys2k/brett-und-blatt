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
const { rewardPartKey, claimQuest } = await import('../src/lib/questRewards');
const { FEATURES, FEATURE_NAMES, featuresFromEnv } = await import('../../../packages/online/src');
const { ConsoleStillarbeit } = await import('../src/console/stillarbeit/ConsoleStillarbeit');
const { Meadow, petGait } = await import('../src/console/stillarbeit/Meadow');
const { recentCompanions, classCompanions, classCompanionStats } = await import('../src/lib/stillCompanions');
const { passBook } = await import('../src/lib/passes');
const { figureFromSeed, withPassPet, passPet } = await import('../../../packages/engine/src');

const quest = BUILTIN_QUESTS.find((q) => q.id === 'stille:wiese')!;

describe('Stand der Wiese (#1771)', () => {
  beforeEach(() => {
    data.clear();
    takeCompletedQuests();
  });

  it('lädt ohne Speicher den Standard und begrenzt kaputte Daten', () => {
    expect(loadStill()).toEqual({ settings: DEFAULT_CALM_SETTINGS, current: FREE_MEADOW, animals: {}, companions: true });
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
    expect(Object.keys(JSON.parse(data.get('brett-und-blatt:stillarbeit')!)).sort()).toEqual(['animals', 'companions', 'current', 'settings']);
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
    // Auszahlbare Belohnung: feste Backzeit (ein Stempel allein wäre nur Anzeige).
    expect(quest.rewardChoice).toBeFalsy();
    expect(quest.rewards).toHaveLength(1);
    expect(quest.rewards![0]).toEqual({ kind: 'backzeit', minutes: 10 });
    expect(JSON.stringify({ title: quest.title, text: quest.text, goals: quest.goals }).toLowerCase()).not.toMatch(/rang|punkte|platz\b/);
    const open = { def: quest, view: questView(quest, { version: 1, progress: {}, done: {}, claimed: {} }, 1) };
    expect(questMeadowHref(open)).toBe('#/stillarbeit');
    expect(questMeadowHref({ def: quest, view: { ...open.view, status: 'done' } })).toBeNull();
  });
});

describe('Belohnung der Wiese (#1771)', () => {
  it('zehn Tiere, dann zahlt „abholen“ die Backzeit aus (genau einmal)', () => {
    data.clear();
    takeCompletedQuests();
    passBook.touch({ name: 'Lehrkraft', avatar: '🦉', hasCode: false });
    addAnimals(loadStill(), FREE_MEADOW, 10);
    expect(questView(quest, loadQuests(), Date.now()).status).toBe('done');
    const payout = claimQuest(quest, 0);
    expect(payout?.reward).toEqual({ kind: 'backzeit', minutes: 10 });
    expect(loadQuests().claimed['stille:wiese']).toBeDefined();
    expect(claimQuest(quest, 0)).toBeNull();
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
    expect((calm.match(/class="still-drift/g) ?? []).length).toBe(3);
    expect(calm).toContain('still-bob');
    expect(calm).not.toMatch(/data-cloudy/);
    const cloudy = renderToStaticMarkup(createElement(Meadow, { animals: 0, cloudy: true }));
    expect(cloudy).toContain('data-cloudy');
    expect(cloudy).toContain('Wolken ziehen auf');
    expect(cloudy).toContain('noch leer');
  });
});

describe('Begleittiere auf der Wiese (2D, Passtiere)', () => {
  const spec = (kind: string) => {
    const figure = figureFromSeed(kind);
    figure.pet.kind = kind;
    return figure;
  };

  it('zeichnet die Begleittiere reihum, ohne Kind, ohne Namen, mit Gangart und Zahl je Art', () => {
    const html = renderToStaticMarkup(createElement(Meadow, { animals: 5, cloudy: false, companions: [spec('hase'), spec('ente')] }));
    expect((html.match(/class="still-pet"/g) ?? []).length).toBe(5);
    expect(html).toContain('data-gait="hop"');
    expect(html).toContain('data-gait="peck"');
    expect(html).toContain('3 × Hase, 2 × Ente');
    expect(html).toContain('data-bone="body"');
    expect(html).not.toContain('data-who="person"');
    expect(html).not.toContain('still-bob');
  });

  it('das zuletzt gekommene Tier läuft herein, die übrigen nicht', () => {
    const html = renderToStaticMarkup(createElement(Meadow, { animals: 3, cloudy: false, lastArrived: 2, companions: [spec('fuchs')] }));
    expect((html.match(/class="still-enter"/g) ?? []).length).toBe(1);
    expect((html.match(/still-poof/g) ?? []).length).toBe(1);
  });

  it('jede Art hat eine Gangart', () => {
    expect(petGait(passPet('hase'))).toBe('hop');
    expect(petGait(passPet('fuchs'))).toBe('walk');
    expect(petGait(passPet('ente'))).toBe('peck');
    expect(petGait(passPet('delfin'))).toBe('swim');
    expect(petGait(passPet('krabbe'))).toBe('scuttle');
    expect(petGait(passPet('raupe'))).toBe('inch');
  });

  it('die Bewegung steht nur in CSS mit transform/opacity-Eigenschaften und respektiert „Bewegung reduzieren“', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync(new URL('../src/console/stillarbeit/stillarbeit.css', import.meta.url), 'utf8');
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none !important/);
    for (const [, body] of css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n?\}(?=\s*(?:\/\*|@|\.|$))/g)) expect(body).not.toMatch(/\b(left|top|width|height|margin|fill|stroke)\s*:/);
  });

  it('Quelle: Passtiere der zuletzt benutzten Pässe, neueste zuerst, ohne Gäste und Pässe ohne Tier', () => {
    data.clear();
    const hex = (n: number) => String(n).padStart(12, 'a');
    data.set(
      'brett-und-blatt:paesse',
      JSON.stringify([
        { id: hex(1), name: 'Alt', avatar: '🐰', hasCode: false, usedAt: 1000 },
        { id: hex(2), name: 'Neu', avatar: '🦆', hasCode: false, usedAt: 3000 },
        { id: hex(3), name: 'Gast', avatar: '👤', hasCode: false, guest: true, usedAt: 9000 },
        { id: hex(4), name: 'Ohne Tier', avatar: '🙂', hasCode: false, usedAt: 8000 },
        { id: hex(5), name: 'Mitte', avatar: '🦊', hasCode: false, usedAt: 2000 },
        { id: hex(6), name: 'Ohne Zeit', avatar: '🐢', hasCode: false },
      ]),
    );
    expect(recentCompanions().map((f: { pet: { kind: string } }) => f.pet.kind)).toEqual(['ente', 'fuchs', 'hase', 'schildkroete']);
    expect(recentCompanions(2)).toHaveLength(2);
    data.clear();
    expect(recentCompanions()).toEqual([]);
  });

  it('Klassentiere (#1771): neueste Anmeldung zuerst, höchstens 12, Leitung und Namen zählen nicht', () => {
    const member = (n: number, seenAt?: number, pet?: string, lead = false) => ({ id: `m${n}`, name: `Kind${n}`, avatar: '🐰', lead, ...(seenAt !== undefined ? { seenAt } : {}), ...(pet ? { pet } : {}) });
    const view = {
      members: [member(1, 100, 'fuchs.-1.punkte'), member(2, 300, 'hase.2.keins'), member(3, 200, 'ente.-1.keins'), member(4, 400, 'katze.1.keins', true), member(5), member(6, 500, 'kaputt')],
    } as never;
    expect(classCompanions(view).map((f: { pet: { kind: string } }) => f.pet.kind)).toEqual(['hase', 'ente', 'fuchs']);
    const many = { members: Array.from({ length: 20 }, (_, i) => member(i, i + 1, 'hase.-1.keins')) } as never;
    expect(classCompanions(many)).toHaveLength(12);
    expect(classCompanions(null)).toEqual([]);
    expect(JSON.stringify(classCompanions(view))).not.toContain('Kind');
    // Anzeige in den Einstellungen: Kinder ohne Leitung, davon mit gemeldetem Tier (Zeit und gültiger Text).
    expect(classCompanionStats(view)).toEqual({ kids: 5, reported: 4 });
    expect(classCompanionStats(null)).toEqual({ kids: 0, reported: 0 });
  });

  it('der Pass merkt sich, wann er zuletzt benutzt wurde, nur lokal', () => {
    data.clear();
    const before = Date.now();
    const id = passBook.touch({ name: 'A', avatar: '🐰', hasCode: false });
    const entry = passBook.list().find((e: { id: string }) => e.id === id)!;
    expect(entry.usedAt).toBeGreaterThanOrEqual(before);
  });

  it('der Schalter „Begleittiere der Pässe“ steht in den Einstellungen und wird gespeichert', () => {
    data.clear();
    micFeature = false;
    expect(renderToStaticMarkup(createElement(ConsoleStillarbeit))).toContain('Begleittiere der Pässe');
    data.set('brett-und-blatt:stillarbeit', JSON.stringify({ companions: false }));
    expect(loadStill().companions).toBe(false);
    expect(withPassPet(figureFromSeed('x'), '🐰').pet.kind).toBe('hase');
  });
});
