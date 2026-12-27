import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, ShaderMaterial } from 'three';
import { leuchtenGewuenscht } from '../src/leuchten/Leuchten';
import { anzuenden } from '../src/leuchten/LeuchtenBild';

describe('welt3d/leuchten', () => {
  it('ist an, bis die Adresse es abschaltet', () => {
    expect(leuchtenGewuenscht('#/welt/mutschelbach')).toBe(true);
    expect(leuchtenGewuenscht('#/welt/mutschelbach?bloom=1')).toBe(true);
    expect(leuchtenGewuenscht('#/welt/mutschelbach?bloom=0')).toBe(false);
    expect(leuchtenGewuenscht('?bloom=0#/welt/mutschelbach')).toBe(false);
    expect(leuchtenGewuenscht('#/welt/mutschelbach?grafik=voll&bloom=0')).toBe(false);
  });
});

describe('welt3d/leuchten: Stoffe', () => {
  it('hebt Leuchtendes an, rechnet eigene Shader zurück und stellt alles wieder her', () => {
    const geo = new BoxGeometry();
    const glut = new MeshBasicMaterial({ color: '#404040', userData: { glut: 2 } });
    const roh = 'void main() { gl_FragColor = vec4(1.0); }';
    const shader = new ShaderMaterial({ fragmentShader: roh });
    const vorher = glut.color.r;
    const zurueck = new Map();
    const szene = new Group().add(new Mesh(geo, glut), new Mesh(geo, shader));
    anzuenden(szene, zurueck);
    anzuenden(szene, zurueck);
    expect(glut.color.r).toBeCloseTo(vorher * 2);
    expect(shader.fragmentShader).toContain('void stBild()');
    for (const zurueckstellen of zurueck.values()) zurueckstellen();
    expect(glut.color.r).toBeCloseTo(vorher);
    expect(shader.fragmentShader).toBe(roh);
  });
});
