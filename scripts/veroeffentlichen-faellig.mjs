// Ist eine Veröffentlichung von main fällig? Aufgerufen von .github/workflows/veroeffentlichen-termin.yml.
//
// GitHub startet geplante Läufe oft Stunden zu spät. Deshalb zählt nicht die Uhrzeit des Laufs, sondern:
//   - seit der letzten erfolgreichen Veröffentlichung ist ein Termin (2, 8 oder 16 Uhr Europe/Berlin) verstrichen und
//   - main stand zu diesem Termin nicht auf dem veröffentlichten Stand.
// Was erst nach einem Termin nach main kommt, wartet auf den nächsten Termin (gebündelt, nicht halbstündlich).
// Läuft oder wartet schon eine Veröffentlichung, passiert nichts; ist derselbe Stand seit dem Termin
// dreimal gescheitert, erst wieder zum nächsten Termin.
//
//   GH_TOKEN=… GITHUB_REPOSITORY=besitzer/repo node scripts/veroeffentlichen-faellig.mjs
//
// Schreibt `faellig=true|false` nach $GITHUB_OUTPUT.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const TERMINE = [2, 8, 16];
export const VERSUCHE_JE_TERMIN = 3;
/** Name, den ci.yml einem Veröffentlichungslauf gibt (`run-name`). */
export const LAUFNAME = 'Veröffentlichung von main';

const berlin = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});
const teile = (zeit) => Object.fromEntries(berlin.formatToParts(zeit).map((t) => [t.type, Number(t.value)]));

/** Zeitpunkt, an dem es am Berliner Kalendertag (als UTC-Mitternacht) `stunde` Uhr wird. */
function terminAm(tag, stunde) {
  // Sommerzeit (UTC+2) zuerst: Die doppelte Stunde im Herbst zählt nur einmal.
  for (const versatz of [2, 1]) {
    const zeit = new Date(tag + (stunde - versatz) * 3_600_000);
    if (teile(zeit).hour === stunde) return zeit;
  }
  // Die Stunde fällt bei der Umstellung im Frühjahr aus: Termin ist der Sprung.
  return new Date(tag + (stunde - 1) * 3_600_000);
}

/** Der jüngste Termin, der zum Zeitpunkt `jetzt` erreicht ist. */
export function letzterTermin(jetzt) {
  const { year, month, day } = teile(jetzt);
  const heute = Date.UTC(year, month - 1, day);
  const termine = [heute - 86_400_000, heute].flatMap((tag) => TERMINE.map((stunde) => terminAm(tag, stunde)));
  return new Date(Math.max(...termine.filter((t) => t <= jetzt).map(Number)));
}

/**
 * @param {object} lage
 * @param {Date} lage.jetzt
 * @param {string} lage.mainSha Stand von main
 * @param {string | null} [lage.terminSha] Stand von main zum jüngsten Termin (fehlt er, zählt der heutige Stand)
 * @param {{ sha: string, zeit: string } | null} lage.letzte letzte erfolgreiche Veröffentlichung
 * @param {{ sha: string, zeit: string, status: string, conclusion: string | null }[]} lage.laeufe Veröffentlichungsläufe
 */
export function entscheide({ jetzt, mainSha, terminSha, letzte, laeufe, pauseBis = null }) {
  const nein = (grund) => ({ faellig: false, grund });
  // Pause (Variable VEROEFFENTLICHEN_PAUSE_BIS): bis dahin startet kein Termin; der Knopf „Run workflow“ geht weiter.
  const pause = pauseBis ? new Date(pauseBis) : null;
  if (pause && !Number.isNaN(pause.getTime()) && jetzt < pause) return nein(`Termine pausieren bis ${pause.toISOString()}.`);
  if (letzte?.sha === mainSha) return nein(`Stand ${mainSha.slice(0, 7)} ist schon veröffentlicht.`);
  const termin = letzterTermin(jetzt);
  if (letzte && new Date(letzte.zeit) >= termin) return nein('Seit der letzten Veröffentlichung ist kein Termin verstrichen.');
  if (terminSha && letzte?.sha === terminSha) return nein('Zum Termin gab es nichts Neues; Späteres wartet auf den nächsten Termin.');
  if (laeufe.some((l) => l.status !== 'completed')) return nein('Eine Veröffentlichung läuft oder wartet schon.');
  const gescheitert = laeufe.filter((l) => l.sha === mainSha && l.conclusion !== 'success' && new Date(l.zeit) >= termin);
  if (gescheitert.length >= VERSUCHE_JE_TERMIN) return nein(`${gescheitert.length} Versuche seit dem Termin gescheitert, weiter zum nächsten Termin.`);
  return { faellig: true, grund: `Termin ${termin.toISOString()} verstrichen, ${mainSha.slice(0, 7)} ist noch nicht veröffentlicht.` };
}

function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  const api = (pfad) => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${pfad}`], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));

  // Jüngste Pages-Veröffentlichung, die je den Status „success“ hatte (ältere stehen später auf „inactive“).
  let letzte = null;
  for (const d of api('deployments?environment=github-pages&per_page=20')) {
    if (!api(`deployments/${d.id}/statuses?per_page=20`).some((s) => s.state === 'success')) continue;
    letzte = { sha: d.sha, zeit: d.created_at };
    break;
  }
  const laeufe = api('actions/workflows/ci.yml/runs?branch=main&event=workflow_dispatch&per_page=50')
    .workflow_runs.filter((l) => l.display_title === LAUFNAME)
    .map((l) => ({ sha: l.head_sha, zeit: l.created_at, status: l.status, conclusion: l.conclusion }));

  const jetzt = new Date();
  // Stand von main zum Termin: der jüngste Commit auf main bis dahin.
  const bis = encodeURIComponent(letzterTermin(jetzt).toISOString());
  const terminSha = api(`commits?sha=main&until=${bis}&per_page=1`)[0]?.sha ?? null;
  const { faellig, grund } = entscheide({ jetzt, mainSha: api('commits/main').sha, terminSha, letzte, laeufe, pauseBis: process.env.PAUSE_BIS || null });
  console.log(grund);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `faellig=${faellig}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
