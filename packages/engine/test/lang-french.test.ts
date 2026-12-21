import { describe, expect, it } from 'vitest';
import { buildParadigm, frenchElides, type Paradigm } from '../src/lang';

/* Formengenerator Französisch (#2006). */

const P = (paradigm: string, word: string, stems = ''): Paradigm => buildParadigm({ language: 'fr', paradigm, word, stems });
const forms = (p: Paradigm, temps: string): string => p.cells.filter((c) => c.traits.temps === temps).map((c) => c.forms[0]).join(' | ');
const line = (paradigm: string, word: string): string => P(paradigm, word).cells.map((c) => c.forms.join('/')).join(' ');

describe('Französisch: regelmäßige Verben und Schreibbesonderheiten', () => {
  const table: [string, string, string, string][] = [
    ['verbe-er', 'parler', 'present', 'parle | parles | parle | parlons | parlez | parlent'],
    ['verbe-er', 'manger', 'present', 'mange | manges | mange | mangeons | mangez | mangent'],
    ['verbe-er', 'manger', 'imparfait', 'mangeais | mangeais | mangeait | mangions | mangiez | mangeaient'],
    ['verbe-er', 'commencer', 'present', 'commence | commences | commence | commençons | commencez | commencent'],
    ['verbe-er', 'acheter', 'present', 'achète | achètes | achète | achetons | achetez | achètent'],
    ['verbe-er', 'acheter', 'futur', 'achèterai | achèteras | achètera | achèterons | achèterez | achèteront'],
    ['verbe-er', 'appeler', 'present', 'appelle | appelles | appelle | appelons | appelez | appellent'],
    ['verbe-er', 'jeter', 'present', 'jette | jettes | jette | jetons | jetez | jettent'],
    ['verbe-er', 'préférer', 'present', 'préfère | préfères | préfère | préférons | préférez | préfèrent'],
    ['verbe-er', 'nettoyer', 'present', 'nettoie | nettoies | nettoie | nettoyons | nettoyez | nettoient'],
    ['verbe-irr', 'envoyer', 'futur', 'enverrai | enverras | enverra | enverrons | enverrez | enverront'],
    ['verbe-ir', 'finir', 'present', 'finis | finis | finit | finissons | finissez | finissent'],
    ['verbe-ir', 'finir', 'subjonctif', 'finisse | finisses | finisse | finissions | finissiez | finissent'],
    ['verbe-dormir', 'dormir', 'present', 'dors | dors | dort | dormons | dormez | dorment'],
    ['verbe-re', 'attendre', 'present', 'attends | attends | attend | attendons | attendez | attendent'],
    ['verbe-re', 'attendre', 'conditionnel', 'attendrais | attendrais | attendrait | attendrions | attendriez | attendraient'],
  ];
  for (const [paradigm, word, temps, right] of table) it(`${word}: ${temps}`, () => expect(forms(P(paradigm, word), temps)).toBe(right));

  it('passé composé: avoir ohne, être mit Angleichung', () => {
    expect(forms(P('verbe-er', 'parler'), 'passe-compose')).toBe('ai parlé | as parlé | a parlé | avons parlé | avez parlé | ont parlé');
    expect(forms(P('verbe-er', 'arriver'), 'passe-compose')).toBe('suis arrivé | es arrivé | est arrivé | est arrivée | sommes arrivés | êtes arrivés | sont arrivés | sont arrivées');
    expect(forms(P('verbe-er', 'parler'), 'conditionnel-passe')).toBe('aurais parlé | aurais parlé | aurait parlé | aurions parlé | auriez parlé | auraient parlé');
    expect(forms(P('verbe-irr', 'venir'), 'conditionnel-passe')).toBe('serais venu | serais venu | serait venu | serait venue | serions venus | seriez venus | seraient venus | seraient venues');
    expect(forms(P('verbe-irr', 'venir'), 'plus-que-parfait')).toContain('étais venu');
    expect(forms(P('verbe-er', 'se laver'), 'present')).toBe('me lave | te laves | se lave | nous lavons | vous lavez | se lavent');
    expect(forms(P('verbe-er', 'se laver'), 'imperatif')).toBe('lave-toi | lavons-nous | lavez-vous');
  });

  it('impératif der -er-Verben ohne -s', () => {
    expect(forms(P('verbe-er', 'parler'), 'imperatif')).toBe('parle | parlons | parlez');
    expect(forms(P('verbe-irr', 'aller'), 'imperatif')).toBe('va | allons | allez');
  });

  it('Elision: j’ vor Vokal, die Lücke zeigt es', () => {
    expect(frenchElides('aime')).toBe(true);
    expect(frenchElides('parle')).toBe(false);
    const prompt = P('verbe-er', 'aimer').cells.find((c) => c.key === 'pr-1s')!.prompt;
    expect(prompt).toContain('j’');
  });
});

