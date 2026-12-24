// Erzeugt die Sticker-Fassung der Strich-Symbole (Variante „Aufkleber flach“) aus `packages/ui/src/icons/sprite.ts`:
// je Symbol eine Farbe und die Formen getrennt nach Flächen, Linien und gefüllten Punkten. Ob eine Linienform
// geschlossen ist und eine Fläche bekommt, misst ein echter Browser (getBBox).
// Aufruf: RAUCHTEST_CHROMIUM=/usr/bin/chromium node scripts/icons/sticker-symbole.mjs
import fs from 'node:fs';
import { chromium } from 'playwright';

const root = new URL('../../packages/ui/src/icons/', import.meta.url);
const source = fs.readFileSync(new URL('sprite.ts', root), 'utf8');
const icons = [...source.matchAll(/^\s*['"]?([a-z0-9-]+)['"]?:\s*(['`])([\s\S]*?)\2,?$/gm)].map((m) => [m[1], m[3]]);

const INK='#2b2233',R='#d6453d',B='#5b93e0',G='#3f9a55',Y='#f0b429',C='#fbf0d6',N='#c98d54',L='#7a4fb5',O='#e8862e',S='#9fb4c7';
const groups=[[Y,'pokal schluessel schloss glocke stern flamme* blitz funkeln medaille leuchtstern geld muenze krone dokt stecknadel* horn geldsack gluehbirne schloss-offen'],
[R,'herz warnung verboten kreuz feier flamme megafon zielflagge knall schleife stecknadel aufnahme stopp'],
[B,'haken-einfach lautsprecher sprechblase fernseher mikrofon globus info drucker diskette balken kurve schild lupe wuerfel* mischen wiederholen neuladen pfeil abspielen weiter zurueck pause spulen'],
[G,'haken kasten-haken keimling blatt plus landkarte'],
[N,'buch buecher besen paket burg rucksack kalender winkel ablage'],
[L,'puzzle masken zelt palette musiknote gamepad roboter schwerter'],
[C,'notiz urkunde klemmbrett ausweis kreis kasten karte hand daumen applaus winken lachen ei augen wuerfel schachfigur'],
[S,'papierkorb zahnrad werkzeug schere stift kette sanduhr stoppuhr wecker scheibe']];
function color(n){ if(n.startsWith('punkt-')||n.startsWith('quadrat-')||n.startsWith('raute-')||n.startsWith('herz-')){}
 const o={victory:C,faust:C,'daumen-runter':C,'hand-hoch':C,'hand-rechts':C,regenwolke:S,gehirn:'#e88a9a',minus:B,menue:S,'herz-leer':'#fffdf8',golfloch:R,billardkugel:'#57506a',kreislauf:G,notruf:R,sirene:R,'fahne-weiss':'#fffdf8'};if(o[n])return o[n];
 const m={rot:R,gruen:G,blau:B,lila:L,orange:O,gelb:Y,braun:N,weiss:'#fffdf8',schwarz:INK};const suf=n.split('-').pop();if(m[suf])return m[suf];
 for(const [c,l] of groups)if(l.split(' ').some(k=>!k.endsWith('*')&&(n===k)))return c;
 for(const [c,l] of groups)if(l.split(' ').some(k=>!k.endsWith('*')&&n.startsWith(k.split('-')[0])))return c;
 const pal=[R,B,G,Y,L,O];let h=0;for(const ch of n)h=h*31+ch.charCodeAt(0)>>>0;return pal[h%pal.length];}
const browser = await chromium.launch({ executablePath: process.env.RAUCHTEST_CHROMIUM || undefined });
const page = await browser.newPage();
await page.setContent('<div id="h"></div>');
const rows = [];
for (const [name, body] of icons) {
  const parts = await page.evaluate((inner) => {
    const host = document.getElementById('h');
    host.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${inner}</svg>`;
    const fills = [], lines = [], dots = [];
    for (const element of host.querySelectorAll('path,circle,rect,line,polyline,polygon,ellipse')) {
      const fill = element.getAttribute('fill');
      const clean = () => {
        const copy = element.cloneNode();
        for (const attribute of ['fill', 'stroke', 'opacity', 'stroke-width', 'fill-opacity']) copy.removeAttribute(attribute);
        return copy.outerHTML.replace(/><\/[a-z]+>$/, '/>');
      };
      if (element.getAttribute('stroke') === 'none') { fills.push(clean()); continue; }
      const solid = fill && fill !== 'none';
      if (solid) dots.push(clean());
      const d = element.getAttribute('d') || '';
      const box = element.getBBox();
      if (!solid && ['circle', 'rect', 'polygon', 'ellipse'].includes(element.tagName) && box.width > 5) fills.push(clean());
      else if (!solid && /[zZ]\s*$/.test(d) && box.width > 5 && box.height > 5) fills.push(`<path d="${d.split(/(?<=[zZ])/)[0]}"/>`);
      lines.push(clean());
    }
    return [fills.join(''), lines.join(''), dots.join('')];
  }, body);
  rows.push(`  ${JSON.stringify(name)}: ${JSON.stringify([color(name), ...parts])},`);
}
await browser.close();
fs.writeFileSync(
  new URL('stickerSprite.ts', root),
  `// Erzeugt von scripts/icons/sticker-symbole.mjs aus sprite.ts – nicht von Hand ändern.\n/** Je Symbol: Farbe, Flächen, Linien, gefüllte Punkte. */\nexport const STICKER_SPRITE: Record<string, readonly [string, string, string, string]> = {\n${rows.join('\n')}\n};\n`,
);
console.log(`${rows.length} Symbole geschrieben.`);
