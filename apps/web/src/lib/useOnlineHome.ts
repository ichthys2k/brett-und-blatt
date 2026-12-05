import { useState } from 'react';
import { t } from '../i18n';
import { createRoom, onlineErrorKey, roomExists, useOpenRooms, type OpenRoomListing } from './online';
import { saveOwnProfile } from './playerPass';
import { roomCodeFromInput } from './roomCodeInput';
import { navigate, paths } from './router';
import { storage, type Profile } from './storage';

/**
 * Zustand und Aktionen der Seite „Online spielen“ (#641): Profil, Raum eröffnen, mit Code beitreten, offene Runden.
 * Die klassische Seite (`screens/Online.tsx`) und die Konsole (`console/ConsoleOnline.tsx`) nutzen beide diesen Hook.
 */
export function useOnlineHome() {
  const [profile, setProfile] = useState<Profile | null>(() => storage.loadProfile());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const openRooms = useOpenRooms();

  const saveProfile = (next: Profile) => {
    saveOwnProfile(next);
    setProfile(next);
  };

  const create = async (isPublic: boolean) => {
    setBusy(true);
    setError(null);
    try {
      navigate(paths.room(await createRoom({ isPublic })));
    } catch (e) {
      setError(t(onlineErrorKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const join = async (input: string) => {
    const code = roomCodeFromInput(input);
    if (!code) return setError(t('online.notFound'));
    setError(null);
    try {
      if (await roomExists(code)) navigate(paths.room(code));
      else setError(t('online.notFound'));
    } catch (e) {
      setError(t(onlineErrorKey(e)));
    }
  };

  const rooms: OpenRoomListing[] | null = openRooms?.filter((room) => !room.tournament) ?? null;
  return { profile, saveProfile, busy, error, setError, create, join, rooms };
}
