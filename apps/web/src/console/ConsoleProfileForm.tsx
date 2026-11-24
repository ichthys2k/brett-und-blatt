import { AVATARS, MAX_NAME_LENGTH } from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsButton, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { guestOf } from '../lib/avatarGuests';
import { ConsoleAvatarGallery } from './ConsoleAvatarGallery';
import type { Profile } from '../lib/storage';

/**
 * Spitzname und Bild in der Konsole (#646): Ersatz für das klassische `ProfileForm`. Name als Zeile, Bild über die
 * Porträtgalerie (#801, `ConsoleAvatarGallery`), „Zufall“ als Knopf; „Speichern“ meldet einen leeren Namen.
 */
export function ConsoleProfileForm({ initial, onSave, submitLabel }: { initial: Profile | null; onSave: (profile: Profile) => void; submitLabel: string }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [avatar, setAvatar] = useState(initial?.avatar ?? AVATARS[0]!);
  const [error, setError] = useState(false);
  const [picking, setPicking] = useState(false);
  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError(true);
    onSave({ name: trimmed, avatar });
  };
  return (
    <div className="kns-profile-form">
      <KnsSection title={t('online.profile')}>
        <KnsTextRow
          label={t('online.name')}
          value={name}
          maxLength={MAX_NAME_LENGTH}
          placeholder={t('online.namePlaceholder')}
          autoComplete="nickname"
          onChange={(next) => {
            setName(next);
            setError(false);
          }}
        />
        <KnsActionRow
          label={
            <span className="kns-profile-avatar-label">
              <span className="kns-profile-avatar" aria-hidden="true">
                <Avatar value={avatar} />
              </span>
              {t('online.avatar')}
              {guestOf(avatar) && <span className="kns-profile-avatar-name">{guestOf(avatar)!.name}</span>}
            </span>
          }
          action={t('console.profile.pick')}
          onAction={() => setPicking(true)}
        />
        <KnsActionRow label={t('online.avatarRandom')} action="🎲" onAction={() => setAvatar(AVATARS[Math.floor(Math.random() * AVATARS.length)]!)} />
      </KnsSection>
      {error && <KnsBanner tone="danger">{t('online.badName')}</KnsBanner>}
      <KnsButton variant="primary" size="l" className="kns-profile-submit" onClick={submit}>
        {submitLabel}
      </KnsButton>
      {picking && (
        <ConsoleAvatarGallery
          value={avatar}
          name={name}
          onClose={() => setPicking(false)}
          onPick={(next) => {
            setAvatar(next);
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}
