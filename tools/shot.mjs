// Browser check: node tools/shot.mjs <url> <out.png> [--size WxH] [--dpr N] [--slow N] [--eval JS] [--run file.mjs]
// Real-time headless Chromium over CDP. --slow N makes the processor N times slower. --eval runs JS in the page before
// the picture. --run calls the default export of a file with {send, ev, sleep, shoot} first, for touches and more
// pictures: send(method, params) is a CDP call, ev(js) evaluates in the page, shoot(file) takes a picture.
// Snap Chromium cannot use /tmp, so the profile lives in ~/plop-shots.
import {spawn} from 'node:child_process';
import {writeFileSync, mkdirSync, rmSync} from 'node:fs';
import {homedir} from 'node:os';
import {createServer} from 'node:net';
import {resolve} from 'node:path';

const args = process.argv.slice(2), opt = (name, other) => args.includes(name) ? args[args.indexOf(name) + 1] : other;
const [url, out] = args;
if (!url || !out) {
  console.error('usage: node tools/shot.mjs <url> <out.png> [--size WxH] [--dpr N] [--slow N] [--eval JS] '
    + '[--run file.mjs]');
  process.exit(1);
}
const [width, height] = opt('--size', '375x667').split('x').map(Number);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = await new Promise(r => {
  const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); });
});
const dir = `${homedir()}/plop-shots/profile-${process.pid}`;
mkdirSync(dir, {recursive: true});
const browser = spawn('/snap/bin/chromium', ['--headless', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, 'about:blank'], {stdio: 'ignore'});

// Snap blocks signals to Chromium, so killing it would leave whole browsers behind. It has to close itself.
async function close() {
  try {
    const signal = AbortSignal.timeout(2000);
    const info = await (await fetch(`http://127.0.0.1:${port}/json/version`, {signal})).json();
    const ws = new WebSocket(info.webSocketDebuggerUrl);
    await Promise.race([new Promise(r => ws.onopen = r), sleep(2000)]);
    ws.send(JSON.stringify({id: 1, method: 'Browser.close'}));
    await Promise.race([new Promise(r => browser.once('exit', r)), sleep(3000)]);
  } catch {}
  try { browser.kill(); } catch {}
  try { rmSync(dir, {recursive: true, force: true, maxRetries: 5}); } catch {}
}
const bail = async message => { console.error(message); await close(); process.exit(1); };
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => bail(signal));
setTimeout(() => bail('shot: timed out after 90 s'), 90000).unref();

const errors = [];
let failed = false;
try {
  let tab;
  for (let i = 0; i < 50 && !tab; i++) {
    await sleep(300);
    try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {}
  }
  if (!tab) throw new Error('the browser did not start');
  const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map();
  await new Promise(r => ws.onopen = r);
  let id = 0;
  ws.onmessage = ({data}) => {
    const m = JSON.parse(data), {params} = m;
    if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') {
      errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    } else if (m.method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      errors.push(params.args.map(a => a.value ?? a.description).join(' '));
    } else if (m.method === 'Log.entryAdded' && params.entry.level === 'error') {
      errors.push(`${params.entry.text} ${params.entry.url ?? ''}`);
    }
  };
  const send = async (method, params = {}) => {
    const m = await new Promise(r => { waiting.set(++id, r); ws.send(JSON.stringify({id, method, params})); });
    if (m.error) throw new Error(`${method}: ${m.error.message}`);
    return m.result;
  };
  const ev = async expression => {
    const r = await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const shoot = async file => {
    writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', {format: 'png'})).data, 'base64'));
  };
  for (const domain of ['Runtime', 'Page', 'Log']) await send(`${domain}.enable`);
  await send('Emulation.setDeviceMetricsOverride',
    {width, height, deviceScaleFactor: +opt('--dpr', 2), mobile: true});
  await send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});
  await send('Emulation.setCPUThrottlingRate', {rate: +opt('--slow', 1)});
  await send('Page.navigate', {url});
  await sleep(1500);
  if (opt('--run')) await (await import(resolve(opt('--run')))).default({send, ev, sleep, shoot});
  if (opt('--eval')) { console.log(await ev(opt('--eval'))); await sleep(500); }
  await shoot(out);
  ws.close();
} catch (e) {
  failed = true;
  console.error(e);
}
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
await close();
process.exit(failed || errors.length ? 1 : 0);
