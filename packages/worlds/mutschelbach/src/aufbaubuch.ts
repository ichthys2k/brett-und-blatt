/*
 * Sammelbuch des Aufbauspiels (#2577, Z6): Gesteine, Pflanzen, Orte und Versuche. Gefunden wird, was man ausgräbt, fällt,
 * pflanzt oder baut (Taten aus `packages/graben`), und wovor man zu Fuß steht. Gemerkt werden nur die Kennungen, nur auf
 * diesem Gerät (`brett-und-blatt:sammelbuch`); keine Rangliste, keine Zeit, nichts sperrt etwas. Rein, ohne three, React und DOM.
 */
import type { Deed } from '@brett-und-blatt/graben';
import type { CollectionData, CollectionSection } from '@brett-und-blatt/hud/light';
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { baueBiome } from './biome';
import { ALLE_BIOME, BIOME, landschaftWelt } from './biome/index';
import { FernKacheln, fernOrte } from './fernKacheln';
import { LAGEN, rectWelt } from './lage';
import { ortschaft, type OrtschaftId } from './ortschaften';
import { ABSCHNITT } from './physik';
import type { Welt } from './welt';

export const AUFBAUBUCH_WORLD = 'aufbau';

/** Höchstens acht Abschnitte (Grenze der Ablage). */
export const AUFBAUBUCH_ABSCHNITTE = [
  { id: 'boden', title: 'Gesteine und Böden', noun: 'Gesteine', farbe: '#8c7a62' },
  { id: 'baeume', title: 'Bäume', noun: 'Bäume', farbe: '#2f7d46' },
  { id: 'kraut', title: 'Kräuter, Blumen und Pilze', noun: 'Kräuter', farbe: '#d14f7a' },
  { id: 'fernpflanzen', title: 'Pflanzen aus der Ferne', noun: 'ferne Pflanzen', farbe: '#4f9d8a' },
  { id: 'orte', title: 'Orte rund um die Stadt', noun: 'Orte', farbe: '#c4603a' },
  { id: 'fernorte', title: 'Orte in der Ferne', noun: 'ferne Orte', farbe: '#4f6fb5' },
  { id: 'versuche', title: 'Versuche am Boden', noun: 'Versuche am Boden', farbe: '#b08a2e' },
  { id: 'handwerk', title: 'Versuche mit Holz und Werkzeug', noun: 'Versuche mit Holz', farbe: '#8d6bb5' },
] as const;

export type AbschnittId = (typeof AUFBAUBUCH_ABSCHNITTE)[number]['id'];

export interface Sache {
  id: string;
  abschnitt: AbschnittId;
  name: string;
  /** Wo oder wie man es findet. */
  hinweis: string;
  /** Steht da, sobald es gefunden ist. */
  wissen: string;
  farbe?: string;
  /** Gefunden durch eine Tat beim Graben, Fällen oder Bauen. */
  tat?: (deed: Deed) => boolean;
  /** Gefunden, wenn man neben einem dieser Modelle steht. */
  modell?: RegExp;
  /** Gefunden an einem Ort einer Landschaft (`<Landschaft>/<Ort>`). */
  ort?: string;
  /** Gefunden in einer Ortschaft. */
  dorf?: OrtschaftId;
}

const gegraben = (material: number) => (d: Deed) => d.kind === 'dug' && d.material === material;
const geschuettet = (material: number) => (d: Deed) => d.kind === 'dumped' && d.material === material;

type Ohne = Omit<Sache, 'abschnitt'>;
const in_ = (abschnitt: AbschnittId, sachen: readonly Ohne[]): Sache[] => sachen.map((s) => ({ ...s, abschnitt }));

