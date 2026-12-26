import type { TournamentView } from '@brett-und-blatt/online';
import { KnsButton, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { CeremonyArt, Confetti } from '../../components/Ceremony';
import { t, type MessageKey } from '../../i18n';
import { sound, useSoundSettings } from '../../lib/sound';
import { tournamentHonors, type Honor, type HonorResult } from '../../lib/tournamentHonors';
import { HONOR_EMOJI } from './honorEmoji';

/*
 * Siegerehrung eines beendeten Turniers: groß für Fernseher oder Laptop. Nacheinander bekommt jede Person ihren
 * Moment, dann folgen die Plätze 3, 2 und 1, zum Schluss alle zusammen.
 */

const PLACE_ART = ['pokal-gold', 'pokal-silber', 'pokal-bronze'] as const;
const MEDALS = ['🥇', '🥈', '🥉'];

type Step = { kind: 'intro' } | { kind: 'honor'; honor: Honor } | { kind: 'place'; place: number; player: string } | { kind: 'all' };

/** Vorhandene Klänge (Katalog): Applaus je Auszeichnung, Fanfare für die Plätze, großer Jubel für Platz 1 und zum Schluss. */
const HONOR_SOUNDS = ['nh-applaus', 'nh-hoftag', 'nh-jubel'] as const;

/** Ton zu einem Schritt; Lautstärke und „Effekte aus“ gelten wie überall. */
function playStep(step: Step): void {
  if (step.kind === 'honor') sound.play('nh-applaus');
  else if (step.kind === 'place') {
    sound.play('nh-hoftag');
    sound.play(step.place === 1 ? 'nh-jubel' : 'nh-applaus', { delay: 1.4 });
  } else if (step.kind === 'all') sound.play('nh-jubel');
}

/** Schlussmusik aus dem „Großen Preis“ (mit Google erzeugt); liegt schon im Klang-Repo bei der Enten-Rallye. */
const MUSIC_URL = `${import.meta.env.BASE_URL}klaenge/duck-rally/Victory_Lap.mp3`;

/** Läuft in Schleife, solange die Ehrung offen ist. Regler „Musik“ und „Musik aus“ gelten. */
function useHonorMusic(): void {
  const settings = useSoundSettings();
  // Das Stück ist lauter als die übrige Musik, darum etwas zurückgenommen, damit der Applaus durchkommt.
  const volume = settings.musicOff ? 0 : Math.max(0, Math.min(1, settings.music)) * 0.8;
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const element = new Audio(MUSIC_URL);
    element.loop = true;
    audio.current = element;
    return () => {
      element.pause();
      audio.current = null;
    };
  }, []);
  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    element.volume = volume;
    if (volume === 0) {
      element.pause();
      return;
    }
    // Manche Browser erlauben den Ton erst beim nächsten Tippen. Wer schon geschlossen ist, darf dabei nicht wieder loslegen.
    let stale = false;
    const start = () => void element.play().catch(() => {});
    element.play().catch(() => {
      if (!stale) window.addEventListener('pointerdown', start, { once: true });
    });
    return () => {
      stale = true;
      window.removeEventListener('pointerdown', start);
    };
  }, [volume]);
}

const awardName = (honor: Honor) => t(`tournament.honor.${honor.award}` as MessageKey);
const reasonText = (honor: Honor) => t(honor.reason.key, honor.reason.params);

function recordText(result: HonorResult, id: string): string {
  const s = result.stats.get(id);
  if (!s || s.played === 0) return '';
  const key = `tournament.honors.${s.wins === 1 ? 'recordOneWin' : 'record'}.${s.played === 1 ? 'one' : 'many'}` as MessageKey;
  return t(key, { w: s.wins, n: s.played });
}

/** Haben zwei auf den vorderen Plätzen gleich viele Punkte? */
function hasTie(view: TournamentView, podium: string[]): boolean {
  const points = new Map(view.table.map((r) => [r.player, r.points]));
  return view.table.length > 0 && podium.some((id) => view.table.some((r) => r.player !== id && r.points === points.get(id)));
}

function usePlayers(view: TournamentView) {
  return useMemo(() => new Map(view.players.map((p) => [p.id, p])), [view.players]);
}

/** Auszeichnungen als Liste auf der Turnierseite, damit alle ihre auch am eigenen Gerät sehen. */
export function HonorList({ view }: { view: TournamentView }) {
  const players = usePlayers(view);
  const { others } = useMemo(() => tournamentHonors(view), [view]);
  if (others.length === 0) return null;
  return (
    <KnsSection title={t('tournament.honors.awards')}>
      {[...others].reverse().map((honor) => (
        <KnsInfoRow key={honor.player} label={`${players.get(honor.player)?.avatar ?? ''} ${players.get(honor.player)?.name ?? ''}`} hint={reasonText(honor)} value={`${HONOR_EMOJI[honor.award] ?? '🎖️'} ${awardName(honor)}`} />
      ))}
    </KnsSection>
  );
}

