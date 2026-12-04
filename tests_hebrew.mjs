/**
 * HilinGo v4.13.30 — Apple hears the regular iPhone game, Hebrew sound-alike
 * rescoring in learning, and a greedy decode that gets its input_features.
 *   node tests_hebrew.mjs
 */
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { learnRescore, commonSoundAlike, soundCost, resolveHebrew, greedyOptions, hearChoice } from './asr.js';

const problems = [];
function bad(msg){ problems.push(msg); console.log('  FAIL', msg); }
function ok(msg){ console.log('  ok  ', msg); }

// ---- the same word lists the page uses
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(readFileSync(new URL('./learn_dict.js', import.meta.url), 'utf8'), sandbox);
vm.runInContext(readFileSync(new URL('./hints.js', import.meta.url), 'utf8'), sandbox);
const common = (sandbox.window.LEARN_DICT || []).map(r => r && r[1]).filter(Boolean)
  .concat(((sandbox.window.HILINGO_HINTS || {}).he || []).map(x => x && x[0]).filter(Boolean));
const blob = readFileSync(new URL('./words.js', import.meta.url), 'utf8').match(/="(.*)"/)[1].split(' ');
if (common.length < 2000) bad('common list ' + common.length);
else ok('everyday Hebrew list has ' + common.length + ' words');

