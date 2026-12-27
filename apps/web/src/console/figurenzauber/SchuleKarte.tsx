/*
 * Die Schule im Kenney-Stil: die Kästen der Karte je Aussehen als ein Netz, Möbel als Furniture Kit genau in ihren
 * Kästen (`schule-decor`), dazu Stromkasten, Geheimweg-Spuren, Platten, Trampolin und Wandbilder.
 */
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import type { FzMap, FzView } from '@brett-und-blatt/world-figurenzauber';
import { SCHULE_DECOR } from '@brett-und-blatt/world-figurenzauber/schule-decor';
import { Kaesten, type Look } from './kartenTeile';

const LOOKS: Record<string, Look> = {
  boden: { color: '#cbb995', muster: 'pflaster' },
  diele: { color: '#d2ae7c', muster: 'bretter' },
  parkett: { color: '#e0b774', muster: 'bretter' },
  strasse: { color: '#9a9ca3', muster: 'pflaster' },
  grund: { color: '#8f8a7c', muster: 'pflaster' },
  haus: { color: '#eadfc6', muster: 'quader', kanten: true },
  wand: { color: '#f3efe2', muster: 'quader', kanten: true },
  halle: { color: '#c9d4dd', muster: 'quader', kanten: true },
  keller: { color: '#a1958a', muster: 'quader', kanten: true },
  decke: { color: '#d8b98a', muster: 'bretter' },
  dach: { color: '#d9745a', muster: 'ziegel', kanten: true },
  turm: { color: '#cdd2dd', muster: 'quader', kanten: true },
  mauer: { color: '#c58a6a', muster: 'ziegel', kanten: true },
  holz: { color: '#c98f56', muster: 'bretter', kanten: true },
  treppe: { color: '#b9bfcc', muster: 'quader', kanten: true },
  blech: { color: '#8fa0ad', muster: 'bretter', kanten: true },
  matte: { color: '#4f78c8', muster: 'fels', kanten: true },
  hecke: { color: '#5d9a5a', muster: 'fels', kanten: true },
  stein: { color: '#8d8378', muster: 'fels', kanten: true },
  stamm: { color: '#8a5a34', muster: 'bretter', kanten: true },
  laub: { color: '#4f9a4a', muster: 'fels', kanten: true },
  geruest: { color: '#e8663d', muster: 'bretter', kanten: true },
  pfosten: { color: '#3f6fc4', muster: 'bretter', kanten: true },
  platte: { color: '#2f7d5a', muster: 'quader', kanten: true },
};

const PANELS: readonly (readonly [number, number, number, number, number, string])[] = [
  // Tafeln (Klassenräume, Physikraum) und Hallenlinien: x, y, z, Breite, Höhe, Farbe.
  [-14.8, 1.7, -21.57, 3.4, 1.4, '#2f5d46'],
  [-4.8, 1.7, -13.22, 3, 1.3, '#2f5d46'],
  [-7.6, 5.7, -21.57, 3, 1.3, '#2f5d46'],
  [17, 2.2, -2.42, 2.4, 0.5, '#c0453b'],
];

/** Hüpfkästchen und Spielfeld auf dem Pflaster: x, z, Breite, Tiefe, Farbe. Flach aufgemalt. */
const PAINT: readonly (readonly [number, number, number, number, string])[] = [
  ...[0, 1, 2, 3, 4].map((i) => [8.2 + (i % 2) * 0.5, 1 + i * 0.95, 0.85, 0.85, ['#f4f1e6', '#f2c14e', '#e8663d', '#3f9fd0', '#f4f1e6'][i]!] as const),
  [-9, -0.9, 8, 0.1, '#f4f1e6'],
  [-9, 6.9, 8, 0.1, '#f4f1e6'],
  [-13, 3, 0.1, 7.9, '#f4f1e6'],
  [-5, 3, 0.1, 7.9, '#f4f1e6'],
  [-9, 3, 8, 0.1, '#f4f1e6'],
];

