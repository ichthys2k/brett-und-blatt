import { CUSTOM_BACKZEIT_CHOICES, CUSTOM_FROM_MAX, CUSTOM_STAMPS, CUSTOM_TEXT_MAX, CUSTOM_TITLE_MAX, customTasks, type CustomAuthor, type CustomQuest } from '@brett-und-blatt/quests';
import { KnsBanner, KnsButton, KnsChoiceRow, KnsList, KnsSection, KnsStepperRow, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../../i18n';
import { addTask, canAddTask, coopFor, draftProblem, previewEntry, removeTask, setAuthor, setCoop, setReward, setTask, setTemplate, withReward } from './customDraft';
import { CustomTaskRows } from './CustomTaskRows';
import { QuestRow } from './QuestLists';

const AUTHORS: readonly { value: CustomAuthor; label: string }[] = [
  { value: 'teacher', label: 'Lehrkraft' },
  { value: 'family', label: 'Eltern' },
  { value: 'child', label: 'Kind' },
];

/**
 * Editor für eigene Quests (Q6, #1658) für Lehrkräfte, Eltern und Kinder: eine Vorlage wählen, Soll, Titel und eine feste Belohnung
 * (Stempel oder wenig Backzeit; Kinder nur Stempel). Die Vorschau zeigt die Quest, wie sie im Buch steht. Gespeichert wird nur, was
 * `customProblem` annimmt; ein Titel oder Text mit Adressen, Nummern oder Druck wird abgelehnt.
 */
export function CustomQuestEditor({ initial, onSave, onCancel }: { initial: CustomQuest; onSave: (quest: CustomQuest) => void; onCancel: () => void }) {
  const [quest, setQuest] = useState<CustomQuest>(initial);
  const tasks = customTasks(quest);
  const problem = draftProblem(quest);
  const scope = coopFor(quest.by);
  const rewardKind = quest.reward?.kind ?? 'none';
  const entry = problem === null ? previewEntry(quest) : null;
  return (
    <div className="kns-riddle-editor kns-custom-editor">
      <KnsBanner tone="info" title={t('quests.custom.hint')} />
      <KnsSection title={`✏️ ${t('quests.custom.quest')}`}>
        <KnsChoiceRow label={t('quests.custom.by')} hint={t('quests.custom.byHint')} value={quest.by} choices={AUTHORS} onChange={(by) => setQuest(setAuthor(quest, by))} />
      </KnsSection>
      {tasks.map((task, i) => (
        <KnsSection key={i} title={`🎯 ${tasks.length > 1 ? t('quests.custom.taskN', { n: i + 1 }) : t('quests.custom.template')}`}>
          <CustomTaskRows task={task} onTask={(next) => setQuest(setTask(quest, i, next))} onTemplate={(id) => setQuest(setTemplate(quest, id, i))} />
          {i > 0 && (
            <KnsButton className="kns-riddle-action" variant="quiet" onClick={() => setQuest(removeTask(quest, i))}>
              🗑 {t('quests.custom.removeTask', { n: i + 1 })}
            </KnsButton>
          )}
        </KnsSection>
      ))}
      {canAddTask(quest) && (
        <KnsButton className="kns-riddle-action" onClick={() => setQuest(addTask(quest))}>
          ＋ {t('quests.custom.addTask')}
        </KnsButton>
      )}
      <KnsSection title={`🏷️ ${t('quests.custom.naming')}`}>
        <KnsTextRow label={t('quests.custom.title')} value={quest.title} maxLength={CUSTOM_TITLE_MAX} onChange={(title) => setQuest({ ...quest, title })} />
        <KnsTextRow label={t('quests.custom.text')} hint={t('quests.custom.textHint')} value={quest.text ?? ''} maxLength={CUSTOM_TEXT_MAX} onChange={(text) => setQuest(text ? { ...quest, text } : (({ text: _t, ...rest }) => rest)(quest))} />
        <KnsTextRow label={t('quests.custom.from')} hint={t('quests.custom.fromHint')} value={quest.from ?? ''} maxLength={CUSTOM_FROM_MAX} onChange={(from) => setQuest(from ? { ...quest, from } : (({ from: _f, ...rest }) => rest)(quest))} />
      </KnsSection>
      <KnsSection title={`🎁 ${t('quests.custom.reward')}`} hint={t('quests.custom.rewardHint')}>
        <KnsChoiceRow
          label={t('quests.custom.rewardKind')}
          value={rewardKind}
          choices={[
            { value: 'none', label: t('quests.custom.rewardNone') },
            { value: 'stamp', label: t('quests.custom.rewardStamp') },
            { value: 'backzeit', label: t('quests.custom.rewardBackzeit'), disabled: quest.by === 'child' },
          ]}
          onChange={(kind) => setQuest(setReward(quest, kind))}
        />
        {quest.reward?.kind === 'stamp' && <KnsChoiceRow label={t('quests.custom.stamp')} value={quest.reward.name} choices={CUSTOM_STAMPS.map((name) => ({ value: name, label: `🔖 ${name}` }))} onChange={(name) => setQuest(withReward(quest, { kind: 'stamp', name }))} />}
        {quest.reward?.kind === 'backzeit' && (
          <KnsChoiceRow label={t('quests.custom.minutes')} value={String(quest.reward.minutes)} choices={CUSTOM_BACKZEIT_CHOICES.map((m) => ({ value: String(m), label: `✴ ${m} Min.` }))} onChange={(m) => setQuest(withReward(quest, { kind: 'backzeit', minutes: Number(m) }))} />
        )}
      </KnsSection>
      {scope && (
        <KnsSection title={`🤝 ${t('quests.custom.group')}`}>
          <KnsToggleRow label={t(scope === 'class' ? 'quests.custom.coopClass' : 'quests.custom.coopFamily')} hint={t(tasks.length > 1 ? 'quests.custom.coopOneTask' : scope === 'class' ? 'quests.custom.coopClassHint' : 'quests.custom.coopFamilyHint')} disabled={tasks.length > 1} checked={quest.coop !== undefined} onChange={(on) => setQuest(setCoop(quest, on))} />
        </KnsSection>
      )}
      <KnsSection title={`👀 ${t('quests.custom.preview')}`} hint={t('quests.custom.previewHint')}>
        {entry ? (
          <KnsList>
            <QuestRow entry={entry} onProblem={() => undefined} />
          </KnsList>
        ) : null}
      </KnsSection>
      {problem && <KnsBanner tone="info" title={problem} />}
      <div className="kns-riddle-bar">
        <KnsButton variant="primary" onClick={() => problem === null && onSave(quest)} disabled={problem !== null}>
          {t('quests.custom.save')}
        </KnsButton>
        <KnsButton variant="quiet" onClick={onCancel}>
          {t('quests.custom.cancel')}
        </KnsButton>
      </div>
    </div>
  );
}
