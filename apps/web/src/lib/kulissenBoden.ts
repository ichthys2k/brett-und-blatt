/* Meldet die scharfe Bodenkachel der 3D-Welten bei den Kulissen der Spieltische an (nur per Import). */
import { setzeBodenkachel } from '@brett-und-blatt/tisch3d';
import { BODEN_KACHEL_GLSL, bodenKachel, useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';

setzeBodenkachel({ glsl: BODEN_KACHEL_GLSL, textur: bodenKachel, useSchlicht: useSchlichterBoden });
