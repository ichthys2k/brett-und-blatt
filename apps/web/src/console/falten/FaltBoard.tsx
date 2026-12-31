import type { NetRect } from '@brett-und-blatt/engine';
import type { CSSProperties, ReactNode } from 'react';

/** Raster mit den gelegten Flächen und den Plätzen, die man antippen kann. Alles sind Knöpfe (Finger, Maus, Controller). */
export interface BoardPiece {
  rect: NetRect;
  label: string;
  tone?: 'face' | 'target' | 'marked' | 'picked';
  text?: ReactNode;
  onClick?: () => void;
}

export function FaltBoard({ cols, rows, pieces, label }: { cols: number; rows: number; pieces: readonly BoardPiece[]; label: string }) {
  const style = { '--falt-cols': cols, '--falt-rows': rows } as CSSProperties;
  return (
    <div className="kns-falt-board" role="group" aria-label={label} style={style}>
      {pieces.map((p) => {
        const at: CSSProperties = {
          left: `${(p.rect.x / cols) * 100}%`,
          top: `${(p.rect.y / rows) * 100}%`,
          width: `${(p.rect.w / cols) * 100}%`,
          height: `${(p.rect.h / rows) * 100}%`,
        };
        const cls = `kns-falt-piece kns-falt-piece-${p.tone ?? 'face'}`;
        const key = `${p.tone}:${p.rect.x},${p.rect.y},${p.rect.w},${p.rect.h}`;
        return p.onClick ? (
          <button key={key} type="button" className={cls} style={at} aria-label={p.label} onClick={p.onClick}>
            {p.text}
          </button>
        ) : (
          <div key={key} className={cls} style={at} aria-label={p.label} role="img">
            {p.text}
          </div>
        );
      })}
    </div>
  );
}
