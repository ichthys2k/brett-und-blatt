/*
 * Feste Formen für Latein (ohne Längenzeichen): Pronomen und unregelmäßige Verben. Eigene Zusammenstellung nach der Schulgrammatik.
 * Mehrere Formen einer Zelle trennt „/“, „-“ heißt: gibt es nicht. Verben je Reihe: 1. 2. 3. Person Singular, 1. 2. 3. Person Plural.
 */

/** Personalpronomen: Nominativ, Genitiv, Dativ, Akkusativ, Ablativ. */
export const LATIN_PERSONAL: Readonly<Record<string, { sg?: string; pl?: string }>> = {
  ego: { sg: 'ego mei mihi me me' },
  tu: { sg: 'tu tui tibi te te' },
  nos: { pl: 'nos nostri/nostrum nobis nos nobis' },
  vos: { pl: 'vos vestri/vestrum vobis vos vobis' },
};

/** Reflexivpronomen: für Singular und Plural gleich. */
export const LATIN_REFLEXIVE = '- sui sibi se se';

/** Je Genus (m, f, n) und Numerus: Nominativ, Genitiv, Dativ, Akkusativ, Ablativ. */
export const LATIN_PRONOUNS: Readonly<Record<string, { m: [string, string]; f: [string, string]; n: [string, string] }>> = {
  is: {
    m: ['is eius ei eum eo', 'ei/ii eorum eis/iis eos eis/iis'],
    f: ['ea eius ei eam ea', 'eae earum eis/iis eas eis/iis'],
    n: ['id eius ei id eo', 'ea eorum eis/iis ea eis/iis'],
  },
  idem: {
    m: ['idem eiusdem eidem eundem eodem', 'eidem/iidem/idem eorundem eisdem/iisdem eosdem eisdem/iisdem'],
    f: ['eadem eiusdem eidem eandem eadem', 'eaedem earundem eisdem/iisdem easdem eisdem/iisdem'],
    n: ['idem eiusdem eidem idem eodem', 'eadem eorundem eisdem/iisdem eadem eisdem/iisdem'],
  },
  hic: {
    m: ['hic huius huic hunc hoc', 'hi horum his hos his'],
    f: ['haec huius huic hanc hac', 'hae harum his has his'],
    n: ['hoc huius huic hoc hoc', 'haec horum his haec his'],
  },
  ille: {
    m: ['ille illius illi illum illo', 'illi illorum illis illos illis'],
    f: ['illa illius illi illam illa', 'illae illarum illis illas illis'],
    n: ['illud illius illi illud illo', 'illa illorum illis illa illis'],
  },
  iste: {
    m: ['iste istius isti istum isto', 'isti istorum istis istos istis'],
    f: ['ista istius isti istam ista', 'istae istarum istis istas istis'],
    n: ['istud istius isti istud isto', 'ista istorum istis ista istis'],
  },
  ipse: {
    m: ['ipse ipsius ipsi ipsum ipso', 'ipsi ipsorum ipsis ipsos ipsis'],
    f: ['ipsa ipsius ipsi ipsam ipsa', 'ipsae ipsarum ipsis ipsas ipsis'],
    n: ['ipsum ipsius ipsi ipsum ipso', 'ipsa ipsorum ipsis ipsa ipsis'],
  },
  qui: {
    m: ['qui cuius cui quem quo', 'qui quorum quibus quos quibus'],
    f: ['quae cuius cui quam qua', 'quae quarum quibus quas quibus'],
    n: ['quod cuius cui quod quo', 'quae quorum quibus quae quibus'],
  },
};

/** Fragepronomen quis? (Person) und quid? (Sache), nur Singular. */
export const LATIN_QUIS = { person: 'quis cuius cui quem quo', sache: 'quid - - quid -' } as const;

/** Präsensstamm der unregelmäßigen Verben; Perfektstamm und PPP kommen aus den Stammformen. */
export interface LatinIrregular {
  /** Stammformen: Infinitiv, 1. Sg. Präsens, 1. Sg. Perfekt, PPP bzw. „-“. */
  stems: readonly [string, string, string, string];
  /** Reihen `Tempus-Modus` bzw. mit `-p` Passiv. */
  rows: Readonly<Record<string, string>>;
  imperative?: readonly [string, string];
  infinitivePassive?: string;
  /** Partizip Präsens: Nominativ, Genitiv. */
  present?: readonly [string, string];
  gerundStem?: string;
  /** Partizip Futur Aktiv. */
  future?: string;
}

