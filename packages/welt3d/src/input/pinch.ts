/*
 * Zwei-Finger-Zoom: verfolgt Finger und liefert Zoomschritte im selben Maß wie das Mausrad (positiv = hinaus).
 */
import { ORBIT_ZOOM_FACTOR } from '../light/orbitCamera';

export class PinchTracker {
  private readonly points = new Map<number, [number, number]>();
  private last = 0;

  get active(): boolean {
    return this.points.size >= 2;
  }

  down(id: number, x: number, y: number): void {
    this.points.set(id, [x, y]);
    this.last = this.spread();
  }

  /** Zoomschritte seit der letzten Bewegung; 0, solange nur ein Finger liegt. */
  move(id: number, x: number, y: number): number {
    if (!this.points.has(id)) return 0;
    this.points.set(id, [x, y]);
    const now = this.spread();
    const before = this.last;
    this.last = now;
    if (!this.active || before < 8 || now < 8) return 0;
    return Math.log(before / now) / Math.log(ORBIT_ZOOM_FACTOR);
  }

  up(id: number): void {
    this.points.delete(id);
    this.last = this.spread();
  }

  clear(): void {
    this.points.clear();
    this.last = 0;
  }

  private spread(): number {
    const [a, b] = [...this.points.values()];
    return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
  }
}
