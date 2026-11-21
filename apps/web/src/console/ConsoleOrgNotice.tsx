import type { OrgRequestMine } from '@brett-und-blatt/online';
import { KnsBanner, KnsButton } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { hasAppliedForOrg, markOrgSeen, unseenOrgDecisions } from '../lib/orgNotice';
import { loadMyOrgRequests } from '../lib/orgServer';

/**
 * Entscheidung über einen Antrag auf eine Organisation (#228) als Hinweis in der Konsole (Nachbau von
 * `components/OrgRequestNotice.tsx`): jede Entscheidung einmal, „Verstanden“ blendet sie aus.
 */
export function ConsoleOrgNotice() {
  const [news, setNews] = useState<OrgRequestMine[]>([]);
  useEffect(() => {
    if (!hasAppliedForOrg()) return;
    let alive = true;
    void loadMyOrgRequests().then((requests) => alive && setNews(unseenOrgDecisions(requests)));
    return () => {
      alive = false;
    };
  }, []);
  if (news.length === 0) return null;
  const seen = () => {
    markOrgSeen(news.map((request) => request.id));
    setNews([]);
  };
  return (
    <>
      {news.map((request) => (
        <KnsBanner
          key={request.id}
          tone={request.status === 'approved' ? 'success' : 'warning'}
          title={request.status === 'approved' ? `✅ Deine Organisation „${request.orgName}“ ist freigegeben.` : `❌ Dein Antrag für „${request.orgName}“ wurde abgelehnt.`}
          action={<KnsButton onClick={seen}>Verstanden</KnsButton>}
        >
          {request.status === 'approved' ? `Du bist ihr Betreiber. Code: ${request.code}` : request.note ? `Anmerkung: ${request.note}` : undefined}
        </KnsBanner>
      ))}
    </>
  );
}
