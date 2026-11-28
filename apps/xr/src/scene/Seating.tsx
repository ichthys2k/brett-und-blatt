/**
 * Sitzplätze zum Anklicken (VR-Taverne T3, #910): unsichtbare Sitzflächen über jedem Stuhl, Hocker,
 * Sessel und Bankplatz; beim Darüberfahren (Maus, Strahl, Finger) leuchtet ein Ring, Klick bzw.
 * Abzug setzt sich hin (`sitDown`). Am Spieltisch (im Tischsystem, dreht mit) heißt Hinsetzen: Platz
 * nehmen (`takeSeat`, bei Wechsel erst `leaveSeat`); der eigene Platz führt zurück an den Platz.
 */
import type { ThreeEvent } from '@react-three/fiber';
import { useMemo, useState } from 'react';
import { fixedSeats, gameSeatAction, gameSeats, type SeatSpot } from '../seating';
import { goHome, sitDown } from '../ui-state';
import { pulse } from '../haptics';

function SeatTarget({ seat, onSit, hint }: { seat: SeatSpot; onSit: (seat: SeatSpot) => void; hint?: string }) {
  const [hover, setHover] = useState(false);
  const stop = (e: ThreeEvent<PointerEvent | MouseEvent>) => e.stopPropagation();
  return (
    <group position={[seat.at[0], 0, seat.at[2]]}>
      {/* Klickfläche von der Sitzfläche bis zur Lehne: so trifft man Stühle auch über einen Tisch hinweg.
          Unsichtbar (kein Zeichenaufruf); Strahltreffer prüft three trotzdem. */}
      <mesh
        visible={false}
        position={[0, seat.height + 0.3, 0]}
        onPointerOver={(e) => {
          stop(e);
          setHover(true);
          pulse('hover');
        }}
        onPointerOut={() => setHover(false)}
        onClick={(e) => {
          stop(e);
          if (e.delta > 6) return;
          onSit(seat);
        }}
      >
        <boxGeometry args={[0.42, 0.6, 0.42]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {hover && (
        <mesh position={[0, seat.height + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={15}>
          <ringGeometry args={[0.16, 0.21, 32]} />
          <meshBasicMaterial color={hint === 'besetzt' ? '#d96a5a' : '#e6b450'} transparent opacity={0.9} depthTest={false} />
        </mesh>
      )}
    </group>
  );
}

const asTarget = (s: SeatSpot) => ({ id: s.id, at: s.at, yaw: s.yaw, height: s.height, kind: s.kind });

/** Feste Plätze im Raum (Weltkoordinaten); nicht in Mixed Reality. */
export function FixedSeats() {
  const seats = useMemo(fixedSeats, []);
  return (
    <group>
      {seats.map((s) => (
        <SeatTarget key={s.id} seat={s} onSit={(seat) => sitDown(asTarget(seat))} />
      ))}
    </group>
  );
}

/**
 * Plätze am Spieltisch (im Tischsystem). `seats`: Index und Winkel der übrigen Plätze, `mine` der eigene
 * Platz (−1 = keiner), `free(i)` ob der Platz frei ist, `playing` ob eine Partie läuft.
 */
export function GameSeatTargets({ seats, mine, free, playing, send }: { seats: { index: number; angle: number }[]; mine: number; free: (index: number) => boolean; playing: boolean; send: (m: { type: 'takeSeat'; index: number } | { type: 'leaveSeat' }) => void }) {
  const spots = gameSeats(seats);
  return (
    <group>
      {spots.map((s) => {
        const action = gameSeatAction(s.gameSeat!, mine, free(s.gameSeat!), playing);
        return (
          <SeatTarget
            key={s.id}
            seat={s}
            hint={action === 'taken' || action === 'locked' ? 'besetzt' : undefined}
            onSit={() => {
              if (action === 'home') goHome();
              else if (action === 'take' || action === 'switch') {
                if (action === 'switch') send({ type: 'leaveSeat' });
                send({ type: 'takeSeat', index: s.gameSeat! });
                // Der Tisch dreht sich, sobald der Platz mir gehört; dann sitze ich vorn.
                goHome();
                pulse('select');
              } else pulse('error');
            }}
          />
        );
      })}
    </group>
  );
}
