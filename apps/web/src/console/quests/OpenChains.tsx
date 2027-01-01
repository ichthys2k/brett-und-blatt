import { chainDone, type LockChain } from '@brett-und-blatt/quests';
import { KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { t } from '../../i18n';
import { runOf } from '../../lib/raetsel';
import { paths } from '../../lib/router';

/** Gespeicherte (eigene oder geöffnete) Rätselketten, in denen noch ein Schloss zu ist (#1770). */
export function unfinishedChains(chains: readonly LockChain[]): LockChain[] {
  return chains.filter((chain) => !chainDone(chain, runOf(chain)));
}

/** Die angefangenen und neuen Ketten auf der Seite „Offen“ des Quest-Buchs; nur Anzeige, ein Tipp führt zur Kette. */
export function OpenChainList({ chains }: { chains: readonly LockChain[] }) {
  if (chains.length === 0) return null;
  return (
    <KnsSection title={`🔑 ${t('riddle.mine')}`}>
      <KnsList>
        {chains.map((chain) => (
          <KnsListItem
            key={chain.id}
            title={chain.title}
            leading="🔑"
            meta={
              <span className="kns-quest-meta">
                <span>{t('riddle.by', { name: chain.author.label })}</span>
                <span>{t('riddle.progress', { n: runOf(chain).opened, total: chain.locks.length })}</span>
              </span>
            }
            focusId={`open-riddle:${chain.id}`}
            trailing={`${t('quests.toLocks')} ›`}
            href={paths.riddle(chain.id)}
          />
        ))}
      </KnsList>
    </KnsSection>
  );
}
