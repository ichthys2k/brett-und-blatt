/*
 * Tippen mit dem zweiten Finger: Browser melden `click` nur für den ersten Finger. Wer links läuft, konnte deshalb rechts
 * weder Beutel noch Karte antippen. Solange eine Welt Touch-Steuerung zeigt, wird der Klick hier nachgereicht.
 */

/** Weiter als so weit (px) ist es ein Ziehen, kein Tippen. */
const SLOP = 14;
/** So lange wird ein doch noch vom Browser gemeldeter Klick auf denselben Knopf verschluckt (ms). */
const DOUBLE_MS = 700;

export function installSecondFingerTaps(doc: Document = document): () => void {
  const taps = new Map<number, { button: Element; x: number; y: number }>();
  let sent: { button: Element; at: number } | null = null;

  const down = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || e.isPrimary) return;
    const button = (e.target as Element | null)?.closest?.('button, [role="button"]');
    if (button) taps.set(e.pointerId, { button, x: e.clientX, y: e.clientY });
  };
  const up = (e: PointerEvent) => {
    const tap = taps.get(e.pointerId);
    taps.delete(e.pointerId);
    if (!tap || (tap.button as HTMLButtonElement).disabled || !tap.button.isConnected) return;
    if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > SLOP) return;
    sent = { button: tap.button, at: Date.now() };
    // `detail: 1` wie ein echter Klick: Knöpfe, die selbst auf den Finger hören (Daumenknöpfe), übergehen ihn.
    tap.button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  };
  const cancel = (e: PointerEvent) => void taps.delete(e.pointerId);
  const swallow = (e: MouseEvent) => {
    if (!e.isTrusted || !sent || Date.now() - sent.at > DOUBLE_MS || !sent.button.contains(e.target as Node)) return;
    sent = null;
    e.stopPropagation();
    e.preventDefault();
  };

  doc.addEventListener('pointerdown', down, true);
  doc.addEventListener('pointerup', up, true);
  doc.addEventListener('pointercancel', cancel, true);
  doc.addEventListener('click', swallow, true);
  return () => {
    doc.removeEventListener('pointerdown', down, true);
    doc.removeEventListener('pointerup', up, true);
    doc.removeEventListener('pointercancel', cancel, true);
    doc.removeEventListener('click', swallow, true);
  };
}
