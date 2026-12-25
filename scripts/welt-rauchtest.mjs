// Playwright-Rauchtest für Echtzeit-Welten (#1611, W3 #1615, W6 #1618):
// startet `vite preview` für `apps/web/dist`, öffnet `#/spielwiese` oder `#/welt/<id>` im
// Desktop- und Handy-Touch-Viewport (Software-WebGL SwiftShader) und prüft WebGL, Laufen,
// Springen, alle Kameramodi, Kurse, Leistungsbudget (`PERF_BUDGET`) sowie `window.__worldContext`.
//
//   corepack pnpm --filter @brett-und-blatt/web build
//   node scripts/welt-rauchtest.mjs [spielwiese | gipfelhuepfer | brezelbach-3d | kloetzchenland | sammelfieber | dorf]
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

/** Seit G1 (#1966) stehen Kamera, Raum, Kurse und Weltknöpfe im Weltmenü: öffnen, Eintrag wählen, offenes Menü schließen. */
async function menuClick(page, selector) {
  // Ego-Kamera (Dorf, Klötzchenland): Der Klick auf die Bühne sperrt den Mauszeiger. Solange er gesperrt ist, geht kein
  // Mausklick auf das Menü; ein Spieler löst die Sperre mit Esc. Der Test gibt sie hier frei, bevor er klickt.
  await page.evaluate(() => document.exitPointerLock?.()).catch(() => {});
  await page.waitForFunction(() => !document.pointerLockElement, null, { timeout: 2_000 }).catch(() => {});
  const target = page.locator(selector).first();
  if (!(await target.isVisible().catch(() => false))) {
    await page.locator('[data-hud-world-menu-open]').first().click();
    await target.waitFor({ state: 'visible', timeout: 10_000 });
  }
  await target.click();
  await page.waitForTimeout(150);
  const dialog = page.locator('[role="dialog"][aria-modal="true"]');
  if (await dialog.first().isVisible().catch(() => false)) {
    await page.keyboard.press('Escape');
    await dialog.first().waitFor({ state: 'hidden', timeout: 5_000 }).catch(() => {});
  }
}

const root = new URL('..', import.meta.url);
const target = process.argv[2] ?? 'spielwiese';
const isPlayground = target === 'spielwiese';
const routeHash = (isPlayground ? '#/spielwiese' : `#/welt/${encodeURIComponent(target)}`) + (process.env.WELT_QUERY ?? '');
const stageSelector = isPlayground ? '.spw-stage' : `[data-world-stage="${target}"]`;
const expectedWorldId = target;
const camerasToCheck = isPlayground
  ? ['first', 'side25d', 'topdown', 'vrDiorama', 'third']
  : target === 'brezelbach-3d'
    ? ['third', 'vrDiorama', 'topdown']
    : target === 'kloetzchenland' || target === 'dorf'
      ? ['third', 'vrDiorama', 'first']
      : target === 'sammelfieber'
        ? ['third', 'vrDiorama', 'topdown']
        : ['third', 'vrDiorama', 'side25d'];
const coursesToCheck = target === 'gipfelhuepfer'
  ? ['wiesenpfad', 'brueckenschlucht', 'wolkenstiege', 'brezelgipfel', 'meisterpfad', 'kenneypfad', 'dorfplatz', 'muehlental', 'kullerturm', 'gipfelsturm']
  : [];

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Konnte keinen freien Port bestimmen.')));
        return;
      }
      srv.close(() => resolve(addr.port));
    });
    srv.on('error', reject);
  });
}

function resolveChromium() {
  if (process.env.RAUCHTEST_CHROMIUM) return process.env.RAUCHTEST_CHROMIUM;
  for (const candidate of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) {
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

// WELT_PORT: fester Port, etwa 4173, den der lokale Spieleserver als Herkunft erlaubt (Bau mit VITE_GAME_SERVER).
const port = Number(process.env.WELT_PORT) || (await getFreePort());
const base = `http://127.0.0.1:${port}/`;
const vite = new URL('apps/web/node_modules/vite/bin/vite.js', root).pathname;
const distDir = new URL('apps/web/dist/index.html', root);
if (!existsSync(distDir)) {
  throw new Error('apps/web/dist fehlt – vorher `corepack pnpm --filter @brett-und-blatt/web build` ausführen.');
}

const server = spawn(process.execPath, [vite, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: new URL('apps/web/', root),
  stdio: ['ignore', 'pipe', 'inherit'],
});
const stopServer = () => server.kill();
process.on('exit', stopServer);

async function waitForServer() {
  for (let i = 0; i < 100; i += 1) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {
      // Vorschau-Server startet noch
    }
    await sleep(200);
  }
  throw new Error('Vorschau-Server startet nicht rechtzeitig.');
}

function attachListeners(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (/Failed to load resource|klaenge|\.mp3|WebSocket connection|rooms\/open|favicon/i.test(text)) return;
    errors.push(`console.error: ${text}`);
  });
  return errors;
}

