import { LATIN_IRREGULAR, LATIN_PERSONAL, LATIN_PRONOUNS, LATIN_QUIS, LATIN_REFLEXIVE, type LatinIrregular } from './latinTables';
import { cell, filled, WordFormError, type FormCell, type FormDimension, type LanguageForms, type Paradigm, type WordSource } from './paradigm';

/*
 * Formengenerator Latein (ohne Längenzeichen): Substantive aller Deklinationen aus Nominativ, Genitiv und Genus, Adjektive, Pronomen,
 * Verben aller Konjugationen samt Deponentien aus den Stammformen und die unregelmäßigen Verben als Tabelle (`latinTables.ts`).
 * Jede Klasse prüft, ob die Stammformen zu ihr passen, statt eine falsche Tabelle zu liefern.
 */

const CASES = ['nominativ', 'genitiv', 'dativ', 'akkusativ', 'ablativ'] as const;
const CASE_LABEL: Readonly<Record<string, string>> = { nominativ: 'Nominativ', genitiv: 'Genitiv', dativ: 'Dativ', akkusativ: 'Akkusativ', ablativ: 'Ablativ', vokativ: 'Vokativ' };
const CASE_KEY: Readonly<Record<string, string>> = { nominativ: 'nom', genitiv: 'gen', dativ: 'dat', akkusativ: 'akk', ablativ: 'abl', vokativ: 'vok' };
const NUMBER_LABEL = { sg: 'Singular', pl: 'Plural' } as const;
const GENDER_LABEL = { m: 'Maskulinum', f: 'Femininum', n: 'Neutrum' } as const;
type Gender = keyof typeof GENDER_LABEL;
type Num = keyof typeof NUMBER_LABEL;

const NOUN_DIMS: readonly FormDimension[] = [
  { name: 'kasus', values: [...CASES, 'vokativ'], fallback: CASES },
  { name: 'numerus', values: ['sg', 'pl'] },
];
const ADJ_DIMS: readonly FormDimension[] = [...NOUN_DIMS, { name: 'genus', values: ['m', 'f', 'n'] }];

/** Formen je Kasus; mehrere trennt „/“, seltene stehen nach „~“. */
type CaseForms = Partial<Record<(typeof CASES)[number] | 'vokativ', string>>;

const splitForms = (text: string): { forms: string[]; also: string[] } => {
  const [main = '', rare = ''] = text.split('~');
  const list = (t: string) => t.split('/').map((f) => f.trim().replace(/_/g, ' ')).filter((f) => f && f !== '-');
  return { forms: list(main), also: list(rare) };
};

function caseCells(byNumber: Partial<Record<Num, CaseForms>>, gender?: Gender, errors: Partial<Record<string, string[]>> = {}): FormCell[] {
  const out: FormCell[] = [];
  for (const num of ['sg', 'pl'] as const) {
    const table = byNumber[num];
    if (!table) continue;
    for (const k of [...CASES, 'vokativ'] as const) {
      if (table[k] === undefined) continue;
      const { forms, also } = splitForms(table[k]!);
      const genderText = gender ? ` ${GENDER_LABEL[gender]}` : '';
      out.push(
        cell({
          key: `${CASE_KEY[k]}-${num}${gender ? `-${gender}` : ''}`,
          label: `${CASE_LABEL[k]} ${NUMBER_LABEL[num]}${genderText}`,
          group: gender ? GENDER_LABEL[gender] : 'Deklination',
          row: CASE_LABEL[k]!,
          col: NUMBER_LABEL[num],
          traits: { kasus: k, numerus: num, ...(gender ? { genus: gender } : {}) },
          forms,
          also,
          errors: errors[`${CASE_KEY[k]}-${num}`] ?? [],
        }),
      );
    }
  }
  return filled(out);
}

const fiveCases = (text: string): CaseForms => {
  const parts = text.split(' ');
  return Object.fromEntries(CASES.map((k, i) => [k, parts[i]!])) as CaseForms;
};

const VOWEL_END = /[aeiou]$/;

