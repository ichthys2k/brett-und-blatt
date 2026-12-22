import {
  FRENCH_BOTH_AUXILIARIES,
  FRENCH_COMPOUNDS,
  FRENCH_DORMIR,
  FRENCH_DOUBLING,
  FRENCH_ETRE,
  FRENCH_GRAVE,
  FRENCH_H_ASPIRE,
  FRENCH_IRREGULAR,
  FRENCH_NO_AGREEMENT,
  FRENCH_UNSUPPORTED,
  type FrenchIrregular,
} from './frenchVerbs';
import { cell, filled, uniq, WordFormError, type FormCell, type FormDimension, type LanguageForms, type Paradigm, type WordSource } from './paradigm';

/*
 * Formengenerator Französisch: Verben auf -er (mit allen Schreibbesonderheiten), -ir, -re, unregelmäßige als Tabelle (`frenchVerbs.ts`), auch
 * reflexiv; Adjektive (Femininum, Plural) und Substantive (Plural). Was der Generator nicht sicher weiß, meldet er als Fehler; dann gehört
 * die Form ins Feld „Feste Formen“. Apostroph in den Formen ist das typografische „’“ nur in Anzeigen, sonst „'“ – die Prüfung setzt beide gleich.
 */

const TENSES = ['present', 'passe-compose', 'imparfait', 'plus-que-parfait', 'futur', 'futur-compose', 'conditionnel', 'conditionnel-passe', 'subjonctif', 'imperatif', 'participe-passe', 'participe-present'] as const;
type Tense = (typeof TENSES)[number];
const TENSE_LABEL: Readonly<Record<Tense, string>> = {
  present: 'présent',
  'passe-compose': 'passé composé',
  imparfait: 'imparfait',
  'plus-que-parfait': 'plus-que-parfait',
  futur: 'futur simple',
  'futur-compose': 'futur composé',
  conditionnel: 'conditionnel présent',
  'conditionnel-passe': 'conditionnel passé',
  subjonctif: 'subjonctif présent',
  imperatif: 'impératif',
  'participe-passe': 'participe passé',
  'participe-present': 'participe présent',
};
const TENSE_KEY: Readonly<Record<Tense, string>> = { present: 'pr', 'passe-compose': 'pc', imparfait: 'im', 'plus-que-parfait': 'pq', futur: 'fu', 'futur-compose': 'fc', conditionnel: 'co', 'conditionnel-passe': 'cp', subjonctif: 'su', imperatif: 'ip', 'participe-passe': 'pp', 'participe-present': 'ppr' };

const VERB_DIMS: readonly FormDimension[] = [
  { name: 'temps', values: TENSES },
  { name: 'person', values: ['1', '2', '3'] },
  { name: 'numerus', values: ['sg', 'pl'] },
  { name: 'genus', values: ['m', 'f'] },
];

const PERSONS = [
  ['1', 'sg'],
  ['2', 'sg'],
  ['3', 'sg'],
  ['1', 'pl'],
  ['2', 'pl'],
  ['3', 'pl'],
] as const;
const ROW = ['je/j’', 'tu', 'il/elle/on', 'nous', 'vous', 'ils/elles'] as const;

const VOWEL = /^[aeiouyàâäéèêëîïôöûùüœæ]/;
/** Wird vor diesem Wort apostrophiert (j’aime, j’habite, je hurle)? */
export const frenchElides = (word: string, infinitive = word): boolean => VOWEL.test(word) || (/^h/.test(word) && !FRENCH_H_ASPIRE.test(infinitive));

const alternatives = (text: string): string[] => text.split('/');
const map = (forms: readonly string[], f: (x: string) => string): string[] => forms.map(f);

/** Alle einfachen Formen eines Verbs; je Zelle eine Liste gültiger Schreibweisen. */
interface VerbForms {
  present: string[][];
  imperfect: string[][];
  future: string[];
  subjunctive: string[][];
  imperative: string[][] | null;
  participle: string;
  gerund: string;
  errors: Partial<Record<string, string[]>>;
}

