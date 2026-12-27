import { BUILDING, WARE, defaultRecipe, laneValue, catchUp, checkEdit, createFactory, siteFingerprint, type BuildingKey } from '@brett-und-blatt/fabrik';
import { describe, expect, it } from 'vitest';
import stufe1 from './fixtures/echazwerk-stufe1.json';
// Gesichert von der Fassung vor Stufe 4 (drei Stufen, alle geschafft).
import stufe3 from './fixtures/echazwerk-stufe3.json';
// Gesichert von der Fassung vor Stufe 5 (vier Stufen, alle geschafft, alle Siegel).
import stufe4alt from './fixtures/echazwerk-stufe4.json';
import { MAX_TEILE, helferAus, kopiere, planPreis, teileVon, type Bauplan } from '../src/console/echazwerk/bauplan';
import { auftrag } from '../src/console/echazwerk/auftrag';
import { Bauer } from '../src/console/echazwerk/bauer';
import { Ort, neueFabrik } from '../src/console/echazwerk/ort';
import { ESEL_LAST, START_BRETTER, STAPEL_MAX, Stufe, ZUENFTE, bauten, verbindungen } from '../src/console/echazwerk/stufe';
import { BOCK, KANAL, SPEC, aenderungFuer, bauplatz, stufenSpec } from '../src/console/echazwerk/zug';

const B = SPEC.width;
const feld = (x: number, y: number): number => y * B + x;
type P = [number, number];

/** Arbeitsfaden und Hand im Kleinen, mit den Regeln der jeweiligen Stufe. */
const spiel = (ort: Ort = new Ort(neueFabrik('stufe')), stufe: Stufe = new Stufe()) => {
  const s = { ort, stufe, satz: '', gruende: [] as string[], geschafft: 0 };
  const spec = () => stufenSpec(s.stufe.epoche);
  const plot = () => bauplatz(s.ort.bau(), spec(), s.ort.bretter);
  const neu = (): void => bauer.setzePlot(plot());
  const bauer: Bauer = new Bauer(
    (zug) => {
      const grund = s.ort.baue(zug);
      if (grund) s.gruende.push(grund);
      neu();
    },
    (f) => {
      s.satz = s.stufe.trage(s.ort.site, f);
      neu();
    },
    false,
    (von, nach) => void (s.satz = s.stufe.eselWeg(s.ort.site, von, nach)),
  );
  const warte = (sekunden: number): void => {
    for (let i = 0; i < sekunden * 2; i++) {
      for (let t = 0; t < 10; t++) {
        s.ort.rechne(s.ort.site.tick + 1, Infinity);
        s.stufe.eselSchritt(s.ort.site);
      }
      s.ort.helfe();
      if (s.stufe.zaehle(s.ort.site)) s.geschafft++;
    }
  };
  const haus = (key: BuildingKey, x: number, y: number): void => {
    neu();
    bauer.nimm({ art: 'haus', type: BUILDING[key], ware: -1 });
    bauer.tippe(feld(x, y));
  };
  const bahn = (von: P, nach: P): void => {
    neu();
    bauer.weichen = s.stufe.epoche >= 2;
    bauer.nimm({ art: 'bahn' });
    bauer.tippe(feld(...von));
    bauer.tippe(feld(...nach));
    bauer.tippe(feld(...nach));
  };
  const weiter = (): void => {
    expect(s.stufe.weiter(s.ort.site)).toBe(true);
    s.ort.setzeSpec(spec());
  };
  const jetzt = () => auftrag(s.stufe.stand(s.ort.site), s.ort.bau().gebaeude);
  return { s, bauer, plot, warte, haus, bahn, weiter, jetzt };
};
type Spiel = ReturnType<typeof spiel>;

// Die Lösungen. Jede baut auf der vorigen auf.
const eins = ({ haus, bahn }: Spiel): void => {
  haus('field', 40, 20);
  haus('mill', 46, 20);
  haus('kneading-room', 52, 20);
  haus('well', 52, 14);
  haus('oven', 58, 20);
  haus('woodlot', 58, 14);
  haus('target', 64, 20);
  bahn([41, 20], [46, 20]);
  bahn([47, 20], [52, 20]);
  bahn([52, 15], [52, 20]);
  bahn([53, 20], [58, 20]);
  bahn([58, 15], [58, 20]);
  bahn([59, 20], [64, 20]);
};
const zwei = ({ haus, bahn }: Spiel): void => {
  haus('field', 40, 25);
  haus('mill', 46, 25);
  bahn([41, 25], [46, 25]);
  bahn([47, 25], [52, 21]);
  haus('clay-pit', 40, 32);
  haus('pottery', 46, 32);
  haus('kiln', 63, 14);
  haus('store', 68, 14);
  bahn([41, 32], [46, 32]);
  bahn([58, 17], [63, 14]);
  bahn([47, 32], [63, 15]);
  bahn([64, 14], [68, 14]);
  bahn([68, 15], [65, 20]);
};
const drei = ({ s, haus, bahn, bauer, plot }: Spiel): void => {
  // Die Werkstätten kosten Bretter: erst sägen.
  for (let i = 0; i < 4; i++) s.stufe.saege(s.ort.site);
  haus('pasture', 74, 26);
  haus('pasture', 74, 32);
  haus('spinning-room', 80, 28);
  haus('loom', 86, 28);
  haus('target', 92, 28);
  bahn([75, 26], [80, 28]);
  bahn([75, 32], [80, 29]);
  bahn([81, 28], [86, 28]);
  bahn([87, 28], [92, 28]);
  haus('water-wheel', 80, 12);
  bauer.setzePlot(plot());
  bauer.nimm({ art: 'haus', type: BUILDING.shaft, ware: -1 });
  bauer.druecke(feld(80, KANAL + 2));
  for (let y = KANAL + 3; y < 28; y++) bauer.ziehe(feld(80, y), 80.5, y + 0.5);
  bauer.lasseLos(feld(80, 27));
};

