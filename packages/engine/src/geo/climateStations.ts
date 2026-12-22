/*
 * Klimastationen mit echten Monatsmitteln für `klimadiagramm(stuttgart)` (Vorhaben #2006). Datenbasis: Deutscher Wetterdienst (Climate
 * Data Center, CC BY 4.0, Nachweis in `THIRD_PARTY.md`): deutsche Stationen aus den vieljährigen Mittelwerten, alle anderen aus den
 * weltweiten CLIMAT-Mitteln. Die Zeilen zwischen den Marken schreibt `scripts/karten/klimastationen.mjs`; nie von Hand ändern.
 *
 * Aufgabenvorlagen nennen eine Station auch als Zahl (Stelle in der Liste ab 1). Neue Stationen kommen darum immer ans Ende.
 */
import { MathError, rat, type Rational } from '../math/rational';

export interface ClimateStation {
  /** Kennung im Aufruf und im Dateinamen: nur Kleinbuchstaben. */
  id: string;
  name: string;
  country: string;
  /** Name und Nummer beim DWD (deutsche Stationen) bzw. in der WMO-Liste. */
  source: string;
  period: '1991–2020' | '1961–1990';
  /** Höhe in m, Breite (Süd negativ), Länge (West negativ). */
  height: number;
  lat: number;
  lon: number;
  /** Monatsmittel in °C und Monatssummen in mm, Januar bis Dezember, wie in der Quelle. */
  t: readonly number[];
  n: readonly number[];
  /** Jahresmittel: Jahreswert der Quelle, sonst aus den zwölf Monaten; Jahressumme: Summe der zwölf Monate, gerundet auf ganze mm. */
  meanT: number;
  sumN: number;
  /** Jahresmittel der Temperatur 1961–1990 (nur bei Stationen mit 1991–2020, sofern vorhanden). */
  earlierT?: number;
}

