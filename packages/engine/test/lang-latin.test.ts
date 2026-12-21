import { describe, expect, it } from 'vitest';
import { analyzeForm, buildParadigm, readWordForms, selectCells, WordFormError, type Paradigm } from '../src/lang';

/* Formengenerator Latein (#2006): ganze Tabellen gegen die Schulgrammatik; falsche Formen wären das größte Risiko der Wortformen. */

const P = (paradigm: string, word: string, stems = ''): Paradigm => buildParadigm({ language: 'la', paradigm, word, stems });
const group = (p: Paradigm, title: string): string => p.cells.filter((c) => c.group === title).map((c) => c.forms[0]).join(' ');
const noun = (p: Paradigm, numerus: 'sg' | 'pl', genus?: string): string =>
  p.cells.filter((c) => c.traits.numerus === numerus && (!genus || c.traits.genus === genus) && c.traits.kasus !== 'vokativ').map((c) => c.forms.join('/')).join(' ');
const labels = (form: string, p: Paradigm): string[] => analyzeForm(form, p).map((c) => c.label);

describe('Latein: Substantive', () => {
  const cases: [string, string, string, string, string][] = [
    ['nomen-a', 'amica', 'amica, amicae, f', 'amica amicae amicae amicam amica', 'amicae amicarum amicis amicas amicis'],
    ['nomen-o', 'amicus', 'amicus, amici, m', 'amicus amici amico amicum amico', 'amici amicorum amicis amicos amicis'],
    ['nomen-o', 'templum', 'templum, templi, n', 'templum templi templo templum templo', 'templa templorum templis templa templis'],
    ['nomen-o', 'puer', 'puer, pueri, m', 'puer pueri puero puerum puero', 'pueri puerorum pueris pueros pueris'],
    ['nomen-o', 'ager', 'ager, agri, m', 'ager agri agro agrum agro', 'agri agrorum agris agros agris'],
    ['nomen-kons', 'rex', 'rex, regis, m', 'rex regis regi regem rege', 'reges regum regibus reges regibus'],
    ['nomen-kons', 'corpus', 'corpus, corporis, n', 'corpus corporis corpori corpus corpore', 'corpora corporum corporibus corpora corporibus'],
    ['nomen-misch', 'urbs', 'urbs, urbis, f', 'urbs urbis urbi urbem urbe', 'urbes urbium urbibus urbes urbibus'],
    ['nomen-i', 'mare', 'mare, maris, n', 'mare maris mari mare mari', 'maria marium maribus maria maribus'],
    ['nomen-u', 'senatus', 'senatus, senatus, m', 'senatus senatus senatui senatum senatu', 'senatus senatuum senatibus senatus senatibus'],
    ['nomen-e', 'res', 'res, rei, f', 'res rei rei rem re', 'res rerum rebus res rebus'],
  ];
  for (const [paradigm, word, stems, sg, pl] of cases)
    it(`${word} (${paradigm})`, () => {
      const p = P(paradigm, word, stems);
      expect(noun(p, 'sg')).toBe(sg);
      expect(noun(p, 'pl')).toBe(pl);
    });

  it('nennt alle gültigen Bestimmungen einer Form', () => {
    expect(labels('amicae', P('nomen-a', 'amica', 'amica, amicae, f'))).toEqual(['Genitiv Singular', 'Dativ Singular', 'Nominativ Plural']);
    expect(labels('Templa', P('nomen-o', 'templum', 'templum, templi, n'))).toEqual(['Nominativ Plural', 'Akkusativ Plural']);
    expect(labels('senatus', P('nomen-u', 'senatus', 'senatus, senatus, m'))).toEqual(['Nominativ Singular', 'Genitiv Singular', 'Nominativ Plural', 'Akkusativ Plural']);
    expect(labels('xyz', P('nomen-a', 'amica', 'amica, amicae, f'))).toEqual([]);
  });

  it('weist falsche Klassen und Stammformen zurück', () => {
    expect(() => P('nomen-a', 'rex', 'rex, regis, m')).toThrow(WordFormError);
    expect(() => P('verb-kons', 'capere', 'capere, capio, cepi, captum')).toThrow(/verb-kurz-i/);
    expect(() => P('verb-a', 'mittere', 'mittere, mitto, misi, missum')).toThrow(/verb-kons/);
    expect(() => P('gibtsnicht', 'rex')).toThrow(/gibt es in Latein nicht/);
  });
});

