import { describe, expect, it } from 'vitest';
import { holeUrWelt } from '../src/welt';
import { fahrtSchritt, neueFahrt, neckarWasser, passt, LIEGEPLATZ, TOUREN, neuerKahn, stocherSchritt, STECKT, type Lenken } from '../src/stocherkahn';

const still: Lenken = { stossen: false, ruder: 0, bremsen: false };
const offen = () => true;
const lauf = (k: ReturnType<typeof neuerKahn>, l: Lenken, sekunden: number) => {
  for (let t = 0; t < sekunden; t += 0.05) stocherSchritt(k, l, 0.05, offen);
};

describe('Stochern', () => {
  it('stößt den Kahn voran, solange gedrückt wird, und lässt ihn dann gleiten', () => {
    const k = neuerKahn(0, 0, 0);
    lauf(k, { ...still, stossen: true }, 2.5);
    expect(k.phase).toBe('druecken');
    expect(k.v).toBeGreaterThan(0.8);
    const vorher = k.z;
    lauf(k, still, 2);
    expect(k.phase).toBe('ziehen');
    expect(k.z).toBeGreaterThan(vorher + 1);
  });

  it('lässt die Stange stecken, wenn man zu lange drückt', () => {
    const k = neuerKahn(0, 0, 0);
    lauf(k, { ...still, stossen: true }, 8);
    expect(k.phase).toBe('steckt');
    expect(k.neigung).toBeGreaterThanOrEqual(STECKT);
    lauf(k, still, 1);
    expect(k.phase).toBe('ziehen');
  });

  it('lenkt nach rechts, wenn das Ruder rechts liegt', () => {
    const k = neuerKahn(0, 0, 0);
    lauf(k, { ...still, stossen: true }, 2);
    lauf(k, { ...still, ruder: 1 }, 2);
    expect(k.yaw).toBeLessThan(-0.3);
  });
});

describe('Rundfahrt am Neckar', () => {
  const wasser = neckarWasser(holeUrWelt());

  it('hat am Steg freies Wasser', () => {
    expect(passt(wasser, LIEGEPLATZ.x, LIEGEPLATZ.z, LIEGEPLATZ.yaw)).toBe(true);
  });

  it.each(['kurz', 'gross'] as const)('der Stocherer fährt die Runde „%s“ bis zurück an den Steg', (tour) => {
    const f = neueFahrt(tour);
    const saetze: string[] = [];
    let t = 0;
    let stoss = 0;
    let haengt = 0;
    let fertig = false;
    for (; t < 1500 && !fertig; t += 0.1) {
      const r = fahrtSchritt(f, still, 0.1, wasser);
      if (r.satz) saetze.push(r.satz);
      if (f.kahn.rumms < 0.1) stoss += 1;
      if (f.kahn.phase === 'steckt') haengt += 1;
      fertig = r.fertig;
    }
    console.log(tour, TOUREN[tour].laenge.toFixed(0), 'm', t.toFixed(0), 's, Rempler', stoss, 'Position', f.kahn.x.toFixed(0), f.kahn.z.toFixed(0), 'Weg', f.s.toFixed(0));
    expect(fertig).toBe(true);
    expect(stoss).toBeLessThan(3);
    expect(haengt).toBe(0);
    expect(saetze.length).toBeGreaterThanOrEqual(tour === 'kurz' ? 3 : 6);
  });
});
