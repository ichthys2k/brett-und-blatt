import type { AreaKind } from '../types';
import { balduin } from './balduin';
import { benno } from './benno';
import { dora } from './dora';
import { frieda } from './frieda';
import type { NewHeroId } from './ids';
import { kalle } from './kalle';
import { klara } from './klara';
import { konrad } from './konrad';
import { kunibert } from './kunibert';
import { lotte } from './lotte';
import { meta } from './meta';
import { mika } from './mika';
import { minna } from './minna';
import { molli } from './molli';
import { nele } from './nele';
import { poldi } from './poldi';
import { funkel } from './funkel';
import { gretel } from './gretel';
import { memo } from './memo';
import { vera } from './vera';
import { zenzi } from './zenzi';
import type { AreaStep, HeroModule } from './types';

/*
 * Hier wird jede Figur mit eigener Datei eingetragen. Eine neue braucht: Datei `helden/<id>.ts`, Kennung in `ids.ts`
 * (hinten), eine Zeile hier und ihre 3D-Figur in `packages/strategie/src/stage/heroes/`.
 */
export const HERO_MODULES: Readonly<Record<NewHeroId, HeroModule>> = { lotte, kalle, klara, balduin, nele, poldi, kunibert, frieda, meta, dora, molli, benno, minna, mika, konrad, zenzi, funkel, gretel, memo, vera };

/** Zuständige Figur für eine Flächenwirkung. */
export const areaStepOf = (kind: AreaKind): AreaStep | undefined => Object.values(HERO_MODULES).find((m) => m.areas?.[kind])?.areas?.[kind];
