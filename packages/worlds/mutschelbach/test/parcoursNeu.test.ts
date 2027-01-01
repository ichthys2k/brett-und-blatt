/*
 * Der Glockenlauf an seinem neuen Platz (`stadt=neu`): dieselben Prüfungen wie `parcours.test.ts`, mit dem Schalter in der
 * Adresse, samt Gelände und Stadt an der neuen Stelle.
 */
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=neu' } });
});

await import('./parcours.test');
const { BOXEN, RASTPLAETZE } = await import('../src/parcours');
const { LAUF_PLATZ, mitNeuerStadt } = await import('../src/stadtNeu/viertel');
const { holeSpielWelt } = await import('../src/welt');
const { auftragsBau } = await import('../src/auftraege');
const { auftragMitId } = await import('../src/auftragsDaten');

describe('Glockenlauf vor der Mauer', () => {
  const welt = mitNeuerStadt(holeSpielWelt(), true);

  it('steht ganz auf dem eingeebneten Platz außerhalb der Mauer', () => {
    for (const b of BOXEN) {
      expect(b.x0, b.id).toBeGreaterThan(LAUF_PLATZ.x0);
      expect(b.x1, b.id).toBeLessThan(LAUF_PLATZ.x1);
      expect(b.z0, b.id).toBeGreaterThan(LAUF_PLATZ.z0);
      expect(b.z1, b.id).toBeLessThan(LAUF_PLATZ.z1);
    }
    for (let x = LAUF_PLATZ.x0; x <= LAUF_PLATZ.x1; x += 2) for (let z = LAUF_PLATZ.z0; z <= LAUF_PLATZ.z1; z += 2) expect(Math.abs(welt.relief.y(x, z))).toBeLessThan(0.001);
  });

  it('der Start ist vom Gartentor aus zu Fuß zu erreichen', () => {
    const [sx, , sz] = RASTPLAETZE[0]!.pos;
    let p: [number, number] = [54, 0];
    // Östlich am Riegel hinter dem Portalplatz (x = 62) vorbei.
    for (const [zx, zz] of [[68, 0], [68, 57], [sx, sz]] as const) {
      for (let i = 0; i < 4000 && Math.hypot(zx - p[0], zz - p[1]) > 0.3; i += 1) {
        const d = Math.hypot(zx - p[0], zz - p[1]);
        p = welt.gehe(p[0], p[1], ((zx - p[0]) / d) * 0.1, ((zz - p[1]) / d) * 0.1, 0.4);
      }
      expect(Math.hypot(zx - p[0], zz - p[1])).toBeLessThan(0.5);
    }
  });

  it('der Auftrag am Glockenlauf zieht mit', () => {
    const bau = auftragsBau(welt, auftragMitId('botschaft')!)!;
    expect(bau).not.toBeNull();
    for (const s of Object.values(bau.stationen)) expect(s.x).toBeGreaterThan(LAUF_PLATZ.x0);
  });
});