/** Kasusendungen einer Deklination im Plural bzw. Singular ab Stamm; Neutra: Nominativ = Akkusativ. */
function noun(source: WordSource): Paradigm {
  const [nom, gen, genderRaw, numberRaw] = source.stems;
  const where = `„${source.word}“`;
  if (!nom || !gen || !genderRaw) throw new WordFormError(`${where}: Stammformen „Nominativ, Genitiv, Genus“ angeben, z. B. „rex, regis, m“`);
  const gender = genderRaw.trim().toLowerCase()[0] as Gender;
  if (!(gender in GENDER_LABEL)) throw new WordFormError(`${where}: Genus m, f oder n, nicht „${genderRaw}“`);
  const limit = numberRaw?.trim().toLowerCase();
  if (limit && limit !== 'sg' && limit !== 'pl') throw new WordFormError(`${where}: vierte Angabe nur „sg“ (nur Singular) oder „pl“ (nur Plural)`);
  const kind = source.paradigm.replace(/^nomen-/, '');
  const neuter = gender === 'n';
  const bad = (expected: string): never => {
    throw new WordFormError(`${where}: Genitiv „${gen}“ passt nicht zu ${source.paradigm} (erwartet ${expected})`);
  };
  /** Stamm und ob das Wort nur im Plural steht (Genitiv Plural angegeben). */
  const stemOf = (sgEnd: string, plEnds: readonly string[], expected: string): { stem: string; pluralOnly: boolean } => {
    // Der Genitiv Plural zählt zuerst: „-arum“ kann kein Singular sein.
    for (const end of plEnds) if (gen.endsWith(end) && gen.length > end.length) return { stem: gen.slice(0, -end.length), pluralOnly: true };
    if (gen.endsWith(sgEnd) && gen.length > sgEnd.length) return { stem: gen.slice(0, -sgEnd.length), pluralOnly: false };
    return bad(expected);
  };
  let sg: CaseForms = {};
  let pl: CaseForms = {};
  let pluralOnly = false;
  const errors: Partial<Record<string, string[]>> = {};
  const expectNom = (ok: boolean, expected: string): void => {
    if (!ok) throw new WordFormError(`${where}: Nominativ „${nom}“ passt nicht zu ${source.paradigm} (erwartet ${expected})`);
  };
  if (source.word === 'domus') {
    if (kind !== 'u') throw new WordFormError('„domus“: Paradigma nomen-u angeben (die Mischformen sind eingebaut)');
    sg = { nominativ: 'domus', genitiv: 'domus', dativ: 'domui', akkusativ: 'domum', ablativ: 'domo' };
    pl = { nominativ: 'domus', genitiv: 'domorum/domuum', dativ: 'domibus', akkusativ: 'domos~domus', ablativ: 'domibus' };
  } else if (source.word === 'vis') {
    sg = { nominativ: 'vis', akkusativ: 'vim', ablativ: 'vi' };
    pl = { nominativ: 'vires', genitiv: 'virium', dativ: 'viribus', akkusativ: 'vires~viris', ablativ: 'viribus' };
  } else if (source.word === 'deus') {
    sg = { nominativ: 'deus', genitiv: 'dei', dativ: 'deo', akkusativ: 'deum', ablativ: 'deo' };
    pl = { nominativ: 'dei/di~dii', genitiv: 'deorum~deum', dativ: 'deis/dis~diis', akkusativ: 'deos', ablativ: 'deis/dis~diis' };
  } else if (kind === 'a') {
    const r = stemOf('ae', ['arum'], 'Endung -ae, bei Pluralwörtern -arum');
    const s = r.stem;
    pluralOnly = r.pluralOnly;
    expectNom(nom === (pluralOnly ? `${s}ae` : `${s}a`), pluralOnly ? '-ae' : '-a');
    sg = { nominativ: `${s}a`, genitiv: `${s}ae`, dativ: `${s}ae`, akkusativ: `${s}am`, ablativ: `${s}a` };
    const dat = source.word === 'dea' || source.word === 'filia' ? `${s}abus` : `${s}is`;
    pl = { nominativ: `${s}ae`, genitiv: `${s}arum`, dativ: dat, akkusativ: `${s}as`, ablativ: dat };
    errors['gen-pl'] = [`${s}orum`];
    errors['akk-pl'] = [`${s}os`];
  } else if (kind === 'o') {
    const r = stemOf('i', ['orum'], 'Endung -i, bei Pluralwörtern -orum');
    const s = r.stem;
    pluralOnly = r.pluralOnly;
    // Neutra auf -us (vulgus) gehen nur im Singular; ihr Akkusativ ist gleich dem Nominativ.
    expectNom(pluralOnly ? nom === (neuter ? `${s}a` : `${s}i`) : neuter ? nom === `${s}um` || nom === `${s}us` : nom === `${s}us` || (/r$/.test(nom) && /r$/.test(s)), pluralOnly ? (neuter ? '-a' : '-i') : neuter ? '-um' : '-us oder -er/-ir');
    const vocative = nom === `${s}us` && !neuter ? { vokativ: s.endsWith('i') ? s : `${s}e` } : {};
    sg = { nominativ: nom, genitiv: s.endsWith('i') ? `${s}i~${s}` : `${s}i`, dativ: `${s}o`, akkusativ: neuter ? nom : `${s}um`, ablativ: `${s}o`, ...vocative };
    pl = { nominativ: neuter ? `${s}a` : `${s}i`, genitiv: `${s}orum`, dativ: `${s}is`, akkusativ: neuter ? `${s}a` : `${s}os`, ablativ: `${s}is` };
    if (neuter) {
      errors['nom-pl'] = [`${s}i`, `${s}ae`];
      errors['akk-pl'] = [`${s}os`, `${s}as`];
    } else if (s !== nom.replace(/us$/, '') && nom.endsWith('er')) for (const [key, end] of [['gen-sg', 'i'], ['dat-sg', 'o'], ['akk-sg', 'um'], ['nom-pl', 'i'], ['akk-pl', 'os']] as const) errors[key] = [`${nom}${end}`];
  } else if (kind === 'kons' || kind === 'misch' || kind === 'i') {
    const iStem = kind !== 'kons';
    // „-um“ als Genitiv Plural nur bei Wörtern, deren Nominativ ein Plural ist (parentes, parentum; moenia, moenium).
    const looksPlural = neuter ? nom.endsWith('a') : nom.endsWith('es');
    const r = stemOf('is', looksPlural ? (iStem ? ['ium'] : ['um']) : [], iStem ? 'Endung -is, bei Pluralwörtern -ium' : 'Endung -is, bei Pluralwörtern -um');
    const s = r.stem;
    pluralOnly = r.pluralOnly;
    if (pluralOnly) expectNom(nom === (neuter ? (iStem && kind === 'i' ? `${s}ia` : nom) : `${s}es`), neuter ? '-a' : '-es');
    const plNeuter = kind === 'i' ? `${s}ia` : `${s}a`;
    const accSg = kind === 'i' ? `${s}im~${s}em` : `${s}em`;
    sg = { nominativ: nom, genitiv: `${s}is`, dativ: `${s}i`, akkusativ: neuter ? nom : accSg, ablativ: kind === 'i' ? `${s}i` : `${s}e` };
    const nomPl = neuter ? (pluralOnly ? nom : plNeuter) : `${s}es`;
    pl = { nominativ: nomPl, genitiv: iStem ? `${s}ium` : `${s}um`, dativ: `${s}ibus`, akkusativ: neuter ? nomPl : iStem ? `${s}es~${s}is` : `${s}es`, ablativ: `${s}ibus` };
    errors['gen-pl'] = [iStem ? `${s}um` : `${s}ium`, `${s}orum`];
    errors['dat-pl'] = [`${s}is`];
    errors['abl-sg'] = [`${s}o`];
    if (neuter) {
      errors['akk-sg'] = [`${s}em`];
      errors['nom-pl'] = [`${s}es`];
      errors['akk-pl'] = [`${s}es`, `${s}os`];
    }
  } else if (kind === 'u') {
    if (!gen.endsWith('us')) bad('Endung -us');
    const s = gen.slice(0, -2);
    expectNom(nom === (neuter ? `${s}u` : `${s}us`), neuter ? '-u' : '-us');
    sg = neuter
      ? { nominativ: `${s}u`, genitiv: `${s}us`, dativ: `${s}u~${s}ui`, akkusativ: `${s}u`, ablativ: `${s}u` }
      : { nominativ: `${s}us`, genitiv: `${s}us`, dativ: `${s}ui~${s}u`, akkusativ: `${s}um`, ablativ: `${s}u` };
    pl = neuter
      ? { nominativ: `${s}ua`, genitiv: `${s}uum`, dativ: `${s}ibus`, akkusativ: `${s}ua`, ablativ: `${s}ibus` }
      : { nominativ: `${s}us`, genitiv: `${s}uum`, dativ: `${s}ibus`, akkusativ: `${s}us`, ablativ: `${s}ibus` };
    errors['gen-sg'] = [`${s}i`];
    errors['nom-pl'] = [`${s}i`];
    errors['gen-pl'] = [`${s}orum`, `${s}um`];
    errors['akk-pl'] = [`${s}os`];
  } else {
    if (!gen.endsWith('ei')) bad('Endung -ei');
    const s = gen.slice(0, -2);
    expectNom(nom === `${s}es` && !neuter, '-es');
    sg = { nominativ: nom, genitiv: `${s}ei`, dativ: `${s}ei`, akkusativ: `${s}em`, ablativ: `${s}e` };
    pl = { nominativ: `${s}es`, genitiv: `${s}erum`, dativ: `${s}ebus`, akkusativ: `${s}es`, ablativ: `${s}ebus` };
    errors['gen-sg'] = [`${s}is`];
    errors['abl-pl'] = [`${s}ibus`];
    errors['gen-pl'] = [`${s}orum`];
  }
  const showSg = !pluralOnly && limit !== 'pl';
  const showPl = limit !== 'sg';
  if (pluralOnly && limit === 'sg') throw new WordFormError(`${where}: Genitiv Plural angegeben, aber nur Singular verlangt`);
  if (nom.endsWith('us') && neuter && kind === 'o' && limit !== 'sg') throw new WordFormError(`${where}: Neutra auf -us (o-Deklination) nur im Singular, vierte Angabe „sg“ ergänzen`);
  if (VOWEL_END.test(nom) && kind === 'kons' && !neuter && !/o$/.test(nom)) throw new WordFormError(`${where}: Nominativ „${nom}“ passt nicht zur 3. Deklination`);
  return { lemma: nom, lang: 'la', dims: NOUN_DIMS, cells: caseCells({ ...(showSg ? { sg } : {}), ...(showPl ? { pl } : {}) }, undefined, errors) };
}

