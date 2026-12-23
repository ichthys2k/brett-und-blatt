import { KnsPage } from '@brett-und-blatt/ui';
import { t } from '../i18n';
import { ConsoleFrame } from './ConsoleFrame';
import { FriendsSection } from './ConsoleFriends';
import { PartySection } from './ConsoleParty';
import { useSectionFocus } from './useSectionFocus';

/**
 * „Meine Leute“ unter Gemeinsam: Party und Freunde auf einer Seite. `#/party[/<Code>]` beginnt oben bei der Party,
 * `#/freunde[/<Code>]` springt zu den Freunden.
 */
export function ConsolePeople({ partyCode, friendCode, friends = false }: { partyCode?: string; friendCode?: string; friends?: boolean }) {
  const ref = useSectionFocus(friends, true);
  return (
    <ConsoleFrame tab="together">
      <KnsPage title={t('console.people.title')}>
        <PartySection code={partyCode} />
        <div ref={ref}>
          <FriendsSection code={friendCode} />
        </div>
      </KnsPage>
    </ConsoleFrame>
  );
}