export const AUFBAUBUCH: readonly Sache[] = [
  ...in_('boden', [
    { id: 'erde', name: 'Erde', hinweis: 'Grab einfach oben in die Wiese', wissen: 'Liegt ganz oben. Lose Erde rutscht, bis die Böschung flach genug ist.', farbe: '#7b5a3a', tat: gegraben(1) },
    { id: 'lehm', name: 'Lehm', hinweis: 'Grab tiefer als die Erde', wissen: 'Feucht lässt er sich formen. Gebrannt wird daraus ein Ziegel.', farbe: '#b0683f', tat: gegraben(2) },
    { id: 'kalkstein', name: 'Kalkstein', hinweis: 'Grab bei den grauen Felsbrocken', wissen: 'Aus Resten von Meerestieren entstanden: Hier war einmal Meer.', farbe: '#d3ccb6', tat: gegraben(4) },
    { id: 'oelschiefer', name: 'Ölschiefer', hinweis: 'Am Schieferberg gleich unter dem Gras, im Tal tief unter dem Lehm', wissen: 'Dunkles Gestein in dünnen Blättern, in dem oft Versteinerungen liegen.', farbe: '#4f5257', tat: gegraben(5) },
    { id: 'bohnerz', name: 'Bohnerz', hinweis: 'Grab mit der Steinhacke bei den rostroten Brocken', wissen: 'Runde Körner wie Bohnen, in denen Eisen steckt. Auf der Alb wurde es früher gesammelt.', farbe: '#8e3f28', tat: gegraben(6) },
    { id: 'kiesel', name: 'Kleine Steine', hinweis: 'Such Steine am Boden, zum Beispiel bei den Sonnensteinen', wissen: 'Wasser und Frost brechen sie von größeren Felsen ab.', modell: /^stone_small/ },
    { id: 'brocken', name: 'Felsblock', hinweis: 'Such große runde Felsen', wissen: 'So ein Brocken wiegt schnell mehr als ein Auto.', modell: /^rock_large/ },
    { id: 'felsnadel', name: 'Felsnadel', hinweis: 'Such hohe, schmale Felsen', wissen: 'Bleibt stehen, wenn rundherum das weichere Gestein verwittert.', modell: /^rock_tall/ },
    { id: 'felswand', name: 'Felswand', hinweis: 'Such eine steile Wand aus Fels', wissen: 'An einer Wand sieht man die Schichten übereinander: unten die älteste.', modell: /^cliff_block/ },
    { id: 'felsbogen', name: 'Felsbogen', hinweis: 'In der Wüste steht ein Tor aus Stein', wissen: 'Wind und Sand schleifen das weiche Gestein heraus, der Bogen bleibt.', ort: 'wueste/felsentor' },
  ]),
  ...in_('baeume', [
    { id: 'buche', name: 'Buche', hinweis: 'Fäll oder pflanz eine Buche', wissen: 'Glatte graue Rinde. Ihr Holz ist hart und heizt gut.', tat: (d) => (d.kind === 'felled' || d.kind === 'wildFelled' || d.kind === 'planted') && d.species === 1 },
    { id: 'fichte', name: 'Fichte', hinweis: 'Fäll oder pflanz eine Fichte', wissen: 'Wächst schnell und gerade, gut für Balken und Bretter.', tat: (d) => (d.kind === 'felled' || d.kind === 'wildFelled' || d.kind === 'planted') && d.species === 2 },
    { id: 'stadtbaum', name: 'Stadtbaum', hinweis: 'Steh unter einem Baum in der Stadt', wissen: 'Stadtbäume spenden Schatten und kühlen heiße Plätze.', modell: /^tree(-high.*)?$/ },
    { id: 'eiche', name: 'Eiche', hinweis: 'Such auf der Streuobstwiese oder an der Achalm', wissen: 'Kann über 500 Jahre alt werden.', modell: /^tree_oak/ },
    { id: 'obstbaum', name: 'Obstbaum', hinweis: 'Such einen Baum mit breiter Krone auf der Streuobstwiese', wissen: 'Auf Streuobstwiesen stehen viele Sorten durcheinander.', modell: /^tree_fat/ },
    { id: 'kiefer', name: 'Tanne und Kiefer', hinweis: 'Such Nadelbäume am Berg', wissen: 'Ihre Nadeln bleiben auch im Winter grün.', modell: /^tree_pine/ },
    { id: 'waldriese', name: 'Hoher Waldbaum', hinweis: 'Geh in den Buchenwald', wissen: 'Im dichten Wald wachsen Bäume hoch, weil alle zum Licht wollen.', modell: /^tree_tall/ },
    { id: 'schirmbaum', name: 'Schirmbaum', hinweis: 'Such in der Savanne einen Baum mit flacher Krone', wissen: 'Die flache Krone gibt Tieren weit und breit Schatten.', modell: /^tree_plateau/ },
    { id: 'palme', name: 'Palme', hinweis: 'Such eine Oase in der Wüste', wissen: 'Palmen zeigen: Hier gibt es Wasser im Boden.', modell: /^tree_palm/ },
  ]),
  ...in_('kraut', [
    { id: 'rote-blume', name: 'Rote Blume', hinweis: 'Such rote Blüten auf den Wiesen', wissen: 'Bunte Blüten locken Bienen an.', farbe: '#c8403a', modell: /^flower_red/ },
    { id: 'gelbe-blume', name: 'Gelbe Blume', hinweis: 'Such gelbe Blüten auf den Wiesen', wissen: 'Beim Besuch trägt die Biene Blütenstaub weiter.', farbe: '#e0b732', modell: /^flower_yellow/ },
    { id: 'lila-blume', name: 'Lila Blume', hinweis: 'Such lila Blüten an der Achalm oder auf der Alb', wissen: 'Auf mageren Wiesen blühen besonders viele Arten.', farbe: '#8a5cc0', modell: /^flower_purple/ },
    { id: 'gras', name: 'Gras', hinweis: 'Steh mitten im Gras', wissen: 'Gräser wachsen von unten nach und vertragen darum das Mähen.', modell: /^grass(_large)?$/ },
    { id: 'blattkraut', name: 'Blattkraut', hinweis: 'Such breite Blätter am Boden', wissen: 'Große Blätter fangen auch wenig Licht ein.', modell: /^grass_leafs$/ },
    { id: 'strauch', name: 'Strauch', hinweis: 'Such einen Busch', wissen: 'In Sträuchern verstecken sich Vögel und Igel.', modell: /^plant_bush/ },
    { id: 'fliegenpilz', name: 'Roter Pilz', hinweis: 'Im Buchenwald stehen Pilze', wissen: 'Niemals anfassen und essen: Manche Pilze sind giftig.', farbe: '#c8403a', modell: /^mushroom_red/ },
    { id: 'braunpilz', name: 'Brauner Pilz', hinweis: 'Such Pilze bei der alten Buche', wissen: 'Der größte Teil eines Pilzes lebt unsichtbar im Boden.', farbe: '#a07a52', modell: /^mushroom_tan/ },
    { id: 'acker', name: 'Feldfrucht', hinweis: 'Schau dir ein Beet oder einen Acker an', wissen: 'Was hier wächst, hat jemand gesät und gepflegt.', modell: /^crops_leafs/ },
  ]),
  ...in_('fernpflanzen', [
    { id: 'bambus', name: 'Bambus', hinweis: 'Reise in die Bambusberge', wissen: 'Bambus ist ein Gras und kann an einem Tag viele Zentimeter wachsen.', modell: /^crops_bamboo/ },
    { id: 'kugelkaktus', name: 'Kleiner Kaktus', hinweis: 'Such in der Wüste', wissen: 'Speichert Wasser im Stamm.', modell: /^cactus_short/ },
    { id: 'saeulenkaktus', name: 'Hoher Kaktus', hinweis: 'Such in der Wüste', wissen: 'Stacheln statt Blätter: So verdunstet weniger Wasser.', modell: /^cactus_tall/ },
    { id: 'seerose', name: 'Seerose', hinweis: 'Such auf ruhigem Wasser', wissen: 'Ihre Blätter schwimmen, die Wurzeln stecken im Grund.', modell: /^lily_/ },
    { id: 'haengemoos', name: 'Hängemoos', hinweis: 'Schau im Regenwald in die Bäume', wissen: 'Holt sich das Wasser aus der feuchten Luft.', modell: /^hanging_moss/ },
    { id: 'riesenblatt', name: 'Riesenblatt', hinweis: 'Such im Regenwald am Boden', wissen: 'Unten im Regenwald ist es dunkel, große Blätter helfen.', modell: /^plant_flat/ },
    { id: 'totholz', name: 'Totes Holz', hinweis: 'Such umgefallene Stämme und Stümpfe', wissen: 'Darin leben Käfer und Pilze und machen wieder Erde daraus.', modell: /^(log(_large)?|stump_(old|round))$/ },
  ]),
  ...in_('orte', [
    { id: 'alte-buche', name: 'Alte Buche', hinweis: 'Im Buchenwald steht eine Bank darunter', wissen: 'Ein guter Platz für eine Pause.', ort: 'buchenwald/alte-buche' },
    { id: 'koehler', name: 'Köhlerlichtung', hinweis: 'Tief im Buchenwald', wissen: 'Köhler haben aus Holz Holzkohle gemacht.', ort: 'buchenwald/koehlerlichtung' },
    { id: 'warme-platte', name: 'Warme Platte', hinweis: 'Bei den Sonnensteinen', wissen: 'Stein speichert die Wärme der Sonne.', ort: 'sonnensteine/warme-platte' },
    { id: 'steinturm', name: 'Steinturm', hinweis: 'Bei den Sonnensteinen', wissen: 'Stein auf Stein, ganz ohne Mörtel.', ort: 'sonnensteine/steinturm' },
    { id: 'immenstand', name: 'Immenstand', hinweis: 'Auf der Streuobstwiese', wissen: 'Imme ist ein altes Wort für Biene.', ort: 'streuobstwiese/immenstand' },
    { id: 'vesperplatz', name: 'Vesperplatz', hinweis: 'Auf der Streuobstwiese', wissen: 'Vesper heißt hier die Brotzeit.', ort: 'streuobstwiese/vesperplatz' },
    { id: 'weinberg', name: 'Weinberg', hinweis: 'An der Achalm', wissen: 'Am Südhang bekommen die Reben viel Sonne.', ort: 'achalm/weinberg' },
    { id: 'gipfelrast', name: 'Gipfelrast', hinweis: 'Oben an der Achalm', wissen: 'Die Achalm ist Reutlingens Hausberg.', ort: 'achalm/gipfelrast' },
    { id: 'betzingen', name: 'Betzingen', hinweis: 'Folge dem Weg nach Westen', wissen: 'Weberdorf an der Echaz.', dorf: 'betzingen' },
    { id: 'pfullingen', name: 'Pfullingen', hinweis: 'Folge der Echaz nach Süden', wissen: 'Die Mühlenstadt an der Echaz.', dorf: 'pfullingen' },
    { id: 'metzingen', name: 'Metzingen', hinweis: 'Im Nordosten', wissen: 'Die Stadt der sieben Keltern.', dorf: 'metzingen' },
    { id: 'eningen', name: 'Eningen', hinweis: 'Im Osten, unter der Achalm', wissen: 'Von hier zogen früher Krämer mit ihren Waren los.', dorf: 'eningen' },
    { id: 'wannweil', name: 'Wannweil', hinweis: 'Im Nordwesten', wissen: 'Das Dorf mit der Turmruine.', dorf: 'wannweil' },
    { id: 'goenningen', name: 'Gönningen', hinweis: 'Weit im Südwesten', wissen: 'Von hier aus handelten Samenhändler mit Tulpenzwiebeln.', dorf: 'goenningen' },
    { id: 'lichtenstein', name: 'Lichtenstein', hinweis: 'Am Albtrauf im Südosten', wissen: 'Ein Schlösschen auf einem Felsen.', dorf: 'lichtenstein' },
    { id: 'altenburg', name: 'Altenburg', hinweis: 'Im Norden am Neckar', wissen: 'Schon die Römer hatten in der Gegend Landgüter.', dorf: 'altenburg' },
  ]),
  ...in_('fernorte', [
    { id: 'passrast', name: 'Donaurast', hinweis: 'Im Donautal', wissen: 'Die Schwäbische Alb fällt nach Süden ganz sanft bis zur Donau ab.', ort: 'albpass/passrast' },
    { id: 'wasserloch', name: 'Wasserloch', hinweis: 'In der Savanne', wissen: 'In der Trockenzeit treffen sich hier viele Tiere.', ort: 'savanne/wasserloch' },
    { id: 'affenfelsen', name: 'Affenfelsen', hinweis: 'In der Savanne', wissen: 'Von oben sieht man Gefahr früh.', ort: 'savanne/affenfelsen' },
    { id: 'teehaus', name: 'Teehaus', hinweis: 'In den Bambusbergen', wissen: 'Tee wird aus den Blättern eines Strauchs gemacht.', ort: 'bambusberge/teehaus' },
    { id: 'sprungfelsen', name: 'Sprungfelsen', hinweis: 'In den Bambusbergen', wissen: 'Von Stein zu Stein über die Schlucht.', ort: 'bambusberge/sprungfelsen' },
    { id: 'forscherlager', name: 'Forscherlager', hinweis: 'Im Regenwald', wissen: 'Im Regenwald leben mehr Arten als sonst irgendwo an Land.', ort: 'regenwald/forscherlager' },
    { id: 'baumdorf', name: 'Baumdorf', hinweis: 'Im Regenwald', wissen: 'Oben in den Kronen ist es hell und trocken.', ort: 'regenwald/baumdorf' },
    { id: 'oase', name: 'Palmenoase', hinweis: 'In der Wüste', wissen: 'Eine Oase entsteht, wo Grundwasser nah an die Oberfläche kommt.', ort: 'wueste/palmenoase' },
    { id: 'karawanserei', name: 'Karawanserei', hinweis: 'In der Wüste', wissen: 'Hier rasteten Händler mit ihren Lasttieren.', ort: 'wueste/karawanserei' },
    { id: 'tafelfels', name: 'Tafelfels', hinweis: 'In der Wüste', wissen: 'Oben flach: Eine harte Schicht schützt das Gestein darunter.', ort: 'wueste/tafelfels' },
  ]),
  ...in_('versuche', [
    { id: 'graben', name: 'Das erste Loch', hinweis: 'Ziel auf den Boden und halte gedrückt', wissen: 'Alles Gegrabene liegt jetzt in deinem Beutel.', tat: (d) => d.kind === 'dug' },
    { id: 'rutschen', name: 'Es rutscht!', hinweis: 'Grab neben einem Loch weiter und schau zu', wissen: 'Wird eine Böschung zu steil, rutscht sie nach.', tat: (d) => d.kind === 'slid' },
    { id: 'erde-schuetten', name: 'Erdhaufen', hinweis: 'Schütte Erde auf einen Fleck', wissen: 'Lose Erde bildet einen flachen Kegel.', tat: geschuettet(1) },
    { id: 'lehm-schuetten', name: 'Lehmhaufen', hinweis: 'Schütte Lehm auf und vergleiche mit Erde', wissen: 'Lehm klebt besser zusammen und steht steiler als Erde.', tat: geschuettet(2) },
    { id: 'stein-schuetten', name: 'Steinhaufen', hinweis: 'Schütte Kalkstein auf', wissen: 'Kantige Steine verhaken sich.', tat: geschuettet(4) },
    { id: 'voll', name: 'Voller Beutel', hinweis: 'Grab, bis nichts mehr hineinpasst', wissen: 'Schütte etwas aus, dann geht es weiter.', tat: (d) => d.kind === 'bagFull' },
  ]),
  ...in_('handwerk', [
    { id: 'jung', name: 'Junger Baum gefällt', hinweis: 'Fäll einen kleineren Baum', wissen: 'Junge Bäume geben weniger Holz. Warten lohnt sich.', tat: (d) => d.kind === 'felled' && d.stage === 2 },
    { id: 'gross', name: 'Großer Baum gefällt', hinweis: 'Fäll einen ausgewachsenen Baum', wissen: 'Er gibt zwei Setzlinge zurück.', tat: (d) => (d.kind === 'felled' && d.stage === 3) || (d.kind === 'wildFelled' && d.saplings > 0) },
    { id: 'setzling', name: 'Aufgeforstet', hinweis: 'Pflanz einen Setzling', wissen: 'Der Baum wächst weiter, auch wenn du nicht da bist.', tat: (d) => d.kind === 'planted' },
    { id: 'steinaxt', name: 'Steinaxt', hinweis: 'Bau sie im Fenster „Werkstatt“', wissen: 'Stein und Stiel: eines der ältesten Werkzeuge.', tat: (d) => d.kind === 'crafted' && d.upgrade.id === 'stone-axe' },
    { id: 'steinhacke', name: 'Steinhacke', hinweis: 'Bau sie an der Werkbank', wissen: 'Damit gräbst du doppelt so schnell.', tat: (d) => d.kind === 'crafted' && d.upgrade.id === 'stone-hoe' },
    { id: 'werkbank', name: 'Werkbank', hinweis: 'Stell sie im Fenster „Werkstatt“ auf', wissen: 'Ein fester Platz zum Arbeiten macht bessere Werkzeuge möglich.', tat: (d) => d.kind === 'built' && d.station === 'bench' },
    { id: 'lehmofen', name: 'Lehmofen', hinweis: 'Bau ihn aus Lehm und Kalkstein', wissen: 'Lehm hält große Hitze aus und wird dabei hart.', tat: (d) => d.kind === 'built' && d.station === 'oven' },
    { id: 'eisen', name: 'Das erste Eisen', hinweis: 'Schmilz Bohnerz im Lehmofen', wissen: 'Aus dem Erz löst sich in der Glut das Eisen.', tat: (d) => d.kind === 'smelted' },
    { id: 'eisenaxt', name: 'Eisenaxt', hinweis: 'Bau sie an der Werkbank', wissen: 'Eisen lässt sich schärfen und bleibt lange scharf.', tat: (d) => d.kind === 'crafted' && d.upgrade.id === 'iron-axe' },
    { id: 'eisenhacke', name: 'Eisenhacke', hinweis: 'Bau sie an der Werkbank', wissen: 'Damit gräbst du viermal so schnell wie mit der Hand.', tat: (d) => d.kind === 'crafted' && d.upgrade.id === 'iron-hoe' },
  ]),
];

