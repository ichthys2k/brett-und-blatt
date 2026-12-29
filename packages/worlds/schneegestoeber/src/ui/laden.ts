import type { MapSpec } from '../map';
import { installMutschelbach, MUTSCHELBACH_ID } from '../karten/mutschelbach';
import { hasRelief, installRelief } from '../relief';

/* Lädt das Höhenfeld einer Karte beim ersten Gebrauch; die Datei liegt als eigenes Stück neben dem Programm. */

const FILES: Readonly<Record<string, string>> = {
  'urach-10m': new URL('../../data/urach-10m.bin', import.meta.url).href,
  'achalm-10m': new URL('../../data/achalm-10m.bin', import.meta.url).href,
  'lichtenstein-10m': new URL('../../data/lichtenstein-10m.bin', import.meta.url).href,
};
const running = new Map<string, Promise<void>>();

export const mapReady = (map: MapSpec): boolean => !map.relief || hasRelief(map.relief);

export function loadMap(map: MapSpec): Promise<void> {
  const id = map.relief;
  if (!id || hasRelief(id)) return Promise.resolve();
  if (id === MUTSCHELBACH_ID) return installMutschelbach();
  let job = running.get(id);
  if (!job) {
    job = (async () => {
      const answer = await fetch(FILES[id]!);
      if (!answer.ok) throw new Error(`Kartendatei: ${answer.status}`);
      await installRelief(id, new Uint8Array(await answer.arrayBuffer()));
    })().finally(() => running.delete(id));
    running.set(id, job);
  }
  return job;
}
