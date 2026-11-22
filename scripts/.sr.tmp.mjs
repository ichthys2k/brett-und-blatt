import { chromium } from 'playwright';
const b = await chromium.launch();
for (const id of ['chess','skat','maexle','target-number']) {
  const p = await b.newPage({ viewport:{width:1280,height:800} });
  await p.addInitScript(()=>localStorage.setItem('brett-und-blatt:oberflaeche-hinweis','gesehen'));
  await p.goto(`http://127.0.0.1:4180/?modus=konsole#/neu/${id}?autostart=1`); await p.waitForTimeout(2500);
  const r = await p.evaluate(()=>({h1:[...document.querySelectorAll('h1,[role=heading][aria-level="1"]')].filter(e=>e.getClientRects().length||e.closest('.kns-place-heading')).map(e=>e.textContent.trim().slice(0,30)), live:[...document.querySelectorAll('[aria-live],[role=status],[role=alert]')].length, main:document.querySelectorAll('main').length, current:document.querySelectorAll('[aria-current]').length}));
  // Fenster „So geht's“ öffnen und prüfen
  const help = p.getByRole('button', { name: /So geht|Anleitung|\?/ }).first();
  let dialog = '-';
  if (await help.count()) { await help.click(); await p.waitForTimeout(500); dialog = await p.evaluate(()=>{const d=document.querySelector('[role=dialog]');return d?`modal=${d.getAttribute('aria-modal')} name=${!!(d.getAttribute('aria-labelledby')||d.getAttribute('aria-label'))} fokus-drin=${d.contains(document.activeElement)}`:'kein Fenster';}); await p.keyboard.press('Escape'); await p.waitForTimeout(300); dialog += ` esc-zu=${await p.evaluate(()=>!document.querySelector('[role=dialog]'))}`; }
  console.log(id, JSON.stringify(r), dialog);
  await p.close();
}
await b.close();