// Stufe 4: erst das rote Tuch, dann alle fünf Zünfte, eine Reihe je Zunft.
const rot = ({ s, haus, bahn }: Spiel): void => {
  for (let i = 0; i < 30; i++) s.stufe.saege(s.ort.site);
  // Alles Tuch in den Färberkessel: die alte Bahn zum Ziel weg.
  s.ort.baue({ art: 'abreissen', felder: [88, 89, 90, 91].map((x) => feld(x, 28)) });
  haus('madder-garden', 86, 34);
  haus('dye-works', 92, 34);
  bahn([87, 29], [92, 34]);
  bahn([87, 34], [92, 34]);
  bahn([92, 34], [92, 29]);
};
const ZUNFTBAU: Record<string, (g: Spiel) => void> = {
  baecker: ({ haus, bahn }) => {
    haus('field', 40, 46);
    haus('mill', 46, 46);
    haus('kneading-room', 52, 46);
    haus('well', 52, 52);
    haus('oven', 58, 46);
    haus('woodlot', 58, 52);
    haus('target', 64, 46);
    bahn([41, 46], [46, 46]);
    bahn([47, 46], [52, 46]);
    bahn([52, 52], [52, 47]);
    bahn([53, 46], [58, 46]);
    bahn([58, 52], [58, 47]);
    bahn([59, 46], [64, 46]);
  },
  schreiner: ({ haus, bahn }) => {
    haus('woodlot', 40, 60);
    haus('sawmill', 46, 60);
    haus('joinery', 52, 60);
    haus('target', 58, 60);
    bahn([41, 60], [46, 60]);
    bahn([47, 60], [52, 60]);
    bahn([53, 60], [58, 60]);
  },
  drechsler: ({ haus, bahn }) => {
    haus('woodlot', 40, 66);
    haus('sawmill', 46, 66);
    haus('lathe', 52, 66);
    haus('target', 58, 66);
    bahn([41, 66], [46, 66]);
    bahn([47, 66], [52, 66]);
    bahn([53, 66], [58, 66]);
  },
  saeckler: ({ haus, bahn }) => {
    haus('pasture', 40, 74);
    haus('pasture', 40, 80);
    haus('spinning-room', 46, 74);
    haus('spinning-room', 46, 80);
    haus('loom', 52, 76);
    haus('sewing-room', 58, 76);
    haus('target', 64, 76);
    bahn([41, 74], [46, 74]);
    bahn([41, 80], [46, 80]);
    bahn([47, 74], [52, 76]);
    bahn([47, 80], [52, 77]);
    bahn([53, 76], [58, 76]);
    bahn([59, 76], [64, 76]);
  },
  ziegler: ({ haus, bahn }) => {
    haus('clay-pit', 40, 88);
    haus('brickworks', 46, 88);
    haus('woodlot', 46, 94);
    haus('target', 52, 88);
    bahn([41, 88], [46, 88]);
    bahn([46, 94], [46, 89]);
    bahn([47, 88], [52, 88]);
  },
};
const vier = (g: Spiel): void => {
  rot(g);
  Object.values(ZUNFTBAU).forEach((baue) => baue(g));
};

// Stufe 5: eine Druckstraße; die zweite entsteht als Bauplan.
const strasse = ({ haus, bahn }: Spiel): void => {
  haus('rag-collector', 100, 46);
  haus('paper-mill', 106, 46);
  haus('well', 106, 52);
  haus('print-shop', 112, 46);
  haus('target', 118, 46);
  bahn([101, 46], [106, 46]);
  bahn([106, 52], [106, 47]);
  bahn([107, 46], [112, 46]);
  bahn([113, 46], [118, 46]);
};
const fuenf = (g: Spiel): void => {
  for (let i = 0; i < 4; i++) g.s.stufe.saege(g.s.ort.site);
  strasse(g);
};

