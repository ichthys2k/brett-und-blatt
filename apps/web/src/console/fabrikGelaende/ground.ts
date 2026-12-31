/*
 * Ein Höhenfeld aus Grube und Fabrik (#2577, D4): Die Welt liest nur eines (`terrainSource`). Die Gebiete überschneiden sich
 * nicht (`apps/web/test/fabrikWelt.test.ts`), darum antwortet je Kachel genau eines von beiden. Nur die Fassung zählt beide: An
 * der Naht zeichnet eine Kachel Punkte der anderen Seite mit. Rein, ohne three und DOM.
 */
import { locate, type LiveField } from '@brett-und-blatt/gelaende';

export function composeGround(dig: LiveField, factory: LiveField): LiveField {
  const at = (i: number, j: number): LiveField => {
    const { tx, tz } = locate(i, j);
    return factory.covers(tx, tz) ? factory : dig;
  };
  return {
    cm: (i, j) => at(i, j).cm(i, j),
    surface: (i, j) => at(i, j).surface(i, j),
    revision: (tx, tz) => factory.revision(tx, tz) + dig.revision(tx, tz),
    covers: (tx, tz) => factory.covers(tx, tz) || dig.covers(tx, tz),
  };
}
