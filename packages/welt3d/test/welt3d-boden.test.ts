import { MeshLambertMaterial, ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { landStoff, mitBodenKachel, wasserStoff } from '../src/boden';

vi.mock('../src/boden/kachel', () => ({ KACHEL_M: 5, bodenKachel: () => null, fingerGeraet: () => false, useSchlichterBoden: () => false }));

const uebersetzt = (m: MeshLambertMaterial) => {
  const shader = { uniforms: {}, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
  m.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, null as unknown as WebGLRenderer);
  return shader;
};

/** Die Stoffe ersetzen Textstellen in three-Shadern: Ändert three sie, blieben die Ersetzungen sonst stumm wirkungslos. */
describe('welt3d/boden', () => {
  const land = { basis: 0, wiese: '#8cc765', hoch: '#5f9f52', hochAb: 9 };
  let alle: MeshLambertMaterial[];
  beforeAll(() => {
    alle = [mitBodenKachel(new MeshLambertMaterial()), landStoff({ ...land, ufer: { grund: '#5d9fae', sand: '#ecdcae', bis: 1 }, berg: { fels: '#9aa0a6', schnee: '#fff', felsAb: 16, schneeAb: 23 } }), landStoff(land), wasserStoff('#4fb3d9', 0.8, { value: 0 })];
  });

  it('setzt Lage und Kachel in jeden Shader ein und deklariert jede gesetzte Größe', () => {
    for (const m of alle) {
      const { vertexShader, fragmentShader, uniforms } = uebersetzt(m);
      expect(vertexShader).toMatch(/v(Boden)?Ort = /);
      expect(fragmentShader).toContain('uniform sampler2D uKachel;');
      for (const name of Object.keys(uniforms)) expect(fragmentShader).toMatch(new RegExp(`uniform \\w+ ${name};`));
    }
  });

  it('hält verschiedene Fassungen im Zwischenspeicher der Programme auseinander', () => {
    expect(new Set(alle.map((m) => m.customProgramCacheKey())).size).toBe(alle.length);
  });
});
