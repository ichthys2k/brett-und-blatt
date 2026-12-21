import { GERMAN_OTHER_STRONG, GERMAN_STRONG, GERMAN_TABLES, GERMAN_WEAK_SEIN, type GermanTable } from './germanVerbs';
import { cell, filled, uniq, WordFormError, type FormCell, type FormDimension, type LanguageForms, type Paradigm, type WordSource } from './paradigm';

/*
 * Formengenerator Deutsch: Verben (starke aus der Liste, schwache nach Regel, trennbare und untrennbare Zusammensetzungen) in allen
 * Tempora mit Konjunktiv und Vorgangspassiv; Artikel und Substantiv in den vier Fällen aus Nominativ, Genitiv und Plural.
 */

const TENSES = ['praesens', 'praeteritum', 'perfekt', 'plusquamperfekt', 'futur1'] as const;
type Tense = (typeof TENSES)[number];
const TENSE_LABEL: Readonly<Record<Tense, string>> = { praesens: 'Präsens', praeteritum: 'Präteritum', perfekt: 'Perfekt', plusquamperfekt: 'Plusquamperfekt', futur1: 'Futur I' };
const TENSE_KEY: Readonly<Record<Tense, string>> = { praesens: 'pr', praeteritum: 'pt', perfekt: 'pf', plusquamperfekt: 'pq', futur1: 'f1' };

const VERB_DIMS: readonly FormDimension[] = [
  { name: 'tempus', values: TENSES },
  { name: 'modus', values: ['indikativ', 'konjunktiv1', 'konjunktiv2', 'imperativ', 'infinitiv', 'partizip1', 'partizip2'], fallback: ['indikativ'] },
  { name: 'genus-verbi', values: ['aktiv', 'passiv'], fallback: ['aktiv'] },
  { name: 'person', values: ['1', '2', '3'] },
  { name: 'numerus', values: ['sg', 'pl'] },
];
const SUBJECT = ['ich', 'du', 'er/sie/es', 'wir', 'ihr', 'sie'] as const;
const PERSON_KEY = ['1s', '2s', '3s', '1p', '2p', '3p'] as const;

const alternatives = (row: string): string[][] => row.split(' ').map((f) => f.split('/'));

/** Alle Formen des Grundverbs ohne Vorsilbe. */
interface VerbForms {
  present: string[][];
  past: string[][];
  subjunctive1: string[][];
  subjunctive2: string[][];
  participle: string;
  imperative: [string[], string[]] | null;
  strong: boolean;
}

/** Braucht der Stamm vor -st, -t, -te ein e (du arbeitest, atmest, rechnest; aber lernst, wohnst, filmst)? */
const needsE = (stem: string): boolean => /[td]$/.test(stem) || /ch[mn]$/.test(stem) || (/[^aeiouäöüyh][mn]$/.test(stem) && !/[lrmn][mn]$/.test(stem));
const SIBILANT = /(?:s|ß|x|z)$/;

function weakForms(inf: string): VerbForms {
  const el = /eln$/.test(inf);
  const er = /ern$/.test(inf);
  const stem = el || er ? inf.slice(0, -1) : inf.replace(/en$/, '');
  if (stem === inf) throw new WordFormError(`„${inf}“ ist kein Infinitiv auf -en, -eln oder -ern`);
  const e = needsE(stem) ? 'e' : '';
  const st = SIBILANT.test(stem) ? 't' : `${e}st`;
  const ich = el ? [`${stem.slice(0, -2)}le`, `${stem}e`] : er ? [`${stem}e`, `${stem.slice(0, -2)}re`] : [`${stem}e`];
  const past = ['te', 'test', 'te', 'ten', 'tet', 'ten'].map((end) => [`${stem}${e}${end}`]);
  return {
    present: [ich, [stem + st], [`${stem}${e}t`], [inf], [`${stem}${e}t`], [inf]],
    past,
    // Bei -eln/-ern ist außer der 3. Person kaum etwas gebräuchlich.
    subjunctive1: el || er ? [[], [], ich, [], [], []] : ['e', 'est', 'e', 'en', 'et', 'en'].map((end) => [stem + end]),
    subjunctive2: past,
    participle: `ge${stem}${e}t`,
    imperative: [el || er || e ? ich : [stem, `${stem}e`], [`${stem}${e}t`]],
    strong: false,
  };
}