describe('Französisch: unregelmäßige Verben', () => {
  const present: Record<string, string> = {
    être: 'suis | es | est | sommes | êtes | sont',
    avoir: 'ai | as | a | avons | avez | ont',
    aller: 'vais | vas | va | allons | allez | vont',
    faire: 'fais | fais | fait | faisons | faites | font',
    pouvoir: 'peux | peux | peut | pouvons | pouvez | peuvent',
    vouloir: 'veux | veux | veut | voulons | voulez | veulent',
    devoir: 'dois | dois | doit | devons | devez | doivent',
    savoir: 'sais | sais | sait | savons | savez | savent',
    venir: 'viens | viens | vient | venons | venez | viennent',
    prendre: 'prends | prends | prend | prenons | prenez | prennent',
    mettre: 'mets | mets | met | mettons | mettez | mettent',
    dire: 'dis | dis | dit | disons | dites | disent',
    voir: 'vois | vois | voit | voyons | voyez | voient',
    lire: 'lis | lis | lit | lisons | lisez | lisent',
    écrire: 'écris | écris | écrit | écrivons | écrivez | écrivent',
    boire: 'bois | bois | boit | buvons | buvez | boivent',
    connaître: 'connais | connais | connaît | connaissons | connaissez | connaissent',
    croire: 'crois | crois | croit | croyons | croyez | croient',
    ouvrir: 'ouvre | ouvres | ouvre | ouvrons | ouvrez | ouvrent',
    recevoir: 'reçois | reçois | reçoit | recevons | recevez | reçoivent',
  };
  const future: Record<string, string> = { être: 'serai', avoir: 'aurai', aller: 'irai', faire: 'ferai', pouvoir: 'pourrai', vouloir: 'voudrai', devoir: 'devrai', savoir: 'saurai', venir: 'viendrai', voir: 'verrai', recevoir: 'recevrai', boire: 'boirai' };
  const participle: Record<string, string> = { être: 'été', avoir: 'eu', faire: 'fait', pouvoir: 'pu', vouloir: 'voulu', devoir: 'dû', savoir: 'su', venir: 'venu', prendre: 'pris', mettre: 'mis', dire: 'dit', voir: 'vu', lire: 'lu', écrire: 'écrit', boire: 'bu', connaître: 'connu', croire: 'cru', ouvrir: 'ouvert', recevoir: 'reçu' };
  const subjunctive: Record<string, string> = { être: 'sois', avoir: 'aie', aller: 'aille', faire: 'fasse', pouvoir: 'puisse', vouloir: 'veuille', savoir: 'sache', venir: 'vienne', prendre: 'prenne' };
  for (const [verb, right] of Object.entries(present)) it(`${verb}: présent`, () => expect(forms(P('verbe-irr', verb), 'present')).toBe(right));
  it('futur, participe passé und subjonctif', () => {
    for (const [v, f] of Object.entries(future)) expect(forms(P('verbe-irr', v), 'futur').split(' | ')[0], v).toBe(f);
    for (const [v, f] of Object.entries(participle)) expect(forms(P('verbe-irr', v), 'participe-passe'), v).toBe(f);
    for (const [v, f] of Object.entries(subjunctive)) expect(forms(P('verbe-irr', v), 'subjonctif').split(' | ')[0], v).toBe(f);
  });
  it('été ist unveränderlich, dû verliert den Zirkumflex', () => {
    const pp = (v: string) => P('verbe-irr', v).cells.find((c) => c.key === 'pp')!;
    expect(pp('être').also).toBeUndefined();
    expect(pp('devoir').also).toEqual(['due', 'dus', 'dues']);
  });
});

describe('Französisch: Adjektive und Substantive', () => {
  const adjectives: Record<string, string> = {
    petit: 'petit petite petits petites', heureux: 'heureux heureuse heureux heureuses', blanc: 'blanc blanche blancs blanches', actif: 'actif active actifs actives', cher: 'cher chère chers chères',
    italien: 'italien italienne italiens italiennes', national: 'national nationale nationaux nationales', rouge: 'rouge rouge rouges rouges', beau: 'beau belle beaux belles bel', vieux: 'vieux vieille vieux vieilles vieil',
    long: 'long longue longs longues', gentil: 'gentil gentille gentils gentilles', gris: 'gris grise gris grises',
  };
  for (const [w, right] of Object.entries(adjectives)) it(w, () => expect(line('adjectif', w)).toBe(right));
  it('Plural mit Ausnahmen', () => {
    const plural = (w: string) => P('nom', w).cells.at(-1)!.forms[0];
    expect(['cheval', 'œil', 'cadeau', 'jeu', 'bras', 'bijou', 'travail', 'trou', 'journal', 'bal', 'pneu', 'chat'].map(plural)).toEqual(['chevaux', 'yeux', 'cadeaux', 'jeux', 'bras', 'bijoux', 'travaux', 'trous', 'journaux', 'bals', 'pneus', 'chats']);
  });
});
