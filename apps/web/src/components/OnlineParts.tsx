import {
  AVATARS,
  MAX_NAME_LENGTH,
  PHRASES,
  REACTIONS,
  ROOM_CODE_LENGTH,
  ROOM_EMOJIS,
  SIGNAL_INTERVAL_MS,
  SIGNAL_MAX_PER_WINDOW,
  SIGNAL_WINDOW_MS,
  type MemberInfo,
} from '@brett-und-blatt/online';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { renderSVG } from 'uqr';
import { t, type MessageKey } from '../i18n';
import type { Signal } from '../lib/online';
import type { Profile } from '../lib/storage';
import { Button } from './controls';
import { useDismiss } from './useDismiss';
import { Avatar } from './Avatar';
import { PaintedIcon } from '@brett-und-blatt/ui';
import type { Reaction } from '@brett-und-blatt/online';
import { ENCOUNTERS, figureReaction, reactionEmoji, reactionUnlock } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton } from '@brett-und-blatt/ui';
import { useWheel } from '../lib/wheelStore';
import { crestProgress } from '../lib/crestStore';

/** Gemaltes Bild je Reaktion (#1518), in der Reihenfolge von `REACTIONS`; über die Leitung geht weiter das Emoji. */
const REACTION_NAMES = ['daumen', 'klatschen', 'lachen', 'staunen', 'gruebeln', 'grinsen', 'skeptisch', 'schreck', 'feiern', 'herz', 'winken'] as const;
const REACTION_ART = Object.fromEntries(REACTIONS.map((emoji, index) => [emoji, `reaktion-${REACTION_NAMES[index]}`])) as Record<Reaction, string>;

/** Spitzname und Bild – mehr gibt niemand von sich preis. */
export function ProfileForm({ initial, onSave, submitLabel }: { initial: Profile | null; onSave: (profile: Profile) => void; submitLabel: string }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [avatar, setAvatar] = useState(initial?.avatar ?? AVATARS[0]);
  const [error, setError] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Beim ersten Rendern zum bereits ausgewählten Avatar scrollen
  useEffect(() => {
    if (avatar) {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-avatar="${CSS.escape(avatar)}"]`);
      el?.scrollIntoView({ block: 'nearest' });
    }
  }, []);

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError(true);
    onSave({ name: trimmed, avatar });
  };

  const pickRandom = () => {
    const next = AVATARS[Math.floor(Math.random() * AVATARS.length)];
    setAvatar(next);
    requestAnimationFrame(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-avatar="${CSS.escape(next)}"]`);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex items-end gap-3">
        <label className="block flex-1 space-y-1">
          <span className="text-sm font-medium">{t('online.name')}</span>
          <input
            className="min-h-11 w-full rounded-xl border border-line bg-surface px-3"
            value={name}
            maxLength={MAX_NAME_LENGTH}
            placeholder={t('online.namePlaceholder')}
            autoComplete="nickname"
            onChange={(event) => {
              setName(event.target.value);
              setError(false);
            }}
          />
          <span className="block text-xs text-muted">{t('online.nameHint')}</span>
        </label>
        <div className="flex flex-col items-center gap-1">
          <span className="text-xs text-muted">{t('online.avatar')}</span>
          <div
            className="grid size-11 place-items-center rounded-xl bg-accent/20 text-2xl ring-2 ring-accent shadow-sm"
            aria-label={`Ausgewählt: ${avatar}`}
            title={`Ausgewählt: ${avatar}`}
          >
            <Avatar value={avatar} />
          </div>
        </div>
      </div>
      {error && <p className="text-sm text-danger">{t('online.badName')}</p>}

      <fieldset className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <legend className="text-sm font-medium">{t('online.avatar')}</legend>
          <button
            type="button"
            onClick={pickRandom}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink transition hover:bg-surface-3 active:scale-95"
            title={t('online.avatarRandom')}
          >
            <span aria-hidden="true">🎲</span>
            <span>{t('online.avatarRandom')}</span>
          </button>
        </div>

        {/* Flache Auswahl ohne Kategorien */}
        <div
          ref={listRef}
          className="flex max-h-72 flex-wrap gap-1 overflow-y-auto rounded-xl border border-line/50 bg-surface/50 p-2 sm:max-h-84"
        >
          {AVATARS.map((emoji) => {
            const isSelected = emoji === avatar;
            return (
              <button
                key={emoji}
                type="button"
                data-avatar={emoji}
                aria-pressed={isSelected}
                className={`grid size-11 shrink-0 place-items-center rounded-xl text-2xl transition hover:scale-105 active:scale-95 ${
                  isSelected ? 'bg-accent/20 ring-2 ring-accent' : 'bg-surface-2 hover:bg-surface-3'
                }`}
                onClick={() => setAvatar(emoji)}
              >
                <Avatar value={emoji} />
              </button>
            );
          })}
        </div>
      </fieldset>

      <Button variant="primary" type="submit" className="w-full">
        {submitLabel}
      </Button>
    </form>
  );
}