function strongForms(inf: string): VerbForms {
  const v = GERMAN_STRONG[inf]!;
  const stem = inf.replace(/en$/, '');
  const ihr = [`${stem}${needsE(stem) ? 'e' : ''}t`];
  let past: string[][];
  if (/e$/.test(v.past)) past = ['', 'st', '', 'n', 't', 'n'].map((end) => [v.past + end]);
  else {
    const p = v.past;
    const du = /[td]$/.test(p) ? [`${p}est`, `${p}st`] : SIBILANT.test(p) ? [`${p}est`, `${p}t`] : [`${p}st`];
    past = [[p], du, [p], [/ie$/.test(p) ? `${p}n` : `${p}en`], [/[td]$/.test(p) ? `${p}et` : `${p}t`], [/ie$/.test(p) ? `${p}n` : `${p}en`]];
  }
  const mixed = /te$/.test(v.past);
  const k2 = (end: string, short?: string): string[] => v.subjunctive.flatMap((s) => [s + end, ...(short && !mixed && !/(?:[td]|s|ß|z|sch)e$/.test(s) ? [s.slice(0, -1) + short] : [])]);
  return {
    present: [[`${stem}e`], [v.du], [v.er], [inf], ihr, [inf]],
    past,
    subjunctive1: ['e', 'est', 'e', 'en', 'et', 'en'].map((end) => [stem + end]),
    subjunctive2: [k2(''), k2('st', 'st'), k2(''), k2('n'), k2('t', 't'), k2('n')],
    participle: v.participle,
    imperative: v.imperative.length ? [[...v.imperative], ihr] : null,
    strong: true,
  };
}

const tableForms = (t: GermanTable): VerbForms => ({
  present: alternatives(t.present),
  past: alternatives(t.past),
  subjunctive1: alternatives(t.subjunctive1),
  subjunctive2: alternatives(t.subjunctive2),
  participle: t.participle,
  imperative: t.imperative ? [t.imperative[0].split('/'), t.imperative[1].split('/')] : null,
  strong: true,
});

const INSEPARABLE = /^(?:be|emp|ent|er|ge|miss|ver|zer)/;
/** Schwache Verben, die nur scheinbar eine untrennbare Vorsilbe haben. */
const NO_PREFIX = new Set('beten betteln beben bellen bessern erben ernten erden gellen gerben geizen gelten beichten beugen beulen beizen geigen geistern entern zerren missen misten'.split(' '));
/** Vorsilben, die trennbar oder beides sein können: ohne Zeichen „|“ bzw. „~“ nicht zu entscheiden. */
const UNCLEAR = /^(?:ab|an|auf|aus|bei|ein|fest|her|hin|los|mit|nach|vor|weg|zu|zurück|zusammen|durch|über|um|unter|wider|wieder|hinter|voll)/;
const NOT_UNCLEAR = new Set('antworten angeln ankern anonymisieren abonnieren absolvieren einen einigen zucken züchten zünden zupfen zaubern zahlen herrschen losen hinken festigen mitteln umarmen übernachten wiederholen unterrichten überraschen untersuchen übersetzen'.split(' '));

interface VerbParts {
  base: string;
  /** Trennbare Vorsilbe. */
  apart: string;
  /** Untrennbare Vorsilbe. */
  fixed: string;
}

function splitVerb(word: string, marked: string | undefined): VerbParts {
  const spec = marked ?? word;
  if (spec.includes('|')) {
    const [apart, rest] = spec.split('|') as [string, string];
    const inner = splitVerb(rest, undefined);
    return { base: inner.base, fixed: inner.fixed, apart };
  }
  if (spec.includes('~')) {
    const [fixed, base] = spec.split('~') as [string, string];
    return { base, apart: '', fixed };
  }
  if (GERMAN_TABLES[word] || GERMAN_STRONG[word]) return { base: word, apart: '', fixed: '' };
  const m = INSEPARABLE.exec(word);
  if (m && !NO_PREFIX.has(word)) return { base: word.slice(m[0].length), apart: '', fixed: m[0] };
  if (UNCLEAR.test(word) && !NOT_UNCLEAR.has(word)) throw new WordFormError(`„${word}“: Vorsilbe in „Stammformen“ kennzeichnen, trennbar „an|kommen“, untrennbar „über~setzen“ (ohne Vorsilbe: „~${word}“)`);
  if (['übernachten', 'wiederholen', 'unterrichten', 'überraschen', 'untersuchen', 'übersetzen', 'umarmen'].includes(word)) {
    const p = /^(?:über|wieder|unter|um)/.exec(word)![0];
    return { base: word.slice(p.length), apart: '', fixed: p };
  }
  return { base: word, apart: '', fixed: '' };
}

