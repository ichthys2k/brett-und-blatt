import { KnsButton, KnsEmpty } from '@brett-und-blatt/ui';
import { navigate, paths } from '../../lib/router';
import { ConsoleStatePage } from '../ConsoleState';

/** Ziel alter Links und Einladungen: Statt Gruppen gibt es seit 30.12.2026 die gemeinsame Stadt (#2577). */
export function GroupsGone() {
  return (
    <ConsoleStatePage>
      <KnsEmpty
        icon="🏗️" title="Gruppen gibt es nicht mehr"
        text="Jetzt bauen alle zusammen an einer Stadt. Deine Klasse hat ihre eigene: Öffne sie und tippe auf „Gemeinsam graben und bauen“."
        action={
          <div className="kns-state-actions">
            <KnsButton variant="primary" data-bub-autofocus="" onClick={() => navigate(paths.classes)}>Zu deiner Klasse</KnsButton>
            <KnsButton onClick={() => navigate(paths.cityWorld('offen'))}>In die öffentliche Stadt</KnsButton>
          </div>
        }
      />
    </ConsoleStatePage>
  );
}
