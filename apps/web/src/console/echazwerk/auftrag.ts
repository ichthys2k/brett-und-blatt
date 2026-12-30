/*
 * Die Anleitung der Spielstufen: kurze Schritte, jeder allein aus dem Bau abgeleitet. Gezeigt wird der erste offene. Rein.
 */
import { BUILDING, BUILDINGS, RECIPES, WARE, WARES, defaultRecipe, type BuildingKey, type Fold } from '@brett-und-blatt/fabrik';
import type { StufenStand } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { EPOCHEN, FALTEN_AB, HAEUSER, ZUENFTE, epoche } from './stufe';
import { ENINGEN, PFULLINGEN, ortName, stufenSpec } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';

export interface Auftrag {
  nummer: number;
  von: number;
  text: string;
  /** Dieses Haus ist als Nächstes zu bauen. */
  bau: number | null;
}

type Schritt = [fertig: boolean, text: string, bau?: BuildingKey, ort?: number];
export interface Gebaut {
  type: number;
  at: number;
  fold?: Fold;
}

/** „12 Mutscheln und 10 Krüge“, beim Neuaufbau je Haus */
export const zielText = (nummer: number): string => epoche(nummer).ziele.map(([key, n]) => `${n} ${mehrzahl(key)}`).join(' und ');
const MEHRZAHL: Record<string, string> = { mutschel: 'Mutscheln', jug: 'Krüge', 'red-cloth': 'rote Tücher', leaflet: 'Flugblätter', 'game-board': 'Spielbretter', figure: 'Spielfiguren', board: 'Bretter' };
export const mehrzahl = (key: string): string => MEHRZAHL[key] ?? WARES[WARE[key as 'cloth']]!.name;

