/*
 * Die Anleitung der Spielstufen: kurze Schritte, jeder allein aus dem Bau abgeleitet. Gezeigt wird der erste offene. Rein.
 */
import { BUILDING, BUILDINGS, RECIPES, WARE, WARES, defaultRecipe, type BuildingKey } from '@brett-und-blatt/fabrik';
import type { StufenStand } from './protokoll';
import { EPOCHEN, epoche } from './stufe';
import { stufenSpec } from './zug';

export interface Auftrag {
  nummer: number;
  von: number;
  text: string;
  /** Dieses Haus ist als Nächstes zu bauen. */
  bau: number | null;
}

type Schritt = [fertig: boolean, text: string, bau?: BuildingKey];
export interface Gebaut {
  type: number;
  at: number;
}

/** „12 Mutscheln und 10 Krüge“ */
export const zielText = (nummer: number): string => epoche(nummer).ziele.map(([key, n]) => `${n} ${mehrzahl(key)}`).join(' und ');
export const mehrzahl = (key: string): string => (key === 'mutschel' ? 'Mutscheln' : key === 'jug' ? 'Krüge' : WARES[WARE[key as 'cloth']]!.name);

export function auftrag(stand: StufenStand, gebaeude: readonly Gebaut[]): Auftrag {
  const zahl = (key: BuildingKey): number => gebaeude.filter((b) => b.type === BUILDING[key]).length;
  const hat = (key: BuildingKey): boolean => zahl(key) > 0;
  const bahn = (von: BuildingKey, nach: BuildingKey): boolean => stand.verbunden.includes(`${von}>${nach}`);
  /** So viele eigene Wege: Jedes Haus zählt nur einmal. */
  const wege = (von: BuildingKey, nach: BuildingKey, beide = true): number => {
    const [a, b] = stand.getrennt[`${von}>${nach}`] ?? [0, 0];
    return beide ? Math.min(a, b) : a;
  };
  const angetrieben = (key: BuildingKey): boolean => gebaeude.some((b) => b.type === BUILDING[key] && stand.angetrieben.includes(b.at));
  const name = (key: BuildingKey): string => BUILDINGS[BUILDING[key]]!.name;
  const ware = (key: BuildingKey): string => WARES[RECIPES[defaultRecipe(BUILDING[key])]!.outputs[0]![0]]!.name;
  const baue = (key: BuildingKey, text: string, anzahl = 1): Schritt => [zahl(key) >= anzahl, text, key];
  const verbinde = (von: BuildingKey, nach: BuildingKey, text: string): Schritt => [bahn(von, nach), text];
  const beides = (von: BuildingKey, nach: BuildingKey, warum: string, weg: string): Schritt =>
    hat(von)
      ? [bahn(von, nach), `Nimm „Bahn“ und zieh sie ${weg}.`]
      : [bahn(von, nach), `${warum} Nimm „Häuser“ und baue: ${name(von)}. Danach kommt eine Bahn ${weg}.`, von];
  const ziel = (von: BuildingKey, text: string): Schritt =>
    hat('target') ? verbinde(von, 'target', text) : [bahn(von, 'target'), `Baue das Ziel. ${text}`, 'target'];

  const tragen = stand.epoche === 1;
  /** Die Mutschelkette; in Stufe 1 lernt man dabei das Tragen. */
  const kette: Schritt[] = [
    baue('field', 'Nimm „Häuser“ und baue einen Acker auf die Wiese. Er gibt dir Korn.'),
    baue('mill', 'Baue eine Mühle in die Nähe, mit ein paar Feldern Abstand. Sie macht aus Korn Mehl.'),
    ...(tragen ? [[stand.korn >= 2 || bahn('field', 'mill'), `Trag selbst: Nimm „Tragen“, tippe auf den Acker und dann auf die Mühle. Die Mühle braucht 2 ${ware('field')}.`] as Schritt] : []),
    baue('kneading-room', 'Baue eine Knetstube. Sie macht aus Mehl und Wasser Teig.'),
    ...(tragen ? [[stand.mehl >= 1 || bahn('mill', 'kneading-room'), `Hol das ${ware('mill')} an der Mühle ab und bring es zur Knetstube.`] as Schritt] : []),
    verbinde('field', 'mill', tragen ? 'Puh, Tragen ist mühsam. Nimm „Bahn“ und zieh sie vom Acker zur Mühle.' : 'Zieh eine Bahn vom Acker zur Mühle.'),
    verbinde('mill', 'kneading-room', 'Zieh eine Bahn von der Mühle zur Knetstube.'),
    beides('well', 'kneading-room', 'Der Teig braucht Wasser.', 'vom Brunnen zur Knetstube'),
    baue('oven', 'Baue einen Backofen. Er backt aus Teig und Holz Mutscheln.'),
    verbinde('kneading-room', 'oven', 'Zieh eine Bahn von der Knetstube zum Backofen.'),
    beides('woodlot', 'oven', 'Der Ofen braucht Holz.', 'vom Holzplatz zum Backofen'),
    ziel('oven', 'Zieh eine Bahn vom Backofen zum Ziel.'),
  ];

  let schritte: Schritt[];
  if (stand.epoche === 1) schritte = kette;
  else if (stand.epoche === 2) {
    schritte = [
      ...kette,
      baue('field', 'Für 12 Mutscheln braucht es mehr Korn. Baue einen zweiten Acker.', 2),
      baue('mill', 'Baue eine zweite Mühle.', 2),
      [wege('field', 'mill') >= 2, 'Bring Korn vom zweiten Acker zur zweiten Mühle: mit einer Bahn oder mit dem „Esel“.'],
      [wege('mill', 'kneading-room', false) >= 2, 'Bring auch das Mehl der zweiten Mühle in die Knetstube.'],
      baue('clay-pit', 'Jetzt kommen Krüge. Baue eine Lehmgrube.'),
      baue('pottery', 'Baue eine Töpferei. Sie formt aus Lehm Rohkrüge.'),
      verbinde('clay-pit', 'pottery', 'Bring den Lehm in die Töpferei.'),
      baue('kiln', 'Baue einen Brennofen. Er brennt aus Rohkrügen und Holz Krüge.'),
      verbinde('pottery', 'kiln', 'Bring die Rohkrüge zum Brennofen.'),
      verbinde('woodlot', 'kiln', 'Neu: die Weiche. Zieh eine Bahn mitten aus der Holzbahn zum Brennofen. So teilt sich das Holz.'),
      [hat('store') || bahn('kiln', 'target'), 'Neu: das Lager. Baue eines neben den Brennofen. Es hält Vorrat.', 'store'],
      [bahn('kiln', 'store') || bahn('kiln', 'target'), 'Zieh eine Bahn vom Brennofen zum Lager.'],
      ziel('kiln', 'Zieh eine Bahn vom Lager zum Ziel.'),
    ];
  } else {
    schritte = [
      baue('pasture', 'Jetzt wird gewebt. Baue eine Schafweide.'),
      baue('pasture', 'Baue eine zweite Schafweide, eine allein gibt zu wenig Wolle.', 2),
      baue('spinning-room', 'Baue eine Spinnstube. Sie spinnt aus Wolle Garn.'),
      [wege('pasture', 'spinning-room', false) >= 2, 'Bring die Wolle beider Weiden zur Spinnstube. Zwei Bahnen dürfen sich treffen.'],
      baue('loom', 'Baue einen Webstuhl. Er webt aus Garn Tuch.'),
      verbinde('spinning-room', 'loom', 'Bring das Garn zum Webstuhl.'),
      ziel('loom', 'Zieh eine Bahn vom Webstuhl zum Ziel.'),
      baue('water-wheel', 'Neu: Wasserkraft! Oben im Norden liegt der Mühlkanal. Setz dort ein Wasserrad hinein.'),
      [angetrieben('spinning-room') || zahl('spinning-room') >= 2, 'Zieh Wellen vom Rad zur Spinnstube. Sie laufen auch über eine Bahn hinweg und machen sie doppelt so schnell.', 'shaft'],
    ];
  }
  schritte.push([stand.geschafft, `Alles läuft? Warte, bis in einer Minute ${zielText(stand.epoche)} ankommen. Fehlt etwas, tippe mit „Schauen“ nach.`]);

  const offen = stand.geschafft ? -1 : schritte.findIndex(([fertig]) => !fertig);
  if (offen < 0) {
    const text = stand.epoche < EPOCHEN.length ? `Geschafft! Weiter geht es mit Stufe ${stand.epoche + 1}, oder du baust hier noch weiter.` : 'Geschafft! Deine Stadt läuft. Bau weiter, wie es dir gefällt.';
    return { nummer: schritte.length, von: schritte.length, text, bau: null };
  }
  const [, text, key] = schritte[offen]!;
  // Wellen setzt man viele, sie bleiben hervorgehoben.
  const bau = key && (key === 'shaft' || !schritte[offen]![0]) ? BUILDING[key] : null;
  return { nummer: offen + 1, von: schritte.length, text: bau === null ? text : hindernis(stand, gebaeude, bau) + text, bau };
}

/** Was vor dem Bauen noch fehlt: Platz unter der Grenze oder Bretter. */
function hindernis(stand: StufenStand, gebaeude: readonly Gebaut[], bau: number): string {
  if (stand.epoche < 2) return '';
  const art = BUILDINGS[bau]!;
  const { maxMachines } = stufenSpec(stand.epoche);
  if (art.kind === 'machine' && gebaeude.filter((b) => BUILDINGS[b.type]!.kind === 'machine').length >= maxMachines) {
    return `Mehr als ${maxMachines} Quellen und Werkstätten passen nicht. Reiß eine ab, du bekommst alle Bretter zurück. `;
  }
  const preis = art.cost.reduce((n, [, m]) => n + m, 0);
  return preis > stand.bretter ? `Dafür brauchst du ${preis} Bretter: Drück auf „Bretter sägen“. ` : '';
}
