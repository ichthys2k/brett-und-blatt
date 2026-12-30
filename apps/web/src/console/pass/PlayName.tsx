import { LOGIN_PICTURE_COUNT, LOGIN_PICTURES, normalizePlayName, randomPictures, suggestPlayName } from '@brett-und-blatt/ui/sync';
import { KnsActionRow, KnsBanner, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../../i18n';
import { isPlayOnly, openPlayName, playName, setUpPlayName, type OpenedPlayName } from '../../lib/playName';
import { isPassError } from '../../lib/playerPass';
import { storage } from '../../lib/storage';
import { GAME_SERVER } from '../../lib/online';
import { RescueEntry } from '../classes/ConsoleClassLogin';
import { ConsoleEmojiKeypad } from '../ConsoleCodeEntry';

/*
 * Anmeldung mit Spielname und vier Bildern: anmelden (auf einem neuen Gerät), einrichten (am eigenen Pass) und der Hinweis
 * für Bereiche, die nur die Rettungskarte öffnet. Abläufe in `lib/playName.ts`.
 */

const message = (failure: unknown) => (isPassError(failure) || failure instanceof Error ? failure.message : t('classLogin.failed'));

export function PlayNameLogin() {
  const [name, setName] = useState('');
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warned, setWarned] = useState<OpenedPlayName | null>(null);
  if (!GAME_SERVER) return null;
  const adopt = (opened: OpenedPlayName) => {
    if (!opened.adopt()) setError(t('classLogin.full'));
  };
  const open = async (pictures: string) => {
    setBusy(true);
    setError(null);
    try {
      const opened = await openPlayName(name, pictures);
      // Erst die Warnung zeigen: Nach dem Übernehmen lädt die Seite neu.
      if (opened.missed >= 3) setWarned(opened);
      else adopt(opened);
    } catch (failure) {
      setError(message(failure));
      setRound((r) => r + 1);
    } finally {
      setBusy(false);
    }
  };
  if (warned)
    return (
      <KnsSection title={t('playName.loginTitle')}>
        <KnsBanner tone="warning">{t('playName.missed', { n: warned.missed })}</KnsBanner>
        <KnsActionRow label={t('playName.continue')} action="➡️" variant="primary" onAction={() => adopt(warned)} />
        {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      </KnsSection>
    );
  return (
    <KnsSection title={t('playName.loginTitle')} hint={t('playName.loginHint')}>
      <KnsTextRow label={t('playName.field')} autoComplete="off" value={name} onChange={setName} />
      {normalizePlayName(name) && <ConsoleEmojiKeypad key={round} length={LOGIN_PICTURE_COUNT} emojis={LOGIN_PICTURES} keysClass="kns-keypad-six" onComplete={(pictures) => void open(pictures)} />}
      {busy && <KnsBanner>{t('classLogin.opening')}</KnsBanner>}
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </KnsSection>
  );
}

export function PlayNameSetup() {
  const [existing, setExisting] = useState(() => playName());
  const [name, setName] = useState(() => playName() ?? suggestPlayName(storage.loadProfile()?.name ?? ''));
  const [pictures, setPictures] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!GAME_SERVER || isPlayOnly()) return null;
  const save = async () => {
    if (!pictures) return;
    setBusy(true);
    setError(null);
    try {
      await setUpPlayName(name, pictures);
      setExisting(name.trim());
      setDone(pictures);
      setPictures(null);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <KnsSection title={t('playName.setupTitle')} hint={t('playName.setupHint')}>
      {done && <KnsBanner title={t('playName.remember')}>{`${existing}  ${done}`}</KnsBanner>}
      {existing && !done && <KnsBanner>{t('playName.yours', { name: existing })}</KnsBanner>}
      <KnsTextRow label={t('playName.field')} hint={t('playName.fieldHint')} autoComplete="off" value={name} onChange={setName} />
      {pictures && <KnsBanner title={t('playName.yourPictures')}>{pictures}</KnsBanner>}
      <KnsActionRow label={pictures ? t('playName.otherPictures') : t('playName.getPictures')} action="🎲" disabled={busy || !normalizePlayName(name)} onAction={() => (setDone(null), setPictures(randomPictures()))} />
      {pictures && <KnsActionRow label={t('playName.save')} action="✓" variant="primary" disabled={busy || !normalizePlayName(name)} onAction={() => void save()} />}
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </KnsSection>
  );
}

/** Statt eines Bereichs, den nur die Rettungskarte öffnet. */
export function PlayOnlyNotice() {
  return (
    <>
      <KnsBanner title={t('playName.lockedTitle')}>{t('playName.lockedText')}</KnsBanner>
      <RescueEntry />
    </>
  );
}
