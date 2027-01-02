/**
 * Eigene Hand und Knöpfe unter dem 3D-Tisch (Plan Abschnitt 2: „Lesbares bleibt 2D“): ein Fächer mit denselben
 * Kartenbildern wie auf dem Tisch. Spielbare Karten tippt man an oder zieht sie nach oben auf den Tisch;
 * Wahlknöpfe (Wunschfarbe, „Weiter“) stehen daneben.
 */
import { isCard, spotKey, type CardObject, type Spot, type TableSpec } from '@brett-und-blatt/engine';
import { cardImage } from '@brett-und-blatt/tisch3d';
import { dragTilt, math, usePointerDrag } from '@brett-und-blatt/ui';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

/** Ab so vielen Knöpfen (Reizwerte im Skat) zeigt die Leiste nur die ersten und „weitere“ zum Aufklappen. */
const MANY_CHOICES = 8;
/** Handy quer: weniger Knöpfe auf einmal, sonst verdecken sie Brett und Bänkchen. */
const MANY_CHOICES_LOW = 6;
/** So weit nach oben (px) muss eine Karte gezogen werden, damit sie als ausgespielt gilt. */
const PLAY_DISTANCE = 56;

export function HandBar({ spec, selection, onTap, onBusy, renderCard }: { /** Richtige Karte des Spiels statt des allgemeinen Kartenbilds. */ renderCard?: (card: string) => ReactNode; spec: TableSpec; selection: { path: Spot[]; lit: Spot[]; cursor: Spot | null }; onTap: (spot: Spot) => void; /** Zeiger, Fokus oder Zug in der eigenen Hand (für den Zeiger am Tisch). */ onBusy?: (busy: boolean) => void }) {
  const [allChoices, setAllChoices] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const [many] = useState(() => (globalThis.matchMedia?.('(max-height: 480px)').matches ? MANY_CHOICES_LOW : MANY_CHOICES));
  // Motive auf Karten laden nach: dann die Leiste neu zeichnen.
  const [, setLoaded] = useState(0);
  const redraw = () => setLoaded((n) => n + 1);
  const hand = spec.zones.find((z) => z.kind === 'hand');
  const lit = new Set(selection.lit.map(spotKey));
  const picked = new Set(selection.path.map(spotKey));
  const buttons = spec.zones.flatMap((z) => (z.kind === 'buttons' ? z.buttons.map((b, i) => ({ spot: { zone: z.id, at: i }, label: b.label, at: b.at })) : [])).filter((b) => !b.at && lit.has(spotKey(b.spot)));
  const cards = hand ? spec.objects.filter(isCard).filter((o) => o.spot.zone === hand.id).sort((a, b) => a.spot.at - b.spot.at) : [];
  const { dragState, bindDrag } = usePointerDrag<CardObject>({
    threshold: 8,
    // Zu kurz gezogen: die Karte federt zurück.
    onDrop: (card, _target, point) => {
      if (point.y > startY - PLAY_DISTANCE) return false;
      onTap(card.spot);
      return true;
    },
  });
  const startY = dragState.startPoint.y;
  const [over, setOver] = useState(false);
  const [focused, setFocused] = useState(false);
  const busy = over || focused || dragState.isDragging;
  useEffect(() => {
    onBusy?.(busy);
  }, [busy, onBusy]);
  useEffect(() => () => onBusy?.(false), [onBusy]);
  if (!hand && buttons.length === 0 && !spec.hint) return null;
  const middle = (cards.length - 1) / 2;
  const turn = Math.min(3, 30 / Math.max(1, cards.length));
  // Nur eine Tafel zum Lesen: Die Antworten werden zu großen Karten.
  const answers = !hand && spec.zones.some((z) => z.kind === 'sign') && spec.zones.every((z) => z.kind === 'sign' || z.kind === 'buttons' || z.kind === 'meter');
  // Viele Tauschmöglichkeiten (Farbe und Form, Wortgitter) verdecken sonst den Tisch.
  const swaps = buttons.filter((b) => b.label.startsWith('Tauschen'));
  const collapsed = swaps.length > 2 && !swapping ? buttons.filter((b) => !b.label.startsWith('Tauschen')) : buttons;
  return (
    <div className={answers ? 'bub-3d-hand bub-3d-answers' : 'bub-3d-hand'} aria-label="Deine Hand">
      {spec.hint && <p className="bub-3d-hint">{spec.hint}</p>}
      <div className="bub-3d-fan" data-own={renderCard ? true : undefined} onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)} onFocus={(e) => setFocused(e.target.matches(':focus-visible'))} onBlur={() => setFocused(false)} data-idle={cards.every((o) => !lit.has(spotKey(o.spot)) && !picked.has(spotKey(o.spot))) || undefined}>
        {cards.map((o, i) => {
          const key = spotKey(o.spot);
          const playable = lit.has(key) || picked.has(key);
          const dragged = dragState.isDragging && dragState.item?.id === o.id;
          const away = i - middle;
          const style = {
            '--fan-turn': `${away * turn}deg`,
            '--fan-drop': `${Math.min(14, away * away * 0.35)}px`,
            ...(dragged ? { transform: `translate(${dragState.delta.x}px, ${dragState.delta.y}px) rotate(${dragTilt(dragState.velocity, 18)}deg) scale(1.2)`, transition: dragState.snapping ? undefined : 'none', zIndex: 60 } : {}),
          } as CSSProperties;
          return (
            <span key={o.id} className="bub-3d-slot">
              <button
                type="button"
                className="bub-3d-card"
                data-playable={playable || undefined}
                data-picked={picked.has(key) || undefined}
                data-cursor={(selection.cursor && spotKey(selection.cursor) === key) || undefined}
                data-dragged={dragged || undefined}
                // Eigene Karten bleiben auch ohne Zug anfassbar (Großansicht).
                disabled={!renderCard && !playable}
                aria-disabled={!playable}
                aria-label={[o.face?.corner, o.face?.center, o.face?.caption, o.face?.text].filter((t, n, all) => t && all.indexOf(t) === n).join(' ')}
                {...(playable ? bindDrag(o) : {})}
                style={{ ...style, touchAction: playable ? 'none' : undefined }}
                onClick={() => playable && onTap(o.spot)}
              >
                {renderCard && o.card ? <span className="bub-3d-own-card">{renderCard(o.card)}</span> : <img src={cardImage(o.face, redraw)} alt="" draggable={false} />}
              </button>
            </span>
          );
        })}
      </div>
      <div className="bub-3d-hand-choices">
        {(allChoices || collapsed.length <= many ? collapsed : collapsed.slice(0, many - 2)).map((b) => (
          <button key={spotKey(b.spot)} type="button" className="bub-3d-choice" onClick={() => onTap(b.spot)}>
            {math(b.label)}
          </button>
        ))}
        {swaps.length > 2 && (
          <button type="button" className="bub-3d-choice" aria-expanded={swapping} onClick={() => setSwapping((v) => !v)}>
            {swapping ? 'Tauschen schließen' : `Tauschen … (${swaps.length})`}
          </button>
        )}
        {collapsed.length > many && (
          <button type="button" className="bub-3d-choice" aria-expanded={allChoices} onClick={() => setAllChoices((a) => !a)}>
            {allChoices ? 'weniger' : `… weitere (${collapsed.length - (many - 2)})`}
          </button>
        )}
      </div>
    </div>
  );
}
