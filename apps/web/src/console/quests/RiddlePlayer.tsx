import { AnswerInput, askConfirm, KnsBanner, KnsButton, KnsCodeLock, KnsField, KnsPadlock, KnsSection, MathText } from '@brett-und-blatt/ui';
import { answerTask, blankCode, chainDone, knownParts, sealChain, tryOpen, wrongCodeHint, type LockChain } from '@brett-und-blatt/quests';
import { useMemo, useState } from 'react';
import { t } from '../../i18n';
import { matchesAnswer, riddleTool } from '../../lib/escapeQuests';
import { richtigTon } from '../../lib/questSound';
import { reportLockOpened, restartRun, saveRun, useRun } from '../../lib/raetsel';
import { paths } from '../../lib/router';
import { BakeryScene } from './BakeryScene';
import { LockProgress } from './LockProgress';

/**
 * Eine Rätselkette spielen (#1770): Aufgaben lösen, jede verrät eine Ziffer bzw. einen Buchstaben, den Code an den Rädchen einstellen,
 * Schloss öffnen. Falsche Eingaben bekommen einen freundlichen Hinweis, nie eine Strafe; es gibt keine Uhr und keine Fehlversuche-Zähler.
 * Eigene und geteilte Ketten werden vor dem Spielen versiegelt, damit sie sich genauso verhalten wie der geteilte Link.
 */
export function RiddlePlayer({ chain, onBack, onEdit, onShare }: { chain: LockChain; onBack: () => void; onEdit?: () => void; onShare?: () => void }) {
  const builtin = chain.author.by === 'game';
  const playable = useMemo(() => (builtin ? chain : sealChain(chain)), [chain, builtin]);
  const run = useRun(chain);
  /** Das Schloss, das eben aufgegangen ist: es bleibt mit Funkeln stehen, bis „Weiter“ gedrückt wird (keine Zeitsteuerung). */
  const [opened, setOpened] = useState<{ index: number; code: string } | null>(null);
  const done = chainDone(playable, run);
  const index = Math.min(run.opened, playable.locks.length - 1);
  return (
    <div className="kns-riddle">
      <KnsSection className="kns-riddle-card" title={`🔑 ${chain.title}`} hint={chain.text}>
        <p className="kns-riddle-by">{chain.author.by === 'game' ? chain.author.label : t('riddle.by', { name: chain.author.label })}</p>
        <p className="kns-riddle-progress">{t('riddle.progress', { n: Math.min(run.opened, playable.locks.length), total: playable.locks.length })}</p>
        <LockProgress total={playable.locks.length} opened={run.opened} label={t('riddle.progress', { n: Math.min(run.opened, playable.locks.length), total: playable.locks.length })} />
      </KnsSection>
      {opened !== null ? (
        <KnsSection className="kns-riddle-card kns-riddle-celebrate" title={t('riddle.lockOpened', { n: opened.index + 1 })}>
          <KnsCodeLock kind={playable.locks[opened.index]!.kind} value={opened.code} onChange={() => undefined} open label={`${playable.locks[opened.index]!.title}: ${t('riddle.lockOpened', { n: opened.index + 1 })}`} turnUpLabel={t('riddle.turnUp')} turnDownLabel={t('riddle.turnDown')} />
          <KnsButton variant="primary" size="l" autoFocus onClick={() => setOpened(null)}>
            {opened.index + 1 < playable.locks.length ? t('riddle.next') : t('riddle.finish')}
          </KnsButton>
        </KnsSection>
      ) : done ? (
        <KnsSection className="kns-riddle-card kns-riddle-finale" title={t('riddle.allOpen')}>
          {builtin ? <BakeryScene /> : <KnsPadlock open className="kns-riddle-finale-lock" />}
          {builtin && (
            <a className="kns-button kns-button-primary" href={`${paths.quests}?seite=done`}>
              {t('riddle.toDone')}
            </a>
          )}
        </KnsSection>
      ) : (
        <LockStage key={`${chain.id}:${index}`} chain={playable} lockIndex={index} builtin={builtin} onOpened={(index, code) => setOpened({ index, code })} />
      )}
      <div className="kns-riddle-bar">
        <KnsButton onClick={onBack}>‹ {t('riddle.back')}</KnsButton>
        {onShare && <KnsButton onClick={onShare}>🔗 {t('riddle.share')}</KnsButton>}
        {onEdit && <KnsButton onClick={onEdit}>✏️ {t('riddle.edit')}</KnsButton>}
        {run.opened > 0 && (
          <KnsButton
            variant="quiet"
            onClick={() =>
              void askConfirm({ title: t('riddle.restartAsk'), text: t('riddle.restartText') }).then((ok) => {
                if (ok) restartRun(chain);
              })
            }
          >
            ↺ {t('riddle.restart')}
          </KnsButton>
        )}
      </div>
    </div>
  );
}