export function auftrag(stand: StufenStand, stehen: readonly Gebaut[]): Auftrag {
  // Was in einem gefalteten Haus steckt, ist gebaut.
  const gebaeude = stehen.flatMap((b) => (b.fold ? b.fold.buildings.map(({ type }) => ({ type, at: b.at })) : [b]));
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
    ...(tragen ? [[stand.korn >= 2 || bahn('field', 'mill'), `Trag selbst: Nimm „Tragen“, tippe auf den Acker und dann auf die Mühle. Die Mühle braucht 2 ${ware('field')}${stand.korn === 1 ? ': Eins ist da, hol noch eins' : ''}.`] as Schritt] : []),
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
  } else if (stand.epoche === 3) {
    schritte = [
      baue('pasture', 'Jetzt wird gewebt. Baue eine Schafweide.'),
      baue('pasture', 'Baue eine zweite Schafweide, eine allein gibt zu wenig Wolle.', 2),
      baue('spinning-room', 'Baue eine Spinnstube. Sie spinnt aus Wolle Garn.'),
      [wege('pasture', 'spinning-room', false) >= 2, 'Bring die Wolle beider Weiden zur Spinnstube. Zwei Bahnen dürfen sich treffen.'],
      baue('loom', 'Baue einen Webstuhl. Er webt aus Garn Tuch.'),
      verbinde('spinning-room', 'loom', 'Bring das Garn zum Webstuhl.'),
      ziel('loom', 'Zieh eine Bahn vom Webstuhl zum Ziel.'),
      baue('water-wheel', 'Neu: Wasserkraft! Oben im Norden liegt der Mühlkanal. Schieb mit „Schauen“ die Karte dorthin und setz ein Wasserrad hinein.'),
      [angetrieben('spinning-room') || zahl('spinning-room') >= 2, 'Zieh Wellen vom Rad zur Spinnstube. Sie laufen auch über eine Bahn hinweg und machen sie doppelt so schnell.', 'shaft'],
    ];
  }
  else if (stand.epoche === 7) schritte = fabrikstadt(stand);
  else if (stand.epoche === 5) {
    schritte = [
      baue('rag-collector', 'Jetzt wird gedruckt! Aus alten Lumpen wird Papier. Baue einen Lumpensammler.'),
      baue('paper-mill', 'Baue eine Papiermühle. Sie macht aus Lumpen und Wasser Papier.'),
      verbinde('rag-collector', 'paper-mill', 'Bring die Lumpen zur Papiermühle.'),
      beides('well', 'paper-mill', 'Papier braucht Wasser.', 'von einem Brunnen zur Papiermühle'),
      baue('print-shop', 'Baue eine Druckerei. Sie druckt aus Papier Flugblätter.'),
      verbinde('paper-mill', 'print-shop', 'Bring das Papier zur Druckerei.'),
      ziel('print-shop', 'Bring die Flugblätter zum Ziel.'),
      [zahl('print-shop') >= 2, 'Neu: der Bauplan! Eine zweite Druckstraße ist schnell gebaut: Tippe auf „Mehr“, dann auf „Bauplan kopieren“, zieh einen Rahmen um deine Häuser und Bahnen und setz die Kopie auf freie Wiese. Dann bring ihre Flugblätter auch zum Ziel.'],
    ];
  }
  else if (stand.epoche === 6) {
    // Zwei Gruben liefern an Ziegeleien. Wer schon gefaltet oder schneller gebaut hat, wird nicht zurückgeschickt.
    const eigeneGrube = (stand.getrennt['clay-pit>brickworks']?.[0] ?? 0) >= 2 || stand.gefaltet || stand.schnell || stand.geschafft;
    schritte = [
      baue('clay-pit', `Die Stadt wächst: ${HAEUSER} neue Häuser, jedes aus 120 Ziegeln und 60 Brettern. Baue eine Lehmgrube.`),
      baue('brickworks', 'Baue eine Ziegelei. Sie brennt aus Lehm und Holz Ziegel.'),
      verbinde('clay-pit', 'brickworks', 'Bring den Lehm zur Ziegelei.'),
      beides('woodlot', 'brickworks', 'Die Ziegelei braucht Holz.', 'vom Holzplatz zur Ziegelei'),
      ziel('brickworks', 'Bring die Ziegel zum Ziel.'),
      baue('sawmill', 'Baue ein Sägewerk. Es macht aus Holz Bretter.'),
      beides('woodlot', 'sawmill', 'Das Sägewerk braucht Holz.', 'vom Holzplatz zum Sägewerk'),
      ziel('sawmill', 'Bring die Bretter zum Ziel.'),
      baue('brickworks', 'Baue eine zweite Ziegelei gleich neben die erste.', 2),
      // Eine Grube reicht für eine Ziegelei. Die der Töpferei zählt nicht mit.
      [eigeneGrube || zahl('clay-pit') >= (hat('pottery') ? 3 : 2), 'Eine Lehmgrube reicht nur für eine Ziegelei. Baue für die zweite eine eigene Lehmgrube.', 'clay-pit'],
      [
        eigeneGrube && Math.min(...['clay-pit', 'woodlot'].map((von) => stand.getrennt[`${von}>brickworks`]?.[1] ?? 0), wege('brickworks', 'target', false)) >= 2,
        'Zieh eine Bahn von der neuen Lehmgrube zur zweiten Ziegelei. Holz bekommt sie mitten aus der Holzbahn der ersten. Ihre Ziegel dürfen mit auf die Bahn zum Ziel.',
      ],
      [stand.gefaltet, 'Neu: Falten! Tippe auf „Mehr“, dann auf „Falten“, und zieh einen Rahmen um Werkstätten, die zusammen laufen, etwa beide Ziegeleien. Quellen und Ziel bleiben draußen. Daraus wird ein einziges Haus, das genauso viel schafft.'],
      [stand.schnell, 'Neu: die schnelle Bahn! Sie trägt doppelt so viel. Tippe auf „Mehr“, dann auf „Schnelle Bahn“, und dann auf eine Bahn, die voll ist.'],
      [stand.geschafft, 'Mehr davon: Kopiere dein gefaltetes Haus mit „Bauplan kopieren“ (unter „Mehr“), gib ihm Lehm und Holz und bring alles zum Ziel, bis alle Häuser stehen.'],
    ];
  }
  else {
    const zunft = stand.zunft!;
    /** Holz für die Säge: ein eigener Holzplatz neben dem am Ofen. */
    const saege = (): Schritt[] => [
      baue('woodlot', 'Baue noch einen Holzplatz, nur für die Säge.', 2),
      baue('sawmill', 'Baue ein Sägewerk. Es macht aus Holz Bretter.'),
      verbinde('woodlot', 'sawmill', 'Bring das Holz zum Sägewerk.'),
    ];
    const auftraege: Record<string, () => Schritt[]> = {
      baecker: () => [
        baue('field', 'Bäckerzunft: Für 18 Mutscheln brauchst du 3 Äcker.', 3),
        baue('mill', 'Baue 3 Mühlen.', 3),
        baue('kneading-room', 'Baue eine zweite Knetstube.', 2),
        baue('oven', 'Baue einen zweiten Backofen und verbinde alle Neuen wie bei den ersten Mutscheln. Wellen vom Wasserrad helfen auch.', 2),
      ],
      schreiner: () => [
        ...saege(),
        baue('joinery', 'Schreinerzunft: Baue eine Schreinerei. Sie macht aus 3 Brettern ein Spielbrett.'),
        verbinde('sawmill', 'joinery', 'Bring die Bretter zur Schreinerei.'),
        ziel('joinery', 'Bring die Spielbretter zum Ziel.'),
      ],
      drechsler: () => [
        ...saege(),
        baue('lathe', 'Drechslerzunft: Baue eine Drechselbank. Sie macht aus einem Brett 2 Spielfiguren.'),
        verbinde('sawmill', 'lathe', 'Bring die Bretter zur Drechselbank.'),
        ziel('lathe', 'Bring die Spielfiguren zum Ziel.'),
      ],
      saeckler: () => [
        baue('loom', 'Säcklerzunft: Für Beutel braucht es eigenes Tuch. Baue einen zweiten Webstuhl und bring ihm Garn (mehr Schafe und Spinnstuben helfen).', 2),
        baue('sewing-room', 'Baue eine Näherei. Sie macht aus Tuch 2 Beutel.'),
        verbinde('loom', 'sewing-room', 'Bring Tuch vom Webstuhl zur Näherei.'),
        ziel('sewing-room', 'Bring die Beutel zum Ziel.'),
      ],
      ziegler: () => [
        baue('clay-pit', 'Zieglerzunft: Baue eine Lehmgrube nur für Ziegel (die zweite, wenn die Töpferei schon eine hat).', 2),
        baue('brickworks', 'Baue eine Ziegelei. Sie brennt aus Lehm und Holz Ziegel.'),
        verbinde('clay-pit', 'brickworks', 'Bring den Lehm zur Ziegelei.'),
        verbinde('woodlot', 'brickworks', 'Bring auch Holz zur Ziegelei.'),
        ziel('brickworks', 'Bring die Ziegel zum Ziel.'),
      ],
    };
    schritte = [
      baue('madder-garden', 'Jetzt wird gefärbt! Baue einen Krappgarten. Krapp färbt Stoff rot.'),
      baue('dye-works', 'Baue eine Färberei. Sie macht aus Tuch und Krapp rotes Tuch.'),
      verbinde('madder-garden', 'dye-works', 'Bring den Krapp zur Färberei.'),
      beides('loom', 'dye-works', 'Die Färberei braucht Tuch.', 'vom Webstuhl zur Färberei. Reiß dafür die alte Tuchbahn zum Ziel ab'),
      ziel('dye-works', 'Bring das rote Tuch zum Ziel.'),
      [zunft.gemischt || zunft.siegel.length > 0 || zunft.wahl !== null, 'Neu: gemischte Bahnen! Führe zwei Bahnen mit verschiedenen Waren zusammen und setze eine Sortierweiche darauf: Deine Ware fährt geradeaus, der Rest biegt ab. Oder nimm gleich einen Zunftauftrag.', 'sorter'],
    ];
    if (zunft.siegel.length < epoche(stand.epoche).zuenfte!) {
      const wahl = ZUENFTE.find((z) => z.key === zunft.wahl);
      schritte.push(...(wahl ? auftraege[wahl.key]!() : [[false, 'Die Zünfte warten! Tippe auf „Zunftaufträge“ und such dir einen aus.'] as Schritt]));
      if (wahl) schritte.push([false, `${wahl.name}: Alles läuft? Warte, bis in einer Minute ${wahl.soll} ${mehrzahl(wahl.ware)} ankommen. Fehlt etwas, baue mehr davon.`]);
    }
  }
  const und = stand.epoche === 4 ? ' und drei Zünfte ihr Siegel gegeben haben' : '';
  if (!epoche(stand.epoche).haeuser && stand.epoche !== 7) schritte.push([stand.geschafft, `Alles läuft? Warte, bis in einer Minute ${zielText(stand.epoche)} ankommen${und}. Fehlt etwas, tippe mit „Schauen“ nach.`]);

  const offen = stand.geschafft ? -1 : schritte.findIndex(([fertig]) => !fertig);
  if (offen < 0) {
    const haeuser = epoche(stand.epoche).haeuser ? 'Alle Häuser stehen. ' : '';
    const text = stand.epoche < EPOCHEN.length
      ? `Geschafft! ${haeuser}Weiter geht es mit Stufe ${stand.epoche + 1}, oder du baust hier noch weiter.`
      : 'Geschafft! Deine Fabrikstadt läuft an zwei Orten. Bau weiter, wie es dir gefällt.';
    return { nummer: schritte.length, von: schritte.length, text, bau: null };
  }
  const [, text, key] = schritte[offen]!;
  const ortVon = (s: Schritt): number => s[3] ?? PFULLINGEN;
  // Wellen setzt man viele, sie bleiben hervorgehoben.
  const bau = key && (key === 'shaft' || !schritte[offen]![0]) ? BUILDING[key] : null;
  // Wer am falschen Ort steht, baut dort nicht das Verlangte.
  const falsch = bau !== null && stand.stadt && ortVon(schritte[offen]!) !== stand.ort;
  if (falsch) return { nummer: offen + 1, von: schritte.length, text: `Tippe auf „Nach ${ortName(ortVon(schritte[offen]!))}“. ${text}`, bau: null };
  return { nummer: offen + 1, von: schritte.length, text: bau === null ? text : hindernis(stand, stehen, bau) + text, bau };
}