/** Die Stufen nacheinander in derselben Fabrik. */
const bis = (nummer: number, g: Spiel = spiel()): Spiel => {
  [eins, zwei, drei, vier, fuenf].slice(0, nummer).forEach((baue, i) => {
    if (i > 0) g.weiter();
    baue(g);
    expect(g.s.gruende).toEqual([]);
    g.warte(240);
    expect(g.s.stufe.geschafft, `Stufe ${i + 1}: ${g.s.stufe.stand(g.s.ort.site).raten}`).toBe(true);
  });
  return g;
};

describe('Echazwerk: Stufe 4', () => {
  const stufe4 = (): Spiel => {
    const g = bis(3);
    g.weiter();
    return g;
  };
  const stand = (g: Spiel) => g.s.stufe.stand(g.s.ort.site);

  it('erreicht rotes Tuch und alle fünf Zünfte zugleich, weit unter der Häusergrenze', () => {
    const g = bis(4);
    expect(stand(g).zunft).toMatchObject({ rot: true, siegel: ZUENFTE.map((z) => z.key) });
    expect(g.s.ort.site.machines).toBeLessThanOrEqual(stufenSpec(4).maxMachines);
    expect(g.s.stufe.stand(g.s.ort.site).raten[0]).toBeGreaterThanOrEqual(6);
    ZUENFTE.forEach((z, i) => expect(stand(g).zunft!.raten[i], z.name).toBeGreaterThanOrEqual(z.soll));
    expect(g.jetzt().text).toMatch(/Stufe 5/);
  });

  it('braucht drei Siegel nach Wahl, und ein Siegel bleibt auch ohne die Kette', () => {
    const g = stufe4();
    rot(g);
    g.warte(240);
    expect(g.s.gruende).toEqual([]);
    expect(stand(g)).toMatchObject({ geschafft: false, zunft: { rot: true, siegel: [] } });
    for (const key of ['ziegler', 'schreiner']) ZUNFTBAU[key]!(g);
    g.warte(200);
    expect(stand(g)).toMatchObject({ geschafft: false, zunft: { siegel: ['schreiner', 'ziegler'] } });
    // Abreißen für den nächsten Auftrag nimmt nichts weg.
    g.s.ort.baue({ art: 'abreissen', felder: [feld(46, 88), feld(46, 60)] });
    ZUNFTBAU.drechsler!(g);
    g.s.gruende = [];
    g.warte(200);
    expect(stand(g)).toMatchObject({ geschafft: true, zunft: { siegel: ['schreiner', 'drechsler', 'ziegler'] } });
  });

  it('merkt sich Siegel und Wahl über Speichern und Laden', () => {
    const g = stufe4();
    for (let i = 0; i < 20; i++) g.s.stufe.saege(g.s.ort.site);
    ZUNFTBAU.schreiner!(g);
    expect(g.s.gruende).toEqual([]);
    g.warte(200);
    g.s.stufe.waehle('ziegler');
    const ort = Ort.laden(g.s.ort.sichern(), stufenSpec(Stufe.epocheIn(g.s.stufe.sichern())));
    if (!(ort instanceof Ort)) throw new Error(ort);
    const stufe = Stufe.laden(g.s.stufe.sichern(), ort.site);
    expect(stufe.stand(ort.site)).toMatchObject({ epoche: 4, zunft: { siegel: ['schreiner'], wahl: 'ziegler' } });
    // Ein Auftrag mit Siegel lässt sich nicht noch einmal wählen.
    stufe.waehle('schreiner');
    expect(stufe.stand(ort.site).zunft!.wahl).toBeNull();
  });

  it('führt durch rotes Tuch, Sortierweiche und einen gewählten Zunftauftrag', () => {
    const g = stufe4();
    expect(g.jetzt()).toMatchObject({ nummer: 1, bau: BUILDING['madder-garden'] });
    rot(g);
    g.warte(240);
    expect(g.jetzt().text).toMatch(/Sortierweiche/);
    g.s.stufe.waehle('schreiner');
    expect(g.jetzt()).toMatchObject({ bau: BUILDING.woodlot });
    ZUNFTBAU.schreiner!(g);
    g.warte(200);
    expect(g.jetzt().text).toMatch(/Die Zünfte warten/);
  });

  it('trennt mit der Sortierweiche eine gemischte Bahn', () => {
    const g = stufe4();
    for (let i = 0; i < 30; i++) g.s.stufe.saege(g.s.ort.site);
    g.haus('field', 40, 60);
    g.haus('woodlot', 40, 66);
    g.haus('mill', 56, 60);
    g.haus('sawmill', 56, 66);
    g.bahn([41, 60], [56, 60]);
    // Das Holz mündet in die Kornbahn.
    g.bahn([41, 66], [47, 60]);
    const platz = feld(50, 60);
    expect(g.s.ort.baue({ art: 'haus', type: BUILDING.sorter, feld: platz, ware: -1 })).toMatch(/Ware/);
    expect(g.s.ort.baue({ art: 'haus', type: BUILDING.sorter, feld: platz, ware: WARE.grain })).toBeNull();
    g.bahn([50, 60], [56, 66]);
    expect(g.s.gruende).toEqual([]);
    expect(stand(g).zunft!.gemischt).toBe(true);
    expect(stand(g).verbunden).toEqual(expect.arrayContaining(['field>mill', 'woodlot>sawmill']));
    expect(stand(g).verbunden).not.toContain('field>sawmill');
    expect(stand(g).verbunden).not.toContain('woodlot>mill');
    g.warte(60);
    const haus = (x: number, y: number) => g.s.ort.site.buildings.get(g.s.ort.site.owner[feld(x, y)]!)!;
    expect(haus(56, 60).total).toBeGreaterThan(0);
    expect(haus(56, 66).total).toBeGreaterThan(0);
  });

  it('holt die Abwesenheit so nach wie die genaue Rechnung', () => {
    const g = stufe4();
    vier(g);
    g.warte(5);
    const sicher = g.s.ort.sichern();
    const genau = Ort.laden(sicher, stufenSpec(4));
    const schnell = Ort.laden(sicher, stufenSpec(4));
    if (!(genau instanceof Ort) || !(schnell instanceof Ort)) throw new Error('laden');
    const takte = 30 * 60 * 20;
    genau.rechne(genau.site.tick + takte, Infinity);
    const { factory, estimated } = catchUp(createFactory(schnell.factory.sites), takte);
    expect(estimated).toBe(0);
    expect(siteFingerprint(factory.sites[0]!)).toBe(siteFingerprint(genau.site));
  });
});

