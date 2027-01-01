// Nach `corepack pnpm build`: Hat jedes Spiel mitten in der Partie einen sichtbaren Ausgang, der in die Stadt zurückführt?
// `node scripts/rueckweg-probe.mjs [ids …]`, Vorschau-Server auf RUECKWEG_URL (Standard http://localhost:4199/).
import { readdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const B = process.env.RUECKWEG_URL ?? 'http://localhost:4199/';
const ids = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync('packages/games').filter((id) => {
      try {
        return !/\bdraft:\s*true|\bunlisted:\s*true/.test(readFileSync(`packages/games/${id}/src/meta.ts`, 'utf8'));
      } catch {
        return false;
      }
    });
const ZURUECK = 'Zurück in die Stadt';
const browser = await chromium.launch({ executablePath: process.env.RAUCHTEST_CHROMIUM, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const fehler = [];

/** Trifft ein Klick in die Mitte wirklich den Knopf (nicht verdeckt)? */
const frei = (loc) =>
  loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return r.width > 0 && r.height > 0 && !!t && (el === t || el.contains(t));
  });

async function ausgang(page) {
  for (const sel of ['.bub-3d-leave', '.s3d-leave', `header button[aria-label="${ZURUECK}"]`]) {
    const loc = page.locator(sel).first();
    if ((await loc.count()) && (await loc.isVisible()) && (await frei(loc))) return { loc, art: sel.startsWith('.') ? '3d' : 'kopf' };
  }
  const menu = page.locator('button[data-bub-menu]:visible').first();
  if ((await menu.count()) && (await frei(menu))) {
    await menu.click({ timeout: 5000 });
    const loc = page.getByRole('button', { name: ZURUECK }).locator('visible=true').first();
    await loc.waitFor({ timeout: 5000 }).catch(() => {});
    if (await loc.count()) return { loc, art: 'menü' };
    return { art: 'Menü ohne Rückweg' };
  }
  return { art: 'kein sichtbarer Ausgang' };
}

for (const id of ids) {
  for (const [format, viewport] of [['quer', { width: 815, height: 312 }], ['hoch', { width: 390, height: 844 }]]) {
    for (const ort of ['3d', '2d']) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      const name = `${id} ${format} ${ort}`;
      try {
        await page.addInitScript((flach) => {
          if (sessionStorage.getItem('probe')) return;
          sessionStorage.setItem('probe', '1');
          sessionStorage.setItem('brett-und-blatt:welt-rueckweg', '#/welt/mutschelbach');
          if (flach) localStorage.setItem('brett-und-blatt:ort-3d', '0');
        }, ort === '2d');
        await page.goto(`${B}#/neu/${id}?autostart=1`);
        await page.waitForFunction(() => location.hash.startsWith('#/partie'), null, { timeout: 30000 });
        await page.waitForTimeout(ort === '3d' ? 5000 : 2000);
        const a = await ausgang(page);
        if (a.loc) {
          await a.loc.click({ timeout: 5000 });
          await page.waitForFunction(() => location.hash.startsWith('#/welt/mutschelbach'), null, { timeout: 5000 });
          console.log('ok', name, a.art);
        } else fehler.push(`${name}: ${a.art}`), console.log('FEHLT', name, a.art);
      } catch (e) {
        fehler.push(`${name}: ${e.message.split('\n')[0]}`);
        console.log('FEHLER', name, e.message.split('\n')[0]);
        await page.screenshot({ path: `/tmp/rueckweg-${id}-${format}-${ort}.png` }).catch(() => {});
      }
      await context.close();
    }
  }
}
await browser.close();
console.log(`${ids.length} Spiele, ${fehler.length} Lücken`);
for (const f of fehler) console.log(f);
process.exit(fehler.length ? 1 : 0);
