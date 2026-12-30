/* Schnee ist grau, aber kein Pflaster: Der schlichte Boden muss die Schneedecke kennen, bevor er graue Flächen pflastert. */
import { expect, it } from 'vitest';
import { ShaderLib } from 'three';
import { gelaendeStoff } from '../src/ui/gelaendeStoff';

it('meldet dem schlichten Boden den Schnee vor der Pflaster-Erkennung', () => {
  const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} as Record<string, unknown> };
  gelaendeStoff(true, false).onBeforeCompile(shader as never, null as never);
  const f = shader.fragmentShader;
  const stellen = ['float bodenSchnee = 0.0;', 'bodenSchnee = decke;', 'smoothstep(0.0, 0.4, bodenSchnee)'].map((t) => f.indexOf(t));
  expect(stellen.every((s) => s >= 0)).toBe(true);
  expect([...stellen].sort((a, b) => a - b)).toEqual(stellen);
});

it('malt den hellen Ufersaum nie auf Gegrabenes, sonst wäre der ebene Grund einer Grube weiß', () => {
  const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} as Record<string, unknown> };
  gelaendeStoff(true, false, true).onBeforeCompile(shader as never, null as never);
  expect(shader.fragmentShader).toContain('float ufer = smoothstep(-2.1, -1.8, vFelder.w');
  expect(shader.fragmentShader).toContain('vec3(0.85, 0.93, 0.95), ufer * ');
});