export const CLIMATE_STATIONS: readonly ClimateStation[] = [
  // <stationen>
  { id: 'stuttgart', name: 'Stuttgart', country: 'Deutschland', source: 'Stuttgart (Schnarrenberg), DWD-Station 4928', period: '1991–2020', height: 314, lat: 48.8, lon: 9.2, t: [2.1, 3, 6.6, 10.7, 14.6, 18, 20, 19.6, 15.2, 10.6, 5.8, 2.8], n: [44, 37, 44, 38, 78, 77, 84, 74, 52, 56, 53, 54], meanT: 10.7, sumN: 691, earlierT: 9.5 },
  { id: 'freiburg', name: 'Freiburg im Breisgau', country: 'Deutschland', source: 'Freiburg, DWD-Station 1443', period: '1991–2020', height: 237, lat: 48, lon: 7.8, t: [2.5, 3.5, 7, 10.8, 14.9, 18.3, 20.1, 19.7, 15.4, 10.9, 6.1, 3.4], n: [48.6, 49.1, 54.3, 63.8, 103.4, 89.8, 92.2, 83.3, 77.4, 78.5, 66.2, 66.9], meanT: 11, sumN: 874, earlierT: 10 },
  { id: 'hamburg', name: 'Hamburg', country: 'Deutschland', source: 'Hamburg-Fuhlsbüttel, DWD-Station 1975', period: '1991–2020', height: 11, lat: 53.6, lon: 10, t: [2, 2.4, 4.8, 9, 12.9, 16, 18.3, 18, 14.3, 9.9, 5.6, 2.9], n: [66.7, 54.9, 56.7, 39.2, 57.8, 74.4, 81.8, 77.5, 64.7, 63, 61.1, 72.6], meanT: 9.6, sumN: 770, earlierT: 8.6 },
  { id: 'berlin', name: 'Berlin', country: 'Deutschland', source: 'Berlin-Tempelhof, DWD-Station 433', period: '1991–2020', height: 48, lat: 52.5, lon: 13.4, t: [1.2, 2.2, 5.2, 10.4, 14.8, 18.1, 20.2, 19.8, 15.2, 10.2, 5.4, 2.3], n: [47.7, 36, 40.5, 29.3, 52.3, 58.2, 71.7, 58.1, 46.6, 43.9, 41.7, 44.2], meanT: 10.4, sumN: 570, earlierT: 9.5 },
  { id: 'muenchen', name: 'München', country: 'Deutschland', source: 'München-Stadt, DWD-Station 3379', period: '1991–2020', height: 515, lat: 48.2, lon: 11.5, t: [0.9, 1.9, 5.7, 10.2, 14.3, 17.8, 19.6, 19.4, 14.7, 10.1, 4.9, 1.8], n: [51.9, 45.5, 61.2, 56, 107, 120.9, 118.9, 116.5, 78.1, 66.9, 58.4, 58.5], meanT: 10.1, sumN: 940, earlierT: 9.1 },
  { id: 'feldberg', name: 'Feldberg im Schwarzwald', country: 'Deutschland', source: 'Feldberg/Schwarzwald, DWD-Station 1346', period: '1991–2020', height: 1486, lat: 47.9, lon: 8, t: [-2.4, -2.8, -0.4, 2.8, 6.7, 10.2, 12.2, 12.3, 8.5, 5.4, 1.1, -1.6], n: [119.3, 88.7, 102.4, 101.7, 165.2, 150, 155.4, 141.8, 131.4, 153.6, 134, 150.1], meanT: 4.3, sumN: 1594, earlierT: 3.3 },
  { id: 'zugspitze', name: 'Zugspitze', country: 'Deutschland', source: 'Zugspitze, DWD-Station 5792', period: '1991–2020', height: 2956, lat: 47.4, lon: 11, t: [-10.3, -11.1, -9.1, -6.4, -2.4, 1.4, 3.2, 3.6, 0.4, -2.1, -6.2, -9.4], n: [176.5, 157.4, 208.1, 171.7, 192.7, 181.4, 184.5, 184.6, 150.2, 127.6, 157.4, 183.3], meanT: -4.1, sumN: 2075, earlierT: -5 },
  { id: 'london', name: 'London', country: 'Großbritannien', source: 'London, WMO 03772', period: '1991–2020', height: 25, lat: 51.5, lon: -0.4, t: [5.6, 5.8, 7.9, 10.5, 13.7, 16.8, 19, 18.7, 15.9, 12.3, 8.4, 5.9], n: [58.8, 45, 38.8, 42.3, 45.9, 47.2, 45.8, 52.8, 49.6, 65.1, 66.6, 57], meanT: 11.7, sumN: 615, earlierT: 10.5 },
  { id: 'valentia', name: 'Valentia', country: 'Irland', source: 'Valentia Observ., WMO 03953', period: '1991–2020', height: 25, lat: 51.9, lon: -10.2, t: [7.4, 7.5, 8.2, 9.6, 11.7, 13.8, 15.3, 15.4, 14.3, 12, 9.5, 8.1], n: [187, 137.1, 116.1, 108.4, 94.4, 100.8, 117.2, 114.2, 129.8, 173, 189.2, 179.4], meanT: 11.1, sumN: 1647, earlierT: 10.4 },
  { id: 'bergen', name: 'Bergen', country: 'Norwegen', source: 'Bergen, WMO 01317', period: '1991–2020', height: 36, lat: 60.4, lon: 5.3, t: [2.6, 2.3, 3.8, 7.2, 10.7, 13.6, 15.6, 15.4, 12.6, 8.6, 5.3, 3.1], n: [256.3, 209.3, 201.7, 140.6, 108.5, 132.3, 157.5, 207.9, 248.5, 268.1, 275.1, 289.8], meanT: 8.4, sumN: 2496, earlierT: 7.6 },
  { id: 'vardoe', name: 'Vardø', country: 'Norwegen', source: 'Vardo, WMO 01098', period: '1961–1990', height: 15, lat: 70.4, lon: 31.1, t: [-5.1, -5.4, -3.5, -1.1, 2.6, 6.2, 9.3, 9.2, 6.7, 2.5, -1.4, -3.7], n: [55, 41, 34, 33, 30, 42, 49, 55, 54, 58, 59, 53], meanT: 1.4, sumN: 563 },
  { id: 'sodankylae', name: 'Sodankylä', country: 'Finnland', source: 'Sodankyla, WMO 02836', period: '1991–2020', height: 179, lat: 67.4, lon: 26.6, t: [-12.5, -12.1, -7.1, -0.8, 5.6, 11.9, 15, 12.4, 7, 0, -5.8, -9.6], n: [36.1, 30.8, 30, 31.6, 40.1, 60.8, 75.5, 55.8, 51.7, 47.4, 42.4, 40.9], meanT: 0.3, sumN: 543, earlierT: -1 },
  { id: 'warschau', name: 'Warschau', country: 'Polen', source: 'Warsaw, WMO 12375', period: '1991–2020', height: 107, lat: 52.2, lon: 21, t: [-1.5, -0.4, 3.2, 9.2, 14.3, 17.7, 19.7, 19.1, 14, 8.7, 3.8, -0.1], n: [31, 29.8, 29, 35.1, 55.5, 63.9, 82.2, 60.6, 50.4, 40.2, 36, 36.1], meanT: 9, sumN: 550, earlierT: 7.8 },
  { id: 'moskau', name: 'Moskau', country: 'Russland', source: 'Moscow, WMO 27612', period: '1991–2020', height: 157, lat: 55.8, lon: 37.6, t: [-6.2, -5.9, -0.7, 6.9, 13.6, 17.3, 19.7, 17.6, 11.9, 5.8, -0.5, -4.4], n: [53, 43.9, 38.9, 36.6, 61.2, 77.1, 83.8, 78.2, 66.1, 70, 52, 50.9], meanT: 6.3, sumN: 712, earlierT: 4.9 },
  { id: 'rom', name: 'Rom', country: 'Italien', source: 'Rom (Fiumicino Airp.), WMO 16242', period: '1991–2020', height: 4, lat: 41.8, lon: 12.2, t: [8.5, 9, 11.2, 13.8, 17.8, 21.8, 24.4, 24.7, 21.2, 17.4, 13.1, 9.4], n: [53.8, 57.9, 51.5, 46.7, 37.1, 18.7, 12.3, 23.3, 59.8, 90, 98.9, 72.6], meanT: 16, sumN: 623 },
  { id: 'messina', name: 'Messina', country: 'Italien', source: 'Messina, WMO 16420', period: '1991–2020', height: 54, lat: 38.2, lon: 15.6, t: [12.4, 12.3, 14, 16.2, 20, 24.2, 27.2, 27.8, 24.4, 20.9, 17.1, 13.7], n: [118.5, 92.4, 94, 65.5, 37.1, 32.1, 19.8, 29.9, 91.8, 106.1, 126.8, 127.5], meanT: 19.2, sumN: 942, earlierT: 18.3 },
  { id: 'sevilla', name: 'Sevilla', country: 'Spanien', source: 'Sevilla Airp., WMO 08391', period: '1991–2020', height: 31, lat: 37.4, lon: -5.9, t: [11.2, 12.6, 15.5, 17.6, 21.3, 25.3, 28, 28.1, 24.7, 20.4, 15.1, 12.1], n: [56.3, 46.2, 46.9, 54, 33.9, 5.8, 0.6, 2.5, 33.1, 75.4, 72.2, 77.2], meanT: 19.3, sumN: 504, earlierT: 18.2 },
  { id: 'athen', name: 'Athen', country: 'Griechenland', source: 'Athen (Observat.), WMO 16714', period: '1961–1990', height: 107, lat: 38, lon: 23.7, t: [9.3, 9.8, 11.7, 15.4, 20.1, 24.6, 27, 26.7, 23.3, 18.3, 14.5, 11.2], n: [44, 48, 42, 29, 18, 10, 3, 4, 12, 50, 51, 66], meanT: 17.7, sumN: 377 },
  { id: 'tunis', name: 'Tunis', country: 'Tunesien', source: 'Tunis, WMO 60715', period: '1991–2020', height: 4, lat: 36.8, lon: 10.2, t: [12.3, 12.5, 14.6, 17.2, 21, 25.1, 28.1, 28.7, 25.6, 22, 17.2, 13.5], n: [58.9, 54.9, 45.8, 37.9, 22.4, 12.8, 4.4, 14.5, 58.2, 54.7, 53.1, 68.1], meanT: 19.8, sumN: 486, earlierT: 18.4 },
  { id: 'kairo', name: 'Kairo', country: 'Ägypten', source: 'Kairo Airp., WMO 62366', period: '1991–2020', height: 68, lat: 30.1, lon: 31.4, t: [14.4, 15.6, 18.3, 21.8, 25.6, 28.2, 29.1, 29.2, 27.6, 24.6, 20, 15.9], n: [4.8, 3.8, 6.3, 1.3, 0.2, 0, 0, 0, 0, 0.7, 4.3, 3.4], meanT: 22.5, sumN: 25, earlierT: 21.4 },
  { id: 'insalah', name: 'In Salah', country: 'Algerien', source: 'In Salah Airp., WMO 60630', period: '1991–2020', height: 269, lat: 27.3, lon: 2.5, t: [14.4, 17.1, 21.6, 26.2, 31.2, 35.7, 38.2, 37.5, 34.3, 28.1, 20.4, 15.8], n: [2.9, 1, 1.4, 1.3, 0.8, 1.2, 0.1, 0.6, 1.4, 1.4, 1.4, 0.5], meanT: 26.7, sumN: 14, earlierT: 26 },
  { id: 'niamey', name: 'Niamey', country: 'Niger', source: 'Niamey Airport, WMO 61052', period: '1991–2020', height: 227, lat: 13.5, lon: 2.2, t: [24.6, 27.8, 31.9, 34.7, 34.5, 32.2, 29.5, 28.1, 29.6, 31.5, 29, 25.5], n: [0, 0.3, 0.2, 9.8, 25.3, 78.6, 145.6, 192.6, 85.1, 16.7, 0, 0], meanT: 29.9, sumN: 554, earlierT: 29.1 },
  { id: 'bamako', name: 'Bamako', country: 'Mali', source: 'Bamako Airp., WMO 61291', period: '1991–2020', height: 381, lat: 12.5, lon: -7.9, t: [24.9, 27.9, 30.6, 32.3, 31.6, 29.1, 26.8, 26.1, 26.7, 27.8, 26.7, 25.1], n: [2.1, 0.8, 3.7, 17.7, 70.9, 129.9, 227.4, 263.8, 175.7, 52.6, 2.2, 0], meanT: 28, sumN: 947, earlierT: 27.7 },
  { id: 'manaus', name: 'Manaus', country: 'Brasilien', source: 'Manaus, WMO 82331', period: '1991–2020', height: 72, lat: -3.1, lon: -60, t: [26.6, 26.6, 26.6, 26.7, 27, 27.3, 27.5, 28.2, 28.6, 28.5, 28, 27.2], n: [305.6, 296.8, 320.9, 331, 233.3, 117.2, 67.1, 56.1, 79, 113.9, 188, 253.5], meanT: 27.4, sumN: 2362, earlierT: 26.7 },
  { id: 'belem', name: 'Belém', country: 'Brasilien', source: 'Belem, WMO 82191', period: '1991–2020', height: 10, lat: -1.4, lon: -48.5, t: [26.3, 26.1, 26.3, 26.5, 26.8, 26.9, 26.8, 27.1, 27.3, 27.3, 27.4, 27], n: [393.8, 437.8, 506.3, 465.5, 323.6, 205.8, 156, 128.7, 120.1, 135.8, 151.4, 283.5], meanT: 26.8, sumN: 3308, earlierT: 25.9 },
  { id: 'singapur', name: 'Singapur', country: 'Singapur', source: 'Singapore Airp., WMO 48698', period: '1991–2020', height: 16, lat: 1.4, lon: 104, t: [26.8, 27.3, 27.8, 28.2, 28.6, 28.5, 28.2, 28.1, 28, 27.9, 27.2, 26.8], n: [221.6, 105, 151.1, 163.8, 163.8, 137.1, 144.8, 148.9, 124.6, 166.4, 254.1, 332.1], meanT: 27.8, sumN: 2113, earlierT: 26.7 },
  { id: 'mumbai', name: 'Mumbai', country: 'Indien', source: 'Mumbai/Colaba, WMO 43057', period: '1991–2020', height: 11, lat: 18.9, lon: 72.8, t: [24.8, 25.4, 27.3, 29.1, 30.7, 29.4, 27.8, 27.5, 27.8, 29.1, 28.6, 26.6], n: [0.6, 0.4, 0.7, 0.2, 15.9, 506, 768.5, 471.9, 355.6, 81.7, 8.5, 3.4], meanT: 27.8, sumN: 2213, earlierT: 27.5 },
  { id: 'daressalam', name: 'Daressalam', country: 'Tansania', source: 'Dar es Salaam Airport, WMO 63894', period: '1991–2020', height: 55, lat: -6.9, lon: 39.2, t: [28.2, 28.2, 27.7, 26.5, 25.6, 24.6, 23.9, 24.1, 24.8, 25.9, 26.9, 27.8], n: [54.2, 70.8, 169.6, 263.6, 172.2, 31.3, 15.8, 17.8, 20.2, 77.3, 114.4, 110.2], meanT: 26.2, sumN: 1117, earlierT: 25.7 },
  { id: 'livingstone', name: 'Livingstone', country: 'Sambia', source: 'Livingstone, WMO 67743', period: '1991–2020', height: 986, lat: -17.8, lon: 25.8, t: [25.2, 24.9, 24.6, 22.9, 20.1, 17.4, 16.9, 20.4, 24.5, 27.4, 27, 25.6], n: [175.2, 133.2, 83.3, 19.5, 2.4, 0.2, 0.1, 0.3, 1.4, 11.1, 77.7, 141.9], meanT: 23.1, sumN: 646, earlierT: 21.9 },
  { id: 'darwin', name: 'Darwin', country: 'Australien', source: 'Darwin/NT, WMO 94120', period: '1991–2020', height: 35, lat: -12.4, lon: 130.9, t: [28.5, 28.3, 28.5, 28.6, 27.3, 25.6, 25.2, 25.9, 28, 29.3, 29.6, 29.3], n: [470.7, 412.4, 313.7, 105.1, 20.7, 2.2, 0.9, 0.8, 14.3, 68.9, 143.5, 279.3], meanT: 27.8, sumN: 1833, earlierT: 27.2 },
  { id: 'brasilia', name: 'Brasília', country: 'Brasilien', source: 'Brasilia, WMO 83377', period: '1991–2020', height: 1159, lat: -15.8, lon: -47.9, t: [21.9, 21.9, 21.8, 21.6, 20.3, 19.3, 19.3, 21, 22.8, 23.1, 21.7, 21.7], n: [206, 179.5, 226, 145.2, 26.9, 3.3, 1.5, 16.3, 38.1, 141.8, 253.1, 241.1], meanT: 21.4, sumN: 1479, earlierT: 21.2 },
  { id: 'kapstadt', name: 'Kapstadt', country: 'Südafrika', source: 'Cape Town Airport, WMO 68816', period: '1991–2020', height: 42, lat: -34, lon: 18.6, t: [21.8, 21.9, 20.5, 17.9, 15.4, 13.2, 12.7, 13, 14.5, 16.9, 18.6, 20.7], n: [9.4, 9.6, 12.5, 40.1, 61.1, 92.3, 84.8, 72.4, 44.3, 28.4, 25.3, 12.8], meanT: 17.3, sumN: 493, earlierT: 16.2 },
  { id: 'newyork', name: 'New York', country: 'USA', source: 'New York (C. Park)/NY, WMO 72506', period: '1991–2020', height: 48, lat: 40.8, lon: -74, t: [0.9, 2.2, 6, 12, 17.3, 22.2, 25.3, 24.5, 20.7, 14.4, 8.9, 3.9], n: [92.5, 81, 109.1, 104, 100.7, 115.3, 116.9, 115.7, 109.6, 111.3, 90.9, 111.2], meanT: 13.2, sumN: 1258 },
  { id: 'lima', name: 'Lima', country: 'Peru', source: 'Lima/Callao, WMO 84628', period: '1961–1990', height: 13, lat: -12, lon: -77.1, t: [22.1, 23.1, 22.7, 21, 19.2, 18, 17.1, 16.2, 16.4, 17.3, 18.7, 20.7], n: [1, 0, 0, 0.5, 0.5, 1, 1, 2, 1, 0.5, 0.5, 0.5], meanT: 19.4, sumN: 9 },
  { id: 'irkutsk', name: 'Irkutsk', country: 'Russland', source: 'Irkutsk, WMO 30710', period: '1991–2020', height: 469, lat: 52.3, lon: 104.3, t: [-17.6, -14.1, -5.5, 3.6, 10.4, 16.4, 19, 16.4, 9.5, 2, -8, -15.3], n: [14.3, 9.3, 11.8, 21.4, 36.1, 69.4, 106.4, 96.1, 52.6, 21, 20, 18.8], meanT: 1.4, sumN: 477, earlierT: 0 },
  { id: 'jakutsk', name: 'Jakutsk', country: 'Russland', source: 'Jakutsk, WMO 24959', period: '1991–2020', height: 101, lat: 62, lon: 129.7, t: [-36.9, -32.9, -19.1, -3.7, 8, 17, 19.9, 15.6, 6.4, -6.9, -25.9, -37], n: [9.7, 8.5, 6.3, 7.9, 20.1, 29.5, 40.1, 37.1, 29.6, 18.6, 16.9, 8.5], meanT: -8, sumN: 233, earlierT: -10 },
  { id: 'dikson', name: 'Dikson', country: 'Russland', source: 'Ostrov Dikson, WMO 20674', period: '1991–2020', height: 46, lat: 73.5, lon: 80.4, t: [-24, -23.8, -20.7, -15.1, -6.8, 1.1, 5.8, 5.9, 2.5, -6.5, -16.5, -21.8], n: [36.7, 31, 28, 22, 24.1, 27.2, 32.2, 39.9, 42.9, 38, 29, 35.9], meanT: -10, sumN: 387, earlierT: -12 },
  { id: 'utqiagvik', name: 'Utqiaġvik (Barrow)', country: 'USA', source: 'Barrow/ ASK, WMO 70026', period: '1991–2020', height: 12, lat: 71.3, lon: -156.8, t: [-24.2, -24.4, -23.6, -15.5, -5.2, 2.2, 5.4, 4.3, 0.9, -6, -14.6, -21.3], n: [3.7, 5.4, 4.5, 4.5, 7.2, 10.9, 24.8, 27.6, 19.7, 13.8, 9.3, 5.7], meanT: -10.2, sumN: 137, earlierT: -12.5 },
  { id: 'malaga', name: 'Málaga', country: 'Spanien', source: 'Malaga Airp., WMO 08482', period: '1991–2020', height: 7, lat: 36.7, lon: -4.5, t: [12.7, 13.4, 15.1, 16.9, 19.9, 23.5, 26, 26.6, 23.8, 19.9, 15.9, 13.6], n: [62.3, 58.9, 66.1, 41.4, 23.1, 4.4, 0.1, 2.7, 25.2, 60.8, 79.3, 87.9], meanT: 18.9, sumN: 512, earlierT: 18 },
  // </stationen>
];

