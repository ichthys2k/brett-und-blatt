import type { CardId } from '@brett-und-blatt/engine';
import { PlayingCard } from '@brett-und-blatt/ui';
import { useEffect, useLayoutEffect, useRef } from 'react';

type DeckStyle = Parameters<typeof PlayingCard>[0]['deckStyle'];

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Fester Pseudo-Zufall aus einer Zahl: gleiche Karte, gleiche leichte Schräglage. */
function tiltOf(seed: number): number {
  return ((Math.imul(seed + 11, 2654435761) >>> 0) % 7 - 3) * 0.6;
}

/** Kartenstapel am Tisch: von hier fliegen die Karten beim Geben los. */
export function Talon() {
  return (
    <span className="poker-quiet-talon" data-poker-talon aria-hidden="true">
      {[3, 2, 1, 0].map((k) => (
        <span key={k} className="poker-quiet-talon-card" style={{ ['--k' as string]: k }}>
          <PlayingCard card={null} />
        </span>
      ))}
    </span>
  );
}

/**
 * Karte mit Austeilen und Umdrehen. Beim Einhängen (`fly`) fliegt sie vom Kartenstapel an ihren Platz,
 * eine offene Karte dreht sich dabei um; geht eine Karte später von verdeckt auf offen, dreht sie sich an Ort und Stelle.
 * Die Animation sieht nur, was die Sicht ohnehin zeigt: `card` ist null, solange die Karte dem Betrachter verborgen ist.
 */
export function DealtCard({ card, deckStyle, fly, delay = 0, seed = 0 }: { card: CardId | null; deckStyle: DeckStyle; fly: boolean; delay?: number; seed?: number }) {
  const outer = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const prev = useRef<CardId | null>(card);

  useLayoutEffect(() => {
    const el = outer.current;
    if (!el || !fly || typeof el.animate !== 'function') return;
    if (reducedMotion()) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: Math.min(delay, 300), fill: 'backwards' });
      return;
    }
    const talon = el.closest('.poker-quiet')?.querySelector('[data-poker-talon]');
    const a = el.getBoundingClientRect();
    const t = talon?.getBoundingClientRect();
    if (!t || a.width === 0) return;
    const dx = t.left + t.width / 2 - (a.left + a.width / 2);
    const dy = t.top + t.height / 2 - (a.top + a.height / 2);
    const scale = Math.max(0.3, Math.min(1.2, t.width / a.width));
    const spin = tiltOf(seed) * 6;
    const timing: KeyframeAnimationOptions = { duration: 460, delay, easing: 'cubic-bezier(0.22, 0.8, 0.3, 1)', fill: 'backwards' };
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) rotate(${spin}deg) scale(${scale})`, opacity: 0.9 },
        { transform: `translate(${dx * 0.1}px, ${dy * 0.1 - 10}px) rotate(${spin * 0.2}deg) scale(1.04)`, opacity: 1, offset: 0.8 },
        { transform: 'none', opacity: 1 },
      ],
      timing,
    );
    if (card !== null && inner.current) inner.current.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], { ...timing, easing: 'ease-in-out' });
    // Nur beim Einhängen: spätere Änderungen laufen im nächsten Effekt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (prev.current === null && card !== null && inner.current && !reducedMotion() && typeof inner.current.animate === 'function') {
      inner.current.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], { duration: 420, easing: 'ease-in-out' });
    }
    prev.current = card;
  }, [card]);

  return (
    <span ref={outer} className="poker-dealt" style={{ ['--tilt' as string]: `${tiltOf(seed)}deg` }}>
      <span className="poker-dealt-mid">
        <span ref={inner} className="poker-dealt-inner">
          {card !== null && (
            <span className="poker-dealt-face">
              <PlayingCard card={card} deckStyle={deckStyle} />
            </span>
          )}
          <span className={`poker-dealt-face ${card !== null ? 'poker-dealt-back' : ''}`}>
            <PlayingCard card={null} deckStyle={deckStyle} />
          </span>
        </span>
      </span>
    </span>
  );
}

/** Lässt den Pot-Stapel nach dem Ende einer Hand zum Gewinner fliegen (nur Optik, nur aus der Sicht). */
export function flyPotTo(from: { html: string; rect: DOMRect }, target: Element | null | undefined) {
  if (!target || reducedMotion() || typeof document === 'undefined') return;
  const ghost = document.createElement('span');
  ghost.innerHTML = from.html;
  Object.assign(ghost.style, { position: 'fixed', left: `${from.rect.left}px`, top: `${from.rect.top}px`, pointerEvents: 'none', zIndex: '60' });
  document.body.appendChild(ghost);
  const b = target.getBoundingClientRect();
  const dx = b.left + b.width / 2 - (from.rect.left + from.rect.width / 2);
  const dy = b.top + b.height / 2 - (from.rect.top + from.rect.height / 2);
  const anim = ghost.animate(
    [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 24}px) scale(1.15)`, opacity: 1, offset: 0.45 }, { transform: `translate(${dx}px, ${dy}px) scale(0.7)`, opacity: 0 }],
    { duration: 900, easing: 'ease-in-out' },
  );
  const done = () => ghost.remove();
  anim.onfinish = done;
  anim.oncancel = done;
}