const IMPERFECT_ENDS = ['ais', 'ais', 'ait', 'ions', 'iez', 'aient'];
const SUBJ_ENDS = ['e', 'es', 'e', 'ions', 'iez', 'ent'];
const FUTURE_ENDS = ['ai', 'as', 'a', 'ons', 'ez', 'ont'];

const isCompound = (word: string): readonly [string, string] | undefined => FRENCH_COMPOUNDS[word] ?? FRENCH_COMPOUNDS[`se ${word}`];

function irregularForms(v: FrenchIrregular, prefix: string): VerbForms {
  const p = (x: string): string[] => alternatives(x).map((f) => prefix + f);
  const present = v.present.split(' ').map(p);
  const nousStem = present[3]![0]!.replace(/ons$/, '');
  const ilsStem = present[5]![0]!.replace(/ent$/, '');
  const imperfectStem = v.imperfect ? prefix + v.imperfect : nousStem;
  const subjunctive = v.subjunctive ? v.subjunctive.split(' ').map(p) : SUBJ_ENDS.map((e, i) => [(i === 3 || i === 4 ? nousStem : ilsStem) + e]);
  // „ouvre“, „couvre“: Endungen wie -er, der Imperativ verliert das s.
  const imperative = v.imperative === '-' ? null : v.imperative ? v.imperative.split(' ').map(p) : [map(present[1]!, (f) => (/es$/.test(f) ? f.slice(0, -1) : f)), present[3]!, present[4]!];
  return {
    present,
    imperfect: IMPERFECT_ENDS.map((e) => [imperfectStem + e]),
    future: p(v.future),
    subjunctive,
    imperative,
    participle: prefix + v.participle,
    gerund: v.gerund ? prefix + v.gerund : `${nousStem}ant`,
    errors: {},
  };
}

/** Stamm vor stummem e: achèt-, appell-, préfèr-, nettoi- (mehrere Schreibweisen möglich). */
function silentStems(inf: string, stem: string): { silent: string[]; future: string[] } {
  if (/ayer$/.test(inf)) return { silent: [`${stem.slice(0, -1)}i`, stem], future: [`${stem.slice(0, -1)}ier`, `${stem}er`] };
  if (/[ou]yer$/.test(inf)) return { silent: [`${stem.slice(0, -1)}i`], future: [`${stem.slice(0, -1)}ier`] };
  const e = /^(.*)e([bcdfglmnprstv]|vr)$/.exec(stem);
  if (e) {
    const grave = `${e[1]}è${e[2]}`;
    const double = `${stem}${e[2]}`;
    const list = /e[lt]$/.test(stem) ? (FRENCH_DOUBLING.has(inf) ? [double] : FRENCH_GRAVE.has(inf) ? [grave] : [double, grave]) : [grave];
    return { silent: list, future: list.map((s) => `${s}er`) };
  }
  const acute = /^(.*)é([bcdfghjklmnpqrstvwxz]+u?)$/.exec(stem);
  if (acute) {
    const grave = `${acute[1]}è${acute[2]}`;
    return { silent: [grave], future: [inf, `${grave}er`] };
  }
  return { silent: [stem], future: [inf] };
}

function erForms(inf: string): VerbForms {
  const stem = inf.slice(0, -2);
  const { silent, future } = silentStems(inf, stem);
  // mangeons, commençons: vor a und o
  const hard = /g$/.test(stem) ? `${stem}e` : /c$/.test(stem) ? `${stem.slice(0, -1)}ç` : stem;
  const present = [map(silent, (s) => `${s}e`), map(silent, (s) => `${s}es`), map(silent, (s) => `${s}e`), [`${hard}ons`], [`${stem}ez`], map(silent, (s) => `${s}ent`)];
  const wrongStem = silent[0] !== stem && !silent.includes(stem) ? stem : null;
  const errors: Partial<Record<string, string[]>> = {};
  if (wrongStem) ['e', 'es', 'e', '', '', 'ent'].forEach((e, i) => e && (errors[`pr${i}`] = [wrongStem + e]));
  if (hard !== stem) {
    errors.pr3 = [`${stem}ons`];
    for (const i of [0, 1, 2, 5]) errors[`im${i}`] = [stem + IMPERFECT_ENDS[i]!];
    for (const i of [3, 4]) errors[`im${i}`] = [hard + IMPERFECT_ENDS[i]!];
  }
  return {
    present,
    imperfect: IMPERFECT_ENDS.map((e) => [(e.startsWith('a') ? hard : stem) + e]),
    future,
    subjunctive: SUBJ_ENDS.map((e, i) => (i === 3 || i === 4 ? [stem + e] : map(silent, (s) => s + e))),
    imperative: [present[0]!, present[3]!, present[4]!],
    participle: `${stem}é`,
    gerund: `${hard}ant`,
    errors,
  };
}

