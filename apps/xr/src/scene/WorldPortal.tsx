/**
 * 3D-Welten-Portal-Tafel in der VR-Taverne (#1611, W9 #1621):
 * Hängt an der linken Wand neben der Anschlagtafel und öffnet Gipfelhüpfer, Brezelbach 3D oder
 * Klötzchenland – bei aktivem Tavernen-Raum direkt mit demselben 4-Bilder-Raumcode.
 */
import { useMemo } from 'react';
import { WORLD_PORTAL_BOARD, WORLD_PORTAL_ENTRIES, worldPortalUrl } from '../world-portal';
import { labelTexture } from './text';
import { Button3D } from './ui3d';

const BOARD_BG = '#243a47';
const FRAME = '#4a2f1c';
const HEADER_BG = '#efe2c4';

export function WorldPortalBoard({ ownCode }: { ownCode: string | null }) {
  const { width, height } = WORLD_PORTAL_BOARD;
  const headerLines = useMemo(
    () => (ownCode ? ['✦ Welten & Abenteuer', `Tischcode wird mitgenommen: ${ownCode}`] : ['✦ Welten & Abenteuer', '3D-Welten im Browser & VR']),
    [ownCode],
  );
  const headerTex = labelTexture(headerLines, {
    width: 768,
    height: 150,
    background: HEADER_BG,
    color: '#2b1d14',
    border: null,
    align: 'left',
    font: 38,
  });

  return (
    <group position={WORLD_PORTAL_BOARD.position} rotation={[0, WORLD_PORTAL_BOARD.yaw, 0]} name="welten-portal">
      <mesh position={[0, 0, -0.012]}>
        <boxGeometry args={[width + 0.06, height + 0.06, 0.02]} />
        <meshStandardMaterial color={FRAME} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0, 0.0005]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial color={BOARD_BG} roughness={0.9} />
      </mesh>
      <mesh position={[0, height / 2 - 0.095, 0.003]}>
        <planeGeometry args={[width - 0.08, 0.13]} />
        <meshBasicMaterial map={headerTex} toneMapped={false} />
      </mesh>
      {WORLD_PORTAL_ENTRIES.map((entry, i) => (
        <Button3D
          key={entry.id}
          label={`${entry.symbol} ${entry.name} · ${entry.subtitle}`}
          position={[0, height / 2 - 0.24 - i * 0.115, 0.004]}
          width={width - 0.08}
          height={0.095}
          onPress={() => {
            window.location.assign(worldPortalUrl(entry.id, ownCode));
          }}
        />
      ))}
    </group>
  );
}
