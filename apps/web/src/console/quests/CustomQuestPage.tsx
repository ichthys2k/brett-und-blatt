import { CUSTOM_ENCODED_MAX, customLabel, customProblem, customShareProblem, decodeCustomQuest, encodeCustomQuest, type CustomQuest } from '@brett-und-blatt/quests';
import type { ClassCoopView } from '@brett-und-blatt/online';
import { KnsBanner, KnsButton, KnsDialog, KnsEmpty, KnsList, KnsListItem, KnsSection, KnsTextRow, askConfirm } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { classAct, loadClasses } from '../../lib/classes';
import { customCodeFrom, customDef, deleteCustom, readCustom, saveCustom, useCustomVersion, loadCustom, MAX_CUSTOM, type StoredCustom } from '../../lib/questCustom';
import { rewardsText } from './questBook';
import { useQuests } from '../../lib/questStore';
import { LinkDialog } from '../LinkDialog';
import { CustomQuestEditor } from './CustomQuestEditor';
import { customLink, emptyCustom, previewEntry } from './customDraft';
import { QuestRow } from './QuestLists';

type View = { name: 'list' } | { name: 'edit'; quest: CustomQuest } | { name: 'import'; quest: CustomQuest; known: boolean };

function startView(code: string | undefined): { view: View; bad: boolean } {
  if (!code) return { view: { name: 'list' }, bad: false };
  const read = readCustom(code);
  return read.ok ? { view: { name: 'import', quest: read.quest, known: read.known }, bad: false } : { view: { name: 'list' }, bad: true };
}

/**
 * Seite „Eigene Quests“ des Quest-Buchs (Q6, #1658): Quests aus Vorlagen anlegen, ansehen, an Bekannte weitergeben (Link und QR) und von
 * Bekannten öffnen. Alles liegt nur auf diesem Gerät; gemeinsame Quests der Klasse gibt die Lehrkraft an ihre Klasse. Keine Suche,
 * keine Liste fremder Quests.
 */
