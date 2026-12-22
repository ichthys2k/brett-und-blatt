/*
 * Unregelmäßige französische Verben: sechs Präsensformen, Participe passé, Futurstamm und nur dort weitere Angaben, wo die Formen nicht aus
 * dem Präsens folgen (Imparfait aus „nous“, Subjonctif aus „ils“ und „nous“). Eigene Zusammenstellung. Schreibweise nach der herkömmlichen
 * Rechtschreibung; Varianten von 1990 stehen nach „/“.
 */
export interface FrenchIrregular {
  /** je, tu, il, nous, vous, ils. */
  present: string;
  participle: string;
  future: string;
  /** Imparfait-Stamm, wenn er nicht aus „nous“ folgt. */
  imperfect?: string;
  /** Subjonctif présent, sechs Formen. */
  subjunctive?: string;
  /** Impératif: tu, nous, vous; „-“ = keiner. */
  imperative?: string;
  /** Participe présent, wenn es nicht aus „nous“ folgt. */
  gerund?: string;
}

const V = (present: string, participle: string, future: string, rest: Omit<FrenchIrregular, 'present' | 'participle' | 'future'> = {}): FrenchIrregular => ({ present, participle, future, ...rest });

export const FRENCH_IRREGULAR: Readonly<Record<string, FrenchIrregular>> = {
  être: V('suis es est sommes êtes sont', 'été', 'ser', { imperfect: 'ét', subjunctive: 'sois sois soit soyons soyez soient', imperative: 'sois soyons soyez', gerund: 'étant' }),
  avoir: V('ai as a avons avez ont', 'eu', 'aur', { subjunctive: 'aie aies ait ayons ayez aient', imperative: 'aie ayons ayez', gerund: 'ayant' }),
  aller: V('vais vas va allons allez vont', 'allé', 'ir', { subjunctive: 'aille ailles aille allions alliez aillent', imperative: 'va allons allez' }),
  faire: V('fais fais fait faisons faites font', 'fait', 'fer', { subjunctive: 'fasse fasses fasse fassions fassiez fassent' }),
  pouvoir: V('peux peux peut pouvons pouvez peuvent', 'pu', 'pourr', { subjunctive: 'puisse puisses puisse puissions puissiez puissent', imperative: '-' }),
  vouloir: V('veux veux veut voulons voulez veulent', 'voulu', 'voudr', { subjunctive: 'veuille veuilles veuille voulions vouliez veuillent', imperative: 'veuille veuillons veuillez' }),
  devoir: V('dois dois doit devons devez doivent', 'dû', 'devr', { imperative: '-' }),
  savoir: V('sais sais sait savons savez savent', 'su', 'saur', { subjunctive: 'sache saches sache sachions sachiez sachent', imperative: 'sache sachons sachez', gerund: 'sachant' }),
  valoir: V('vaux vaux vaut valons valez valent', 'valu', 'vaudr', { subjunctive: 'vaille vailles vaille valions valiez vaillent', imperative: '-' }),
  venir: V('viens viens vient venons venez viennent', 'venu', 'viendr'),
  tenir: V('tiens tiens tient tenons tenez tiennent', 'tenu', 'tiendr'),
  prendre: V('prends prends prend prenons prenez prennent', 'pris', 'prendr'),
  mettre: V('mets mets met mettons mettez mettent', 'mis', 'mettr'),
  battre: V('bats bats bat battons battez battent', 'battu', 'battr'),
  dire: V('dis dis dit disons dites disent', 'dit', 'dir'),
  lire: V('lis lis lit lisons lisez lisent', 'lu', 'lir'),
  écrire: V('écris écris écrit écrivons écrivez écrivent', 'écrit', 'écrir'),
  rire: V('ris ris rit rions riez rient', 'ri', 'rir'),
  conduire: V('conduis conduis conduit conduisons conduisez conduisent', 'conduit', 'conduir'),
  construire: V('construis construis construit construisons construisez construisent', 'construit', 'construir'),
  traduire: V('traduis traduis traduit traduisons traduisez traduisent', 'traduit', 'traduir'),
  produire: V('produis produis produit produisons produisez produisent', 'produit', 'produir'),
  détruire: V('détruis détruis détruit détruisons détruisez détruisent', 'détruit', 'détruir'),
  plaire: V('plais plais plaît/plait plaisons plaisez plaisent', 'plu', 'plair'),
  suivre: V('suis suis suit suivons suivez suivent', 'suivi', 'suivr'),
  vivre: V('vis vis vit vivons vivez vivent', 'vécu', 'vivr'),
  voir: V('vois vois voit voyons voyez voient', 'vu', 'verr'),
  croire: V('crois crois croit croyons croyez croient', 'cru', 'croir'),
  boire: V('bois bois boit buvons buvez boivent', 'bu', 'boir'),
  recevoir: V('reçois reçois reçoit recevons recevez reçoivent', 'reçu', 'recevr'),
  connaître: V('connais connais connaît/connait connaissons connaissez connaissent', 'connu', 'connaîtr/connaitr'),
  paraître: V('parais parais paraît/parait paraissons paraissez paraissent', 'paru', 'paraîtr/paraitr'),
  naître: V('nais nais naît/nait naissons naissez naissent', 'né', 'naîtr/naitr'),
  mourir: V('meurs meurs meurt mourons mourez meurent', 'mort', 'mourr'),
  courir: V('cours cours court courons courez courent', 'couru', 'courr'),
  ouvrir: V('ouvre ouvres ouvre ouvrons ouvrez ouvrent', 'ouvert', 'ouvrir'),
  couvrir: V('couvre couvres couvre couvrons couvrez couvrent', 'couvert', 'couvrir'),
  offrir: V('offre offres offre offrons offrez offrent', 'offert', 'offrir'),
  souffrir: V('souffre souffres souffre souffrons souffrez souffrent', 'souffert', 'souffrir'),
  cueillir: V('cueille cueilles cueille cueillons cueillez cueillent', 'cueilli', 'cueiller'),
  envoyer: V('envoie envoies envoie envoyons envoyez envoient', 'envoyé', 'enverr'),
  craindre: V('crains crains craint craignons craignez craignent', 'craint', 'craindr'),
  peindre: V('peins peins peint peignons peignez peignent', 'peint', 'peindr'),
  éteindre: V('éteins éteins éteint éteignons éteignez éteignent', 'éteint', 'éteindr'),
  joindre: V('joins joins joint joignons joignez joignent', 'joint', 'joindr'),
};

