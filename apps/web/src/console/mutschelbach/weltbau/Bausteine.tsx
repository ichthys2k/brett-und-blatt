import { HudIconView } from '@brett-und-blatt/hud';
import { symbolIcon } from '@brett-und-blatt/hud/light';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PaletteEintrag } from '@brett-und-blatt/weltbau';
import { vorschauBild } from './vorschau';

/*
 * Kleine Bausteine der immersiven Editor-Oberfläche (22.12.2026): Symbolknöpfe, Schwebeflächen und Palettenkacheln mit
 * 3D-Vorschaubild. Nichts davon trägt Schrift außer Hinweisen (Tooltip) und den Namen der aufgeklappten Schublade.
 */

export const SCHWEBE: CSSProperties = {
  background: 'rgba(255,255,255,.9)',
  color: '#2a2118',
  border: '1px solid rgba(60,40,20,.25)',
  borderRadius: 12,
  boxShadow: '0 4px 18px rgba(0,0,0,.25)',
  backdropFilter: 'blur(6px)',
};

export interface IconKnopfProps {
  symbol: string;
  label: string;
  onClick: () => void;
  aktiv?: boolean;
  disabled?: boolean;
  /** Kleiner Tastenhinweis in der Ecke. */
  taste?: string;
  size?: number;
}

/** Symbolknopf mit Tooltip (Name und Taste), 44 px Zielgröße. */
export function IconKnopf({ symbol, label, onClick, aktiv = false, disabled = false, taste, size = 44 }: IconKnopfProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={aktiv}
      title={taste ? `${label} (${taste})` : label}
      disabled={disabled}
      onClick={onClick}
      style={{
        position: 'relative',
        width: size,
        height: size,
        padding: 0,
        display: 'grid',
        placeItems: 'center',
        borderRadius: 12,
        border: aktiv ? '2px solid #2f7bff' : '1px solid rgba(60,40,20,.3)',
        background: aktiv ? '#2f7bff' : 'rgba(255,255,255,.92)',
        color: aktiv ? '#fff' : '#2a2118',
        opacity: disabled ? 0.4 : 1,
        cursor: disabled ? 'default' : 'pointer',
      }}
    >
      <span style={{ display: 'grid', placeItems: 'center', width: 26, height: 26 }}>
        <HudIconView icon={symbolIcon(symbol)} />
      </span>
      {taste && (
        <span aria-hidden="true" style={{ position: 'absolute', right: 3, bottom: 1, font: '600 10px system-ui', opacity: 0.65 }}>
          {taste}
        </span>
      )}
    </button>
  );
}

export function Schwebe({ children, style, ...rest }: { children: ReactNode; style?: CSSProperties; 'data-testid'?: string }) {
  return (
    <div {...rest} style={{ ...SCHWEBE, ...style }}>
      {children}
    </div>
  );
}

/** Vorschaubild eines Teils; wird erst gezeichnet, wenn die Kachel sichtbar wird. */
export function TeilBild({ kit, model, size = 72 }: { kit: string; model: string; size?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [sichtbar, setSichtbar] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') return setSichtbar(true);
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && (setSichtbar(true), io.disconnect()), { rootMargin: '120px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!sichtbar) return;
    let alive = true;
    void vorschauBild(kit, model).then((u) => alive && setSrc(u));
    return () => {
      alive = false;
    };
  }, [sichtbar, kit, model]);
  return (
    <span ref={ref} style={{ display: 'grid', placeItems: 'center', width: size, height: size }}>
      {src ? <img src={src} alt="" width={size} height={size} draggable={false} style={{ display: 'block' }} /> : <span style={{ width: size * 0.5, height: size * 0.5, borderRadius: 8, background: 'rgba(60,40,20,.1)' }} />}
    </span>
  );
}

/** Kachel der Palette: nur das 3D-Teil, der Name steht im Tooltip. Ein Punkt unten rechts zeigt feste Teile (mit Kollision). */
export function PaletteKachel({ e, aktiv, onWahl }: { e: PaletteEintrag; aktiv: boolean; onWahl: (e: PaletteEintrag) => void }) {
  return (
    <button
      type="button"
      aria-label={e.name}
      aria-pressed={aktiv}
      title={`${e.name}${e.fest ? ' (fest)' : ''}`}
      onClick={() => onWahl(e)}
      style={{
        position: 'relative',
        padding: 2,
        borderRadius: 10,
        border: aktiv ? '2px solid #2f7bff' : '1px solid rgba(60,40,20,.2)',
        background: aktiv ? 'rgba(47,123,255,.16)' : 'rgba(255,255,255,.7)',
        cursor: 'pointer',
        lineHeight: 0,
      }}
    >
      <TeilBild kit={e.kit} model={e.model} />
      {e.fest && <span aria-hidden="true" style={{ position: 'absolute', right: 5, bottom: 5, width: 7, height: 7, borderRadius: 2, background: '#6b4a2a' }} />}
    </button>
  );
}