function LockStage({ chain, lockIndex, builtin, onOpened }: { chain: LockChain; lockIndex: number; builtin: boolean; onOpened: (index: number, code: string) => void }) {
  const lock = chain.locks[lockIndex]!;
  const run = useRun(chain);
  const [inputs, setInputs] = useState<string[]>(() => lock.tasks.map(() => ''));
  const [taskNote, setTaskNote] = useState<Record<number, string>>({});
  const [wheels, setWheels] = useState(() => blankCode(lock.kind, lock.tasks.length));
  const [lockNote, setLockNote] = useState<string | null>(null);
  const [wrong, setWrong] = useState(0);
  const parts = knownParts(run, lockIndex, lock.tasks.length);
  const solvedCount = parts.filter((p) => p !== null).length;
  const check = (j: number, input = inputs[j] ?? '') => {
    const result = answerTask(chain, run, lockIndex, j, input, builtin ? matchesAnswer : undefined);
    if (result.part === null) {
      setTaskNote((n) => ({ ...n, [j]: t('riddle.taskNotYet') }));
      return;
    }
    setTaskNote((n) => ({ ...n, [j]: '' }));
    richtigTon();
    if (result.run !== run) saveRun(chain, result.run);
  };
  const open = () => {
    const result = tryOpen(chain, run, wheels);
    if (!result.opened) {
      setLockNote(wrongCodeHint(solvedCount, lock.tasks.length));
      setWrong((n) => n + 1);
      return;
    }
    setLockNote(null);
    richtigTon();
    onOpened(lockIndex, wheels);
    saveRun(chain, result.run);
    reportLockOpened(chain.id, lockIndex + 1);
  };
  return (
    <>
      <KnsSection className="kns-riddle-card" title={`${lock.kind === 'zahl' ? '🔢' : '🔤'} ${t('riddle.lockOf', { n: lockIndex + 1, total: chain.locks.length })}: ${lock.title}`} hint={lock.text}>
        <ol className="kns-riddle-tasks">
          {lock.tasks.map((task, j) => (
            <li key={j} className="kns-riddle-task" data-solved={parts[j] !== null ? 'true' : 'false'}>
              {parts[j] !== null ? (
                <p className="kns-riddle-solved">
                  ✓ <MathText text={task.prompt} /> <strong>{t(lock.kind === 'zahl' ? 'riddle.partDigit' : 'riddle.partLetter', { n: j + 1, part: parts[j]! })}</strong>
                </p>
              ) : riddleTool(chain, lockIndex, j) ? (
                <div className="kns-riddle-tool">
                  <p>
                    <MathText text={task.prompt} />
                  </p>
                  {/* Vier Blätter untereinander: keines holt sich den Fokus, sonst spränge er zum letzten. */}
                  <AnswerInput tool={riddleTool(chain, lockIndex, j)} autoFocus={false} onSubmit={(text) => check(j, text)} />
                  {taskNote[j] && <p role="status">{taskNote[j]}</p>}
                </div>
              ) : (
                <form
                  className="kns-riddle-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    check(j);
                  }}
                >
                  <KnsField label={<MathText text={task.prompt} />} {...(taskNote[j] ? { hint: taskNote[j] } : {})}>
                    <input className="kns-input" value={inputs[j] ?? ''} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setInputs((all) => all.map((v, k) => (k === j ? e.target.value : v)))} />
                  </KnsField>
                  <KnsButton type="submit">{t('riddle.check')}</KnsButton>
                </form>
              )}
            </li>
          ))}
        </ol>
        <p className="kns-riddle-slip" aria-label={t('riddle.slip')}>
          {t('riddle.slip')}:{' '}
          <strong className="kns-riddle-digits">
            {parts.map((p, i) => (
              <span key={`${i}:${p ?? ''}`} className="kns-riddle-digit" data-set={p !== null ? 'true' : 'false'}>
                {p ?? '·'}
              </span>
            ))}
          </strong>
        </p>
      </KnsSection>
      <KnsSection className="kns-riddle-card" title={`🔒 ${t('riddle.lock')}`}>
        <KnsCodeLock kind={lock.kind} wrong={wrong} value={wheels} onChange={(v) => { setWheels(v); setLockNote(null); }} label={`${lock.kind === 'zahl' ? t('riddle.kindZahl') : t('riddle.kindWort')}: ${lock.title}`} turnUpLabel={t('riddle.turnUp')} turnDownLabel={t('riddle.turnDown')} />
        {lockNote && <KnsBanner tone="info" title={lockNote} onClose={() => setLockNote(null)} />}
        <KnsButton variant="primary" size="l" onClick={open}>
          🔑 {t('riddle.open')}
        </KnsButton>
      </KnsSection>
    </>
  );
}
