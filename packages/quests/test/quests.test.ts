import { describe, expect, it } from 'vitest';
import {
  applyQuestEvent,
  claimQuestReward,
  emptyQuestState,
  goalMatches,
  mergeQuestStates,
  mergeQuestStatesForSync,
  RESIDENT_BACKZEIT_MAX,
  isResidentQuest,
  questContractChecks,
  questView,
  residentRewardProblem,
  sameQuestState,
  sanitizeQuestState,
  type QuestDef,
  type QuestEvent,
  type QuestState,
} from '../src';

const T = 1_800_000_000_000;

function game(gameId: string, extra: Partial<Extract<QuestEvent, { kind: 'gameFinished' }>> = {}): QuestEvent {
  return { kind: 'gameFinished', at: T, gameId, mode: 'solo', outcome: 'win', rated: false, ...extra };
}

function quest(partial: Partial<QuestDef> & Pick<QuestDef, 'id'>): QuestDef {
  return {
    title: 'Ein Auftrag',
    text: 'Spiele ein wenig.',
    source: 'builtin',
    goals: [{ id: 'g', text: 'Spiele 3 Partien', match: { kind: 'gameFinished' }, target: 3 }],
    ...partial,
  };
}

const GOOD: QuestDef[] = [
  quest({ id: 'erste-schritte' }),
  quest({
    id: 'vielfalt',
    requires: ['erste-schritte'],
    goals: [{ id: 'g', text: 'Spiele 3 verschiedene Spiele', match: { kind: 'gameFinished' }, target: 3, distinct: 'gameId' }],
    rewards: [
      { kind: 'backzeit', minutes: 10 },
      { kind: 'figurePart', part: 'huete-rot' },
      { kind: 'stamp', name: 'Vielspieler' },
    ],
    rewardChoice: true,
  }),
];

describe('goalMatches', () => {
  it('Art, Spiele, Modi, Sieg, Wertung', () => {
    expect(goalMatches({ kind: 'gameFinished' }, game('a'))).toBe(true);
    expect(goalMatches({ kind: 'gameFinished' }, { kind: 'answerCorrect', at: T })).toBe(false);
    expect(goalMatches({ kind: 'gameFinished', gameIds: ['a'] }, game('b'))).toBe(false);
    expect(goalMatches({ kind: 'gameFinished', gameIds: ['a', 'b'] }, game('b'))).toBe(true);
    expect(goalMatches({ kind: 'gameFinished', modes: ['online'] }, game('a'))).toBe(false);
    expect(goalMatches({ kind: 'gameFinished', outcome: 'win' }, game('a', { outcome: 'draw' }))).toBe(false);
    expect(goalMatches({ kind: 'gameFinished', rated: true }, game('a'))).toBe(false);
    expect(goalMatches({ kind: 'gameFinished', rated: true }, game('a', { rated: true }))).toBe(true);
  });

  it('Bot-Stufe: medium erfüllen medium und hard', () => {
    const m = { kind: 'gameFinished', minBotLevel: 'medium' } as const;
    expect(goalMatches(m, game('a'))).toBe(false);
    expect(goalMatches(m, game('a', { botLevel: 'easy' }))).toBe(false);
    expect(goalMatches(m, game('a', { botLevel: 'medium' }))).toBe(true);
    expect(goalMatches(m, game('a', { botLevel: 'hard' }))).toBe(true);
    expect(goalMatches({ kind: 'gameFinished', minBotLevel: 'hard' }, game('a', { botLevel: 'medium' }))).toBe(false);
  });

  it('Antworten und Welten', () => {
    const a: QuestEvent = { kind: 'answerCorrect', at: T, packId: 'p', topic: 't' };
    expect(goalMatches({ kind: 'answerCorrect' }, a)).toBe(true);
    expect(goalMatches({ kind: 'answerCorrect', packId: 'x' }, a)).toBe(false);
    expect(goalMatches({ kind: 'answerCorrect', topic: 't' }, a)).toBe(true);
    const w: QuestEvent = { kind: 'worldEvent', at: T, worldId: 'w', name: 'gipfel' };
    expect(goalMatches({ kind: 'worldEvent', name: 'gipfel' }, w)).toBe(true);
    expect(goalMatches({ kind: 'worldEvent', name: 'andere' }, w)).toBe(false);
    expect(goalMatches({ kind: 'worldEvent', worldId: 'v', name: 'gipfel' }, w)).toBe(false);
    // Namensmuster mit Zusatz (#1841)
    const mined: QuestEvent = { kind: 'worldEvent', at: T, worldId: 'w', name: 'mined:stein' };
    expect(goalMatches({ kind: 'worldEvent', name: 'mined' }, mined)).toBe(true);
    expect(goalMatches({ kind: 'worldEvent', name: 'mined:stein' }, mined)).toBe(true);
    expect(goalMatches({ kind: 'worldEvent', name: 'mined:holz' }, mined)).toBe(false);
    expect(goalMatches({ kind: 'worldEvent', name: 'min' }, mined)).toBe(false);
    expect(goalMatches({ kind: 'familyConfirmed' }, { kind: 'familyConfirmed', at: T, questId: 'q' })).toBe(true);
  });
});

