/*
 * Starke und unregelmäßige deutsche Verben, eigene Zusammenstellung nach der Standardsprache. Spalten: Infinitiv, du-Form, er-Form,
 * Präteritum (ich), Partizip II, Hilfsverb, Konjunktiv II (ich), Imperativ Singular. „/“ trennt gleich gute Formen.
 */
export interface GermanStrong {
  du: string;
  er: string;
  past: string;
  participle: string;
  aux: readonly ('haben' | 'sein')[];
  subjunctive: readonly string[];
  imperative: readonly string[];
}

const RAW = `beginnen|beginnst|beginnt|begann|begonnen|haben|begänne/begönne|beginne/beginn
beißen|beißt|beißt|biss|gebissen|haben|bisse|beiß/beiße
biegen|biegst|biegt|bog|gebogen|haben|böge|bieg/biege
bieten|bietest|bietet|bot|geboten|haben|böte|biete/biet
binden|bindest|bindet|band|gebunden|haben|bände|binde/bind
bitten|bittest|bittet|bat|gebeten|haben|bäte|bitte
bleiben|bleibst|bleibt|blieb|geblieben|sein|bliebe|bleib/bleibe
braten|brätst|brät|briet|gebraten|haben|briete|brate/brat
brechen|brichst|bricht|brach|gebrochen|haben/sein|bräche|brich
brennen|brennst|brennt|brannte|gebrannt|haben|brennte|brenne/brenn
bringen|bringst|bringt|brachte|gebracht|haben|brächte|bring/bringe
denken|denkst|denkt|dachte|gedacht|haben|dächte|denk/denke
essen|isst|isst|aß|gegessen|haben|äße|iss
fahren|fährst|fährt|fuhr|gefahren|sein/haben|führe|fahr/fahre
fallen|fällst|fällt|fiel|gefallen|sein|fiele|fall/falle
fangen|fängst|fängt|fing|gefangen|haben|finge|fang/fange
finden|findest|findet|fand|gefunden|haben|fände|finde/find
fliegen|fliegst|fliegt|flog|geflogen|sein/haben|flöge|flieg/fliege
fließen|fließt|fließt|floss|geflossen|sein|flösse|fließ/fließe
fressen|frisst|frisst|fraß|gefressen|haben|fräße|friss
frieren|frierst|friert|fror|gefroren|haben|fröre|frier/friere
geben|gibst|gibt|gab|gegeben|haben|gäbe|gib
gehen|gehst|geht|ging|gegangen|sein|ginge|geh/gehe
gelingen|gelingst|gelingt|gelang|gelungen|sein|gelänge|-
genießen|genießt|genießt|genoss|genossen|haben|genösse|genieß/genieße
gewinnen|gewinnst|gewinnt|gewann|gewonnen|haben|gewänne/gewönne|gewinne/gewinn
gießen|gießt|gießt|goss|gegossen|haben|gösse|gieß/gieße
graben|gräbst|gräbt|grub|gegraben|haben|grübe|grab/grabe
greifen|greifst|greift|griff|gegriffen|haben|griffe|greif/greife
halten|hältst|hält|hielt|gehalten|haben|hielte|halt/halte
hängen|hängst|hängt|hing|gehangen|haben|hinge|häng/hänge
heben|hebst|hebt|hob|gehoben|haben|höbe|heb/hebe
heißen|heißt|heißt|hieß|geheißen|haben|hieße|heiß/heiße
helfen|hilfst|hilft|half|geholfen|haben|hülfe/hälfe|hilf
kennen|kennst|kennt|kannte|gekannt|haben|kennte|kenne/kenn
klingen|klingst|klingt|klang|geklungen|haben|klänge|kling/klinge
kommen|kommst|kommt|kam|gekommen|sein|käme|komm/komme
kriechen|kriechst|kriecht|kroch|gekrochen|sein|kröche|kriech/krieche
laden|lädst|lädt|lud|geladen|haben|lüde|lade/lad
lassen|lässt|lässt|ließ|gelassen|haben|ließe|lass/lasse
laufen|läufst|läuft|lief|gelaufen|sein|liefe|lauf/laufe
leiden|leidest|leidet|litt|gelitten|haben|litte|leide/leid
leihen|leihst|leiht|lieh|geliehen|haben|liehe|leih/leihe
lesen|liest|liest|las|gelesen|haben|läse|lies
liegen|liegst|liegt|lag|gelegen|haben|läge|lieg/liege
lügen|lügst|lügt|log|gelogen|haben|löge|lüg/lüge
nehmen|nimmst|nimmt|nahm|genommen|haben|nähme|nimm
nennen|nennst|nennt|nannte|genannt|haben|nennte|nenne/nenn
raten|rätst|rät|riet|geraten|haben|riete|rate/rat
reißen|reißt|reißt|riss|gerissen|haben|risse|reiß/reiße
reiten|reitest|reitet|ritt|geritten|sein/haben|ritte|reite/reit
rennen|rennst|rennt|rannte|gerannt|sein|rennte|renne/renn
riechen|riechst|riecht|roch|gerochen|haben|röche|riech/rieche
rufen|rufst|ruft|rief|gerufen|haben|riefe|ruf/rufe
scheinen|scheinst|scheint|schien|geschienen|haben|schiene|scheine/schein
schieben|schiebst|schiebt|schob|geschoben|haben|schöbe|schieb/schiebe
schießen|schießt|schießt|schoss|geschossen|haben|schösse|schieß/schieße
schlafen|schläfst|schläft|schlief|geschlafen|haben|schliefe|schlaf/schlafe
schlagen|schlägst|schlägt|schlug|geschlagen|haben|schlüge|schlag/schlage
schließen|schließt|schließt|schloss|geschlossen|haben|schlösse|schließ/schließe
schneiden|schneidest|schneidet|schnitt|geschnitten|haben|schnitte|schneide/schneid
schreiben|schreibst|schreibt|schrieb|geschrieben|haben|schriebe|schreib/schreibe
schweigen|schweigst|schweigt|schwieg|geschwiegen|haben|schwiege|schweig/schweige
schwimmen|schwimmst|schwimmt|schwamm|geschwommen|sein/haben|schwömme/schwämme|schwimm/schwimme
sehen|siehst|sieht|sah|gesehen|haben|sähe|sieh
singen|singst|singt|sang|gesungen|haben|sänge|sing/singe
sinken|sinkst|sinkt|sank|gesunken|sein|sänke|sink/sinke
sitzen|sitzt|sitzt|saß|gesessen|haben|säße|sitz/sitze
sprechen|sprichst|spricht|sprach|gesprochen|haben|spräche|sprich
springen|springst|springt|sprang|gesprungen|sein|spränge|spring/springe
stehen|stehst|steht|stand|gestanden|haben|stünde/stände|steh/stehe
stehlen|stiehlst|stiehlt|stahl|gestohlen|haben|stähle/stöhle|stiehl
steigen|steigst|steigt|stieg|gestiegen|sein|stiege|steig/steige
sterben|stirbst|stirbt|starb|gestorben|sein|stürbe|stirb
streiten|streitest|streitet|stritt|gestritten|haben|stritte|streite/streit
tragen|trägst|trägt|trug|getragen|haben|trüge|trag/trage
treffen|triffst|trifft|traf|getroffen|haben|träfe|triff
treiben|treibst|treibt|trieb|getrieben|haben|triebe|treib/treibe
treten|trittst|tritt|trat|getreten|haben/sein|träte|tritt
trinken|trinkst|trinkt|trank|getrunken|haben|tränke|trink/trinke
vergessen|vergisst|vergisst|vergaß|vergessen|haben|vergäße|vergiss
verlieren|verlierst|verliert|verlor|verloren|haben|verlöre|verlier/verliere
wachsen|wächst|wächst|wuchs|gewachsen|sein|wüchse|wachs/wachse
waschen|wäschst|wäscht|wusch|gewaschen|haben|wüsche|wasch/wasche
werfen|wirfst|wirft|warf|geworfen|haben|würfe|wirf
ziehen|ziehst|zieht|zog|gezogen|haben/sein|zöge|zieh/ziehe`;