async function openWorldPage(context) {
  const page = await context.newPage();
  const errors = attachListeners(page);
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  await page.goto(`${base}${routeHash}`);
  await page.locator(`${stageSelector} canvas:not(.hud-minimap-canvas)`).waitFor({ timeout: 25_000 });
  await page.waitForFunction(
    (expectedId) =>
      window.__worldContext?.worldId === expectedId &&
      Boolean(window.__worldContext?.player) &&
      (window.__worldContext?.tick ?? 0) > 5,
    expectedWorldId,
    { timeout: 25_000 },
  );
  return { page, errors };
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

/** Welten mit HUD (`WorldInfo.hud`, H2 #1805): Touch-Steuerung aus der HUD-Aufstellung, Reaktionen im Radialmenü. */
const hudWorld = target === 'kloetzchenland' || target === 'dorf' || target === 'gipfelhuepfer' || target === 'sammelfieber';
const JUMP_SELECTOR = '.w3d-touch-btn-jump, .hud-thumb[data-hud-thumb="jump"]';
const TOUCH_BUTTON_SELECTOR = '.w3d-touch-btn, .hud-thumb';

/**
 * Nichts vom HUD liegt über Sticks und Daumenknöpfen, kein Ziel unter 44 px, jeder Knopf hat einen Namen, und der
 * Reaktionsknopf der Web-App fehlt (er lag früher über Band und Sternen, H1-Befund).
 */
async function checkHudTouch(page, label) {
  const report = await page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      // Plätze der Leiste außerhalb ihres sichtbaren Ausschnitts (gewischt) sind abgeschnitten.
      const track = el.closest('.hud-hotbar-track');
      if (!track || track === el) return { x: r.left, y: r.top, w: r.width, h: r.height };
      const t = track.getBoundingClientRect();
      const x = Math.max(r.left, t.left);
      const y = Math.max(r.top, t.top);
      return { x, y, w: Math.max(0, Math.min(r.right, t.right) - x), h: Math.max(0, Math.min(r.bottom, t.bottom) - y) };
    };
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
    };
    const touch = [...document.querySelectorAll('.w3d-touch-stick, .hud-thumb')].filter(visible).map((el) => ({ name: el.getAttribute('aria-label') || el.className, ...box(el) }));
    const hud = [...document.querySelectorAll('.hud-zone button, .hud-zone .hud-feed-line, .hud-zone .hud-goal, .hud-zone .hud-status, .hud-zone .hud-hotbar-track')]
      .filter(visible)
      .map((el) => ({ name: el.getAttribute('aria-label') || el.className, ...box(el) }));
    const hit = (a, b) => a.w > 0 && a.h > 0 && b.w > 0 && b.h > 0 && a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
    const overlaps = [];
    for (const t of touch) for (const h of hud) if (hit(t, h)) overlaps.push(`${t.name} ↔ ${h.name}`);
    const small = [...document.querySelectorAll('.hud-zone button, .hud-thumb')].filter(visible).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width < 43.5 || r.height < 43.5;
    }).map((el) => el.getAttribute('aria-label') || el.className);
    const nameless = [...document.querySelectorAll('.hud-zone button, .hud-thumb')].filter((el) => !(el.getAttribute('aria-label') || el.textContent || '').trim()).length;
    return { touch: touch.length, overlaps, small, nameless, reactions: document.querySelectorAll('.bub-world-reactions').length };
  });
  assert(report.touch >= 2, `${label}: Touch-Steuerung fehlt (${report.touch})`);
  assert(report.overlaps.length === 0, `${label}: HUD überdeckt die Touch-Steuerung: ${report.overlaps.join(' | ')}`);
  assert(report.small.length === 0, `${label}: Ziele unter 44 px: ${report.small.join(', ')}`);
  assert(report.nameless === 0, `${label}: ${report.nameless} Knöpfe ohne Namen`);
  assert(report.reactions === 0, `${label}: Reaktionsknopf der Web-App liegt in einer HUD-Welt`);
  return report;
}