function verb(source: WordSource): Paradigm {
  const word = source.word.normalize('NFC');
  const stems = source.stems.map((s) => s.trim()).filter(Boolean);
  const marked = stems.find((s) => /[|~]/.test(s));
  if (marked && marked.replace(/[|~]/g, '') !== word) throw new WordFormError(`„${word}“: „${marked}“ passt nicht zum Wort`);
  const auxWords = stems.filter((s) => s === 'haben' || s === 'sein');
  const odd = stems.find((s) => s !== marked && !['haben', 'sein'].includes(s) && s !== word);
  if (odd) throw new WordFormError(`„${word}“: Stammformen enthalten nur die Vorsilbe („an|kommen“) und das Hilfsverb („haben“, „sein“), nicht „${odd}“`);
  const { base, apart, fixed } = splitVerb(word, marked);
  const compound = !!(apart || fixed);
  const table = GERMAN_TABLES[base];
  const strong = GERMAN_STRONG[base];
  const kind = source.paradigm;
  if (kind === 'verb-schwach' && (table || strong)) throw new WordFormError(`„${word}“ ist unregelmäßig: Paradigma verb-stark`);
  if (kind === 'verb-stark' && !table && !strong) throw new WordFormError(`„${word}“ steht nicht in der Liste der starken Verben; Paradigma „fest“ verwenden`);
  if (kind === 'verb-schwach' && (GERMAN_OTHER_STRONG.has(base) || GERMAN_OTHER_STRONG.has(word))) throw new WordFormError(`„${word}“ ist stark oder schwankend und steht nicht in der Liste; Paradigma „fest“ verwenden`);
  const f = table ? tableForms(table) : strong ? strongForms(base) : weakForms(base);
  const barePast = /(?:ieren)$/.test(base) && !strong && !/^(?:schmieren|zieren|gieren)$/.test(base);
  const pp = fixed ? fixed + (barePast ? f.participle.replace(/^ge/, '') : withoutGe(base, f.participle)) : barePast ? f.participle.replace(/^ge/, '') : f.participle;
  const participle = apart + pp;
  // Hilfsverb: bei Zusammensetzungen starker Verben ändert es sich oft (schlafen – einschlafen), darum ausdrücklich.
  if (/\s/.test(word)) throw new WordFormError(`„${word}“: nur ein einzelnes Verb, reflexive und mehrteilige Wendungen mit Paradigma „fest“`);
  if (!auxWords.length && (apart || (fixed && (strong || table)))) throw new WordFormError(`„${word}“: Hilfsverb „haben“ oder „sein“ in „Stammformen“ angeben`);
  const known = table && !compound ? [table.aux] : strong && !compound ? strong.aux : null;
  if (known && auxWords.some((a) => !(known as readonly string[]).includes(a))) throw new WordFormError(`„${word}“ bildet das Perfekt mit „${known.join('“ oder „')}“`);
  const aux = auxWords.length ? auxWords : known ? [...known] : [GERMAN_WEAK_SEIN.has(word) ? 'sein' : 'haben'];

  const tail = apart ? ` ${apart}` : '';
  const conj = (forms: readonly string[]): string[] => forms.map((x) => fixed + x + tail);
  const cells: FormCell[] = [];
  const row = (key: string, group: string, traits: Record<string, string>, forms: readonly (readonly string[])[], also: readonly (readonly string[])[] = [], errors: readonly (readonly string[])[] = []): void => {
    forms.forEach((list, i) => {
      if (!list.length) return;
      cells.push(
        cell({
          key: `${key}-${PERSON_KEY[i]}`,
          label: `${SUBJECT[i]}, ${group}`,
          prompt: `${SUBJECT[i]} …`,
          group,
          row: SUBJECT[i]!,
          col: '',
          traits: { ...traits, person: PERSON_KEY[i]![0]!, numerus: i < 3 ? 'sg' : 'pl' },
          forms: list,
          also: also[i] ?? [],
          errors: errors[i] ?? [],
          ...(i === 5 ? { note: 'Mehrzahl' } : {}),
        }),
      );
    });
  };
  const HAVE = GERMAN_TABLES.haben!;
  const BE = GERMAN_TABLES.sein!;
  const WILL = GERMAN_TABLES.werden!;
  const withTail = (t: string, tailText: string): string[][] => alternatives(t).map((forms) => forms.map((x) => `${x} ${tailText}`));
  const ind = (tempus: Tense, voice: 'aktiv' | 'passiv') => ({ tempus, modus: 'indikativ', 'genus-verbi': voice });
  // Regelmäßig gebildete starke Formen als typische Fehler (gehte, gegeht).
  const weak = f.strong && !table && /en$/.test(base) ? weakForms(base) : null;
  row('pr', 'Präsens', ind('praesens', 'aktiv'), f.present.map(conj), [], weak ? weak.present.map(conj) : []);
  row('pt', 'Präteritum', ind('praeteritum', 'aktiv'), f.past.map(conj), [], weak ? weak.past.map(conj) : []);
  const wrongParticiple = weak && !barePast ? apart + (fixed ? fixed + withoutGe(base, weak.participle) : weak.participle) : null;
  const first = aux[0]!;
  const other = first === 'sein' ? 'haben' : 'sein';
  const both = aux.length > 1 || (known?.length ?? 0) > 1;
  // „ich bin gestanden/gesessen/gelegen“ ist im Süden Standard und deshalb nie Falschantwort.
  const south = /(?:stehen|sitzen|liegen)$/.test(base);
  const table2 = (name: string) => (name === 'sein' ? BE : HAVE);
  for (const [tempus, get] of [['perfekt', (t: GermanTable) => t.present], ['plusquamperfekt', (t: GermanTable) => t.past]] as const) {
    const main = withTail(get(table2(first)), participle);
    const swapped = withTail(get(table2(other)), participle);
    const wrong = wrongParticiple && wrongParticiple !== participle ? withTail(get(table2(first)), wrongParticiple) : [];
    row(TENSE_KEY[tempus], TENSE_LABEL[tempus], ind(tempus, 'aktiv'), main, both || south ? swapped : [], main.map((_, i) => [...(both || south ? [] : (swapped[i] ?? [])), ...(wrong[i] ?? [])]));
  }
  row('f1', 'Futur I', ind('futur1', 'aktiv'), withTail(WILL.present, word), [], withTail(WILL.present, participle));
  row('k1', 'Konjunktiv I', { tempus: 'praesens', modus: 'konjunktiv1', 'genus-verbi': 'aktiv' }, f.subjunctive1.map(conj));
  row('k2', 'Konjunktiv II', { tempus: 'praesens', modus: 'konjunktiv2', 'genus-verbi': 'aktiv' }, f.subjunctive2.map(conj));
  // Vorgangspassiv; ob das Verb ein Passiv bildet, entscheidet die Notiz (Feld „Reihen“). Sicher keins: nur „sein“ als Hilfsverb, sein, haben, werden, Modalverben.
  const passive = aux.includes('haben') && !(table && !compound && !['wissen', 'tun'].includes(base));
  if (passive) {
  row('pr-p', 'Präsens Passiv', ind('praesens', 'passiv'), withTail(WILL.present, participle));
  row('pt-p', 'Präteritum Passiv', ind('praeteritum', 'passiv'), withTail(WILL.past, participle));
  row('pf-p', 'Perfekt Passiv', ind('perfekt', 'passiv'), withTail(BE.present, `${participle} worden`), [], withTail(BE.present, `${participle} geworden`));
  row('pq-p', 'Plusquamperfekt Passiv', ind('plusquamperfekt', 'passiv'), withTail(BE.past, `${participle} worden`), [], withTail(BE.past, `${participle} geworden`));
  row('f1-p', 'Futur I Passiv', ind('futur1', 'passiv'), withTail(WILL.present, `${participle} werden`));
  }
  const single = (key: string, label: string, modus: string, forms: string[], errors: string[] = [], rest: Record<string, string> = {}): void => {
    cells.push(cell({ key, label, group: modus === 'imperativ' ? 'Imperativ' : 'Weitere Formen', row: label, col: '', traits: { modus, ...rest }, forms, errors }));
  };
  if (f.imperative) {
    const weakImperative = strong && f.present[1]![0] !== weak?.present[1]![0] && !/e$/.test(f.imperative[0][f.imperative[0].length - 1]!) ? [`${base.replace(/en$/, '')}e`, base.replace(/en$/, '')] : [];
    single('imp-2s', 'Imperativ Singular', 'imperativ', conj(f.imperative[0]), conj(weakImperative), { person: '2', numerus: 'sg' });
    single('imp-2p', 'Imperativ Plural', 'imperativ', conj(f.imperative[1]), [], { person: '2', numerus: 'pl' });
  }
  single('inf', 'Infinitiv', 'infinitiv', [word]);
  single('p1', 'Partizip I', 'partizip1', [base === 'sein' ? 'seiend' : base === 'tun' ? `${apart}${fixed}tuend` : `${word}d`]);
  single('p2', 'Partizip II', 'partizip2', [participle], uniq([...(wrongParticiple ? [wrongParticiple] : []), ...(fixed && !apart ? [`ge${participle}`] : []), ...(barePast ? [`ge${participle}`] : [])]));
  return { lemma: word, lang: 'de', dims: VERB_DIMS, cells: filled(cells) };
}

