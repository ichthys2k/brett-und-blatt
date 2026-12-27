import { BUILDING, WARE, checkEdit, type BuildingKey } from '@brett-und-blatt/fabrik';
import { describe, expect, it } from 'vitest';
import stufe1 from './fixtures/echazwerk-stufe1.json';
import { auftrag } from '../src/console/echazwerk/auftrag';
import { Bauer } from '../src/console/echazwerk/bauer';
import { Ort, neueFabrik } from '../src/console/echazwerk/ort';
import { ESEL_LAST, START_BRETTER, STAPEL_MAX, Stufe, bauten, verbindungen } from '../src/console/echazwerk/stufe';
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

/** Alle drei Stufen nacheinander in derselben Fabrik. */
const bis = (nummer: number, g: Spiel = spiel()): Spiel => {
  [eins, zwei, drei].slice(0, nummer).forEach((baue, i) => {
    if (i > 0) g.weiter();
    baue(g);
    expect(g.s.gruende).toEqual([]);
    g.warte(240);
    expect(g.s.stufe.geschafft, `Stufe ${i + 1}: ${g.s.stufe.stand(g.s.ort.site).raten}`).toBe(true);
  });
  return g;
};

describe('Echazwerk: Stufen 2 und 3', () => {
  it('spielt alle drei Stufen nacheinander in einer Fabrik durch, innerhalb der Häusergrenze', () => {
    const g = bis(3);
    expect(g.s.geschafft).toBe(3);
    expect(g.s.ort.site.machines).toBeLessThanOrEqual(stufenSpec(3).maxMachines);
    expect(g.s.stufe.stand(g.s.ort.site).angetrieben).toContain(feld(80, 28));
    expect(g.s.stufe.weiter(g.s.ort.site)).toBe(false);
    expect(g.jetzt().text).toMatch(/Deine Stadt läuft/);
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
      const art = n(10);
      if (art < 3) g.s.ort.baue({ art: 'haus', type: haeuser[n(haeuser.length)]!, feld: feld(...irgendwo()), ware: -1 });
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

  for (const nummer of [1, 2, 3]) {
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
        // Bretter gibt der Sägebock immer.
        while (g.s.stufe.epoche > 1 && g.s.ort.bretter < 100) g.s.stufe.saege(g.s.ort.site);
        [eins, zwei, drei].slice(0, nummer).forEach((baue) => baue(g));
        expect(g.s.gruende).toEqual([]);
        g.warte(240);
        expect(g.s.stufe.geschafft, `Saat ${seed}`).toBe(true);
      }
    }, 60_000);
  }
});
