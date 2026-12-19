import { describe, expect, it } from 'vitest';
import { HOME_QUEST_PREFIX, HOME_TEMPLATES, applyQuestEvent, claimQuestReward, customProblem, emptyQuestState, homeQuestDef, homeQuestFromOffer, homeQuestIdOf, questContractChecks, type HomeQuestOffer } from '../src';

const offer: HomeQuestOffer = { id: 'tisch-decken', tpl: 'bestaetigt', n: 1, title: 'Tisch decken', text: 'Deckst du heute den Abendtisch?', from: 'Mama', reward: 'backzeit:10', coop: false };

describe('Quests von zu Hause', () => {
  it('werden aus dem Angebot zu einer gekennzeichneten Quest mit source family', () => {
    const quest = homeQuestFromOffer(offer)!;
    expect(quest).toMatchObject({ by: 'family', from: 'Mama', reward: { kind: 'backzeit', minutes: 10 } });
    const def = homeQuestDef(quest);
    expect(def).toMatchObject({ id: 'heim:tisch-decken', source: 'family', giver: 'Von zu Hause (Mama)', binding: { by: 'family' } });
    expect(homeQuestIdOf(def.id)).toBe('tisch-decken');
    expect(homeQuestIdOf('eigen:abc')).toBeNull();
    expect(HOME_QUEST_PREFIX).toBe('heim');
  });

  it('halten dieselben Grenzen wie eigene Quests (Belohnung, Druck, Adressen, Soll)', () => {
    expect(homeQuestFromOffer({ ...offer, reward: 'backzeit:30' })).toBeNull();
    expect(homeQuestFromOffer({ ...offer, reward: 'stempel:Goldmünze' })).toBeNull();
    expect(homeQuestFromOffer({ ...offer, reward: 'gold:5' })).toBeNull();
    expect(homeQuestFromOffer({ ...offer, text: 'Beeil dich, sonst verlierst du' })).toBeNull();
    expect(homeQuestFromOffer({ ...offer, title: 'Mail an a@b.de' })).toBeNull();
    expect(homeQuestFromOffer({ ...offer, tpl: 'gibtsnicht' })).toBeNull();
    expect(homeQuestFromOffer({ ...offer, n: 2 })).toBeNull(); // Bestätigen kennt nur Soll 1
    expect(homeQuestFromOffer({ ...offer, reward: '' })).not.toBeNull();
    expect(homeQuestFromOffer({ ...offer, tpl: 'partien', n: 5, coop: true, reward: 'stempel:Goldstern' })).toMatchObject({ coop: 'family' });
  });

  it('die Vorlage „bestaetigt“ gibt es nur von zu Hause', () => {
    expect(HOME_TEMPLATES.map((t) => t.id)).toEqual(['bestaetigt']);
    const quest = homeQuestFromOffer(offer)!;
    expect(customProblem({ ...quest, by: 'teacher' })).toMatch(/nur für Quests von zu Hause/);
    expect(customProblem({ ...quest, by: 'child', reward: undefined })).toMatch(/nur für Quests von zu Hause/);
  });

  it('gelten als erledigt, wenn die Eltern bestätigen (familyConfirmed nur für diese Quest)', () => {
    const def = homeQuestDef(homeQuestFromOffer(offer)!);
    const other = homeQuestDef(homeQuestFromOffer({ ...offer, id: 'zimmer-aufraeumen', title: 'Zimmer aufräumen' })!);
    const start = emptyQuestState();
    expect(applyQuestEvent(start, [def, other], { kind: 'gameFinished', at: 1, gameId: 'tic-tac-toe', mode: 'solo', outcome: 'win', rated: false }).completed).toEqual([]);
    const result = applyQuestEvent(start, [def, other], { kind: 'familyConfirmed', at: 5, questId: def.id });
    expect(result.completed).toEqual([def.id]);
    expect(result.state.done).toEqual({ [def.id]: 5 });
    // Und die Belohnung (feste Backzeit) lässt sich abholen, genau einmal.
    const claim = claimQuestReward(result.state, def, 0)!;
    expect(claim.reward).toEqual({ kind: 'backzeit', minutes: 10 });
    expect(claimQuestReward(claim.state, def, 0)).toBeNull();
  });

  it('bestehen die Vertragsprüfungen der Quests (kein Druck, keine Wahl, kein Zufall)', () => {
    const defs = [offer, { ...offer, id: 'familie-spielt', tpl: 'partien', n: 5, coop: true, reward: 'stempel:Goldstern' }, { ...offer, id: 'ohne-lohn', reward: '' }].map((o) => homeQuestDef(homeQuestFromOffer(o)!));
    for (const check of questContractChecks(defs)) check.run();
    // Eine Quest „von zu Hause“ ohne heim:-Kennung oder ohne Kennzeichnung fällt durch.
    const bad = { ...defs[0]!, id: 'eigen:tisch-decken' };
    expect(() => questContractChecks([bad]).forEach((c) => c.run())).toThrow();
    const unbound = { ...defs[0]! };
    delete unbound.binding;
    expect(() => questContractChecks([unbound]).forEach((c) => c.run())).toThrow();
  });
});
