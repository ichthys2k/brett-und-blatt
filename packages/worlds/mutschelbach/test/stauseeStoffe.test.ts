import { HIMMEL_SPIEGEL } from '@brett-und-blatt/welt3d/stoffe';
import { MeshLambertMaterial, ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { seeWasserStoff } from '../src/ui/stauseeStoffe';

vi.mock('@brett-und-blatt/welt3d/boden', () => ({ bodenKachel: () => null }));

const uebersetzt = (m: MeshLambertMaterial) => {
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
  m.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, null as unknown as WebGLRenderer);
  return shader;
};

describe('Wasser am Stausee', () => {
  const stoff = (fein: boolean) => seeWasserStoff({ value: 0 }, { value: 1 }, fein);

  it('fein und schlicht sind getrennte Programme', () => {
    expect(stoff(true).customProgramCacheKey()).not.toBe(stoff(false).customProgramCacheKey());
  });

  it('fein spiegelt den Himmel und setzt Wellen und Schaum ein', () => {
    const shader = uebersetzt(stoff(true));
    for (const teil of ['vec3 stHimmel', 'vec4 stWellen', 'float stSchaum', 'reflect(-blick, n)']) expect(shader.fragmentShader).toContain(teil);
    expect(shader.uniforms.uHimmelHorizont).toBe(HIMMEL_SPIEGEL.uHimmelHorizont);
  });

  it('schlicht (Sparsam, Brille) bleibt beim bisherigen Wasser', () => {
    const shader = uebersetzt(stoff(false));
    expect(shader.fragmentShader).not.toContain('stHimmel');
    expect(shader.fragmentShader).toContain('outgoingLight = diffuseColor.rgb * uHelle;');
    expect(shader.uniforms.uHimmelHorizont).toBeUndefined();
  });
});
