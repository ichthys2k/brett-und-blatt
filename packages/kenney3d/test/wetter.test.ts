/* Wetter auf Gebäuden: Die Ersetzungen müssen die Bausteine der echten three-Shader treffen, ohne Atmosphäre bleibt alles 0. */
import { describe, expect, it } from 'vitest';
import { MeshStandardMaterial, ShaderLib } from 'three';
import { BODEN_WETTER, mitWetter } from '../src/wetter';

describe('Wetter auf dem Boden', () => {
  it('hängt Nässe und Schnee in den Standard-Shader ein', () => {
    const material = mitWetter(new MeshStandardMaterial());
    const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} as Record<string, unknown> };
    material.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain('vWetterOrt =');
    expect(shader.fragmentShader).toContain('uSchneeDecke > 0.0');
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance += uHimmelFarbe');
    expect(shader.uniforms.uWetterAn).toBe(BODEN_WETTER.uWetterAn);
    expect(material.customProgramCacheKey()).toContain('|wetter');
  });

  it('ist ohne Atmosphäre aus', () => {
    expect([BODEN_WETTER.uNass.value, BODEN_WETTER.uSchneeDecke.value, BODEN_WETTER.uWetterAn.value]).toEqual([0, 0, 0]);
  });
});
