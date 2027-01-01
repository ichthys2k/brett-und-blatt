import { useState } from 'react';
import { foldPoints, type NetFace, type Solid, type V3 } from '../../lib/koerper';

/*
 * Netz aus beliebigen Vielecken, das sich mit einem Schieber zum Körper faltet. Selbst projiziert als SVG, von hinten
 * nach vorn gezeichnet (CSS-3D verschluckt bei vielen Flächen Teile).
 */

const SIZE = 300;

export function PolyFold({ solid, net }: { solid: Solid; net: readonly NetFace[] }) {
  // Immer beim flachen Netz beginnen.
  const [t, setT] = useState(0);
  const [spin, setSpin] = useState(30);
  const flat = net.flatMap((f) => f.points);
  const span = Math.max(...[0, 1].map((k) => Math.max(...flat.map((p) => p[k]!)) - Math.min(...flat.map((p) => p[k]!))));
  const unit = (SIZE * 0.92) / span;

  const folded = foldPoints(net, t);
  const all = folded.flat();
  const mid = [0, 1, 2].map((k) => (Math.max(...all.map((p) => p[k]!)) + Math.min(...all.map((p) => p[k]!))) / 2);
  const turnZ = (spin * t * Math.PI) / 180;
  const tilt = (55 * t * Math.PI) / 180;
  const view = (p: V3): V3 => {
    const [x, y, z] = [p[0] - mid[0]!, p[1] - mid[1]!, p[2] - mid[2]!];
    const u = x * Math.cos(turnZ) - y * Math.sin(turnZ);
    const v = x * Math.sin(turnZ) + y * Math.cos(turnZ);
    return [u, v * Math.cos(tilt) - z * Math.sin(tilt), v * Math.sin(tilt) + z * Math.cos(tilt)];
  };
  const zoom = unit * (1 + 0.3 * t);
  const faces = folded
    .map((points, i) => {
      const seen = points.map(view);
      return { i, seen, depth: seen.reduce((s, p) => s + p[2], 0) / seen.length };
    })
    .sort((a, b) => a.depth - b.depth);

  return (
    <div className="kns-falt-fold">
      <svg className="kns-falt-poly" viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`} aria-hidden="true">
        {faces.map(({ i, seen }) => (
          <polygon
            key={i}
            className={solid.bases.includes(net[i]!.face) ? 'kns-falt-poly-base' : 'kns-falt-poly-side'}
            points={seen.map((p) => `${p[0] * zoom},${p[1] * zoom}`).join(' ')}
          />
        ))}
      </svg>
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
