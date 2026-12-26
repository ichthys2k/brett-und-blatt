import type { TafelButton, TafelModel, TafelRow } from '@brett-und-blatt/hud/light';
import { isTextImage, mathToPlain } from '@brett-und-blatt/engine';

/*
 * Turmbau und Stausee in der Brille, ohne three, React und DOM: die Tafeln zur Wahl, zum Warteraum, zur laufenden Runde und
 * zum Ergebnis. Die Fenster am Bildschirm (`ui/TurmFenster.tsx`, `ui/StauseeFenster.tsx`) bauen sie aus ihrem eigenen Stand
 * und führen dieselben Züge aus; hier liegt nur die Beschreibung.
 */

/** Eine Tafel samt dem, was ein Druck auf ein Feld tut. */
export interface VrRundenTafel {
  model: TafelModel;
  onPress: (id: string) => void;
}

/** Verbindung eines Fensters zur Brille (nur während einer VR-Sitzung). */
export interface VrBruecke {
  zeigen: (tafel: VrRundenTafel | null) => void;
  /** Beendet die Sitzung; das Fenster steht dann am Bildschirm. */
  amBildschirm: () => void;
}

/** Eine Reihe zum Wählen: Kennungen `<key>:<Wert>`, der gewählte Wert ist gerahmt. */
export interface VrWahlGruppe {
  key: string;
  werte: readonly (readonly [string, string])[];
  wert: string;
  /** Höchstens so viele Felder nebeneinander. */
  jeReihe?: number;
}

const teile = <T>(liste: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(liste.length / n) }, (_, i) => liste.slice(i * n, (i + 1) * n));

const knopfReihen = (buttons: readonly TafelButton[], n: number): TafelRow[] => teile(buttons, n).map((reihe) => ({ kind: 'buttons', buttons: reihe }));

export interface VrWahlTafel {
  id: string;
  titel: string;
  text?: readonly string[];
  gruppen: readonly VrWahlGruppe[];
  meldung?: string | null;
  knoepfe: readonly TafelButton[];
}

export function wahlTafel({ id, titel, text = [], gruppen, meldung, knoepfe }: VrWahlTafel): TafelModel {
  return {
    id,
    title: titel,
    rows: [
      ...text.map((t): TafelRow => ({ kind: 'text', text: t, size: 'small', tone: 'muted' })),
      ...gruppen.flatMap((g) =>
        teile(g.werte, g.jeReihe ?? 6).map((reihe): TafelRow => ({ kind: 'chips', chips: reihe.map(([w, label]) => ({ id: `${g.key}:${w}`, label, active: w === g.wert })) })),
      ),
      ...(meldung ? [{ kind: 'text', text: meldung, tone: 'hint' } as const] : []),
      { kind: 'gap' },
      ...knopfReihen(knoepfe, 3),
    ],
  };
}

export interface VrFrage {
  prompt: string;
  choices: readonly string[];
  image?: string | undefined;
  /** Antworten werden getippt: das geht nur am Bildschirm. */
  tippen: boolean;
}

export interface VrLaufTafel {
  id: string;
  titel: string;
  /** Höhe, Zeit oder Wasserstand. */
  stand: string;
  /** Die ersten Plätze in einer Zeile. */
  rang: string;
  warnung?: string | null;
  /** Ergebnis der letzten Antwort. */
  rueckmeldung?: { gut: boolean; text: string } | null;
  hinweis?: string | null;
  /** Stufen zur Wahl (leer: keine). */
  stufen?: readonly { stufe: number; name: string; lohn: string }[];
  frage?: VrFrage | null;
  /** Wasser anhalten bzw. anheben (nur die Leitung). */
  leitung?: { pause: boolean; anheben: boolean };
  anklopfend?: { id: string; name: string } | null;
}

/** Passen die Antworten nebeneinander auf Knöpfe? Sonst stehen sie als Text darüber. */
const KURZ = 14;

/**
 * Tafel der laufenden Runde. Kennungen: `stufe:<n>`, `antwort:<i>`, `pause`, `anheben`, `ein:<id>`, `nicht:<id>`,
 * `bildschirm`, `ende`.
 */