// ---- TY's 4.13.23 log: three hears of מערכת
for (const raw of ['מרחת', 'מהרקת', 'מרחת']) {
  const got = learnRescore(raw, blob, { common });
  if (got.text !== 'מערכת' || !got.commit) bad(raw + ' -> ' + JSON.stringify(got));
  else ok(raw + ' becomes מערכת (' + got.score + ')');
}
if (commonSoundAlike('מהרקת', common) !== 'מערכת') bad('sound alike מהרקת');
else ok('מהרקת sounds like מערכת');
if (soundCost('מרחת', 'מערכת') > 1 || soundCost('בוחר', 'בוקר') <= 1 || soundCost('בניתי', 'הבנתי') <= 1) bad('sound cost ' + [soundCost('מרחת', 'מערכת'), soundCost('בוחר', 'בוקר'), soundCost('בניתי', 'הבנתי')]);
else ok('ח/כ and a silent ע are close; ח/ק and an added ה prefix are not');
for (const w of ['אחד', 'איך', 'שלום', 'מהדקת', 'בוחר']) {
  const got = learnRescore(w, blob, { common });
  if (got.text !== w || !got.commit) bad(w + ' changed ' + JSON.stringify(got));
  else ok(w + ' stays ' + w);
}
const finals = learnRescore('איך', ['איכ', 'איך', 'אחד'], { common });
if (finals.text !== 'איך') bad('final kaf ' + JSON.stringify(finals));
else ok('איך keeps its final kaf');
for (const w of ['א', 'אב', 'מה', 'עד']) {
  const got = learnRescore(w, blob, { common });
  if (got.score === 'sound' || commonSoundAlike(w, common)) bad('short snap ' + w + ' -> ' + JSON.stringify(got));
  else ok('the ' + w.length + '-letter hear ' + w + ' is not snapped to an everyday word');
}
{
  const place = learnRescore('ברשב', blob, { common });
  if (place.text !== 'באר שבע') bad('learn ברשב -> ' + place.text);
  else ok('learning hears ברשב as באר שבע');
}
{
  if (!common.includes('מבחן') || !common.includes('המנון')) bad('everyday list missing מבחן or המנון');
  else ok('מבחן and המנון are everyday words');
  const kept = learnRescore('מבחן', blob, { common });
  if (kept.text !== 'מבחן' || !kept.commit || kept.score === 'sound') bad('מבחן -> ' + JSON.stringify(kept));
  else ok('מבחן stays מבחן');
  const anthem = learnRescore('אם לא נמנון', blob, { common });
  if (anthem.text !== 'המנון' || !anthem.commit) bad('אם לא נמנון -> ' + JSON.stringify(anthem));
  else ok('אם לא נמנון becomes המנון (' + anthem.score + ')');
  for (const raw of ['מפחן', 'מבחון']) {
    const got = learnRescore(raw, blob, { common });
    if (got.text !== 'מבחן' || !got.commit) bad(raw + ' -> ' + JSON.stringify(got));
    else ok(raw + ' becomes מבחן (' + got.score + ')');
  }
  const split = learnRescore('מה ארכת', blob, { common });
  if (split.text !== 'מערכת' || !split.commit || /^[והבלמ]/.test(split.text) && split.text !== 'מערכת') bad('מה ארכת -> ' + JSON.stringify(split));
  else ok('מה ארכת becomes מערכת with no extra prefix');
  const im = learnRescore('עם לאון', blob, { common });
  if (im.text !== 'המנון' || !im.commit || im.text === 'עםלאון') bad('learn עם לאון -> ' + JSON.stringify(im));
  else ok('learning hears עם לאון as המנון');
  const glued = learnRescore('עםלאון', blob, { common });
  if (glued.text === 'עםלאון' || (glued.commit && glued.text.replace(/\s/g, '') === 'עםלאון')) bad('glued עםלאון committed ' + JSON.stringify(glued));
  else ok('עםלאון is never committed as a fake word');
  const hotel = learnRescore('מלון', blob, { common });
  if (hotel.text !== 'מלון' || !hotel.commit) bad('מלון -> ' + JSON.stringify(hotel));
  else ok('a clear מלון stays מלון');
  const scrap = learnRescore('עם לא', blob, { common });
  if (scrap.text === 'אמלא' || scrap.text === 'אמאל' || scrap.text === 'אימל' || scrap.text === 'עםלא' || scrap.commit) bad('עם לא -> ' + JSON.stringify(scrap));
  else ok('עם לא is not turned into אמלא');
  const gameIm = resolveHebrew('עם לאון', '', blob, common);
  if (gameIm.text !== 'המנון' || !gameIm.candidates.includes('המנון') || !gameIm.candidates.includes('מלון')) bad('game עם לאון -> ' + JSON.stringify({ text: gameIm.text, pool: gameIm.candidates }));
  else ok('the game hears עם לאון as המנון and still offers מלון');
  const name = hearChoice('אמנון', blob, common);
  if (name.ask[0] !== 'המנון' || (name.commit && name.text !== 'המנון')) bad('אמנון -> ' + JSON.stringify(name));
  else ok('אמנון offers המנון first (' + (name.commit ? 'commit' : 'picker ' + name.ask.join('|')) + ')');
  const short = hearChoice('עם לא נ', blob, common);
  if (short.commit || !short.ask.includes('המנון') || !short.ask.includes('מלון')) bad('עם לא נ -> ' + JSON.stringify(short));
  else ok('עם לא נ asks המנון and מלון');
  for (const raw of ['אם נון', 'אמדון', 'אמנון', 'עם לאון', 'בנון', 'המנגנון']) {
    const got = hearChoice(raw, blob, common);
    const at = (got.ask || []).indexOf('המנון');
    if (got.commit || at < 0 || at > 2) bad(raw + ' chips ' + JSON.stringify(got));
    else ok(raw + ' offers המנון in the picker (' + got.ask.join('|') + ')');
  }
  for (const raw of ['מבחן', 'שמלה']) {
    const got = hearChoice(raw, blob, common);
    if (!got.commit || got.text !== raw || (got.ask && got.ask.length)) bad('direct ' + raw + ' -> ' + JSON.stringify(got));
    else ok(raw + ' is committed with no picker');
  }
  for (const raw of ['מלון', 'מבחן', 'מערכת', 'אחד', 'איך']) {
    const got = hearChoice(raw, blob, common);
    if (!got.commit || got.text !== raw || (got.ask && got.ask.length)) bad('auto ' + raw + ' -> ' + JSON.stringify(got));
    else ok(raw + ' is committed with no picker');
  }
  const gameScrap = resolveHebrew('עם לא', '', blob, common);
  const junk = ['אמלא', 'אמאל', 'אימל'];
  if (junk.includes(gameScrap.text) || (gameScrap.candidates || []).some(w => junk.includes(w))) bad('game עם לא -> ' + JSON.stringify({ text: gameScrap.text, pool: gameScrap.candidates }));
  else ok('the game does not offer אמלא for עם לא');
  const gameAnthem = resolveHebrew('אם לא נמנון', '', blob, common);
  if (gameAnthem.text !== 'המנון' || !gameAnthem.candidates.includes('המנון')) bad('game אם לא נמנון -> ' + JSON.stringify({ text: gameAnthem.text, pool: gameAnthem.candidates }));
  else ok('the game hears אם לא נמנון as המנון');
}
{
  const found = resolveHebrew('מהרקת', '', blob, common);
  if (!found.candidates.includes('מערכת')) bad('game pool ' + found.candidates.join('|'));
  else ok('the game rescore pool keeps מערכת (' + found.candidates.slice(0, 4).join('|') + ')');
}
// Without the everyday list the old behaviour stays (callers that do not pass it).
if (learnRescore('אחד', ['אחד', 'אמה']).text !== 'אחד') bad('no-common path');
else ok('learnRescore without the everyday list still works');

