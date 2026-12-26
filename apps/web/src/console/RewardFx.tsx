import { isStickerLook } from '@brett-und-blatt/ui';
import { formatPretzels, activePastry, pastryText } from '@brett-und-blatt/brezelbach';
import { useEffect, useRef, useState } from 'react';
import heraldUrl from '../../../../packages/games/marketplace/src/ui/figures/herald.webp';
import paintedStarUrl from '../assets/brezelbach/stern-bethlehem.webp';
import stickerStarUrl from '../assets/sticker/brezelbach/stern-bethlehem.svg?no-inline';
import { avatarClipUrls, avatarLargeUrl } from '../lib/avatarArt';
import { loadBrezelbach, usePastry } from '../lib/brezelbachStore';
import { pastryUrl } from './brezelbach/art';
import { announceReward, onRewardQueue, quietRewards, releaseAllPretzels, releasePretzels, takeReward, type RewardCard } from '../lib/rewardFx';
import { useRoute, type Route } from '../lib/router';
import { sound } from '../lib/sound';

/*
 * Belohnungs-Effekt (Cornelius, 28.11.2026): Verdiente Brezeln erscheinen groß in der Mitte des Bildschirms, zählen hoch und
 * fliegen dann mit einem Funkeln in die Kopfzeile zum Vorrat, der erst beim Eintreffen wächst (`lib/rewardFx.ts`). Ein
 * erfüllter Auftrag des Ausrufers bekommt eine eigene, deutlichere Karte mit Konfetti. Nie anklickbar, nie über Eingaben
 * hinweg blockierend (`pointer-events: none`). Bei „weniger Bewegung“ bleibt die Karte ruhig stehen und der Vorrat wächst
 * danach auf einmal. Zeichnen: CSS-Bewegung und Web Animations; ein Notausgang gibt die Brezeln immer wieder frei.
 */

const SHOW_MS = { bake: 1900, quest: 3000, praise: 3600 } as const;
/** Mit Bote bleibt die Karte etwas länger, damit das Passtier ankommen kann. */
const MESSENGER_EXTRA_MS = 700;
const COUNT_MS = 900;
/** Höchstens so viele fliegende Brezeln je Karte. */
const SPRITES_MAX = 14;
const FAILSAFE_MS = 9000;
const CONFETTI = 22;
const CONFETTI_COLORS = ['#e0a526', '#c8372d', '#3f8f4f', '#f5d36b', '#4a78c2'];

/** Seiten, auf denen eine 3D-Welt läuft. */
const ROUTES_3D: ReadonlySet<Route['name']> = new Set(['world', 'minigolf', 'obstacleRace', 'figurenzauber', 'playground', 'movementLab', 'dorf', 'mutschelbachKenney', 'mutschelbachBau', 'demo']);

const calm = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Ziel des Flugs: der Vorrat in der Kopfzeile. */
function targetOf(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-kns-id="header-stube"]');
}

function pulse(el: HTMLElement | null, big: boolean): void {
  if (!el) return;
  const cls = big ? 'kns-reward-hit-big' : 'kns-reward-hit';
  el.classList.remove('kns-reward-hit', 'kns-reward-hit-big');
  void el.offsetWidth;
  el.classList.add(cls);
  window.setTimeout(() => el.classList.remove(cls), big ? 700 : 260);
}

