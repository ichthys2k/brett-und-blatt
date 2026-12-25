import { askConfirm } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../i18n';
import { createRoom, onlineErrorKey, partyExists, roomExists, tournamentCodeExists, useOpenRooms, type OpenRoomListing } from './online';
import { saveOwnProfile } from './playerPass';
import { findCodeTarget, readCode } from './codeTarget';
import { rememberInviteFromText } from './roomInvite';
import { navigate, paths } from './router';
import { storage, type Profile } from './storage';

/**
 * Zustand und Aktionen der Seite „Jetzt“ (#641): Profil, Tisch eröffnen, mit Code beitreten (Raum, Party, Turnier), offene Tische.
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
    const read = readCode(input);
    if (!read) return setError(t('online.codeUnknown'));
    rememberInviteFromText(input);
    setError(null);
    try {
      const target = await findCodeTarget(read, { room: roomExists, party: partyExists, tournament: tournamentCodeExists });
      if (!target) setError(t('online.codeUnknown'));
      else if (target.kind === 'room') navigate(paths.room(target.code));
      else if (target.kind === 'tournament') navigate(paths.tournament(target.code));
      // Ein Party-Link sagt selbst, was er ist; bei einem bloßen Code wird erst gefragt.
      else if (read.linked || (await askConfirm({ title: t('online.partyCode'), text: t('online.partyCodeText'), action: t('party.offerYes') }))) navigate(paths.partyJoin(target.code));
    } catch (e) {
      setError(t(onlineErrorKey(e)));
    }
  };

  const rooms: OpenRoomListing[] | null = openRooms?.filter((room) => !room.tournament) ?? null;
  return { profile, saveProfile, busy, error, setError, create, join, rooms };
}
