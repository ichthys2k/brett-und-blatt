/* Wie lange jemand weg war und was die Seite dazu sagt. Rein, ohne Uhr: die Zeiten gibt der Arbeitsfaden hinein. */
import { TICKS_PER_SECOND } from '@brett-und-blatt/fabrik';
import type { Rueckkehr } from './protokoll';

const MINUTE = 60_000;
/** Weiter zurück wird nicht nachgeholt; so macht eine falsch gestellte Uhr keine Jahre daraus. */
export const HOECHSTENS_MS = 30 * 24 * 60 * MINUTE;
/** Kürzere Pausen holt die Fabrik still nach. */
export const MELDEN_AB_MS = MINUTE;

/** Takte zwischen zwei Uhrzeiten. Läuft die Uhr rückwärts, ist keine Zeit vergangen. */
export function takteZwischen(von: number, bis: number): number {
  const ms = bis - von;
  return ms > 0 ? Math.floor((Math.min(ms, HOECHSTENS_MS) / 1000) * TICKS_PER_SECOND) : 0;
}

/** Uhrzeit aus dem gesicherten Stand. Alte Stände haben keine, dann gilt `jetzt`: nichts nachholen. */
export function gesicherteZeit(text: string | undefined, jetzt: number): number {
  const zeit = text === undefined ? NaN : Number(text);
  return Number.isFinite(zeit) && zeit > 0 ? zeit : jetzt;
}

const menge = (n: number, eins: string, viele: string): string => (n === 1 ? eins : `${n.toLocaleString('de-DE')} ${viele}`);

export function dauer(ms: number): string {
  const minuten = Math.max(1, Math.floor(ms / MINUTE));
  if (minuten < 60) return menge(minuten, 'eine Minute', 'Minuten');
  const stunden = Math.floor(minuten / 60);
  if (stunden < 48) return menge(stunden, 'eine Stunde', 'Stunden');
  return menge(Math.floor(stunden / 24), 'einen Tag', 'Tage');
}

export function rueckkehrText({ ms, geliefert, volleLager, geschaetzt, zielOffen }: Rueckkehr): string {
  const saetze = [`Du warst ${dauer(ms)} weg.`];
  if (ms > HOECHSTENS_MS) saetze.push('Deine Fabrik hat 30 Tage davon weitergearbeitet.');
  else saetze.push('Deine Fabrik hat weitergearbeitet.');
  if (geliefert > 0) saetze.push(geliefert === 1 ? 'Eine Ware kam ans Ziel.' : `${geschaetzt ? 'Ungefähr ' : ''}${geliefert.toLocaleString('de-DE')} Waren kamen ans Ziel.`);
  if (volleLager > 0) saetze.push(volleLager === 1 ? 'Ein Lager ist jetzt voll.' : `${volleLager} Lager sind jetzt voll.`);
  if (zielOffen) saetze.push('Für dein Ziel zählen die Mutscheln ab jetzt.');
  return saetze.join(' ');
}
