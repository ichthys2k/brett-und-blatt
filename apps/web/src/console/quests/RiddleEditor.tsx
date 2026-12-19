import { askConfirm, KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsInfoRow, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { CHAIN_MAX_PROMPT, CHAIN_MAX_TEXT, CHAIN_MAX_TITLE, LOCK_MAX_LENGTH, LOCK_MIN_LENGTH, type ChainAuthor, type LockChain } from '@brett-und-blatt/quests';
import { useState } from 'react';
import { t } from '../../i18n';
import { addLock, cleanPart, codePreview, draftProblem, removeLock, resizeTasks, setAnswer, setKind, setLock, setTask } from './riddleDraft';

const AUTHORS: readonly { value: ChainAuthor['by']; label: string }[] = [
  { value: 'teacher', label: 'Lehrkraft' },
  { value: 'family', label: 'Zu Hause' },
  { value: 'self', label: 'Von mir' },
];

/**
 * Editor für Rätselketten (#1770) für Lehrkräfte und Eltern: Titel, „von …“, Schlösser mit je 3 bis 6 Aufgaben (eine Stelle des Codes
 * je Aufgabe). Die Lösungen bleiben auf diesem Gerät; im Link stehen nur Prüfsummen. Gespeichert wird nur, was `chainProblem` annimmt.
 */
export function RiddleEditor({ initial, onSave, onCancel, onTry }: { initial: LockChain; onSave: (chain: LockChain) => void; onCancel: () => void; onTry: (chain: LockChain) => void }) {
  const [chain, setChain] = useState<LockChain>(initial);
  const problem = draftProblem(chain);
  const save = () => {
    if (!problem) onSave(chain);
  };
  return (
    <div className="kns-riddle-editor">
      <KnsBanner tone="info" title={t('riddle.editor.hint')} />
      <KnsSection title={`✏️ ${t('riddle.editor.chain')}`}>
        <KnsTextRow label={t('riddle.editor.title')} value={chain.title} maxLength={CHAIN_MAX_TITLE} onChange={(title) => setChain({ ...chain, title })} />
        <KnsTextRow label={t('riddle.editor.text')} value={chain.text ?? ''} maxLength={CHAIN_MAX_TEXT} onChange={(text) => setChain({ ...chain, text })} />
        <KnsChoiceRow label={t('riddle.editor.by')} value={chain.author.by as 'teacher' | 'family' | 'self'} choices={AUTHORS} onChange={(by) => setChain({ ...chain, author: { ...chain.author, by } })} />
        <KnsTextRow label={t('riddle.editor.label')} hint={t('riddle.editor.labelHint')} value={chain.author.label} maxLength={40} onChange={(label) => setChain({ ...chain, author: { ...chain.author, label } })} />
      </KnsSection>
      {chain.locks.map((lock, i) => (
        <KnsSection key={i} title={`${lock.kind === 'zahl' ? '🔢' : '🔤'} ${t('riddle.editor.lockN', { n: i + 1 })}`}>
          <KnsTextRow label={t('riddle.editor.lockName')} value={lock.title} maxLength={CHAIN_MAX_TITLE} onChange={(title) => setChain(setLock(chain, i, { title }))} />
          <KnsChoiceRow
            label={t('riddle.editor.kind')}
            value={lock.kind}
            choices={[
              { value: 'zahl', label: t('riddle.kindZahl') },
              { value: 'wort', label: t('riddle.kindWort') },
            ]}
            onChange={(kind) => setChain(setKind(chain, i, kind))}
          />
          {lock.tasks.map((task, j) => (
            <div key={j} className="kns-riddle-edit-task">
              <KnsTextRow label={t('riddle.editor.task', { n: j + 1 })} value={task.prompt} maxLength={CHAIN_MAX_PROMPT} onChange={(prompt) => setChain(setTask(chain, i, j, { prompt }))} />
              <KnsTextRow label={t('riddle.editor.answer', { n: j + 1 })} hint={j === 0 ? t('riddle.editor.answerHint') : undefined} value={task.answer ?? ''} onChange={(answer) => setChain(setAnswer(chain, i, j, answer))} />
              <KnsTextRow label={t(lock.kind === 'zahl' ? 'riddle.editor.partDigit' : 'riddle.editor.partLetter', { n: j + 1 })} value={task.part ?? ''} maxLength={1} onChange={(part) => setChain(setTask(chain, i, j, { part: cleanPart(lock.kind, part) }))} />
            </div>
          ))}
          <KnsInfoRow label={t('riddle.editor.code')} value={codePreview(lock)} />
          <KnsActionRow label={t('riddle.editor.positions')} action={`${lock.tasks.length < LOCK_MAX_LENGTH ? '＋' : ''} ${t('riddle.editor.moreTask')}`} onAction={() => setChain(resizeTasks(chain, i, 1))} disabled={lock.tasks.length >= LOCK_MAX_LENGTH} />
          <KnsActionRow label={t('riddle.editor.fewerHint', { min: LOCK_MIN_LENGTH })} action={t('riddle.editor.lessTask')} onAction={() => setChain(resizeTasks(chain, i, -1))} disabled={lock.tasks.length <= LOCK_MIN_LENGTH} />
          {chain.locks.length > 1 && (
            <KnsActionRow
              label={t('riddle.editor.removeLock')}
              action={t('riddle.editor.remove')}
              variant="danger"
              onAction={() =>
                void askConfirm({ title: t('riddle.editor.removeAsk', { n: i + 1 }), text: t('riddle.editor.removeText') }).then((ok) => {
                  if (ok) setChain(removeLock(chain, i));
                })
              }
            />
          )}
        </KnsSection>
      ))}
      <KnsSection>
        <KnsActionRow label={t('riddle.editor.addLock')} action={`＋ ${t('riddle.editor.addLockAction')}`} onAction={() => setChain(addLock(chain))} />
      </KnsSection>
      {problem && <KnsBanner tone="info" title={problem} />}
      <div className="kns-riddle-bar">
        <KnsButton variant="primary" onClick={save} disabled={problem !== null}>
          {t('riddle.editor.save')}
        </KnsButton>
        <KnsButton onClick={() => onTry(chain)} disabled={problem !== null}>
          ▶ {t('riddle.editor.try')}
        </KnsButton>
        <KnsButton variant="quiet" onClick={onCancel}>
          {t('riddle.editor.cancel')}
        </KnsButton>
      </div>
    </div>
  );
}