describe('applyQuestEvent', () => {
  it('zählt mehrere gleiche Taten einer Welt auf einmal, höchstens bis zum Ziel', () => {
    const defs = [quest({ id: 'q', goals: [{ id: 'g', match: { kind: 'worldEvent', worldId: 'w', name: 'dug' }, target: 10, text: 'Grabe 10' }] })];
    const dug = (count?: number): QuestEvent => ({ kind: 'worldEvent', at: T, worldId: 'w', name: 'dug:clay', ...(count === undefined ? {} : { count }) });
    let s = applyQuestEvent(emptyQuestState(), defs, dug(4)).state;
    for (const odd of [undefined, 0, -3, 1.5, Number.NaN]) s = applyQuestEvent(s, defs, dug(odd)).state;
    expect(s.progress.q?.g?.n).toBe(9);
    expect(applyQuestEvent(s, defs, dug(50)).completed).toEqual(['q']);
  });

  it('zählt, schließt ab, und der Abschluss bleibt', () => {
    const defs = [quest({ id: 'q' })];
    let s = emptyQuestState();
    for (let i = 0; i < 2; i++) s = applyQuestEvent(s, defs, game('a', { at: T + i })).state;
    expect(s.progress.q.g.n).toBe(2);
    expect(s.done.q).toBeUndefined();
    const r = applyQuestEvent(s, defs, game('a', { at: T + 5 }));
    expect(r.completed).toEqual(['q']);
    expect(r.state.done.q).toBe(T + 5);
    const more = applyQuestEvent(r.state, defs, game('a', { at: T + 9 }));
    expect(more.completed).toEqual([]);
    expect(more.state.done.q).toBe(T + 5);
    expect(more.state.progress.q.g.n).toBe(3);
  });

  it('ist rein funktional', () => {
    const s = emptyQuestState();
    const r = applyQuestEvent(s, [quest({ id: 'q' })], game('a'));
    expect(s).toEqual(emptyQuestState());
    expect(r.state).not.toBe(s);
  });

  it('distinct: jede gameId zählt einmal', () => {
    const defs = [GOOD[0], GOOD[1]];
    let s: QuestState = { ...emptyQuestState(), done: { 'erste-schritte': T } };
    for (const id of ['a', 'a', 'b', 'a', 'c']) s = applyQuestEvent(s, defs, game(id)).state;
    expect(s.progress.vielfalt.g).toEqual({ n: 3, seen: ['a', 'b', 'c'] });
    expect(s.done.vielfalt).toBe(T);
  });

  it('sequence: nur das erste unerfüllte Ziel zählt', () => {
    const def = quest({
      id: 'folge',
      order: 'sequence',
      goals: [
        { id: 'eins', text: 'Gewinne', match: { kind: 'gameFinished', outcome: 'win' }, target: 2 },
        { id: 'zwei', text: 'Spiele', match: { kind: 'gameFinished' }, target: 1 },
      ],
    });
    let s = applyQuestEvent(emptyQuestState(), [def], game('a')).state;
    expect(s.progress.folge.eins.n).toBe(1);
    expect(s.progress.folge.zwei).toBeUndefined();
    s = applyQuestEvent(s, [def], game('a')).state;
    expect(s.progress.folge.zwei).toBeUndefined();
    const r = applyQuestEvent(s, [def], game('a'));
    expect(r.state.progress.folge.zwei.n).toBe(1);
    expect(r.completed).toEqual(['folge']);
  });

  it('any: alle Ziele zählen parallel', () => {
    const def = quest({
      id: 'beides',
      goals: [
        { id: 'a', text: 'A', match: { kind: 'gameFinished' }, target: 1 },
        { id: 'b', text: 'B', match: { kind: 'gameFinished', outcome: 'win' }, target: 1 },
      ],
    });
    expect(applyQuestEvent(emptyQuestState(), [def], game('x')).completed).toEqual(['beides']);
  });

  it('requires: erst nach dem Vorgänger', () => {
    const defs = [GOOD[0], GOOD[1]];
    const s = applyQuestEvent(emptyQuestState(), defs, game('a')).state;
    expect(s.progress.vielfalt).toBeUndefined();
    expect(s.progress['erste-schritte'].g.n).toBe(1);
  });

  it('requires: derselbe Sieg zählt für den Nachfolger mit, gleich in welcher Reihenfolge die Liste steht (PKG-8)', () => {
    const goal = { id: 'g', text: 'Eine Partie', match: { kind: 'gameFinished' }, target: 1 } as const;
    const a = quest({ id: 'a', goals: [goal] });
    const b = quest({ id: 'b', goals: [goal], requires: ['a'] });
    expect(applyQuestEvent(emptyQuestState(), [a, b], game('x')).completed).toEqual(['a', 'b']);
    expect(applyQuestEvent(emptyQuestState(), [b, a], game('x')).completed.sort()).toEqual(['a', 'b']);
    // Ohne Vorgänger zählt nichts.
    expect(applyQuestEvent(emptyQuestState(), [b], game('x')).completed).toEqual([]);
  });

  it('window: nur im Zeitraum, abgeschlossene bleiben', () => {
    const def = quest({ id: 'fenster', window: { from: T, until: T + 100 } });
    expect(applyQuestEvent(emptyQuestState(), [def], game('a', { at: T - 1 })).state.progress.fenster).toBeUndefined();
    expect(applyQuestEvent(emptyQuestState(), [def], game('a', { at: T + 101 })).state.progress.fenster).toBeUndefined();
    expect(applyQuestEvent(emptyQuestState(), [def], game('a', { at: T + 100 })).state.progress.fenster.g.n).toBe(1);
  });

  it('familyConfirmed zählt nur für die bestätigte Quest', () => {
    const goal = { id: 'ja', text: 'Zu Hause bestätigt', match: { kind: 'familyConfirmed' }, target: 1 } as const;
    const defs = [quest({ id: 'a', goals: [goal] }), quest({ id: 'b', goals: [goal] })];
    const r = applyQuestEvent(emptyQuestState(), defs, { kind: 'familyConfirmed', at: T, questId: 'b' });
    expect(r.completed).toEqual(['b']);
  });
});