export function CustomQuestPage({ quest }: { quest?: string }) {
  useCustomVersion();
  const questState = useQuests();
  const [boot] = useState(() => startView(quest));
  const [view, setView] = useState<View>(boot.view);
  const [problem, setProblem] = useState<string | null>(boot.bad ? t('quests.custom.badLink') : null);
  const [notice, setNotice] = useState<string | null>(null);
  const [linkOf, setLinkOf] = useState<CustomQuest | null>(null);
  const [classOf, setClassOf] = useState<CustomQuest | null>(null);
  const [pasted, setPasted] = useState('');
  const stored = loadCustom();
  const back = () => setView({ name: 'list' });

  if (view.name === 'edit') {
    return (
      <CustomQuestEditor
        initial={view.quest}
        onCancel={back}
        onSave={(next) => {
          if (!saveCustom(next, true)) setProblem(t('quests.custom.full', { max: MAX_CUSTOM }));
          else setProblem(null);
          back();
        }}
      />
    );
  }

  if (view.name === 'import') {
    const entry = previewEntry(view.quest);
    return (
      <>
        <KnsSection title={`📜 ${t('quests.custom.incoming')}`} hint={t('quests.custom.incomingHint')}>
          <KnsList>
            <QuestRow entry={entry} onProblem={() => undefined} />
          </KnsList>
          {view.known && <KnsBanner tone="info" title={t('quests.custom.known')} />}
        </KnsSection>
        <div className="kns-riddle-bar">
          <KnsButton
            variant="primary"
            disabled={view.known}
            onClick={() => {
              if (!saveCustom(view.quest, false)) return setProblem(t('quests.custom.full', { max: MAX_CUSTOM }));
              setProblem(null);
              setNotice(t('quests.custom.imported'));
              back();
              window.history.replaceState(window.history.state, '', '#/questbuch?seite=eigene');
            }}
          >
            {t('quests.custom.take')}
          </KnsButton>
          <KnsButton variant="quiet" onClick={back}>
            {t('quests.custom.discard')}
          </KnsButton>
        </div>
      </>
    );
  }

  const line = (item: StoredCustom) => {
    const q = item.quest;
    const entry = previewEntry(q);
    const def = customDef(q);
    const done = questState.done[def.id] !== undefined;
    const reward = rewardsText(def);
    return (
      <KnsListItem
        key={q.id}
        className="kns-custom-quest"
        title={q.title}
        leading={done ? '✅' : q.coop ? '🤝' : q.by === 'child' ? '📜' : '🔔'}
        meta={
          <span className="kns-quest-meta">
            <span>{customLabel(q)}</span>
            {entry.view.goals.map((goal) => (
              <span key={goal.id}>{goal.text}</span>
            ))}
            {q.coop === 'class' && <span>{t('quests.custom.forClass')}</span>}
            {q.coop === 'family' && <span>{t('quests.coop.family')}</span>}
            {reward && <span>{t('quests.reward', { text: reward.text })}</span>}
          </span>
        }
        focusId={`custom:${q.id}`}
        {...(item.own ? { trailing: `${t('quests.custom.edit')} ›`, onActivate: () => setView({ name: 'edit', quest: q }) } : {})}
        actions={
          <>
            {q.coop === 'class' ? (
              <KnsButton variant="quiet" aria-label={t('quests.custom.toClassLabel', { name: q.title })} onClick={() => setClassOf(q)}>
                🏫
              </KnsButton>
            ) : (
              <KnsButton variant="quiet" aria-label={t('quests.custom.shareLabel', { name: q.title })} onClick={() => (customLink(q) ? setLinkOf(q) : setProblem(customShareProblem(q) ?? t('quests.custom.tooLong')))}>
                🔗
              </KnsButton>
            )}
            {!done && (
              <KnsButton
                variant="quiet"
                aria-label={t('quests.custom.deleteLabel', { name: q.title })}
                onClick={() =>
                  void askConfirm({ title: t('quests.custom.deleteAsk', { name: q.title }), text: t('quests.custom.deleteText') }).then((ok) => {
                    if (ok) deleteCustom(q.id);
                  })
                }
              >
                🗑
              </KnsButton>
            )}
          </>
        }
      />
    );
  };

  const mine = stored.filter((s) => s.own);
  const others = stored.filter((s) => !s.own);
  const link = linkOf ? customLink(linkOf) : null;
  return (
    <>
      {problem && <KnsBanner tone="info" title={problem} onClose={() => setProblem(null)} />}
      {notice && <KnsBanner tone="info" title={notice} onClose={() => setNotice(null)} />}
      <KnsSection title={`✏️ ${t('quests.custom.mine')}`} hint={t('quests.custom.mineHint')}>
        {mine.length === 0 ? <KnsEmpty icon="✏️" title={t('quests.custom.empty')} text={t('quests.custom.emptyText')} /> : <KnsList>{mine.map(line)}</KnsList>}
        <KnsButton className="kns-riddle-action" variant="primary" onClick={() => setView({ name: 'edit', quest: emptyCustom() })}>
          ＋ {t('quests.custom.new')}
        </KnsButton>
      </KnsSection>
      {others.length > 0 && (
        <KnsSection title={`📜 ${t('quests.custom.others')}`}>
          <KnsList>{others.map(line)}</KnsList>
        </KnsSection>
      )}
      <KnsSection title={`🔗 ${t('quests.custom.open')}`} hint={t('quests.custom.openHint')}>
        <KnsTextRow label={t('quests.custom.linkField')} value={pasted} onChange={setPasted} />
        <KnsButton
          className="kns-riddle-action"
          disabled={!pasted.trim()}
          onClick={() => {
            const code = customCodeFrom(pasted);
            const read = code ? readCustom(code) : null;
            if (!read || !read.ok) return setProblem(read && !read.ok && read.reason === 'class' ? t('quests.custom.classLink') : t('quests.custom.badLink'));
            setProblem(null);
            setPasted('');
            setView({ name: 'import', quest: read.quest, known: read.known });
          }}
        >
          {t('quests.custom.openAction')}
        </KnsButton>
      </KnsSection>
      <ClassCoopSection onNotice={setNotice} />
      {linkOf && link && (
        <LinkDialog title={t('quests.custom.share')} link={link} onClose={() => setLinkOf(null)}>
          <p className="kns-riddle-note">{t('quests.custom.shareNote')}</p>
          {(encodeCustomQuest(linkOf)?.length ?? 0) > CUSTOM_ENCODED_MAX - 100 && <p className="kns-riddle-note">{t('quests.custom.shareLong')}</p>}
        </LinkDialog>
      )}
      {classOf && <ClassPicker quest={classOf} onClose={() => setClassOf(null)} onNotice={setNotice} onProblem={setProblem} />}
    </>
  );
}

