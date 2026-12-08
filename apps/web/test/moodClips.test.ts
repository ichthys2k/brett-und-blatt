import { existsSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOT_NAMES } from '../src/lib/botPortraits';
import { MOODS, seatMood } from '../src/lib/moodClips';

// Gefühls-Clips (#1420): je Clip WebM und MP4, ein bekanntes Gefühl, ein Standbild darunter und kleine Dateien.
const MAX_BYTES = 60 * 1024;
const folders = [
  { name: 'Bots', dir: resolve(__dirname, '../../../packages/ui/src/bots/bewegt'), prefix: 'bot' },
  { name: 'Tavernengäste', dir: resolve(__dirname, '../src/assets/avatare/gefuehle'), prefix: 'avatar' },
] as const;
const pattern = new RegExp(`^(bot|avatar)-([a-z0-9-]+)-(${MOODS.join('|')})\\.(webm|mp4)$`);

for (const { name, dir, prefix } of folders) {
  const files = existsSync(dir) ? readdirSync(dir).filter((file) => file !== '.gitkeep') : [];
  const clips = [...new Set(files.map((file) => file.replace(/\.(webm|mp4)$/, '')))];
  describe(`Gefühls-Clips: ${name} (#1420)`, () => {
    it('nur WebM und MP4 mit bekanntem Gefühl', () => {
      expect(files.filter((file) => !pattern.test(file) || !file.startsWith(`${prefix}-`))).toEqual([]);
    });

    it.each(clips)('%s hat WebM, MP4 und ein Standbild', (clip) => {
      for (const ext of ['webm', 'mp4']) expect(existsSync(resolve(dir, `${clip}.${ext}`)), `${clip}.${ext}`).toBe(true);
      const [, , id] = pattern.exec(`${clip}.webm`)!;
      if (prefix === 'bot') expect(Object.keys(BOT_NAMES)).toContain(id);
      else expect(existsSync(resolve(dir, `../avatar-${id}.webp`)), `avatar-${id}.webp`).toBe(true);
    });

    it.each(files)('%s bleibt unter 60 KB', (file) => {
      expect(statSync(resolve(dir, file)).size).toBeLessThan(MAX_BYTES);
    });
  });
}

describe('Gefühl nach dem Partieende (#1420)', () => {
  it('Sieger freuen sich, die anderen sind enttäuscht', () => {
    const result = { kind: 'win', winners: [1] } as const;
    expect(seatMood({ ...result, winners: [1] }, 1)).toBe('freude');
    expect(seatMood({ ...result, winners: [1] }, 0)).toBe('enttaeuschung');
  });

  it('Unentschieden und laufende Partie ohne Gefühl, gemeinsame Niederlage enttäuscht', () => {
    expect(seatMood({ kind: 'draw' }, 0)).toBeUndefined();
    expect(seatMood(null, 0)).toBeUndefined();
    expect(seatMood({ kind: 'loss' }, 0)).toBe('enttaeuschung');
  });
});