describe('questView', () => {
  const def = quest({ id: 'q', requires: ['v'], window: { until: T + 100 } });
  const vor = quest({ id: 'v' });

  it('locked, open, done, expired-offer', () => {
    const s = emptyQuestState();
    expect(questView(def, s, T).status).toBe('locked');
    const frei: QuestState = { ...s, done: { v: T } };
    expect(questView(def, frei, T).status).toBe('open');
    expect(questView(def, frei, T + 101).status).toBe('expired-offer');
    expect(questView(def, { ...frei, done: { v: T, q: T } }, T + 101).status).toBe('done');
    expect(questView(vor, s, T).status).toBe('open');
  });

  it('Ziele mit Zähler, nie über dem Soll', () => {
    const s: QuestState = { ...emptyQuestState(), progress: { v: { g: { n: 7 } } } };
    expect(questView(vor, s, T).goals).toEqual([{ id: 'g', text: 'Spiele 3 Partien', n: 3, target: 3 }]);
    expect(questView(vor, emptyQuestState(), T).goals[0].n).toBe(0);
  });

  it('Angebot erst ab window.from', () => {
    expect(questView(quest({ id: 'x', window: { from: T + 5 } }), emptyQuestState(), T).status).toBe('locked');
  });
});

describe('Zusammenführen', () => {
  const a: QuestState = {
    version: 1,
    progress: { q: { g: { n: 2, seen: ['a', 'b'] }, h: { n: 5 } } },
    done: { x: 200 },
    claimed: { x: 1 },
    hidden: true,
  };
  const b: QuestState = {
    version: 1,
    progress: { q: { g: { n: 3, seen: ['b', 'c'] } }, r: { z: { n: 1 } } },
    done: { x: 100, y: 300 },
    claimed: { x: 2, y: 0 },
  };

  it('Maximum, Vereinigung, frühester Abschluss', () => {
    const m = mergeQuestStates(a, b);
    expect(m.progress.q.g).toEqual({ n: 3, seen: ['a', 'b', 'c'] });
    expect(m.progress.q.h.n).toBe(5);
    expect(m.progress.r.z.n).toBe(1);
    expect(m.done).toEqual({ x: 100, y: 300 });
    expect(m.claimed).toEqual({ x: 2, y: 0 });
    expect(m.hidden).toBe(true);
  });

  it('hidden kommt aus a', () => {
    expect(mergeQuestStates(b, a).hidden).toBeUndefined();
  });

  it('kommutativ (ohne hidden) und idempotent', () => {
    const a2 = { ...a, hidden: undefined };
    expect(sameQuestState(mergeQuestStates(a2, b), mergeQuestStates(b, a2))).toBe(true);
    const m = mergeQuestStates(a, b);
    expect(sameQuestState(mergeQuestStates(m, m), m)).toBe(true);
    expect(sameQuestState(mergeQuestStates(m, a), m)).toBe(true);
    expect(sameQuestState(mergeQuestStates(m, b), m)).toBe(true);
  });

  it('wächst nur', () => {
    const m = mergeQuestStates(a, b);
    for (const s of [a, b]) {
      for (const [q, goals] of Object.entries(s.progress)) {
        for (const [g, p] of Object.entries(goals)) expect(m.progress[q][g].n).toBeGreaterThanOrEqual(p.n);
      }
      for (const [q, t] of Object.entries(s.done)) expect(m.done[q]).toBeLessThanOrEqual(t);
    }
  });

  it('verschiedene Spiele zweier Geräte zählen zusammen (2 + 2 verschiedene sind 4, nicht 2)', () => {
    const dev = (ids: string[]): QuestState => ({ ...emptyQuestState(), progress: { q: { g: { n: ids.length, seen: ids } } } });
    const m = mergeQuestStates(dev(['chess', 'go']), dev(['uno', 'skat']));
    expect(m.progress.q.g).toEqual({ n: 4, seen: ['chess', 'go', 'skat', 'uno'] });
    // Gleiche Spiele auf beiden Geräten werden nicht doppelt gezählt.
    expect(mergeQuestStates(dev(['chess', 'go']), dev(['go', 'chess'])).progress.q.g.n).toBe(2);
    // Themen-Schlüssel gehen nicht verloren und bleiben beim wiederholten Abgleich gleich.
    expect(sameQuestState(mergeQuestStates(m, dev(['chess'])), m)).toBe(true);
  });

  it('Abgleich: „Quest-Buch ausblenden“ gilt vom eigenen Gerät, nicht vom Server', () => {
    const shown = emptyQuestState();
    const hidden = { ...emptyQuestState(), hidden: true as const };
    // merge(remote, local): lokal ausgeblendet, Server nicht -> bleibt ausgeblendet; lokal eingeblendet, Server ausgeblendet -> bleibt eingeblendet.
    expect(mergeQuestStatesForSync(shown, hidden).hidden).toBe(true);
    expect(mergeQuestStatesForSync(hidden, shown).hidden).toBeUndefined();
    // Der übrige Stand wird weiter zusammengeführt.
    const remote = { ...shown, done: { x: 5 } };
    expect(mergeQuestStatesForSync(remote, hidden).done).toEqual({ x: 5 });
  });

  it('seen auf 100 begrenzt', () => {
    const many = (p: string) => Array.from({ length: 80 }, (_, i) => `${p}${i}`);
    const m = mergeQuestStates(
      { ...emptyQuestState(), progress: { q: { g: { n: 80, seen: many('a') } } } },
      { ...emptyQuestState(), progress: { q: { g: { n: 80, seen: many('b') } } } },
    );
    expect(m.progress.q.g.seen).toHaveLength(100);
  });

  it('sameQuestState unterscheidet Inhalte', () => {
    expect(sameQuestState(a, a)).toBe(true);
    expect(sameQuestState(a, b)).toBe(false);
    expect(sameQuestState({ ...b, hidden: false } as QuestState, b)).toBe(true);
  });
});

