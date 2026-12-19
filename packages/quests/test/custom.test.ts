import { describe, expect, it } from 'vitest';
import {
  CUSTOM_BACKZEIT_MAX,
  CUSTOM_ENCODED_MAX,
  CUSTOM_STAMPS,
  CUSTOM_TEMPLATES,
  applyQuestEvent,
  claimQuestReward,
  coopSum,
  customContractChecks,
  customDefProblem,
  customLabel,
  customProblem,
  customQuestDef,
  customShareProblem,
  decodeCustomQuest,
  emptyQuestState,
  encodeCustomQuest,
  freeTextProblem,
  mergeContributions,
  questContractChecks,
  cleanFreeText,
  type CustomQuest,
} from '../src';

const base: CustomQuest = { v: 1, id: 'abc-123', tpl: 'partien', n: 3, title: 'Drei Runden', by: 'family' };
const samples: CustomQuest[] = [
  base,
  { ...base, id: 'lehrer-1', by: 'teacher', from: 'Frau Meier', text: 'Spielt zusammen in der Pause.', reward: { kind: 'backzeit', minutes: 10 }, coop: 'class', n: 30 },
  { ...base, id: 'kind-1', by: 'child', title: 'Meine Quest', reward: { kind: 'stamp', name: 'Goldstern' } },
  { ...base, id: 'fam-coop', by: 'family', coop: 'family', n: 12, reward: { kind: 'stamp', name: 'Herz' } },
  ...CUSTOM_TEMPLATES.map((t, i): CustomQuest => ({ v: 1, id: `vorlage-${i + 100}`, tpl: t.id, n: t.suggest, title: t.title, by: 'teacher' })),
];

