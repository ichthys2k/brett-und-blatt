import { VOXEL_BLOCK_DEFS, type Vorlage } from '@brett-und-blatt/welt3d/light';
import { useEffect, useMemo, useRef, useState } from 'react';
import { VORLAGEN, VORLAGEN_KATEGORIEN } from '../vorlagen';

/** Zeichnet eine Vorlage als kleine isometrische Ansicht (von hinten nach vorn, unten nach oben). */
function zeichneVorschau(canvas: HTMLCanvasElement, v: Vorlage): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  // Einheitsprojektion: x nach rechts unten, z nach links unten, y nach oben
  const sx = (x: number, z: number) => x - z;
  const sy = (x: number, y: number, z: number) => (x + z) * 0.5 - y;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y, z] of v.bloecke) {
    for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1], [0, 1, 0], [1, 1, 0], [0, 1, 1], [1, 1, 1]] as const) {
      minX = Math.min(minX, sx(x + dx, z + dz)); maxX = Math.max(maxX, sx(x + dx, z + dz));
      minY = Math.min(minY, sy(x + dx, y + dy, z + dz)); maxY = Math.max(maxY, sy(x + dx, y + dy, z + dz));
    }
  }
  const k = Math.min((W - 8) / (maxX - minX), (H - 8) / (maxY - minY));
  const ox = (W - (maxX - minX) * k) / 2 - minX * k;
  const oy = (H - (maxY - minY) * k) / 2 - minY * k;
  const P = (x: number, y: number, z: number): [number, number] => [ox + sx(x, z) * k, oy + sy(x, y, z) * k];
  const poly = (pts: [number, number][], fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    pts.forEach(([a, b], i) => (i === 0 ? ctx.moveTo(a, b) : ctx.lineTo(a, b)));
    ctx.closePath();
    ctx.fill();
  };
  const sorted = [...v.bloecke].sort((a, b) => a[1] - b[1] || a[0] + a[2] - (b[0] + b[2]));
  for (const [x, y, z, id] of sorted) {
    const farbe = VOXEL_BLOCK_DEFS[id]?.handColor ?? '#888888';
    poly([P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], farbe);
    poly([P(x, y + 1, z + 1), P(x + 1, y + 1, z + 1), P(x + 1, y, z + 1), P(x, y, z + 1)], tone(farbe, 0.8));
    poly([P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x + 1, y, z + 1), P(x + 1, y, z)], tone(farbe, 0.62));
  }
}

function tone(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f);
  const g = Math.round(((n >> 8) & 255) * f);
  const b = Math.round((n & 255) * f);
  return `rgb(${r},${g},${b})`;
}

function Vorschau({ vorlage }: { vorlage: Vorlage }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) zeichneVorschau(ref.current, vorlage);
  }, [vorlage]);
  return <canvas ref={ref} width={112} height={96} className="kzl-katalog-bild" aria-hidden="true" />;
}

export interface VorlagenKatalogProps {
  aktiv: string | null;
  onWaehlen: (v: Vorlage) => void;
  onSchliessen: () => void;
}

export function VorlagenKatalog({ aktiv, onWaehlen, onSchliessen }: VorlagenKatalogProps) {
  const [kategorie, setKategorie] = useState<string>(VORLAGEN_KATEGORIEN[0]!);
  const [suche, setSuche] = useState('');
  const liste = useMemo(() => {
    const q = suche.trim().toLowerCase();
    return VORLAGEN.filter((v) => (q ? v.name.toLowerCase().includes(q) : v.kategorie === kategorie));
  }, [kategorie, suche]);
  return (
    // Fenster über der Bühne (`aria-modal`): Fokus, Steuerkreuz und B laufen wie bei jedem Konsolen-Fenster (H2 #1805).
    <div className="kzl-katalog" role="dialog" aria-modal="true" aria-label="Bauvorlagen-Katalog">
      <div className="kzl-katalog-kopf">
        <strong>Bauvorlagen ({VORLAGEN.length})</strong>
        <input
          type="search"
          className="kzl-katalog-suche"
          placeholder="Suchen …"
          value={suche}
          onChange={(e) => setSuche(e.target.value)}
          aria-label="Vorlagen suchen"
        />
        <button type="button" className="kzl-btn" onClick={onSchliessen}>
          Schließen
        </button>
      </div>
      <div className="kzl-katalog-reiter" role="tablist">
        {VORLAGEN_KATEGORIEN.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            className="kzl-katalog-tab"
            aria-pressed={!suche && kategorie === k}
            onClick={() => {
              setSuche('');
              setKategorie(k);
            }}
          >
            {k} ({VORLAGEN.filter((v) => v.kategorie === k).length})
          </button>
        ))}
      </div>
      <div className="kzl-katalog-raster">
        {liste.map((v) => (
          <button
            key={v.id}
            type="button"
            className="kzl-katalog-karte"
            aria-pressed={aktiv === v.id}
            data-vorlage={v.id}
            onClick={() => onWaehlen(v)}
          >
            <Vorschau vorlage={v} />
            <span className="kzl-katalog-name">{v.name}</span>
            <span className="kzl-katalog-mass">
              {v.groesse.join('×')} · {v.bloecke.length} Blöcke
            </span>
          </button>
        ))}
        {liste.length === 0 && <p>Nichts gefunden.</p>}
      </div>
    </div>
  );
}
