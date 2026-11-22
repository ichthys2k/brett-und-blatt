import { knsLayout, useViewportSize, type KnsLayout } from '@brett-und-blatt/ui';
import { useLayoutEffect } from 'react';

/** Grundschrift des Browsers geteilt durch 16 px (Schriftgrad-Einstellung, #654). */
export function rootFontScale(): number {
  if (typeof document === 'undefined') return 1;
  const size = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(size) && size > 0 ? size / 16 : 1;
}

/**
 * Hoch- oder Querformat der Konsole (#637, U2): rechnet aus der Fenstergröße und setzt `data-kns-layout` an
 * <html>, damit die Maße in `konsole.css` umschalten. Drehen baut ohne Neuladen um.
 */
export function useKnsLayout(): KnsLayout {
  const { width, height } = useViewportSize();
  const layout = knsLayout(width, height, rootFontScale());
  useLayoutEffect(() => {
    document.documentElement.dataset.knsLayout = layout;
  }, [layout]);
  useLayoutEffect(
    () => () => {
      delete document.documentElement.dataset.knsLayout;
    },
    [],
  );
  return layout;
}