describe('Bereinigen', () => {
  it('Müll wird zu leerem Stand', () => {
    for (const junk of [null, undefined, 5, 'x', [], [1], { progress: 3, done: 'a', claimed: [] }, { version: 9, hidden: 'ja' }]) {
      expect(sanitizeQuestState(junk)).toEqual(emptyQuestState());
    }
  });

  it('behält Gültiges, verwirft Ungültiges, begrenzt Zahlen', () => {
    const s = sanitizeQuestState({
      version: 7,
      progress: {
        gut: { g: { n: 4.9, seen: ['a', 'a', 'B!', 7, 'b'] }, 'Böse': { n: 1 }, kaputt: { n: 'x' }, neg: { n: -3 }, riesig: { n: 1e12 } },
        'Schlecht ID': { g: { n: 1 } },
        leer: { g: 'nein' },
      },
      done: { a: 12.7, b: -1, c: 'x', d: Infinity },
      claimed: { a: 1, b: 99, c: -2, d: 'x' },
      hidden: true,
      fremd: 'weg',
    });
    expect(s).toEqual({
      version: 1,
      progress: { gut: { g: { n: 4, seen: ['a', 'b'] }, neg: { n: 0 }, riesig: { n: 1_000_000 } } },
      done: { a: 12 },
      claimed: { a: 1, c: 0 },
      hidden: true,
    });
  });

  it('Sanitize ist auf gültigen Ständen die Identität', () => {
    const r = applyQuestEvent({ ...emptyQuestState(), done: { 'erste-schritte': T } }, GOOD, game('a')).state;
    expect(sameQuestState(sanitizeQuestState(JSON.parse(JSON.stringify(r))), r)).toBe(true);
  });
});

