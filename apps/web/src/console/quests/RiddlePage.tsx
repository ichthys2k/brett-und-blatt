import { chainDone, encodeChain, chainFitsQr, type LockChain } from '@brett-und-blatt/quests';
import { KnsBanner, KnsButton, KnsEmpty, KnsList, KnsListItem, KnsSection, KnsTextRow, askConfirm } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../../i18n';
import { builtinChain, BUILTIN_CHAIN_IDS } from '../../lib/escapeQuests';
import { deleteChain, importChain, loadChains, runOf, saveChain, useChains } from '../../lib/raetsel';
import { paths } from '../../lib/router';
import { LinkDialog } from '../LinkDialog';
import { emptyChain } from './riddleDraft';
import { RiddleEditor } from './RiddleEditor';
import { RiddlePlayer } from './RiddlePlayer';

type View = { name: 'list' } | { name: 'play'; chain: LockChain } | { name: 'edit'; chain: LockChain };

/** Der Link zu einer geteilten Kette (alles im Teil hinter dem #); `null`, wenn sie nicht teilbar ist. */
export function chainLink(chain: LockChain): string | null {
  const code = encodeChain(chain);
  return code ? `${window.location.origin}${window.location.pathname}${paths.riddle(code)}` : null;
}

function startView(chain: string | undefined): { view: View; bad: boolean } {
  if (!chain) return { view: { name: 'list' }, bad: false };
  // `chain` ist die Kennung einer eingebauten oder gespeicherten Kette, sonst der Text einer geteilten.
  const own = BUILTIN_CHAIN_IDS.includes(chain) ? builtinChain(chain) : (loadChains().find((c) => c.id === chain) ?? importChain(chain));
  return own ? { view: { name: 'play', chain: own }, bad: false } : { view: { name: 'list' }, bad: true };
}

/** Seite „Rätsel“ des Quest-Buchs (#1770): eingebaute Escape-Quest, eigene und geöffnete Ketten, Editor, Teilen per Link und QR. */
export function RiddlePage({ chain }: { chain?: string }) {
  const chains = useChains();
  const [boot] = useState(() => startView(chain));
  const [problem, setProblem] = useState<string | null>(boot.bad ? t('riddle.badLink') : null);
  const [view, setView] = useState<View>(boot.view);
  const [linkOf, setLinkOf] = useState<LockChain | null>(null);
  const [pasted, setPasted] = useState('');
  const back = () => setView({ name: 'list' });
  const builtin = BUILTIN_CHAIN_IDS.map(builtinChain).filter((c): c is LockChain => c !== null);

  if (view.name === 'edit') {
    return (
      <RiddleEditor
        initial={view.chain}
        onCancel={back}
        onSave={(next) => {
          saveChain(next);
          back();
        }}
        onTry={(next) => {
          saveChain(next);
          setView({ name: 'play', chain: next });
        }}
      />
    );
  }
  const shareFor = (c: LockChain) => (c.author.by === 'game' ? undefined : () => setLinkOf(c));
  const link = linkOf ? chainLink(linkOf) : null;
  const linkDialog =
    linkOf && link ? (
      <LinkDialog title={t('riddle.share')} link={link} onClose={() => setLinkOf(null)}>
        <p className="kns-riddle-note">{t('riddle.shareNote')}</p>
        {!chainFitsQr(encodeChain(linkOf) ?? '') && <p className="kns-riddle-note">{t('riddle.shareLong')}</p>}
      </LinkDialog>
    ) : null;
  if (view.name === 'play') {
    const own = !BUILTIN_CHAIN_IDS.includes(view.chain.id) && view.chain.locks.every((l) => l.tasks.every((task) => task.answer !== undefined));
    return (
      <>
        {problem && <KnsBanner tone="info" title={problem} onClose={() => setProblem(null)} />}
        <RiddlePlayer chain={view.chain} onBack={back} onShare={shareFor(view.chain)} {...(own ? { onEdit: () => setView({ name: 'edit', chain: view.chain }) } : {})} />
        {linkDialog}
      </>
    );
  }
  const line = (c: LockChain) => {
    const run = runOf(c);
    const done = chainDone(c, run);
    return (
      <KnsListItem
        key={c.id}
        title={c.title}
        leading={done ? '🔓' : '🔑'}
        meta={
          <span className="kns-quest-meta">
            <span>{c.author.by === 'game' ? c.author.label : t('riddle.by', { name: c.author.label })}</span>
            <span>{t('riddle.progress', { n: Math.min(run.opened, c.locks.length), total: c.locks.length })}</span>
          </span>
        }
        focusId={`riddle:${c.id}`}
        trailing={`${t('riddle.play')} ›`}
        onActivate={() => setView({ name: 'play', chain: c })}
        {...(c.author.by === 'game'
          ? {}
          : {
              actions: (
                <KnsButton
                  variant="quiet"
                  aria-label={t('riddle.deleteLabel', { name: c.title })}
                  onClick={() =>
                    void askConfirm({ title: t('riddle.deleteAsk', { name: c.title }), text: t('riddle.deleteText') }).then((ok) => {
                      if (ok) deleteChain(c.id);
                    })
                  }
                >
                  🗑
                </KnsButton>
              ),
            })}
      />
    );
  };
  return (
    <>
      {problem && <KnsBanner tone="info" title={problem} onClose={() => setProblem(null)} />}
      <KnsSection title={`🥖 ${t('riddle.builtin')}`} hint={t('riddle.builtinHint')}>
        <KnsList>{builtin.map(line)}</KnsList>
      </KnsSection>
      <KnsSection title={`🔑 ${t('riddle.mine')}`} hint={t('riddle.mineHint')}>
        {chains.length === 0 ? <KnsEmpty icon="🔑" title={t('riddle.empty')} text={t('riddle.emptyText')} /> : <KnsList>{chains.map(line)}</KnsList>}
        <KnsButton className="kns-riddle-action" variant="primary" onClick={() => setView({ name: 'edit', chain: emptyChain() })}>
          ＋ {t('riddle.new')}
        </KnsButton>
      </KnsSection>
      <KnsSection title={`🔗 ${t('riddle.openLink')}`} hint={t('riddle.openLinkHint')}>
        <KnsTextRow label={t('riddle.linkField')} value={pasted} onChange={setPasted} />
        <KnsButton
          className="kns-riddle-action"
          disabled={!pasted.trim()}
          onClick={() => {
            const code = readCode(pasted);
            const next = code ? importChain(code) : null;
            if (!next) return setProblem(t('riddle.badLink'));
            setProblem(null);
            setPasted('');
            setView({ name: 'play', chain: next });
          }}
        >
          {t('riddle.openAction')}
        </KnsButton>
      </KnsSection>
    </>
  );
}

/** Der Kettentext aus einem eingefügten Link oder dem Text selbst. */
export function readCode(text: string): string | null {
  const raw = text.trim();
  const m = /[?&]kette=([^&\s]+)/.exec(raw);
  const code = m ? decodeURIComponent(m[1]!) : raw;
  return code.startsWith('1~') ? code : null;
}
