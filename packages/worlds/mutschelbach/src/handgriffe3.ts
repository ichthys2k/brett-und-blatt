/*
 * Die Berg-Handgriffe in der Hochalb (#2452): Steinmännchen stapeln, mit dem Fernrohr Richtungen peilen, ein Thermometer
 * stellen. Reine Logik, Bedienung wie bei den anderen Handgriffen: Der erste Knopf tut etwas, der zweite wählt etwas
 * anderes. Kein Zielen auf Zeit; falsch bleibt ohne Folge außer einem Hinweis.
 */
import type { AuftragsAktion, AuftragsTafel, Lage } from './auftraege';
import type { AuftragsMechanik, Ortspunkt, Peilrunde, Stapelrunde } from './auftragsDaten';
import type { Bauhilfe } from './handgriffe';

export type Berghandgriff = Extract<AuftragsMechanik, { art: 'stapeln' | 'peilen' | 'thermo' }>;
type Art<A extends Berghandgriff['art']> = Extract<Berghandgriff, { art: A }>;

export const istBerghandgriff = (m: AuftragsMechanik): m is Berghandgriff => m.art === 'stapeln' || m.art === 'peilen' || m.art === 'thermo';

// --- Steinmännchen ---

export const steinStation = (nr: number): string => `block${nr}`;
export const stapelrunde = (m: Art<'stapeln'>, erledigt: ReadonlySet<string>): Stapelrunde | null => m.runden.find((r) => !erledigt.has(r.teil)) ?? null;

/** Der größte Stein, der noch nicht auf dem Männchen liegt. */
export function groesster(r: Stapelrunde, gestapelt: readonly number[]): number {
  const offen = r.steine.map((_, i) => i).filter((i) => !gestapelt.includes(i));
  return offen.reduce((a, b) => (r.steine[b]!.mm > r.steine[a]!.mm ? b : a), offen[0]!);
}

// --- Fernrohr ---

/** Acht Himmelsrichtungen im Uhrzeigersinn, ab Norden. */
export const RICHTUNGSNAMEN: readonly string[] = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
export const peilrunde = (m: Art<'peilen'>, erledigt: ReadonlySet<string>): Peilrunde | null => m.runden.find((r) => !erledigt.has(r.teil)) ?? null;
export const fernrohrRichtung = (lage: Lage): number => (lage.wahl ?? 0) % RICHTUNGSNAMEN.length;

// --- Thermometer ---

export const THERMO_START = 15;
export const THERMO_WAHL: readonly string[] = ['1 Grad wärmer', '1 Grad kälter', 'So stimmt es'];
export const grad = (lage: Lage): number => lage.grad ?? THERMO_START;

// --- Gemeinsame Schnittstelle ---

export function bergTeile(m: Berghandgriff): string[] {
  return m.art === 'thermo' ? m.posten.map((p) => p.teil) : m.runden.map((r) => r.teil);
}

export function bergPlaetze(m: Berghandgriff): Ortspunkt[] {
  switch (m.art) {
    case 'stapeln':
      return [...m.bloecke, m.turm.platz];
    case 'peilen':
      return [m.fernrohr.platz];
    case 'thermo':
      return m.posten.map((p) => p.platz);
  }
}

export function bergBau(m: Berghandgriff, h: Bauhilfe): boolean {
  switch (m.art) {
    case 'stapeln':
      return m.bloecke.every((p, i) => h.setze(steinStation(i), p)) && h.setze(m.turm.id, m.turm.platz);
    case 'peilen':
      return h.setze(m.fernrohr.id, m.fernrohr.platz);
    case 'thermo':
      return m.posten.every((p) => h.setze(p.teil, p.platz));
  }
}

export function bergAktiv(m: Berghandgriff, erledigt: ReadonlySet<string>): string[] {
  if (bergTeile(m).every((t) => erledigt.has(t))) return [];
  switch (m.art) {
    case 'stapeln':
      return [...m.bloecke.map((_, i) => steinStation(i)), m.turm.id];
    case 'peilen':
      return [m.fernrohr.id];
    case 'thermo':
      return m.posten.filter((p) => !erledigt.has(p.teil)).map((p) => p.teil);
  }
}