/** Helfer mit Lage, Last und Auftrag (`window.__sammelHelpers`, viermal je Sekunde aus der Bühne). */
async function helperPositions(page) {
  await page.waitForFunction(() => (window.__sammelHelpers ?? []).length > 0, null, { timeout: 5_000 }).catch(() => {});
  return page.evaluate(() => window.__sammelHelpers ?? []);
}

async function until(page, fn, arg, timeout, message) {
  await page.waitForFunction(fn, arg, { timeout }).catch(() => {
    throw new Error(message);
  });
}

/**
 * Strategie-Probe in Sammelfieber (H5 #1808): C wechselt ins Befehlen, T wählt alle Helfer, E schickt sie zum Korb (sie laufen
 * zur Mitte), danach Rahmen mit der Maus über die Bühne, Rechtsklick auf den Boden setzt einen Sammelpunkt mit Zielschild,
 * Umschalt+1 merkt Gruppe 1, C führt zurück ins Laufen.
 */
async function checkSammelStrategy(page) {
  const helpers = await helperPositions(page);
  assert(helpers.length >= 1, `Strategie: kein Helfer im Kontext (${JSON.stringify(helpers)})`);
  await page.keyboard.press('KeyC');
  await until(page, () => document.querySelector('[data-hud-select-layer]') !== null && document.querySelector('[data-hud-deck]') !== null, null, 5_000, 'Strategie: C öffnet das Befehlen nicht (Auswahl-Ebene oder Fußleiste fehlt)');
  await until(page, () => window.__worldContext?.camera === 'topdown', null, 5_000, 'Strategie: Befehlen schaltet nicht in die Draufsicht');
  await page.keyboard.press('KeyA');
  await until(page, (n) => Number(document.querySelector('[data-hud-selection]')?.getAttribute('data-hud-selection')) === n, helpers.length, 3_000, 'Strategie: A wählt nicht alle Helfer');
  await page.keyboard.press('KeyW');
  // Zum Korb: der erste Helfer erreicht die Mitte (Korb-Halbmesser 3,2 m) und hält dort kurz.
  await until(
    page,
    () => (window.__sammelHelpers ?? []).some((h) => Math.hypot(h.x, h.z) < 4.5),
    null,
    15_000,
    'Strategie: „Zum Korb“ (W) führt keinen Helfer zur Mitte',
  );
  await page.keyboard.press('KeyA');
  await until(page, () => document.querySelector('[data-hud-selection]')?.getAttribute('data-hud-selection') === '0', null, 3_000, 'Strategie: A hebt die Auswahl nicht auf');
  // Rahmen über die ganze Bühne (Maus): der Helfer an der Mitte ist in der Draufsicht zu sehen.
  const layer = await page.locator('[data-hud-select-layer]').boundingBox();
  assert(layer, 'Strategie: Auswahl-Ebene ohne Größe');
  await page.mouse.move(layer.x + 8, layer.y + 8);
  await page.mouse.down();
  await page.mouse.move(layer.x + layer.width - 8, layer.y + layer.height - 8, { steps: 8 });
  await page.mouse.up();
  await until(page, () => Number(document.querySelector('[data-hud-selection]')?.getAttribute('data-hud-selection')) >= 1, null, 3_000, 'Strategie: Rahmen mit der Maus wählt keinen Helfer');
  const boxed = Number(await page.locator('[data-hud-selection]').getAttribute('data-hud-selection'));
  // Rechtsklick auf den Boden: Sammelpunkt mit Zielschild.
  await page.mouse.click(layer.x + layer.width * 0.3, layer.y + layer.height * 0.5, { button: 'right' });
  await until(page, () => document.querySelector('[data-hud-target-tag]') !== null, null, 3_000, 'Strategie: Rechtsklick zeigt kein Zielschild');
  // Gruppe merken (Umschalt+1) und den Knopf der Gruppe prüfen.
  await page.keyboard.press('Shift+Digit1');
  await until(page, () => Number(document.querySelector('[data-hud-group="1"]')?.getAttribute('data-count')) >= 1, null, 3_000, 'Strategie: Umschalt+1 merkt keine Gruppe');
  await page.keyboard.press('KeyC');
  await until(page, () => document.querySelector('[data-hud-select-layer]') === null && document.querySelector('[data-hud-deck]') === null, null, 3_000, 'Strategie: C führt nicht zurück ins Laufen');
  return { helpers: helpers.length, boxed };
}

