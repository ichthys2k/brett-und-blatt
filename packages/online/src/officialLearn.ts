import { contentPackCollection, encodeLearnOption, learnTopics, readContentPack, Rng, topicChoiceItems, type CatalogTopic, type LearnItem, type LearnSource, type LearnTopicRef } from '@brett-und-blatt/engine';

/*
 * Mitgelieferter Lernstoff an öffentlichen Tischen (docs/jugendschutz.md): Vom Browser kommt nur der Verweis auf ein Thema
 * (`LearnTopicRef`). Der Server sucht es im Themenverzeichnis der offiziellen Pakete, liest deren Texte selbst und leitet die Einträge
 * mit derselben Logik ab wie die Stoffauswahl der Web-App. Der Browser liefert also nie Text, der andere erreicht. Ohne
 * Anbieterbindung: Woher die Dateien kommen, sagt der Adapter mit `load`.
 */

export interface OfficialLearnDeps {
  /** Liest eine Datei der offiziellen Pakete (`themen.json`, `<pfad>.txt`); wirft, wenn sie nicht zu laden ist. */
  load(file: string): Promise<string>;
  now(): number;
}

/** So lange gilt das gelesene Themenverzeichnis samt den abgeleiteten Themen. */
export const OFFICIAL_LEARN_TTL_MS = 10 * 60 * 1000;
/** Höchstens so viele abgeleitete Themen bleiben im Speicher. */
const CACHE_MAX = 6;
/** Höchstens so viele Pakete je Thema (derzeit sind es höchstens 12). */
const PACKS_MAX = 30;
/** Pfad eines Pakets ohne Endung: nur Ordner und Namen, keine Sprünge nach oben. */
const PACK_PATH = /^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*$/i;

const isTopic = (t: unknown): t is Pick<CatalogTopic, 'key' | 'topic' | 'packs'> => {
  const v = t as Partial<CatalogTopic> | null;
  return !!v && typeof v.key === 'string' && typeof v.topic === 'string' && Array.isArray(v.packs) && v.packs.length <= PACKS_MAX && v.packs.every((p) => typeof p === 'string' && PACK_PATH.test(p));
};

/** Baut die Funktion für `RoomDeps.officialLearn`. Räume dürfen sie sich teilen. */
export function createOfficialLearn(deps: OfficialLearnDeps): (ref: LearnTopicRef, seed: string) => Promise<string | null> {
  let catalog: { at: number; topics: Promise<Map<string, Pick<CatalogTopic, 'key' | 'topic' | 'packs'>>> } | null = null;
  const derived = new Map<string, LearnItem[]>();

  const topics = () => {
    const now = deps.now();
    if (!catalog || now - catalog.at >= OFFICIAL_LEARN_TTL_MS) {
      derived.clear();
      const next = {
        at: now,
        topics: deps.load('themen.json').then((text) => {
          const list: unknown = JSON.parse(text);
          if (!Array.isArray(list)) throw new Error('Themenverzeichnis unlesbar');
          return new Map(list.filter(isTopic).map((t) => [t.key, t]));
        }),
      };
      catalog = next;
      // Fehlschläge nicht merken: Der nächste Versuch lädt neu.
      next.topics.catch(() => {
        if (catalog === next) catalog = null;
      });
    }
    return catalog.topics;
  };

  const itemsOf = async (ref: LearnTopicRef, packs: readonly string[]): Promise<LearnItem[]> => {
    const key = JSON.stringify([ref.topic, ref.kind, ref.display.images ?? false, ref.display.emojis ?? false]);
    const known = derived.get(key);
    if (known) return known;
    const sources = await Promise.all(
      packs.map(async (path): Promise<LearnSource> => ({ key: `bub:${path}`, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(await deps.load(`${path}.txt`), path)) })),
    );
    const topic = learnTopics(sources, {}, null, { counts: false }).find((t) => t.key === ref.topic);
    const items = topic ? topicChoiceItems(topic, ref.kind, Rng.fromSeed('auswahl', 'lern'), ref.display) : [];
    derived.set(key, items);
    if (derived.size > CACHE_MAX) derived.delete(derived.keys().next().value as string);
    return items;
  };

  return async (ref, seed) => {
    const topic = (await topics()).get(ref.topic);
    if (!topic) return null;
    const items = await itemsOf(ref, topic.packs);
    if (items.length === 0) return null;
    return encodeLearnOption({ name: topic.topic, kind: ref.kind, items: Rng.fromSeed(seed, 'mischen').shuffle([...items]) as never });
  };
}
