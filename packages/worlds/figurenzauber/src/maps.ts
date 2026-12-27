import { ALTSTADT } from './altstadt/map';
import { BURG_LICHTENSTEIN } from './burg/map';
import type { FzMap } from './map';
import { SCHULE } from './schule/map';
import { TEST_MAP } from './testmap';

/** Karten, die die Raumleitung im Warteraum wählen kann; die erste ist die Standardkarte. */
export const FZ_PLAYABLE: readonly FzMap[] = [BURG_LICHTENSTEIN, SCHULE, ALTSTADT];

export const FZ_MAPS: readonly FzMap[] = [...FZ_PLAYABLE, TEST_MAP];

export const mapById = (id: string): FzMap => FZ_MAPS.find((m) => m.id === id) ?? BURG_LICHTENSTEIN;