await waitForServer();

const executablePath = resolveChromium();
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});

const summary = {
  target,
  routeHash,
  desktop: null,
  courses: [],
  mobile: null,
};

try {
  // 1. Desktop-Prüfung (1280 × 720)
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const { page, errors } = await openWorldPage(context);

    const overflow = await page.evaluate(() => Math.round(document.documentElement.scrollWidth - window.innerWidth));
    assert(overflow <= 1, `Desktop-Überbreite: ${overflow} px`);

    const startCtx = await page.evaluate(() => window.__worldContext);
    assert(startCtx && startCtx.player, 'Desktop: __worldContext.player fehlt');
    assert(startCtx.worldId === expectedWorldId, `Desktop: unerwartete worldId=${startCtx.worldId}`);

    if (target === 'kloetzchenland') {
      // Schnellleiste aus hud.ts (#1804): Platz 3 ist Fachwerk. Das Dorf hat seit G2 (#1967) keine Leiste.
      await page.locator('[data-hud-slot="3"]').click();
    } else if (target === 'sammelfieber') {
      // In der Mitte der Bühne steht vor der Runde die Startkarte (Spielart und Insel).
      await page.locator('[data-action="start-card"]').click();
    } else {
      await page.locator(stageSelector).click();
    }
    // Sammelfieber: nach links (−x) laufen. Rechts vom Startplatz stehen je nach Zufallsfeld Drehbalken oder Schiebetor;
    // ein Stoß lässt die Figur 600 ms stolpern, und in dieser Zeit zählt kein Sprung (#1808, in etwa jedem vierten Feld).
    const walkKey = isPlayground || target === 'kloetzchenland' || target === 'dorf' ? 'KeyW' : target === 'sammelfieber' ? 'KeyA' : 'KeyD';
    await page.keyboard.down(walkKey);
    const walkClips = new Set();
    for (let i = 0; i < 9; i += 1) {
      await page.waitForTimeout(100);
      const c = await page.evaluate(() => window.__worldContext?.player?.clip);
      if (c) walkClips.add(c);
    }
    await page.keyboard.up(walkKey);
    await page.waitForTimeout(120);

    const afterWalk = await page.evaluate(() => window.__worldContext);
    const walkDist = Math.hypot(
      afterWalk.player.pos[0] - startCtx.player.pos[0],
      afterWalk.player.pos[2] - startCtx.player.pos[2],
    );
    assert(walkDist > 0.25, `Desktop: Figur hat sich mit ${walkKey} kaum bewegt (dist=${walkDist.toFixed(3)})`);
    assert(
      walkClips.has('gehen') || walkClips.has('laufen') || walkClips.has('springen') || walkClips.has('fallen'),
      `Desktop: kein Bewegungs-Clip beim Laufen (${[...walkClips].join(', ')})`,
    );

    // Sprung testen
    const baseY = afterWalk.player.pos[1];
    let maxY = baseY;
    let sawAir = false;
    const jumpClips = new Set();
    await page.keyboard.down('Space');
    for (let i = 0; i < 8; i += 1) {
      await page.waitForTimeout(75);
      if (i === 3) await page.keyboard.up('Space');
      const snap = await page.evaluate(() => window.__worldContext?.player);
      if (snap) {
        maxY = Math.max(maxY, snap.pos[1]);
        if (!snap.grounded) sawAir = true;
        if (snap.clip) jumpClips.add(snap.clip);
      }
    }
    assert(
      maxY > baseY + 0.12 || sawAir || jumpClips.has('springen') || jumpClips.has('fallen'),
      `Desktop: Sprung mit Space nicht erkannt (maxY=${maxY.toFixed(3)}, baseY=${baseY.toFixed(3)}, clips=${[...jumpClips].join(',')})`,
    );

    if (target === 'brezelbach-3d') {
      const beforeBuildScore = await page.evaluate(() => window.__worldContext?.player?.score ?? 0);
      // Befehlskarte (H4 #1807): bis zur Seite mit dem Fass blättern, dann wählen.
      for (let i = 0; i < 6 && (await page.locator('[data-build-type="fass"]').count()) === 0; i += 1) {
        await page.locator('[data-hud-card-step="1"]').click();
      }
      await page.locator('[data-build-type="fass"] button').click();
      // Bauen vor der Figur (E). Nach Laufen und Springen kann das Feld davor belegt sein oder im Wasser liegen; dann in
      // eine andere Richtung gehen (die Figur dreht sich mit) und erneut versuchen. Die Meldung des Ereignisbands hilft bei
      // der Fehlersuche; sie wird nach jedem Versuch gleich gelesen, bevor die Zeile verblasst.
      let built = false;
      const buildNotes = [];
      for (const step of [null, 'KeyD', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyW', 'KeyA']) {
        if (step) {
          await page.keyboard.down(step);
          await page.waitForTimeout(450);
          await page.keyboard.up(step);
          await page.waitForTimeout(350);
        }
        await page.keyboard.press('KeyE');
        built = await page
          .waitForFunction((expected) => (window.__worldContext?.player?.score ?? 0) > expected, beforeBuildScore, { timeout: 2_500 })
          .then(() => true)
          .catch(() => false);
        if (built) break;
        buildNotes.push((await page.locator('.hud-feed').innerText().catch(() => '')).replace(/\s+/g, ' ').trim());
      }
      if (!built) {
        throw new Error(`Desktop: Bauen vor der Figur (E) hat nichts gebaut (Ereignisband je Versuch: ${buildNotes.join(' | ')})`);
      }
      const afterBuildScore = await page.evaluate(() => window.__worldContext.player.score);
      await page.reload();
      await page.locator(`${stageSelector} canvas:not(.hud-minimap-canvas)`).waitFor({ timeout: 25_000 });
      await page.waitForFunction(
        (expected) => (window.__worldContext?.player?.score ?? 0) === expected && (window.__worldContext?.tick ?? 0) > 2,
        afterBuildScore,
        { timeout: 25_000 },
      );
      summary.builtAndReloaded = { beforeBuildScore, afterBuildScore };
    } else if (target === 'kloetzchenland') {
      // Seit dem Kreislauf setzt nur, was im Beutel liegt: einen alten Beutel (v: 1) hinterlegen und neu laden. Das prüft
      // zugleich die einmalige Übernahme ins Inventarbuch des Passes (#1803).
      await page.evaluate(() => {
        window.localStorage.setItem('brett-und-blatt:kloetzchenland:kreislauf', JSON.stringify({ v: 1, beutel: { fachwerk: 5 } }));
      });
      await page.reload();
      await page.locator(`${stageSelector} canvas:not(.hud-minimap-canvas)`).waitFor({ timeout: 25_000 });
      await page.waitForFunction(() => (window.__worldContext?.tick ?? 0) > 5, null, { timeout: 25_000 });
      const beforeBuildScore = await page.evaluate(() => window.__worldContext?.player?.score ?? 0);
      await page.locator('[data-hud-slot="3"]').click();
      const slotText = await page.locator('[data-hud-slot="3"]').getAttribute('aria-label');
      assert(/\b5\b/.test(slotText ?? ''), `Desktop: Beutel nicht übernommen (Platz 3: ${slotText})`);
      await menuClick(page, '[data-action="place-block"]');
      await page.waitForFunction(
        (expected) => (window.__worldContext?.player?.score ?? 0) > expected,
        beforeBuildScore,
        { timeout: 10_000 },
      );
      const afterBuildScore = await page.evaluate(() => window.__worldContext.player.score);
      await page.reload();
      await page.locator(`${stageSelector} canvas:not(.hud-minimap-canvas)`).waitFor({ timeout: 25_000 });
      await page.waitForFunction(
        (expected) => (window.__worldContext?.player?.score ?? 0) === expected && (window.__worldContext?.tick ?? 0) > 2,
        afterBuildScore,
        { timeout: 25_000 },
      );
      summary.builtAndReloaded = { beforeBuildScore, afterBuildScore };
    }

    if (target === 'sammelfieber') summary.strategy = await checkSammelStrategy(page);

    // Unterstützte Kameramodi prüfen
    for (const mode of camerasToCheck) {
      await menuClick(page, `[data-camera="${mode}"]`);
      await page.waitForFunction((m) => window.__worldContext?.camera === m, mode, { timeout: 5_000 });
    }
    await page.waitForTimeout(600);

    // Alle Kurse (falls vorhanden) inklusive PERF_BUDGET prüfen
    for (const courseId of coursesToCheck) {
      await menuClick(page, `[data-course-btn="${courseId}"]`);
      await page.waitForFunction(
        (id) =>
          document.querySelector(`[data-world-stage][data-course="${id}"]`) !== null &&
          (window.__worldContext?.tick ?? 0) > 2,
        courseId,
        { timeout: 10_000 },
      );
      await page.waitForTimeout(350);
      const courseCtx = await page.evaluate(() => window.__worldContext);
      const cm = courseCtx.metrics;
      assert(cm, `Kurs ${courseId}: metrics fehlt`);
      assert(cm.lights <= 4, `Kurs ${courseId}: zu viele Lichter (${cm.lights} > 4)`);
      assert(cm.drawCalls <= 100, `Kurs ${courseId}: zu viele Draw Calls (${cm.drawCalls} > 100)`);
      assert(cm.triangles <= 150_000, `Kurs ${courseId}: zu viele Dreiecke (${cm.triangles} > 150000)`);
      summary.courses.push({ id: courseId, metrics: cm });
    }

    const finalCtx = await page.evaluate(() => window.__worldContext);
    const metrics = finalCtx.metrics;
    assert(metrics, 'Desktop: metrics im __worldContext fehlt');
    assert(metrics.lights <= 4, `Desktop: zu viele Lichter (${metrics.lights} > 4)`);
    assert(metrics.drawCalls <= 100, `Desktop: zu viele Draw Calls (${metrics.drawCalls} > 100)`);
    assert(metrics.triangles <= 150_000, `Desktop: zu viele Dreiecke (${metrics.triangles} > 150000)`);

    const csp = await page.evaluate(() => window.__csp ?? []);
    assert(csp.length === 0, `Desktop CSP-Verletzung: ${csp.join(' | ')}`);
    assert(errors.length === 0, `Desktop Konsolen-/Seitenfehler: ${errors.join(' | ')}`);

    summary.desktop = {
      walkDist: Number(walkDist.toFixed(2)),
      jumpDeltaY: Number((maxY - baseY).toFixed(2)),
      walkClips: [...walkClips],
      jumpClips: [...jumpClips],
      camera: finalCtx.camera,
      nearbyCount: finalCtx.nearbyObjects.length,
      metrics,
    };
    await context.close();
  }

  // 2. Handy-Touch-Prüfung (390 × 844, Touch aktiv)
  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const { page, errors } = await openWorldPage(context);

    const overflow = await page.evaluate(() => Math.round(document.documentElement.scrollWidth - window.innerWidth));
    assert(overflow <= 1, `Handy-Überbreite: ${overflow} px`);

    const stick = page.locator('.w3d-touch-stick-move');
    const jumpBtn = page.locator(JUMP_SELECTOR).first();
    await stick.waitFor({ state: 'visible', timeout: 10_000 });
    await jumpBtn.waitFor({ state: 'visible', timeout: 10_000 });

    const touchButtonCount = await page.locator(TOUCH_BUTTON_SELECTOR).count();
    assert(touchButtonCount <= 3, `Handy: mehr als 3 Aktionsknöpfe (${touchButtonCount})`);

    const startCtx = await page.evaluate(() => window.__worldContext);
    const stickBox = await stick.boundingBox();
    assert(stickBox && stickBox.width >= 60, 'Handy: Bewegen-Stick zu klein oder nicht sichtbar');

    const cx = stickBox.x + stickBox.width / 2;
    const cy = stickBox.y + stickBox.height / 2;
    // Sammelfieber wie am Desktop nach links (Hindernisse rechts vom Start, siehe oben).
    const dragDx = isPlayground || target === 'kloetzchenland' || target === 'dorf' ? 0 : target === 'sammelfieber' ? -36 : 36;
    const dragDy = isPlayground || target === 'kloetzchenland' || target === 'dorf' ? -36 : 0;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + dragDx, cy + dragDy, { steps: 6 });
    const touchClips = new Set();
    for (let i = 0; i < 8; i += 1) {
      await page.waitForTimeout(90);
      const c = await page.evaluate(() => window.__worldContext?.player?.clip);
      if (c) touchClips.add(c);
    }
    await page.mouse.up();
    await page.waitForTimeout(120);

    const afterTouchMove = await page.evaluate(() => window.__worldContext);
    const touchDist = Math.hypot(
      afterTouchMove.player.pos[0] - startCtx.player.pos[0],
      afterTouchMove.player.pos[2] - startCtx.player.pos[2],
    );
    assert(touchDist > 0.2, `Handy: Touch-Stick hat Figur kaum bewegt (dist=${touchDist.toFixed(3)})`);

    const jumpBox = await jumpBtn.boundingBox();
    assert(jumpBox && jumpBox.width >= 56 && jumpBox.height >= 56, 'Handy: Sprungknopf kleiner als 56x56 px');
    const baseY = afterTouchMove.player.pos[1];
    let maxY = baseY;
    let sawAir = false;
    await page.mouse.move(jumpBox.x + jumpBox.width / 2, jumpBox.y + jumpBox.height / 2);
    await page.mouse.down();
    for (let i = 0; i < 8; i += 1) {
      await page.waitForTimeout(75);
      if (i === 3) await page.mouse.up();
      const snap = await page.evaluate(() => window.__worldContext?.player);
      if (snap) {
        maxY = Math.max(maxY, snap.pos[1]);
        if (!snap.grounded) sawAir = true;
      }
    }
    assert(maxY > baseY + 0.1 || sawAir, `Handy: Touch-Sprung nicht erkannt (maxY=${maxY.toFixed(3)})`);

    if (hudWorld) summary.mobileHud = await checkHudTouch(page, 'Handy hoch');
    if (target === 'sammelfieber') {
      // Befehlen am Finger (H5 #1808): Modusknopf, „Alle“ auf der Befehlskarte, „Zum Korb“; danach dieselbe Prüfung der Aufstellung.
      await page.locator('[data-hud-action="mode"]').tap();
      await page.locator('[data-hud-command="alle"] button').waitFor({ state: 'visible', timeout: 5_000 });
      await page.locator('[data-hud-command="alle"] button').tap();
      await until(page, () => Number(document.querySelector('[data-hud-selection]')?.getAttribute('data-hud-selection')) >= 1, null, 3_000, 'Handy: „Alle“ wählt keinen Helfer');
      await page.locator('[data-hud-command="korb"] button').tap();
      await until(page, () => /zum Korb/.test(document.querySelector('.hud-feed')?.textContent ?? ''), null, 3_000, 'Handy: „Zum Korb“ meldet nichts im Ereignisband');
      summary.mobileCommand = await checkHudTouch(page, 'Handy hoch, Befehlen');
      await page.locator('[data-hud-action="mode"]').tap();
    }

    const csp = await page.evaluate(() => window.__csp ?? []);
    assert(csp.length === 0, `Handy CSP-Verletzung: ${csp.join(' | ')}`);
    assert(errors.length === 0, `Handy Konsolen-/Seitenfehler: ${errors.join(' | ')}`);

    summary.mobile = {
      touchDist: Number(touchDist.toFixed(2)),
      jumpDeltaY: Number((maxY - baseY).toFixed(2)),
      touchClips: [...touchClips],
      jumpButtonPx: { width: Math.round(jumpBox.width), height: Math.round(jumpBox.height) },
      touchButtonCount,
      metrics: afterTouchMove.metrics,
    };
    await context.close();
  }

  // 3. HUD-Welten im Querformat (844 × 390) und als Linkshänder (H2 #1805): Aufstellung ohne Überdeckung.
  if (hudWorld) {
    for (const leftHanded of [false, true]) {
      const context = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
      await context.addInitScript((lh) => {
        window.localStorage.setItem('brett-und-blatt:hud-layout', JSON.stringify({ size: lh ? 'gross' : 'mittel', leftHanded: lh }));
      }, leftHanded);
      const { page, errors } = await openWorldPage(context);
      await page.locator(JUMP_SELECTOR).first().waitFor({ state: 'visible', timeout: 10_000 });
      await page.waitForTimeout(300);
      const label = leftHanded ? 'Handy quer, Linkshänder, groß' : 'Handy quer';
      const report = await checkHudTouch(page, label);
      if (leftHanded) {
        const jump = await page.locator(JUMP_SELECTOR).first().boundingBox();
        assert(jump && jump.x + jump.width / 2 < 844 / 2, `${label}: Sprungknopf liegt nicht links`);
      }
      assert(errors.length === 0, `${label}: Konsolen-/Seitenfehler: ${errors.join(' | ')}`);
      summary[leftHanded ? 'landscapeLeftHud' : 'landscapeHud'] = report;
      await context.close();
    }
  }

  console.log(JSON.stringify(summary, null, 2));
} finally {
  await browser.close();
  stopServer();
}
