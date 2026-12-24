// Perf probe: opens the game (dev server, index.html) in headless Chrome, reports first-frame time, then fps and the
// hottest functions (CPU profile, self time) over a few seconds where it stands. `node scripts/perf-probe.ts [url] [secs]`
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
const url = process.argv[2] ?? 'http://localhost:5173/index.html?play', secs = +(process.argv[3] ?? 6);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// (always close Chrome, even when the run fails: left open, a headless Chrome keeps running the game and eats the
// CPU/GPU the real game needs; 2026-12-21 three of them ran for 40 min)
const closeChrome = () => { try { chrome.kill('SIGKILL'); } catch {} };
process.on('exit', closeChrome);
process.on('uncaughtException', (e) => { console.error(e); closeChrome(); process.exit(1); });
process.on('unhandledRejection', (e) => { console.error(e); closeChrome(); process.exit(1); });
process.on('SIGINT', () => { closeChrome(); process.exit(130); });
const port = 9600 + Math.floor(Math.random() * 150);
const prof = resolve('/private/tmp/claude-501/s/654587824728/scratchpad', `chrome-perf-${port}`);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--window-size=1280,720',
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
let wsUrl = '';
for (let i = 0; i < 80 && !wsUrl; i++) {
  try { wsUrl = ((await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as any[]).find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? ''; } catch {}
  if (!wsUrl) await sleep(200);
}
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const waiting = new Map<number, (v: any) => void>();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && waiting.has(m.id)) waiting.get(m.id)!(m), waiting.delete(m.id);
  if (m.method === 'Runtime.exceptionThrown') console.log('page error:', m.params.exceptionDetails?.exception?.description?.slice(0, 200));
});
const send = (method: string, params: object = {}) => new Promise<any>((res) => { const i = ++id; waiting.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e: string) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Runtime.enable');
await send('Profiler.enable');
const t0 = Date.now();
await send('Page.navigate', { url });
while (!(await ev('!!(window.jalonLoad && window.jalonLoad.start && window.game)').catch(() => false))) { if (Date.now() - t0 > 120000) break; await sleep(250); }
console.log('first frame ~', ((Date.now() - t0) / 1000).toFixed(1), 's', 'jalonLoad', JSON.stringify(await ev('window.jalonLoad')));
const fpsExpr = (ms: number) => `new Promise(r=>{let n=0,worst=0,last=performance.now();const t=last;const f=()=>{const now=performance.now();worst=Math.max(worst,now-last);last=now;n++;if(now-t<${ms})requestAnimationFrame(f);else r({fps:+(n*1000/(now-t)).toFixed(1),worst:+worst.toFixed(0)})};requestAnimationFrame(f)})`;
console.log('scene', JSON.stringify(await ev(`(()=>{let n=0,m=0,auto=0,inst=0;window.game.scene.traverse(o=>{n++;if(o.isMesh)m++;if(o.matrixAutoUpdate)auto++;if(o.isInstancedMesh)inst++});return {objects:n,meshes:m,auto,inst}})()`)));
{ const tw = Date.now(); while (!(await ev('window.jalonLoad.tiles')) && Date.now() - tw < 60000) await sleep(500); console.log('tiles done at', JSON.stringify(await ev('window.jalonLoad'))); }
console.log('fps first 3 s', JSON.stringify(await ev(fpsExpr(3000))));
await send('Profiler.setSamplingInterval', { interval: 200 });
await send('Profiler.start');
const f = await ev(fpsExpr(secs * 1000));
const { result } = await send('Profiler.stop');
console.log(`fps next ${secs} s`, JSON.stringify(f), 'tiles', JSON.stringify(await ev('window.jalonLoad')));
// self time per function
const nodes = result.profile.nodes as any[], dt = result.profile.timeDeltas as number[], samples = result.profile.samples as number[];
const self = new Map<number, number>();
samples.forEach((s, i) => self.set(s, (self.get(s) ?? 0) + (dt[i] ?? 0)));
const byFn = new Map<string, number>();
for (const n of nodes) { const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()?.split('?')[0]}:${n.callFrame.lineNumber + 1}`; byFn.set(k, (byFn.get(k) ?? 0) + (self.get(n.id) ?? 0)); }
const total = [...byFn.values()].reduce((a, b) => a + b, 0);
console.log('hot (self ms over the window):');
for (const [k, v] of [...byFn].sort((a, b) => b[1] - a[1]).slice(0, 18)) console.log(`  ${(v / 1000).toFixed(0).padStart(6)} ms ${((100 * v) / total).toFixed(1).padStart(5)}%  ${k}`);
ws.close(); chrome.kill(); process.exit(0);