describe('Echazwerk: Stufen 2 und 3', () => {
  it('spielt alle drei Stufen nacheinander in einer Fabrik durch, innerhalb der Häusergrenze', () => {
    const g = bis(3);
    expect(g.s.geschafft).toBe(3);
    expect(g.s.ort.site.machines).toBeLessThanOrEqual(stufenSpec(3).maxMachines);
    expect(g.s.stufe.stand(g.s.ort.site).angetrieben).toContain(feld(80, 28));
    expect(g.jetzt().text).toMatch(/Stufe 4/);
    // Geschafftes bleibt auch nach dem Speichern und Laden.
    const ort = Ort.laden(g.s.ort.sichern(), stufenSpec(3));
    if (!(ort instanceof Ort)) throw new Error(ort);
    const stufe = Stufe.laden(g.s.stufe.sichern(), ort.site);
    expect(stufe.stand(ort.site)).toMatchObject({ epoche: 3, geschafft: true });
    expect(stufe.stand(ort.site).angetrieben).toContain(feld(80, 28));
  });

  it('führt die Anleitung Schritt für Schritt bis zum Ende, ohne hängen zu bleiben', () => {
    const g = bis(1);
    g.weiter();
    expect(g.jetzt()).toMatchObject({ bau: BUILDING.field });
    expect(g.s.ort.bretter).toBe(START_BRETTER);
    zwei(g);
    g.warte(240);
    expect(g.jetzt().text).toMatch(/Geschafft/);
    g.weiter();
    expect(g.jetzt()).toMatchObject({ nummer: 1, bau: BUILDING.pasture });
    drei(g);
    g.warte(240);
    expect(g.jetzt().text).toMatch(/Geschafft/);
  });

  it('lässt nur das Wasserrad in den Kanal und niemanden auf den Sägebock', () => {
    const g = bis(2);
    g.weiter();
    const grund = (key: BuildingKey, x: number, y: number) => aenderungFuer(g.plot(), { art: 'haus', type: BUILDING[key], feld: feld(x, y), ware: -1 }).grund;
    expect(grund('field', 90, KANAL)).toMatch(/nur das Wasserrad/);
    expect(grund('water-wheel', 90, 60)).toMatch(/Mühlkanal/);
    expect(grund('field', BOCK % B, Math.floor(BOCK / B))).toMatch(/Sägebock/);
    const rad = aenderungFuer(g.plot(), { art: 'haus', type: BUILDING['water-wheel'], feld: feld(90, KANAL + 3), ware: -1 });
    expect(rad.edit!.addBuildings![0]!.at).toBe(feld(90, KANAL));
  });

  it('sägt Bretter am Bock, solange der Stapel Platz hat', () => {
    const g = bis(1);
    g.weiter();
    expect(g.s.stufe.trage(g.s.ort.site, BOCK)).toBe(`Ratsch, ratsch: 5 Bretter. Du hast ${START_BRETTER + 5}.`);
    for (let i = 0; i < 100; i++) g.s.stufe.saege(g.s.ort.site);
    expect(g.s.ort.bretter).toBe(STAPEL_MAX);
    expect(g.s.stufe.saege(g.s.ort.site)).toMatch(/voll/);
  });

  it('lässt den Esel tragen, ohne dass etwas verloren geht', () => {
    const g = bis(1);
    g.weiter();
    g.haus('field', 40, 40);
    g.haus('mill', 50, 40);
    expect(g.s.stufe.eselWeg(g.s.ort.site, feld(40, 40), feld(64, 20))).toMatch(/nur zwischen/);
    expect(g.s.stufe.eselWeg(g.s.ort.site, feld(40, 40), feld(52, 14))).toMatch(/braucht kein Korn/);
    expect(g.s.stufe.eselWeg(g.s.ort.site, feld(40, 40), feld(50, 40))).toBe('Der Esel trägt jetzt Korn: Acker → Mühle.');
    const muehle = () => g.s.ort.site.buildings.get(g.s.ort.site.owner[feld(50, 40)]!)!;
    for (let i = 0; i < 60; i++) {
      g.warte(1);
      expect(g.s.stufe.stand(g.s.ort.site).esel!.n).toBeLessThanOrEqual(ESEL_LAST);
    }
    // Die Mühle hat gemahlen, bis ihr Ausgang voll war, und hat wieder Korn auf Vorrat.
    expect(muehle().output[0]).toBeGreaterThanOrEqual(2);
    expect(muehle().input[0]).toBeGreaterThanOrEqual(2);
    // Er übersteht Speichern und Laden.
    const unterwegs = g.s.stufe.stand(g.s.ort.site).esel;
    g.s.stufe = Stufe.laden(g.s.stufe.sichern(), g.s.ort.site);
    expect(g.s.stufe.stand(g.s.ort.site).esel).toEqual(unterwegs);
    // Ohne Ziel legt er ab, was er trägt.
    for (let i = 0; i < 400 && !g.s.stufe.stand(g.s.ort.site).esel!.n; i++) g.warte(0.5);
    const { n } = g.s.stufe.stand(g.s.ort.site).esel!;
    const korn = g.s.ort.site.stock[WARE.grain]!;
    expect(g.s.ort.baue({ art: 'abreissen', felder: [feld(50, 40)] })).toBeNull();
    g.s.stufe.eselSchritt(g.s.ort.site);
    expect(g.s.stufe.stand(g.s.ort.site).esel).toBeNull();
    expect(g.s.ort.site.stock[WARE.grain]! - korn).toBeGreaterThanOrEqual(n);
  });
});