function plainForms(ends: string, singular: string, plural: string, future: string, participle: string): VerbForms {
  const [a, b, c] = ends.split(' ').map((e) => (e === '-' ? '' : e));
  const present = [[singular + a], [singular + b], [singular + c], [`${plural}ons`], [`${plural}ez`], [`${plural}ent`]];
  return {
    present,
    imperfect: IMPERFECT_ENDS.map((e) => [plural + e]),
    future: [future],
    subjunctive: SUBJ_ENDS.map((e) => [plural + e]),
    imperative: [present[1]!, present[3]!, present[4]!],
    participle,
    gerund: `${plural}ant`,
    errors: {},
  };
}

/** Klasse eines Verbs, wenn sie feststeht. */
function classOf(inf: string): string | null {
  if (FRENCH_IRREGULAR[inf] || isCompound(inf)) return 'verbe-irr';
  if (FRENCH_DORMIR.has(inf)) return 'verbe-dormir';
  if (FRENCH_UNSUPPORTED.test(inf)) return null;
  if (/er$/.test(inf)) return 'verbe-er';
  if (/(?:end|and|ond|erd|ord)re$/.test(inf) && !/prendre$/.test(inf)) return 'verbe-re';
  if (/ir$/.test(inf) && !/(?:oir|enir|ourir|vrir|frir)$/.test(inf)) return 'verbe-ir';
  return null;
}

function verbForms(inf: string, paradigm: string): VerbForms {
  const cls = classOf(inf);
  if (!cls) throw new WordFormError(`„${inf}“: dieses Verb kann der Generator nicht; Paradigma „fest“ mit allen Formen verwenden`);
  if (cls !== paradigm) throw new WordFormError(`„${inf}“ gehört zu ${cls}, nicht zu ${paradigm}`);
  if (cls === 'verbe-er') return erForms(inf);
  if (cls === 'verbe-ir') {
    const s = inf.slice(0, -1);
    const f = plainForms('s s t', s, `${s}ss`, inf, s);
    const plain = s.slice(0, -1);
    f.errors = { pr3: [`${plain}ons`], pr4: [`${plain}ez`], pr5: [`${plain}ent`] };
    return f;
  }
  if (cls === 'verbe-dormir') {
    const s = inf.slice(0, -2);
    const f = plainForms('s s t', s.slice(0, -1), s, inf, `${s}i`);
    f.errors = { pr0: [`${s}is`], pr1: [`${s}is`], pr2: [`${s}it`], pr3: [`${s}issons`], pr4: [`${s}issez`], pr5: [`${s}issent`] };
    return f;
  }
  if (cls === 'verbe-re') {
    const s = inf.slice(0, -2);
    const f = plainForms('s s -', s, s, inf.slice(0, -1), `${s}u`);
    f.errors = { pr2: [`${s}t`] };
    return f;
  }
  const own = FRENCH_IRREGULAR[inf];
  if (own) return irregularForms(own, '');
  const [prefix, base] = isCompound(inf)!;
  // Grundverb nur in Zusammensetzungen: inscrire = ins + (é)crire, apercevoir = aper + (re)cevoir, réduire = ré + (con)duire.
  const part = { crire: ['écrire', 'é'], cevoir: ['recevoir', 're'], duire: ['conduire', 'con'] }[base];
  if (part) {
    const v = FRENCH_IRREGULAR[part[0]!]!;
    const cut = (t: string): string => t.split(' ').map((w) => w.slice(part[1]!.length)).join(' ');
    return irregularForms({ present: cut(v.present), participle: cut(v.participle), future: cut(v.future) }, prefix);
  }
  return irregularForms(FRENCH_IRREGULAR[base]!, prefix);
}

