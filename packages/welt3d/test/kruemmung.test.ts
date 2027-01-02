import { Frustum, Matrix4, Mesh, PerspectiveCamera, Scene, ShaderChunk, ShaderLib, SphereGeometry } from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { describe, expect, it } from 'vitest';
import { absenkung, folgeAuge, hinterHorizont, installiereKruemmung, kVon, setzeKruemmung, stufeAusAdresse, wirksameStufe } from '../src/kruemmung';

describe('Weltkrümmung', () => {
  it('greift nur mit Testlink', () => {
    expect(stufeAusAdresse('https://x/#/welt/mutschelbach')).toBeNull();
    expect(stufeAusAdresse('https://x/#/welt/mutschelbach?kruemmung')).toBe('mittel');
    expect(stufeAusAdresse('https://x/#/welt/mutschelbach?allein=1&kruemmung=stark')).toBe('stark');
    expect(stufeAusAdresse('https://x/#/welt/mutschelbach?kruemmung=4')).toBe('kugel');
  });

  it('ist ohne Testlink nur auf starken Geräten an', () => {
    expect(wirksameStufe('mittel', false, 2, false)).toBe('mittel');
    expect(wirksameStufe('mittel', false, 1, false)).toBe('aus');
    expect(wirksameStufe('stark', true, 1, false)).toBe('stark');
    expect(wirksameStufe('stark', true, 0, false)).toBe('stark');
    expect(wirksameStufe('mittel', false, 4, true)).toBe('aus');
  });

  it('versteckt Flaches hinter dem Horizont, Hohes und den Blick von oben nicht', () => {
    const k = kVon('stark');
    expect(hinterHorizont(k, 8, 400, 10, 3)).toBe(true);
    expect(hinterHorizont(k, 8, 400, 10, 80)).toBe(false);
    expect(hinterHorizont(k, 120, 400, 10, 3)).toBe(false);
    expect(hinterHorizont(0, 8, 4000, 1, 0)).toBe(false);
  });

  it('ändert Stoffe und Aussortieren erst nach dem Einbau und nur mit Stärke', () => {
    expect(ShaderChunk.project_vertex).not.toContain('wkBiege');
    installiereKruemmung();
    expect(ShaderChunk.project_vertex).toContain('wkBiege');
    for (const name of ['basic', 'lambert', 'standard', 'physical', 'points', 'depth', 'sprite'] as const) {
      expect(ShaderLib[name].vertexShader, name).toContain('uniform float wkK[1];');
    }

    // Dicke Linien (Tuschekontur) übernehmen Shader und Stärke beim Anlegen.
    const linie = new LineMaterial();
    expect(linie.vertexShader).toContain('end = wkBiege(end)');
    expect(linie.uniforms.wkK).toBeDefined();

    const kamera = new PerspectiveCamera(60, 1.6, 0.2, 4000);
    kamera.position.set(0, 6, 0);
    kamera.lookAt(0, 6, -10);
    kamera.updateMatrixWorld();
    const sicht = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
    const fern = new Mesh(new SphereGeometry(2));
    fern.position.set(0, 2, -600);
    fern.updateMatrixWorld();
    expect(sicht.intersectsObject(fern)).toBe(true);
    const szene = new Scene();
    const raeumen = folgeAuge(szene);
    szene.onBeforeRender(null as never, szene, kamera, null as never, null as never, null as never);
    setzeKruemmung(kVon('stark'));
    expect(absenkung(0, -100, { x: 0, z: 0 })).toBeCloseTo(5);
    expect(sicht.intersectsObject(fern)).toBe(false);
    setzeKruemmung(0);
    expect(sicht.intersectsObject(fern)).toBe(true);
    raeumen();
  });
});
