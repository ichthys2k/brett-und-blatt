import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial } from 'three';
import { leuchtenGewuenscht } from '../src/leuchten/Leuchten';
import { LuminosityHighPassShader } from 'three/examples/jsm/shaders/LuminosityHighPassShader.js';
import { anzuenden, zaehmeSchein } from '../src/leuchten/LeuchtenBild';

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

  it('verstärkt bei selbst leuchtenden Stoffen das eigene Licht statt der Grundfarbe', () => {
    const lampe = new MeshStandardMaterial({ color: '#fff1a8', emissive: '#ffc93c', emissiveIntensity: 1.2, userData: { glut: 2 } });
    const farbe = lampe.color.clone();
    const zurueck = new Map();
    anzuenden(new Mesh(new BoxGeometry(), lampe), zurueck);
    expect(lampe.emissiveIntensity).toBeCloseTo(2.4);
    expect(lampe.color.equals(farbe)).toBe(true);
    for (const zurueckstellen of zurueck.values()) zurueckstellen();
    expect(lampe.emissiveIntensity).toBeCloseTo(1.2);
  });
});

describe('Schein ohne Rechenfehler', () => {
  it('ersetzt in three’s Filter das Auslesen und die Auswahl', () => {
    const neu = zaehmeSchein(LuminosityHighPassShader.fragmentShader);
    expect(neu).toContain('isnan( texel.rgb )');
    expect(neu).toContain('clamp( texel.rgb, 0.0, 8.0 )');
    expect(neu).not.toContain('65504');
    expect(neu).toContain('max( texel.r, max( texel.g, texel.b ) )');
    expect(neu).not.toContain('luminance( texel.xyz )');
  });
});