/** Die Quest an eine Klasse geben, in der man Leitung ist (gemeinsames Ziel der Klasse). */
function ClassPicker({ quest, onClose, onNotice, onProblem }: { quest: CustomQuest; onClose: () => void; onNotice: (text: string | null) => void; onProblem: (text: string | null) => void }) {
  const classes = loadClasses();
  const spec = encodeCustomQuest(quest, true);
  const give = async (code: string, name: string) => {
    if (!spec) return onProblem(customProblem(quest) ?? t('quests.custom.tooLong'));
    const reply = await classAct(code, 'coop', { id: quest.id, spec, target: quest.n });
    onClose();
    if (reply.ok) {
      onProblem(null);
      onNotice(t('quests.custom.toClassDone', { name }));
    } else onProblem(reply.error || t('quests.custom.toClassFailed'));
  };
  return (
    <KnsDialog title={t('quests.custom.toClass')} size="m" onClose={onClose}>
      <p className="kns-riddle-note">{t('quests.custom.toClassNote')}</p>
      {classes.length === 0 ? (
        <KnsEmpty icon="🏫" title={t('quests.custom.noClass')} text={t('quests.custom.noClassText')} />
      ) : (
        <KnsList>
          {classes.map((c) => (
            <KnsListItem key={c.code} title={c.name} leading="🏫" trailing={`${t('quests.custom.give')} ›`} focusId={`custom-class:${c.code}`} onActivate={() => void give(c.code, c.name)} />
          ))}
        </KnsList>
      )}
    </KnsDialog>
  );
}

interface LedCoop {
  code: string;
  name: string;
  coop: ClassCoopView;
}

/** Gemeinsame Quests der Klassen, die dieses Gerät leitet: nur die Summe, nie die Beiträge der Kinder. */
function ClassCoopSection({ onNotice }: { onNotice: (text: string | null) => void }) {
  const [rows, setRows] = useState<LedCoop[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const found: LedCoop[] = [];
      for (const c of loadClasses()) {
        const reply = await classAct(c.code, 'view');
        if (reply.ok && reply.view.lead) for (const coop of reply.view.coop ?? []) found.push({ code: c.code, name: reply.view.name || c.name, coop });
      }
      if (alive) setRows(found);
    })();
    return () => {
      alive = false;
    };
  }, [tick]);
  if (rows.length === 0) return null;
  return (
    <KnsSection title={`🏫 ${t('quests.custom.classCoop')}`} hint={t('quests.custom.classCoopHint')}>
      <KnsList>
        {rows.map(({ code, name, coop }) => {
          const quest = decodeCustomQuest(coop.spec);
          const title = quest?.title ?? coop.id;
          return (
            <KnsListItem
              key={`${code}:${coop.id}`}
              title={title}
              leading={coop.reachedAt ? '✅' : '🤝'}
              meta={
                <span className="kns-quest-meta">
                  <span>{name}</span>
                  <span>{t('quests.custom.classSum', { n: coop.sum, target: coop.target })}</span>
                </span>
              }
              focusId={`custom-coop:${code}:${coop.id}`}
              actions={
                <KnsButton
                  variant="quiet"
                  aria-label={t('quests.custom.removeCoopLabel', { name: title })}
                  onClick={() =>
                    void askConfirm({ title: t('quests.custom.removeCoopAsk', { name: title }), text: t('quests.custom.removeCoopText') }).then(async (ok) => {
                      if (!ok) return;
                      const reply = await classAct(code, 'coopRemove', { id: coop.id });
                      onNotice(reply.ok ? t('quests.custom.removedCoop') : reply.error || t('quests.custom.toClassFailed'));
                      setTick((n) => n + 1);
                    })
                  }
                >
                  🗑
                </KnsButton>
              }
            />
          );
        })}
      </KnsList>
    </KnsSection>
  );
}
