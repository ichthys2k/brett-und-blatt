import { serializeCrest } from '@brett-und-blatt/engine';
import { AVATARS, AVATAR_SOUNDS, type Avatar as AvatarId } from '@brett-und-blatt/online';
import { KnsButton, KnsDialog, KnsShelf, PlayerChip } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { GUEST_SHELVES, guestOf, guestsOnShelf } from '../lib/avatarGuests';
import { useCrest } from '../lib/crestStore';
import { sound } from '../lib/sound';
import { storage } from '../lib/storage';

/** Wartezeit, bis der Tierlaut zum gezeigten Gast erklingt (schnelles Durchblättern bleibt still). */
const SOUND_DELAY_MS = 260;
/** Würfel: so viele Gäste huschen über die Bühne, bevor er liegen bleibt. */
const DICE_STEPS = 12;
const DICE_STEP_MS = 70;

const isAvatar = (value: string): value is AvatarId => (AVATARS as readonly string[]).includes(value);

/**
 * Porträtgalerie (#801): Bühne mit dem gezeigten Gast als Steckbrief-Karte (großes Bild, Name, Satz, Vorschau am
 * Tisch, Tierlaut, Würfel) und darunter bzw. daneben Regale nach Lebensraum mit „Zuletzt gewählt“ vorneweg.
 *
 * Zeigen und Nehmen sind getrennt: Fokus per Steuerkreuz oder Tastatur zeigt den Gast, A bzw. Enter nimmt ihn.
 * Ein Tippen oder Klick zeigt ihn, ein zweites auf denselben Gast (oder „Nehmen“) nimmt ihn.
 */