/** Raumcode eingeben, ohne Tastatur: die vier Bilder antippen. */
export function EmojiKeypad({ onComplete, length = ROOM_CODE_LENGTH }: { onComplete: (code: string) => void; length?: number }) {
  const [parts, setParts] = useState<string[]>([]);
  // Jede Eingabe baut auf dem neuesten Stand auf – auch bei sehr schnellem Tippen.
  const add = (emoji: string) => setParts((current) => (current.length >= length ? current : [...current, emoji]));
  const complete = parts.length === length ? parts.join('') : null;
  useEffect(() => {
    if (complete) onComplete(complete);
    // onComplete absichtlich nicht als Abhängigkeit: Nur ein neuer vollständiger Code löst aus.
  }, [complete]);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="flex flex-1 justify-center gap-2" aria-live="polite">
          {Array.from({ length }, (_, i) => (
            <span key={i} className="bub-roomcode grid size-10 place-items-center rounded-xl border border-line bg-surface text-2xl sm:size-12 sm:text-3xl">
              {parts[i] ?? ''}
            </span>
          ))}
        </div>
        <Button variant="ghost" aria-label={t('online.codeDelete')} title={t('online.codeDelete')} disabled={parts.length === 0} onClick={() => setParts(parts.slice(0, -1))}>
          ⌫
        </Button>
      </div>
      <div className="mx-auto grid max-w-xs grid-cols-4 gap-2">
        {ROOM_EMOJIS.map((emoji) => (
          <button key={emoji} type="button" className="bub-roomcode grid aspect-square place-items-center rounded-xl bg-surface-2 text-3xl hover:bg-line" onClick={() => add(emoji)}>
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

/** QR-Code als SVG – erzeugt aus der eigenen Einladungsadresse, ohne fremden Dienst. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const svg = useMemo(() => renderSVG(text, { border: 2, whiteColor: '#ffffff', blackColor: '#1f2328' }), [text]);
  return <div role="img" aria-label={label} className="mx-auto w-full max-w-56 overflow-hidden rounded-xl bg-white [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/**
 * Emoji-Reaktionen und Schnellnachrichten – freien Text gibt es nicht. Am Tisch nur ein Knopf 💬 in der Kopfzeile,
 * der immer zu sehen ist; Emojis und Sätze klappen erst beim Antippen auf, damit das Spielfeld den Platz behält.
 */
export function ReactionMenu({
  onReact,
  onSay,
  onFigure,
  peers = [],
  onEncounter,
  phrases: tablePhrases = PHRASES,
  inBar,
}: {
  onReact: (emoji: string, clip?: string) => void;
  /** Mit Spielfigur (#1585): zeigt zusätzlich die Reaktionen des eigenen Rads, die Figur spielt sie bei allen ab. */
  onFigure?: boolean;
  /** Begegnungen (#1585): andere Mitglieder mit Figur; nur bei mindestens einem wird der Abschnitt gezeigt. */
  peers?: { id: string; name: string }[];
  onEncounter?: (peer: string, kind: string) => void;
  onSay: (phrase: string) => void;
  phrases?: readonly string[];
  /** Kopfzeile über dem Tisch (Spieler rundum): Das Menü klappt nach rechts unten auf statt neben der Seitenleiste. */
  inBar?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [peerId, setPeerId] = useState('');
  const peer = peers.find((p) => p.id === peerId) ?? peers[0];
  const wheel = useWheel();
  const progress = useMemo(() => crestProgress(), []);
  const box = useRef<HTMLDivElement>(null);
  const [timestamps, setTimestamps] = useState<number[]>([]);
  const [cooldown, setCooldown] = useState(false);
  const [, setTick] = useState(0);

  useDismiss(open, useCallback(() => setOpen(false), []), box);

  const now = Date.now();
  const recent = timestamps.filter((t) => now - t < SIGNAL_WINDOW_MS);
  const isRateLimited = recent.length >= SIGNAL_MAX_PER_WINDOW;
  const disabled = cooldown || isRateLimited;

  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(false), SIGNAL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!isRateLimited) return;
    const oldest = recent[0] ?? now;
    const remaining = Math.max(0, SIGNAL_WINDOW_MS - (Date.now() - oldest) + 50);
    const timer = window.setTimeout(() => setTick((t) => t + 1), remaining);
    return () => window.clearTimeout(timer);
  }, [isRateLimited, recent, now]);

  const trigger = (action: () => void) => {
    if (disabled) return;
    const timestamp = Date.now();
    action();
    setTimestamps((prev) => [...prev.filter((t) => timestamp - t < SIGNAL_WINDOW_MS), timestamp]);
    setCooldown(true);
    setOpen(false);
  };

  return (
    <div ref={box} className="bub-reactions relative flex-none">
      <Button variant="ghost" className="px-3 text-lg" aria-label={t('online.reactions')} title={t('online.reactions')} aria-expanded={open} onClick={() => setOpen(!open)}>
        💬
      </Button>
      {open && (
        <div
          role="menu"
          aria-label={t('online.reactions')}
          className={`bub-game-panel z-30 max-h-[calc(100dvh-4rem)] space-y-2 overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-md ${inBar ? 'absolute top-full right-0 mt-1 w-72' : 'fixed inset-x-3 top-[calc(env(safe-area-inset-top)+3.5rem)] mx-auto max-w-sm short:top-[calc(env(safe-area-inset-top)+2.75rem)] side:top-12 side:right-auto side:left-2 side:mx-0 side:w-72'}`}
        >
          <div className="flex flex-wrap justify-center gap-1">
            {REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                role="menuitem"
                disabled={disabled}
                className="grid size-10 flex-none place-items-center rounded-full bg-surface-2 text-xl hover:bg-line disabled:pointer-events-none disabled:opacity-40"
                onClick={() => trigger(() => onReact(emoji))}
                aria-label={emoji}
              >
                <PaintedIcon name={REACTION_ART[emoji]} size="1.75rem" />
              </button>
            ))}
          </div>
          {onFigure && (
            <div className="flex flex-wrap justify-center gap-1" aria-label={t('online.figureReactions')}>
              {wheel.map((id, slot) => {
                const lock = reactionUnlock(id, progress);
                const label = figureReaction(id)?.label ?? id;
                return (
                  <button
                    key={`${slot}-${id}`}
                    type="button"
                    role="menuitem"
                    disabled={disabled || lock.locked}
                    aria-label={lock.locked ? t('figure.wheel.locked', { name: label, need: lock.text ?? '' }) : undefined}
                    className="min-h-11 rounded-full bg-surface-2 px-2.5 py-1 text-sm hover:bg-line disabled:pointer-events-none disabled:opacity-40"
                    onClick={() => trigger(() => onReact(reactionEmoji(id), id))}
                  >
                    {lock.locked ? `🔒 ${label} (${lock.text})` : `${reactionEmoji(id)} ${label}`}
                  </button>
                );
              })}
            </div>
          )}
          {onFigure && onEncounter && peer && (
            <div className="space-y-1 border-t border-line pt-2" role="group" aria-label={t('online.encounter.title')}>
              {peers.length > 1 && (
                <select aria-label={t('online.encounter.title')} className="min-h-11 w-full rounded-lg border border-line bg-surface-2 px-2 text-sm" value={peer.id} onChange={(e) => setPeerId(e.target.value)}>
                  {peers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
              <div className="flex flex-wrap justify-center gap-1">
                {ENCOUNTERS.map((kind) => (
                  <button
                    key={kind.id}
                    type="button"
                    role="menuitem"
                    disabled={disabled}
                    aria-label={t('online.encounter.ask', { kind: kind.label, name: peer.name })}
                    className="min-h-11 rounded-full bg-surface-2 px-3 py-1.5 text-sm hover:bg-line disabled:pointer-events-none disabled:opacity-40"
                    onClick={() => trigger(() => onEncounter(peer.id, kind.id))}
                  >
                    {kind.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {isRateLimited && (
            <p className="text-center text-xs text-muted" role="status">
              {t('online.rateLimit')}
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-1 border-t border-line pt-2" aria-label={t('online.phrases')}>
            {tablePhrases.map((phrase) => (
              <button
                key={phrase}
                type="button"
                role="menuitem"
                disabled={disabled}
                className="rounded-full bg-surface-2 px-3 py-1.5 text-sm hover:bg-line disabled:pointer-events-none disabled:opacity-40"
                onClick={() => trigger(() => onSay(phrase))}
              >
                {phraseText(phrase)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function phraseText(phrase: string): string {
  return (PHRASES as readonly string[]).includes(phrase) ? t(`phrase.${phrase}` as MessageKey) : '';
}

/** Kurz eingeblendete Reaktionen der anderen. */
export function SignalToasts({ signals, members }: { signals: Signal[]; members: MemberInfo[] }) {
  if (signals.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-20 flex flex-col items-center gap-1 side:inset-x-auto side:right-4 side:top-4 side:items-end" aria-live="polite">
      {signals.map((signal) => {
        const member = members.find((m) => m.id === signal.from);
        return (
          <div key={signal.id} className="bub-signal flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 shadow-md">
            <span aria-hidden="true">{member?.avatar ? <Avatar value={member.avatar} figure={member.figure} /> : null}</span>
            <span className="text-sm font-medium">{member?.name}</span>
            <span className={signal.kind === 'react' ? 'text-2xl' : 'text-sm'}>
              {signal.kind === 'react' ? (
                REACTION_ART[signal.value as Reaction] ? <PaintedIcon name={REACTION_ART[signal.value as Reaction]} size="2rem" label={signal.value} /> : signal.value
              ) : (
                phraseText(signal.value)
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Hinweisfeld für eine eingehende Begegnungsanfrage (#1585): mit Namen, Ja und Nein; Ablehnen kostet nichts. */
export function EncounterRequestBox({ name, kind, onAnswer }: { name: string; kind: string; onAnswer: (yes: boolean) => void }) {
  const label = ENCOUNTERS.find((k) => k.id === kind)?.label ?? kind;
  return (
    <div className="bub-room-banner fixed inset-x-3 top-16 z-30 mx-auto flex max-w-md flex-col gap-2" role="region" aria-label={t('online.encounter.title')}>
      <KnsBanner
        tone="info"
        title={t('online.encounter.request', { name, kind: label })}
        action={
          <span className="flex gap-2">
            <KnsButton variant="primary" aria-label={`${t('online.encounter.yes')}: ${label} mit ${name}`} onClick={() => onAnswer(true)}>
              {t('online.encounter.yes')}
            </KnsButton>
            <KnsButton aria-label={`${t('online.encounter.no')}: ${label} mit ${name}`} onClick={() => onAnswer(false)}>
              {t('online.encounter.no')}
            </KnsButton>
          </span>
        }
      />
    </div>
  );
}