/** Was diese Taten ins Buch bringen. */
export const fundeAusTaten = (deeds: readonly Deed[]): Sache[] => AUFBAUBUCH.filter((s) => s.tat && deeds.some(s.tat));

/** So nah muss man an einer Pflanze oder einem Stein stehen (Meter). */
export const FUND_REICHWEITE = 5;
/** Ein Ort gilt auf seiner Fläche, mindestens so weit um seine Mitte; große Plätze nur bis zum zweiten Wert. */
const ORT_REICHWEITE = [8, 16] as const;
/** In einer Ortschaft zählt ihr Platz. */
const DORF_REICHWEITE = 20;
const ZELLE = 16;

type Zellen = Map<string, KenneyPlacement[]>;

function einsortieren(teile: readonly KenneyPlacement[]): Zellen {
  const zellen: Zellen = new Map();
  for (const t of teile) {
    const key = `${Math.floor(t.pos[0] / ZELLE)},${Math.floor(t.pos[2] / ZELLE)}`;
    const da = zellen.get(key);
    if (da) da.push(t);
    else zellen.set(key, [t]);
  }
  return zellen;
}

export interface Fundplatz {
  sache: Sache;
  x: number;
  z: number;
  r: number;
}

/** Die festen Stellen der Orte; fehlt ein genannter Ort in den Daten, fehlt seine Stelle (ein Test prüft das). */
export function fundplaetze(): Fundplatz[] {
  return AUFBAUBUCH.flatMap((sache): Fundplatz[] => {
    if (sache.dorf) {
      const o = ortschaft(sache.dorf);
      return o ? [{ sache, x: o.x, z: o.z, r: DORF_REICHWEITE }] : [];
    }
    if (!sache.ort) return [];
    const [land, id] = sache.ort.split('/');
    const biom = ALLE_BIOME.find((b) => landschaftWelt(b).id === land);
    const ort = biom?.orte.find((o) => o.id === id);
    if (!ort) return [];
    const [a, b, c, d] = ort.flaeche;
    const flaeche = { x0: a, z0: b, x1: c, z1: d };
    const { x0, z0, x1, z1 } = biom!.land ? rectWelt(LAGEN[biom!.land], flaeche) : flaeche;
    const halb = Math.max(x1 - x0, z1 - z0) / 2;
    return [{ sache, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.min(ORT_REICHWEITE[1], Math.max(ORT_REICHWEITE[0], halb)) }];
  });
}

