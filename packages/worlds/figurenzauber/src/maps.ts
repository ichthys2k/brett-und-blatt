import { BURG_LICHTENSTEIN } from './burg/map';
import type { FzMap } from './map';
import { TEST_MAP } from './testmap';

/** Alle Karten; die erste ist die Standardkarte. */
export const FZ_MAPS: readonly FzMap[] = [BURG_LICHTENSTEIN, TEST_MAP];

export const mapById = (id: string): FzMap => FZ_MAPS.find((m) => m.id === id) ?? BURG_LICHTENSTEIN;
