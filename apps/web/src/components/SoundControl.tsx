import { useState } from 'react';
import { t } from '../i18n';
import { useSoundSettings } from '../lib/sound';
import { Button } from './controls';
import { ConsoleSoundSheet } from '../console/ConsoleSoundSheet';

/**
 * Lautsprecher-Knopf im Spiel: öffnet die Schublade mit Lautstärken, Playlist und laufendem Stück
 * (`console/ConsoleSoundSheet.tsx`, #670). Das Zeichen zeigt, ob gerade alles stumm ist.
 */
export function SoundControl({ gameId, isClient, ownMusic }: { gameId: string; isClient?: boolean; ownMusic?: boolean; inBar?: boolean }) {
  const settings = useSoundSettings();
  const [open, setOpen] = useState(false);
  const musicActive = !isClient || Boolean(settings.clientMusic);
  const silent = (settings.effectsOff || settings.effects === 0) && (!musicActive || settings.musicOff || settings.music === 0);
  return (
    <div className="relative">
      <Button variant="ghost" className="px-3 text-lg" aria-label={t('sound.title')} title={t('sound.title')} aria-expanded={open} onClick={() => setOpen(!open)}>
        {silent ? '🔇' : '🔊'}
      </Button>
      {open && <ConsoleSoundSheet gameId={gameId} isClient={isClient} ownMusic={ownMusic} onClose={() => setOpen(false)} />}
    </div>
  );
}
