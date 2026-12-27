import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshToonMaterial, ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { HIMMEL_SPIEGEL, NACHT_LICHT, eigenerHimmel, figurEffekte, himmelLicht, ruesteFigur, ruesteSaum, uferNetz, wasserStoff } from '../src/stoffe';

vi.mock('../src/boden/kachel', () => ({ bodenKachel: () => null }));

const uebersetzt = (m: MeshLambertMaterial) => {
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
  m.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, null as unknown as WebGLRenderer);
  return shader;
};

describe('welt3d/stoffe', () => {
  it('Himmelshelligkeit: heller Tag voll, Nacht fast dunkel, Abend dazwischen', () => {
    const tag = himmelLicht(new Color('#bfe3f2'));
    const abend = himmelLicht(new Color('#ef9d76'));
    const nacht = himmelLicht(new Color('#2a3563'));
    expect(tag).toBeCloseTo(1, 1);
    expect(nacht).toBeLessThan(0.2);
    expect(abend).toBeGreaterThan(nacht);
    expect(abend).toBeLessThan(tag);
    expect(himmelLicht(new Color(0, 0, 0))).toBe(NACHT_LICHT);
  });

  it('ohne Atmosphäre spiegelt sich ein heiterer Tag', () => {
    expect(HIMMEL_SPIEGEL.uHimmelLicht.value).toBe(1);
    expect(HIMMEL_SPIEGEL.uHimmelGrau.value).toBe(0);
  });

  it('eine Welt ohne Atmosphäre bekommt ihren eigenen Himmel, dunkler Horizont dunkelt das Wasser', () => {
    const tag = eigenerHimmel('#bfe3f2');
    expect(tag.uHimmelHorizont).not.toBe(HIMMEL_SPIEGEL.uHimmelHorizont);
    expect(eigenerHimmel('#1b1d24').uHimmelLicht.value).toBeLessThan(tag.uHimmelLicht.value);
    const shader = uebersetzt(wasserStoff('#4fb3d9', 0.8, { value: 0 }, { himmel: tag }));
    expect(shader.uniforms.uHimmelHorizont).toBe(tag.uHimmelHorizont);
  });

  it('der Wasserstoff ersetzt die Textstellen im three-Shader und deklariert jede Größe', () => {
    const stoffe = [wasserStoff('#4fb3d9', 0.8, { value: 0 }), wasserStoff('#4fb3d9', 0.8, { value: 0 }, { ufer: true })];
    for (const m of stoffe) {
      const { vertexShader, fragmentShader, uniforms } = uebersetzt(m);
      expect(vertexShader).toContain('vOrt = ');
      expect(fragmentShader).toContain('outgoingLight = diffuseColor.rgb;');
      for (const name of Object.keys(uniforms)) expect(fragmentShader).toMatch(new RegExp(`uniform \\w+ ${name};`));
    }
    expect(stoffe[0]!.customProgramCacheKey()).not.toBe(stoffe[1]!.customProgramCacheKey());
  });

  it('das Ufernetz misst den Abstand zum Ufer und lässt Felder an Land weg', () => {
    // Ufer bei x = 0: links Land, rechts Wasser.
    const netz = uferNetz(-6, 0, 10, 4, 2, (x) => (x < 1 ? 1 : -1), 0);
    const pos = netz.getAttribute('position');
    const ufer = netz.getAttribute('ufer');
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      expect(ufer.getX(i)).toBeCloseTo(x < 1 ? 0 : x - 1, 5);
    }
    // 8 × 2 Felder, davon je Reihe drei ganz an Land.
    expect(netz.getIndex()!.count).toBe((8 - 3) * 2 * 6);
  });
});

describe('welt3d/stoffe: Figuren-Effekte', () => {
  it('rüstet jeden Toon-Stoff der Figur aus, mit gemeinsamen Werten und ohne den Umriss', () => {
    const geo = new BoxGeometry();
    const toon = new MeshToonMaterial();
    const umriss = new MeshBasicMaterial();
    const figur = new Group().add(new Mesh(geo, [toon, toon]), new Mesh(geo, umriss));
    const effekte = figurEffekte();
    ruesteFigur(figur, effekte);
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: ShaderLib.toon.vertexShader, fragmentShader: ShaderLib.toon.fragmentShader };
    toon.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, null as unknown as WebGLRenderer);
    expect(shader.uniforms.uStBlitz).toBe(effekte.uStBlitz);
    expect(shader.uniforms.uStFrost).toBe(effekte.uStFrost);
    expect(shader.vertexShader).toContain('vStOrt = (modelMatrix');
    expect(shader.fragmentShader).toContain('stRand');
    expect(toon.customProgramCacheKey().startsWith('st-figur|')).toBe(true);
    expect(umriss.customProgramCacheKey().startsWith('st-')).toBe(false);
  });

  it('legt den Saum nur einmal an, ohne Uniforms, und behält vorhandene Zusätze', () => {
    const stoff = new MeshLambertMaterial();
    let vorher = 0;
    stoff.onBeforeCompile = () => void (vorher += 1);
    ruesteSaum(stoff);
    ruesteSaum(stoff);
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
    stoff.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, null as unknown as WebGLRenderer);
    expect(vorher).toBe(1);
    expect(shader.fragmentShader.split('float stRand').length).toBe(2);
    expect(shader.fragmentShader).not.toContain('uStFrost');
    expect(shader.uniforms).toEqual({});
  });
});
