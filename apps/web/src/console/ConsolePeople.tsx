import { KnsLinkRow, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { t } from '../i18n';
import { useFeature } from '../lib/features';
import { paths } from '../lib/router';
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
  const worlds = useFeature('freundeswelt');
  return (
    <ConsoleFrame tab="together">
      <KnsPage title={t('console.people.title')}>
        <PartySection code={partyCode} />
        <div ref={ref}>
          <FriendsSection code={friendCode} />
        </div>
        {worlds && (
          <KnsSection title="Zusammen bauen">
            <KnsLinkRow label="Private Welt mit Freunden" hint="Graben und bauen in einer eigenen Welt, nur mit Einladung" href={paths.friendWorlds} />
          </KnsSection>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}