/**
 * Fabrikstadt: erst die Wolle in Eningen, dann die Güterbahn, dann Tuch in Pfullingen. Wer anders plant (etwa schon in
 * Eningen webt), bleibt nicht hängen: Sobald genug angekommen ist, sind die Schritte dorthin erledigt.
 */
function fabrikstadt(stand: StufenStand): Schritt[] {
  const stadt = stand.stadt!;
  const ort = (id: number) => stadt.orte.find((o) => o.ort === id)!;
  const [tal, alb] = [ort(PFULLINGEN), ort(ENINGEN)];
  const anzahl = (o: typeof tal, key: BuildingKey): number => o.typen.filter((t) => t === BUILDING[key]).length;
  const bahn = (o: typeof tal, von: BuildingKey, nach: BuildingKey): boolean => o.verbunden.includes(`${von}>${nach}`);
  const fracht = epoche(stand.epoche).fracht!;
  const angekommen = stadt.fracht >= fracht || stand.geschafft;
  const faehrt = angekommen || stadt.fracht > 0 || [WARE.wool, WARE.yarn, WARE.cloth].includes(alb.ware as never);
  const liefert = angekommen || tal.hoefe.length > 0;
  return [
    [anzahl(alb, 'hill-pasture') >= 1 || angekommen || stand.ort === ENINGEN, `Die Fabrikstadt braucht zwei Orte: ${zielText(stand.epoche)} je Minute. Tippe auf „Nach Eningen“, dort an der Alb wächst die beste Wolle.`],
    [anzahl(alb, 'hill-pasture') >= 1 || angekommen, 'Baue eine Albweide. Sie gibt dreimal so viel Wolle wie die Weide im Tal.', 'hill-pasture', ENINGEN],
    [anzahl(alb, 'hill-pasture') >= 2 || angekommen, 'Baue eine zweite Albweide.', 'hill-pasture', ENINGEN],
    [anzahl(alb, 'yard') >= 1 || angekommen, 'Baue einen Werkhof, wähle „Nur annehmen“. Was hineinfährt, liegt dann im Vorrat von Eningen. Bretter gibt es auch hier am Sägebock.', 'yard', ENINGEN],
    [(alb.getrennt['hill-pasture>yard']?.[0] ?? 0) >= 2 || angekommen, 'Zieh in Eningen eine Bahn von jeder Albweide zum Werkhof.'],
    [faehrt, 'Jetzt die Güterbahn! Tippe auf „Güterbahn“ und lass Wolle nach Pfullingen fahren. Der Zug fährt los, sobald 100 beisammen sind.'],
    [liefert, 'Zurück nach Pfullingen: Baue dort einen Werkhof und wähle Wolle. Er holt sie aus dem Vorrat, sobald der Zug da ist.', 'yard'],
    [liefert && (bahn(tal, 'yard', 'spinning-room') || angekommen), 'Zieh eine Bahn vom Werkhof zur Spinnstube.'],
    [anzahl(tal, 'spinning-room') >= 5 || stand.geschafft, 'Für so viel Tuch braucht es 5 Spinnstuben (mit Wellen am Wasserrad reichen 3). Bring jeder Wolle.', 'spinning-room'],
    [anzahl(tal, 'loom') >= 4 || stand.geschafft, 'Und 4 Webstühle (mit Wellen reichen 2). Bring ihnen das Garn.', 'loom'],
    [stand.geschafft, `Bring alles Tuch zum Ziel, ohne Färberei. Warte dann, bis in einer Minute ${zielText(stand.epoche)} ankommen und die Güterbahn ${fracht} Waren gebracht hat.`],
  ];
}

/** Was vor dem Bauen noch fehlt: Platz unter der Grenze oder Bretter. */
function hindernis(stand: StufenStand, gebaeude: readonly Gebaut[], bau: number): string {
  if (stand.epoche < 2) return '';
  const art = BUILDINGS[bau]!;
  const { maxMachines } = stufenSpec(stand.epoche, stand.ort);
  if (art.kind === 'machine' && gebaeude.filter((b) => BUILDINGS[b.type]!.kind === 'machine').length >= maxMachines) {
    return `Mehr als ${maxMachines} Quellen und Werkstätten passen nicht. ${stand.epoche >= FALTEN_AB ? 'Falte eine Kette' : 'Reiß eine ab, du bekommst alle Bretter zurück'}. `;
  }
  const preis = art.cost.reduce((n, [, m]) => n + m, 0);
  const tipp = stand.epoche >= 4 ? ' (oder lass ein Sägewerk in einen Werkhof liefern)' : '';
  return preis > stand.bretter ? `Dafür brauchst du ${preis} Bretter: Drück auf „Bretter sägen“${tipp}. ` : '';
}
