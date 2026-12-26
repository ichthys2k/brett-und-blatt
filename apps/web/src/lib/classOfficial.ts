import { mergeCollections, withoutScheduling, type ApkgData } from '@brett-und-blatt/engine';
import { filterLevel, learnTopics, loadLearnMappings, type LearnLevel, type LearnTopic } from '@brett-und-blatt/ui';
import type { ClassView } from '@brett-und-blatt/online';
import { importApkg } from './ankiPackage';
import { savePack } from './ankiStore';
import { addPackToClass } from './classLearning';
import { loadOfficialPacks, officialCatalog } from './learnSources';
import { officialPaths, topicList, type TopicSummary } from './topicList';

/*
 * Ein offizielles Thema direkt in die Klasse legen, ohne Herunterladen und Einlesen: Die App holt die `.apkg` der Dateien, in denen das
 * Thema steht (mit Bildern), führt sie zusammen, behält nur die Notizen des Themas (auf Wunsch eines Niveaus) und legt das Paket unter
 * dem Themennamen in die Klasse.
 */

/** Themen der offiziellen Pakete aus dem Verzeichnis, nach Fach, Klasse und Kapitel; die Pakete lädt erst das Hinzufügen. */
export async function officialTopics(): Promise<TopicSummary[]> {
  const catalog = await officialCatalog();
  if (!catalog) throw new Error('Themenverzeichnis fehlt');
  return topicList(catalog, [], loadLearnMappings()).filter((t) => !t.calm);
}

/** Die Kennungen (guid) der Notizen des Themas, auf Wunsch nur eines Niveaus. */
export function topicGuids(topic: Pick<LearnTopic, 'parts'>, level: LearnLevel | null): Set<string> {
  const out = new Set<string>();
  for (const { source, items } of topic.parts) {
    const guids = new Map(source.col.notes.map((n) => [n.id, n.guid]));
    for (const item of filterLevel(items, level)) {
      const guid = item.noteId === undefined ? undefined : guids.get(item.noteId);
      if (guid) out.add(guid);
    }
  }
  return out;
}

/** Führt mehrere Pakete zusammen und behält nur die genannten Notizen samt ihren Bildern. */
export function topicPack(datas: readonly ApkgData[], guids: ReadonlySet<string>): ApkgData {
  const [first, ...rest] = datas;
  if (!first) throw new Error('Kein Paket');
  const collection = rest.reduce((col, data) => mergeCollections(data.collection, col), first.collection);
  const media = new Map(datas.flatMap((d) => [...d.media]));
  return withoutScheduling({ ...first, collection: { ...collection, notes: collection.notes.filter((n) => guids.has(n.guid)) }, media, cards: [], revlog: [] });
}

export async function addTopicToClass(code: string, summary: TopicSummary, level: LearnLevel | null): Promise<{ ok: true; view: ClassView } | { ok: false; error: string }> {
  const datas: ApkgData[] = [];
  try {
    const topic = learnTopics(await loadOfficialPacks(officialPaths(summary)), loadLearnMappings(), null, { counts: false }).find((t) => t.key === summary.key);
    if (!topic) throw new Error('fehlt');
    const guids = topicGuids(topic, level);
    if (guids.size === 0) return { ok: false, error: 'Zu diesem Niveau gibt es in dem Thema nichts.' };
    for (const { source } of topic.parts) {
      const response = await fetch(`${import.meta.env.BASE_URL}inhalte/${source.key.replace(/^bub:/, '')}.apkg`);
      if (!response.ok) throw new Error('fehlt');
      datas.push(await importApkg(new Uint8Array(await response.arrayBuffer())));
    }
    const name = level ? `${topic.topic} (${level})` : topic.topic;
    const id = await savePack(name, topicPack(datas, guids));
    return await addPackToClass(code, id, name);
  } catch {
    return { ok: false, error: 'Das Thema ließ sich nicht laden. Bitte noch einmal versuchen.' };
  }
}
