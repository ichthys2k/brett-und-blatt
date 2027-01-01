/*
 * Hängt in der neuen Stadt (#2577) an, was in der erzeugten Welt in der Luft schwebt: Fahnentücher an Mast, Turm oder
 * Pfosten, die Kisten und Münzen zweier Portale. Nur Zierde ohne Hindernis, erst zuletzt angewandt: Die erzeugte Welt (die
 * der Spieleserver kennt), die Häuserzeilen und die Begrünung bleiben, wie sie sind. Geprüft von
 * `test/stadtNeuSchweben.test.ts`. Rein, ohne three und DOM.
 */
import { bannerLage, type Seite } from '../bau';
import { CELL, type WeltTeil } from '../spec';
import { NEUE_TORE } from './plan';

/** Das Tuch reicht im Modell von 0,16 bis 1 Einheit über seinem Fußpunkt. */
const TUCH_HOCH = 1;
/** Halbe Dicke eines Holzmasts (`pillar-wood`) je Einheit Maßstab. */
const MAST_HALB = 0.08;
/** Halbe Breite der Turmschäfte (`tower-square-mid`) je Einheit Maßstab. */
const TURM_HALB = 0.465;

const breit = (t: WeltTeil): number => (typeof t.scale === 'number' ? t.scale : (t.scale?.[0] ?? 1));
const hoch = (t: WeltTeil): number => (typeof t.scale === 'number' ? t.scale : (t.scale?.[1] ?? 1));
const weit = (a: WeltTeil, x: number, z: number): number => Math.hypot(a.pos[0] - x, a.pos[2] - z);

function haenge(t: WeltTeil, x: number, z: number, seite: Seite, y = t.pos[1]): WeltTeil {
  const l = bannerLage(x, z, seite, breit(t));
  return { ...t, pos: [l.x, y, l.z], rotY: l.rotY };
}

export function befestige(teile: readonly WeltTeil[]): WeltTeil[] {
  const masten = teile.filter((t) => t.model === 'pillar-wood');
  const tuerme = teile.filter((t) => t.model === 'tower-square-base' || t.model === 'tower-square-mid');
  return teile.map((t): WeltTeil => {
    const [x, y, z] = t.pos;
    if (t.from === 'portal-sammelfieber' && t.model === 'coin-gold') return { ...t, pos: [x, 5.05, z] };
    // Die mittlere Kiste über dem Rumpelpfad-Tor reicht jetzt von Nachbar zu Nachbar.
    if (t.from === 'portal-rumpelpfad' && y === 3.6 && teile.every((o) => o === t || o.from !== t.from || o.pos[1] !== y || Math.abs(o.pos[0] - x) > 2)) return { ...t, scale: [5.8, 3, 3] };
    if (!t.model.startsWith('banner-')) return t;
    const tor = NEUE_TORE.find((n) => n.id === t.from);
    if (tor) {
      // Außen an die Front des näheren Torturms.
      const turm = tuerme.filter((o) => o.from === t.from && o.model === 'tower-square-base').sort((a, b) => weit(a, x, z) - weit(b, x, z))[0]!;
      const tief = TURM_HALB * breit(turm);
      const [nx, nz] = tor.seite === 'o' ? [1, 0] : tor.seite === 'w' ? [-1, 0] : tor.seite === 's' ? [0, 1] : [0, -1];
      return haenge(t, turm.pos[0] + nx * tief, turm.pos[2] + nz * tief, tor.seite);
    }
    if (t.from === 'schachturm') {
      const turm = tuerme.find((o) => o.from === t.from)!;
      return haenge(t, turm.pos[0] + TURM_HALB * breit(turm), turm.pos[2], 'o');
    }
    if (t.from === 'turniertafel') {
      // Vorn an den Pfosten der Tafel.
      const mast = masten.filter((o) => o.from === t.from).sort((a, b) => weit(a, x, z) - weit(b, x, z))[0]!;
      return haenge(t, mast.pos[0] - MAST_HALB * breit(mast), mast.pos[2], 'w');
    }
    // Straßenfahnen, Glockenlaufweg und Brettgasse: Das Tuch sollte an dem Mast hängen, an dessen Stelle es steht.
    const mast = masten.find((o) => o.from === t.from && weit(o, x, z) < 0.01);
    if (!mast) return t;
    const halb = MAST_HALB * breit(mast);
    // Die Stange bleibt unter der Spitze des Masts (`pillar-wood` ist eine Einheit hoch).
    const oben = Math.min(y, mast.pos[1] + hoch(mast) - TUCH_HOCH * breit(t) - CELL / 24);
    return t.rotY === 90 ? haenge(t, x, z - halb, 'n', oben) : haenge(t, x + halb, z, 'o', oben);
  });
}
