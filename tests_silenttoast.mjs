/**
 * HilinGo v4.13.31 — the silent-mode card fades out on its own.
 *   node tests_silenttoast.mjs
 */
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const problems = [];
const bad = (m) => { problems.push(m); console.log('  FAIL', m); };
const ok = (m) => console.log('  ok  ', m);
const HE = '🔔 כבו את המצב השקט בטלפון כדי לשמוע ולדבר';

function serve(root) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mp3': 'audio/mpeg' };
  const server = http.createServer((req, res) => {
    let p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (p.endsWith('/')) p += 'index.html';
    fs.readFile(p, (err, buf) => {
      if (err) { res.writeHead(404); res.end('no'); return; }
      res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
      res.end(buf);
    });
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

function cardState() {
  const ov = document.getElementById('silentOv');
  const card = document.getElementById('silentCard');
  const game = document.getElementById('game').getBoundingClientRect();
  return {
    hidden: ov.classList.contains('hidden'),
    out: ov.classList.contains('out'),
    text: document.getElementById('silentText').textContent,
    ok: document.getElementById('silentOk').textContent,
    hide: document.getElementById('silentHide').textContent,
    ovPe: getComputedStyle(ov).pointerEvents,
    cardPe: getComputedStyle(card).pointerEvents,
    fade: getComputedStyle(ov).transitionProperty,
    saved: localStorage.getItem('hilingo_silent_v4117'),
    top: game.top,
    height: game.height,
    width: game.width,
  };
}

const server = await serve(ROOT);
const port = server.address().port;
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const url = `http://127.0.0.1:${port}/index.html?ptt=0&ios=1`;

try {
  {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.click('#go');
    const shown = await page.evaluate(cardState);
    if (shown.hidden || shown.text !== HE || shown.ok !== 'בסדר' || shown.hide !== 'לא להציג שוב') bad('shown ' + JSON.stringify(shown));
    else ok('the toast uses the same Hebrew text and buttons');
    if (shown.ovPe !== 'none' || shown.cardPe !== 'auto' || !String(shown.fade).includes('opacity')) bad('chrome ' + JSON.stringify(shown));
    else ok('only the card takes taps, and it can fade');
    const board = await page.evaluate(() => {
      const el = document.elementFromPoint(window.innerWidth / 2, 70);
      return !!(el && el.closest('#silentCard'));
    });
    if (board) bad('the toast covers the top of the board');
    else ok('the rest of the board is tappable while the toast is up');
    await page.click('#pauseBtn');
    const paused = await page.evaluate(() => document.getElementById('pauseBtn').classList.contains('is-paused'));
    if (!paused) bad('pause did not receive the tap');
    else ok('a board button still receives taps while the toast is up');
    await page.waitForTimeout(4500);
    const early = await page.evaluate(cardState);
    if (early.hidden || early.out) bad('toast left before 5s ' + JSON.stringify(early));
    else ok('the toast is still up just before 5 seconds');
    await page.waitForFunction(() => document.getElementById('silentOv').classList.contains('out') || document.getElementById('silentOv').classList.contains('hidden'), null, { timeout: 2000 });
    const fading = await page.evaluate(cardState);
    if (fading.top !== shown.top || fading.height !== shown.height || fading.width !== shown.width) bad('layout jump ' + JSON.stringify({ shown, fading }));
    else ok('fading the toast does not move the board');
    await page.waitForFunction(() => document.getElementById('silentOv').classList.contains('hidden'), null, { timeout: 2000 });
    const gone = await page.evaluate(cardState);
    if (!gone.hidden || gone.saved) bad('auto hide ' + JSON.stringify(gone));
    else ok('the toast hides itself after 5 seconds and does not save a dismissal');
    const spot = { x: 40, y: Math.max(80, (fading.top || 0) + 40) };
    const hit = await page.evaluate((s) => {
      const el = document.elementFromPoint(s.x, window.innerHeight - 40);
      return !!(el && el.closest && el.closest('#silentOv, #silentCard'));
    }, spot);
    if (hit) bad('the hidden toast still takes a tap');
    else ok('after it is gone the toast does not take taps');
    await page.evaluate(() => { if (typeof render === 'function') render(); });
    const mid = await page.evaluate(cardState);
    if (!mid.hidden) bad('toast came back mid-game');
    else ok('the toast stays hidden for the rest of the game');
    await page.evaluate(() => startGame());
    const again = await page.evaluate(cardState);
    if (again.hidden || again.text !== HE) bad('new game ' + JSON.stringify(again));
    else ok('a new game shows the toast again');
    await page.close();
  }

  {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.click('#go');
    const before = await page.evaluate(cardState);
    await page.click('#silentOk');
    const fading = await page.evaluate(cardState);
    if (!fading.out || fading.hidden || fading.cardPe !== 'none' || fading.saved) bad('ok fade ' + JSON.stringify(fading));
    else ok('בסדר starts the fade immediately and does not remember it');
    if (fading.top !== before.top || fading.height !== before.height) bad('ok jump ' + JSON.stringify({ before, fading }));
    else ok('בסדר does not move the board');
    await page.waitForFunction(() => document.getElementById('silentOv').classList.contains('hidden'));
    await page.evaluate(() => { WG.finish(G, null, 'manual'); endScreen(); });
    await page.click('#again');
    const next = await page.evaluate(cardState);
    if (next.hidden || next.text !== HE) bad('again ' + JSON.stringify(next));
    else ok('משחק חדש shows the toast again');
    await page.click('#silentOk');
    await page.waitForFunction(() => document.getElementById('silentOv').classList.contains('hidden'));
    await page.evaluate(() => { if (typeof render === 'function') render(); });
    const stayed = await page.evaluate(() => document.getElementById('silentOv').classList.contains('hidden'));
    if (!stayed) bad('toast returned without a new game');
    else ok('dismissing it once does not bring it back mid-game');
    await page.close();
  }

  {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.click('#modeLearn');
    await page.click('#go');
    const first = await page.evaluate(cardState);
    if (first.hidden || first.text !== HE) bad('learn ' + JSON.stringify(first));
    else ok('starting לימוד shows the toast');
    await page.click('#silentOk');
    await page.waitForFunction(() => document.getElementById('silentOv').classList.contains('hidden'));
    await page.evaluate(() => leaveLearn());
    await page.click('#go');
    const second = await page.evaluate(cardState);
    if (second.hidden) bad('learn again stayed hidden');
    else ok('the next לימוד session shows the toast again');
    await page.click('#silentHide');
    await page.waitForFunction(() => document.getElementById('silentOv').classList.contains('hidden'));
    const saved = await page.evaluate(cardState);
    if (saved.saved !== '1') bad('hide save ' + JSON.stringify(saved));
    else ok('לא להציג שוב is stored');
    await page.evaluate(() => leaveLearn());
    await page.click('#go');
    const learnGone = await page.evaluate(cardState);
    if (!learnGone.hidden) bad('learn showed after never again');
    else ok('לימוד stays quiet after לא להציג שוב');
    await page.evaluate(() => leaveLearn());
    await page.click('#modePlay');
    await page.click('#go');
    const gameGone = await page.evaluate(cardState);
    if (!gameGone.hidden || gameGone.saved !== '1') bad('game after never ' + JSON.stringify(gameGone));
    else ok('a new game stays quiet after לא להציג שוב');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.click('#go');
    const reloaded = await page.evaluate(cardState);
    if (!reloaded.hidden || reloaded.saved !== '1') bad('reload ' + JSON.stringify(reloaded));
    else ok('לא להציג שוב still holds after a reload');
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
if (problems.length) {
  console.log('\n' + problems.length + ' failure(s)');
  process.exit(1);
}
console.log('\nsilent toast checks passed');
