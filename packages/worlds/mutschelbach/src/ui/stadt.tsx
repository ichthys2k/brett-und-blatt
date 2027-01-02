/*
 * Die Stadt, wie sie gespielt wird: erzeugte Welt samt Spielorten, umgebaut zur neuen Stadt. Auf diesem Stand liegen die
 * Änderungen des Welt-Editors, darum nutzen Bühne und Editor denselben Weg.
 */
import type { KenneySieve } from '@brett-und-blatt/kenney3d';
import type { RefObject } from 'react';
import { spielorteAn, type SpielOrt } from '../spielorte';
import { mitSpielorten } from '../spielorte/welt';
import { STADT_NEU } from '../stadtNeu/an';
import { mitNeuerStadt } from '../stadtNeu/viertel';
import { buildWelt, type Welt } from '../welt';
import { Fachwerk } from './Fachwerk';
import { TuebingerTor } from './TuebingerTor';

export { istErsetzt } from '../fachwerk/brettgasse';

export const spielStadt = (welt: Welt, spielorte: readonly SpielOrt[]): Welt => mitNeuerStadt(mitSpielorten(welt, spielorte), STADT_NEU);

/** Die Stadt als Grundlage für den Editor: wie gespielt, aber noch ohne Änderungen. */
export const editorStadt = (hash: string): Welt => spielStadt(buildWelt(), spielorteAn(hash));

/** Was in der neuen Stadt nicht aus Kenney-Teilen besteht: Fachwerkhäuser und Tübinger Tor. */
export function StadtBauten({ welt, state, sieb }: { welt: Welt; state: RefObject<{ pos: readonly [number, number, number] } | null>; sieb?: KenneySieve | undefined }) {
  if (!STADT_NEU) return null;
  return (
    <>
      <Fachwerk welt={welt} sieb={sieb} state={state} />
      <TuebingerTor />
    </>
  );
}
