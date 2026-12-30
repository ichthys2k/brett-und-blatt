/*
 * Die Taste N für den Baumodus (#2577): Sie öffnet ihn in der Nähe eines Platzes und schließt ihn wieder. Reine Regeln, damit
 * sie ohne Browser prüfbar sind.
 */

/** Zählt dieser Tastendruck? Nicht beim Halten, nicht mit Strg/Cmd/Alt und nicht beim Schreiben in ein Feld. */
export function isBuildKey(e: Pick<KeyboardEvent, 'code' | 'repeat' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target'>): boolean {
  if (e.code !== 'KeyN' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return false;
  const target = e.target as { closest?: (selector: string) => unknown } | null;
  return !target?.closest?.('input, textarea, select, [contenteditable="true"]');
}

/**
 * Tastenzeichen an den Knöpfen. `inputSource` bleibt mit der Maus und beim Laufen mit WASD auf `pointer`, darum zählt dort, ob
 * das Gerät einen feinen Zeiger hat (nicht am Finger). `pad`: Zeichen am Controller.
 */
export function buildKeyHint(inputSource: 'pointer' | 'keyboard' | 'gamepad', finePointer: boolean, pad = ' (LT)'): string {
  if (inputSource === 'gamepad') return pad;
  return inputSource === 'keyboard' || finePointer ? ' (N)' : '';
}

export const finePointer = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