function genderCells(tables: Readonly<Record<Gender, Partial<Record<Num, CaseForms>>>>): FormCell[] {
  return (['m', 'f', 'n'] as const).flatMap((g) => caseCells(tables[g], g));
}

const aoPlural = (s: string): Record<Gender, CaseForms> => ({
  m: { nominativ: `${s}i`, genitiv: `${s}orum`, dativ: `${s}is`, akkusativ: `${s}os`, ablativ: `${s}is` },
  f: { nominativ: `${s}ae`, genitiv: `${s}arum`, dativ: `${s}is`, akkusativ: `${s}as`, ablativ: `${s}is` },
  n: { nominativ: `${s}a`, genitiv: `${s}orum`, dativ: `${s}is`, akkusativ: `${s}a`, ablativ: `${s}is` },
});

function adjective(source: WordSource): Paradigm {
  const { stems, paradigm, word } = source;
  const where = `„${word}“`;
  const make = (cells: FormCell[]): Paradigm => ({ lemma: stems[0]!, lang: 'la', dims: ADJ_DIMS, cells });
  if (paradigm === 'adj-ao' || paradigm === 'adj-pron') {
    const [m, f, n] = stems;
    if (!m || !f || !n) throw new WordFormError(`${where}: drei Formen angeben, z. B. „bonus, bona, bonum“`);
    const s = f.slice(0, -1);
    const pron = paradigm === 'adj-pron';
    if (!f.endsWith('a') || !(n === `${s}um` || (pron && n === `${s}ud`)) || !(m === `${s}us` || m.endsWith('er'))) throw new WordFormError(`${where}: „${stems.join(', ')}“ passt nicht zu ${paradigm} (-us/-er, -a, -um)`);
    const pl = aoPlural(s);
    const gen = !pron ? null : s === 'ali' ? 'alterius~alius' : `${s}ius`;
    const dat = `${s}i`;
    const vocative = m === `${s}us` && !pron ? { vokativ: s === 'me' ? 'mi' : `${s}e` } : {};
    return make(
      genderCells({
        m: { sg: { nominativ: m, genitiv: gen ?? `${s}i`, dativ: pron ? dat : `${s}o`, akkusativ: `${s}um`, ablativ: `${s}o`, ...vocative }, pl: pl.m },
        f: { sg: { nominativ: f, genitiv: gen ?? `${s}ae`, dativ: pron ? dat : `${s}ae`, akkusativ: `${s}am`, ablativ: `${s}a` }, pl: pl.f },
        n: { sg: { nominativ: n, genitiv: gen ?? `${s}i`, dativ: pron ? dat : `${s}o`, akkusativ: n, ablativ: `${s}o` }, pl: pl.n },
      }),
    );
  }
  // 3. Deklination: drei-, zwei- (Nominativ m/f, Nominativ n) oder einendig (Nominativ, Genitiv), Partizip Präsens und Komparativ.
  const [a, b, c] = stems;
  if (!a || !b) throw new WordFormError(`${where}: „acer, acris, acre“, „fortis, forte“ oder „felix, felicis“ angeben`);
  let s: string;
  let nom: Record<Gender, string>;
  if (paradigm === 'adj-komparativ') {
    if (!a.endsWith('ior') || b !== `${a.slice(0, -2)}us`) throw new WordFormError(`${where}: Komparativ als „fortior, fortius“ angeben`);
    s = a;
    nom = { m: a, f: a, n: b };
  } else if (c) {
    if (paradigm !== 'adj-3' || !b.endsWith('is') || c !== `${b.slice(0, -2)}e` || !a.endsWith('er')) throw new WordFormError(`${where}: dreiendig als „acer, acris, acre“ angeben`);
    s = b.slice(0, -2);
    nom = { m: a, f: b, n: c };
  } else if (paradigm === 'adj-3' && a.endsWith('is') && b === `${a.slice(0, -2)}e`) {
    s = a.slice(0, -2);
    nom = { m: a, f: a, n: b };
  } else {
    if (!b.endsWith('is')) throw new WordFormError(`${where}: zweiendig als „fortis, forte“, einendig als „felix, felicis“ angeben`);
    s = b.slice(0, -2);
    nom = { m: a, f: a, n: a };
  }
  if (paradigm === 'adj-ppa' && !/ns$/.test(a)) throw new WordFormError(`${where}: Partizip Präsens als „laudans, laudantis“ angeben`);
  const cons = paradigm === 'adj-kons' || paradigm === 'adj-komparativ';
  const abl = paradigm === 'adj-ppa' ? `${s}e/${s}i` : cons ? `${s}e` : `${s}i`;
  const one = (g: Gender): Partial<Record<Num, CaseForms>> => {
    const nomPl = g === 'n' ? (cons ? `${s}a` : `${s}ia`) : `${s}es`;
    return {
      sg: { nominativ: nom[g], genitiv: `${s}is`, dativ: `${s}i`, akkusativ: g === 'n' ? nom.n : `${s}em`, ablativ: abl },
      pl: { nominativ: nomPl, genitiv: cons ? `${s}um` : `${s}ium`, dativ: `${s}ibus`, akkusativ: g === 'n' ? nomPl : cons ? nomPl : `${s}es~${s}is`, ablativ: `${s}ibus` },
    };
  };
  return make(genderCells({ m: one('m'), f: one('f'), n: one('n') }));
}