describe('Eigene Quests (Q6)', () => {
  for (const check of customContractChecks(samples)) it(check.name, check.run);

  it('baut die Quest aus der Vorlage mit Kennzeichnung', () => {
    const def = customQuestDef({ ...base, by: 'teacher', from: 'Frau Meier' });
    expect(def).toMatchObject({ id: 'eigen:abc-123', source: 'custom', binding: { by: 'teacher', label: 'Von der Lehrkraft (Frau Meier)' }, goals: [{ id: 'ziel', target: 3, text: 'Spiele 3 Partien zu Ende' }] });
    expect(customQuestDef({ ...base, by: 'child' }).binding).toBeUndefined();
    expect(customLabel({ by: 'child' })).toBe('Von einem Kind');
    expect(customQuestDef({ ...base, n: 1 }).goals[0]!.text).toBe('Spiele 1 Partie zu Ende');
    expect(customQuestDef({ ...base, coop: 'family', by: 'family' }, 'koop:x').id).toBe('koop:x:abc-123');
  });

  it('zählt wie jede Quest und zahlt eine feste Belohnung genau einmal', () => {
    const def = customQuestDef({ ...base, reward: { kind: 'stamp', name: 'Sonne' } });
    let state = emptyQuestState();
    for (let i = 0; i < 3; i++) state = applyQuestEvent(state, [def], { kind: 'gameFinished', at: i, gameId: 'g', mode: 'solo', outcome: 'loss', rated: false }).state;
    expect(state.done[def.id]).toBeDefined();
    const claimed = claimQuestReward(state, def, 0)!;
    expect(claimed.reward).toEqual({ kind: 'stamp', name: 'Sonne' });
    expect(claimQuestReward(claimed.state, def, 0)).toBeNull();
  });

  it('Kinder vergeben nur Stempel aus der Liste', () => {
    expect(customProblem({ ...base, by: 'child', reward: { kind: 'backzeit', minutes: 5 } })).toMatch(/Kinder/);
    expect(customProblem({ ...base, by: 'child', reward: { kind: 'stamp', name: 'Goldstern' } })).toBeNull();
    expect(customProblem({ ...base, reward: { kind: 'stamp', name: 'Eigener Name' } })).toMatch(/Liste/);
    expect(customProblem({ ...base, reward: { kind: 'backzeit', minutes: CUSTOM_BACKZEIT_MAX + 5 } })).toMatch(/Backzeit/);
    expect(customProblem({ ...base, reward: { kind: 'backzeit', minutes: 7 } })).toMatch(/Backzeit/);
    for (const name of CUSTOM_STAMPS) expect(customProblem({ ...base, reward: { kind: 'stamp', name } })).toBeNull();
  });

  it('lehnt Gruppen ohne passenden Absender ab', () => {
    expect(customProblem({ ...base, by: 'child', coop: 'family' })).not.toBeNull();
    expect(customProblem({ ...base, by: 'family', coop: 'class' })).not.toBeNull();
    expect(customProblem({ ...base, by: 'teacher', coop: 'family' })).not.toBeNull();
  });

  it('begrenzt Soll und Länge des Freitexts', () => {
    expect(customProblem({ ...base, n: 0 })).not.toBeNull();
    expect(customProblem({ ...base, n: 1000 })).not.toBeNull();
    expect(customProblem({ ...base, tpl: 'vielfalt', n: 1 })).not.toBeNull();
    expect(customProblem({ ...base, tpl: 'gibtsnicht' })).not.toBeNull();
    expect(customProblem({ ...base, title: 'x'.repeat(41) })).not.toBeNull();
    expect(customProblem({ ...base, title: '' })).not.toBeNull();
    expect(customProblem({ ...base, text: 'x'.repeat(121) })).not.toBeNull();
    expect(customProblem({ ...base, from: 'x'.repeat(25) })).not.toBeNull();
    expect(customProblem({ ...base, title: 'a  b' })).not.toBeNull();
  });

  it('lässt keine Adressen, Nummern, Tags und Druckwörter im Freitext zu', () => {
    for (const bad of ['Schreib an mia@example.com', 'Besuche www.beispiel.de', 'https://x.y', 'Ruf 0171 1234567 an', '<b>fett</b>', 'Nur noch heute!', 'Du verlierst sonst', 'Beeil dich']) {
      expect(freeTextProblem(bad), bad).not.toBeNull();
      expect(customProblem({ ...base, text: bad }), bad).not.toBeNull();
      expect(customProblem({ ...base, title: bad.slice(0, 40) }), bad).not.toBeNull();
      expect(customProblem({ ...base, from: bad.slice(0, 24) }), bad).not.toBeNull();
    }
    for (const fine of ['Drei Partien Schach', 'Klasse 6b, Kapitel 3', 'Bis zum 24.12. Spaß haben']) expect(freeTextProblem(fine), fine).toBeNull();
    expect(cleanFreeText('  a \n\t b\u0000 ', 20)).toBe('a b');
  });

  it('teilt als Text und liest ihn nur, wenn er gültig ist', () => {
    for (const q of samples) {
      const code = encodeCustomQuest(q, q.coop === 'class');
      if (code === null) {
        expect(customShareProblem(q), q.id).not.toBeNull();
        continue;
      }
      expect(code.startsWith('1q~')).toBe(true);
      expect(code.length).toBeLessThanOrEqual(CUSTOM_ENCODED_MAX);
      expect(code).toMatch(/^[A-Za-z0-9~_.-]+$/);
      expect(decodeCustomQuest(code)).toEqual(q);
    }
    expect(encodeCustomQuest({ ...base, n: 0 })).toBeNull();
    expect(decodeCustomQuest('1q~kaputt')).toBeNull();
    expect(decodeCustomQuest('1~abc')).toBeNull();
    expect(decodeCustomQuest('1q~' + 'A'.repeat(CUSTOM_ENCODED_MAX))).toBeNull();
    // Ein gefälschter Text mit verbotener Belohnung (Kind vergibt Backzeit) wird nicht gelesen.
    const forged = '1q~' + btoa(JSON.stringify({ i: 'abc-123', p: 'partien', n: 3, t: 'x', b: 'c', r: ['b', 15] })).replace(/=+$/, '');
    expect(decodeCustomQuest(forged)).toBeNull();
    const evil = '1q~' + btoa(JSON.stringify({ i: 'abc-123', p: 'partien', n: 3, t: 'mail@x.de', b: 't' })).replace(/=+$/, '');
    expect(decodeCustomQuest(evil)).toBeNull();
  });

  it('Quests von Kindern mit eigenem Text bleiben auf dem Gerät, die der Vorlage lassen sich teilen', () => {
    const own: CustomQuest = { ...base, by: 'child', title: 'Meine Quest' };
    expect(encodeCustomQuest(own)).toBeNull();
    expect(customShareProblem(own)).toMatch(/Gerät/);
    expect(customShareProblem({ ...own, title: 'Spielt eine Runde' })).toBeNull();
    expect(customShareProblem({ ...own, title: 'Spielt eine Runde', from: 'Mia' })).not.toBeNull();
    expect(customShareProblem({ ...own, title: 'Spielt eine Runde', text: 'hallo' })).not.toBeNull();
    const code = encodeCustomQuest({ ...own, title: 'Spielt eine Runde' })!;
    expect(decodeCustomQuest(code)?.by).toBe('child');
    // Ein gefälschter Text eines Kindes mit eigenem Titel wird nicht gelesen.
    const forged = '1q~' + btoa(JSON.stringify({ i: 'abc-123', p: 'partien', n: 3, t: 'Schreib mir', b: 'c' })).replace(/=+$/, '');
    expect(decodeCustomQuest(forged)).toBeNull();
    // Gemeinsame Quests der Klasse gehen nur über den Server, nie als Link.
    const coop: CustomQuest = { ...base, by: 'teacher', coop: 'class', n: 10 };
    expect(encodeCustomQuest(coop)).toBeNull();
    expect(decodeCustomQuest(encodeCustomQuest(coop, true)!)).toEqual(coop);
  });

  it('passt auch der längste erlaubte Text in den Teilcode', () => {
    const longest: CustomQuest = { ...base, by: 'teacher', title: 'ä'.repeat(40), text: 'ö'.repeat(120), from: 'ü'.repeat(24), reward: { kind: 'stamp', name: 'Daumen hoch' }, coop: 'class' };
    expect(customProblem(longest)).toBeNull();
    expect(encodeCustomQuest(longest, true)).not.toBeNull();
    expect(encodeCustomQuest({ ...longest, coop: undefined, by: 'family' })).not.toBeNull();
  });

  it('die Vertragsprüfung findet verbotene Definitionen', () => {
    const def = customQuestDef({ ...base, reward: { kind: 'stamp', name: 'Sonne' } });
    expect(customDefProblem(def)).toBeNull();
    expect(customDefProblem({ ...def, rewards: [{ kind: 'figurePart', part: 'hut:pirat' }] })).toMatch(/Teile/);
    expect(customDefProblem({ ...def, rewards: [{ kind: 'backzeit', minutes: 30 }] })).toMatch(/Backzeit/);
    expect(customDefProblem({ ...def, rewards: [{ kind: 'stamp', name: 'a' }, { kind: 'stamp', name: 'b' }] })).toMatch(/eine/);
    expect(customDefProblem({ ...def, rewardChoice: true })).toMatch(/Wahl/);
    expect(customDefProblem({ ...def, window: { until: 5 } })).toMatch(/Fenster/);
    const child = customQuestDef({ ...base, by: 'child' });
    expect(customDefProblem({ ...child, rewards: [{ kind: 'backzeit', minutes: 5 }] })).toMatch(/Kinder/);
    expect(() => questContractChecks([{ ...def, rewards: [{ kind: 'backzeit', minutes: 30 }] }]).forEach((c) => c.run())).toThrow();
    expect(() => questContractChecks([{ ...def, text: 'Nur noch heute' }]).forEach((c) => c.run())).toThrow();
  });
});

describe('Gemeinsames Ziel (Q6)', () => {
  it('summiert Beiträge ohne Namen und deckelt am Soll', () => {
    expect(coopSum([3, 4, 5], 30)).toBe(12);
    expect(coopSum([20, 20], 30)).toBe(30);
    expect(coopSum([-4, Number.NaN, 2.9], 10)).toBe(2);
    expect(coopSum([], 5)).toBe(0);
  });

  it('führt Beiträge zusammen: Maximum je Quelle, kommutativ, idempotent, wächst nur', () => {
    const a = { x: 3, y: 5 };
    const b = { x: 7, z: 1 };
    expect(mergeContributions(a, b)).toEqual({ x: 7, y: 5, z: 1 });
    expect(mergeContributions(b, a)).toEqual(mergeContributions(a, b));
    expect(mergeContributions(a, a)).toEqual(a);
    expect(mergeContributions(mergeContributions(a, b), a)).toEqual(mergeContributions(a, b));
  });
});