describe('Vertragsprüfungen', () => {
  for (const check of questContractChecks(GOOD)) it(`gut: ${check.name}`, check.run);

  /** Je Prüfung ein schlechtes Beispiel: genau diese Prüfung muss scheitern. */
  const bad: [name: string, defs: QuestDef[]][] = [
    ['Quest-IDs sind gültig und eindeutig', [quest({ id: 'Falsch ID' })]],
    ['Quest-IDs sind gültig und eindeutig', [quest({ id: 'a' }), quest({ id: 'a' })]],
    ['Jede Quest hat mindestens ein Ziel', [quest({ id: 'a', goals: [] })]],
    [
      'Ziel-IDs sind gültig und je Quest eindeutig',
      [quest({ id: 'a', goals: [1, 2].map(() => ({ id: 'g', text: 'x', match: { kind: 'familyConfirmed' as const }, target: 1 })) })],
    ],
    ['Jedes Ziel hat ein Soll von mindestens 1', [quest({ id: 'a', goals: [{ id: 'g', text: 'x', match: { kind: 'familyConfirmed' }, target: 0 }] })]],
    ['distinct passt zur Art des Ziels (Spiele bei gameFinished, Themen bei answerCorrect)', [quest({ id: 'a', goals: [{ id: 'g', text: 'x', match: { kind: 'gameFinished' }, target: 2, distinct: 'topic' }] })]],
    ['distinct passt zur Art des Ziels (Spiele bei gameFinished, Themen bei answerCorrect)', [quest({ id: 'a', goals: [{ id: 'g', text: 'x', match: { kind: 'answerCorrect' }, target: 2, distinct: 'gameId' }] })]],
    ['requires nennt nur bekannte andere Quests', [quest({ id: 'a', requires: ['gibtsnicht'] })]],
    ['requires bildet keinen Kreis', [quest({ id: 'a', requires: ['b'] }), quest({ id: 'b', requires: ['c'] }), quest({ id: 'c', requires: ['a'] })]],
    ['rewardChoice nur mit 2 bis 3 Belohnungen', [quest({ id: 'a', rewardChoice: true, rewards: [{ kind: 'stamp', name: 'x' }] })]],
    [
      'rewardChoice nur mit 2 bis 3 Belohnungen',
      [quest({ id: 'a', rewardChoice: true, rewards: [1, 2, 3, 4].map((i) => ({ kind: 'stamp' as const, name: `s${i}` })) })],
    ],
    ['Ohne rewardChoice höchstens eine Belohnung', [quest({ id: 'a', rewards: [{ kind: 'stamp', name: 'x' }, { kind: 'stamp', name: 'y' }] })]],
    ['Backzeit liegt zwischen 1 und 60 Minuten', [quest({ id: 'a', rewards: [{ kind: 'backzeit', minutes: 0 }] })]],
    ['Backzeit liegt zwischen 1 und 60 Minuten', [quest({ id: 'a', rewards: [{ kind: 'backzeit', minutes: 61 }] })]],
    ['Bewohner-Quests belohnen nur mit festen Auswahlen aus vorhandenen Währungen', [quest({ id: 'a', goals: [{ id: 'g', text: 'x', match: { kind: 'worldEvent' as const, name: 'npc:gans:sand' }, target: 1 }], rewardChoice: true, rewards: [1, 2, 3].map((i) => ({ kind: 'stamp' as const, name: `s${i}` })) })]],
    ['Bewohner-Quests belohnen nur mit festen Auswahlen aus vorhandenen Währungen', [quest({ id: 'a', goals: [{ id: 'g', text: 'x', match: { kind: 'worldEvent' as const, name: 'npc:gans:sand' }, target: 1 }], rewardChoice: true, rewards: [{ kind: 'backzeit', minutes: 30 }, { kind: 'figurePart', part: 'muster:punkte' }, { kind: 'stamp', name: 'x' }] })]],
    ['Bewohner-Quests belohnen nur mit festen Auswahlen aus vorhandenen Währungen', [quest({ id: 'a', goals: [{ id: 'g', text: 'x', match: { kind: 'worldEvent' as const, name: 'npc:gans:sand' }, target: 1 }], rewardChoice: true, rewards: [{ kind: 'backzeit', minutes: 10 }, { kind: 'stamp', name: 'x' }] })]],
    ['Bewohner-Quests belohnen nur mit festen Auswahlen aus vorhandenen Währungen', [quest({ id: 'a', goals: [{ id: 'g', text: 'x', match: { kind: 'worldEvent' as const, name: 'npc:gans:sand' }, target: 1 }], rewards: [{ kind: 'backzeit', minutes: 10 }] })]],
    ['Tages-, Wochen- und Festquests haben ein Fenster und belohnen nur fest mit einem Stempel oder wenig Backzeit', [quest({ id: 'tag:2026-12-19:x' })]],
    ['Tages-, Wochen- und Festquests haben ein Fenster und belohnen nur fest mit einem Stempel oder wenig Backzeit', [quest({ id: 'woche:2026-w51:x', window: { from: 1, until: 2 }, rewards: [{ kind: 'backzeit', minutes: 30 }] })]],
    ['Tages-, Wochen- und Festquests haben ein Fenster und belohnen nur fest mit einem Stempel oder wenig Backzeit', [quest({ id: 'fest:advent-2026:x', window: { from: 1, until: 2 }, rewards: [{ kind: 'figurePart', part: 'hut:muetze' }] })]],
    ['Eigene Quests belohnen nur mit einem festen Stempel oder wenig Backzeit, Kinder nur mit Stempeln', [quest({ id: 'eigen:a', source: 'custom', rewards: [{ kind: 'backzeit', minutes: 30 }], binding: { by: 'teacher', label: 'Von der Lehrkraft' } })]],
    ['Eigene Quests belohnen nur mit einem festen Stempel oder wenig Backzeit, Kinder nur mit Stempeln', [quest({ id: 'eigen:a', source: 'custom', rewards: [{ kind: 'backzeit', minutes: 5 }] })]],
    ['Eigene Quests belohnen nur mit einem festen Stempel oder wenig Backzeit, Kinder nur mit Stempeln', [quest({ id: 'eigen:a', source: 'custom', rewards: [{ kind: 'figurePart', part: 'hut:muetze' }], binding: { by: 'family', label: 'Von zu Hause' } })]],
    ['Eigene Quests belohnen nur mit einem festen Stempel oder wenig Backzeit, Kinder nur mit Stempeln', [quest({ id: 'eigen:a', source: 'custom', rewardChoice: true, rewards: [{ kind: 'stamp', name: 'Goldstern' }, { kind: 'stamp', name: 'Herz' }], binding: { by: 'family', label: 'Von zu Hause' } })]],
    ['Texte machen keinen Druck', [quest({ id: 'a', title: 'Nur noch heute!' })]],
    ['Texte machen keinen Druck', [quest({ id: 'a', text: 'Sonst verlierst du alles.' })]],
    ['Texte machen keinen Druck', [quest({ id: 'a', goals: [{ id: 'g', text: 'Beeil dich', match: { kind: 'familyConfirmed' }, target: 1 }] })]],
  ];

  for (const [name, defs] of bad) {
    it(`schlecht: ${name}`, () => {
      const check = questContractChecks(defs).find((c) => c.name === name);
      expect(check).toBeDefined();
      expect(check!.run).toThrow();
    });
  }

  it('jede Prüfung hat ein schlechtes Beispiel', () => {
    const covered = new Set(bad.map(([n]) => n));
    for (const c of questContractChecks(GOOD)) expect(covered.has(c.name)).toBe(true);
  });
});