function pronoun(source: WordSource): Paradigm {
  const word = source.word;
  const personal = LATIN_PERSONAL[word];
  if (personal) return { lemma: word, lang: 'la', dims: NOUN_DIMS, cells: caseCells({ ...(personal.sg ? { sg: fiveCases(personal.sg) } : {}), ...(personal.pl ? { pl: fiveCases(personal.pl) } : {}) }) };
  if (word === 'se' || word === 'sui') {
    // Singular und Plural sind gleich: eine Tabelle ohne Numerus.
    const cells = caseCells({ sg: fiveCases(LATIN_REFLEXIVE) }).map((c) => ({ ...c, key: c.key.replace('-sg', ''), label: c.label.replace(' Singular', ''), col: '', traits: { kasus: c.traits.kasus! } }));
    return { lemma: word, lang: 'la', dims: [NOUN_DIMS[0]!], cells };
  }
  if (word === 'quis' || word === 'quid') {
    const mk = (text: string, name: string, key: string): FormCell[] => caseCells({ sg: fiveCases(text) }).map((c) => ({ ...c, key: `${c.key}-${key}`, label: `${c.label.replace(' Singular', '')} (${name})`, group: name, col: '', traits: { kasus: c.traits.kasus!, genus: key } }));
    return { lemma: word, lang: 'la', dims: [NOUN_DIMS[0]!, { name: 'genus', values: ['person', 'sache'] }], cells: [...mk(LATIN_QUIS.person, 'Person: wer?', 'person'), ...mk(LATIN_QUIS.sache, 'Sache: was?', 'sache')] };
  }
  const table = LATIN_PRONOUNS[word];
  if (!table) throw new WordFormError(`„${word}“: kein eingebautes Pronomen (${[...Object.keys(LATIN_PERSONAL), 'se', 'quis', ...Object.keys(LATIN_PRONOUNS)].join(', ')}); sonst Paradigma „fest“`);
  const g = (k: Gender) => ({ sg: fiveCases(table[k][0]), pl: fiveCases(table[k][1]) });
  return { lemma: word, lang: 'la', dims: ADJ_DIMS, cells: genderCells({ m: g('m'), f: g('f'), n: g('n') }) };
}

// ---------------------------------------------------------------- Verben

const TENSES = { pr: 'praesens', im: 'imperfekt', f1: 'futur1', pf: 'perfekt', pq: 'plusquamperfekt', f2: 'futur2' } as const;
const TENSE_LABEL: Readonly<Record<string, string>> = { pr: 'Präsens', im: 'Imperfekt', f1: 'Futur I', pf: 'Perfekt', pq: 'Plusquamperfekt', f2: 'Futur II' };
const MOOD = { i: 'indikativ', k: 'konjunktiv' } as const;
const MOOD_LABEL = { i: 'Indikativ', k: 'Konjunktiv' } as const;
const VOICE_LABEL = { a: 'Aktiv', p: 'Passiv' } as const;
type Tense = keyof typeof TENSES;
type Mood = keyof typeof MOOD;
type Voice = keyof typeof VOICE_LABEL;

const VERB_DIMS: readonly FormDimension[] = [
  { name: 'tempus', values: Object.values(TENSES) },
  { name: 'modus', values: ['indikativ', 'konjunktiv', 'imperativ', 'infinitiv', 'partizip', 'gerundium', 'gerundivum'], fallback: ['indikativ'] },
  { name: 'genus-verbi', values: ['aktiv', 'passiv'], fallback: ['aktiv'] },
  { name: 'person', values: ['1', '2', '3'] },
  { name: 'numerus', values: ['sg', 'pl'] },
];

const ACT = ['m', 's', 't', 'mus', 'tis', 'nt'];
const PASS = ['r', 'ris', 'tur', 'mur', 'mini', 'ntur'];
const PERSONS = ['1s', '2s', '3s', '1p', '2p', '3p'] as const;