const REFLEXIVE = ['me', 'te', 'se', 'nous', 'vous', 'se'];

function verb(source: WordSource): Paradigm {
  const word = source.word.replace(/[’‘`´]/g, "'").normalize('NFC');
  const reflexive = /^s(?:e |')/.test(word);
  const inf = word.replace(/^s(?:e |')/, '');
  const f = verbForms(inf, source.paradigm);
  const given = source.stems.map((s) => s.trim().toLowerCase()).filter(Boolean);
  const auxGiven = given.find((s) => s === 'être' || s === 'avoir');
  const odd = given.find((s) => s !== 'être' && s !== 'avoir' && s !== word && s !== inf);
  if (odd) throw new WordFormError(`„${word}“: Stammformen dürfen nur das Hilfsverb „avoir“ oder „être“ nennen, nicht „${odd}“`);
  if (reflexive && auxGiven === 'avoir') throw new WordFormError(`„${word}“: reflexive Verben bilden das passé composé mit „être“`);
  const both = FRENCH_BOTH_AUXILIARIES.has(inf) && !reflexive;
  if (inf === 'passer' && !reflexive && !auxGiven) throw new WordFormError('„passer“: Hilfsverb „être“ oder „avoir“ in „Stammformen“ angeben');
  if (!reflexive && auxGiven && !both && (auxGiven === 'être') !== FRENCH_ETRE.has(inf)) throw new WordFormError(`„${word}“ bildet das passé composé mit „${FRENCH_ETRE.has(inf) ? 'être' : 'avoir'}“`);
  const etre = reflexive || (auxGiven ? auxGiven === 'être' : FRENCH_ETRE.has(inf));
  const agrees = etre && !(reflexive && FRENCH_NO_AGREEMENT.has(inf));

  const cells: FormCell[] = [];
  /** Pronomen des reflexiven Verbs vor einer Form. */
  const withPronoun = (i: number, form: string): string => {
    if (!reflexive) return form;
    const p = REFLEXIVE[i]!;
    return /e$/.test(p) && frenchElides(form, form.startsWith('h') ? inf : form) ? `${p.slice(0, -1)}'${form}` : `${p} ${form}`;
  };
  const subject = (i: number, form: string, gender?: 'm' | 'f'): string => {
    if (i === 0) return !reflexive && frenchElides(form, form.startsWith('h') ? inf : form) ? 'j’…' : 'je …';
    if (i === 2) return gender === 'f' ? 'elle …' : gender === 'm' ? 'il …' : 'il/elle …';
    if (i === 5) return gender === 'f' ? 'elles …' : gender === 'm' ? 'ils …' : 'ils/elles …';
    return `${['', 'tu', '', 'nous', 'vous', ''][i]} …`;
  };
  const group = (t: Tense): string => TENSE_LABEL[t];
  const push = (t: Tense, i: number, forms: string[], rest: Partial<FormCell> & { gender?: 'm' | 'f' } = {}): void => {
    const { gender, ...more } = rest;
    const [person, numerus] = PERSONS[i]!;
    const third = i === 2 || i === 5;
    const row = gender && third ? subject(i, '', gender).replace(' …', '') : ROW[i]!;
    const main = forms.map((x) => withPronoun(i, x));
    const que = t === 'subjonctif' ? (third ? 'qu’' : 'que ') : '';
    cells.push(
      cell({
        key: `${TENSE_KEY[t]}-${person}${numerus[0]}${gender && third ? `-${gender}` : ''}`,
        label: `${row}, ${group(t)}`,
        prompt: `${que}${subject(i, main[0]!, gender)}`,
        group: group(t),
        row,
        col: '',
        traits: { temps: t, person, numerus, ...(gender ? { genus: gender } : {}) },
        forms: main,
        ...more,
        ...(more.errors ? { errors: more.errors.map((x) => withPronoun(i, x)) } : {}),
        ...(more.also ? { also: more.also.map((x) => withPronoun(i, x)) } : {}),
      }),
    );
  };
  const infinitiveStem = inf.replace(/(?:er|ir|re)$/, '');
  for (let i = 0; i < 6; i++) push('present', i, f.present[i]!, { errors: f.errors[`pr${i}`] ?? [] });
  const compound = (t: 'passe-compose' | 'plus-que-parfait' | 'conditionnel-passe'): void => {
    const aux = (name: string, i: number): string => (t === 'passe-compose' ? FRENCH_IRREGULAR[name]!.present.split(' ')[i]! : (t === 'conditionnel-passe' ? (name === 'être' ? 'ser' : 'aur') : name === 'être' ? 'ét' : 'av') + IMPERFECT_ENDS[i]!);
    const fem = `${f.participle}e`;
    for (let i = 0; i < 6; i++) {
      const main = aux(etre ? 'être' : 'avoir', i);
      const other = aux(etre ? 'avoir' : 'être', i);
      const plural = i > 2 ? 's' : '';
      const pl = /s$/.test(f.participle) ? '' : plural;
      if (!agrees) {
        push(t, i, [`${main} ${f.participle}`], { errors: [...(both ? [] : [`${other} ${f.participle}`]), `${main} ${f.participle}${pl || 'e'}`], ...(both ? { note: `mit ${etre ? 'être' : 'avoir'}` } : {}) });
        continue;
      }
      const note = both ? `mit être, ` : '';
      const male = `${main} ${f.participle}${pl}`;
      const female = `${main} ${fem}${plural}`;
      const swap = both ? [] : [`${other} ${f.participle}`];
      if (i === 2 || i === 5) {
        const no = plural ? [`${main} ${f.participle}`] : [`${main} ${f.participle}s`];
        push(t, i, [male], { gender: 'm', errors: [female, ...no, ...swap], ...(note ? { note: 'mit être' } : {}) });
        push(t, i, [female], { gender: 'f', errors: [male, `${main} ${fem}${plural ? '' : 's'}`, ...swap], ...(note ? { note: 'mit être' } : {}) });
      } else {
        // vous: eine Person (allé/allée) oder mehrere (allés/allées); gefragt ist die Mehrzahl, männlich.
        push(t, i, [male], { gender: 'm', also: i === 4 ? [female, `${main} ${f.participle}`, `${main} ${fem}`] : [female], errors: [...(plural && i === 3 ? [`${main} ${f.participle}`] : []), ...swap], note: `${note}männlich${i === 4 ? ', mehrere Personen' : ''}` });
      }
    }
  };
  compound('passe-compose');
  for (let i = 0; i < 6; i++) push('imparfait', i, f.imperfect[i]!, { errors: f.errors[`im${i}`] ?? [] });
  compound('plus-que-parfait');
  const naive = inf.replace(/re$/, 'r');
  for (let i = 0; i < 6; i++) push('futur', i, map(f.future, (s) => s + FUTURE_ENDS[i]!), { errors: f.future.includes(naive) ? [`${infinitiveStem}${FUTURE_ENDS[i]}`] : [`${naive}${FUTURE_ENDS[i]}`] });
  FRENCH_IRREGULAR.aller!.present.split(' ').forEach((a, i) => {
    // futur composé: je vais parler, je vais me laver
    const [person, numerus] = PERSONS[i]!;
    cells.push(cell({ key: `fc-${person}${numerus[0]}`, label: `${ROW[i]}, ${group('futur-compose')}`, prompt: i === 0 ? 'je …' : subject(i, a), group: group('futur-compose'), row: ROW[i]!, col: '', traits: { temps: 'futur-compose', person, numerus }, forms: [`${a} ${withPronoun(i, inf)}`], errors: [`${a} ${f.participle}`] }));
  });
  for (let i = 0; i < 6; i++) push('conditionnel', i, map(f.future, (s) => s + IMPERFECT_ENDS[i]!), { errors: f.future.includes(naive) ? [] : [naive + IMPERFECT_ENDS[i]!] });
  compound('conditionnel-passe');
  for (let i = 0; i < 6; i++) push('subjonctif', i, f.subjunctive[i]!);
  if (f.imperative)
    f.imperative.forEach((forms, k) => {
      const i = [1, 3, 4][k]!;
      const [person, numerus] = PERSONS[i]!;
      const who = ['tu', 'nous', 'vous'][k]!;
      const tail = reflexive ? `-${['toi', 'nous', 'vous'][k]}` : '';
      cells.push(cell({ key: `ip-${person}${numerus[0]}`, label: `impératif (${who})`, group: group('imperatif'), row: who, col: '', traits: { temps: 'imperatif', person, numerus }, forms: forms.map((x) => x + tail), errors: k === 0 && /e$|^va$/.test(forms[0]!) ? [`${forms[0]}s${tail}`] : [] }));
    });
  // été, pu, plu und ri sind unveränderlich; dû verliert den Zirkumflex außer im männlichen Singular
  const fixedParticiple = /^(?:été|pu|plu|ri)$/.test(f.participle);
  const pp = (gender: 'm' | 'f', numerus: 'sg' | 'pl'): string => (gender === 'f' ? f.participle.replace(/û$/, 'u') + 'e' : numerus === 'pl' ? f.participle.replace(/û$/, 'u') : f.participle) + (numerus === 'pl' && !(gender === 'm' && /s$/.test(f.participle)) ? 's' : '');
  if (!reflexive) cells.push(cell({ key: 'pp', label: 'participe passé', group: 'Weitere Formen', row: 'participe passé', col: '', traits: { temps: 'participe-passe' }, forms: [f.participle], also: fixedParticiple ? [] : [pp('f', 'sg'), pp('m', 'pl'), pp('f', 'pl')], ...(fixedParticiple ? {} : { note: 'männlich, Singular' }) }));
  if (!reflexive) cells.push(cell({ key: 'ppr', label: 'participe présent', group: 'Weitere Formen', row: 'participe présent', col: '', traits: { temps: 'participe-present' }, forms: [f.gerund] }));
  return { lemma: word, lang: 'fr', dims: VERB_DIMS, cells: filled(cells) };
}

// ---------------------------------------------------------------- Adjektive und Substantive

const FEMININE: Readonly<Record<string, string>> = {
  blanc: 'blanche', franc: 'franche', sec: 'sèche', frais: 'fraîche', public: 'publique', turc: 'turque', grec: 'grecque', long: 'longue', oblong: 'oblongue',
  gentil: 'gentille', nul: 'nulle', bas: 'basse', gros: 'grosse', gras: 'grasse', las: 'lasse', épais: 'épaisse', exprès: 'expresse',
  doux: 'douce', faux: 'fausse', roux: 'rousse', beau: 'belle', nouveau: 'nouvelle', jumeau: 'jumelle', vieux: 'vieille', fou: 'folle', mou: 'molle',
  favori: 'favorite', sot: 'sotte', pâlot: 'pâlotte', malin: 'maligne', bénin: 'bénigne', paysan: 'paysanne', hébreu: 'hébraïque', chic: 'chic', drôle: 'drôle',
  complet: 'complète', incomplet: 'incomplète', concret: 'concrète', discret: 'discrète', indiscret: 'indiscrète', inquiet: 'inquiète', secret: 'secrète', désuet: 'désuète', replet: 'replète', prêt: 'prête',
  andalou: 'andalouse', rigolo: 'rigolote', tiers: 'tierce', traître: 'traîtresse',
};
/** Unveränderliche Adjektive (Farben aus Substantiven, Kurzwörter). */
const INVARIABLE = new Set('marron orange crème super cool chic sympa kaki turquoise bordeaux'.split(' '));
const BEFORE_VOWEL: Readonly<Record<string, string>> = { beau: 'bel', nouveau: 'nouvel', vieux: 'vieil', fou: 'fol', mou: 'mol' };
const PLUS_E_EUR = new Set('meilleur supérieur inférieur extérieur intérieur antérieur postérieur ultérieur majeur mineur'.split(' '));

function feminine(m: string): string {
  if (FEMININE[m]) return FEMININE[m]!;
  if (/teur$/.test(m) && !/(?:men|chan|ache|fla|por)teur$/.test(m)) throw new WordFormError(`„${m}“: Femininum auf -trice oder -teuse? Als feste Form angeben („sg f = …“)`);
  if (/eur$/.test(m)) return PLUS_E_EUR.has(m) ? `${m}e` : m.replace(/eur$/, 'euse');
  if (/c$|g$/.test(m)) throw new WordFormError(`„${m}“: Femininum als feste Form angeben („sg f = …“)`);
  if (/e$/.test(m)) return m;
  if (/gu$/.test(m)) return `${m.slice(0, -1)}uë`;
  if (/er$/.test(m)) return m.replace(/er$/, 'ère');
  if (/f$/.test(m)) return m.replace(/f$/, 've');
  if (/x$/.test(m)) return m.replace(/x$/, 'se');
  if (/(?:en|on|el|eil|et)$/.test(m)) return m + m.slice(-1) + 'e';
  return `${m}e`;
}

const ALS = new Set('banal fatal final natal naval glacial bancal'.split(' '));
function adjectivePlural(m: string): string[] {
  if (/[sx]$/.test(m)) return [m];
  if (/eau$/.test(m)) return [`${m}x`];
  if (m === 'final' || m === 'glacial') return [`${m}s`, `${m.slice(0, -1)}ux`];
  if (/al$/.test(m) && !ALS.has(m)) return [`${m.slice(0, -1)}ux`];
  if (m === 'hébreu') return ['hébreux'];
  return [`${m}s`];
}

const ADJ_DIMS: readonly FormDimension[] = [
  { name: 'numerus', values: ['sg', 'pl'] },
  { name: 'genus', values: ['m', 'f', 'vokal'], fallback: ['m', 'f'] },
];

function adjective(source: WordSource): Paradigm {
  const m = source.word;
  const given = source.stems.filter((s) => s !== m);
  const inv = INVARIABLE.has(m) || source.paradigm === 'adjectif-inv';
  const f = inv ? m : (given[0] ?? feminine(m));
  const mp = inv ? [m] : adjectivePlural(m);
  const fp = inv ? m : `${f}s`;
  if (inv && m === 'sympa') mp.push('sympas');
  const make = (key: string, label: string, numerus: 'sg' | 'pl', genus: string, forms: string[], errors: string[]): FormCell =>
    cell({ key, label, group: 'Adjektiv', row: genus === 'm' ? 'Maskulinum' : genus === 'f' ? 'Femininum' : 'vor Vokal (Maskulinum)', col: numerus === 'sg' ? 'Singular' : 'Plural', traits: { numerus, genus }, forms, errors });
  const cells = [
    make('m-sg', 'Maskulinum Singular', 'sg', 'm', [m], []),
    make('f-sg', 'Femininum Singular', 'sg', 'f', [f], [`${m}e`, `${m}${m.slice(-1)}e`, m]),
    make('m-pl', 'Maskulinum Plural', 'pl', 'm', mp, [`${m}s`, `${m}x`, `${m}es`]),
    make('f-pl', 'Femininum Plural', 'pl', 'f', m === 'sympa' ? ['sympa', 'sympas'] : [fp], [`${m}es`, f, `${f}x`]),
  ];
  if (BEFORE_VOWEL[m]) cells.push(make('m-v', 'Maskulinum Singular vor Vokal oder stummem h', 'sg', 'vokal', [BEFORE_VOWEL[m]!], []));
  return { lemma: m, lang: 'fr', dims: ADJ_DIMS, cells };
}

const NOUN_PLURAL: Readonly<Record<string, string>> = { œil: 'yeux', oeil: 'yeux', ciel: 'cieux', monsieur: 'messieurs', madame: 'mesdames', mademoiselle: 'mesdemoiselles', bonhomme: 'bonshommes', gentilhomme: 'gentilshommes' };
const OU_X = new Set('bijou caillou chou genou hibou joujou pou'.split(' '));
const AIL_AUX = new Set('travail corail émail vitrail bail soupirail vantail'.split(' '));
const AL_S = new Set('bal carnaval festival régal récital chacal cérémonial choral aval'.split(' '));
const U_S = new Set('pneu bleu landau sarrau émeu lieu-poisson'.split(' '));

export function frenchPlural(n: string): string {
  if (NOUN_PLURAL[n]) return NOUN_PLURAL[n]!;
  if (/[\s-]/.test(n)) throw new WordFormError(`„${n}“: Plural zusammengesetzter Substantive als feste Form angeben („pl = …“)`);
  if (/[sxz]$/.test(n)) return n;
  if (U_S.has(n)) return `${n}s`;
  if (/(?:au|eu|œu)$/.test(n)) return `${n}x`;
  if (OU_X.has(n)) return `${n}x`;
  if (AIL_AUX.has(n)) return n.replace(/ail$/, 'aux');
  if (/al$/.test(n) && !AL_S.has(n)) return n.replace(/al$/, 'aux');
  return `${n}s`;
}

function noun(source: WordSource): Paradigm {
  const n = source.word;
  const plural = frenchPlural(n);
  const mk = (key: string, label: string, numerus: string, form: string, errors: string[]): FormCell => cell({ key, label, group: 'Substantiv', row: label, col: '', traits: { numerus }, forms: [form], errors });
  return { lemma: n, lang: 'fr', dims: [{ name: 'numerus', values: ['sg', 'pl'] }], cells: [mk('sg', 'Singular', 'sg', n, []), mk('pl', 'Plural', 'pl', plural, uniq([`${n}s`, `${n}x`, n.replace(/(?:al|ail)$/, 'aux'), `${n}es`, n.replace(/l$/, 'ls')]))] };
}

export const FRENCH: LanguageForms = {
  code: 'fr',
  name: 'Französisch',
  paradigms: {
    'verbe-er': 'regelmäßig auf -er, auch manger, commencer, acheter, appeler, préférer, payer, nettoyer: parler',
    'verbe-ir': 'auf -ir mit -iss-: finir',
    'verbe-dormir': 'auf -ir ohne -iss-: partir, sortir, dormir, servir, sentir, mentir',
    'verbe-re': 'regelmäßig auf -dre: attendre',
    'verbe-irr': 'eingebaute unregelmäßige Verben und ihre Zusammensetzungen: être, avoir, aller, venir, devenir …',
    adjectif: 'Adjektiv: petit; Femininum bei Bedarf in „Stammformen“',
    'adjectif-inv': 'unveränderliches Adjektiv: marron',
    nom: 'Substantiv, nur Plural: cheval',
  },
  aliases: [
    [/plus-que-parfait/g, 'plus-que-parfait'],
    [/passe compose/g, 'passe-compose'],
    [/futur compose/g, 'futur-compose'],
    [/futur simple/g, 'futur'],
    [/conditionnel passe/g, 'conditionnel-passe'],
    [/conditionnel present/g, 'conditionnel'],
    [/subjonctif present/g, 'subjonctif'],
    [/participe passe/g, 'participe-passe'],
    [/participe present/g, 'participe-present'],
    [/\bpraesens\b/g, 'present'],
    [/ je /g, ' 1sg '],
    [/ tu /g, ' 2sg '],
    [/ nous /g, ' 1pl '],
    [/ vous /g, ' 2pl '],
    [/\bsingular\b/g, 'sg'],
    [/\bplural\b/g, 'pl'],
    [/\bmaskulinum\b/g, 'm'],
    [/\bfemininum\b/g, 'f'],
  ],
  build(source) {
    if (source.paradigm.startsWith('verbe-')) return verb(source);
    if (source.paradigm.startsWith('adjectif')) return adjective(source);
    return noun(source);
  },
};
