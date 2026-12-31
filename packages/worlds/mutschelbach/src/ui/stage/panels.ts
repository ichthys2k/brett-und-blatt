import { DAMM_STUFEN, type AuenOrtId } from '../../auenOrte';
import { TISCH_SPIELE } from '@brett-und-blatt/world-dorf/tische';
import { tischSpiel, type Ort } from '../../orte';
import type { NebenweltId } from '../../nebenwelt/typen';
import type { PanelRueckrufe, PanelModell, TorNah, MutschelbachWorldViewProps } from './types';

const TISCH_KNOPF = { join: 'Platz nehmen', new: 'Tisch eröffnen', watch: 'Zuschauen' } as const;

/** Was das Panel in der Nähe eines Ortes zeigt: Name, Text und Knöpfe; der erste Knopf gehört zu E und Controller A. */
export function panelFor(o: Ort, r: PanelRueckrufe): PanelModell {
  if (o.art === 'tisch') {
    const gameId = r.tables?.game(o.id) ?? tischSpiel(o);
    const spiel = TISCH_SPIELE.find((s) => s.id === gameId);
    const titel = spiel?.name ?? o.name;
    const untertitel = `${o.name}${spiel ? ` (${spiel.min === spiel.max ? `${spiel.min} Spieler` : `${spiel.min}–${spiel.max} Spieler`})` : ''}`;
    const status = r.tableStatus?.(gameId, o.id) ?? null;
    if (!r.tableStatus || !status) {
      return { titel, untertitel, buttons: r.onOpenGame ? [{ label: 'Spielen', run: () => r.onOpenGame?.(gameId, 'local') }] : [] };
    }
    const sitzen = { label: TISCH_KNOPF[status.action], run: () => r.onSitAtTable?.(gameId, o.id) };
    const schauen = r.tables?.watched?.ortId === o.id ? [{ label: 'Auf den Tisch schauen', run: () => r.onBlick?.(o.id), bleibt: true }] : [];
    const anderswo = status.action === 'new' ? r.tables?.elsewhere?.(gameId, o.id) : null;
    return {
      titel,
      untertitel,
      text: status.text,
      // Läuft eine Partie, kommt zuerst der Blick aufs Brett (E, Controller A), dann der Weg zur Partie.
      buttons: status.action === 'watch' ? [...schauen, { ...sitzen, label: schauen.length > 0 ? 'Zur Partie' : sitzen.label }] : [sitzen, ...schauen, ...(anderswo ? [anderswo] : [])],
    };
  }
  if (o.art === 'portal') {
    const p = r.portals?.find((x) => x.id === o.ziel);
    if (!p) return { titel: o.name, text: 'Dieses Portal ist noch verschlossen.', buttons: [] };
    return { titel: `${p.symbol} ${p.name}`.trim(), text: p.text, buttons: [{ label: 'Hindurchgehen', run: () => r.onUsePortal?.(o.ziel), ...(o.ziel === 'minigolf' ? { bleibt: true } : {}) }] };
  }
  const info = r.placeInfo?.(o.ort, r.vr) ?? null;
  return {
    titel: o.name,
    text: info?.text,
    buttons: (info?.actions ?? []).map((a) => ({ label: a.label, run: () => r.onPlaceAction?.(o.ort, a.id) })),
  };
}

const TOR_PANEL: Record<NebenweltId, { hinein: [titel: string, text: string, knopf: string]; zurueck: [string, string, string] }> = {
  hoehlen: {
    hinein: ['Albhöhlen', 'Hinter dem Felsentor liegt eine Tropfsteinhöhle mit Fledermäusen, Kristallen und einem See.', 'Hineingehen'],
    zurueck: ['Höhlenausgang', 'Hier geht es zurück ans Tageslicht.', 'Hinausgehen'],
  },
  stube: {
    hinein: ['Haustür', 'Schau dich drinnen um.', 'Eintreten'],
    zurueck: ['Haustür', 'Hier geht es zurück auf die Gasse.', 'Hinausgehen'],
  },
  miniatur: {
    hinein: ['Schrumpftor', 'Wer hindurchgeht, wird so klein wie ein Käfer. Zurück geht es durch dasselbe Tor.', 'Schrumpfen'],
    zurueck: ['Wachstumstor', 'Hier wirst du wieder so groß wie vorher.', 'Wieder groß werden'],
  },
};

/** Fenster an den Toren der Nebenwelten (#2258). */
export function torPanelFor(tor: Pick<TorNah, 'welt' | 'drinnen'>, run: () => void): PanelModell {
  const [titel, text, label] = TOR_PANEL[tor.welt][tor.drinnen ? 'zurueck' : 'hinein'];
  return { titel, text, buttons: [{ label, run, bleibt: true }] };
}

export interface AuenPanelRueckrufe {
  holz: boolean;
  stufe: number;
  onOpenGame?: MutschelbachWorldViewProps['onOpenGame'];
  nimmHolz: () => void;
  legeHolz: () => void;
}

/** Fenster an den Orten der Echaz-Auen (#2254). */
export function auenPanelFor(id: AuenOrtId, r: AuenPanelRueckrufe): PanelModell {
  const voll = r.stufe >= DAMM_STUFEN;
  if (id === 'brueckenhaus') {
    return {
      titel: 'Brückenhaus',
      text: 'Willkommen in den Echaz-Auen. Westlich der Brücke: Seerosen, Otterrutsche und ganz hinten der Biberdamm. Östlich: der Entensteg mit dem Boot. Nach Süden führt der Albweg über den Pass bis in die Savanne.',
      buttons: [],
    };
  }
  if (id === 'otterrutsche') return { titel: 'Otterrutsche', text: 'Lauf auf die Bahn und rutsch ins tiefe Wasser.', buttons: [] };
  if (id === 'seerosen') return { titel: 'Seerosen', text: 'Spring von Blatt zu Blatt bis ans andere Ufer. Wer hineinfällt, schwimmt einfach.', buttons: [] };
  if (id === 'entensteg') {
    return {
      titel: 'Entensteg',
      text: 'Am Tisch auf dem Steg treffen sich die Enten.',
      buttons: r.onOpenGame ? [{ label: 'Enten-Rallye spielen', run: () => r.onOpenGame?.('duck-rally', 'local') }] : [],
    };
  }
  const stand = `Damm: ${r.stufe} von ${DAMM_STUFEN} Stämmen.`;
  if (id === 'holzstapel') {
    return {
      titel: 'Holzstapel',
      text: voll ? 'Der Damm ist fertig.' : r.holz ? 'Du trägst schon einen Stamm. Bring ihn flussabwärts zum Damm.' : stand,
      buttons: voll || r.holz ? [] : [{ label: 'Stamm nehmen', run: r.nimmHolz, bleibt: true }],
    };
  }
  return {
    titel: 'Biberdamm',
    text: voll ? 'Fertig! Danke fürs Helfen.' : `${stand} ${r.holz ? '' : 'Holz liegt am Stapel oben am Ufer.'}`.trim(),
    buttons: !voll && r.holz ? [{ label: 'Stamm einbauen', run: r.legeHolz, bleibt: true }] : [],
  };
}
