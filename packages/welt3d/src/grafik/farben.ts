/*
 * Neutrale Farbkurve statt der filmischen Voreinstellung (ACES): Dächer, Wiesen und Wasser bleiben kräftig. Gehört in
 * die `gl`-Angaben eines Welt-`<Canvas>`.
 */
import { NeutralToneMapping } from 'three';

export const FARBKURVE = { toneMapping: NeutralToneMapping, toneMappingExposure: 1.08 } as const;