export const GERMAN_STRONG: Readonly<Record<string, GermanStrong>> = Object.fromEntries(
  RAW.split('\n').map((line) => {
    const [inf, du, er, past, participle, aux, subjunctive, imperative] = line.split('|') as string[];
    return [inf!, { du: du!, er: er!, past: past!, participle: participle!, aux: aux!.split('/') as ('haben' | 'sein')[], subjunctive: subjunctive!.split('/'), imperative: imperative === '-' ? [] : imperative!.split('/') }];
  }),
);

/** Ganz unregelmäßige Verben: sechs Formen je Reihe (ich, du, er, wir, ihr, sie). */
export interface GermanTable {
  present: string;
  past: string;
  subjunctive1: string;
  subjunctive2: string;
  participle: string;
  aux: 'haben' | 'sein';
  imperative?: readonly [string, string];
}

export const GERMAN_TABLES: Readonly<Record<string, GermanTable>> = {
  sein: { present: 'bin bist ist sind seid sind', past: 'war warst war waren wart waren', subjunctive1: 'sei seist/seiest sei seien seiet seien', subjunctive2: 'wäre wärst/wärest wäre wären wärt/wäret wären', participle: 'gewesen', aux: 'sein', imperative: ['sei', 'seid'] },
  haben: { present: 'habe hast hat haben habt haben', past: 'hatte hattest hatte hatten hattet hatten', subjunctive1: 'habe habest habe haben habet haben', subjunctive2: 'hätte hättest hätte hätten hättet hätten', participle: 'gehabt', aux: 'haben', imperative: ['hab/habe', 'habt'] },
  werden: { present: 'werde wirst wird werden werdet werden', past: 'wurde wurdest wurde wurden wurdet wurden', subjunctive1: 'werde werdest werde werden werdet werden', subjunctive2: 'würde würdest würde würden würdet würden', participle: 'geworden', aux: 'sein', imperative: ['werde', 'werdet'] },
  wissen: { present: 'weiß weißt weiß wissen wisst wissen', past: 'wusste wusstest wusste wussten wusstet wussten', subjunctive1: 'wisse wissest wisse wissen wisset wissen', subjunctive2: 'wüsste wüsstest wüsste wüssten wüsstet wüssten', participle: 'gewusst', aux: 'haben', imperative: ['wisse', 'wisst'] },
  tun: { present: 'tue tust tut tun tut tun', past: 'tat tatest/tatst tat taten tatet taten', subjunctive1: 'tue tuest tue tuen tuet tuen', subjunctive2: 'täte tätest täte täten tätet täten', participle: 'getan', aux: 'haben', imperative: ['tu/tue', 'tut'] },
  können: { present: 'kann kannst kann können könnt können', past: 'konnte konntest konnte konnten konntet konnten', subjunctive1: 'könne könnest könne können könnet können', subjunctive2: 'könnte könntest könnte könnten könntet könnten', participle: 'gekonnt', aux: 'haben' },
  müssen: { present: 'muss musst muss müssen müsst müssen', past: 'musste musstest musste mussten musstet mussten', subjunctive1: 'müsse müssest müsse müssen müsset müssen', subjunctive2: 'müsste müsstest müsste müssten müsstet müssten', participle: 'gemusst', aux: 'haben' },
  dürfen: { present: 'darf darfst darf dürfen dürft dürfen', past: 'durfte durftest durfte durften durftet durften', subjunctive1: 'dürfe dürfest dürfe dürfen dürfet dürfen', subjunctive2: 'dürfte dürftest dürfte dürften dürftet dürften', participle: 'gedurft', aux: 'haben' },
  sollen: { present: 'soll sollst soll sollen sollt sollen', past: 'sollte solltest sollte sollten solltet sollten', subjunctive1: 'solle sollest solle sollen sollet sollen', subjunctive2: 'sollte solltest sollte sollten solltet sollten', participle: 'gesollt', aux: 'haben' },
  wollen: { present: 'will willst will wollen wollt wollen', past: 'wollte wolltest wollte wollten wolltet wollten', subjunctive1: 'wolle wollest wolle wollen wollet wollen', subjunctive2: 'wollte wolltest wollte wollten wolltet wollten', participle: 'gewollt', aux: 'haben' },
  mögen: { present: 'mag magst mag mögen mögt mögen', past: 'mochte mochtest mochte mochten mochtet mochten', subjunctive1: 'möge mögest möge mögen möget mögen', subjunctive2: 'möchte möchtest möchte möchten möchtet möchten', participle: 'gemocht', aux: 'haben' },
};

