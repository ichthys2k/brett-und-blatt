import { KnsEmpty, KnsLinkRow, KnsSection } from '@brett-und-blatt/ui';
import { t } from '../../i18n';
import { useHome } from '../../lib/homeQuestStore';
import { paths } from '../../lib/router';
import { useQuests } from '../../lib/questStore';
import { ConsoleFrame } from '../ConsoleFrame';

/**
 * Zwischenhalt des Elternschalters „erst Aufgabe, dann spielen“ (Q3, #1655): freundlich, mit Wegen zur Aufgabe, zum Lernen und zur
 * Verbindung mit zu Hause. Kein Verlust, keine Strafe; wer die Aufgabe geschafft hat (oder wessen Eltern den Schalter ausstellen), kommt
 * beim nächsten Start sofort weiter. Lernspiele kommen hier nie an (`homeFirstApplies`).
 */
export function HomeFirstGate({ gameId }: { gameId: string }) {
  const home = useHome();
  const state = useQuests();
  const open = home.quests.find((q) => state.done[`heim:${q.id}`] === undefined);
  return (
    <ConsoleFrame tab="play">
      <div className="kns-page kns-quest-book">
        <KnsEmpty icon="🔔" title={t('quests.homeFirst.title')} text={open ? t('quests.homeFirst.text', { title: open.title }) : undefined} />
        <KnsSection>
          <KnsLinkRow label={t('quests.homeFirst.toTask')} hint={t('quests.homeFirst.toTaskHint')} href={paths.quests} />
          <KnsLinkRow label={t('quests.homeFirst.toLearn')} hint={t('quests.homeFirst.toLearnHint')} href={paths.learn} />
          <KnsLinkRow label={t('quests.homeFirst.connection')} hint={t('quests.homeFirst.connectionHint')} href={paths.redeem()} />
        </KnsSection>
      </div>
    </ConsoleFrame>
  );
}
