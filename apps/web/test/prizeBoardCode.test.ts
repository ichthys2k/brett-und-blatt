import { describe, expect, it } from 'vitest';
import { boardToCode, codeToJson } from '../src/lib/prizeBoardCode';

describe('Tafel-Code (#2297)', () => {
  it('hin und zurück, auch mit Umbrüchen beim Einfügen', async () => {
    const json = JSON.stringify({ title: 'Ümlaute 💰', categories: [] });
    const code = await boardToCode(json);
    expect(code.startsWith('1t~')).toBe(true);
    expect(await codeToJson(`  ${code.slice(0, 10)}\n${code.slice(10)} `)).toBe(json);
    expect(await codeToJson(` ${json}`)).toBe(json);
  });

  it('weist Fremdes, Beschädigtes und Riesiges zurück', async () => {
    await expect(codeToJson('hallo')).rejects.toThrow(/weder/);
    await expect(codeToJson('1t~abc')).rejects.toThrow(/beschädigt/);
    await expect(codeToJson(await boardToCode(' '.repeat(2_000_000)))).rejects.toThrow(/zu groß/);
  });
});