export function TournamentHonors({ view, onClose }: { view: TournamentView; onClose: () => void }) {
  const players = usePlayers(view);
  const result = useMemo(() => tournamentHonors(view), [view]);
  const steps = useMemo<Step[]>(
    () => [
      { kind: 'intro' },
      ...result.others.map((honor) => ({ kind: 'honor' as const, honor })),
      ...result.podium.map((player, i) => ({ kind: 'place' as const, place: i + 1, player })).reverse(),
      { kind: 'all' },
    ],
    [result],
  );
  const [index, setIndex] = useState(0);
  useHonorMusic();
  const at = Math.min(index, steps.length - 1);
  const step = steps[at]!;
  const forward = useCallback(() => setIndex((i) => Math.min(i + 1, steps.length - 1)), [steps.length]);
  const back = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);
  useEffect(() => sound.preload(HONOR_SOUNDS), []);
  useEffect(() => playStep(step), [step]);
  useEffect(() => {
    // Bild-auf/Bild-ab schickt auch die Fernbedienung zum Weiterblättern.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'PageDown') forward();
      else if (e.key === 'PageUp') back();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, forward, back]);

  const person = (id: string, size: 'big' | 'small') => {
    const p = players.get(id);
    return (
      <>
        <span className={`kns-honors-avatar kns-honors-avatar-${size}`}>
          <Avatar value={p?.avatar ?? ''} large={size === 'big'} />
        </span>
        <span className="kns-honors-name">{p?.name}</span>
        {p?.members && p.members.length > 0 && <span className="kns-honors-note">{p.members.join(' · ')}</span>}
      </>
    );
  };

  return (
    <div className="kns-honors" role="dialog" aria-modal="true" aria-label={t('tournament.honors.title')}>
      {(step.kind === 'place' || step.kind === 'all') && <Confetti key={at} />}
      <header className="kns-honors-head">
        <h1>🏆 {view.settings.name}</h1>
        <KnsButton onClick={onClose}>{t('tournament.boardClose')}</KnsButton>
      </header>
      <main className="kns-honors-stage" aria-live="polite">
        {step.kind === 'intro' && (
          <div className="kns-honors-card">
            <CeremonyArt name="kranz" emoji="🎉" />
            <h2>{t('tournament.honors.title')}</h2>
            <p>{t('tournament.honors.intro', { n: result.others.length + result.podium.length })}</p>
          </div>
        )}
        {step.kind === 'honor' && (
          <div key={step.honor.player} className="kns-honors-card">
            {person(step.honor.player, 'big')}
            <h2>
              <span aria-hidden="true">{HONOR_EMOJI[step.honor.award] ?? '🎖️'} </span>
              {awardName(step.honor)}
            </h2>
            <p>{reasonText(step.honor)}</p>
          </div>
        )}
        {step.kind === 'place' && (
          <div key={step.player} className="kns-honors-card" data-place={step.place}>
            <CeremonyArt name={PLACE_ART[step.place - 1]!} emoji={MEDALS[step.place - 1]!} />
            <h2>{t('tournament.honors.place', { n: step.place })}</h2>
            {person(step.player, 'big')}
            <p>{recordText(result, step.player)}</p>
          </div>
        )}
        {step.kind === 'all' && (
          <div className="kns-honors-all">
            <h2>{t('tournament.honors.thanks')}</h2>
            <ol className="kns-honors-podium">
              {result.podium.map((id, i) => (
                <li key={id} data-place={i + 1}>
                  <strong>{MEDALS[i]}</strong>
                  {person(id, 'small')}
                  <span className="kns-honors-note">{recordText(result, id)}</span>
                </li>
              ))}
            </ol>
            {hasTie(view, result.podium) && <p className="kns-honors-note">{t('tournament.honors.tie')}</p>}
            <ul className="kns-honors-grid">
              {[...result.others].reverse().map((honor) => (
                <li key={honor.player}>
                  {person(honor.player, 'small')}
                  <span className="kns-honors-award">
                    <span aria-hidden="true">{HONOR_EMOJI[honor.award] ?? '🎖️'} </span>
                    {awardName(honor)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
      <footer className="kns-honors-foot">
        <KnsButton onClick={back} disabled={at === 0}>
          {t('tournament.honors.back')}
        </KnsButton>
        <KnsButton variant="primary" size="l" data-kns-autofocus="" onClick={step.kind === 'all' ? onClose : forward}>
          {step.kind === 'all' ? t('tournament.boardClose') : t(at === 0 ? 'tournament.honors.start' : 'tournament.honors.next')}
        </KnsButton>
        <KnsButton onClick={() => setIndex(steps.length - 1)} disabled={step.kind === 'all'}>
          {t('tournament.honors.all')}
        </KnsButton>
      </footer>
    </div>
  );
}
