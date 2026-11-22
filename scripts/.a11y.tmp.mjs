import { chromium } from 'playwright';
const base = 'http://127.0.0.1:4180/';
const b = await chromium.launch();
function lum(c){const m=c.match(/[\d.]+/g).map(Number);const f=v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4};return 0.2126*f(m[0])+0.7152*f(m[1])+0.0722*f(m[2]);}
const ratio=(a,c)=>{const x=lum(a),y=lum(c);return ((Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)).toFixed(1);};
// Kontraste
for (const look of ['plain','tavern']) for (const scheme of ['light','dark']) {
  const ctx = await b.newContext({ viewport:{width:1280,height:800}, colorScheme: scheme });
  const p = await ctx.newPage();
  await p.addInitScript((look)=>{localStorage.setItem('brett-und-blatt:oberflaeche-hinweis','gesehen');localStorage.setItem('brett-und-blatt:aussehen',look);}, look);
  await p.goto(base+'?modus=konsole#/neu/maexle?autostart=1'); await p.waitForTimeout(2500);
  const res = await p.evaluate(()=>{
    const host=document.querySelector('main.bub-table');for(const c of ['bub-game-button','bub-game-button bub-game-danger']){const x=document.createElement('button');x.className=c;x.textContent='Muster';host.appendChild(x);}
    const bgOf=(el)=>{while(el){const c=getComputedStyle(el).backgroundColor;if(c&&!/rgba\(.*, 0\)$/.test(c)&&c!=='transparent')return c;el=el.parentElement;}return 'rgb(255,255,255)';};
    const out={};
    for (const [k,sel] of [['normal','.bub-game-button:not(.bub-game-primary):not(.bub-game-danger)'],['primary','.bub-game-button.bub-game-primary'],['danger','.bub-game-button.bub-game-danger']]) {
      const el=document.querySelector(sel); if(!el){out[k]=null;continue;}
      out[k]={fg:getComputedStyle(el).color,bg:bgOf(el),border:getComputedStyle(el).borderColor,outer:bgOf(el.parentElement)};
    }
    return out;
  });
  const line=Object.entries(res).map(([k,v])=>v?`${k} ${ratio(v.fg,v.bg)} (Rand ${ratio(v.border,v.outer)})`:`${k} –`).join(' · ');
  console.log(`${look} ${scheme}: ${line}`);
  await ctx.close();
}
await b.close();
