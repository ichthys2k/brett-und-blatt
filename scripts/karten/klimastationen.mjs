#!/usr/bin/env node
/*
 * Schreibt die Klimastationen in `packages/engine/src/geo/climateStations.ts` (Vorhaben #2006).
 *
 *   node scripts/karten/klimastationen.mjs <Ordner außerhalb des Repos>
 *
 * Lädt fehlende Dateien vom Climate Data Center des Deutschen Wetterdienstes (CC BY 4.0) in den Ordner. Hinter einem Proxy hilft
 * `NODE_USE_ENV_PROXY=1`. Die Jahressumme zählt immer die zwölf Monate zusammen: Der Jahreswert deutscher Stationen beruht in der
 * Quelle zum Teil auf anderen Jahren (Freiburg 886,5 statt 873,5 mm) und passte sonst nicht zum Diagramm. Neue Stationen immer ans Ende der Liste: Aufgabenvorlagen nennen sie als Zahl.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CDC = 'https://opendata.dwd.de/climate_environment/CDC';
const DE = `${CDC}/observations_germany/climate/multi_annual`;
const WORLD = `${CDC}/observations_global/CLIMAT/multi_annual`;
const FILES = {
  'Temperatur_1991-2020.txt': `${DE}/mean_91-20/Temperatur_1991-2020.txt`,
  'Niederschlag_1991-2020.txt': `${DE}/mean_91-20/Niederschlag_1991-2020.txt`,
  'Temperatur_1991-2020_Stationsliste.txt': `${DE}/mean_91-20/Temperatur_1991-2020_Stationsliste.txt`,
  'Temperatur_1961-1990.txt': `${DE}/mean_61-90/Temperatur_1961-1990.txt`,
  'gt_1991_2020.txt': `${WORLD}/air_temperature_mean/1991_2020.txt`,
  'gt_1961_1990.txt': `${WORLD}/air_temperature_mean/1961_1990.txt`,
  'gn_1991_2020.txt': `${WORLD}/precipitation_total/1991_2020.txt`,
  'gn_1961_1990.txt': `${WORLD}/precipitation_total/1961_1990.txt`,
  'stations_list_CLIMAT_data.txt': `${CDC}/help/stations_list_CLIMAT_data.txt`,
};

/** Kennung, Anzeigename, Land, Nummer (deutsche Station ohne, WMO-Nummer mit fünf Stellen), ggf. ältere Periode. */
const STATIONS = [
  ['stuttgart', 'Stuttgart', 'Deutschland', '4928'],
  ['freiburg', 'Freiburg im Breisgau', 'Deutschland', '1443'],
  ['hamburg', 'Hamburg', 'Deutschland', '1975'],
  ['berlin', 'Berlin', 'Deutschland', '433'],
  ['muenchen', 'München', 'Deutschland', '3379'],
  ['feldberg', 'Feldberg im Schwarzwald', 'Deutschland', '1346'],
  ['zugspitze', 'Zugspitze', 'Deutschland', '5792'],
  ['london', 'London', 'Großbritannien', '03772'],
  ['valentia', 'Valentia', 'Irland', '03953'],
  ['bergen', 'Bergen', 'Norwegen', '01317'],
  ['vardoe', 'Vardø', 'Norwegen', '01098', '1961–1990'],
  ['sodankylae', 'Sodankylä', 'Finnland', '02836'],
  ['warschau', 'Warschau', 'Polen', '12375'],
  ['moskau', 'Moskau', 'Russland', '27612'],
  ['rom', 'Rom', 'Italien', '16242'],
  ['messina', 'Messina', 'Italien', '16420'],
  ['sevilla', 'Sevilla', 'Spanien', '08391'],
  // Für Athen und Lima fehlt in der Quelle der Niederschlag 1991–2020.
  ['athen', 'Athen', 'Griechenland', '16714', '1961–1990'],
  ['tunis', 'Tunis', 'Tunesien', '60715'],
  ['kairo', 'Kairo', 'Ägypten', '62366'],
  ['insalah', 'In Salah', 'Algerien', '60630'],
  ['niamey', 'Niamey', 'Niger', '61052'],
  ['bamako', 'Bamako', 'Mali', '61291'],
  ['manaus', 'Manaus', 'Brasilien', '82331'],
  ['belem', 'Belém', 'Brasilien', '82191'],
  ['singapur', 'Singapur', 'Singapur', '48698'],
  ['mumbai', 'Mumbai', 'Indien', '43057'],
  ['daressalam', 'Daressalam', 'Tansania', '63894'],
  ['livingstone', 'Livingstone', 'Sambia', '67743'],
  ['darwin', 'Darwin', 'Australien', '94120'],
  ['brasilia', 'Brasília', 'Brasilien', '83377'],
  ['kapstadt', 'Kapstadt', 'Südafrika', '68816'],
  ['newyork', 'New York', 'USA', '72506'],
  ['lima', 'Lima', 'Peru', '84628', '1961–1990'],
  ['irkutsk', 'Irkutsk', 'Russland', '30710'],
  ['jakutsk', 'Jakutsk', 'Russland', '24959'],
  ['dikson', 'Dikson', 'Russland', '20674'],
  ['utqiagvik', 'Utqiaġvik (Barrow)', 'USA', '70026'],
  ['malaga', 'Málaga', 'Spanien', '08482'],
];