/** Partizip ohne „ge-“ (verstanden, bekommen); „vergessen“, „begonnen“ sind eigene Grundverben. */
function withoutGe(base: string, participle: string): string {
  if (base === 'essen') return 'gessen';
  return participle.replace(/^ge/, '');
}

// ---------------------------------------------------------------- Artikel und Substantiv

const CASES = ['nominativ', 'genitiv', 'dativ', 'akkusativ'] as const;
const CASE_LABEL = { nominativ: 'Nominativ', genitiv: 'Genitiv', dativ: 'Dativ', akkusativ: 'Akkusativ' } as const;
const ARTICLES = {
  m: { bestimmt: ['der', 'des', 'dem', 'den'], unbestimmt: ['ein', 'eines', 'einem', 'einen'] },
  f: { bestimmt: ['die', 'der', 'der', 'die'], unbestimmt: ['eine', 'einer', 'einer', 'eine'] },
  n: { bestimmt: ['das', 'des', 'dem', 'das'], unbestimmt: ['ein', 'eines', 'einem', 'ein'] },
} as const;
/** Substantivierte Adjektive: „ein Bekannter“, also kein unbestimmter Artikel aus dieser Regel. */
const NOMINAL_ADJECTIVE = /^(?:Bekannte|Verwandte|Deutsche|Angestellte|Kranke|Beamte|Erwachsene|Jugendliche|Fremde|Verletzte|Reisende|Tote|Gefangene|Abgeordnete|Vorsitzende)$/;
const PLURAL_ARTICLES = ['die', 'der', 'den', 'die'] as const;

