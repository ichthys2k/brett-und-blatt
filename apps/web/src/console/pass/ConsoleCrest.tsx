import { AVATARS } from '@brett-und-blatt/online';
import { CREST_COLOR_SETS, CREST_DIVISIONS, CREST_GROUP_LABELS, CREST_LABELS, CREST_ORNAMENTS, CREST_SHIELDS, clampCrest, type CrestSpec } from '@brett-und-blatt/engine';
import { AVATAR_FRAMES, AVATAR_FRAME_IDS, KnsActionRow, KnsChoiceRow, KnsDialog, KnsSection, KnsToggleRow, PlayerCrest, isAvatarFrame, type AvatarFrameId } from '@brett-und-blatt/ui';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { frameRank, unlockedFrames } from '../../lib/avatarFrame';
import { chosenFrame, onFrameChanged, saveFrame } from '../../lib/avatarFrameStore';
import { LEVELS } from '../../lib/stufen';
import { currentCrestStats, saveCrest, useCrest } from '../../lib/crestStore';
import { saveOwnProfile } from '../../lib/playerPass';
import { storage } from '../../lib/storage';
import { crestProgressOf, crestUnlock } from '../../lib/unlocks';

/**
 * Wappen gestalten in der Konsole (#644, Nachbau von `components/CrestDesigner.tsx`): Vorschau und je Teil eine Zeile.
 * Gesperrte Teile stehen ausgegraut in der Auswahl und sagen, was noch fehlt.
 */
export function ConsoleCrest({ name, onClose }: { name: string; onClose: () => void }) {
  const spec = useCrest();
  const stats = useMemo(() => currentCrestStats(), []);
  const progress = useMemo(() => crestProgressOf(stats), [stats]);
  const [animals, setAnimals] = useState(false);
  const safe = clampCrest(spec, progress);
  const frame = useSyncExternalStore(onFrameChanged, chosenFrame, () => null);
  const unlocked = useMemo(() => unlockedFrames(), []);
  const change = (patch: Partial<CrestSpec>) => {
    saveCrest(clampCrest({ ...safe, ...patch }, progress));
    // Das Wappentier ist auch das Bild beim Spitznamen: beides bleibt gleich.
    const profile = storage.loadProfile();
    if (patch.animal && profile && profile.avatar !== patch.animal) saveOwnProfile({ ...profile, avatar: patch.animal });
  };
  const lockHint = (kind: 'shield' | 'division' | 'colors' | 'ornament', value: string) => {
    const lock = crestUnlock(kind, value, stats);
    return lock.ok ? undefined : t('crest.locked', { hint: lock.hint });
  };
  return (
    <KnsSection title={t('crest.change')} className="kns-crest">
      <div className="kns-crest-preview">
        <PlayerCrest spec={safe} size={160} label={t('crest.of', { name })} />
        <span className="kns-row-hint">{t('crest.preview')}</span>
      </div>
      <KnsChoiceRow
        label={t('crest.shield')}
        mode="dialog"
        value={safe.shield}
        onChange={(shield) => change({ shield })}
        choices={CREST_SHIELDS.map((value) => ({ value, label: CREST_LABELS.shield[value], hint: lockHint('shield', value), disabled: Boolean(lockHint('shield', value)) }))}
      />
      <KnsChoiceRow
        label={t('crest.division')}
        mode="dialog"
        value={safe.division}
        onChange={(division) => change({ division })}
        choices={CREST_DIVISIONS.map((value) => ({ value, label: CREST_LABELS.division[value], hint: lockHint('division', value), disabled: Boolean(lockHint('division', value)) }))}
      />
      <KnsChoiceRow
        label={t('crest.colors')}
        hint={t('crest.notice')}
        mode="dialog"
        search={t('crest.search')}
        value={safe.colors}
        onChange={(colors) => change({ colors })}
        choices={CREST_COLOR_SETS.map((set) => ({
          value: set.id,
          label: (
            <span className="kns-crest-colors">
              <span className="kns-crest-swatch" aria-hidden="true">
                {set.colors.map((color, index) => (
                  <span key={index} style={{ background: color }} />
                ))}
              </span>
              {set.name}
            </span>
          ),
          hint: [CREST_GROUP_LABELS[set.group], set.colorNames, lockHint('colors', set.id)].filter(Boolean).join(' · '),
          disabled: Boolean(lockHint('colors', set.id)),
          searchText: `${set.name} ${set.colorNames} ${CREST_GROUP_LABELS[set.group]}`,
        }))}
      />
      {CREST_ORNAMENTS.map((value) => (
        <KnsToggleRow
          key={value}
          label={`${t('crest.ornament')}: ${CREST_LABELS.ornament[value]}`}
          hint={lockHint('ornament', value)}
          disabled={Boolean(lockHint('ornament', value))}
          checked={safe.ornaments.includes(value)}
          onChange={(on) => change({ ornaments: on ? [...safe.ornaments, value] : safe.ornaments.filter((item) => item !== value) })}
        />
      ))}
      <KnsActionRow
        label={t('crest.animal')}
        action={
          <span className="kns-profile-avatar-label">
            <span className="kns-profile-avatar">
              <Avatar value={safe.animal} />
            </span>
            {t('console.profile.pick')}
          </span>
        }
        onAction={() => setAnimals(true)}
      />
      <KnsChoiceRow
        label={t('frame.label')}
        hint={t('frame.hint')}
        mode="dialog"
        value={frame ?? 'none'}
        onChange={(value) => saveFrame(isAvatarFrame(value) ? value : null)}
        choices={[
          { value: 'none', label: t('frame.none') },
          ...AVATAR_FRAME_IDS.map((id: AvatarFrameId) => ({
            value: id,
            label: AVATAR_FRAMES[id].label,
            hint: unlocked.includes(id) ? undefined : t('frame.locked', { title: LEVELS[frameRank(id)]?.title ?? '' }),
            disabled: !unlocked.includes(id),
          })),
        ]}
      />
      <KnsToggleRow label={t('crest.inRoom')} hint={t('crest.inRoomHint')} checked={safe.inRoom} onChange={(inRoom) => change({ inRoom })} />
      <KnsActionRow label={t('crest.close')} action="✓" variant="primary" onAction={onClose} />
      {animals && (
        <KnsDialog title={t('crest.animal')} size="l" onClose={() => setAnimals(false)}>
          <div className="kns-avatar-grid" role="radiogroup" aria-label={t('crest.animal')}>
            {AVATARS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                role="radio"
                aria-checked={safe.animal === emoji}
                aria-label={emoji}
                className="kns-avatar-choice"
                data-bub-autofocus={safe.animal === emoji ? '' : undefined}
                onClick={() => {
                  change({ animal: emoji });
                  setAnimals(false);
                }}
              >
                <Avatar value={emoji} animated />
              </button>
            ))}
          </div>
        </KnsDialog>
      )}
    </KnsSection>
  );
}
