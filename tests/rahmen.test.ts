import { KNOWN_FRAMES, frameField } from '../packages/online/src';
import { AVATAR_FRAMES, AVATAR_FRAME_IDS, frameScale, isAvatarFrame } from '../packages/ui/src/avatarRenderer';
import { describe, expect, it } from 'vitest';

const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): { readdirSync(path: string): string[] } } }).process.getBuiltinModule('node:fs');

describe('Avatar-Rahmen (#598)', () => {
  it('Server und Oberfläche kennen dieselben vier Rahmen, jeder hat sein Bild', () => {
    expect([...AVATAR_FRAME_IDS].sort()).toEqual([...KNOWN_FRAMES].sort());
    const files = fs.readdirSync('apps/web/src/assets/rahmen');
    for (const id of AVATAR_FRAME_IDS) expect(files).toContain(`${id}.webp`);
  });
  it('der Server nimmt nur bekannte Kennungen an', () => {
    expect(frameField('efeu')).toEqual({ frame: 'efeu' });
    expect(frameField('gold')).toEqual({});
    expect(frameField(3)).toEqual({});
  });
  it('das Rahmenbild ist größer als das Avatar-Loch und isAvatarFrame prüft streng', () => {
    for (const id of AVATAR_FRAME_IDS) {
      expect(frameScale(id)).toBeGreaterThan(1);
      expect(frameScale(id)).toBeCloseTo(1 / AVATAR_FRAMES[id].hole);
    }
    expect(isAvatarFrame('toString')).toBe(false);
    expect(isAvatarFrame('sterne')).toBe(true);
  });
});