export function ConsoleAvatarGallery({ value, name, onPick, onClose }: { value: string; name: string; onPick: (avatar: string) => void; onClose: () => void }) {
  const [shown, setShown] = useState(isAvatar(value) ? value : AVATARS[0]!);
  const [rolling, setRolling] = useState(false);
  // Vorschau am Tisch: das eigene Wappen mit dem gezeigten Porträt, wie es der Sitzring zeigt (#491).
  const crest = serializeCrest(useCrest());
  const [recent] = useState(() => storage.loadRecentAvatars().filter(isAvatar));
  // Gast, den ein weiterer Klick bzw. A übernimmt: nach Fokus per Steuerkreuz sofort, nach einem Fingertipp erst beim zweiten.
  const armed = useRef<string | null>(null);
  const pointerDown = useRef(false);
  const soundTimer = useRef<number | undefined>(undefined);
  const diceTimer = useRef<number | undefined>(undefined);
  const shelvesRef = useRef<HTMLDivElement>(null);
  // Beim Öffnen den gewählten Gast in seinem Regal ins Bild holen (ohne das Fenster selbst zu verschieben).
  useEffect(() => {
    const shelves = shelvesRef.current;
    const current = shelves?.querySelector<HTMLElement>('[data-bub-autofocus]');
    const row = current?.closest<HTMLElement>('.kns-shelf-row');
    if (!shelves || !current || !row) return;
    const box = current.getBoundingClientRect();
    const rowBox = row.getBoundingClientRect();
    row.scrollLeft += box.left - rowBox.left - (rowBox.width - box.width) / 2;
    const shelfBox = shelves.getBoundingClientRect();
    if (box.bottom > shelfBox.bottom || box.top < shelfBox.top) shelves.scrollTop += box.top - shelfBox.top - (shelfBox.height - box.height) / 2;
  }, []);
  useEffect(
    () => () => {
      window.clearTimeout(soundTimer.current);
      window.clearInterval(diceTimer.current);
    },
    [],
  );

  const playCall = (avatar: string) => {
    const spec = AVATAR_SOUNDS[avatar as AvatarId];
    if (spec) void sound.playFile(`avatare/${spec.slug}-laut.mp3`, { volume: 0.8 });
  };
  const show = (avatar: string, withSound = true) => {
    setShown(avatar as AvatarId);
    window.clearTimeout(soundTimer.current);
    if (withSound) soundTimer.current = window.setTimeout(() => playCall(avatar), SOUND_DELAY_MS);
  };
  const take = (avatar: string) => {
    storage.rememberAvatar(avatar);
    onPick(avatar);
  };
  const roll = () => {
    if (rolling) return;
    const pick = () => AVATARS[Math.floor(Math.random() * AVATARS.length)]!;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      const next = pick();
      show(next);
      armed.current = next;
      return;
    }
    setRolling(true);
    let step = 0;
    diceTimer.current = window.setInterval(() => {
      const next = pick();
      step += 1;
      setShown(next);
      if (step >= DICE_STEPS) {
        window.clearInterval(diceTimer.current);
        setRolling(false);
        armed.current = next;
        playCall(next);
      }
    }, DICE_STEP_MS);
  };

  const tile = (avatar: AvatarId, autoFocus: boolean) => {
    const guest = guestOf(avatar);
    return (
      <li key={avatar}>
        <button
          type="button"
          className="kns-gallery-tile"
          aria-pressed={avatar === value}
          aria-label={guest?.name ?? avatar}
          data-current={avatar === shown || undefined}
          data-bub-autofocus={autoFocus ? '' : undefined}
          onPointerDown={() => {
            pointerDown.current = true;
          }}
          onFocus={() => {
            show(avatar);
            armed.current = pointerDown.current ? null : avatar;
            pointerDown.current = false;
          }}
          onClick={() => {
            if (armed.current === avatar) return take(avatar);
            show(avatar);
            armed.current = avatar;
          }}
        >
          <span className="kns-gallery-tile-pic" aria-hidden="true">
            <Avatar value={avatar} />
          </span>
          <span className="kns-gallery-tile-name" aria-hidden="true">
            {guest?.name ?? avatar}
          </span>
        </button>
      </li>
    );
  };

  const guest = guestOf(shown);
  const chosen = shown === value;
  return (
    <KnsDialog title={t('console.gallery.title')} size="l" className="kns-gallery" onClose={onClose}>
      <div className="kns-gallery-layout">
        <section className="kns-gallery-stage" aria-label={t('console.gallery.stage')} aria-live="polite">
          <div className="kns-gallery-card" data-rolling={rolling || undefined}>
            <span className="kns-gallery-portrait" aria-hidden="true">
              <Avatar value={shown} large />
            </span>
            <div className="kns-gallery-info">
              <h3 className="kns-gallery-name">{guest?.name ?? shown}</h3>
              {guest && <p className="kns-gallery-tale">{guest.tale}</p>}
              <div className="kns-gallery-preview" aria-label={t('console.gallery.preview')}>
                <PlayerChip name={name.trim() || t('console.gallery.you')} symbol={null} avatar={shown} active={false} clock={null} size="card" crest={crest} shieldSize={56} />
              </div>
            </div>
          </div>
          <div className="kns-gallery-actions">
            <KnsButton onClick={() => playCall(shown)} aria-label={t('console.gallery.call', { name: guest?.name ?? '' })}>
              ♪ {t('console.gallery.callShort')}
            </KnsButton>
            <KnsButton onClick={roll} disabled={rolling}>
              🎲 {t('console.gallery.dice')}
            </KnsButton>
            <KnsButton variant="primary" onClick={() => take(shown)} disabled={rolling}>
              {chosen ? `✓ ${t('console.gallery.chosen')}` : t('console.gallery.take')}
            </KnsButton>
          </div>
        </section>
        <div ref={shelvesRef} className="kns-gallery-shelves" data-scroll-container>
          {recent.length > 0 && <KnsShelf title={t('console.gallery.recent')}>{recent.map((avatar) => tile(avatar, false))}</KnsShelf>}
          {GUEST_SHELVES.map((shelf) => (
            <KnsShelf key={shelf.id} title={shelf.title}>
              {guestsOnShelf(shelf.id).map((avatar) => tile(avatar, avatar === value))}
            </KnsShelf>
          ))}
        </div>
      </div>
    </KnsDialog>
  );
}
