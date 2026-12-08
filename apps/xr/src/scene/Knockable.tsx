/**
 * Hülle um eine Spielfigur in VR (T7, #914): delegiert an `Knockable` aus
 * `@brett-und-blatt/physik3d/light` (#1455) mit Hand-Stoß und Controller-Vibration.
 */
import { Knockable as BaseKnockable } from '@brett-und-blatt/physik3d/light';
import type { ReactNode } from 'react';
import { pulse } from '../haptics';
import { tableFrame } from '../table-frame';

const handKnock = {
  scale: () => tableFrame.scale,
  onKnock: () => void pulse('move'),
};

export function Knockable({ id, children }: { id: string; children: ReactNode }) {
  return (
    <BaseKnockable id={id} handKnock={handKnock}>
      {children}
    </BaseKnockable>
  );
}
