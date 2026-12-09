import { KnsActionRow, KnsButton, KnsChoiceRow, KnsDialog, KnsSection, KnsSheet, KnsSliderRow, KnsToggleRow, defaultPlaylist, musicTracks, playlists } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { MusicList } from '../components/MusicList';
import { t } from '../i18n';
import { hapticsSupported, setHaptics, useHaptics } from '../lib/haptics';
import { choosePlaylist, music, playlistFor, useCurrentTrack, useMusicPrefs } from '../lib/music';
import { setSoundSettings, sound, useSoundSettings } from '../lib/sound';

const percent = (value: number) => `${value} %`;

/**
 * Ton in der Partie (#670, Phase 2 P5): dieselben Zeilen wie Optionen → Ton, dazu Playlist, laufendes Stück und
 * „Alle Stücke“ – als Schublade statt Aufklappfeld. Einstellungen wie im klassischen `SoundControl`.
 */
export function ConsoleSoundSheet({ gameId, isClient, ownMusic, onClose }: { gameId: string; isClient?: boolean; ownMusic?: boolean; onClose: () => void }) {
  const settings = useSoundSettings();
  const haptics = useHaptics();
  const prefs = useMusicPrefs();
  const current = useCurrentTrack();
  const [list, setList] = useState(false);
  const musicActive = !isClient || Boolean(settings.clientMusic);
  const musicOn = !ownMusic && !settings.musicOff && settings.music > 0 && musicTracks.length > 0 && musicActive;
  const starred = current ? prefs.starred.includes(current.id) : false;

  if (list) {
    return (
      <KnsDialog title={t('sound.settings')} size="m" onClose={() => setList(false)} actions={<KnsButton variant="primary" onClick={() => setList(false)}>{t('howto.close')}</KnsButton>}>
        <MusicList onPlay={(track) => music.next(track)} />
      </KnsDialog>
    );
  }

  return (
    <KnsSheet title={t('sound.title')} onClose={onClose}>
      <KnsSection>
        <KnsToggleRow label={t('sound.effectsOn')} checked={!settings.effectsOff} onChange={(on) => setSoundSettings({ effectsOff: !on })} />
        <KnsSliderRow
          label={t('sound.effects')}
          value={Math.round(settings.effects * 100)}
          min={0}
          max={100}
          step={5}
          disabled={settings.effectsOff}
          format={percent}
          onChange={(value) => {
            setSoundSettings({ effects: value / 100 });
            sound.play('stein-setzen');
          }}
        />
        <KnsToggleRow label={t('sound.musicOn')} checked={!settings.musicOff} onChange={(on) => setSoundSettings({ musicOff: !on })} />
        <KnsSliderRow label={t('sound.music')} value={Math.round(settings.music * 100)} min={0} max={100} step={5} disabled={settings.musicOff} format={percent} onChange={(value) => setSoundSettings({ music: value / 100 })} />
        {hapticsSupported() && <KnsToggleRow label={t('sound.vibration')} hint={t('sound.vibrationHint')} checked={haptics} onChange={setHaptics} />}
        {isClient && <KnsToggleRow label={t('sound.clientMusic')} hint={t('sound.clientMusicHint')} checked={settings.clientMusic ?? false} onChange={(on) => setSoundSettings({ clientMusic: on })} />}
        <KnsChoiceRow
          label={t('sound.speech')}
          hint={t('sound.speechHint')}
          value={settings.speechMode ?? 'button'}
          onChange={(speechMode) => setSoundSettings({ speechMode })}
          choices={[
            { value: 'off', label: t('sound.speechOff') },
            { value: 'button', label: t('sound.speechButton') },
            { value: 'auto', label: t('sound.speechAuto') },
          ]}
        />
        <KnsSliderRow
          label={t('sound.speechVolume')}
          value={Math.round((settings.speechVolume ?? 0.9) * 100)}
          min={0}
          max={100}
          step={5}
          disabled={(settings.speechMode ?? 'button') === 'off'}
          format={percent}
          onChange={(value) => setSoundSettings({ speechVolume: value / 100 })}
        />
      </KnsSection>
      {musicOn && (
        <KnsSection title={t('music.playlist')}>
          <KnsChoiceRow
            label={t('music.playlist')}
            mode="dialog"
            value={playlistFor(gameId, prefs)}
            choices={playlists.map((entry) => ({ value: entry.id, label: entry.id === defaultPlaylist(gameId) ? t('music.playlistDefault', { name: entry.title }) : entry.title }))}
            onChange={(id) => choosePlaylist(gameId, id)}
          />
          {current && <KnsActionRow label={`♪ ${current.title}`} hint={starred ? '★' : undefined} action="⏭" onAction={() => music.next()} />}
          <KnsActionRow label={t('music.all')} action={t('console.prompt.open')} onAction={() => setList(true)} />
        </KnsSection>
      )}
    </KnsSheet>
  );
}