export const LATIN_IRREGULAR: Readonly<Record<string, LatinIrregular>> = {
  esse: {
    stems: ['esse', 'sum', 'fui', '-'],
    rows: {
      'pr-i': 'sum es est sumus estis sunt',
      'im-i': 'eram eras erat eramus eratis erant',
      'f1-i': 'ero eris erit erimus eritis erunt',
      'pr-k': 'sim sis sit simus sitis sint',
      'im-k': 'essem esses esset essemus essetis essent',
    },
    imperative: ['es', 'este'],
    future: 'futurus',
  },
  posse: {
    stems: ['posse', 'possum', 'potui', '-'],
    rows: {
      'pr-i': 'possum potes potest possumus potestis possunt',
      'im-i': 'poteram poteras poterat poteramus poteratis poterant',
      'f1-i': 'potero poteris poterit poterimus poteritis poterunt',
      'pr-k': 'possim possis possit possimus possitis possint',
      'im-k': 'possem posses posset possemus possetis possent',
    },
  },
  ire: {
    stems: ['ire', 'eo', 'ii', 'itum'],
    rows: {
      'pr-i': 'eo is it imus itis eunt',
      'im-i': 'ibam ibas ibat ibamus ibatis ibant',
      'f1-i': 'ibo ibis ibit ibimus ibitis ibunt',
      'pr-k': 'eam eas eat eamus eatis eant',
      'im-k': 'irem ires iret iremus iretis irent',
    },
    imperative: ['i', 'ite'],
    present: ['iens', 'euntis'],
    gerundStem: 'eund',
  },
  velle: {
    stems: ['velle', 'volo', 'volui', '-'],
    rows: {
      'pr-i': 'volo vis vult volumus vultis volunt',
      'im-i': 'volebam volebas volebat volebamus volebatis volebant',
      'f1-i': 'volam voles volet volemus voletis volent',
      'pr-k': 'velim velis velit velimus velitis velint',
      'im-k': 'vellem velles vellet vellemus velletis vellent',
    },
    present: ['volens', 'volentis'],
  },
  nolle: {
    stems: ['nolle', 'nolo', 'nolui', '-'],
    rows: {
      'pr-i': 'nolo non_vis non_vult nolumus non_vultis nolunt',
      'im-i': 'nolebam nolebas nolebat nolebamus nolebatis nolebant',
      'f1-i': 'nolam noles nolet nolemus noletis nolent',
      'pr-k': 'nolim nolis nolit nolimus nolitis nolint',
      'im-k': 'nollem nolles nollet nollemus nolletis nollent',
    },
    imperative: ['noli', 'nolite'],
    present: ['nolens', 'nolentis'],
  },
  malle: {
    stems: ['malle', 'malo', 'malui', '-'],
    rows: {
      'pr-i': 'malo mavis mavult malumus mavultis malunt',
      'im-i': 'malebam malebas malebat malebamus malebatis malebant',
      'f1-i': 'malam males malet malemus maletis malent',
      'pr-k': 'malim malis malit malimus malitis malint',
      'im-k': 'mallem malles mallet mallemus malletis mallent',
    },
  },
  ferre: {
    stems: ['ferre', 'fero', 'tuli', 'latum'],
    rows: {
      'pr-i': 'fero fers fert ferimus fertis ferunt',
      'im-i': 'ferebam ferebas ferebat ferebamus ferebatis ferebant',
      'f1-i': 'feram feres feret feremus feretis ferent',
      'pr-k': 'feram feras ferat feramus feratis ferant',
      'im-k': 'ferrem ferres ferret ferremus ferretis ferrent',
      'pr-i-p': 'feror ferris fertur ferimur ferimini feruntur',
      'im-i-p': 'ferebar ferebaris ferebatur ferebamur ferebamini ferebantur',
      'f1-i-p': 'ferar fereris feretur feremur feremini ferentur',
      'pr-k-p': 'ferar feraris feratur feramur feramini ferantur',
      'im-k-p': 'ferrer ferreris ferretur ferremur ferremini ferrentur',
    },
    imperative: ['fer', 'ferte'],
    infinitivePassive: 'ferri',
    present: ['ferens', 'ferentis'],
    gerundStem: 'ferend',
  },
  fieri: {
    stems: ['fieri', 'fio', 'factus sum', '-'],
    rows: {
      'pr-i': 'fio fis fit fimus fitis fiunt',
      'im-i': 'fiebam fiebas fiebat fiebamus fiebatis fiebant',
      'f1-i': 'fiam fies fiet fiemus fietis fient',
      'pr-k': 'fiam fias fiat fiamus fiatis fiant',
      'im-k': 'fierem fieres fieret fieremus fieretis fierent',
    },
  },
};
