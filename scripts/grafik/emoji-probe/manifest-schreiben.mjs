// Erzeugt scripts/grafik/manifeste/emoji-probe.json (Weg B, #1494) aus icons.mjs.
import { writeFileSync } from 'node:fs';
const motive = {
  pokal: 'a golden trophy cup with two handles on a short stem and base',
  sanduhr: 'a wooden hourglass with golden sand running through the neck',
  schluessel: 'a large old brass key with a round ornate bow and a toothed bit',
  papierkorb: 'a small woven wicker wastepaper basket with a few crumpled papers',
  schloss: 'a closed brass padlock with a steel shackle',
  glocke: 'a golden hand bell with a small clapper',
  urkunde: 'a rolled parchment certificate tied with a red ribbon and a wax seal',
  buch: 'an open old book with cream pages and a dark leather cover',
  haken: 'a bold green check mark painted on a round cream wooden token',
  warnung: 'a triangular amber warning sign with a bold exclamation mark painted as a dot and a bar',
  plus: 'a bold golden plus sign on a round cream wooden token',
  lautsprecher: 'a small brass horn speaker with three curved sound waves',
  wuerfel: 'a six-sided wooden die with white pips showing five',
  schild: 'a heraldic kite-shaped shield in deep blue with a gold rim',
  stern: 'a five-pointed golden star with a soft glow',
  flamme: 'a single warm orange candle flame with a yellow core',
  besen: 'a witch-style broom with a wooden handle and bound straw bristles',
  stecknadel: 'a large round-headed red pushpin stuck at an angle',
  kette: 'two interlocked iron chain links',
  zahnrad: 'a brass cogwheel gear with eight teeth and a round hole in the middle',
};
const manifest = {
  beschreibung: '#1494: Probe Weg B (ComfyUI, FLUX.2 klein Base 4B + Stil-LoRA bub-stil) für kleine Symbole der Klasse W (24–64 px): 20 Motive mit je drei Varianten, Vergleich mit den SVGs aus scripts/grafik/emoji-probe/icons.mjs.',
  stil: 'bubstil. Painterly storybook oil illustration of a single object as a round medieval fairground medallion icon: the object centred on a deep warm brown wooden background with a thin gold ring, warm candlelight from the upper left, rich colours, bold simple shape that stays readable when shrunk to 24 pixels, the object fills about 70 percent of the image with margin around it. No text, no letters, no numbers, no figures, no faces.',
  ohne: 'text, letters, numbers, people, animals, faces, hands, modern objects, logos, watermark, photo, background gradient, alcohol, beer, wine, spirits, beer mugs, tankards, wine glasses, liquor bottles, beer barrels, drunkenness, tobacco, smoking pipes, smoking, cigarettes, drugs',
  format: '1:1',
  ziel: 'docs/grafik/emoji-probe/gemalt',
  groesse: [128, 128],
  qualitaet: 80,
  freistellen: false,
  motive: Object.entries(motive).map(([id, prompt]) => ({ id, titel: id, prompt: `The object: ${prompt}.` })),
};
writeFileSync(new URL('../manifeste/emoji-probe.json', import.meta.url), JSON.stringify(manifest, null, 2) + '\n');
