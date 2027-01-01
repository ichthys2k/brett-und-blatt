import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { matteStoffe } from '../src/grafik/matt';

describe('Matte Stoffe', () => {
  it('ersetzt die Lichtfunktionen nur einmal und passt zu three', () => {
    // Bricht ein neues three die Namen, fällt es hier auf und nicht erst auf dem Tablet.
    for (const name of ['RE_Direct', 'RE_IndirectDiffuse', 'RE_IndirectSpecular']) expect(ShaderChunk.lights_physical_pars_fragment).toMatch(new RegExp(`#define ${name}\\s`));
    expect(ShaderChunk.lights_physical_pars_fragment).toContain('diffuseColor');
    matteStoffe();
    matteStoffe();
    expect(ShaderChunk.lights_physical_pars_fragment.split('void RE_Direct_Matt')).toHaveLength(2);
  });
});
