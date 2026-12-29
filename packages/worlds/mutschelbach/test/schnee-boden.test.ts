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
