import { CUSTOM_DEEDS, CUSTOM_GAMES_MAX, CUSTOM_TEMPLATES, WORLD_TEMPLATE, customBounds, customDeed, customTemplate, customTemplateLabel, type CustomTask, type CustomTopic } from '@brett-und-blatt/quests';
import { KnsButton, KnsChoiceRow, KnsList, KnsListItem, KnsStepperRow, loadLearnMappings } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { t } from '../../i18n';
import { answerGames, playGames } from './customGames';
import { topicChoices, type TopicChoice } from './customTopics';
import { useLocalSources, useTopicList } from '../learn/useLearnSources';

/*
 * Die Zeilen einer Aufgabe im Quest-Editor (#1658): Vorlage, dazu je nach Vorlage Spiele, Welt mit Tat oder Lernthema, und das Soll.
 */

/** Aufgabe mit oder ohne Thema (`undefined` entfernt es). */
const withTopic = ({ topic: _old, ...task }: CustomTask, topic: CustomTopic | undefined): CustomTask => (topic ? { ...task, topic } : task);

export function CustomTaskRows({ task, onTask, onTemplate }: { task: CustomTask; onTask: (task: CustomTask) => void; onTemplate: (id: string) => void }) {
  const tpl = customTemplate(task.tpl)!;
  const { min, max } = customBounds(task);
  // Die alten Welt-Vorlagen stehen nur noch da, wo eine Quest sie schon benutzt; neue wählen Welt und Tat.
  const templates = [...CUSTOM_TEMPLATES.filter((x) => x.match.kind !== 'worldEvent' || x.id === task.tpl), WORLD_TEMPLATE];
  const deed = customDeed(task.deed);
  const worlds = [...new Map(CUSTOM_DEEDS.map((d) => [d.worldId, d.world]))];
  const games = task.games ?? [];
  const known = tpl.topic || tpl.games === 'one' ? answerGames : playGames;
  const nameOf = (id: string) => known.find((g) => g.id === id)?.name ?? id;
  return (
    <>
      <KnsChoiceRow label={t('quests.custom.template')} value={task.tpl} choices={templates.map((x) => ({ value: x.id, label: customTemplateLabel(x) }))} onChange={onTemplate} hint={tpl.hint} mode="dialog" />
      {deed && (
        <>
          <KnsChoiceRow label={t('quests.custom.world')} value={deed.worldId} choices={worlds.map(([value, label]) => ({ value, label }))} mode="dialog" onChange={(worldId) => {
            const first = CUSTOM_DEEDS.find((d) => d.worldId === worldId)!;
            onTask({ ...task, deed: first.id, n: first.suggest });
          }} />
          <KnsChoiceRow label={t('quests.custom.deed')} value={deed.id} choices={CUSTOM_DEEDS.filter((d) => d.worldId === deed.worldId).map((d) => ({ value: d.id, label: d.label }))} mode="dialog" onChange={(id) => onTask({ ...task, deed: id, n: customDeed(id)!.suggest })} />
        </>
      )}
      {tpl.topic && <TopicRow topic={task.topic} onChange={(topic) => onTask(withTopic(task, topic))} />}
      {tpl.games === 'one' && (
        <KnsChoiceRow
          label={t('quests.custom.inGame')}
          value={games[0] ?? ''}
          choices={[{ value: '', label: t('quests.custom.anyGame') }, ...answerGames.map((g) => ({ value: g.id, label: g.name }))]}
          mode="dialog"
          search={t('quests.custom.searchGame')}
          onChange={(id) => onTask({ ...task, games: id ? [id] : [] })}
        />
      )}
      {tpl.games === 'many' && (
        <>
          {games.length > 0 && (
            <KnsList>
              {games.map((id) => (
                <KnsListItem
                  key={id}
                  title={nameOf(id)}
                  leading="🎲"
                  focusId={`custom-game:${id}`}
                  actions={
                    <KnsButton variant="quiet" aria-label={t('quests.custom.removeGame', { name: nameOf(id) })} onClick={() => onTask({ ...task, games: games.filter((g) => g !== id) })}>
                      🗑
                    </KnsButton>
                  }
                />
              ))}
            </KnsList>
          )}
          {games.length < CUSTOM_GAMES_MAX && (
            <KnsChoiceRow
              label={t(games.length > 0 ? 'quests.custom.moreGames' : 'quests.custom.games')}
              hint={t('quests.custom.gamesHint')}
              value=""
              choices={[{ value: '', label: t(games.length > 0 ? 'quests.custom.addGame' : 'quests.custom.anyGame') }, ...playGames.filter((g) => !games.includes(g.id)).map((g) => ({ value: g.id, label: g.name }))]}
              mode="dialog"
              search={t('quests.custom.searchGame')}
              onChange={(id) => id && onTask({ ...task, games: [...games, id] })}
            />
          )}
        </>
      )}
      <KnsStepperRow label={t('quests.custom.target')} value={task.n} min={min} max={max} step={task.n >= 50 ? 10 : task.n >= 20 ? 5 : 1} onChange={(n) => onTask({ ...task, n })} />
    </>
  );
}

/** Auswahl des Lernthemas bzw. eigenen Lernpakets; lädt die Themenliste erst, wenn es eine Aufgabe mit Fragen gibt. */
function TopicRow({ topic, onChange }: { topic: CustomTopic | undefined; onChange: (topic: CustomTopic | undefined) => void }) {
  const [mappings] = useState(loadLearnMappings);
  const { local } = useLocalSources();
  const { topics, failed } = useTopicList(local, mappings);
  const choices = useMemo<TopicChoice[]>(() => topicChoices(topics ?? [], local ?? [], mappings), [topics, local, mappings]);
  const current = choices.find((c) => c.topic.name === topic?.name && (c.topic.also?.length ?? 0) === (topic?.also?.length ?? 0));
  const value = topic ? (current?.value ?? 'current') : '';
  return (
    <KnsChoiceRow
      label={t('quests.custom.topic')}
      hint={t(!topics ? 'quests.custom.topicLoading' : failed ? 'quests.custom.topicFailed' : 'quests.custom.topicHint')}
      value={value}
      choices={[
        { value: '', label: t('quests.custom.anyTopic') },
        ...(topic && !current ? [{ value: 'current', label: topic.name }] : []),
        ...choices.map((c) => ({ value: c.value, label: c.label })),
      ]}
      mode="dialog"
      search={t('quests.custom.searchTopic')}
      onChange={(next) => next !== 'current' && onChange(choices.find((c) => c.value === next)?.topic)}
    />
  );
}