/** Sagt, was an einer Stelle der Welt zu finden ist. */
export class Fundsucher {
  private readonly nah: Zellen;
  private readonly fern: FernKacheln;
  private readonly plaetze = fundplaetze();
  private readonly modelle = AUFBAUBUCH.filter((s) => s.modell);

  constructor(welt: Welt) {
    const heim = baueBiome(welt, BIOME);
    const weit = fernOrte(welt);
    this.nah = einsortieren([...welt.teile, ...heim.gross, ...heim.klein, ...weit.gross, ...weit.klein]);
    this.fern = new FernKacheln(welt);
  }

  an(x: number, z: number): Sache[] {
    const funde = new Set<Sache>();
    for (const p of this.plaetze) if (Math.hypot(p.x - x, p.z - z) <= p.r) funde.add(p.sache);
    const sehe = (t: KenneyPlacement) => {
      if (Math.hypot(t.pos[0] - x, t.pos[2] - z) > FUND_REICHWEITE) return;
      for (const s of this.modelle) if (s.modell!.test(t.model)) funde.add(s);
    };
    const [cx, cz] = [Math.floor(x / ZELLE), Math.floor(z / ZELLE)];
    for (let i = cx - 1; i <= cx + 1; i += 1) for (let j = cz - 1; j <= cz + 1; j += 1) this.nah.get(`${i},${j}`)?.forEach(sehe);
    const kachel = this.fern.at(Math.floor(x / ABSCHNITT), Math.floor(z / ABSCHNITT));
    kachel?.gross.forEach(sehe);
    kachel?.klein.forEach(sehe);
    return [...funde];
  }
}