export function RewardFx() {
  const [card, setCard] = useState<RewardCard | null>(null);
  const [out, setOut] = useState(false);
  const pastry = usePastry();
  const busy = useRef(false);
  const num = useRef<HTMLSpanElement>(null);
  const cardEl = useRef<HTMLDivElement>(null);
  const sprites = useRef<HTMLDivElement>(null);
  const in3d = ROUTES_3D.has(useRoute().name);

  // In 3D verschwinden auch die gerade sichtbare Karte und ihre fliegenden Brezeln (die Ebene bleibt nur ausgeblendet).
  useEffect(() => (in3d ? quietRewards() : undefined), [in3d]);

  // Karten der Reihe nach abarbeiten.
  useEffect(() => {
    let alive = true;
    const pump = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        for (let next = takeReward(); next && alive; next = takeReward()) {
          await play(next);
          await wait(220);
        }
      } finally {
        busy.current = false;
        if (!alive) releaseAllPretzels();
      }
    };

    const play = async (c: RewardCard): Promise<void> => {
      let released = 0;
      const release = (n: number) => {
        const part = Math.min(n, c.pretzels - released);
        if (part > 0) {
          released += part;
          releasePretzels(part);
        }
      };
      const failsafe = window.setTimeout(() => release(c.pretzels), FAILSAFE_MS);
      try {
        setOut(false);
        setCard(c);
        await wait(30);
        sound.play(c.kind === 'bake' ? 'nh-wappen-stempel' : 'nh-herold');
        countUp(c.pretzels);
        await wait(SHOW_MS[c.kind] + (c.messenger ? MESSENGER_EXTRA_MS : 0));
        const target = targetOf();
        if (c.pretzels <= 0) {
          // Lob ohne Brezeln: Karte nur ausblenden.
          if (!calm()) {
            setOut(true);
            await wait(420);
          }
        } else if (calm() || !target || !cardEl.current || typeof cardEl.current.animate !== 'function' || document.hidden) {
          release(c.pretzels);
          pulse(target, true);
        } else {
          setOut(true);
          await fly(c, target, release);
        }
      } catch {
        release(c.pretzels);
      } finally {
        window.clearTimeout(failsafe);
        release(c.pretzels);
        setCard(null);
        setOut(false);
      }
    };

    const countUp = (value: number) => {
      const el = num.current;
      if (!el) return;
      if (calm()) {
        el.textContent = formatPretzels(value);
        return;
      }
      const start = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - start) / COUNT_MS);
        const eased = 1 - Math.pow(1 - k, 3);
        if (num.current) num.current.textContent = formatPretzels(value * eased);
        if (k < 1) window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
    };

    const fly = async (c: RewardCard, target: HTMLElement, release: (n: number) => void): Promise<void> => {
      const layer = sprites.current;
      const from = (num.current ?? cardEl.current!).getBoundingClientRect();
      const to = target.getBoundingClientRect();
      if (!layer) {
        release(c.pretzels);
        return;
      }
      const ox = from.left + from.width / 2;
      const oy = from.top + from.height / 2;
      const tx = to.left + to.width / 2;
      const ty = to.top + to.height / 2;
      const count = Math.min(SPRITES_MAX, 6 + Math.floor(Math.log10(Math.max(10, c.pretzels))) * 2);
      const share = c.pretzels / count;
      let lastTick = 0;
      const flights = Array.from({ length: count }, (_, i) => {
        const img = document.createElement('img');
        img.src = pastryUrl(activePastry(loadBrezelbach())) ?? '';
        img.alt = '';
        img.className = 'kns-reward-sprite';
        layer.appendChild(img);
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
        const radius = 50 + Math.random() * 90;
        const bx = ox + Math.cos(angle) * radius;
        const by = oy + Math.sin(angle) * radius * 0.7;
        const half = 15;
        const animation = img.animate(
          [
            { transform: `translate(${ox - half}px, ${oy - half}px) scale(0.3) rotate(0deg)`, opacity: 0 },
            { transform: `translate(${bx - half}px, ${by - half}px) scale(1.15) rotate(${(Math.random() - 0.5) * 120}deg)`, opacity: 1, offset: 0.28 },
            { transform: `translate(${tx - half}px, ${ty - half}px) scale(0.45) rotate(${(Math.random() - 0.5) * 240}deg)`, opacity: 0.95 },
          ],
          { duration: 820, delay: i * 55, easing: 'cubic-bezier(0.45, 0, 0.85, 0.45)', fill: 'both' },
        );
        return animation.finished.then(() => {
          release(share);
          pulse(target, false);
          const now = performance.now();
          if (now - lastTick > 70) {
            lastTick = now;
            sound.play('skat-druecken');
          }
          img.remove();
        });
      });
      await Promise.all(flights);
      release(c.pretzels);
      pulse(target, true);
      sound.play('nh-gold-glanz');
    };

    const off = onRewardQueue(() => void pump());
    void pump();
    return () => {
      alive = false;
      off();
    };
  }, []);

  // Zum Ausprobieren im Dev-Server: `__bubReward(12345)` oder `__bubReward(900, true)` für den Auftrag des Ausrufers.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__bubReward = (pretzels: number, quest = false) =>
      announceReward(quest ? { kind: 'quest', pretzels, title: 'Auftrag des Ausrufers erfüllt!', quest: 'Spiele drei verschiedene Spiele.', detail: '10 Min. Backzeit als Festmutscheln' } : { kind: 'bake', pretzels, title: 'Mutscheln verdient!', detail: '5 Min. Backzeit · Zunfttag der Müller' });
  }, []);

  // Nur die Währung im Detail anpassen: Namen von Fundstücken und Worte der Familie bleiben, wie sie sind.
  const detailText = card && card.kind !== 'praise' ? card.detail?.replaceAll('Backzeit als Festmutscheln', pastryText('Backzeit als Festmutscheln', pastry)) : card?.detail;

  const confetti = useRef(
    Array.from({ length: CONFETTI }, (_, i) => ({
      dx: Math.round((Math.random() - 0.5) * 360),
      dy: Math.round(-80 - Math.random() * 190),
      rot: Math.round((Math.random() - 0.5) * 720),
      delay: Math.round(Math.random() * 180),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]!,
    })),
  ).current;

  return (
    <div className="kns-reward-layer" aria-live="polite" hidden={in3d}>
      {card && (
        <div ref={cardEl} className={`kns-reward-card kns-reward-${card.kind}${out ? ' kns-reward-out' : ''}`} role="status" key={card.id}>
          <span className="kns-reward-rays" aria-hidden="true" />
          {card.kind === 'quest' && (
            <span className="kns-reward-confetti" aria-hidden="true">
              {confetti.map((c, i) => (
                <i key={i} style={{ ['--dx' as string]: `${c.dx}px`, ['--dy' as string]: `${c.dy}px`, ['--rot' as string]: `${c.rot}deg`, animationDelay: `${c.delay}ms`, background: c.color }} />
              ))}
            </span>
          )}
          {card.kind === 'praise' ? (
            <span className="kns-reward-icon kns-reward-stamp" aria-hidden="true">
              {card.stamp ?? '💌'}
            </span>
          ) : (
            <img className={`kns-reward-icon${card.icon === 'gold' ? ' kns-reward-icon-gold' : ''}`} src={card.kind === 'quest' ? heraldUrl : card.icon === 'star' ? (isStickerLook() ? stickerStarUrl : paintedStarUrl) : pastryUrl(pastry)} alt="" draggable={false} />
          )}
          {card.messenger && <Messenger emoji={card.messenger} />}
          <p className="kns-reward-title">{card.kind === 'praise' ? card.title : pastryText(card.title, pastry)}</p>
          {card.quest && <p className="kns-reward-task">„{card.quest}“</p>}
          {card.pretzels > 0 && (
            <p className="kns-reward-count">
              <span className="kns-reward-figure">
                +<span ref={num}>0</span>
              </span>{' '}
              <span className="kns-reward-unit">{pastryText(card.kind === 'quest' ? 'Festmutscheln' : 'Mutscheln', pastry)}</span>
            </p>
          )}
          {card.detail && <p className={`kns-reward-detail${card.kind === 'praise' ? ' kns-reward-note' : ''}`}>{card.kind === 'praise' ? `„${card.detail}“` : detailText}</p>}
          <span className="kns-reward-sr">
            {card.kind === 'praise' ? card.title : pastryText(card.title, pastry)} {card.quest ?? ''} {card.pretzels > 0 ? pastryText(`Plus ${formatPretzels(card.pretzels)} ${card.kind === 'quest' ? 'Festmutscheln' : 'Mutscheln'}.`, pastry) : ''} {detailText ?? ''}
          </span>
        </div>
      )}
      <div ref={sprites} className="kns-reward-sprites" aria-hidden="true" />
    </div>
  );
}

/**
 * Bote (#1577): Das Passtier des Kindes läuft von links herein und bringt die Karte – als bewegte Schleife, wenn es eine
 * gibt und Bewegung erlaubt ist, sonst als gemaltes Porträt oder Emoji.
 */
function Messenger({ emoji }: { emoji: string }) {
  const clips = calm() ? [] : avatarClipUrls(emoji);
  const still = avatarLargeUrl(emoji);
  return (
    <span className="kns-reward-messenger" aria-hidden="true">
      {clips.length > 0 ? (
        <video autoPlay muted loop playsInline poster={still}>
          {clips.map((c) => (
            <source key={c.src} src={c.src} type={c.type} />
          ))}
        </video>
      ) : still ? (
        <img src={still} alt="" draggable={false} />
      ) : (
        <span className="kns-reward-messenger-emoji">{emoji}</span>
      )}
    </span>
  );
}