describe('Latein: Adjektive und Pronomen', () => {
  it('a-/o-Deklination: bonus', () => {
    const p = P('adj-ao', 'bonus', 'bonus, bona, bonum');
    expect(noun(p, 'sg', 'm')).toBe('bonus boni bono bonum bono');
    expect(noun(p, 'pl', 'f')).toBe('bonae bonarum bonis bonas bonis');
    expect(noun(p, 'pl', 'n')).toBe('bona bonorum bonis bona bonis');
  });
  it('3. Deklination: acer (dreiendig), omnis (zweiendig), felix (einendig)', () => {
    const acer = P('adj-3', 'acer', 'acer, acris, acre');
    expect(noun(acer, 'sg', 'm')).toBe('acer acris acri acrem acri');
    expect(noun(acer, 'sg', 'f')).toBe('acris acris acri acrem acri');
    expect(noun(acer, 'pl', 'n')).toBe('acria acrium acribus acria acribus');
    expect(noun(P('adj-3', 'omnis', 'omnis, omne'), 'sg', 'n')).toBe('omne omnis omni omne omni');
    expect(noun(P('adj-3', 'felix', 'felix, felicis'), 'pl', 'm')).toBe('felices felicium felicibus felices felicibus');
  });
  it('Pronomen', () => {
    expect(noun(P('pronomen', 'hic'), 'sg', 'm')).toBe('hic huius huic hunc hoc');
    expect(noun(P('pronomen', 'hic'), 'pl', 'n')).toBe('haec horum his haec his');
    expect(noun(P('pronomen', 'ille'), 'sg', 'f')).toBe('illa illius illi illam illa');
    expect(noun(P('pronomen', 'qui'), 'pl', 'm')).toBe('qui quorum quibus quos quibus');
    expect(noun(P('pronomen', 'qui'), 'sg', 'n')).toBe('quod cuius cui quod quo');
    const is = P('pronomen', 'is');
    expect(analyzeForm('eum', is).map((c) => c.label)).toEqual(['Akkusativ Singular Maskulinum']);
    expect(analyzeForm('eorum', is)).toHaveLength(2);
    expect(P('pronomen', 'ego').cells.map((c) => c.forms[0])).toEqual(expect.arrayContaining(['ego', 'mei', 'mihi', 'me']));
  });
});