export function SchuleKarte({ map, view }: { map: FzMap; view: FzView }) {
  const power = map.power;
  const dark = Boolean(view.dark);
  return (
    <>
      <Kaesten map={map} view={view} boxes={map.solids} looks={LOOKS} />
      {map.solids
        .filter((b) => b.look === 'dach')
        .map((b) => (
          // Helle Deckenuntersicht unter den Dächern: liegt am Dachkasten an und ändert nichts an der Sicht.
          <mesh key={`${b.x}/${b.z}`} position={[b.x, b.y - 0.005, b.z]} rotation-x={Math.PI / 2}>
            <planeGeometry args={[b.w, b.d]} />
            <meshToonMaterial color="#efe6d2" />
          </mesh>
        ))}
      {PANELS.map(([x, y, z, w, h, color], i) => (
        <mesh key={i} position={[x, y, z]}>
          <boxGeometry args={[w, h, 0.04]} />
          <meshToonMaterial color={color} />
        </mesh>
      ))}
      {map.solids
        .filter((b) => b.look === 'platte')
        .map((b) => (
          // Netz und Linie der Tischtennisplatten: niedriger als jeder Blick, ändert nichts an der Sicht.
          <group key={`${b.x}/${b.z}`} position={[b.x, b.y + b.h, b.z]}>
            <mesh position={[0, 0.08, 0]}>
              <boxGeometry args={[0.04, 0.16, b.d]} />
              <meshToonMaterial color="#e8eef2" />
            </mesh>
            <mesh position={[0, 0.006, 0]}>
              <boxGeometry args={[b.w - 0.1, 0.01, 0.05]} />
              <meshBasicMaterial color="#f4f6f8" />
            </mesh>
          </group>
        ))}
      {PAINT.map(([x, z, w, d, color], i) => (
        <mesh key={i} position={[x, 0.011, z]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[w, d]} />
          <meshToonMaterial color={color} />
        </mesh>
      ))}
      {power && (
        // Stromkasten an der Wand: Hebel oben = Licht, unten = Aufzug.
        <group position={[power.pos[0] - 0.9, 0, power.pos[2]]}>
          <mesh position={[0, 1.3, 0]}>
            <boxGeometry args={[0.16, 0.8, 0.7]} />
            <meshToonMaterial color="#5b6472" />
          </mesh>
          <mesh position={[0.18, dark ? 1.15 : 1.45, 0]} rotation-z={dark ? -0.7 : 0.7}>
            <boxGeometry args={[0.34, 0.08, 0.08]} />
            <meshBasicMaterial color="#e23b2e" />
          </mesh>
          <mesh position={[0.1, 1.85, 0]}>
            <sphereGeometry args={[0.1, 10, 10]} />
            <meshBasicMaterial color={dark ? '#ffb03a' : '#6fdc7a'} />
          </mesh>
          <mesh position={[0.9, 0.015, 0]} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.45, 0.6, 24]} />
            <meshBasicMaterial color="#e9b52c" />
          </mesh>
        </group>
      )}
      {(map.doors ?? []).flatMap((d) =>
        [d.plate, d.back].map((plate, i) =>
          plate ? (
            <mesh key={`${d.id}${i}`} position={[plate.pos[0], plate.pos[1] + 0.03, plate.pos[2]]}>
              <cylinderGeometry args={[plate.radius, plate.radius, view.doors.includes(d.id) ? 0.03 : 0.07, 24]} />
              <meshToonMaterial color={view.doors.includes(d.id) ? '#59c36a' : d.holdMs ? '#d9a441' : '#b0762f'} />
            </mesh>
          ) : null,
        ),
      )}
      {(map.secrets ?? []).flatMap((s) =>
        [s.a, s.b].map((p, i) => (
          // Lose Dielen: verraten den Geheimweg nur dem, der genau hinsieht.
          <group key={`${s.id}${i}`} position={[p[0], p[1] + 0.02, p[2]]}>
            {[-0.24, 0, 0.24].map((x, n) => (
              <mesh key={x} position={[x, 0, 0]} rotation-y={(n - 1) * 0.12}>
                <boxGeometry args={[0.18, 0.02, 0.9]} />
                <meshToonMaterial color="#8a6a45" />
              </mesh>
            ))}
          </group>
        )),
      )}
      <mesh position={[0, -4.7, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[400, 400]} />
        <meshToonMaterial color="#86b46c" />
      </mesh>
      <KenneyMerged placements={SCHULE_DECOR} cellSize={64} />
    </>
  );
}
