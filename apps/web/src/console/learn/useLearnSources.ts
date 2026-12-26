import { type LearnMappings } from '@brett-und-blatt/engine';
import { learnTopics, type LearnLevel, type LearnSource, type LearnTopic } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';
import { loadLocalSources, loadOfficialPacks, officialCatalog } from '../../lib/learnSources';
import { loadCollection } from '../../lib/library';
import { officialPaths, topicList, type TopicSummary } from '../../lib/topicList';

/** Eigene Sammlung als Quelle (wie in `LearnPicker`, Schlüssel `own`). */
const ownSource = (): LearnSource => ({ key: 'own', group: 'Eigene Sammlung', col: loadCollection(), own: true });

/** Stoff auf diesem Gerät: eigene Sammlung und importierte Anki-Pakete. */
export function useLocalSources(): { local: LearnSource[] | null; reload: () => void } {
  const [local, setLocal] = useState<LearnSource[] | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void loadLocalSources().then((more) => !cancelled && setLocal([ownSource(), ...more]));
    return () => {
      cancelled = true;
    };
  }, [round]);
  return { local, reload: () => setRound((r) => r + 1) };
}

/**
 * Alle Themen für die Liste, ohne ein Paket zu laden. `topics` ist `null`, solange geladen wird; `failed`, wenn das Verzeichnis der
 * offiziellen Pakete fehlt (dann steht nur der Stoff auf dem Gerät in der Liste). `official: false` lässt die offiziellen weg.
 */
export function useTopicList(local: readonly LearnSource[] | null, mappings: LearnMappings, level: LearnLevel | null = null, official = true) {
  const [catalog, setCatalog] = useState<Awaited<ReturnType<typeof officialCatalog>> | undefined>(undefined);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setCatalog(undefined);
    void officialCatalog().then((list) => !cancelled && setCatalog(list));
    return () => {
      cancelled = true;
    };
  }, [round]);
  const topics = useMemo(
    () => (local && catalog !== undefined ? topicList(official ? (catalog ?? []) : [], local, mappings, level) : null),
    [local, catalog, mappings, level, official],
  );
  return { topics, failed: catalog === null, reload: () => setRound((r) => r + 1) };
}

/**
 * Die Themen samt Einträgen: lädt die offiziellen Pakete genau dieser Themen. `full` ist `null`, solange geladen wird oder nichts
 * gefragt ist (`wanted` null). `counts` rechnet die abgeleiteten Lernarten mit (für „passende Spiele“).
 */
export function useFullTopics(wanted: readonly TopicSummary[] | null, mappings: LearnMappings, level: LearnLevel | null = null, counts = true) {
  const [state, setState] = useState<{ key: string; full: LearnTopic[] | null } | null>(null);
  const [round, setRound] = useState(0);
  const key = wanted?.length ? `${level}/${counts}/${round}/${wanted.map((t) => `${t.key}:${t.notes}`).join(';')}` : '';
  useEffect(() => {
    if (!key || !wanted) return;
    let cancelled = false;
    const local = [...new Set(wanted.flatMap((t) => t.parts.map((p) => p.source).filter((s) => !s.key.startsWith('bub:'))))];
    loadOfficialPacks([...new Set(wanted.flatMap(officialPaths))]).then(
      (packs) => {
        if (cancelled) return;
        const keys = new Set(wanted.map((t) => t.key));
        setState({ key, full: learnTopics([...local, ...packs], mappings, level, { counts }).filter((t) => keys.has(t.key)) });
      },
      () => !cancelled && setState({ key, full: null }),
    );
    return () => {
      cancelled = true;
    };
  }, [key, mappings]);
  const current = key && state?.key === key ? state : null;
  return {
    full: current?.full ?? null,
    loading: key !== '' && !current,
    failed: current !== null && current.full === null,
    retry: () => setRound((r) => r + 1),
  };
}

/** Ein Thema samt Einträgen. */
export function useFullTopic(topic: TopicSummary | null | undefined, mappings: LearnMappings, level: LearnLevel | null = null) {
  const wanted = useMemo(() => (topic ? [topic] : null), [topic]);
  const { full, ...rest } = useFullTopics(wanted, mappings, level);
  return { entry: full?.[0] ?? null, ...rest };
}