describe('Feste Belohnung und Backzeit-Marke (Q2.3)', () => {
  const fixed = quest({ id: 'fest', rewards: [{ kind: 'backzeit', minutes: 15 }] });
  const done = (id: string): QuestState => ({ ...emptyQuestState(), done: { [id]: T } });

  it('eine eingebaute Quest mit einer festen Belohnung wird mit Index 0 abgeholt, nur einmal', () => {
    const first = claimQuestReward(done('fest'), fixed, 0);
    expect(first?.reward).toEqual({ kind: 'backzeit', minutes: 15 });
    expect(first?.state.claimed).toEqual({ fest: 0 });
    expect(claimQuestReward(first!.state, fixed, 0)).toBeNull();
  });

  it('nicht fertig, falscher Index, andere Quelle oder mehrere feste Belohnungen: nichts', () => {
    expect(claimQuestReward(emptyQuestState(), fixed, 0)).toBeNull();
    expect(claimQuestReward(done('fest'), fixed, 1)).toBeNull();
    expect(claimQuestReward(done('fest'), { ...fixed, source: 'herald' }, 0)).toBeNull();
    expect(claimQuestReward(done('fest'), { ...fixed, rewards: [{ kind: 'stamp', name: 'a' }, { kind: 'stamp', name: 'b' }] }, 0)).toBeNull();
  });

  it('paid: bereinigt, früheste Marke beim Zusammenführen, leer bleibt leer', () => {
    expect(sanitizeQuestState({ paid: { a: 5, 'Falsch ID': 6, b: 'x' } }).paid).toEqual({ a: 5 });
    expect(sanitizeQuestState({ paid: {} }).paid).toBeUndefined();
    const a: QuestState = { ...emptyQuestState(), paid: { x: 200 } };
    const b: QuestState = { ...emptyQuestState(), paid: { x: 100, y: 7 } };
    expect(mergeQuestStates(a, b).paid).toEqual({ x: 100, y: 7 });
    expect(mergeQuestStates(b, a)).toEqual(mergeQuestStates(a, b));
    expect(mergeQuestStates(emptyQuestState(), emptyQuestState()).paid).toBeUndefined();
    expect(sameQuestState(a, { ...a })).toBe(true);
    expect(sameQuestState(a, b)).toBe(false);
  });
});

