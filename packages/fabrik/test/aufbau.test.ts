import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import kenney from '../../kenney3d/src/kits.json' with { type: 'json' };
import aufbau from '../assets/aufbau.json' with { type: 'json' };

const root = new URL('../../../', import.meta.url);
const kits = kenney.kits as Record<string, { models: Record<string, unknown> }>;

describe('Modelle, Böden und Klänge fürs Aufbauspiel', () => {
  it('jedes Kenney-Modell steht im Manifest, jede eigene Datei liegt im Repo', () => {
    for (const eintrag of aufbau.modelle) {
      for (const modell of eintrag.modelle) {
        if ('datei' in modell) expect(existsSync(new URL(String(modell.datei), root)), modell.datei).toBe(true);
        else expect(kits[modell.kit]?.models[modell.modell], `${modell.kit}/${modell.modell}`).toBeDefined();
      }
    }
    for (const boden of aufbau.boeden) expect(existsSync(new URL(boden.datei, root)), boden.datei).toBe(true);
  });

  it('„imKatalog“ stimmt, und vorhandene Einträge nennen dieselbe Datei', () => {
    const katalog = JSON.parse(readFileSync(new URL('packages/ui/src/audio/catalog.json', root), 'utf8')) as Record<string, { file: string }>;
    for (const klang of aufbau.klaenge) {
      const eintrag = katalog[klang.name];
      if (eintrag) expect(eintrag.file, klang.name).toBe(klang.katalog.file);
      else expect(klang.imKatalog, klang.name).toBe(false);
    }
  });
});
