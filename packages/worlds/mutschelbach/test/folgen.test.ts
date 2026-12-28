import { describe, expect, it } from 'vitest';
import { neuerDrache, type Umgebung } from '../src/drache/flug';
import { ABSTAND_FLUG, ABSTAND_FUSS, aufholen, fliege, gehe, HAENGT_VERSETZEN, merke, neueSpur, restweg, TEMPO_FOLGEN, type Punkt, type Vorbild } from '../src/folgen';

const FLACH: Umgebung = { unter: () => 0, boden: () => 0, frei: () => true, hang: () => 0, grenze: 5000 };
const DT = 0.05;

describe('Folgen zu Fuß', () => {
  it('läuft die Spur um die Ecke nach und bleibt dahinter stehen', () => {
    const spur = neueSpur();
    let ich: Punkt = [0, 0, 0];
    // Das Vorbild geht 20 m nach Norden und dann 20 m nach Osten.
    const weg = (t: number): Punkt => (t < 4 ? [0, 0, 5 * t] : [Math.min(20, 5 * (t - 4)), 0, 20]);
    let naechstAnEcke = Infinity;
    for (let t = 0; t < 16; t += DT) {
      merke(spur, weg(t));
      const s = gehe(spur, ich, DT);
      const v = s.rennen ? 8 : 4;
      ich = [ich[0] + s.x * v * DT, 0, ich[2] + s.z * v * DT];
      naechstAnEcke = Math.min(naechstAnEcke, Math.hypot(ich[0], ich[2] - 20));
    }
    expect(naechstAnEcke).toBeLessThan(2.5);
    const rest = Math.hypot(ich[0] - 20, ich[2] - 20);
    expect(rest).toBeLessThanOrEqual(ABSTAND_FUSS + 0.5);
    expect(rest).toBeGreaterThan(1);
    expect(gehe(spur, ich, DT).da).toBe(true);
  });

  it('springt, wenn es nicht weitergeht, und wird zuletzt versetzt', () => {
    const spur = neueSpur();
    merke(spur, [0, 0, 20]);
    let gesprungen = false;
    let versetzt: Punkt | null = null;
    for (let t = 0; t < HAENGT_VERSETZEN + 0.5 && !versetzt; t += DT) {
      const s = gehe(spur, [0, 0, 0], DT);
      gesprungen ||= s.springen;
      versetzt = s.versetzen;
    }
    expect(gesprungen).toBe(true);
    expect(versetzt).toEqual([0, 0, 20]);
  });

  it('erkennt eine Schnellreise und verwirft die alte Spur', () => {
    const spur = neueSpur();
    expect(merke(spur, [0, 0, 0])).toBe(false);
    expect(merke(spur, [0, 0, 5])).toBe(false);
    expect(merke(spur, [300, 0, 5])).toBe(true);
    expect(spur.punkte).toEqual([]);
  });
});

describe('Folgen mit dem Drachen', () => {
  const vorbild = (pos: Punkt, luft: boolean): Vorbild => ({ pos, yaw: 0, luft, drache: true });

  it('hebt ab, bleibt mit Abstand hinter dem Vorbild und landet, wenn es landet', () => {
    const spur = neueSpur();
    const d = neuerDrache(0, 0, 0, 0);
    let t = 0;
    let z = 10;
    let schnellstes = 0;
    for (; t < 12; t += DT) {
      z += 30 * DT;
      const pos: Punkt = [0, Math.min(60, t * 20), z];
      merke(spur, pos);
      fliege(spur, d, vorbild(pos, true), FLACH, DT);
      schnellstes = Math.max(schnellstes, d.tempo);
    }
    expect(d.luft).toBe(true);
    expect(schnellstes).toBeLessThanOrEqual(TEMPO_FOLGEN);
    const abstand = restweg(spur, [d.x, d.y, d.z]);
    expect(abstand).toBeGreaterThan(ABSTAND_FLUG - 2);
    expect(abstand).toBeLessThan(45);
    let gelandet = false;
    for (; t < 40; t += DT) {
      const pos: Punkt = [0, 0, z];
      merke(spur, pos);
      gelandet = fliege(spur, d, vorbild(pos, false), FLACH, DT) || gelandet;
    }
    expect(gelandet).toBe(true);
    expect(d.luft).toBe(false);
    expect(d.y).toBe(0);
    expect(Math.abs(d.z - z)).toBeLessThan(ABSTAND_FUSS + 4);
  });

  it('bleibt über dem Gelände', () => {
    const berg: Umgebung = { ...FLACH, unter: (_x, z) => (z > 50 && z < 80 ? 40 : 0), boden: (_x, z) => (z > 50 && z < 80 ? 40 : 0) };
    const spur = neueSpur();
    const d = neuerDrache(0, 5, 0, 0, true);
    merke(spur, [0, 5, 200]);
    for (let t = 0; t < 8; t += DT) {
      fliege(spur, d, vorbild([0, 5, 200], true), berg, DT);
      expect(d.y).toBeGreaterThanOrEqual(berg.boden(d.x, d.z));
    }
  });

  it('holt auf, wenn das Vorbild weit voraus ist', () => {
    const spur = neueSpur();
    const d = neuerDrache(0, 30, 0, 0, true);
    for (let z = 0; z <= 400; z += 10) merke(spur, [0, 30, z]);
    expect(aufholen(spur, d)).toBe(true);
    expect(d.z).toBeGreaterThan(300);
    expect(restweg(spur, [d.x, d.y, d.z])).toBeLessThanOrEqual(60);
    expect(aufholen(spur, d)).toBe(false);
  });
});