describe('Bewohner-Quests (Welten-Ausbau 3.G)', () => {
  const npcGoal = { id: 'g', text: 'Bring 5 Sand', match: { kind: 'worldEvent' as const, worldId: 'kloetzchenland', name: 'npc:gans:sand' }, target: 1 };
  const choice: QuestDef = {
    ...quest({ id: 'welt:kloetzchenland:x', goals: [npcGoal] }),
    rewardChoice: true,
    rewards: [{ kind: 'backzeit', minutes: 10 }, { kind: 'figurePart', part: 'muster:punkte' }, { kind: 'stamp', name: 'Backstuben-Stempel' }],
  };

  it('erkennt Bewohner-Quests am Ereignis `npc:…`, andere Welt-Quests nicht', () => {
    expect(isResidentQuest(choice)).toBe(true);
    expect(isResidentQuest(quest({ id: 'a', goals: [{ ...npcGoal, match: { kind: 'worldEvent', name: 'mined' } }] }))).toBe(false);
    expect(isResidentQuest({ ...choice, source: 'herald' })).toBe(false);
  });

  it('eine gute Wahl aus drei Arten und ein fester Stempel sind in Ordnung', () => {
    expect(residentRewardProblem(choice)).toBeNull();
    expect(residentRewardProblem({ ...choice, rewardChoice: false, rewards: [{ kind: 'stamp', name: 'Hallo' }] })).toBeNull();
    expect(residentRewardProblem({ ...choice, rewards: undefined })).toBeNull();
    for (const check of questContractChecks([choice])) check.run();
  });

  it('Wahl ist vorher festgelegt: wählen gilt genau einmal, jeder Index der drei geht, Backzeit zählt bis zur Grenze', () => {
    for (let i = 0; i < 3; i += 1) {
      const state = { ...emptyQuestState(), done: { [choice.id]: 5 } };
      const hit = claimQuestReward(state, choice, i);
      expect(hit?.reward).toEqual(choice.rewards![i]);
      expect(claimQuestReward(hit!.state, choice, (i + 1) % 3)).toBeNull();
    }
    expect(claimQuestReward(emptyQuestState(), choice, 0)).toBeNull();
    expect(claimQuestReward({ ...emptyQuestState(), done: { [choice.id]: 5 } }, choice, 3)).toBeNull();
    expect(residentRewardProblem({ ...choice, rewards: [{ kind: 'backzeit', minutes: RESIDENT_BACKZEIT_MAX }, choice.rewards![1]!, choice.rewards![2]!] })).toBeNull();
  });
});
