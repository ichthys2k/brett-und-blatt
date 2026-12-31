import { foldNet, type NetRect } from '@brett-und-blatt/engine';
import { useState, type CSSProperties, type ReactNode } from 'react';

/*
 * Ein Netz, das sich mit einem Schieber zum Körper faltet: verschachtelte Flächen mit CSS-3D, ohne three.js, damit es
 * auf jedem Gerät sofort läuft. Gegenüberliegende Flächen haben dieselbe Farbe.
 */

const UNIT = 56;

interface Props {
  faces: readonly NetRect[];
  /** Nach hinten falten: Die bedruckte Seite liegt dann außen. */
  outward?: boolean;
  /** Bild auf einer Fläche statt der Farbe der Gegenseite. */
  mark?: (face: number) => ReactNode;
}

export function Fold3D({ faces, outward = false, mark }: Props) {
  // Immer beim flachen Netz beginnen: Wie es sich faltet, soll erst der Regler zeigen.
  const [t, setT] = useState(0);
  const [spin, setSpin] = useState(30);
  const result = foldNet(faces);
  const minX = Math.min(...faces.map((f) => f.x));
  const minY = Math.min(...faces.map((f) => f.y));
  const width = Math.max(...faces.map((f) => f.x + f.w)) - minX;
  const height = Math.max(...faces.map((f) => f.y + f.h)) - minY;
  const unit = Math.min(UNIT, 260 / Math.max(width, height));
  // Beim Falten rückt der Körper in die Mitte und wird größer. Er steht auf Fläche 0, seine Tiefe gibt eine Nachbarfläche.
  const root = faces[0]!;
  const child = result.hinges.findIndex((h) => h?.parent === 0);
  const side = result.hinges[child]?.side;
  const depth = child < 0 ? 0 : side === 'right' || side === 'left' ? faces[child]!.w : faces[child]!.h;
  const shift = [(minX + width / 2 - (root.x + root.w / 2)) * unit * t, (minY + height / 2 - (root.y + root.h / 2)) * unit * t, (outward ? 1 : -1) * (depth / 2) * unit * t];
  const color = (i: number) => {
    const side = result.sides[i];
    return t > 0.9 && result.doubled.includes(i) ? 'kns-falt-doubled' : `kns-falt-side${side === null || side === undefined ? 0 : side >> 1}`;
  };

  const face = (i: number) => {
    const f = faces[i]!;
    const hinge = result.hinges[i];
    const p = hinge ? faces[hinge.parent]! : null;
    const angle = (outward ? -90 : 90) * t;
    const style: CSSProperties = {
      left: (f.x - (p ? p.x : minX)) * unit,
      top: (f.y - (p ? p.y : minY)) * unit,
      width: f.w * unit,
      height: f.h * unit,
    };
    if (hinge) {
      const [origin, rotate] = {
        right: ['left center', `rotateY(${-angle}deg)`],
        left: ['right center', `rotateY(${angle}deg)`],
        bottom: ['center top', `rotateX(${angle}deg)`],
        top: ['center bottom', `rotateX(${-angle}deg)`],
      }[hinge.side] as [string, string];
      style.transformOrigin = origin;
      style.transform = rotate;
    }
    return (
      <div key={i} className="kns-falt-fold-face" style={style}>
        {mark ? (
          // Bilder liegen auf beiden Seiten, sonst sähe man sie von außen gespiegelt.
          ['kns-falt-mark', 'kns-falt-mark kns-falt-mark-back'].map((cls) => (
            <div key={cls} className={`kns-falt-paint ${cls}`}>
              {mark(i)}
            </div>
          ))
        ) : (
          <div className={`kns-falt-paint ${color(i)}`} />
        )}
        {result.hinges.map((h, c) => (h?.parent === i ? face(c) : null))}
      </div>
    );
  };

  return (
    <div className="kns-falt-fold">
      <div className="kns-falt-stage" aria-hidden="true">
        <div className="kns-falt-scene" style={{ width: width * unit, height: height * unit, transform: `scale(${1 + 0.5 * t}) rotateX(${55 * t}deg) rotateZ(${spin * t}deg) translate3d(${shift[0]}px, ${shift[1]}px, ${shift[2]}px)` }}>
          {face(0)}
        </div>
      </div>
      <label className="kns-falt-slider">
        <span>Falten</span>
        <input type="range" min={0} max={100} value={Math.round(t * 100)} onChange={(e) => setT(Number(e.target.value) / 100)} />
      </label>
      <label className="kns-falt-slider">
        <span>Drehen</span>
        <input type="range" min={-180} max={180} value={spin} disabled={t === 0} onChange={(e) => setSpin(Number(e.target.value))} />
      </label>
    </div>
  );
}