// ---- greedy decode: generate() takes one options object with input_features
const asrSrc = readFileSync(new URL('./asr.js', import.meta.url), 'utf8');
if (/\.generate\(\s*features\s*,/.test(asrSrc) || !asrSrc.includes('.generate(greedyOptions(')) bad('greedy call shape');
else ok('greedy decode passes one options object to generate()');
{
  // A stand-in that destructures like transformers.js WhisperForConditionalGeneration.generate.
  const generate = function ({ inputs = null, ...kwargs }) {
    if (!inputs && !kwargs.input_features) throw new Error('Missing the following inputs: input_features.');
    return [1, 2, 3];
  };
  try { generate(greedyOptions({ dims: [1, 80, 3000] }, null, 'hebrew')); ok('greedy options carry input_features'); }
  catch (e) { bad('greedy options ' + e.message); }
}

// ---- page: which engine hears
const pageSrc = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
if (!pageSrc.includes("diag('cap fresh after tts')") || pageSrc.includes('releaseTtsClip')) bad('capture path drifted');
else ok('post-tts capture path is untouched');
if (!pageSrc.includes('learnRescored') || !pageSrc.includes('!learnRescored')) bad('rescore is still snapped afterwards');
else ok('a learn rescore is not passed through whisper snap');

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
function serve(root){
  const types = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json', '.mp3':'audio/mpeg', '.png':'image/png' };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let p = path.join(root, decodeURIComponent(url.pathname));
    if (p.endsWith('/')) p += 'index.html';
    if (!p.startsWith(root)) { res.writeHead(403); res.end(); return; }
    fs.readFile(p, (err, buf) => {
      if (err) { res.writeHead(404); res.end('missing'); return; }
      res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
      res.end(buf);
    });
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}
const server = await serve(ROOT);
const port = server.address().port;
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await context.addInitScript(() => {
  window.__srs = [];
  window.__gums = 0;
  window.__mode = 'ok';
  window.__say = 'שלום';
  class FakeSR {
    constructor(){ this.lang = ''; }
    start(){
      window.__srs.push(this.lang);
      const self = this;
      if (window.__mode === 'deaf') { if (self.onstart) self.onstart(); return; }
      if (window.__mode === 'error') {
        if (self.onstart) self.onstart();
        setTimeout(() => { if (self.onerror) self.onerror({ error: 'audio-capture' }); if (self.onend) self.onend(); }, 50);
        return;
      }
      if (self.onstart) self.onstart();
      if (self.onaudiostart) self.onaudiostart();
      setTimeout(() => {
        if (self.onspeechstart) self.onspeechstart();
        const item = { isFinal: true, length: 1, 0: { transcript: window.__say } };
        if (self.onresult) self.onresult({ results: { length: 1, 0: item } });
      }, 60);
    }
    abort(){ this.onend = null; this.onerror = null; }
    stop(){ this.abort(); }
  }
  // Look like Safari's built-in recognizer.
  const toStr = Function.prototype.toString;
  Function.prototype.toString = function(){ return this === FakeSR ? 'function webkitSpeechRecognition() { [native code] }' : toStr.call(this); };
  window.SpeechRecognition = FakeSR;
  window.webkitSpeechRecognition = FakeSR;
  const md = navigator.mediaDevices || {};
  try {
    Object.defineProperty(md, 'getUserMedia', { configurable: true, value: () => { window.__gums++; return Promise.reject(new Error('test no mic')); } });
  } catch (_) {}
  window.Audio = class { constructor(){ this.paused = true; } play(){ return Promise.resolve(); } pause(){} load(){} addEventListener(){} removeEventListener(){} };
});
const page = await context.newPage();
page.on('pageerror', e => bad('page ' + e.message));
const logText = () => page.evaluate(() => document.getElementById('diagText').textContent || '');
async function startGame(query){
  await page.goto(`http://127.0.0.1:${port}/index.html?ios=1&ptt=1${query || ''}`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { document.getElementById('sound').checked = false; });
  await page.click('#go');
  if (await page.locator('#silentOk').isVisible()) await page.locator('#silentOk').click();
  await page.waitForSelector('#half0');
  await page.evaluate(() => { try { releaseIntro('ended'); } catch (_) {} });
}
async function tapMic(){
  await page.evaluate(() => micToggle(G.turn, 'click'));
}
try {
  // 1. regular game, translation off, nothing spoken yet: Apple hears, no getUserMedia beside it.
  await page.evaluate(() => {});
  await startGame('');
  const choice = await page.evaluate(() => ({ choice: gameAsrChoice(), block: gameNativeBlock(), base: asrChoice() }));
  if (choice.base !== 'whisper' || choice.choice !== 'apple' || choice.block) bad('regular game ' + JSON.stringify(choice));
  else ok('iPhone regular game, translation off, no speech yet -> Apple');
  await page.evaluate(() => { window.__say = 'שלום'; WG.addCustomWord('שלום'); });
  await tapMic();
  await page.waitForFunction(() => (document.getElementById('diagText').textContent || '').includes('asr game engine=apple native'), null, { timeout: 4000 });
  await page.waitForFunction(() => (document.getElementById('diagText').textContent || '').includes('commit שלום'), null, { timeout: 4000 }).catch(() => {});
  const one = await page.evaluate(() => ({ srs: window.__srs.length, gums: window.__gums }));
  const l1 = await logText();
  if (!one.srs || one.gums) bad('apple listen ' + JSON.stringify(one));
  else ok('Apple started once and no getUserMedia stream was opened beside it');
  if (!l1.includes('commit שלום')) bad('apple word did not commit ' + l1.slice(-300));
  else ok('Apple’s word reaches the game');

  // 2. after any spoken word: Whisper from then on.
  await page.evaluate(() => noteTtsPlayed('test'));
  const after = await page.evaluate(() => ({ choice: gameAsrChoice(), block: gameNativeBlock() }));
  if (after.choice !== 'whisper' || after.block !== 'after-tts') bad('after tts ' + JSON.stringify(after));
  else ok('after a spoken word -> Whisper');

  // 3. translation on -> Whisper.
  await page.evaluate(() => { localStorage.setItem('hilingo_trlang', 'it'); });
  await startGame('');
  const tr = await page.evaluate(() => ({ choice: gameAsrChoice(), block: gameNativeBlock(), tr: TR }));
  if (tr.choice !== 'whisper' || tr.block !== 'translation') bad('translation ' + JSON.stringify(tr));
  else ok('translation on -> Whisper');
  await page.evaluate(() => { localStorage.removeItem('hilingo_trlang'); });

  // 4. learning -> Whisper.
  await page.goto(`http://127.0.0.1:${port}/index.html?ios=1&ptt=1`, { waitUntil: 'domcontentloaded' });
  await page.click('#modeLearn');
  const learn = await page.evaluate(() => ({ choice: gameAsrChoice(), block: gameNativeBlock() }));
  if (learn.choice !== 'whisper' || learn.block !== 'learn') bad('learning ' + JSON.stringify(learn));
  else ok('learning -> Whisper');

  // 5. ?asr=whisper still forces Whisper.
  await page.goto(`http://127.0.0.1:${port}/index.html?ios=1&ptt=1&asr=whisper`, { waitUntil: 'domcontentloaded' });
  const forced = await page.evaluate(() => gameAsrChoice());
  if (forced !== 'whisper') bad('forced ' + forced);
  else ok('?asr=whisper keeps Whisper');

  // 6. desktop stays on Apple.
  await page.goto(`http://127.0.0.1:${port}/index.html?ios=0&ptt=1`, { waitUntil: 'domcontentloaded' });
  const desk = await page.evaluate(() => gameAsrChoice());
  if (desk !== 'apple') bad('desktop ' + desk);
  else ok('desktop stays on Apple');

  // 7. a deaf Apple recognizer falls back to Whisper on the same turn.
  await startGame('');
  await page.evaluate(() => { window.__mode = 'deaf'; });
  await tapMic();
  await page.waitForFunction(() => (document.getElementById('diagText').textContent || '').includes('asr native fallback no-audiostart'), null, { timeout: 6000 }).catch(() => {});
  await page.waitForFunction(() => (document.getElementById('diagText').textContent || '').includes('asr engine=whisper'), null, { timeout: 4000 }).catch(() => {});
  const deaf = await logText();
  const deafState = await page.evaluate(() => ({ choice: gameAsrChoice(), block: gameNativeBlock() }));
  if (!deaf.includes('asr native fallback no-audiostart') || !deaf.includes('asr engine=whisper')) bad('deaf fallback ' + deaf.slice(-400));
  else ok('Apple heard nothing, so Whisper took the same turn');
  if (deafState.choice !== 'whisper' || deafState.block !== 'fallback-no-audiostart') bad('deaf sticky ' + JSON.stringify(deafState));
  else ok('Whisper stays for the rest of the page after a deaf Apple listen');

  // 8. an Apple error falls back too.
  await startGame('');
  await page.evaluate(() => { window.__mode = 'error'; });
  await tapMic();
  await page.waitForFunction(() => (document.getElementById('diagText').textContent || '').includes('asr native fallback audio-capture'), null, { timeout: 5000 }).catch(() => {});
  const errLog = await logText();
  if (!errLog.includes('asr native fallback audio-capture')) bad('error fallback ' + errLog.slice(-400));
  else ok('an Apple audio-capture error hands the turn to Whisper');

  // 9. translation keeps the Hebrew word typed in the word row before the card.
  await startGame('');
  const typed = await page.evaluate(() => {
    TR = 'es';
    const p = G.turn;
    const ok = submit(p, 'המנון', false, 'voice');
    const word = document.getElementById('w' + p);
    const inp = document.getElementById('in' + p);
    const half = document.getElementById('half' + p);
    return {
      ok,
      text: word ? word.textContent : '',
      typed: inp ? inp.value : '',
      display: word ? getComputedStyle(word).display : '',
      active: !!(half && half.classList.contains('active')),
      hold: trPhase,
      hist: (document.getElementById('history').textContent || '')
    };
  });
  if (!typed.ok || typed.text !== 'המנון' || typed.typed !== 'המנון' || typed.display === 'none' || !typed.active || !typed.hist.includes('המנון')) bad('hebrew hidden before translation ' + JSON.stringify(typed));
  else ok('translation keeps המנון typed in the word row');

  const micColors = await page.evaluate(() => {
    const rgb = (el) => el ? getComputedStyle(el).backgroundColor : '';
    const fg = (el) => el ? getComputedStyle(el).color : '';
    const a = document.getElementById('mic0');
    const b = document.getElementById('mic1');
    a.classList.remove('on');
    const idle = rgb(a);
    a.classList.add('on');
    const listening = rgb(a);
    const listeningFg = fg(a);
    a.classList.remove('on');
    const learn = document.getElementById('learnMic');
    const learnIdle = rgb(learn);
    learn.classList.add('on');
    const learnOn = rgb(learn);
    learn.classList.remove('on');
    const tr = document.getElementById('trMic');
    const trIdle = rgb(tr);
    tr.classList.add('on');
    const trOn = rgb(tr);
    tr.classList.remove('on');
    return { idle, other: rgb(b), listening, listeningFg, learnIdle, learnOn, trIdle, trOn, fg: fg(a) };
  });
  const blue = 'rgb(30, 136, 255)', red = 'rgb(255, 91, 110)', white = 'rgb(255, 255, 255)';
  if (micColors.idle !== blue || micColors.other !== blue || micColors.fg !== white || micColors.listening !== red || micColors.listeningFg !== white) bad('game mic colors ' + JSON.stringify(micColors));
  else ok('game mic is blue when waiting and red while listening');
  if (micColors.learnIdle !== blue || micColors.learnOn !== red || micColors.trIdle !== blue || micColors.trOn !== red) bad('learn/translation mic colors ' + JSON.stringify(micColors));
  else ok('learning and translation mics use the same blue and red');

  await startGame('');
  await page.evaluate(() => { TR = ''; });
  const clock = await page.evaluate(() => G.timeLeft);
  await page.evaluate(() => showGamePick(G.turn, ['המנון', 'מלון'], 'split'));
  await page.waitForTimeout(500);
  const picker = await page.evaluate(() => ({
    open: !document.getElementById('gamePick').classList.contains('hidden'),
    ask: document.getElementById('gamePickAsk').textContent,
    chips: [...document.querySelectorAll('#gamePickBtns button')].map(b => b.textContent),
    left: G.timeLeft,
    log: document.getElementById('diagText').textContent || ''
  }));
  if (!picker.open || picker.ask !== 'התכוונת ל...?' || picker.chips[0] !== 'המנון' || picker.chips[picker.chips.length - 1] !== 'לא, שוב' || picker.left < clock - 0.25 || !picker.log.includes('pick shown המנון|מלון why=split')) bad('picker ' + JSON.stringify(picker));
  else ok('the game picker offers המנון and does not run the clock');
  await page.click('#gamePickBtns button');
  const chosen = await page.evaluate(() => ({
    hist: document.getElementById('history').textContent || '',
    log: document.getElementById('diagText').textContent || '',
    open: !document.getElementById('gamePick').classList.contains('hidden')
  }));
  if (chosen.open || !chosen.hist.includes('המנון') || !chosen.log.includes('pick chosen המנון')) bad('pick chosen ' + JSON.stringify(chosen));
  else ok('tapping המנון commits it');
} catch (err) {
  bad('run ' + (err && err.message || err));
} finally {
  await browser.close();
  server.close();
}

if (problems.length) {
  console.log('\n' + problems.length + ' failure(s)');
  process.exit(1);
}
console.log('\nhebrew checks passed');
