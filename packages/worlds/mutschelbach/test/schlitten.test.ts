import { describe, expect, it } from 'vitest';
import { buildRelief, schlittenBahn } from '../src/relief';
import { BREITE, punktBei } from '../src/schlitten/bahn';
import { TAKT, haltung, schritt, startSchlitten, zielS, type Lenkung } from '../src/schlitten/fahrt';
import { GONDEL_TEMPO, KABINE_TIEF, amSeil, trasse } from '../src/schlitten/gondel';
import { autopilot, platz, punkte, rennSchritt, startRennen } from '../src/schlitten/rennen';

const relief = buildRelief();

const bahn = schlittenBahn();

/** Fährt mit einem einfachen Lenker, der die Mitte hält. */
function fahre(wie: (seite: number) => Partial<Lenkung>): ReturnType<typeof startSchlitten> {
  const f = startSchlitten(bahn);
  while (f.ziel === null && f.takte * TAKT < 400) {
    const seite = Math.max(-1, Math.min(1, -f.d * 0.25 - f.quer * 0.2 + punktBei(bahn, f.s + f.v * 0.5).k * f.v * f.v * 0.04));
    schritt(bahn, f, { seite, ducken: false, bremsen: false, sprung: false, ...wie(seite) });
  }
  return f;
}

describe('Schlittenbahn', () => {
  it('ist lang, fällt überall und hat Schanzen', () => {
    expect(bahn.laenge).toBeGreaterThan(2100);
    expect(bahn.schanzen.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < bahn.punkte.length; i += 1) expect(bahn.punkte[i]!.y).toBeLessThan(bahn.punkte[i - 1]!.y);
  });

  it('dauert etwa zwei Minuten und endet im Ziel', () => {
    const f = fahre(() => ({}));
    expect(f.ziel).not.toBeNull();
    expect(f.ziel!).toBeGreaterThan(90);
    expect(f.ziel!).toBeLessThan(160);
    expect(f.zwischen).toHaveLength(3);
    expect(f.s).toBeGreaterThanOrEqual(zielS(bahn));
  });

  it('wird geduckt schneller', () => {
    expect(fahre(() => ({ ducken: true })).ziel!).toBeLessThan(fahre(() => ({})).ziel! - 3);
  });

  it('kommt auch ohne Lenken an und bleibt zwischen den Wällen', () => {
    const f = fahre(() => ({ seite: 0 }));
    expect(f.ziel).not.toBeNull();
    expect(Math.abs(f.d)).toBeLessThanOrEqual(BREITE + 2.6);
  });

  it('liegt über dem Berg', () => {
    for (let s = 6; s < bahn.laenge - 6; s += 12) {
      const p = punktBei(bahn, s);
      expect(p.y - relief.y(p.x, p.z), `bei ${s} m`).toBeGreaterThan(0.1);
    }
  });
});

describe('Rennen und Punkte', () => {
  const lauf = (mitGegnern: boolean, ducken = false) => {
    const r = startRennen(bahn, mitGegnern);
    for (let i = 0; i < 400 * 60 && [r.f, ...r.gegner.map((g) => g.f)].some((f) => f.ziel === null); i += 1) rennSchritt(bahn, r, { ...autopilot(bahn, r.f, 0), ducken });
    return r;
  };

  it('bringt alle ins Ziel und verteilt die Plätze', () => {
    const r = lauf(true);
    for (const g of r.gegner) expect(g.f.ziel, g.name).not.toBeNull();
    expect(platz(r)).toBeGreaterThanOrEqual(1);
    expect(platz(r)).toBeLessThanOrEqual(4);
  });

  it('gibt Punkte für Sterne und Tempo', () => {
    const r = lauf(false);
    const p = punkte(r);
    expect(r.geholt.size).toBeGreaterThan(0);
    expect(p.sterne).toBe(r.geholt.size * 100);
    expect(p.tempo).toBeGreaterThan(0);
    expect(p.summe).toBe(p.sterne + p.sprung + p.tempo + p.sauber + p.platz);
  });

  it('ist für gleiche Eingaben gleich', () => {
    expect(lauf(true).f.ziel).toBe(lauf(true).f.ziel);
  });
});

describe('Gondel', () => {
  const t = trasse(relief.y);

  it('führt von der Talstation hinauf, die Kabine bleibt über dem Berg', () => {
    for (let weg = 0; weg <= t.laenge; weg += 5) {
      const o = amSeil(t, weg);
      expect(o.y - KABINE_TIEF - relief.y(o.x, o.z), `bei ${weg} m`).toBeGreaterThan(0);
    }
    expect(amSeil(t, t.laenge).y - amSeil(t, 0).y).toBeGreaterThan(300);
    expect(t.laenge / GONDEL_TEMPO).toBeLessThan(75);
  });
});

describe('Haltung', () => {
  const gerade = bahn.punkte.findIndex((p, i) => i > 40 && p.k > 1 / 60);
  const s = gerade * 3;

  it('neigt sich in der Kurvenwand nach innen und mit der Nase talwärts', () => {
    // Rechtskurve, außen (links) an der Wand: die linke Kufe (+x) liegt höher.
    const h = haltung(bahn, { s, d: -4, quer: 0, v: 20, vy: 0, luft: false });
    expect(h.rolle).toBeGreaterThan(0.15);
    const flach = bahn.punkte.findIndex((p, i) => i > 3 && Math.abs(p.k) < 1 / 500);
    expect(haltung(bahn, { s: flach * 3, d: 0, quer: 0, v: 20, vy: 0, luft: false }).nick).toBeGreaterThan(0.05);
  });

  it('zeigt dorthin, wohin er rutscht', () => {
    const geradeaus = haltung(bahn, { s, d: 0, quer: 0, v: 15, vy: 0, luft: false });
    const rechts = haltung(bahn, { s, d: 0, quer: 6, v: 15, vy: 0, luft: false });
    expect(rechts.yaw).toBeLessThan(geradeaus.yaw - 0.3);
  });
});

describe('Zu Fuß an den Start', () => {
  it('bietet die Fahrt am Starttor und am Ende des Bergwegs an, aber nicht beim Greifen oder beim Bergführer', async () => {
    const { amBahnstart } = await import('../src/schlitten/fahrt');
    const { schlittenBahn } = await import('../src/relief');
    const { WEGE } = await import('../src/gebirge');
    const bahn = schlittenBahn();
    const gipfel = WEGE[2]!.at(-1)!;
    expect(amBahnstart(bahn, gipfel[0], gipfel[1])).toBe(true);
    expect(amBahnstart(bahn, -1540, 1368)).toBe(true);
    for (const [x, z] of [[-1529, 1347], [-1550, 1344], [-1554.5, 1356]] as const) expect(amBahnstart(bahn, x, z)).toBe(false);
  });
});