const add = (stem: string, ends: readonly string[]): string[] => ends.map((e) => stem + e);
const words = (text: string): string[] => text.split(' ').map((w) => (w === '-' ? '' : w.replace(/_/g, ' ')));

const ESSE = LATIN_IRREGULAR.esse!.rows;

/** Unregelmäßige Partizipien Futur Aktiv. */
const FUTURE_PARTICIPLES: Readonly<Record<string, string>> = { mori: 'moriturus', nasci: 'nasciturus', oriri: 'oriturus', iuvare: 'iuvaturus', ferre: 'laturus', frui: 'fruiturus', parere: 'pariturus' };

type VerbClass = 'a' | 'e' | 'kons' | 'kurz-i' | 'i';

interface VerbParts {
  rows: Record<string, string[]>;
  imperative?: [string, string];
  infinitive: string;
  infinitivePassive?: string;
  present?: [string, string];
  gerundStem?: string;
}

/** Klasse aus Infinitiv und 1. Person Singular, z. B. capere, capio → kurz-i. */
function verbClass(inf: string, first: string): { cls: VerbClass; stem: string; deponent: boolean } | null {
  const deponent = first.endsWith('or') && /i$/.test(inf);
  const f = deponent ? first.slice(0, -1) : first;
  if (!f.endsWith('o')) return null;
  if (deponent) {
    if (inf.endsWith('ari')) return f === `${inf.slice(0, -3)}o` ? { cls: 'a', stem: inf.slice(0, -3), deponent } : null;
    if (inf.endsWith('eri') && f === `${inf.slice(0, -3)}eo`) return { cls: 'e', stem: inf.slice(0, -3), deponent };
    if (inf.endsWith('iri') && f === `${inf.slice(0, -3)}io`) return { cls: 'i', stem: inf.slice(0, -3), deponent };
    const stem = inf.slice(0, -1);
    return f === `${stem}io` ? { cls: 'kurz-i', stem, deponent } : f === `${stem}o` ? { cls: 'kons', stem, deponent } : null;
  }
  const stem = inf.slice(0, -3);
  if (inf.endsWith('are')) return f === `${stem}o` ? { cls: 'a', stem, deponent } : null;
  if (inf.endsWith('ire')) return f === `${stem}io` ? { cls: 'i', stem, deponent } : null;
  if (!inf.endsWith('ere')) return null;
  if (f === `${stem}eo`) return { cls: 'e', stem, deponent };
  if (f === `${stem}io`) return { cls: 'kurz-i', stem, deponent };
  return f === `${stem}o` ? { cls: 'kons', stem, deponent } : null;
}

function presentSystem(cls: VerbClass, s: string): VerbParts {
  const present: Record<VerbClass, [string[], string[]]> = {
    a: [words('o as at amus atis ant'), words('or aris atur amur amini antur')],
    e: [words('eo es et emus etis ent'), words('eor eris etur emur emini entur')],
    kons: [words('o is it imus itis unt'), words('or eris itur imur imini untur')],
    'kurz-i': [words('io is it imus itis iunt'), words('ior eris itur imur imini iuntur')],
    i: [words('io is it imus itis iunt'), words('ior iris itur imur imini iuntur')],
  };
  const imperfect = { a: 'aba', e: 'eba', kons: 'eba', 'kurz-i': 'ieba', i: 'ieba' }[cls];
  const long = cls === 'a' || cls === 'e';
  const linking = cls === 'kurz-i' || cls === 'i' ? 'i' : '';
  const theme = { a: 'a', e: 'e', kons: 'e', 'kurz-i': 'e', i: 'i' }[cls];
  const activeInf = `${s}${theme}re`;
  const futureA = long ? add(`${s}${theme}b`, ['o', 'is', 'it', 'imus', 'itis', 'unt']) : add(s + linking, ['am', 'es', 'et', 'emus', 'etis', 'ent']);
  const futureP = long ? add(`${s}${theme}b`, ['or', 'eris', 'itur', 'imur', 'imini', 'untur']) : add(s + linking, ['ar', 'eris', 'etur', 'emur', 'emini', 'entur']);
  const subj = { a: 'e', e: 'ea', kons: 'a', 'kurz-i': 'ia', i: 'ia' }[cls];
  const nd = { a: 'and', e: 'end', kons: 'end', 'kurz-i': 'iend', i: 'iend' }[cls];
  const part = nd.slice(0, -1); // an, en, ien
  return {
    rows: {
      'pr-i-a': add(s, present[cls][0]),
      'pr-i-p': add(s, present[cls][1]),
      'im-i-a': add(s + imperfect, ACT),
      'im-i-p': add(s + imperfect, PASS),
      'f1-i-a': futureA,
      'f1-i-p': futureP,
      'pr-k-a': add(s + subj, ACT),
      'pr-k-p': add(s + subj, PASS),
      'im-k-a': add(activeInf, ACT),
      'im-k-p': add(activeInf, PASS),
    },
    imperative: [activeInf.slice(0, -2), `${s}${cls === 'kons' || cls === 'kurz-i' ? 'i' : theme}te`],
    infinitive: activeInf,
    infinitivePassive: cls === 'kons' || cls === 'kurz-i' ? `${s}i` : `${s}${theme}ri`,
    present: [`${s}${part}s`, `${s}${part}tis`],
    gerundStem: s + nd,
  };
}

