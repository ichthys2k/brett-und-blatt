import { ENGLISH_IRREGULAR } from './englishVerbs';
import { cell, filled, uniq, WordFormError, type FormCell, type FormDimension, type LanguageForms, type Paradigm, type WordSource } from './paradigm';

/*
 * Formengenerator Englisch: unregelmäßige Verben aus der Liste, Schreibregeln für -s, -ing und -ed, Steigerung und Plural. Falschantworten
 * sind typische Fehler (goed, runing, childs). Britische Schreibweise zuerst, amerikanische gilt auch (travelling / traveling).
 */

const V = '[aeiou]';
/** Ein betonter kurzer Vokal vor einem Konsonanten am Ende: Verdopplung (stop → stopping). */
const SHORT = new RegExp(`^(?:[^aeiou]*|[^aeiou]*qu)${V}[bdfgklmnprtvz]$`);
/** Mehrsilbige Verben mit Betonung auf der letzten Silbe. */
const STRESSED_END = new Set('prefer refer occur admit permit commit regret forget begin control equip transfer omit submit rebel patrol compel expel propel upset kidnap infer deter defer unwrap unplug reset recap format program forbid fulfil enrol outrun rerun'.split(' '));
/** Unbetontes -l: britisch verdoppelt, amerikanisch nicht. */
const FINAL_L = new RegExp(`${V}[^aeiou]+${V}l$|^(?:equal|dial|fuel|duel)$`);

/** Stämme vor -ing/-ed/-er: mit Verdopplung (oder beiden Schreibweisen). */
function doubled(word: string): string[] {
  const twice = word + word.slice(-1);
  // „quit“: das u nach q zählt nicht als Vokal
  if (SHORT.test(word) || STRESSED_END.has(word)) return [twice];
  if (FINAL_L.test(word) && word !== 'parallel') return [twice, word];
  if (/ic$/.test(word)) return [`${word}k`];
  return [word];
}

