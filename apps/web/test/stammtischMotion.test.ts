import { existsSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIGURES } from '../../../packages/ui/src/stammtisch/figures';
import { FIGURE_LINES } from '../../../packages/ui/src/stammtisch/lines';
import { FIGURE_TELLS } from '../../../packages/ui/src/stammtisch/tells';
import { MOTIONS, hasLipsync, hasMotion, lipsyncSource, motionFor, pickNextIdle } from '../../../packages/ui/src/stammtisch/motion';
import { lineKey } from '../../../packages/ui/src/stammtisch/voices';

// Bewegte Figuren (#1395): vollständiger Clip-Satz je Figur, kleine Dateien, sinnvolle Zuordnung der Zeilen.
const dir = resolve(__dirname, '../../../packages/ui/src/stammtisch/bewegt');
const files = existsSync(dir) ? readdirSync(dir) : [];
const figures = [...new Set(files.map((f) => f.replace(/^mst-([a-z]+)-.*$/, '$1')))];

const lipDir = resolve(__dirname, '../../../packages/ui/src/stammtisch/lippensync');
const lipFiles = existsSync(lipDir) ? readdirSync(lipDir) : [];

const idleDir = resolve(__dirname, '../../../packages/ui/src/stammtisch/ruhe');
const idleFiles = existsSync(idleDir) ? readdirSync(idleDir) : [];

describe('Bewegte Figuren des Märchenstammtischs (#1395)', () => {
  it('nur bekannte Figuren, Bewegungen und Formate', () => {
    const pattern = new RegExp(`^mst-(${Object.keys(FIGURES).join('|')})-(${MOTIONS.join('|')})\\.(webm|mp4)$`);
    expect(files.filter((f) => !pattern.test(f))).toEqual([]);
  });

  it.each(figures)('%s hat jede Bewegung als WebM und MP4, je Datei unter 100 KB', (figure) => {
    for (const motion of MOTIONS)
      for (const ext of ['webm', 'mp4']) {
        const file = resolve(dir, `mst-${figure}-${motion}.${ext}`);
        expect(existsSync(file), `${motion}.${ext}`).toBe(true);
        expect(statSync(file).size).toBeLessThan(100 * 1024);
      }
    expect(hasMotion(figure)).toBe(true);
  });

  it('ordnet Zeilen und Marotten Rumpelstilzchens passend zu', () => {
    const lines = FIGURE_LINES.rumpelstilzchen!;
    expect(motionFor('rumpelstilzchen', undefined)).toBe('ruhe');
    expect(motionFor('rumpelstilzchen', lines.gewinnt![0])).toBe('freude');
    expect(motionFor('rumpelstilzchen', lines.verliert![0])).toBe('aerger');
    expect(motionFor('rumpelstilzchen', lines.schieben![0])).toBe('sprechen2');
    expect(motionFor('rumpelstilzchen', lines.allIn![0])).toBe('sprechen3');
    expect(motionFor('rumpelstilzchen', FIGURE_TELLS.rumpelstilzchen!.strong[0])).toBe('stark');
    expect(motionFor('rumpelstilzchen', FIGURE_TELLS.rumpelstilzchen!.weak[1])).toBe('schwach');
    expect(motionFor('rumpelstilzchen', 'Wer bist du denn?')).toBe('staunen');
  });

  it('Lippensync-Clips (#1423) haben gültige Namen und bleiben kompakt (unter 250 KB)', () => {
    const pattern = new RegExp(`^(${Object.keys(FIGURES).join('|')})-[0-9a-f]{8}\\.mp4$`);
    expect(lipFiles.filter((f) => !pattern.test(f))).toEqual([]);
    for (const file of lipFiles) {
      expect(statSync(resolve(lipDir, file)).size, file).toBeLessThan(250 * 1024);
    }
    if (lipFiles.some((f) => f.startsWith('eulenspiegel-'))) {
      expect(hasLipsync('eulenspiegel')).toBe(true);
      expect(hasMotion('eulenspiegel')).toBe(true);
      const sample = FIGURE_LINES.eulenspiegel!.gewinnt![0]!;
      if (lipFiles.includes(`eulenspiegel-${lineKey(sample)}.mp4`)) {
        expect(lipsyncSource('eulenspiegel', sample)).toBeTruthy();
      }
    }
  });

  it('Ruhe-Clips haben gültige Namen, bleiben kompakt und wiederholen sich nicht direkt', () => {
    const pattern = new RegExp(`^(${Object.keys(FIGURES).join('|')})-ruhe[1-9]\\d*\\.mp4$`);
    expect(idleFiles.filter((f) => !pattern.test(f))).toEqual([]);
    for (const file of idleFiles) {
      expect(statSync(resolve(idleDir, file)).size, file).toBeLessThan(150 * 1024);
    }
    const fake = [[{ src: 'a', type: 'video/mp4' }], [{ src: 'b', type: 'video/mp4' }], [{ src: 'c', type: 'video/mp4' }]];
    for (let last = 0; last < fake.length; last++) {
      const next = pickNextIdle(fake, last, () => 0.4);
      expect(next).not.toBeNull();
      expect(next!.index).not.toBe(last);
    }
  });
});