const dir = process.argv[2];
if (!dir) throw new Error('Aufruf: node scripts/karten/klimastationen.mjs <Ordner außerhalb des Repos>');
for (const [file, url] of Object.entries(FILES)) {
  if (existsSync(join(dir, file))) continue;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  writeFileSync(join(dir, file), Buffer.from(await res.arrayBuffer()));
}

const table = (file) => {
  const german = !/^g|^stations/.test(file);
  const text = new TextDecoder(german ? 'latin1' : 'utf-8').decode(readFileSync(join(dir, file)));
  return new Map(text.split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(';').map((c) => c.trim())).map((c) => [c[0], c.slice(1)]));
};
const T = Object.fromEntries(Object.keys(FILES).map((f) => [f, table(f)]));
const numbers = (cells, what) => {
  const v = cells?.map(Number);
  if (!v || v.length !== 12 || cells.some((c) => c === '') || v.some((x) => !Number.isFinite(x) || x <= -99)) throw new Error(`${what}: Werte fehlen`);
  return v;
};
const sum = (v) => v.reduce((a, b) => a + b, 0);
const r1 = (x) => Math.round(x * 10) / 10;

const rows = STATIONS.map(([id, name, country, nr, old]) => {
  const period = old ?? '1991–2020';
  let s;
  if (nr.length < 5) {
    const [place, lat, lon, height] = T['Temperatur_1991-2020_Stationsliste.txt'].get(nr);
    const t = T['Temperatur_1991-2020.txt'].get(nr);
    const n = T['Niederschlag_1991-2020.txt'].get(nr);
    s = { source: `${place}, DWD-Station ${nr}`, height, lat, lon, t: numbers(t.slice(2, 14), name), n: numbers(n.slice(2, 14), name), meanT: Number(t[14]), sumN: Math.round(sum(numbers(n.slice(2, 14), name))), earlierT: Number(T['Temperatur_1961-1990.txt'].get(nr)[14]) };
  } else {
    const [place, lat, lon, height] = T['stations_list_CLIMAT_data.txt'].get(nr);
    const file = period.replace('–', '_');
    const t = numbers(T[`gt_${file}.txt`].get(nr), name);
    const n = numbers(T[`gn_${file}.txt`].get(nr), name);
    const before = T['gt_1961_1990.txt'].get(nr);
    s = { source: `${place.replace(/\s+/g, ' ')}, WMO ${nr}`, height, lat, lon, t, n, meanT: r1(sum(t) / 12), sumN: Math.round(sum(n)), ...(!old && before && before.every((c) => c !== '') ? { earlierT: r1(sum(numbers(before, name)) / 12) } : {}) };
  }
  const q = (x) => `'${x.replace(/'/g, "\\'")}'`;
  return `  { id: ${q(id)}, name: ${q(name)}, country: ${q(country)}, source: ${q(s.source)}, period: ${q(period)}, height: ${Math.round(Number(s.height))}, lat: ${r1(Number(s.lat))}, lon: ${r1(Number(s.lon))}, t: [${s.t.join(', ')}], n: [${s.n.join(', ')}], meanT: ${s.meanT}, sumN: ${s.sumN}${s.earlierT === undefined ? '' : `, earlierT: ${s.earlierT}`} },`;
});

const target = new URL('../../packages/engine/src/geo/climateStations.ts', import.meta.url);
const source = readFileSync(target, 'utf8');
const out = source.replace(/( {2}\/\/ <stationen>\n)[\s\S]*?( {2}\/\/ <\/stationen>)/, (_, a, b) => `${a}${rows.join('\n')}\n${b}`);
writeFileSync(target, out);
console.log(`${rows.length} Stationen geschrieben`);
