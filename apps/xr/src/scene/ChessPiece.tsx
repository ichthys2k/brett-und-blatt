/**
 * Schachfigur der VR-App für die geschlagenen Figuren am Rand (`Captured.tsx`). Alle Spiele am Tisch kommen seit S3
 * (#966) aus dem Tisch-Baukasten; hier bleibt nur diese Figur.
 */
import { GOLD } from './text';

const IVORY = '#efe3c8';
const EBONY = '#2b1b10';

export function Piece({ type, white, tint }: { type: string; white: boolean; tint?: string }) {
  const color = tint ?? (white ? IVORY : EBONY);
  const mat = <meshStandardMaterial color={color} roughness={0.45} metalness={0.05} />;
  const body = type === 'p' ? 0.028 : type === 'k' || type === 'q' ? 0.05 : 0.04;
  return (
    <group>
      <mesh position={[0, 0.005, 0]}>
        <cylinderGeometry args={[0.016, 0.019, 0.01, 20]} />
        {mat}
      </mesh>
      <mesh position={[0, 0.01 + body / 2, 0]}>
        <cylinderGeometry args={[0.008, 0.014, body, 20]} />
        {mat}
      </mesh>
      {type === 'p' && (
        <mesh position={[0, 0.01 + body + 0.006, 0]}>
          <sphereGeometry args={[0.011, 16, 12]} />
          {mat}
        </mesh>
      )}
      {type === 'r' && (
        <mesh position={[0, 0.01 + body + 0.006, 0]}>
          <boxGeometry args={[0.024, 0.014, 0.024]} />
          {mat}
        </mesh>
      )}
      {type === 'b' && (
        <mesh position={[0, 0.01 + body + 0.01, 0]}>
          <coneGeometry args={[0.011, 0.026, 16]} />
          {mat}
        </mesh>
      )}
      {type === 'n' && (
        <mesh position={[0, 0.01 + body + 0.008, 0.004]} rotation={[0.5, 0, 0]}>
          <boxGeometry args={[0.014, 0.026, 0.02]} />
          {mat}
        </mesh>
      )}
      {type === 'q' && (
        <mesh position={[0, 0.01 + body + 0.008, 0]}>
          <sphereGeometry args={[0.013, 16, 12]} />
          <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.3} />
        </mesh>
      )}
      {type === 'k' && (
        <group position={[0, 0.01 + body + 0.012, 0]}>
          <mesh>
            <boxGeometry args={[0.006, 0.026, 0.006]} />
            <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.004, 0]}>
            <boxGeometry args={[0.018, 0.006, 0.006]} />
            <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      )}
    </group>
  );
}