export function laufTafel(t: VrLaufTafel): TafelModel {
  const rows: TafelRow[] = [
    { kind: 'text', text: t.stand },
    ...(t.rang ? [{ kind: 'text', text: t.rang, size: 'small', tone: 'muted' } as const] : []),
    ...(t.warnung ? [{ kind: 'text', text: t.warnung, tone: 'accent' } as const] : []),
  ];
  if (t.rueckmeldung) rows.push({ kind: 'text', text: t.rueckmeldung.text, size: 'small', tone: t.rueckmeldung.gut ? 'good' : 'hint' });
  if (t.hinweis) rows.push({ kind: 'text', text: t.hinweis, tone: 'muted' });
  let amBildschirm = false;
  if (t.stufen?.length) {
    rows.push({ kind: 'buttons', buttons: t.stufen.map((s) => ({ id: `stufe:${s.stufe}`, label: s.name, tone: 'primary' })) });
    rows.push({ kind: 'text', text: t.stufen.map((s) => `${s.name}: ${s.lohn}`).join(' · '), size: 'small', tone: 'muted' });
  }
  const f = t.frage;
  if (f) {
    rows.push({ kind: 'text', text: mathToPlain(f.prompt), size: 'title' });
    if (f.image && isTextImage(f.image)) rows.push({ kind: 'text', text: f.image, size: 'title' });
    else if (f.image) {
      amBildschirm = true;
      rows.push({ kind: 'text', text: 'Das Bild zur Frage gibt es nur am Bildschirm.', size: 'small', tone: 'hint' });
    }
    if (f.tippen) {
      amBildschirm = true;
      rows.push({ kind: 'text', text: 'Getippte Antworten gehen nur am Bildschirm.', size: 'small', tone: 'hint' });
    } else {
      const antworten = f.choices.map((c, i) => ({ buchstabe: String.fromCharCode(65 + i), text: mathToPlain(c), id: `antwort:${i}` }));
      const kurz = antworten.every((a) => a.text.length <= KURZ);
      if (!kurz) for (const a of antworten) rows.push({ kind: 'text', text: `${a.buchstabe}:  ${a.text}` });
      rows.push({ kind: 'buttons', buttons: antworten.map((a) => ({ id: a.id, label: kurz ? `${a.buchstabe}   ${a.text}` : a.buchstabe, tone: 'primary' })) });
    }
  }
  if (t.anklopfend) {
    rows.push({ kind: 'text', text: `${t.anklopfend.name} klopft an`, tone: 'accent' });
    rows.push({ kind: 'buttons', buttons: [{ id: `ein:${t.anklopfend.id}`, label: 'Hereinlassen' }, { id: `nicht:${t.anklopfend.id}`, label: 'Nicht jetzt' }] });
  }
  rows.push({ kind: 'gap' });
  rows.push({
    kind: 'buttons',
    buttons: [
      ...(t.leitung?.pause ? [{ id: 'pause', label: 'Wasser anhalten' }] : []),
      ...(t.leitung?.anheben ? [{ id: 'anheben', label: 'Wasser anheben' }] : []),
      ...(amBildschirm ? [{ id: 'bildschirm', label: 'Am Bildschirm' }] : []),
      { id: 'ende', label: 'Aufhören' },
    ],
  });
  return { id: t.id, title: t.titel, rows };
}

/** Ergebnis einer Runde. Kennungen: `ende`, `nochmal`. */
export function endeTafel(id: string, titel: string, zeilen: readonly string[], zurueck: string, nochmal: boolean): TafelModel {
  return {
    id,
    title: titel,
    rows: [
      ...zeilen.filter(Boolean).map((text): TafelRow => ({ kind: 'text', text })),
      { kind: 'gap' },
      { kind: 'buttons', buttons: [{ id: 'ende', label: zurueck }, ...(nochmal ? [{ id: 'nochmal', label: 'Nochmal', tone: 'primary' as const }] : [])] },
    ],
  };
}
