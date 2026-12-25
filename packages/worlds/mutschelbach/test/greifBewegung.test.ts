import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { haltung, neuerZustand, schritt, type GreifLage, type Zustand } from '../src/ui/greifAnim';
import { GELENK_NAMEN, greifGeometrie, greifKoerper } from '../src/ui/greifModell';

/** Fliegt `sekunden` lang gleichmäßig mit Steigen (m/s) und Drehrate (rad/s). */
function flieg(z: Zustand, sekunden: number, steigen = 0, dreh = 0, hoehe = 30) {
  let lage: GreifLage = { x: 0, y: 40, z: 0, yaw: 0, neigung: 0, fliegt: true };
  for (let i = 0; i < sekunden * 60; i += 1) {
    lage = { ...lage, x: lage.x + Math.sin(lage.yaw) * 0.5, z: lage.z + Math.cos(lage.yaw) * 0.5, y: lage.y + steigen / 60, yaw: lage.yaw + dreh / 60 };
    schritt(z, lage, 1 / 60, hoehe);
  }
}

describe('Greif: Modell und Bewegung (#2409)', () => {
  it('ist ein Netz mit Gelenken, fein und schlicht im Budget', () => {
    for (const [fein, max] of [[true, 2600], [false, 1600]] as const) {
      const geo = greifGeometrie('#b23a48', fein);
      expect(geo.index!.count / 3).toBeLessThan(max);
      for (const name of ['position', 'normal', 'skinWeight'] as const) expect([...geo.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
      expect(geo.morphAttributes.position).toHaveLength(1);
      const { mesh } = greifKoerper(geo, new MeshStandardMaterial());
      expect(mesh.skeleton.bones).toHaveLength(GELENK_NAMEN.length);
    }
  });

  it('legt am Horst die Flügel an und breitet sie im Flug aus', () => {
    const ruhe = neuerZustand(0);
    schritt(ruhe, { x: 0, y: 0, z: 0, yaw: 0, neigung: 0, fliegt: false }, 1 / 60, 0);
    expect(haltung(ruhe).gefaltet).toBe(1);
    const flug = neuerZustand(0);
    flieg(flug, 3);
    expect(haltung(flug).gefaltet).toBeLessThan(0.01);
  });

  it('neigt sich in die Kurve und schlägt beim Steigen kräftiger als im Sinkflug', () => {
    const links = neuerZustand(0, true);
    flieg(links, 2, 0, 0.6);
    // Drehung nach links (+x): die linke Seite senkt sich.
    expect(links.rolle).toBeLessThan(-0.2);
    const [hoch, runter] = [neuerZustand(0, true), neuerZustand(0, true)];
    flieg(hoch, 3, 8);
    flieg(runter, 3, -8);
    expect(hoch.kraft).toBeGreaterThan(0.9);
    expect(runter.kraft).toBeLessThan(0.1);
  });

  it('fängt kurz vor der Landung ab', () => {
    const z = neuerZustand(0, true);
    flieg(z, 2, -5, 0, 3);
    expect(z.abfangen).toBeGreaterThan(0.9);
  });
});
