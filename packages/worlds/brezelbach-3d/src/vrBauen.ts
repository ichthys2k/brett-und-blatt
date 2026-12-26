import type { TafelButton, TafelModel, TafelRow } from '@brett-und-blatt/hud/light';
import { ISLAND_GRID_SIZE, TILE_SIZE, worldToGridCell } from './catalog';

/*
 * Bauen in VR: Die rechte Hand zeigt auf ein Feld der Insel, der Trigger tut dort dasselbe wie ein Klick am Bildschirm; der
 * Baukasten ist eine Tafel mit denselben Seiten und Befehlen wie die Befehlskarte. Rein, ohne three und React.
 */

/**
 * Feld, auf das der Strahl zeigt (Koordinaten der Inselgruppe, Boden bei y = 0), wie die unsichtbare Klickfläche am
 * Bildschirm; `null`, wenn er nach oben oder neben die Insel zeigt.
 */
export function cellFromRay(origin: readonly [number, number, number], dir: readonly [number, number, number]): [number, number] | null {
  if (dir[1] >= -1e-4) return null;
  const t = -origin[1] / dir[1];
  if (!(t > 0)) return null;
  const x = origin[0] + dir[0] * t;
  const z = origin[2] + dir[2] * t;
  const half = (ISLAND_GRID_SIZE * TILE_SIZE) / 2;
  if (Math.abs(x) >= half || Math.abs(z) >= half) return null;
  return worldToGridCell(x, z);
}

export interface VrBauBefehl {
  action: string;
  label: string;
  pressed: boolean;
}

const PER_ROW = 3;

/** Baukasten-Tafel. Kennungen: `seite:<id>`, `befehl:<id>`, `tisch`, `close`. */
export function baukastenTafel(o: {
  title: string;
  note?: string | null;
  pages: readonly { id: string; label: string }[];
  page: string;
  commands: readonly VrBauBefehl[];
}): TafelModel {
  const buttons: TafelButton[] = o.commands.map((c) => ({ id: `befehl:${c.action}`, label: c.label, active: c.pressed }));
  const rows: TafelRow[] = [];
  if (o.note) rows.push({ kind: 'text', text: o.note, tone: 'accent', size: 'small' });
  rows.push({ kind: 'chips', chips: o.pages.map((p) => ({ id: `seite:${p.id}`, label: p.label, active: p.id === o.page })) });
  rows.push({ kind: 'gap' });
  for (let i = 0; i < buttons.length; i += PER_ROW) rows.push({ kind: 'buttons', buttons: buttons.slice(i, i + PER_ROW) });
  rows.push({ kind: 'text', text: 'Zeig mit der rechten Hand auf ein Feld und drück den Trigger.', tone: 'muted', size: 'small' });
  rows.push({ kind: 'buttons', buttons: [{ id: 'tisch', label: 'Tisch drehen' }, { id: 'close', label: 'Schließen' }] });
  return { id: 'vr-baukasten', title: o.title, rows };
}