/** Schwache Verben mit „sein“; alle übrigen schwachen ohne Angabe bilden das Perfekt mit „haben“. */
export const GERMAN_WEAK_SEIN: ReadonlySet<string> = new Set('reisen wandern folgen passieren landen begegnen klettern eilen stolpern verreisen'.split(' '));

/** Starke Verben, die nicht in der Liste stehen: als schwach gebildet wären sie falsch. */
export const GERMAN_OTHER_STRONG: ReadonlySet<string> = new Set(
  'backen befehlen bergen bersten betrügen bewegen blasen dreschen dringen empfehlen erlöschen erschrecken fechten flechten fliehen gären gebären gedeihen gelten genesen geschehen gleichen gleiten glimmen hauen kneifen löschen meiden melken messen pfeifen preisen quellen reiben ringen rinnen salzen saufen saugen schaffen scheiden schelten scheren schinden schleichen schleifen schlingen schmeißen schmelzen schreien schreiten schwellen schwinden schwingen schwören senden sieden spalten speien spinnen sprießen stechen stinken stoßen streichen trügen verderben verzeihen wägen weichen weisen wenden werben wiegen winden wringen zwingen mahlen lingen misslingen sinnen schallen triefen schleißen spleißen stieben dingen küren ginnen lieren winnen schehen'.split(' '),
);
