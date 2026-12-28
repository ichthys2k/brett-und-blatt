/** Ein gemeinsamer Berg, an dem mitgegraben wird. Gerechnet und gerutscht wird auf dem Server, hier gehen nur Stiche hinaus. */
import type { LiveField, MaterialId, Region } from '@brett-und-blatt/gelaende';

export interface SharedStroke {
  i: number;
  j: number;
  power: number;
  /** So viele Einheiten passen noch in den Beutel. */
  room: number;
}

export interface SharedPit extends LiveField {
  readonly region: Region;
  /** Ein Stich ist unterwegs; bis zur Antwort geht kein zweiter hinaus. */
  readonly waiting: boolean;
  /** Einheiten, die hier noch bis zur Sohle liegen; 0 auch außerhalb des Umrisses. */
  above(i: number, j: number): number;
  /** Oberster Stoff, auch wo noch niemand gegraben hat. */
  top(i: number, j: number): { material: MaterialId; loose: boolean };
  /** `false`: Es besteht gerade keine Verbindung. */
  dig(stroke: SharedStroke): boolean;
}