describe('Latein: Verben', () => {
  const laudare = P('verb-a', 'laudare', 'laudare, laudo, laudavi, laudatum');
  it('laudare in allen Tempora', () => {
    expect(group(laudare, 'Präsens Indikativ Aktiv')).toBe('laudo laudas laudat laudamus laudatis laudant');
    expect(group(laudare, 'Imperfekt Indikativ Aktiv')).toBe('laudabam laudabas laudabat laudabamus laudabatis laudabant');
    expect(group(laudare, 'Futur I Indikativ Aktiv')).toBe('laudabo laudabis laudabit laudabimus laudabitis laudabunt');
    expect(group(laudare, 'Perfekt Indikativ Aktiv')).toBe('laudavi laudavisti laudavit laudavimus laudavistis laudaverunt');
    expect(group(laudare, 'Plusquamperfekt Indikativ Aktiv')).toBe('laudaveram laudaveras laudaverat laudaveramus laudaveratis laudaverant');
    expect(group(laudare, 'Futur II Indikativ Aktiv')).toBe('laudavero laudaveris laudaverit laudaverimus laudaveritis laudaverint');
    expect(group(laudare, 'Präsens Konjunktiv Aktiv')).toBe('laudem laudes laudet laudemus laudetis laudent');
    expect(group(laudare, 'Imperfekt Konjunktiv Aktiv')).toBe('laudarem laudares laudaret laudaremus laudaretis laudarent');
    expect(group(laudare, 'Perfekt Konjunktiv Aktiv')).toBe('laudaverim laudaveris laudaverit laudaverimus laudaveritis laudaverint');
    expect(group(laudare, 'Plusquamperfekt Konjunktiv Aktiv')).toBe('laudavissem laudavisses laudavisset laudavissemus laudavissetis laudavissent');
    expect(group(laudare, 'Präsens Indikativ Passiv')).toBe('laudor laudaris laudatur laudamur laudamini laudantur');
    expect(group(laudare, 'Imperfekt Indikativ Passiv')).toBe('laudabar laudabaris laudabatur laudabamur laudabamini laudabantur');
    expect(group(laudare, 'Futur I Indikativ Passiv')).toBe('laudabor laudaberis laudabitur laudabimur laudabimini laudabuntur');
    expect(group(laudare, 'Präsens Konjunktiv Passiv')).toBe('lauder lauderis laudetur laudemur laudemini laudentur');
    expect(group(laudare, 'Imperfekt Konjunktiv Passiv')).toBe('laudarer laudareris laudaretur laudaremur laudaremini laudarentur');
    expect(group(laudare, 'Perfekt Indikativ Passiv')).toBe('laudatus sum laudatus es laudatus est laudati sumus laudati estis laudati sunt');
    expect(group(laudare, 'Imperativ')).toBe('lauda laudate');
  });
  it('mehrdeutige Formen: laudaveris, laudavere', () => {
    expect(labels('laudaveris', laudare)).toHaveLength(2);
    expect(labels('laudavere', laudare)).toEqual(['3. Person Plural Perfekt Indikativ Aktiv']);
  });
  it('die übrigen Konjugationen', () => {
    const monere = P('verb-e', 'monere', 'monere, moneo, monui, monitum');
    expect(group(monere, 'Präsens Indikativ Aktiv')).toBe('moneo mones monet monemus monetis monent');
    expect(group(monere, 'Präsens Konjunktiv Aktiv')).toBe('moneam moneas moneat moneamus moneatis moneant');
    const regere = P('verb-kons', 'regere', 'regere, rego, rexi, rectum');
    expect(group(regere, 'Präsens Indikativ Aktiv')).toBe('rego regis regit regimus regitis regunt');
    expect(group(regere, 'Futur I Indikativ Aktiv')).toBe('regam reges reget regemus regetis regent');
    expect(group(regere, 'Präsens Indikativ Passiv')).toBe('regor regeris regitur regimur regimini reguntur');
    const audire = P('verb-i', 'audire', 'audire, audio, audivi, auditum');
    expect(group(audire, 'Präsens Indikativ Aktiv')).toBe('audio audis audit audimus auditis audiunt');
    expect(group(audire, 'Imperfekt Indikativ Aktiv')).toBe('audiebam audiebas audiebat audiebamus audiebatis audiebant');
    const capere = P('verb-kurz-i', 'capere', 'capere, capio, cepi, captum');
    expect(group(capere, 'Präsens Indikativ Aktiv')).toBe('capio capis capit capimus capitis capiunt');
    expect(group(capere, 'Präsens Indikativ Passiv')).toBe('capior caperis capitur capimur capimini capiuntur');
    expect(group(capere, 'Imperfekt Konjunktiv Aktiv')).toBe('caperem caperes caperet caperemus caperetis caperent');
  });
  it('Imperative ohne -e: dic, duc, fac, fer', () => {
    expect(group(P('verb-kons', 'dicere', 'dicere, dico, dixi, dictum'), 'Imperativ')).toBe('dic dicite');
    expect(group(P('verb-kons', 'ducere', 'ducere, duco, duxi, ductum'), 'Imperativ')).toBe('duc ducite');
    expect(group(P('verb-kurz-i', 'facere', 'facere, facio, feci, factum'), 'Imperativ')).toBe('fac facite');
    expect(group(P('verb-unreg', 'ferre'), 'Imperativ')).toBe('fer ferte');
  });
  it('unregelmäßige Verben', () => {
    const forms = (w: string, title: string): string => group(P('verb-unreg', w), title);
    expect(forms('esse', 'Präsens Indikativ')).toBe('sum es est sumus estis sunt');
    expect(forms('esse', 'Futur I Indikativ')).toBe('ero eris erit erimus eritis erunt');
    expect(forms('esse', 'Präsens Konjunktiv')).toBe('sim sis sit simus sitis sint');
    expect(forms('posse', 'Präsens Indikativ')).toBe('possum potes potest possumus potestis possunt');
    expect(forms('posse', 'Imperfekt Konjunktiv')).toBe('possem posses posset possemus possetis possent');
    expect(forms('ire', 'Präsens Indikativ Aktiv')).toBe('eo is it imus itis eunt');
    expect(forms('ire', 'Futur I Indikativ Aktiv')).toBe('ibo ibis ibit ibimus ibitis ibunt');
    expect(forms('velle', 'Präsens Indikativ')).toBe('volo vis vult volumus vultis volunt');
    expect(forms('nolle', 'Präsens Indikativ')).toBe('nolo non vis non vult nolumus non vultis nolunt');
    expect(forms('malle', 'Präsens Indikativ')).toBe('malo mavis mavult malumus mavultis malunt');
    expect(forms('malle', 'Präsens Konjunktiv')).toBe('malim malis malit malimus malitis malint');
    expect(forms('ferre', 'Präsens Indikativ Aktiv')).toBe('fero fers fert ferimus fertis ferunt');
    expect(forms('ferre', 'Präsens Indikativ Passiv')).toBe('feror ferris fertur ferimur ferimini feruntur');
  });
  it('Deponentien haben kein Aktiv-Merkmal und lassen sich trotzdem auswählen', () => {
    const p = P('verb-a', 'hortari', 'hortari, hortor, hortatus sum');
    expect(group(p, 'Präsens Indikativ')).toBe('hortor hortaris hortatur hortamur hortamini hortantur');
    expect(group(p, 'Imperativ')).toBe('hortare hortamini');
    expect(readWordForms({ language: 'la', paradigm: 'verb-a', word: 'hortari', stems: 'hortari, hortor, hortatus sum', rows: 'präsens' }).cells).toHaveLength(6);
  });
});

describe('Latein: Feld „Reihen“', () => {
  const count = (rows: string): number => readWordForms({ language: 'la', paradigm: 'verb-a', word: 'laudare', stems: 'laudare, laudo, laudavi, laudatum', rows }).cells.length;
  it('ohne Angabe gelten Indikativ und Aktiv', () => {
    expect(count('präsens')).toBe(6);
    expect(count('präsens aktiv passiv')).toBe(12);
    expect(count('präsens konjunktiv')).toBe(6);
    expect(count('perfekt 3sg; imperativ')).toBe(3);
    expect(count('Futur II')).toBe(6);
  });
  it('meldet unbekannte Merkmale', () => {
    expect(() => count('präsens quatsch')).toThrow(/quatsch/);
  });
  it('ohne Reihen kommt alles', () => {
    const p = P('nomen-a', 'amica', 'amica, amicae, f');
    expect(selectCells(p, '')).toHaveLength(p.cells.length);
  });
});