/** Zusammengesetzte Verben: Vorsilbe und Grundverb. */
export const FRENCH_COMPOUNDS: Readonly<Record<string, readonly [string, string]>> = {
  devenir: ['de', 'venir'],
  revenir: ['re', 'venir'],
  prévenir: ['pré', 'venir'],
  parvenir: ['par', 'venir'],
  intervenir: ['inter', 'venir'],
  'se souvenir': ['sou', 'venir'],
  obtenir: ['ob', 'tenir'],
  contenir: ['con', 'tenir'],
  retenir: ['re', 'tenir'],
  appartenir: ['appar', 'tenir'],
  soutenir: ['sou', 'tenir'],
  maintenir: ['main', 'tenir'],
  apprendre: ['ap', 'prendre'],
  comprendre: ['com', 'prendre'],
  surprendre: ['sur', 'prendre'],
  reprendre: ['re', 'prendre'],
  entreprendre: ['entre', 'prendre'],
  permettre: ['per', 'mettre'],
  promettre: ['pro', 'mettre'],
  remettre: ['re', 'mettre'],
  admettre: ['ad', 'mettre'],
  transmettre: ['trans', 'mettre'],
  soumettre: ['sou', 'mettre'],
  combattre: ['com', 'battre'],
  refaire: ['re', 'faire'],
  satisfaire: ['satis', 'faire'],
  redire: ['re', 'dire'],
  relire: ['re', 'lire'],
  élire: ['é', 'lire'],
  décrire: ['d', 'écrire'],
  inscrire: ['ins', 'crire'],
  apercevoir: ['aper', 'cevoir'],
  décevoir: ['dé', 'cevoir'],
  réduire: ['ré', 'duire'],
  introduire: ['intro', 'duire'],
  séduire: ['sé', 'duire'],
  reproduire: ['repro', 'duire'],
  accueillir: ['ac', 'cueillir'],
  sourire: ['sou', 'rire'],
  revoir: ['re', 'voir'],
  reconnaître: ['re', 'connaître'],
  disparaître: ['dis', 'paraître'],
  apparaître: ['ap', 'paraître'],
  découvrir: ['dé', 'couvrir'],
  parcourir: ['par', 'courir'],
  poursuivre: ['pour', 'suivre'],
  survivre: ['sur', 'vivre'],
  renvoyer: ['r', 'envoyer'],
  rejoindre: ['re', 'joindre'],
};

/** Weitere unregelmäßige Verben, die der Generator nicht kann: lieber eine Meldung als eine falsche Form. */
export const FRENCH_UNSUPPORTED = /(?:quérir|haïr|cueillir|saillir|faillir|bouillir|vêtir|asseoir|falloir|pleuvoir|voir|coudre|moudre|soudre|clure|vaincre|rompre|suffire|nuire|cuire|luire|taire|fuir|croître|aître|évoir|mouvoir|crire|traire|interdire|contredire|prédire)$/;

/** Passé composé mit „être“. „passer“, „monter“ usw. haben mit direktem Objekt „avoir“: im Feld „Stammformen“ angeben. */
export const FRENCH_ETRE: ReadonlySet<string> = new Set(
  'aller venir devenir revenir parvenir intervenir arriver partir repartir entrer rentrer sortir ressortir monter remonter descendre redescendre rester tomber retomber retourner naître mourir décéder'.split(' '),
);
export const FRENCH_BOTH_AUXILIARIES: ReadonlySet<string> = new Set('passer monter remonter descendre redescendre sortir ressortir rentrer retourner'.split(' '));

/** Verben auf -ir ohne -iss- (partir, dormir): der Singular verliert den letzten Konsonanten des Stamms. */
export const FRENCH_DORMIR: ReadonlySet<string> = new Set('partir repartir sortir ressortir dormir endormir rendormir servir desservir resservir sentir ressentir consentir mentir démentir'.split(' '));

/** -eler/-eter mit Verdopplung (appelle, jette), auch nach der Reform von 1990. */
export const FRENCH_DOUBLING: ReadonlySet<string> = new Set('appeler rappeler jeter rejeter projeter'.split(' '));
/** -eler/-eter mit accent grave (achète, gèle) schon immer; alle übrigen haben beide Schreibweisen. */
export const FRENCH_GRAVE: ReadonlySet<string> = new Set('acheter racheter geler congeler dégeler surgeler peler modeler harceler haleter marteler déceler ciseler démanteler'.split(' '));

/** Verben mit h aspiré: kein Apostroph (je hurle). */
export const FRENCH_H_ASPIRE = /^(?:h[aâ](?!bill|bit)|heurt|hiss|hoch|hurl|hu[eé])/;

/** Reflexive Verben, deren Participe passé nicht angeglichen wird („se“ ist indirektes Objekt). */
export const FRENCH_NO_AGREEMENT: ReadonlySet<string> = new Set('parler téléphoner écrire dire demander plaire rire sourire succéder ressembler mentir nuire'.split(' '));