export function englishS(word: string): string {
  if (word === 'be') return 'is';
  if (word === 'have') return 'has';
  if (word === 'quiz') return 'quizzes';
  if (/(?:s|x|z|ch|sh|[^aeiou]o)$/.test(word)) return `${word}es`;
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

export function englishIng(word: string): string[] {
  if (word === 'be') return ['being'];
  if (word === 'quiz') return ['quizzing'];
  if (/ie$/.test(word)) return [`${word.slice(0, -2)}ying`];
  if (/^(?:dye|singe|tinge)$/.test(word)) return [`${word}ing`];
  if (/[^eoy]e$/.test(word)) return [`${word.slice(0, -1)}ing`];
  return doubled(word).map((s) => `${s}ing`);
}

export function englishEd(word: string): string[] {
  if (word === 'quiz') return ['quizzed'];
  if (/e$/.test(word)) return [`${word}d`];
  if (/[^aeiou]y$/.test(word)) return [`${word.slice(0, -1)}ied`];
  return doubled(word).map((s) => `${s}ed`);
}

const FORMS = ['grundform', 'present', 's', 'past', 'participle', 'ing'] as const;
const VERB_DIMS: readonly FormDimension[] = [{ name: 'form', values: FORMS }];

function verb(source: WordSource): Paradigm {
  const word = source.word.toLowerCase();
  const irregular = ENGLISH_IRREGULAR[word];
  if (source.paradigm === 'verb-irr' && !irregular) throw new WordFormError(`„${word}“ steht nicht in der Liste der unregelmäßigen Verben; Paradigma „fest“ verwenden`);
  if (source.paradigm === 'verb-reg' && irregular) throw new WordFormError(`„${word}“ ist unregelmäßig: Paradigma verb-irr`);
  if (!/^[a-z]+$/.test(word)) throw new WordFormError(`„${word}“: nur einzelne Wörter ohne „to“ und ohne Partikel`);
  if (/^(?:must|may|might|shall|should|will|would|ought|could)$/.test(word)) throw new WordFormError(`„${word}“ ist ein Modalverb ohne regelmäßige Formen; Paradigma „fest“ verwenden`);
  const regular = englishEd(word);
  const plainEd = uniq([`${word}ed`, `${word}d`, ...regular]).filter((f) => f !== `${word}d` || /e$/.test(word));
  const past = irregular ? [...irregular.past] : regular;
  const participle = irregular ? [...irregular.participle] : regular;
  const list = (key: string, label: string, prompt: string | undefined, form: string, forms: string[], errors: string[]): FormCell =>
    cell({ key, label, ...(prompt ? { prompt } : {}), group: 'Verbformen', row: label, col: '', traits: { form }, forms, errors });
  const cells: FormCell[] = [list('inf', 'infinitive', undefined, 'grundform', [word], [])];
  const modal = word === 'can';
  if (word === 'be') {
    cells.push(list('pr-i', 'simple present (I)', 'I …', 'present', ['am'], ['be', 'is', 'are']));
    cells.push(list('pr-he', 'simple present (he/she/it)', 'he/she/it …', 's', ['is'], ['bes', 'am', 'are']));
    cells.push(list('pr-we', 'simple present (you/we/they)', 'you/we/they …', 'present', ['are'], ['is', 'am', 'be']));
    cells.push(list('past-i', 'simple past (I/he/she/it)', 'I/he/she/it …', 'past', ['was'], ['were', 'beed', 'been']));
    cells.push(list('past-we', 'simple past (you/we/they)', 'you/we/they …', 'past', ['were'], ['was', 'beed', 'been']));
  } else {
    if (!modal) {
      const s = englishS(word);
      cells.push(list('s', 'simple present (he/she/it)', undefined, 's', [s], uniq([`${word}s`, `${word}es`, word.replace(/y$/, 'ies'), ...englishIng(word), word]).filter((f) => f !== s)));
    }
    // Falsch: regelmäßige Bildung (goed), Partizip statt Vergangenheit (gone) und umgekehrt.
    const third = participle.filter((f) => !past.includes(f));
    const second = past.filter((f) => !participle.includes(f));
    cells.push(list('past', 'simple past', undefined, 'past', past, uniq([...third.slice(0, 1), ...(irregular ? plainEd : regularErrors(word, regular)), ...(irregular ? [`${past[0]}ed`] : [])])));
    cells.push(list('pp', 'past participle', undefined, 'participle', participle, uniq([...second.slice(0, 1), ...(irregular ? plainEd : regularErrors(word, regular)), ...(irregular ? [`${past[0]}en`] : [])])));
  }
  if (word === 'be') cells.push(list('pp', 'past participle', undefined, 'participle', participle, ['beed', 'was', 'being']));
  if (!modal) {
    const ing = englishIng(word);
    cells.push(list('ing', '-ing form', undefined, 'ing', ing, uniq([`${word}ing`, `${word}${word.slice(-1)}ing`, `${word.replace(/e$/, '')}ing`, word.replace(/(?:ie|y|e)$/, 'ying')])));
  }
  return { lemma: word, lang: 'en', dims: VERB_DIMS, cells: filled(cells) };
}

/** Falsche Schreibungen der regelmäßigen Vergangenheit (stoped, studyed, playied). */
const regularErrors = (word: string, right: readonly string[]): string[] =>
  uniq([`${word}ed`, `${word}${word.slice(-1)}ed`, ...(/y$/.test(word) ? [`${word.slice(0, -1)}ied`] : []), `${word}t`]).filter((f) => !right.includes(f));

const COMPARISON: Readonly<Record<string, readonly [string[], string[]]>> = {
  good: [['better'], ['best']],
  well: [['better'], ['best']],
  bad: [['worse'], ['worst']],
  badly: [['worse'], ['worst']],
  ill: [['worse'], ['worst']],
  far: [['further', 'farther'], ['furthest', 'farthest']],
  little: [['less'], ['least']],
  much: [['more'], ['most']],
  many: [['more'], ['most']],
  fun: [['more fun'], ['most fun']],
};
/** Einsilbige, die mit more/most gesteigert werden. */
const ONLY_MORE = new Set('right wrong real like worth just'.split(' '));

const syllables = (word: string): number => (word.replace(/(?<![^aeiouy]l)e$/, '').match(/[aeiouy]+/g) ?? []).length;

function comparison(source: WordSource): Paradigm {
  const word = source.word.toLowerCase();
  const mode = source.stems.map((s) => s.toLowerCase()).filter((s) => s !== word)[0];
  if (mode && mode !== 'er' && mode !== 'more' && mode !== 'er/more') throw new WordFormError(`„${word}“: Stammformen nur „er“, „more“ oder „er/more“`);
  const special = COMPARISON[word];
  const n = syllables(word);
  const kind = mode ?? (ONLY_MORE.has(word) ? 'more' : n === 1 || /[^aeiou]y$/.test(word) && n === 2 ? 'er' : n >= 3 && !/ely$/.test(word) ? 'more' : null);
  if (!special && !kind) throw new WordFormError(`„${word}“ hat zwei Silben oder ist nicht eindeutig: in Stammformen „er“, „more“ oder „er/more“ angeben`);
  const base = /e$/.test(word) ? [word.slice(0, -1)] : /[^aeiou]y$/.test(word) ? [`${word.slice(0, -1)}i`] : SHORT.test(word) ? [word + word.slice(-1)] : FINAL_L.test(word) ? doubled(word) : [word];
  // shy, sly, dry, spry, wry behalten das y wahlweise
  if (/^(?:shy|sly|spry|wry|dry)$/.test(word)) base.push(word);
  const er = base.map((b) => `${b}er`);
  const est = base.map((b) => `${b}est`);
  const comp = special ? special[0] : kind === 'er' ? er : kind === 'more' ? [`more ${word}`] : [...er, `more ${word}`];
  const sup = special ? special[1] : kind === 'er' ? est : kind === 'more' ? [`most ${word}`] : [...est, `most ${word}`];
  const mk = (key: string, label: string, stufe: string, forms: string[], errors: string[]): FormCell => cell({ key, label, group: 'Steigerung', row: label, col: '', traits: { stufe }, forms, errors });
  return {
    lemma: word,
    lang: 'en',
    dims: [{ name: 'stufe', values: ['positiv', 'komparativ', 'superlativ'] }],
    cells: [
      mk('pos', 'positive', 'positiv', [word], []),
      mk('comp', 'comparative', 'komparativ', comp, word === 'little' ? ['more little', 'lesser'] : uniq([`${word}er`, `more ${word}`, ...er, `more ${er[0]}`, `${word}${word.slice(-1)}er`])),
      mk('sup', 'superlative', 'superlativ', sup, word === 'little' ? ['most little', 'lessest'] : uniq([`${word}est`, `most ${word}`, ...est, `most ${est[0]}`, `${word}${word.slice(-1)}est`])),
    ],
  };
}

const PLURAL: Readonly<Record<string, readonly string[]>> = {
  man: ['men'], woman: ['women'], child: ['children'], foot: ['feet'], tooth: ['teeth'], goose: ['geese'], mouse: ['mice'], louse: ['lice'], person: ['people'], ox: ['oxen'], penny: ['pence', 'pennies'],
  sheep: ['sheep'], fish: ['fish'], deer: ['deer'], series: ['series'], species: ['species'], aircraft: ['aircraft'], means: ['means'],
  potato: ['potatoes'], tomato: ['tomatoes'], hero: ['heroes'], echo: ['echoes'], veto: ['vetoes'], torpedo: ['torpedoes'],
  volcano: ['volcanoes', 'volcanos'], mango: ['mangoes', 'mangos'], tornado: ['tornadoes', 'tornados'], mosquito: ['mosquitoes', 'mosquitos'], zero: ['zeros', 'zeroes'], buffalo: ['buffaloes', 'buffalo', 'buffalos'],
  scarf: ['scarves', 'scarfs'], hoof: ['hooves', 'hoofs'], wharf: ['wharves', 'wharfs'], quiz: ['quizzes'], bus: ['buses'], gas: ['gases'],
  analysis: ['analyses'], crisis: ['crises'], basis: ['bases'], hypothesis: ['hypotheses'], phenomenon: ['phenomena'], stomach: ['stomachs'], monarch: ['monarchs'],
};
/** Seltener oder nur in anderer Bedeutung gebraucht, aber nicht falsch: darf nie Falschantwort sein. */
const PLURAL_ALSO: Readonly<Record<string, string[]>> = { fish: ['fishes'], person: ['persons'], mouse: ['mouses'], bus: ['busses'] };
const F_VES = new Set('leaf knife life wife half shelf wolf loaf thief self calf elf housewife bookshelf'.split(' '));
const NO_PLURAL = new Set('information advice furniture homework news money luggage music weather work equipment knowledge traffic rubbish bread butter rice water progress research'.split(' '));

export function englishPlural(word: string): string[] {
  if (NO_PLURAL.has(word)) throw new WordFormError(`„${word}“ ist nicht zählbar und hat keinen Plural`);
  if (PLURAL[word]) return [...PLURAL[word]!];
  if (/^(?:axis|cactus|fungus|nucleus|thesis|oasis|bacterium|medium|stimulus|radius|criterion)$/.test(word)) throw new WordFormError(`„${word}“: Plural als feste Form angeben („pl = …“)`);
  if (/(?:wo)?man$/.test(word) && !/^(?:human|german|roman|norman|shaman|talisman|ottoman)$/i.test(word)) return [word.replace(/man$/, 'men')];
  if (F_VES.has(word)) return [word.replace(/fe?$/, 'ves')];
  const head = /^([a-z]+)(-in-law|-by|-of-[a-z-]+)$/.exec(word);
  if (head) return [englishPlural(head[1]!)[0]! + head[2]!];
  if (/(?:s|x|z|ch|sh)$/.test(word)) return [`${word}es`];
  if (/[^aeiou]y$/.test(word) && !/^[A-Z]/.test(word)) return [`${word.slice(0, -1)}ies`];
  return [`${word}s`];
}

function noun(source: WordSource): Paradigm {
  const word = source.word;
  const plural = englishPlural(word);
  const mk = (key: string, label: string, numerus: string, forms: string[], errors: string[], also: string[] = []): FormCell => cell({ key, label, group: 'Substantiv', row: label, col: '', traits: { numerus }, forms, errors, also });
  const errors = uniq([`${word}s`, `${word}es`, word.replace(/y$/, 'ies'), word.replace(/fe?$/, 'ves'), `${plural[0]}s`, `${word}'s`, `${word}en`]).filter((f) => f !== word);
  return { lemma: word, lang: 'en', dims: [{ name: 'numerus', values: ['sg', 'pl'] }], cells: [mk('sg', 'singular', 'sg', [word], []), mk('pl', 'plural', 'pl', plural, errors, PLURAL_ALSO[word] ?? [])] };
}

export const ENGLISH: LanguageForms = {
  code: 'en',
  name: 'Englisch',
  paradigms: {
    'verb-irr': 'unregelmäßiges Verb aus der Liste: go',
    'verb-reg': 'regelmäßiges Verb: stop',
    adjective: 'Steigerung: big; bei zwei Silben „er“, „more“ oder „er/more“ in „Stammformen“',
    noun: 'Plural: child',
  },
  aliases: [
    [/\bsimple past\b/g, 'past'],
    [/\bpast participle\b/g, 'participle'],
    [/\binfinitive\b/g, 'grundform'],
    [/(^|\s)-ing\b( form)?/g, 'ing'],
    [/(^|\s)-s\b/g, 's'],
    [/\bpositive\b/g, 'positiv'],
    [/\bcomparative\b/g, 'komparativ'],
    [/\bsuperlative\b/g, 'superlativ'],
    [/\bsingular\b/g, 'sg'],
    [/\bplural\b/g, 'pl'],
  ],
  build(source) {
    if (source.paradigm.startsWith('verb-')) return verb(source);
    if (source.paradigm === 'adjective') return comparison(source);
    return noun(source);
  },
};