const NOUN_DIMS: readonly FormDimension[] = [
  { name: 'kasus', values: CASES },
  { name: 'numerus', values: ['sg', 'pl'] },
  { name: 'artikel', values: ['bestimmt', 'unbestimmt'], fallback: ['bestimmt'] },
];

function noun(source: WordSource): Paradigm {
  const [nomRaw = '', genRaw = '', plRaw = '-'] = source.stems;
  const where = `„${source.word}“`;
  const nom = /^(der|die|das) (.+)$/.exec(nomRaw);
  const gen = /^(des|der) (.+)$/.exec(genRaw);
  if (!nom || !gen) throw new WordFormError(`${where}: Stammformen „der Mann, des Mannes, die Männer“ angeben (kein Plural: „-“)`);
  const gender = nom[1] === 'der' ? 'm' : nom[1] === 'die' ? 'f' : 'n';
  const n = nom[2]!;
  if ((gender === 'f') !== (gen[1] === 'der')) throw new WordFormError(`${where}: Artikel im Genitiv passt nicht zu „${nomRaw}“`);
  const genitives = gen[2]!.split('/').map((g) => g.trim());
  const g = genitives[0]!;
  let dative = n;
  let accusative = n;
  let also: string[] = [];
  let weak = false;
  if (gender === 'f') {
    if (g !== n) throw new WordFormError(`${where}: Feminina bleiben im Singular gleich, nicht „${g}“`);
  } else if (n === 'Herz') dative = 'Herzen';
  else if (gender === 'm' && /n$/.test(g) && g !== n) {
    // n-Deklination: des Jungen, dem Jungen, den Jungen
    if (!(g === `${n}n` || g === `${n}en`)) throw new WordFormError(`${where}: Genitiv „${g}“ passt nicht`);
    dative = accusative = g;
    weak = true;
  } else if (gender === 'm' && /e$/.test(n) && g === `${n}ns`) dative = accusative = `${n}n`;
  else {
    // -nis → -nisses; sonst Endung -s, -es oder unverändert (Fremdwörter auf -us)
    if (!(g === `${n}s` || g === `${n}es` || g === `${n}ses` || g === n || (/s$/.test(n) && g === n))) throw new WordFormError(`${where}: Genitiv „${g}“ passt nicht`);
    if (g === `${n}es`) also = [`${n}e`];
  }
  const pl = plRaw === '-' ? null : /^die (.+)$/.exec(plRaw)?.[1];
  if (pl === undefined) throw new WordFormError(`${where}: Plural als „die Männer“ oder „-“ angeben`);
  const dativePlural = !pl ? '' : /[ns]$/.test(pl) ? pl : /(?:e|er|el)$/.test(pl) ? `${pl}n` : pl;
  const cells: FormCell[] = [];
  const mk = (kasus: number, numerus: 'sg' | 'pl', artikel: 'bestimmt' | 'unbestimmt', forms: string[], rare: string[], errors: string[]): void => {
    const c = CASES[kasus]!;
    cells.push(
      cell({
        key: `${c.slice(0, 3)}-${numerus}${artikel === 'unbestimmt' ? '-u' : ''}`,
        label: `${CASE_LABEL[c]} ${numerus === 'sg' ? 'Singular' : 'Plural'}`,
        group: artikel === 'bestimmt' ? 'Bestimmter Artikel' : 'Unbestimmter Artikel',
        row: CASE_LABEL[c],
        col: numerus === 'sg' ? 'Singular' : 'Plural',
        traits: { kasus: c, numerus, artikel },
        forms,
        also: rare,
        errors,
        note: artikel === 'unbestimmt' ? 'unbestimmter Artikel' : 'bestimmter Artikel',
      }),
    );
  };
  for (const artikel of ['bestimmt', 'unbestimmt'] as const) {
    if (artikel === 'unbestimmt' && NOMINAL_ADJECTIVE.test(n)) continue;
    const a = ARTICLES[gender][artikel];
    mk(0, 'sg', artikel, [`${a[0]} ${n}`], [], weak ? [`${a[0]} ${g}`] : []);
    mk(1, 'sg', artikel, genitives.map((x) => `${a[1]} ${x}`), [], gender === 'f' ? [`${a[1]} ${n}s`] : [`${a[1]} ${n}`, `${a[2]} ${n}`]);
    mk(2, 'sg', artikel, [`${a[2]} ${dative}`], also.map((x) => `${a[2]} ${x}`), dative !== n ? [`${a[2]} ${n}`] : []);
    mk(3, 'sg', artikel, [`${a[3]} ${accusative}`], [], accusative !== n ? [`${a[3]} ${n}`] : gender === 'm' ? [`${a[2]} ${n}`] : []);
  }
  if (pl) CASES.forEach((_, i) => mk(i, 'pl', 'bestimmt', [`${PLURAL_ARTICLES[i]} ${i === 2 ? dativePlural : pl}`], [], i === 2 && dativePlural !== pl ? [`den ${pl}`] : i === 1 ? [`der ${pl}s`] : []));
  return { lemma: nomRaw, lang: 'de', dims: NOUN_DIMS, cells };
}

export const GERMAN: LanguageForms = {
  code: 'de',
  name: 'Deutsch',
  paradigms: {
    'verb-stark': 'starkes oder unregelmäßiges Verb aus der Liste, auch mit Vorsilbe: gehen | an|kommen, sein',
    'verb-schwach': 'schwaches Verb: lernen | auf|wachen, sein',
    nomen: 'Artikel und Substantiv: der Mann, des Mannes, die Männer',
  },
  aliases: [
    [/\bkonjunktiv (ii|2)\b/g, 'konjunktiv2'],
    [/\bkonjunktiv (i|1)\b/g, 'konjunktiv1'],
    [/\bfutur (i|1)\b/g, 'futur1'],
    [/\bfutur\b/g, 'futur1'],
    [/\bpartizip (ii|2)\b/g, 'partizip2'],
    [/\bpartizip (i|1)\b/g, 'partizip1'],
    [/\bimperfekt\b/g, 'praeteritum'],
    [/\bsingular\b/g, 'sg'],
    [/\bplural\b/g, 'pl'],
    [/\b([123])\. ?person\b/g, '$1'],
  ],
  build(source) {
    return source.paradigm === 'nomen' ? noun(source) : verb(source);
  },
};
