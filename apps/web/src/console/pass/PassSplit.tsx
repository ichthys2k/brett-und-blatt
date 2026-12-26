import { askAlert, askText, KnsActionRow, KnsBanner, KnsSection } from '@brett-und-blatt/ui';
import { t } from '../../i18n';
import { passBook } from '../../lib/passes';
import { separatePass, splitOffPass } from '../../lib/playerPass';
import { storage } from '../../lib/storage';

/**
 * Verschmolzene Pässe trennen. Sicher erkennbar ist nur, dass sich zwei Einträge dieses Geräts eine Kennung teilen; dieselbe Person
 * auf zwei Geräten sieht genauso aus wie zwei Personen, darum geschieht nie etwas ohne die Eingabe eines Namens.
 */
export function PassSplit({ onChange }: { onChange: () => void }) {
  if (passBook.activeId() === null || passBook.activeIsGuest()) return null;
  const shared = passBook.sharingIdentity();
  const ask = async (text: string, initial: string) => (await askText({ title: t('split.ask'), text, action: t('split.action') }, initial))?.trim().slice(0, 16) ?? '';

  const one = async (id: string, current: string) => {
    const name = await ask(t('split.oneText'), current);
    if (!name) return;
    separatePass(id, name);
    onChange();
  };
  const self = async () => {
    const name = await ask(t('split.selfText'), storage.loadProfile()?.name ?? '');
    if (name && !splitOffPass(name)) await askAlert(t('pass.otherFull'));
  };

  return (
    <KnsSection title={t('split.title')} hint={t('split.hint')}>
      {shared.length > 0 ? (
        <>
          <KnsBanner tone="warning">{t('split.shared', { names: shared.map((entry) => `„${entry.name || t('passes.noName')}“`).join(', ') })}</KnsBanner>
          {shared.map((entry) => (
            <KnsActionRow key={entry.id} label={t('split.one', { name: entry.name || t('passes.noName') })} action="✂️" onAction={() => void one(entry.id, entry.name)} />
          ))}
        </>
      ) : (
        <KnsActionRow label={t('split.self')} action="✂️" onAction={() => void self()} />
      )}
    </KnsSection>
  );
}
