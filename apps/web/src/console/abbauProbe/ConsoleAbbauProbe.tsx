import { navigate } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { AbbauProbe } from './AbbauProbe';

/** Rahmen der App um die Abbau-Probe; die Probe selbst kennt die App nicht und läuft auch als einzelne Seite. */
export function ConsoleAbbauProbe() {
  return (
    <ConsoleFrame tab={null}>
      <AbbauProbe onExit={() => navigate('#/')} />
    </ConsoleFrame>
  );
}