/** Gefundene Kennungen je Abschnitt, wie die Ablage sie führt. */
export type AufbauStand = Readonly<Record<string, readonly string[]>>;

const hat = (stand: AufbauStand, s: Sache): boolean => stand[s.abschnitt]?.includes(s.id) ?? false;

/** Was davon noch nicht im Buch steht. */
export const neueFunde = (stand: AufbauStand, funde: readonly Sache[]): Sache[] => funde.filter((s) => !hat(stand, s));

export const aufbauZahl = (stand: AufbauStand): number => AUFBAUBUCH.filter((s) => hat(stand, s)).length;

/** „Neu im Sammelbuch: Gras, Eiche und 2 weitere“. */
export function fundMeldung(neu: readonly Sache[]): string {
  const namen = neu.slice(0, 2).map((s) => s.name);
  const rest = neu.length - namen.length;
  return `Neu im Sammelbuch: ${rest > 0 ? `${namen.join(', ')} und ${rest} weitere` : namen.join(' und ')}`;
}

export function aufbauBuch(stand: AufbauStand): CollectionData {
  return {
    title: 'Sammelbuch',
    sections: AUFBAUBUCH_ABSCHNITTE.map((a): CollectionSection => ({
      id: a.id,
      title: a.title,
      noun: a.noun,
      entries: AUFBAUBUCH.filter((s) => s.abschnitt === a.id).map((s) => {
        const found = hat(stand, s);
        return { id: s.id, name: s.name, found, icon: found ? { kind: 'swatch' as const, color: s.farbe ?? a.farbe } : null, text: found ? s.wissen : s.hinweis };
      }),
    })),
  };
}
