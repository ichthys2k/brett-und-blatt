import { existsSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Bewegte Avatare (#1395): je Schleife WebM und MP4, ein Standbild als Rückfall und kleine Dateien.
const dir = resolve(__dirname, '../src/assets/avatare/bewegt');
const files = existsSync(dir) ? readdirSync(dir) : [];
const ids = [...new Set(files.map((file) => file.replace(/\.(webm|mp4)$/, '')))];
const MAX_BYTES = 60 * 1024;

describe('Bewegte Avatare (#1395)', () => {
  it('nur WebM und MP4 im Ordner', () => {
    expect(files.filter((file) => !/^avatar-[a-z0-9-]+\.(webm|mp4)$/.test(file))).toEqual([]);
  });

  it.each(ids)('%s hat WebM, MP4 und beide Standbilder', (id) => {
    for (const ext of ['webm', 'mp4']) expect(existsSync(resolve(dir, `${id}.${ext}`)), `${id}.${ext}`).toBe(true);
    expect(existsSync(resolve(dir, `../${id}.webp`))).toBe(true);
    expect(existsSync(resolve(dir, `../gross/${id}.webp`))).toBe(true);
  });

  it.each(files)('%s bleibt unter 60 KB', (file) => {
    expect(statSync(resolve(dir, file)).size).toBeLessThan(MAX_BYTES);
  });
});
