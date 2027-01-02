import type { LearnMappings } from '@brett-und-blatt/engine';
import { CUSTOM_TOPIC_ALSO_MAX, CUSTOM_TOPIC_MAX, cleanFreeText, topicKey, type CustomTopic } from '@brett-und-blatt/quests';
import { learnTopics, topicGroup, topicLabel, type LearnSource } from '@brett-und-blatt/ui';
import { t } from '../../i18n';
import type { TopicSummary } from '../../lib/topicList';

/*
 * Lernthemen und eigene Lernpakete zur Wahl im Quest-Editor (#1658). Gemerkt wird der Name, unter dem die Partie läuft
 * (`topic.topic`, wie in der Stoffauswahl) bzw. der Paketname, unter dem der Karteikasten zählt; verglichen wird sein `topicKey`.
 */

export interface TopicChoice {
  value: string;
  label: string;
  topic: CustomTopic;
}

/** So steht ein Themenname in der Quest: aufgeräumt und gekürzt. */
export const cleanTopicName = (name: string): string => cleanFreeText(name, CUSTOM_TOPIC_MAX).trim();

/** Ein eigenes Paket: sein Name (Karteikasten) und die Themen darin (Spiele). */
export function packTopic(source: LearnSource, mappings: LearnMappings): CustomTopic {
  const name = cleanTopicName(source.group.replace(/^Anki-Paket: /, ''));
  const also = [...new Set(learnTopics([source], mappings, null, { counts: false }).map((x) => cleanTopicName(x.topic)))]
    .filter((x) => topicKey(x) !== null && topicKey(x) !== topicKey(name))
    .slice(0, CUSTOM_TOPIC_ALSO_MAX);
  return { name, own: true, ...(also.length > 0 ? { also } : {}) };
}

/** Erst die eigenen Pakete, dann die Themen wie in der Stoffauswahl. Ernste Themen gehen in kein Spiel und fehlen. */
export function topicChoices(topics: readonly TopicSummary[], local: readonly LearnSource[], mappings: LearnMappings): TopicChoice[] {
  const packs = local
    .filter((source) => source.key.startsWith('apkg:'))
    .map((source) => {
      const topic = packTopic(source, mappings);
      return { value: source.key, label: t('quests.custom.pack', { name: topic.name }), topic };
    })
    .filter((c) => topicKey(c.topic.name) !== null);
  const themes = topics
    .filter((x) => !x.calm && topicKey(cleanTopicName(x.topic)) !== null)
    .map((x) => {
      // Ohne Teil aus einem mitgelieferten Paket ist der Name von diesem Gerät.
      const own = !x.parts.some((p) => p.source.key.startsWith('bub:'));
      const label = `${topicGroup(x)} · ${topicLabel(x)}`;
      return { value: x.key, label: own ? t('quests.custom.ownTopic', { name: label }) : label, topic: { name: cleanTopicName(x.topic), ...(own ? { own: true as const } : {}) } };
    });
  return [...packs, ...themes];
}
