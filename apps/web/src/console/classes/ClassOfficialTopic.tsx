import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsSection, topicGroup, topicLabel } from '@brett-und-blatt/ui';
import { useState } from 'react';
import type { TopicSummary } from '../../lib/topicList';
import type { ClassApply } from '../../lib/useClass';

/*
 * Ein Thema aus den offiziellen Paketen in die Klasse legen (nur Leitung), damit eine Aufgabe ohne Herunterladen und Einlesen geht.
 * Der Stoff wird erst beim Öffnen geladen.
 */

export function ConsoleClassOfficialTopic({ code, apply }: { code: string; apply: ClassApply }) {
  const [open, setOpen] = useState(false);
  const [topics, setTopics] = useState<TopicSummary[] | null>(null);
  const [group, setGroup] = useState('');
  const [key, setKey] = useState('');
  const [level, setLevel] = useState<'' | 'g' | 'm' | 'e'>('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const start = async () => {
    setOpen(true);
    setNote(null);
    if (topics) return;
    try {
      const { officialTopics } = await import('../../lib/classOfficial');
      setTopics(await officialTopics());
    } catch {
      setNote('Die offiziellen Pakete ließen sich nicht laden. Bitte schließen und noch einmal versuchen.');
    }
  };
  const groups = [...new Set((topics ?? []).map(topicGroup))];
  const currentGroup = group || groups.find((g) => g.startsWith('Mathe')) || groups[0] || '';
  const inGroup = (topics ?? []).filter((t) => topicGroup(t) === currentGroup);
  const topic = inGroup.find((t) => t.key === key) ?? inGroup[0];
  const add = async () => {
    if (!topic) return;
    setBusy(true);
    setNote(null);
    const { addTopicToClass } = await import('../../lib/classOfficial');
    const result = await addTopicToClass(code, topic, level && topic.levels.includes(level) ? level : null);
    setBusy(false);
    if (!result.ok) return setNote(result.error);
    await apply('view');
    setOpen(false);
  };
  return (
    <KnsSection>
      <KnsActionRow label="Thema aus den offiziellen Paketen" hint="Legt das Thema direkt in die Klasse, danach unten eine Aufgabe stellen." action="➕" onAction={() => void start()} />
      {open && (
        <KnsDialog
          title="Thema in die Klasse legen"
          size="m"
          onClose={() => setOpen(false)}
          actions={
            <KnsButton variant="primary" disabled={busy || !topic} onClick={() => void add()}>
              {busy ? 'Wird geladen …' : 'In die Klasse'}
            </KnsButton>
          }
        >
          <KnsSection>
            {topics === null && <KnsBanner>Die Themen werden geladen …</KnsBanner>}
            {topics && topics.length === 0 && <KnsBanner tone="warning">Die offiziellen Pakete sind gerade nicht erreichbar.</KnsBanner>}
            {topics && topics.length > 0 && (
              <>
                <KnsChoiceRow label="Fach und Klasse" value={currentGroup} choices={groups.map((g) => ({ value: g, label: g }))} onChange={setGroup} search="Fach suchen" mode="dialog" />
                <KnsChoiceRow label="Thema" value={topic?.key ?? ''} choices={inGroup.map((t) => ({ value: t.key, label: topicLabel(t) }))} onChange={setKey} search="Thema suchen" mode="dialog" />
                {topic && topic.levels.length > 1 && <KnsChoiceRow label="Niveau" value={level} choices={[{ value: '', label: 'alle' }, ...topic.levels.map((l) => ({ value: l, label: l === 'g' ? 'grundlegend' : l === 'm' ? 'mittel' : 'erweitert' }))]} onChange={setLevel} />}
              </>
            )}
            {note && <KnsBanner>{note}</KnsBanner>}
          </KnsSection>
        </KnsDialog>
      )}
    </KnsSection>
  );
}
