/*
 * Nahe und mittlere Bäume der Probe `baum=neu`: Je Art und Stufe ein gemeinsames `InstancedMesh`, das die Matrizen der
 * nahen Bäume aus den Feldern des Hangwalds übernimmt (höchstens vier Zeichenaufrufe mehr). Neu gefüllt wird nur, wenn die
 * Kamera einige Meter weiter ist oder sich im Wald etwas geändert hat (Abbau, Fällen); dabei entsteht kein Müll. Die
 * Felder selbst zeigen die grobe Fernform und lassen denselben Kreis aus (`baumStoff.ts`).
 */
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, type Material, type Mesh } from 'three';
import { geteilteForm, type Art, type Guete } from '../baum/form';
import type { Stufung } from '../baum/wahl';
import type { Krone } from '../trauf';
import type { Loch } from './baumStoff';

/** So weit (Meter) muss die Kamera gewandert sein, bis neu ausgewählt wird. */
const SCHRITT = 3;
const ARTEN = ['buche', 'fichte'] as const satisfies readonly Art[];

const artVon = (m: InstancedMesh): number => ((m.userData.kronen as Krone[])[0]?.nadel ? 1 : 0);

export class BaumStufen {
  /** `[Buche nah, Fichte nah, Buche mittel, Fichte mittel]` */
  readonly netze: readonly InstancedMesh[];
  private readonly felder: readonly InstancedMesh[];
  private readonly zahl = [0, 0, 0, 0];
  private guete: Guete | null = null;
  private x = Infinity;
  private z = Infinity;
  private nah = -1;
  private mittel = -1;
  private stand = -1;

  constructor(wald: readonly Mesh[], stoffe: { nah: Material; mittel: Material }, private readonly loch: Loch) {
    this.felder = wald.filter((m): m is InstancedMesh => m instanceof InstancedMesh && Boolean(m.userData.kronen));
    const platz = [0, 0];
    for (const m of this.felder) platz[artVon(m)]! += m.count;
    this.netze = [0, 1, 2, 3].map((n) => {
      const max = Math.max(1, platz[n % 2]!);
      const m = new InstancedMesh(geteilteForm(ARTEN[n % 2]!, n < 2 ? 'nah' : 'mittel', 'normal'), n < 2 ? stoffe.nah : stoffe.mittel, max);
      m.instanceColor = new InstancedBufferAttribute(new Float32Array(max * 3), 3);
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.count = 0;
      m.visible = false;
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.userData.keinSchattenwurf = true;
      m.raycast = () => {};
      return m;
    });
    loch.uLochWeit.value = 0;
  }

  pruefe(x: number, z: number, { guete, nah, mittel }: Stufung): void {
    if (guete !== this.guete) {
      this.guete = guete;
      this.netze.forEach((m, n) => (m.geometry = geteilteForm(ARTEN[n % 2]!, n < 2 ? 'nah' : 'mittel', guete)));
      for (const m of this.felder) m.geometry = geteilteForm(ARTEN[artVon(m)]!, 'fern', guete);
    }
    let stand = 0;
    for (let f = 0; f < this.felder.length; f += 1) stand += this.felder[f]!.instanceMatrix.version;
    const [mx, mz] = [x - this.x, z - this.z];
    if (stand === this.stand && nah === this.nah && mittel === this.mittel && mx * mx + mz * mz < SCHRITT * SCHRITT) return;
    this.stand = stand;
    this.nah = nah;
    this.mittel = mittel;
    this.x = Math.fround(x);
    this.z = Math.fround(z);
    this.loch.uLochMitte.value.set(this.x, this.z);
    this.loch.uLochWeit.value = mittel;
    this.fuelle();
  }

  private fuelle(): void {
    const { zahl, x, z } = this;
    zahl.fill(0);
    const [nah2, weit2] = [this.nah * this.nah, this.mittel * this.mittel];
    for (let f = 0; f < this.felder.length; f += 1) {
      const feld = this.felder[f]!;
      const kugel = feld.boundingSphere;
      if (kugel) {
        const [dx, dz, r] = [kugel.center.x - x, kugel.center.z - z, this.mittel + kugel.radius];
        if (dx * dx + dz * dz > r * r) continue;
      }
      const art = artVon(feld);
      const von = feld.instanceMatrix.array;
      const farben = feld.instanceColor!.array;
      for (let i = 0; i < feld.count; i += 1) {
        const o = i * 16;
        // Geräumt oder gefällt: Größe null.
        if (von[o] === 0 && von[o + 2] === 0) continue;
        const [dx, dz] = [von[o + 12]! - x, von[o + 14]! - z];
        const d2 = dx * dx + dz * dz;
        if (d2 >= weit2) continue;
        const n = (d2 < nah2 ? 0 : 2) + art;
        const ziel = this.netze[n]!;
        const k = zahl[n]!;
        const nachM = ziel.instanceMatrix.array;
        for (let e = 0; e < 16; e += 1) nachM[k * 16 + e] = von[o + e]!;
        const nachF = ziel.instanceColor!.array;
        for (let e = 0; e < 3; e += 1) nachF[k * 3 + e] = farben[i * 3 + e]!;
        zahl[n] = k + 1;
      }
    }
    for (let n = 0; n < 4; n += 1) {
      const m = this.netze[n]!;
      m.count = zahl[n]!;
      m.visible = m.count > 0;
      if (!m.visible) continue;
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, m.count * 16);
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.clearUpdateRanges();
      m.instanceColor!.addUpdateRange(0, m.count * 3);
      m.instanceColor!.needsUpdate = true;
    }
  }

  /** Formen und Stoffe gehören anderen. */
  dispose(): void {
    for (const m of this.netze) m.dispose();
  }
}