function verb(source: WordSource): Paradigm {
  const where = `„${source.word}“`;
  let [inf = '', first = '', perf = '-', ppp = '-'] = source.stems;
  let irregular: LatinIrregular | undefined;
  let prefix = '';
  if (source.paradigm === 'verb-unreg') {
    // Eingebaute Verben und ihre Komposita (abesse, transire, afferre): Die Vorsilbe steht vor der 1. Person Singular.
    const own = LATIN_IRREGULAR[source.word];
    if (own) {
      irregular = own;
      [inf, first, perf, ppp] = own.stems;
    } else {
      const base = source.word.endsWith('esse') ? 'esse' : source.word.endsWith('ferre') ? 'ferre' : source.word.endsWith('ire') ? 'ire' : null;
      irregular = base ? LATIN_IRREGULAR[base] : undefined;
      const baseFirst = irregular?.stems[1] ?? '';
      if (!base || !irregular || !first.endsWith(baseFirst) || source.stems.length < 3) throw new WordFormError(`${where}: unregelmäßig sind ${Object.keys(LATIN_IRREGULAR).join(', ')} und Komposita von esse, ire, ferre mit Stammformen (z. B. „adesse, adsum, adfui, -“)`);
      prefix = inf.slice(0, -base.length);
      if (base !== 'esse' ? first !== prefix + baseFirst : !(first === prefix + baseFirst || prefix === 'prod' || prefix === 'inter')) throw new WordFormError(`${where}: „${inf}“ und „${first}“ passen nicht zusammen`);
    }
  } else if (source.stems.length < 3) throw new WordFormError(`${where}: Stammformen „Infinitiv, 1. Person Singular, Perfekt, PPP“ angeben (fehlende als „-“), z. B. „mittere, mitto, misi, missum“`);

  let parts: VerbParts;
  let deponent = false;
  if (irregular) {
    // prodesse: „prod-“ vor Vokal, „pro-“ vor Konsonant (prosum, profui).
    const join = (form: string): string => (form ? form.split(' ').map((w) => (prefix === 'prod' && !/^e/.test(w) ? `pro${w}` : prefix + w)).join(' ') : '');
    const rows: Record<string, string[]> = {};
    for (const [key, text] of Object.entries(irregular.rows)) rows[/-p$/.test(key) ? key : `${key}-a`] = words(text).map(join);
    parts = {
      rows,
      infinitive: inf,
      ...(irregular.imperative ? { imperative: [join(irregular.imperative[0]), join(irregular.imperative[1])] as [string, string] } : {}),
      ...(irregular.infinitivePassive ? { infinitivePassive: join(irregular.infinitivePassive) } : {}),
      ...(irregular.present ? { present: [join(irregular.present[0]), join(irregular.present[1])] as [string, string] } : {}),
      ...(irregular.gerundStem ? { gerundStem: join(irregular.gerundStem) } : {}),
    };
    deponent = source.word === 'fieri';
  } else {
    const found = verbClass(inf, first);
    const expected = source.paradigm.replace(/^verb-/, '');
    if (!found) throw new WordFormError(`${where}: „${inf}, ${first}“ passt zu keiner Konjugation`);
    if (found.cls !== expected) throw new WordFormError(`${where}: „${inf}, ${first}“ gehört zu verb-${found.cls}, nicht zu ${source.paradigm}`);
    deponent = found.deponent;
    parts = presentSystem(found.cls, found.stem);
    // Kurze Imperative: dic, duc, fac (auch Komposita von dicere und ducere).
    if (/dicere$/.test(inf) || /ducere$/.test(inf)) parts.imperative![0] = parts.imperative![0].slice(0, -1);
    if (inf === 'facere') {
      parts.imperative![0] = 'fac';
      const fio = LATIN_IRREGULAR.fieri!;
      for (const [key, text] of Object.entries(fio.rows)) parts.rows[`${key}-p`] = words(text);
      parts.infinitivePassive = 'fieri';
    }
    // oriri mischt die Konjugationen: orior, oreris, oritur.
    if (inf === 'oriri') parts.rows['pr-i-p']![1] = 'oreris';
    if (inf === 'scire') parts.imperative = ['scito', 'scitote'];
    if (deponent) {
      // Deponens: passive Endungen, aktive Bedeutung; der Imperativ Singular sieht aus wie ein aktiver Infinitiv.
      const rows: Record<string, string[]> = {};
      for (const [key, forms] of Object.entries(parts.rows)) if (key.endsWith('-p')) rows[key.replace(/-p$/, '-a')] = forms;
      parts = { ...parts, rows, imperative: [parts.infinitive, rows['pr-i-a']![4]!], infinitive: inf };
      delete parts.infinitivePassive;
    }
  }

  // Perfekt: „laudavi“ (Aktiv), „hortatus sum“ (Deponens und Semideponens) oder fehlend.
  const participlePerfect = / sum$/.test(perf) ? perf.replace(/ sum$/, '') : null;
  if (deponent && perf !== '-' && !participlePerfect) throw new WordFormError(`${where}: Deponens mit Perfekt „-us sum“ angeben, z. B. „hortari, hortor, hortatus sum“`);
  if (!participlePerfect && perf !== '-' && !/i$/.test(perf)) throw new WordFormError(`${where}: Perfekt in der 1. Person Singular angeben („laudavi“), nicht „${perf}“`);
  if (participlePerfect && !/us$/.test(participlePerfect)) throw new WordFormError(`${where}: Perfekt „${perf}“ endet nicht auf -us sum`);
  if (ppp !== '-' && !/(um|us)$/.test(ppp)) throw new WordFormError(`${where}: PPP auf -um oder -us angeben, nicht „${ppp}“`);
  // victurus, casurus: nur Partizip Futur; ire und Komposita bilden kein persönliches Passiv.
  const goes = !!irregular && irregular === LATIN_IRREGULAR.ire;
  const futureOnly = goes || (/ur(us|um)$/.test(ppp) && ppp !== '-');
  const pppStem = participlePerfect ? participlePerfect.slice(0, -2) : ppp !== '-' && !futureOnly ? ppp.slice(0, -2) : null;
  const semi = !!participlePerfect && !deponent;
  // Semideponens (gaudere, gavisus sum): aktive Formen im Präsensstamm, passive nur im Perfekt.
  if (semi) {
    for (const key of Object.keys(parts.rows)) if (key.endsWith('-p')) delete parts.rows[key];
    delete parts.infinitivePassive;
  }
  const noVoice = deponent || semi || (!!irregular && !irregular.present?.[1].endsWith('euntis') && !irregular.infinitivePassive);
  const also: Record<string, string[][]> = {};
  if (perf !== '-' && !participlePerfect) {
    const p = perf.slice(0, -1);
    // ire und Komposita: ii, isti, iit … isse; ungekürzte Formen mit -ii- gelten auch.
    const contracted = p.endsWith('i') && irregular ? p.slice(0, -1) : null;
    parts.rows['pf-i-a'] = add(p, ['i', 'isti', 'it', 'imus', 'istis', 'erunt']);
    also['pf-i-a'] = [[], [], [], [], [], [`${p}ere`]];
    parts.rows['pq-i-a'] = add(p, ['eram', 'eras', 'erat', 'eramus', 'eratis', 'erant']);
    parts.rows['f2-i-a'] = add(p, ['ero', 'eris', 'erit', 'erimus', 'eritis', 'erint']);
    parts.rows['pf-k-a'] = add(p, ['erim', 'eris', 'erit', 'erimus', 'eritis', 'erint']);
    parts.rows['pq-k-a'] = add(p, ['issem', 'isses', 'isset', 'issemus', 'issetis', 'issent']);
    if (contracted !== null) {
      also['pf-i-a'] = [[], [`${p}isti`], [], [], [`${p}istis`], [`${p}ere`]];
      parts.rows['pf-i-a']![1] = `${contracted}isti`;
      parts.rows['pf-i-a']![4] = `${contracted}istis`;
      also['pq-k-a'] = parts.rows['pq-k-a']!.map((f) => [f]);
      parts.rows['pq-k-a'] = add(contracted, ['issem', 'isses', 'isset', 'issemus', 'issetis', 'issent']);
    }
  }
  if (pppStem) {
    const voice = noVoice ? 'a' : 'p';
    const compound = (esse: string): string[] => words(esse).map((e, i) => `${pppStem}${i < 3 ? 'us' : 'i'} ${e}`);
    const others = (esse: string): string[][] => words(esse).map((e, i) => (i < 3 ? [`${pppStem}a ${e}`, `${pppStem}um ${e}`] : [`${pppStem}ae ${e}`, `${pppStem}a ${e}`]));
    for (const [key, esse] of [['pf-i', ESSE['pr-i']!], ['pq-i', ESSE['im-i']!], ['f2-i', ESSE['f1-i']!], ['pf-k', ESSE['pr-k']!], ['pq-k', ESSE['im-k']!]] as const) {
      parts.rows[`${key}-${voice}`] = compound(esse);
      also[`${key}-${voice}`] = others(esse);
    }
  }

  const cells: FormCell[] = [];
  const voiceText = (v: Voice): string => (noVoice ? '' : ` ${VOICE_LABEL[v]}`);
  const voiceTrait = (v: Voice): Record<string, string> => (noVoice ? {} : { 'genus-verbi': v === 'a' ? 'aktiv' : 'passiv' });
  for (const v of ['a', 'p'] as const)
    for (const m of ['i', 'k'] as const)
      for (const t of ['pr', 'im', 'f1', 'pf', 'pq', 'f2'] as const) {
        const row = parts.rows[`${t}-${m}-${v}`];
        if (!row) continue;
        const group = `${TENSE_LABEL[t]} ${MOOD_LABEL[m]}${voiceText(v)}`;
        const compoundRow = !!pppStem && (t === 'pf' || t === 'pq' || t === 'f2') && (v === 'p' || noVoice);
        PERSONS.forEach((p, i) => {
          const errors: string[] = [];
          // Futur der konsonantischen und i-Konjugation nach dem Muster der a-/e-Konjugation („regebo“).
          if (t === 'f1' && !irregular && v === 'a' && !deponent && !/b(o|is|it|imus|itis|unt)$/.test(row[i]!)) errors.push(`${parts.rows['im-i-a']![0]!.slice(0, -2)}${['o', 'is', 'it', 'imus', 'itis', 'unt'][i]}`);
          cells.push(
            cell({
              key: `${t}-${m}-${v}-${p}`,
              label: `${p[0]}. Person ${p[1] === 's' ? 'Singular' : 'Plural'} ${group}`,
              group,
              row: `${p[0]}. Person`,
              col: p[1] === 's' ? 'Singular' : 'Plural',
              traits: { tempus: TENSES[t as Tense], modus: MOOD[m as Mood], ...voiceTrait(v), person: p[0]!, numerus: p[1] === 's' ? 'sg' : 'pl' },
              forms: [row[i] ?? ''],
              also: also[`${t}-${m}-${v}`]?.[i] ?? [],
              errors,
              ...(compoundRow ? { note: 'Maskulinum' } : {}),
            }),
          );
        });
      }
  const single = (key: string, group: string, label: string, traits: Record<string, string>, forms: string[], rare: string[] = [], note?: string): void => {
    if (forms.some(Boolean)) cells.push(cell({ key, label, group, row: label, col: '', traits, forms, also: rare, ...(note ? { note } : {}) }));
  };
  if (parts.imperative) {
    single('imp-2s', 'Imperativ', 'Imperativ Singular', { modus: 'imperativ', tempus: 'praesens', person: '2', numerus: 'sg', ...voiceTrait('a') }, [parts.imperative[0]]);
    single('imp-2p', 'Imperativ', 'Imperativ Plural', { modus: 'imperativ', tempus: 'praesens', person: '2', numerus: 'pl', ...voiceTrait('a') }, [parts.imperative[1]]);
  }
  const given = FUTURE_PARTICIPLES[inf];
  const pfa = irregular?.future ? (prefix === 'prod' ? `pro${irregular.future}` : prefix === 'ab' ? 'afuturus' : prefix + irregular.future) : given ?? (futureOnly ? (goes ? ppp === '-' ? null : `${ppp.slice(0, -2)}urus` : ppp.replace(/um$/, 'us')) : pppStem && inf !== 'fieri' ? `${pppStem}urus` : null);
  const infinitive = (t: Tense, v: Voice, form: string, rare: string[] = [], note?: string): void => single(`inf-${t}-${v}`, 'Infinitive', `Infinitiv ${t === 'f1' ? 'Futur' : TENSE_LABEL[t]}${voiceText(v)}`, { modus: 'infinitiv', tempus: TENSES[t], ...voiceTrait(v) }, [form], rare, note);
  const esseForms = (stem: string): string[] => ['us', 'a', 'am', 'i', 'ae', 'os', 'as'].map((e) => `${stem}${e} esse`);
  infinitive('pr', 'a', parts.infinitive);
  if (parts.infinitivePassive) infinitive('pr', 'p', parts.infinitivePassive);
  if (perf !== '-' && !participlePerfect) {
    const p = perf.slice(0, -1);
    const contracted = p.endsWith('i') && irregular;
    infinitive('pf', 'a', contracted ? `${p.slice(0, -1)}isse` : `${p}isse`, contracted ? [`${p}isse`] : []);
  }
  if (pppStem) infinitive('pf', noVoice ? 'a' : 'p', `${pppStem}um esse`, esseForms(pppStem), 'Form auf -um');
  if (pfa) infinitive('f1', 'a', `${pfa.slice(0, -2)}um esse`, [...esseForms(pfa.slice(0, -2)), ...(source.word === 'esse' ? ['fore'] : [])], 'Form auf -um');
  const participle = (key: string, label: string, t: Tense, v: Voice, form: string, rare: string[] = [], note?: string): void => single(key, 'Partizipien', label, { modus: 'partizip', tempus: TENSES[t], ...voiceTrait(v) }, [form], rare, note);
  if (parts.present) {
    participle('part-pr', `Partizip Präsens${voiceText('a')}, Nominativ Singular`, 'pr', 'a', parts.present[0]);
    participle('part-pr-gen', `Partizip Präsens${voiceText('a')}, Genitiv Singular`, 'pr', 'a', parts.present[1]);
  }
  if (pppStem) participle('part-pf', `Partizip Perfekt${voiceText('p')}`, 'pf', 'p', `${pppStem}us`, [`${pppStem}a`, `${pppStem}um`], 'Nominativ Singular Maskulinum');
  if (pfa) participle('part-f1', `Partizip Futur${voiceText('a')}`, 'f1', 'a', pfa, [`${pfa.slice(0, -2)}a`, `${pfa.slice(0, -2)}um`], 'Nominativ Singular Maskulinum');
  if (parts.gerundStem) {
    const g = parts.gerundStem;
    single('ger-gen', 'nd-Formen', 'Gerundium, Genitiv', { modus: 'gerundium' }, [`${g}i`]);
    single('ger-akk', 'nd-Formen', 'Gerundium, Akkusativ (ad …)', { modus: 'gerundium' }, [`${g}um`]);
    single('ger-abl', 'nd-Formen', 'Gerundium, Ablativ', { modus: 'gerundium' }, [`${g}o`]);
    single('gerundiv', 'nd-Formen', 'Gerundivum', { modus: 'gerundivum' }, [`${g}us`], [`${g}a`, `${g}um`], 'Nominativ Singular Maskulinum');
  }
  return { lemma: inf, lang: 'la', dims: VERB_DIMS, cells: filled(cells) };
}