export function bergTafel(m: Berghandgriff, erledigt: ReadonlySet<string>, lage: Lage, station: string): AuftragsTafel | null {
  switch (m.art) {
    case 'stapeln': {
      const r = stapelrunde(m, erledigt)!;
      const gestapelt = lage.gestapelt ?? [];
      const bisher = gestapelt.length ? ` Von unten: ${gestapelt.map((i) => r.steine[i]!.text).join(', ')}.` : '';
      if (station === m.turm.id) {
        return { titel: m.turm.name, text: `Der größte Stein kommt nach unten.${bisher || ' Noch liegt nichts.'}`, knoepfe: gestapelt.length ? [{ label: 'Neu beginnen', aktion: { art: 'zuruecklegen' } }] : [] };
      }
      const nr = Number(station.slice(-1));
      const s = r.steine[nr]!;
      if (gestapelt.includes(nr)) return { titel: `Platz von „${s.text}“`, text: `Dieser Stein liegt schon auf dem Männchen.${bisher}`, knoepfe: [] };
      return { titel: `Stein „${s.text}“`, text: `Er ist ${s.text} breit.${bisher}`, knoepfe: [{ label: 'Auf das Männchen legen', aktion: { art: 'stapeln', stein: nr } }] };
    }
    case 'peilen': {
      const r = peilrunde(m, erledigt)!;
      return {
        titel: m.fernrohr.name,
        text: `${r.frage} Das Fernrohr zeigt nach ${RICHTUNGSNAMEN[fernrohrRichtung(lage)]}.`,
        knoepfe: [
          { label: 'Das ist die Richtung', aktion: { art: 'peilen' } },
          { label: 'Weiterdrehen', aktion: { art: 'weiter' } },
        ],
      };
    }
    case 'thermo': {
      const p = m.posten.find((x) => x.teil === station)!;
      return {
        titel: p.name,
        text: `${p.text} Dein Thermometer zeigt ${grad(lage)} °C.`,
        knoepfe: [
          { label: THERMO_WAHL[(lage.wahl ?? 0) % THERMO_WAHL.length]!, aktion: { art: 'temperieren', posten: p.teil } },
          { label: 'Anderes wählen', aktion: { art: 'weiter' } },
        ],
      };
    }
  }
}

export function bergTun(m: Berghandgriff, erledigt: ReadonlySet<string>, lage: Lage, aktion: AuftragsAktion): { lage: Lage; meldung?: string; teil?: string } {
  switch (m.art) {
    case 'stapeln': {
      if (aktion.art === 'zuruecklegen') return { lage: { ...lage, gestapelt: [] } };
      const r = stapelrunde(m, erledigt);
      if (aktion.art !== 'stapeln' || !r) return { lage };
      const alt = lage.gestapelt ?? [];
      if (alt.includes(aktion.stein) || !r.steine[aktion.stein]) return { lage };
      if (groesster(r, alt) !== aktion.stein) return { lage, meldung: `Da liegt noch ein breiterer Stein. ${r.hinweis}` };
      const gestapelt = [...alt, aktion.stein];
      if (gestapelt.length < r.steine.length) return { lage: { ...lage, gestapelt }, meldung: `${r.steine[aktion.stein]!.text} liegt. Weiter mit dem nächstbreiteren.` };
      return { lage: { ...lage, gestapelt: [] }, teil: r.teil, meldung: 'Das Steinmännchen steht fest und zeigt den Weg.' };
    }
    case 'peilen': {
      const r = peilrunde(m, erledigt);
      if (aktion.art !== 'peilen' || !r) return { lage };
      return fernrohrRichtung(lage) === r.richtung ? { lage, teil: r.teil, meldung: r.lob } : { lage, meldung: r.hinweis };
    }
    case 'thermo': {
      if (aktion.art !== 'temperieren') return { lage };
      const p = m.posten.find((x) => x.teil === aktion.posten);
      if (!p || erledigt.has(p.teil)) return { lage };
      const nr = (lage.wahl ?? 0) % THERMO_WAHL.length;
      if (nr === 0) return { lage: { ...lage, grad: grad(lage) + 1 } };
      if (nr === 1) return { lage: { ...lage, grad: grad(lage) - 1 } };
      if (grad(lage) === p.grad) return { lage: { ...lage, wahl: 0, grad: THERMO_START }, teil: p.teil, meldung: p.lob };
      return { lage, meldung: `${grad(lage) > p.grad ? 'Noch zu warm.' : 'Noch zu kalt.'} ${p.hinweis}` };
    }
  }
}