describe('Echazwerk: alte Stände der ersten Stufe', () => {
  const laden = () => {
    const ort = Ort.laden(stufe1.stand, stufenSpec(Stufe.epocheIn(stufe1.stand.stufe)));
    if (!(ort instanceof Ort)) throw new Error(ort);
    return { ort, stufe: Stufe.laden(stufe1.stand.stufe, ort.site) };
  };

  it('lädt eine geschaffte Stufe 1 und führt sie in Stufe 2 weiter', () => {
    const { ort, stufe } = laden();
    expect(stufe.stand(ort.site)).toMatchObject({ epoche: 1, geschafft: stufe1.geschafft });
    expect(ort.site.buildings.size).toBe(7);
    expect(verbindungen(ort.site)).toHaveLength(6);
    const g = spiel(ort, stufe);
    g.weiter();
    expect(ort.site.buildings.size).toBe(7);
    zwei(g);
    expect(g.s.gruende).toEqual([]);
    g.warte(240);
    expect(g.s.stufe.geschafft).toBe(true);
  });
});

describe('Echazwerk: alte Stände mit geschaffter Stufe 3', () => {
  it('lädt unverändert und führt in Stufe 4 weiter', () => {
    const ort = Ort.laden(stufe3.stand, stufenSpec(Stufe.epocheIn(stufe3.stand.stufe)));
    if (!(ort instanceof Ort)) throw new Error(ort);
    const stufe = Stufe.laden(stufe3.stand.stufe, ort.site);
    expect(stufe.stand(ort.site)).toMatchObject({ epoche: 3, geschafft: true });
    const haeuser = ort.site.buildings.size;
    const bretter = ort.bretter;
    const g = spiel(ort, stufe);
    g.weiter();
    expect(ort.site.buildings.size).toBe(haeuser);
    expect(ort.bretter).toBe(bretter);
    expect(stufe.stand(ort.site)).toMatchObject({ epoche: 4, geschafft: false, zunft: { rot: false, siegel: [], wahl: null } });
    vier(g);
    expect(g.s.gruende).toEqual([]);
    g.warte(240);
    expect(stufe.geschafft).toBe(true);
  });
});