export const LATIN: LanguageForms = {
  code: 'la',
  name: 'Latein',
  paradigms: {
    'nomen-a': 'a-Deklination: amica, amicae, f',
    'nomen-o': 'o-Deklination, auch Neutra und -er: amicus, amici, m',
    'nomen-kons': '3. Deklination, konsonantisch (Gen. Pl. -um): rex, regis, m',
    'nomen-misch': '3. Deklination, gemischt (Abl. -e, Gen. Pl. -ium): urbs, urbis, f',
    'nomen-i': '3. Deklination, i-Stämme (Abl. -i, Gen. Pl. -ium): mare, maris, n',
    'nomen-u': 'u-Deklination: portus, portus, m',
    'nomen-e': 'e-Deklination: res, rei, f',
    'adj-ao': 'Adjektiv der a-/o-Deklination: bonus, bona, bonum',
    'adj-pron': 'Pronominaladjektiv (Gen. -ius, Dat. -i): solus, sola, solum',
    'adj-3': 'Adjektiv der 3. Deklination: acer, acris, acre | fortis, forte | felix, felicis',
    'adj-kons': 'Adjektiv der 3. Deklination mit Abl. -e, Gen. Pl. -um: vetus, veteris',
    'adj-ppa': 'Partizip Präsens: laudans, laudantis',
    'adj-komparativ': 'Komparativ: fortior, fortius',
    'verb-a': 'a-Konjugation: laudare, laudo, laudavi, laudatum',
    'verb-e': 'e-Konjugation: monere, moneo, monui, monitum',
    'verb-kons': 'konsonantische Konjugation: mittere, mitto, misi, missum',
    'verb-kurz-i': 'kurzvokalische i-Konjugation: capere, capio, cepi, captum',
    'verb-i': 'i-Konjugation: audire, audio, audivi, auditum',
    'verb-unreg': 'esse, posse, ire, velle, nolle, malle, ferre, fieri; Komposita von esse, ire, ferre mit Stammformen',
    pronomen: 'is, idem, hic, ille, iste, ipse, qui, quis, ego, tu, nos, vos, se',
  },
  aliases: [
    [/\bfutur (ii|2)\b/g, 'futur2'],
    [/\bfutur (i|1)\b/g, 'futur1'],
    [/\bfutur\b/g, 'futur1'],
    [/\bpraes\b\.?/g, 'praesens'],
    [/\bplqpf\b\.?/g, 'plusquamperfekt'],
    [/\bsingular\b/g, 'sg'],
    [/\bplural\b/g, 'pl'],
    [/\bmaskulinum\b/g, 'm'],
    [/\bfemininum\b/g, 'f'],
    [/\bneutrum\b/g, 'n'],
    [/\b([123])\. ?person\b/g, '$1'],
  ],
  build(source) {
    const p = source.paradigm;
    if (p.startsWith('nomen-')) return noun(source);
    if (p.startsWith('adj-')) return adjective(source);
    if (p.startsWith('verb-')) return verb(source);
    return pronoun(source);
  },
};
