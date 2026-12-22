import { learnTopics, loadLearnMappings } from '@brett-und-blatt/ui';
import type { ClassPack } from '@brett-und-blatt/online';
import { loadPackLight } from './ankiStore';

/*
 * Unter welchen Namen kann mit einem Klassenpaket gelernt werden? Die Stoffauswahl im Spiel nennt die Partie nach dem Thema im Paket
 * („Brüche addieren und subtrahieren“), nicht nach dem Namen, unter dem die Lehrkraft das Paket in die Klasse gelegt hat. Die
 * Aufgabenzählung braucht deshalb beides. Liest nur das Paket auf diesem Gerät.
 */

/** Je Klassenpaket der Paketname und die Themen des übernommenen Pakets (`links`: Klassenpaket → Paket auf diesem Gerät). */
export async function packTaskNames(links: Record<string, string>, packs: readonly ClassPack[]): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const pack of packs) {
    const names = [pack.name];
    const localId = links[pack.id];
    try {
      const local = localId ? await loadPackLight(localId) : null;
      if (local) {
        const source = { key: `apkg:${localId}`, group: pack.name, col: local.collection };
        for (const topic of learnTopics([source], loadLearnMappings(), null, { counts: false })) names.push(topic.topic);
      }
    } catch {
      // Ohne lesbares Paket zählt nur der Paketname.
    }
    out[pack.id] = names;
  }
  return out;
}