describe('Echazwerk: keine Sackgasse', () => {
  /** Baut wahllos: Häuser, Bahnen, Wellen, Abriss, Zurück, Esel, Tragen, Sägen. */
  const wuerfle = (g: Spiel, seed: number): void => {
    let z = seed;
    const n = (grenze: number): number => {
      z = (Math.imul(z, 1664525) + 1013904223) >>> 0;
      return Math.floor((z / 2 ** 32) * grenze);
    };
    const irgendwo = (): P => [30 + n(70), 6 + n(40)];
    const haeuser = bauten(g.s.stufe.epoche);
    for (let i = 0; i < 300; i++) {
      const { site } = g.s.ort;
      const art = n(12);
      if (art === 10) {
        const von = irgendwo();
        const r = kopiere(g.plot(), feld(...von), feld(von[0] + 4 + n(20), von[1] + 2 + n(12)));
        if ('plan' in r) g.s.ort.baue({ art: 'bauplan', plan: r.plan, x: 30 + n(70), y: 6 + n(60) });
      } else if (art === 11) (n(4) ? g.s.ort.helfe() : g.s.ort.bestelleAb());
      else if (art < 3) g.s.ort.baue({ art: 'haus', type: haeuser[n(haeuser.length)]!, feld: feld(...irgendwo()), ware: -1 });
      else if (art < 5) g.bahn(irgendwo(), irgendwo());
      else if (art === 5) g.s.ort.baue({ art: 'abreissen', felder: [feld(...irgendwo())] });
      else if (art === 6) (n(2) ? g.s.ort.nimmZurueck() : g.s.ort.wiederhole());
      else if (art === 7) {
        const alle = [...site.buildings.values()];
        if (alle.length > 1) g.s.stufe.eselWeg(site, alle[n(alle.length)]!.at, alle[n(alle.length)]!.at);
      } else if (art === 8) g.s.stufe.trage(site, n(2) ? feld(...irgendwo()) : ([...site.buildings.values()][n(site.buildings.size || 1)]?.at ?? BOCK));
      else if (g.s.stufe.epoche >= 3) g.s.ort.baue({ art: 'wellen', felder: [feld(...irgendwo()), feld(...irgendwo())] });
      else g.s.stufe.saege(site);
      if (i % 25 === 0) g.warte(2);
      // Der Vorrat wird nie negativ, und die Häusergrenze gilt auch nach Zurück und Wiederholen.
      expect(g.s.ort.bretter).toBeGreaterThanOrEqual(0);
      expect(site.machines).toBeLessThanOrEqual(stufenSpec(g.s.stufe.epoche).maxMachines);
    }
    g.s.gruende = [];
  };

  for (const nummer of [1, 2, 3, 4, 5]) {
    it(`Stufe ${nummer}: Von jedem Zufallsstand aus lässt sich alles abreißen und das Ziel doch erreichen`, () => {
      for (let seed = 1; seed <= 4; seed++) {
        const g = spiel();
        if (nummer > 1) {
          bis(nummer - 1, g);
          g.weiter();
        }
        wuerfle(g, seed * 100 + nummer);
        expect(g.s.ort.site.buildings.size).toBeGreaterThan(5);
        // Jedes einzelne Haus lässt sich abreißen.
        const plot = g.plot();
        for (const id of plot.buildings.keys()) expect(checkEdit(plot, { removeBuildings: [id] })).toBeNull();
        const felder = Array.from({ length: B * SPEC.height }, (_, f) => f).filter((f) => g.s.ort.site.owner[f] || g.s.ort.site.lanes[f * 2] || g.s.ort.site.lanes[f * 2 + 1]);
        expect(g.s.ort.baue({ art: 'abreissen', felder })).toBeNull();
        expect(g.s.ort.site.buildings.size).toBe(0);
        // Ein wartender Bauhelfer lässt sich immer abbestellen.
        g.s.ort.bestelleAb();
        // Bretter gibt der Sägebock immer.
        while (g.s.stufe.epoche > 1 && g.s.ort.bretter < 100) g.s.stufe.saege(g.s.ort.site);
        [eins, zwei, drei, vier, fuenf].slice(0, nummer).forEach((baue) => baue(g));
        expect(g.s.gruende).toEqual([]);
        g.warte(240);
        expect(g.s.stufe.geschafft, `Saat ${seed}`).toBe(true);
      }
    }, 60_000);
  }
});