/** Stelle (ab 1) zu einer Kennung; undefined, wenn es sie nicht gibt. */
export const climateStationNumber = (id: string): number | undefined => CLIMATE_STATIONS.findIndex((s) => s.id === id) + 1 || undefined;

export function climateStation(nr: number): ClimateStation {
  const s = CLIMATE_STATIONS[nr - 1];
  if (!s) throw new MathError(`Klimastation ${nr} gibt es nicht (1 bis ${CLIMATE_STATIONS.length})`);
  return s;
}

const tenth = (x: number): Rational => rat(Math.round(x * 10), 10);
const nr = (x: Rational | undefined): number => x!.n / x!.d;
const stationOf = (args: Rational[]): ClimateStation => climateStation(nr(args[0]));
const month = (values: readonly number[], m: Rational | undefined): Rational => {
  const v = values[nr(m) - 1];
  if (v === undefined) throw new MathError(`Monat muss eine ganze Zahl von 1 bis 12 sein, nicht ${nr(m)}`);
  return tenth(v);
};

/** Funktionen für den Ausdrucksleser (`math/expr.ts`); `s` ist die Zahl der Station. */
export const CLIMATE_FUNCTIONS: Readonly<Record<string, { min: number; max: number; run: (args: Rational[]) => Rational }>> = {
  klimatemp: { min: 2, max: 2, run: (a) => month(stationOf(a).t, a[1]) },
  klimaregen: { min: 2, max: 2, run: (a) => month(stationOf(a).n, a[1]) },
  klimamittel: { min: 1, max: 1, run: (a) => tenth(stationOf(a).meanT) },
  klimasumme: { min: 1, max: 1, run: (a) => rat(stationOf(a).sumN) },
  klimawarm: { min: 1, max: 1, run: (a) => tenth(Math.max(...stationOf(a).t)) },
  klimakalt: { min: 1, max: 1, run: (a) => tenth(Math.min(...stationOf(a).t)) },
  klimanass: { min: 1, max: 1, run: (a) => tenth(Math.max(...stationOf(a).n)) },
  klimatrocken: { min: 1, max: 1, run: (a) => tenth(Math.min(...stationOf(a).n)) },
  klimaarid: { min: 1, max: 1, run: (a) => rat(stationOf(a).t.filter((t, i) => stationOf(a).n[i]! < 2 * t).length) },
  klimafrueher: {
    min: 1,
    max: 1,
    run: (a) => {
      const s = stationOf(a);
      if (s.earlierT === undefined) throw new MathError(`${s.name}: kein Jahresmittel 1961–1990`);
      return tenth(s.earlierT);
    },
  },
};
