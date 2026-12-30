/*
 * Die Altstadt im Kenney-Stil: die Kästen der Karte je Aussehen als ein Netz, dazu Fenster an den Häusern (flach aufgemalt,
 * sie ändern nichts an der Sicht), Trittplatten, Geheimweg-Spuren und die Kenney-Teile aus `altstadt-decor`.
 */
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import type { FzMap } from '../map';
import type { FzView } from '../types';
import { ALTSTADT_DECOR } from '../altstadt/decor';
import { Dielen, Kaesten, Platten, type Look } from './kartenTeile';

const LOOKS: Record<string, Look> = {
  boden: { color: '#cbb995', muster: 'pflaster' },
  strasse: { color: '#9a9ca3', muster: 'pflaster' },
  grund: { color: '#8f8a7c', muster: 'pflaster' },
  mauer: { color: '#b9bfcc', muster: 'quader', kalk: true, kanten: true },
  rathaus: { color: '#f0d9b8', muster: 'quader', kanten: true },
  haus: { color: '#eadfc6', muster: 'quader', kanten: true },
  gasthof: { color: '#e6b98a', muster: 'quader', kanten: true },
  kontor: { color: '#c9d4dd', muster: 'quader', kanten: true },
  speicher: { color: '#c58a6a', muster: 'ziegel', kanten: true },
  schmiede: { color: '#a1958a', muster: 'quader', kanten: true },
  dach: { color: '#d9745a', muster: 'ziegel', kanten: true },
  turm: { color: '#cdd2dd', muster: 'quader', kanten: true },
  holz: { color: '#c98f56', muster: 'bretter', kanten: true },
  stoff: { color: '#d94f4f', muster: 'bretter', kanten: true },
  stein: { color: '#8d8378', muster: 'fels', kanten: true },
  hecke: { color: '#5d9a5a', muster: 'fels', kanten: true },
};

/** Fenster und Haustüren auf den Außenwänden: Mitte (x, y, z), Breite, ob die Wand entlang z läuft. */
type Pane = readonly [number, number, number, boolean, 'fenster' | 'tuer'];
const row = (along: 'x' | 'z', at: number, from: readonly number[], y: number): Pane[] => from.map((v) => (along === 'x' ? [v, y, at, false, 'fenster'] : [at, y, v, true, 'fenster']));
const PANES: readonly Pane[] = [
  ...row('x', -11.98, [-6, -3.5, 3.5, 6], 3.2), // Rathaus
  ...row('x', -9.98, [-18, -14], 1.8), // Bäckerei
  ...row('x', -9.98, [-18, -14], 3.4),
  ...row('z', -11.98, [-4, -1, 2, 4.5], 3.2), // Gasthof
  ...row('z', 11.98, [-4.5, 4.5], 2.2), // Kontor
  ...row('z', 11.98, [17, 19], 3), // Mühlhaus
  ...row('x', 9.98, [14, 18], 1.8),
  [-11.98, 1.1, -1, true, 'tuer'],
  [-16, 1.1, -9.98, false, 'tuer'],
  [16, 1.1, 9.98, false, 'tuer'],
];

/** Zierde ohne die Bäume jenseits der Stadtmauer. */
const ALTSTADT_NAH = ALTSTADT_DECOR.filter((p) => Math.abs(p.pos[0]) < 25 && Math.abs(p.pos[2]) < 25);

/** `kulisse={false}`: ohne Tal, Boden und Bäume drumherum (in der Open World steht die Karte im echten Gelände). */
export function AltstadtKarte({ map, view, kulisse = true }: { map: FzMap; view: Pick<FzView, 'doors' | 'winches'>; kulisse?: boolean }) {
  return (
    <>
      <Kaesten map={map} view={view} boxes={map.solids} looks={LOOKS} />
      {PANES.map(([x, y, z, side, kind]) => (
        <mesh key={`${x}/${y}/${z}`} position={[x, y, z]} rotation-y={side ? Math.PI / 2 : 0}>
          <boxGeometry args={kind === 'tuer' ? [1.3, 2.2, 0.05] : [1.1, 1, 0.05]} />
          <meshToonMaterial color={kind === 'tuer' ? '#7a5130' : '#4a6a8a'} />
        </mesh>
      ))}
      <Platten map={map} view={view} />
      <Dielen map={map} />
      {kulisse && (
        <mesh position={[0, -1.1, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[400, 400]} />
          <meshToonMaterial color="#86b46c" />
        </mesh>
      )}
      <KenneyMerged placements={kulisse ? ALTSTADT_DECOR : ALTSTADT_NAH} cellSize={64} />
    </>
  );
}