describe('Echazwerk: Stufe 5', () => {
  const stufe5 = (): Spiel => {
    const g = bis(4);
    g.weiter();
    return g;
  };
  const planVon = (g: Spiel, a: P, b: P): Bauplan => {
    const r = kopiere(g.plot(), feld(...a), feld(...b));
    if (!('plan' in r)) throw new Error(r.grund);
    return r.plan;
  };
  const bild = (g: Spiel) => {
    const { spuren, gebaeude } = g.s.ort.bau();
    return { spuren: [...spuren], gebaeude: gebaeude.map(({ type, at }) => `${type}@${at}`).sort() };
  };

  it('erreicht 15 Flugblätter je Minute in Fläche und Häusergrenze', () => {
    const g = bis(5);
    expect(g.s.stufe.stand(g.s.ort.site).raten[0]).toBeGreaterThanOrEqual(15);
    expect(g.s.ort.site.machines).toBeLessThanOrEqual(stufenSpec(5).maxMachines);
    expect(stufenSpec(5).maxMachines).toBe(140);
    expect(g.jetzt().text).toMatch(/Deine Stadt läuft/);
  });

  it('führt von den Lumpen bis zum zweiten Bauplan', () => {
    const g = stufe5();
    expect(g.jetzt()).toMatchObject({ nummer: 1, bau: BUILDING['rag-collector'] });
    for (let i = 0; i < 4; i++) g.s.stufe.saege(g.s.ort.site);
    strasse(g);
    expect(g.jetzt().text).toMatch(/Bauplan/);
  });

  it('kopiert nur, was ganz im Rahmen steht, und setzt es als einen Schritt', () => {
    const g = stufe5();
    for (let i = 0; i < 12; i++) g.s.stufe.saege(g.s.ort.site);
    strasse(g);
    expect(kopiere(g.plot(), feld(101, 46), feld(101, 46))).toMatchObject({ grund: expect.stringMatching(/halb/) });
    expect(kopiere(g.plot(), feld(20, 80), feld(24, 84))).toMatchObject({ grund: expect.stringMatching(/nichts/) });
    const plan = planVon(g, [100, 46], [119, 53]);
    expect([plan.haeuser.length, plan.breite, plan.hoehe]).toEqual([5, 20, 8]);
    expect(planPreis(plan)).toBe(20);
    const vorher = bild(g);
    const bretter = g.s.ort.bretter;
    expect(g.s.ort.baue({ art: 'bauplan', plan, x: 100, y: 46 })).toMatch(/kein Platz/);
    expect(g.s.ort.baue({ art: 'bauplan', plan, x: 120, y: 46 })).toMatch(/Baufläche/);
    expect(bild(g)).toEqual(vorher);
    expect(g.s.ort.baue({ art: 'bauplan', plan, x: 100, y: 60 })).toBeNull();
    expect(g.s.ort.bretter).toBe(bretter - 20);
    expect(g.s.ort.rest).toEqual([]);
    const nachher = bild(g);
    g.warte(240);
    expect(g.s.stufe.stand(g.s.ort.site).raten[0]).toBeGreaterThanOrEqual(30);
    expect(g.s.ort.nimmZurueck()).toBeNull();
    expect(bild(g)).toEqual(vorher);
    expect(g.s.ort.bretter).toBe(bretter);
    expect(g.s.ort.wiederhole()).toBeNull();
    expect(bild(g)).toEqual(nachher);
  });

  it('lässt den Bauhelfer nachbauen, auch nach dem Laden, und nimmt alles in einem Schritt zurück', () => {
    const g = stufe5();
    for (let i = 0; i < 4; i++) g.s.stufe.saege(g.s.ort.site);
    strasse(g);
    const plan = planVon(g, [100, 46], [119, 53]);
    g.s.ort.legeBretter(10 - g.s.ort.bretter);
    const vorher = bild(g);
    expect(g.s.ort.baue({ art: 'bauplan', plan, x: 100, y: 60 })).toBeNull();
    expect(g.s.ort.rest.map((t) => t.type)).toEqual([BUILDING['print-shop']]);
    expect(g.s.ort.bretter).toBe(0);
    // Dorthin kommt kein zweiter Plan.
    expect(g.s.ort.baue({ art: 'bauplan', plan, x: 108, y: 60 })).toMatch(/kein Platz/);
    expect(helferAus(g.s.stufe.sichern(g.s.ort.rest))).toEqual(g.s.ort.rest);
    expect(Stufe.laden(g.s.stufe.sichern(g.s.ort.rest), g.s.ort.site).epoche).toBe(5);
    expect(g.s.ort.helfe()).toEqual({ gebaut: 0, weg: 0 });
    for (let i = 0; i < 2; i++) g.s.stufe.saege(g.s.ort.site);
    expect(g.s.ort.helfe()).toEqual({ gebaut: 1, weg: 0 });
    expect(g.s.ort.rest).toEqual([]);
    expect(g.s.ort.nimmZurueck()).toBeNull();
    expect(bild(g)).toEqual(vorher);
    expect(g.s.ort.bretter).toBe(20);
  });

  it('nimmt beim Zurücknehmen auch den Wartenden mit und lässt aus, was verbaut wurde', () => {
    const g = stufe5();
    for (let i = 0; i < 4; i++) g.s.stufe.saege(g.s.ort.site);
    strasse(g);
    const plan = planVon(g, [100, 46], [119, 53]);
    g.s.ort.legeBretter(-g.s.ort.bretter);
    expect(g.s.ort.baue({ art: 'bauplan', plan, x: 100, y: 60 })).toBeNull();
    expect(g.s.ort.rest).toHaveLength(2);
    g.s.ort.nimmZurueck();
    expect(g.s.ort.rest).toEqual([]);
    g.s.ort.wiederhole();
    expect(g.s.ort.rest).toHaveLength(2);
    const at = g.s.ort.rest[0]!.at;
    expect(g.s.ort.baue({ art: 'haus', type: BUILDING.well, feld: at, ware: -1 })).toBeNull();
    expect(g.s.ort.helfe()).toEqual({ gebaut: 0, weg: 1 });
    expect(g.s.ort.rest).toHaveLength(1);
  });

  it('geht mit Finger und mit Steuerkreuz, erst „Bauen“ setzt', () => {
    const g = stufe5();
    for (let i = 0; i < 8; i++) g.s.stufe.saege(g.s.ort.site);
    strasse(g);
    const { bauer } = g;
    bauer.setzePlot(g.plot());
    bauer.mitte = () => [100, 90];
    bauer.nimm({ art: 'kopieren' });
    bauer.druecke(feld(100, 46));
    bauer.ziehe(feld(119, 53), 119.5, 53.5);
    bauer.lasseLos(feld(119, 53));
    expect(bauer.muster!.haeuser).toHaveLength(5);
    expect(bauer.planKosten()).toMatchObject({ bretter: 20, geht: true });
    const haeuser = g.s.ort.site.buildings.size;
    bauer.schritt(1);
    bauer.schritt(0);
    bauer.tippe(feld(100, 90));
    expect(g.s.ort.site.buildings.size).toBe(haeuser);
    // Ein zweiter Finger lässt den Plan hängen.
    bauer.druecke(feld(100, 90));
    bauer.brich();
    expect(bauer.setzt).not.toBeNull();
    bauer.baueBauplan();
    expect(g.s.gruende).toEqual([]);
    expect(g.s.ort.site.buildings.size).toBe(haeuser + 5);
    // Ecke, Ecke: derselbe Plan ohne Ziehen.
    bauer.setzePlot(g.plot());
    bauer.nimm({ art: 'kopieren' });
    bauer.tippe(feld(100, 46));
    bauer.tippe(feld(119, 53));
    expect(bauer.setzt).not.toBeNull();
    bauer.verwirf();
    expect(bauer.setzt).toBeNull();
  });

  it('setzt einen Bauplan mit 500 Teilen in unter 200 ms', () => {
    const g = stufe5();
    // 100 Brunnen zu je einem Feldblock und 400 Bahnfelder.
    const plan: Bauplan = {
      breite: 40,
      hoehe: 30,
      haeuser: Array.from({ length: 100 }, (_, i) => ({ type: BUILDING.well, x: (i % 20) * 2, y: Math.floor(i / 20) * 3, recipe: defaultRecipe(BUILDING.well), filter: -1 })),
      bahnen: Array.from({ length: 400 }, (_, i) => ({ x: i % 40, y: 15 + Math.floor(i / 40), oben: 0 as const, wert: laneValue(0, 1) })),
    };
    expect(teileVon(plan)).toBe(MAX_TEILE);
    const start = performance.now();
    expect(g.s.ort.baue({ art: 'bauplan', plan, x: 4, y: 90 })).toBeNull();
    g.s.ort.bau();
    const ms = performance.now() - start;
    console.log(`Bauplan mit 500 Teilen am Rechner: ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(200);
  });
});

describe('Echazwerk: alte Stände mit geschaffter Stufe 4', () => {
  it('lädt unverändert, behält Siegel und führt in Stufe 5 weiter', () => {
    const ort = Ort.laden(stufe4alt.stand, stufenSpec(Stufe.epocheIn(stufe4alt.stand.stufe)));
    if (!(ort instanceof Ort)) throw new Error(ort);
    const stufe = Stufe.laden(stufe4alt.stand.stufe, ort.site);
    expect(stufe.stand(ort.site)).toMatchObject({ epoche: 4, geschafft: true, zunft: { siegel: ZUENFTE.map((z) => z.key) } });
    expect(helferAus(stufe4alt.stand.stufe)).toEqual([]);
    const haeuser = ort.site.buildings.size;
    const bretter = ort.bretter;
    const g = spiel(ort, stufe);
    g.weiter();
    expect(ort.site.buildings.size).toBe(haeuser);
    expect(ort.bretter).toBe(bretter);
    expect(stufe.stand(ort.site)).toMatchObject({ epoche: 5, geschafft: false });
    fuenf(g);
    expect(g.s.gruende).toEqual([]);
    g.warte(240);
    expect(stufe.geschafft).toBe(true);
  });
});
