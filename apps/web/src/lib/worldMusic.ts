import { AmbientSchedule, MusicPlayer, placeTracks } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { useMusicPrefs } from './music';
import { getSoundSettings, sound, subscribeSoundSettings, useSoundSettings } from './sound';

/*
 * Ambiente-Musik der 3D-Welt: ein eigener Abspieler, deutlich leiser als die Musik am Spieltisch. Die Lautstärke
 * folgt dem Regler „Musik“; „Musik aus“ und „Musik in der Welt“ aus schalten sie ab. Geladen wird nur das Stück,
 * das gleich läuft.
 */

/** Anteil an der gewöhnlichen Musik-Lautstärke. */
export const WORLD_MUSIC_LEVEL = 0.4;

const player = new MusicPlayer(`${import.meta.env.BASE_URL}klaenge/musik/`, () => sound.audioContext());

const applyVolume = () => {
  const settings = getSoundSettings();
  player.setVolume(settings.musicOff ? 0 : settings.music * WORLD_MUSIC_LEVEL);
};
applyVolume();
subscribeSoundSettings(applyVolume);
for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => player.unlock(), { capture: true, passive: true });
document.addEventListener('visibilitychange', () => player.setHidden(document.hidden));

/** Spielt ab und zu ein Stück zum Ort (`null`: keiner), solange die Komponente da ist. */
export function useWorldMusic(place: string | null, muted: boolean): void {
  const prefs = useMusicPrefs();
  const settings = useSoundSettings();
  const [schedule, setSchedule] = useState<AmbientSchedule | null>(null);
  useEffect(() => {
    const next: AmbientSchedule = new AmbientSchedule({
      play: (at) => {
        const tracks = placeTracks(at);
        if (tracks.length === 0) return false;
        player.playOnce(tracks, { starred: [], excluded: [], onlyStars: false }, () => next.ended());
        return true;
      },
      stop: () => player.stop(4),
    });
    setSchedule(next);
    return () => next.dispose();
  }, []);
  const off = muted || !prefs.world || settings.musicOff || settings.music <= 0;
  useEffect(() => schedule?.setMuted(off), [schedule, off]);
  useEffect(() => schedule?.setPlace(place), [schedule, place]);
}
