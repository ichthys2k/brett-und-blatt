import { AVATARS, MAX_NAME_LENGTH } from '@brett-und-blatt/online';
import { withPassPet } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsSection, KnsTextRow, PlayerFigure } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { guestOf } from '../lib/avatarGuests';
import { useFigure } from '../lib/figureStore';
import { passBook } from '../lib/passes';
import { saveProfileKind, useProfileKind } from '../lib/profilePicture';
import { ConsoleFigure } from './pass/ConsoleFigure';
import { newPass } from '../lib/playerPass';
import { storage, type Profile } from '../lib/storage';

/**
 * Spitzname und Bild in der Konsole (#646): Ersatz für das klassische `ProfileForm`. Name als Zeile, Bild über die
 * Baukasten, „Zufall“ als Knopf; „Speichern“ meldet einen leeren Namen.
 * Darunter die Wahl des Profilbilds: „Mein Tier“ oder „Meine Figur“.
 * Seit 14.12.2026 (#1587, Wunsch Cornelius) sind Bild und Spielfigur eine Zeile „Ich und mein Begleiter“: Sie zeigt
 * Passbild und Figur und öffnet den Baukasten im Reiter „Begleiter“; das Tier dort ist Passbild und Begleiter zugleich.
 */
export function ConsoleProfileForm({ initial, onSave, submitLabel, other = false }: { initial: Profile | null; onSave: (profile: Profile) => void; submitLabel: string; /** Die Leitung bearbeitet jemand anderen: keine Wahl des eigenen Profilbilds. */ other?: boolean }) {
  const kind = useProfileKind();
  const choosable = !other && !passBook.activeIsGuest();
  const [name, setName] = useState(initial?.name ?? '');
  const [avatar, setAvatar] = useState(initial?.avatar ?? AVATARS[0]!);
  const [error, setError] = useState(false);
  const [building, setBuilding] = useState(false);
  const figure = withPassPet(useFigure(), avatar);
  /** Ein vergebener Name wird geändert: erst klären, ob es noch dieselbe Person ist. */
  const [asking, setAsking] = useState(false);
  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError(true);
    if (!asking && initial?.name && trimmed !== initial.name && initial.name !== storage.loadStartName()) return setAsking(true);
    onSave({ name: trimmed, avatar });
  };
  return (
    <div className="kns-profile-form">
      <KnsSection title={t('online.profile')}>
        <KnsTextRow
          label={t('online.name')}
          hint={t('online.nameHint')}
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
                <Avatar value={avatar} own={!other} />
              </span>
              <span className="kns-profile-figure" aria-hidden="true">
                <PlayerFigure spec={figure} view="all" size="100%" clip="-" />
              </span>
              {t('figure.companion')}
              {guestOf(avatar) && <span className="kns-profile-avatar-name">{guestOf(avatar)!.name}</span>}
            </span>
          }
          hint={t('figure.companionHint')}
          action={t('console.profile.pick')}
          onAction={() => setBuilding(true)}
        />
        {choosable && (
          <KnsChoiceRow
            label={t('picture.label')}
            hint={t('picture.hint')}
            value={kind}
            choices={[
              { value: 'pet', label: t('picture.pet') },
              { value: 'figure', label: t('picture.figure') },
            ]}
            onChange={(next) => saveProfileKind(next === 'figure' ? 'figure' : 'pet')}
          />
        )}
        <KnsActionRow label={t('online.avatarRandom')} action="🎲" onAction={() => setAvatar(AVATARS[Math.floor(Math.random() * AVATARS.length)]!)} />
      </KnsSection>
      {building && <ConsoleFigure name={name.trim() || t('online.namePlaceholder')} avatar={avatar} start="tier" onAvatar={setAvatar} onClose={() => setBuilding(false)} />}
      {error && <KnsBanner tone="danger">{t('online.badName')}</KnsBanner>}
      {asking ? (
        <KnsSection hint={t('profile.renameAsk', { name: initial!.name })}>
          <KnsActionRow label={t('profile.renameSame')} action="✏️" onAction={submit} />
          <KnsActionRow label={t('profile.renameOther')} action="➕" variant="primary" onAction={() => newPass({ profile: { name: name.trim(), avatar } })} />
        </KnsSection>
      ) : (
        <KnsButton variant="primary" size="l" className="kns-profile-submit" onClick={submit}>
          {submitLabel}
        </KnsButton>
      )}
    </div>
  );
}
